# Despliegue de NEXUS GAMES (Render + Vercel + Oracle Autonomous Database)

| Componente | Servicio | Plan |
|---|---|---|
| Base de datos | Oracle Autonomous Database 26ai `NEXUSGAMES` (us-phoenix-1, mTLS) | Always Free (ya funcionando) |
| Backend (Express + node-oracledb Thin) | Render, Web Service `nexus-games-api` | Free |
| Frontend (Next.js 16) | Vercel | Hobby (gratis) |

Node.js **24** en ambos servicios: `engines.node = "24.x"` en los dos `package.json`, y `NODE_VERSION=24` en Render.

## Cómo se protege la aplicación

```
Navegador ──(usuario/contraseña, Basic Auth)──▶ Vercel (Next.js, src/proxy.ts)
                                                  │ quita las credenciales del usuario y las cookies
                                                  │ agrega x-api-key (secreto) y x-nexus-client-ip
                                                  ▼
                                           Render (Express) ──mTLS (wallet)──▶ Oracle (NEXUS_APP)
```

- **Usuarios.** Al abrir el sitio, el navegador pide usuario y contraseña (`APP_USER` / `APP_PASSWORD`, variables de Vercel). Sin credenciales válidas no carga ninguna página ni responde `/api`.
- **Vercel → Render.** `src/proxy.ts` reenvía `/api/*` a `BACKEND_URL` con la cabecera `x-api-key`. Express exige esa clave en **todas** las rutas y responde 401 si falta o es incorrecta; la única excepción es `GET /api/healthz`. Por eso, llamar directamente a la URL de Render no permite leer ni escribir nada.
- **Límite de peticiones (Express).** 120 peticiones por minuto en general y 30 escrituras por minuto, por visitante. Al superarlo responde 429 con `Retry-After`.
  - Las peticiones sin clave se cuentan por IP.
  - Las que llegan por Vercel se cuentan por la IP real del visitante. El backend solo confía en esa cabecera cuando la clave es válida.
- **Falla cerrado.**
  - En la nube, la API no arranca sin `API_KEY` (de al menos 32 caracteres).
  - En producción, el frontend responde 503 si faltan `APP_USER`, `APP_PASSWORD` o `API_KEY`.
  - El build de Vercel falla si falta `BACKEND_URL` o si no usa `https://`.
- **Health check.** `/api/healthz` responde 200 `{"status":"ok"}` al instante. No consulta Oracle, no exige clave y no consume cuota del límite de peticiones. El estado real de la base se ve en `/api/health` (protegido) y en el log de arranque.
- **Datos internos.** `/api/healthz` solo responde `{"status":"ok"}`. En la nube, `/api/health` (protegido) no muestra el nombre interno del servicio de Oracle. Las credenciales y la clave nunca llegan al navegador.

## 0. Antes de empezar

1. **Contraseñas.** Cambiar la contraseña de ADMIN en OCI (se compartió en un chat). Opcionalmente, descargar un wallet nuevo con otra contraseña.
2. **Acceso de red de la base de datos.** En OCI, revisar en *Autonomous Database → NEXUSGAMES → Network* si hay una lista de control de acceso (ACL).
   - Si dice *Secure access from everywhere*, Render puede conectarse.
   - Si hay ACL, hay que agregar las IPs de salida de Render, que aparecen en el panel del servicio (*Connect → Outbound*).
3. **Estado de la base.** Debe estar en estado *Available*. Always Free la detiene tras **7 días sin actividad**.
4. **Generar los secretos** en una terminal propia. Guardarlos en un gestor de contraseñas, no en el repo:
   ```bash
   openssl rand -hex 32          # API_KEY (la misma en Render y en Vercel)
   openssl rand -base64 18       # APP_PASSWORD
   ```

## 1. Backend en Render

1. **Crear el servicio.** *New → Blueprint* → seleccionar el repositorio. Render lee `render.yaml`, en la raíz del repo, y crea el servicio `nexus-games-api`:
   - Root Directory `backend`, plan Free, región Oregon.
   - Build: `npm ci --include=dev && npm run build`.
   - Start: `npm start`, que ejecuta `node dist/server.js`.
   - Health check: `/api/healthz`. Responde sin consultar Oracle, así que el deploy no depende de la base.
2. **Variables secretas.** Render las pide al crear el Blueprint, porque están marcadas `sync: false`:

   | Variable | Valor |
   |---|---|
   | `DB_PASSWORD` | Contraseña de `NEXUS_APP` (la de `backend/.env.cloud`) |
   | `DB_WALLET_PASSWORD` | Contraseña del wallet |
   | `API_KEY` | La clave generada en el paso 0 |
   | `CORS_ORIGIN` | De momento `https://placeholder.vercel.app`; se corrige en el paso 3 |

   El Blueprint ya trae los demás valores: `NODE_VERSION=24`, `DB_ENV=cloud`, `DB_USER=NEXUS_APP`, `DB_CONNECT_STRING=nexusgames_tp`, `DB_WALLET_LOCATION=/etc/secrets` y `TRUST_PROXY=1`.
3. **Secret Files (el wallet).** En *Environment → Secret Files*, subir **solo dos archivos** desde `~/.config/nexus-games/oracle-wallet/`, con su nombre exacto:
   - `tnsnames.ora`, que resuelve el alias `nexusgames_tp`.
   - `ewallet.pem`, el certificado y la clave para mTLS. Está protegido con `DB_WALLET_PASSWORD`.

   Render los publica en `/etc/secrets/`. Los otros archivos del wallet no se necesitan en modo Thin.

   > La documentación del plan Free no incluye Secret Files entre sus limitaciones (escalado, discos, edge caching, jobs, SSH), pero tampoco lo confirma de forma explícita. **Si el panel no permite subirlos, detenerse**: la alternativa (`walletContent`) requiere un cambio de código aún no implementado.
4. **Desplegar.** *Manual Deploy → Deploy latest commit*; `autoDeployTrigger` está en `off`. En el log deben aparecer estas líneas:
   ```
   [oracle] Pool creado (node-oracledb 26.1.0, modo Thin, entorno cloud) -> nexusgames_tp
   [api] NEXUS GAMES API escuchando en el puerto 10000 (/api) - requiere x-api-key
   [oracle] Conexion verificada como NEXUS_APP (... ms)
   ```
   En modo Thin, "Pool creado" **no prueba la conexión**, porque el pool abre las conexiones en segundo plano. La prueba es la línea "Conexion verificada". Si en su lugar aparece `[oracle] ERROR: no se pudo abrir una conexion ... -> CODIGO: mensaje`, el código indica la causa:

   | Código | Causa probable |
   |---|---|
   | `NJS-040` (queueTimeout de 15 s) o `NJS-510` | Red bloqueada: la ACL de la base no permite las IPs de Render, o la base está detenida |
   | `NJS-503` / `NJS-511` | Conexión rechazada: host o puerto incorrecto, o la base está detenida |
   | `ORA-01017` | Usuario o contraseña incorrectos (`DB_USER` / `DB_PASSWORD`) |
   | Error de lectura del wallet o del PEM | Faltan los Secret Files, tienen otro nombre, o `DB_WALLET_PASSWORD` es incorrecta |

   Mientras Oracle no responda, `/api/healthz` sigue en 200 y `/api/*` responde 503 en un máximo de 15 s.

   **Por qué casi siempre aparece `NJS-040`.** El alias del wallet trae `retry_count=20` y `retry_delay=3`, así que cualquier fallo de DNS, TCP o TLS (incluida una contraseña del wallet incorrecta o un PEM alterado) se reintenta durante más de 60 s, y el pool solo informa `NJS-040`. Por eso, cuando la verificación falla, el servidor ejecuta automáticamente un **diagnóstico por etapas** (`backend/src/config/oracleDiagnostics.ts`) y escribe líneas `[diag]`:

   | Paso | Qué comprueba | Si falla |
   |---|---|---|
   | 1/6 Archivos | Existen `tnsnames.ora` y `ewallet.pem`, alias presente, estructura del PEM y huellas SHA-256 cortas | Revisar los Secret Files: nombres exactos y contenido |
   | 2/6 Wallet | `DB_WALLET_PASSWORD` descifra la clave privada (sin red); avisa si el valor tiene comillas o espacios | Contraseña del wallet incorrecta o PEM alterado |
   | 3/6 DNS | El host del alias resuelve (5 s máx.) | DNS de la red de salida o alias incorrecto |
   | 4/6 TCP | El puerto acepta conexiones (5 s máx.) | Bloqueo de red de salida o ACL de la base |
   | 5/6 TLS/mTLS | Handshake con el certificado del wallet, como el driver (8 s máx.) | Certificado o clave del wallet rechazados, wallet rotado |
   | 6/6 Oracle | Sesión real como `NEXUS_APP`, con `retry_count=0` solo en una copia en memoria (20 s máx.) | `ORA-01017` = usuario/contraseña; `ORA-12514/12506` = servicio; `ORA-28000` = cuenta bloqueada |

   La última línea, `[diag] RESULTADO: ...`, indica el primer paso que falló. Para comparar los Secret Files con los archivos locales, ejecutar `npm run diag:oracle` en `backend/` y comparar las huellas `sha256=` del paso 1: si `sha256` difiere pero `normalizada` coincide, solo cambiaron los finales de línea o los espacios al final, y el contenido es el mismo; si también difiere `normalizada`, el archivo de Render está alterado o es de otro wallet. Para ejecutar el diagnóstico aunque la conexión funcione, agregar `DIAG_ORACLE=1` en Render y quitarla después (cualquier otro valor se interpreta como `0`). El diagnóstico no imprime contraseñas, hosts, IPs, nombres de servicio ni contenido del wallet.
5. **Verificar:**
   ```bash
   curl https://<servicio>.onrender.com/api/healthz            # {"status":"ok"}
   curl -i https://<servicio>.onrender.com/api/products        # 401 (sin clave)
   ```

## 2. Frontend en Vercel

1. *Add New → Project* → importar el repositorio. En **Root Directory** poner `frontend`; Vercel detecta Next.js.
2. *Settings → Node.js Version*: **24.x**. También se toma de `engines`.
3. **Environment Variables**, para Production y Preview:

   | Variable | Valor |
   |---|---|
   | `BACKEND_URL` | `https://<servicio>.onrender.com` (sin barra final). Obligatoria para el build |
   | `API_KEY` | La misma clave que en Render |
   | `APP_USER` | Usuario de acceso, por ejemplo `nexus` |
   | `APP_PASSWORD` | La contraseña generada en el paso 0 |

   Ninguna lleva el prefijo `NEXT_PUBLIC_`, así que todas se quedan en el servidor. Un cambio en ellas requiere *Redeploy*.
4. **Desplegar** y anotar la URL final, por ejemplo `https://nexus-games.vercel.app`.

## 3. Ajuste cruzado

En Render, cambiar `CORS_ORIGIN` por la URL final de Vercel y volver a desplegar. El navegador nunca llama a Render directamente, así que CORS es solo una protección adicional.

## 4. Verificación en producción

1. **Acceso al sitio.** Abrir la URL de Vercel: debe aparecer la ventana de inicio de sesión. Con credenciales incorrectas se repite; con las correctas carga el dashboard con los 18 videojuegos y el indicador "Oracle conectado".
2. **CRUD desde la interfaz.** Crear un producto con SKU identificable (`NX-TEST-PROD-1`), editarlo y eliminarlo.
3. **Backend sin clave.** Comprobar que `GET`, `POST` y `DELETE` directos a Render responden 401.
4. **Primera visita del día.** El plan Free de Render se apaga tras 15 minutos sin tráfico, y la primera petición tarda unos 30–60 s. Vercel espera hasta 120 s. **Abrir la app un minuto antes de una presentación.**

## Pruebas locales equivalentes

Se realizaron antes del despliegue, contra Oracle Cloud como `NEXUS_APP`, con Node 24:

```bash
cd backend && npm run typecheck && npm run build
cd ../frontend && npx tsc --noEmit && npx next build       # requiere frontend/.env.local
# API (4100), API con límites bajos (4101) y frontend (3100):
DB_ENV=cloud PORT=4100 npm run dev                          # en backend/
DB_ENV=cloud PORT=4101 RATE_LIMIT_MAX=5 RATE_LIMIT_WRITE_MAX=2 npm run dev
npx next start -p 3100                                      # en frontend/
bash scripts/test-security.sh                               # autenticación y límite de peticiones
DB_ENV=cloud bash scripts/test-crud.sh                      # CRUD con la clave
```

Evidencias: `docs/evidencias/prueba-seguridad.txt` y `docs/evidencias/prueba-crud-cloud.txt`.

## Limitaciones conocidas

- **Basic Auth no tiene "cerrar sesión".** El navegador recuerda las credenciales hasta cerrarlo. Es un solo usuario compartido, adecuado para una demostración.
- **El límite de peticiones vive en memoria.** Se reinicia cuando Render reinicia o apaga el servicio. Es suficiente con una sola instancia.
- **El inicio de sesión de Vercel no tiene límite de intentos propio.** Se mitiga con una contraseña larga y aleatoria. Las llamadas a la API sí tienen límite.
- **Plan Free de Render:** se apaga tras 15 minutos de inactividad. **Oracle Always Free:** se detiene tras 7 días sin actividad.
