#!/usr/bin/env bash
# Pruebas de seguridad de NEXUS GAMES (autenticacion y limite de peticiones).
#
# Requisitos (todo local, apuntando a Oracle Cloud como NEXUS_APP):
#   API: backend con DB_ENV=cloud               (por defecto http://localhost:4100/api)
#   FE:  frontend `next start` con .env.local   (por defecto http://localhost:3100)
#   RL:  segundo backend con limites bajos      (por defecto http://localhost:4101/api)
#        RATE_LIMIT_MAX=5 RATE_LIMIT_WRITE_MAX=2
# Secretos: API_KEY de backend/.env.cloud; APP_USER/APP_PASSWORD de frontend/.env.local.
# Se pasan a curl por archivos temporales (600); nunca se imprimen.
# Unico registro de prueba: SKU NX-TEST-SEC-hhmmss, que se borra al final.
# SKIP_WRITES=1 omite el alta/baja real via frontend (no escribe en la base).
set -euo pipefail
cd "$(dirname "$0")/.."
API=${API:-http://localhost:4100/api}
FE=${FE:-http://localhost:3100}
RL=${RL:-http://localhost:4101/api}
SKU="NX-TEST-SEC-$(date +%H%M%S)"
ID=""

command -v node >/dev/null || { [ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null; }
TMP=$(mktemp -d); chmod 700 "$TMP"
printf 'x-api-key: %s\n' "$(grep '^API_KEY=' backend/.env.cloud | cut -d= -f2- | tr -d "'")" > "$TMP/key"
printf 'x-api-key: %s\n' "clave-incorrecta-0000000000000000000000000000" > "$TMP/badkey"
FEHOST=$(echo "$FE" | sed -E 's#^https?://([^:/]+).*#\1#')
printf 'machine %s login %s password %s\n' "$FEHOST" \
  "$(grep '^APP_USER=' frontend/.env.local | cut -d= -f2-)" "$(grep '^APP_PASSWORD=' frontend/.env.local | cut -d= -f2-)" > "$TMP/netrc"
printf 'machine %s login %s password %s\n' "$FEHOST" "intruso" "contrasena-incorrecta" > "$TMP/badnetrc"

oracle() { (cd backend && DB_ENV=cloud ./node_modules/.bin/tsx scripts/db-query.ts "$1"); }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
pass() { echo "  [OK] $1"; }
fail() { echo "  [FALLO] $1"; exit 1; }
check() { [ "$2" = "$3" ] && pass "$1 -> $2" || fail "$1: esperado $3, obtenido $2"; }
cleanup() {
  if [ -n "$ID" ]; then curl -s -o /dev/null -H @"$TMP/key" -X DELETE "$API/products/$ID" && echo "  (limpieza: borrado id=$ID)"; fi
  rm -rf "$TMP"
}
trap cleanup EXIT

BODY="{\"sku\":\"$SKU\",\"nombre\":\"Prueba seguridad\",\"idCategoria\":1,\"idPlataforma\":1,\"precio\":1,\"stock\":1,\"stockMinimo\":1}"
ROW1=$(oracle "SELECT SKU||'|'||NOMBRE||'|'||PRECIO||'|'||STOCK FROM PRODUCTOS WHERE ID_PRODUCTO=1")

echo "== 1. Backend sin clave (alguien que se salta el frontend): $API"
H=$(curl -s "$API/healthz"); [ "$H" = '{"status":"ok"}' ] && pass "GET /healthz publico -> {\"status\":\"ok\"} (sin datos internos)" || fail "healthz: $H"
check "GET /health sin clave" "$(code "$API/health")" 401
check "GET /products sin clave" "$(code "$API/products")" 401
check "GET /categories sin clave" "$(code "$API/categories")" 401
check "POST /products sin clave" "$(code -X POST -H 'Content-Type: application/json' -d "$BODY" "$API/products")" 401
check "PUT /products/1 sin clave" "$(code -X PUT -H 'Content-Type: application/json' -d "$BODY" "$API/products/1")" 401
check "DELETE /products/1 sin clave" "$(code -X DELETE "$API/products/1")" 401
check "GET /products con clave incorrecta" "$(code -H @"$TMP/badkey" "$API/products")" 401
check "DELETE /products/1 con clave incorrecta" "$(code -H @"$TMP/badkey" -X DELETE "$API/products/1")" 401
[ "$(oracle "SELECT COUNT(*) FROM PRODUCTOS WHERE SKU='$SKU'")" = 0 ] && pass "Oracle: el POST rechazado no inserto nada" || fail "Se inserto una fila"
[ "$(oracle "SELECT SKU||'|'||NOMBRE||'|'||PRECIO||'|'||STOCK FROM PRODUCTOS WHERE ID_PRODUCTO=1")" = "$ROW1" ] &&
  pass "Oracle: el producto 1 sigue intacto tras PUT/DELETE rechazados" || fail "El producto 1 cambio"

echo "== 2. Backend con la clave correcta"
N=$(curl -s -H @"$TMP/key" "$API/products" | grep -o '"id":' | wc -l)
check "GET /products con clave (productos)" "$N" "$(oracle "SELECT COUNT(*) FROM PRODUCTOS")"
HEALTH=$(curl -s -H @"$TMP/key" "$API/health")
echo "$HEALTH" | grep -q '"USUARIO":"NEXUS_APP"' && pass "GET /health con clave -> NEXUS_APP" || fail "health"
echo "$HEALTH" | grep -qi 'oraclecloud.com' && fail "health expone el nombre interno del servicio" || pass "health no expone el nombre interno del servicio Oracle"

echo "== 3. Frontend (Basic Auth): $FE"
check "GET / sin credenciales" "$(code "$FE/")" 401
# Se guardan las cabeceras antes de buscar: con pipefail, "curl | grep -q" puede
# fallar por SIGPIPE si grep termina antes de que curl acabe de escribir.
HDRS=$(curl -s -D - -o /dev/null "$FE/")
grep -qi '^www-authenticate: Basic' <<<"$HDRS" && pass "Responde WWW-Authenticate: Basic (ventana de inicio de sesion)" || fail "Falta WWW-Authenticate"
check "GET /api/products sin credenciales" "$(code "$FE/api/products")" 401
check "GET / con credenciales incorrectas" "$(code --netrc-file "$TMP/badnetrc" "$FE/")" 401
check "GET / con credenciales correctas" "$(code --netrc-file "$TMP/netrc" "$FE/")" 200
check "GET /productos con credenciales correctas" "$(code --netrc-file "$TMP/netrc" "$FE/productos")" 200
check "GET /api/products via frontend (productos)" "$(curl -s --netrc-file "$TMP/netrc" "$FE/api/products" | grep -o '"id":' | wc -l)" "$N"
if [ "${SKIP_WRITES:-0}" = 1 ]; then
  echo "  (SKIP_WRITES=1: se omite el alta/baja real via frontend)"
else
  RES=$(curl -s --netrc-file "$TMP/netrc" -X POST -H 'Content-Type: application/json' -d "$BODY" "$FE/api/products")
  ID=$(echo "$RES" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
  [ -n "$ID" ] && [ "$(oracle "SELECT COUNT(*) FROM PRODUCTOS WHERE ID_PRODUCTO=$ID AND SKU='$SKU'")" = 1 ] &&
    pass "POST via frontend autenticado -> fila $ID en Oracle" || fail "POST via frontend"
  check "DELETE via frontend autenticado" "$(code --netrc-file "$TMP/netrc" -X DELETE "$FE/api/products/$ID")" 204
  [ "$(oracle "SELECT COUNT(*) FROM PRODUCTOS WHERE ID_PRODUCTO=$ID")" = 0 ] && { pass "Oracle: fila de prueba eliminada"; ID=""; } || fail "La fila sigue"
fi

echo "== 4. Limite de peticiones: $RL (RATE_LIMIT_MAX=5, RATE_LIMIT_WRITE_MAX=2)"
# Sin clave se cuenta por IP: puede haber peticiones previas en la ventana (p. ej. healthz),
# asi que basta con que aparezca un 429 dentro de 6 peticiones y ninguna sea 200.
R=""; for i in 1 2 3 4 5 6; do R="$R $(code "$RL/products")"; done
echo "  sin clave, 6 peticiones:$R"
echo "$R" | grep -Eq '^( 401)* 429( 429)*$' && pass "Los intentos sin clave tambien se limitan (429, sin ningun 200)" || fail "limite sin clave"
RA=$(curl -s -D - -o /dev/null "$RL/products" | grep -i '^retry-after' | tr -d '\r')
[ -n "$RA" ] && pass "429 incluye $RA" || fail "falta Retry-After"
# IPs de visitante aleatorias (rango de documentacion) para que la prueba sea repetible.
A="198.51.100.$((RANDOM % 80 + 1))"; B="198.51.100.$((RANDOM % 80 + 101))"; C="203.0.113.$((RANDOM % 200 + 1))"
R=""; for i in 1 2 3 4 5 6; do R="$R $(code -H @"$TMP/key" -H "x-nexus-client-ip: $A" "$RL/categories")"; done
echo "  visitante A con clave, 6 peticiones:$R"
[ "$R" = " 200 200 200 200 200 429" ] && pass "Visitante A limitado en la 6a peticion" || fail "limite visitante A"
check "Visitante B (otra IP) no se ve afectado" "$(code -H @"$TMP/key" -H "x-nexus-client-ip: $B" "$RL/categories")" 200
R=""; for i in 1 2 3; do R="$R $(code -H @"$TMP/key" -H "x-nexus-client-ip: $C" -X POST -H 'Content-Type: application/json' -d '{}' "$RL/products")"; done
echo "  visitante C, 3 escrituras invalidas:$R"
[ "$R" = " 400 400 429" ] && pass "Limite de escrituras (3a -> 429) antes de tocar Oracle" || fail "limite de escrituras"

echo
echo "TODAS LAS PRUEBAS DE SEGURIDAD PASARON"
