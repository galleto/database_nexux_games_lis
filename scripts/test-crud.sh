#!/usr/bin/env bash
# Prueba de punta a punta del CRUD de NEXUS GAMES.
# 1) Ejecuta cada operacion por la API REST (Node.js + node-oracledb).
# 2) Verifica el resultado DIRECTAMENTE en Oracle, sin pasar por la API.
#
# Entorno (DB_ENV):
#   local (predeterminado): API en :4000; verifica con SQL*Plus dentro del contenedor "nexus-oracle".
#   cloud: API en :4100 arrancada con DB_ENV=cloud; verifica con backend/scripts/db-query.ts
#          (node-oracledb, solo SELECT, como NEXUS_APP). Uso:
#          DB_ENV=cloud bash scripts/test-crud.sh
#
# Registros de prueba: SKU "NX-TEST-hhmmss". Solo se borra ese registro, por su ID.
set -euo pipefail
cd "$(dirname "$0")/.."
TARGET=${DB_ENV:-local}
case "$TARGET" in
  local) API=${API:-http://localhost:4000/api} ;;
  cloud) API=${API:-http://localhost:4100/api} ;;
  *) echo "DB_ENV debe ser local o cloud"; exit 1 ;;
esac
SKU="NX-TEST-$(date +%H%M%S)"
ID=""

# Clave x-api-key (obligatoria en la nube). Se toma de API_KEY o de backend/.env.cloud
# y se pasa a curl en un archivo temporal (600) para no exponerla en la linea de comandos.
KEY=${API_KEY:-}
[ -z "$KEY" ] && [ "$TARGET" = cloud ] && KEY=$(grep '^API_KEY=' backend/.env.cloud 2>/dev/null | cut -d= -f2- | tr -d "'")
HDR=$(mktemp); chmod 600 "$HDR"
[ -n "$KEY" ] && printf 'x-api-key: %s\n' "$KEY" > "$HDR"
unset KEY
curl() { command curl -H @"$HDR" "$@"; }

if [ "$TARGET" = local ]; then
  # ORACLE_CONTAINER y DB_PASSWORD permiten verificar contra otra base local de prueba.
  PW=${DB_PASSWORD:-$(grep '^DB_PASSWORD=' backend/.env | cut -d= -f2-)}
  CONTAINER=${ORACLE_CONTAINER:-nexus-oracle}
  oracle() { # ejecuta SQL en Oracle sin pasar por la aplicacion
    printf 'SET PAGESIZE 0 FEEDBACK OFF HEADING OFF\n%s\nEXIT\n' "$1" |
      docker exec -i -e PW="$PW" "$CONTAINER" bash -c 'sqlplus -s "NEXUS_APP/$PW@localhost:1521/XEPDB1"' | sed '/^\s*$/d; s/^\s*//'
  }
else
  # node se instala con nvm: cargarlo si no esta en el PATH.
  command -v node >/dev/null || { [ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null; }
  command -v node >/dev/null || { echo "No se encontro node en el PATH"; exit 1; }
  oracle() { # SELECT directo en Oracle Cloud como NEXUS_APP (no usa la API)
    (cd backend && DB_ENV=cloud ./node_modules/.bin/tsx scripts/db-query.ts "$1")
  }
fi

# Si la prueba se interrumpe, borra SOLO el registro de prueba que ella creo.
cleanup() {
  if [ -n "$ID" ] && [ "$(curl -s -o /dev/null -w '%{http_code}' "$API/products/$ID")" = 200 ]; then
    curl -s -o /dev/null -X DELETE "$API/products/$ID" && echo "  (limpieza: se borro el registro de prueba id=$ID, $SKU)"
  fi
}
trap 'cleanup; rm -f "$HDR"' EXIT

pass() { echo "  [OK] $1"; }
fail() { echo "  [FALLO] $1"; exit 1; }

echo "== 0. Conexion (entorno: $TARGET, API: $API)"
HEALTH=$(curl -sf "$API/health") || fail "La API no responde en $API"
echo "$HEALTH" | grep -q '"database":"connected"' && pass "GET /api/health -> Oracle conectado"
if [ "$TARGET" = cloud ]; then
  # Garantiza que la API escribe en la nube y como NEXUS_APP, nunca en la base local ni como ADMIN.
  echo "$HEALTH" | grep -q '"environment":"cloud"' && echo "$HEALTH" | grep -q '"USUARIO":"NEXUS_APP"' ||
    fail "La API en $API no esta conectada a Oracle Cloud como NEXUS_APP"
  pass "La API usa Oracle Cloud (DB_ENV=cloud) con el usuario NEXUS_APP"
  [ "$(oracle "SELECT USER FROM DUAL")" = NEXUS_APP ] && pass "El verificador directo tambien usa NEXUS_APP" ||
    fail "El verificador directo no pudo conectarse como NEXUS_APP"
fi

echo "== 1. SELECT"
N_API=$(curl -sf "$API/products" | grep -o '"id":' | wc -l)
N_DB=$(oracle "SELECT COUNT(*) FROM PRODUCTOS;" | tr -d '[:space:]')
echo "  API devuelve $N_API productos; Oracle tiene $N_DB"
[ "$N_API" = "$N_DB" ] && pass "La API lista exactamente las filas de la tabla PRODUCTOS" || fail "Conteos distintos"

echo "== 2. INSERT ($SKU)"
RES=$(curl -sf -X POST "$API/products" -H 'Content-Type: application/json' \
  -d "{\"sku\":\"$SKU\",\"nombre\":\"Prueba CRUD\",\"idCategoria\":1,\"idPlataforma\":1,\"precio\":499.5,\"stock\":3,\"stockMinimo\":1}")
ID=$(echo "$RES" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
echo "  API respondio id=$ID"
[ -n "$ID" ] || fail "La API no devolvio el id del registro creado"
echo "  Oracle: $(oracle "SELECT ID_PRODUCTO||' | '||SKU||' | '||NOMBRE||' | '||PRECIO FROM PRODUCTOS WHERE ID_PRODUCTO=$ID;")"
[ "$(oracle "SELECT COUNT(*) FROM PRODUCTOS WHERE SKU='$SKU';" | tr -d '[:space:]')" = 1 ] && pass "Fila insertada en Oracle" || fail "No se encontro la fila"

echo "== 3. UPDATE (id=$ID)"
curl -sf -X PUT "$API/products/$ID" -H 'Content-Type: application/json' \
  -d "{\"sku\":\"$SKU\",\"nombre\":\"Prueba CRUD Editada\",\"idCategoria\":2,\"idPlataforma\":4,\"precio\":650,\"stock\":20,\"stockMinimo\":2}" >/dev/null
ROW=$(oracle "SELECT NOMBRE||'|'||PRECIO||'|'||STOCK FROM PRODUCTOS WHERE ID_PRODUCTO=$ID;")
echo "  Oracle: $ROW"
[ "$ROW" = "Prueba CRUD Editada|650|20" ] && pass "Fila modificada en Oracle" || fail "Valores no coinciden"

echo "== 4. Validaciones y restricciones"
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/products" -H 'Content-Type: application/json' -d '{"sku":"x","nombre":"","precio":-1}')
[ "$C" = 400 ] && pass "Datos invalidos rechazados (HTTP 400)" || fail "Esperaba 400, obtuve $C"
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/products" -H 'Content-Type: application/json' \
  -d "{\"sku\":\"$SKU\",\"nombre\":\"Duplicado\",\"idCategoria\":1,\"idPlataforma\":1,\"precio\":1,\"stock\":1}")
[ "$C" = 409 ] && pass "SKU duplicado rechazado por UNIQUE de Oracle (HTTP 409, ORA-00001)" || fail "Esperaba 409, obtuve $C"
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/products" -H 'Content-Type: application/json' \
  -d '{"sku":"NX-FK-TEST","nombre":"FK invalida","idCategoria":999,"idPlataforma":1,"precio":1,"stock":1}')
[ "$C" = 400 ] && pass "Categoria inexistente rechazada por FK de Oracle (HTTP 400, ORA-02291)" || fail "Esperaba 400, obtuve $C"

echo "== 5. DELETE (id=$ID)"
C=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$API/products/$ID")
[ "$C" = 204 ] && pass "DELETE respondio 204" || fail "Esperaba 204, obtuve $C"
[ "$(oracle "SELECT COUNT(*) FROM PRODUCTOS WHERE ID_PRODUCTO=$ID;" | tr -d '[:space:]')" = 0 ] && pass "La fila ya no existe en Oracle" || fail "La fila sigue existiendo"
DELETED_ID=$ID; ID=""
C=$(curl -s -o /dev/null -w '%{http_code}' "$API/products/$DELETED_ID")
[ "$C" = 404 ] && pass "GET del registro eliminado -> 404" || fail "Esperaba 404, obtuve $C"

echo "== 6. Estado final"
echo "  Registros de prueba restantes (SKU NX-TEST-%): $(oracle "SELECT COUNT(*) FROM PRODUCTOS WHERE SKU LIKE 'NX-TEST-%';" | tr -d '[:space:]')"
echo "  Total de productos en Oracle: $(oracle "SELECT COUNT(*) FROM PRODUCTOS;" | tr -d '[:space:]')"

echo
echo "TODAS LAS PRUEBAS PASARON ($TARGET)"
