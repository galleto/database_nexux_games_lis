# Conexión con Oracle Autonomous Database 26ai (Oracle Cloud)

El backend puede conectarse a dos entornos con el **mismo código**. La variable `DB_ENV` elige cuál:

| `DB_ENV` | Base de datos | Archivo de variables | Cadena de conexión |
|---|---|---|---|
| `local` (predeterminado) | Oracle XE 21c en Docker (`nexus-oracle`) | `backend/.env` | Easy Connect `localhost:1521/XEPDB1` |
| `cloud` | Autonomous Database `NEXUSGAMES` (Phoenix, `us-phoenix-1`) | `backend/.env.cloud` | Alias TNS `nexusgames_tp` |

En modo `cloud`, de `backend/.env` solo se toman las variables que **no** empiezan con `DB_` (por ejemplo `PORT` y `CORS_ORIGIN`). Así las credenciales locales nunca se mezclan con las de la nube. Los dos archivos están en `.gitignore` (regla `.env.*`).

## Compatibilidad del driver

- El proyecto usa node-oracledb **26.1.0 en modo Thin**, sin Oracle Instant Client.
- Con autenticación mTLS, el modo Thin necesita el archivo **`ewallet.pem`** del wallet y la contraseña que se eligió al descargarlo. El wallet de `NEXUSGAMES` incluye ese archivo, y el driver instalado lo busca con ese nombre (`lib/thin/sqlnet/constants.js`).
- El modo Thin lee `tnsnames.ora` desde la carpeta indicada en `configDir` para resolver el alias `nexusgames_tp`. **No usa** `cwallet.sso` ni `sqlnet.ora`.
- La compatibilidad final se confirma al ejecutar `npm run test:cloud`, que muestra la versión real del servidor.

## Pasos de configuración

1. **Descargar el wallet.** En la consola de OCI: Autonomous Database → `NEXUSGAMES` → *Database connection* → *Download wallet* (tipo *Instance wallet*). Elegir una contraseña para el wallet.
2. **Extraerlo fuera del repositorio**, con permisos restringidos:
   ```bash
   mkdir -p ~/.config/nexus-games/oracle-wallet
   unzip -o ~/Downloads/Wallet_NEXUSGAMES.zip -d ~/.config/nexus-games/oracle-wallet
   chmod 700 ~/.config/nexus-games ~/.config/nexus-games/oracle-wallet
   chmod 600 ~/.config/nexus-games/oracle-wallet/*
   ```
3. **Crear `backend/.env.cloud.admin`** con el bloque CLOUD de `backend/.env.example` y las credenciales de ADMIN. Este archivo lo usa solo `npm run cloud:setup`. Para una primera prueba de conexión también se puede copiar como `backend/.env.cloud`; `--apply` lo reemplaza después por `NEXUS_APP`:
   ```dotenv
   DB_USER=ADMIN
   DB_PASSWORD=...                       # contraseña del usuario de la base autónoma
   DB_CONNECT_STRING=nexusgames_tp
   DB_WALLET_LOCATION=~/.config/nexus-games/oracle-wallet
   DB_WALLET_PASSWORD=...                # contraseña elegida al descargar el wallet
   ```
   `DB_WALLET_LOCATION` acepta `~`. El backend **no** debe usar ADMIN de forma permanente: ver la sección "Preparación del esquema en la nube".
4. **Revisar el acceso de red.** Si la base autónoma tiene una lista de control de acceso (ACL), la IP pública del equipo debe estar permitida.
5. **Probar la conexión**, en modo de solo lectura:
   ```bash
   cd backend
   npm run test:cloud
   ```
   La prueba hace lo siguiente:
   1. Comprueba que existan `tnsnames.ora` y `ewallet.pem`, sin leer su contenido.
   2. Abre una conexión y ejecuta `SELECT 1 FROM DUAL`.
   3. Muestra el nombre de la base de datos, el usuario de la sesión, el servicio y la versión del servidor.
   4. Cierra la conexión.

   No crea, modifica ni borra nada, y nunca imprime contraseñas ni contenido del wallet.
6. **Arrancar la API contra la nube** (más adelante, cuando el esquema exista allí):
   ```bash
   DB_ENV=cloud npm run dev
   ```
   `GET /api/health` devuelve `"environment": "cloud"`.

## Errores frecuentes

| Error | Causa probable |
|---|---|
| `[config] Variables ... faltantes (DB_ENV=cloud)` | Falta `backend/.env.cloud` o alguna variable en él |
| `Falta ewallet.pem en DB_WALLET_LOCATION` | El wallet no se extrajo en esa carpeta |
| `NJS-516` / `NJS-517` | No se encuentra `tnsnames.ora` o el alias no existe en él |
| `ORA-28759` o un error de descifrado del PEM | `DB_WALLET_PASSWORD` incorrecta |
| `ORA-01017` | Usuario o contraseña de la base incorrectos |
| Tiempo de espera agotado / `NJS-503` | La ACL de red bloquea la IP, o la base autónoma está detenida |

## Preparación del esquema en la nube (usuario NEXUS_APP)

### Inventario del esquema (scripts de `database/`)

| Tipo | Objetos |
|---|---|
| Tablas (3) | `CATEGORIAS`, `PLATAFORMAS`, `PRODUCTOS` |
| Secuencias (3) | `SEQ_CATEGORIAS`, `SEQ_PLATAFORMAS`, `SEQ_PRODUCTOS` (`START WITH 1`, `NOCACHE`) |
| Triggers (3) | `TRG_CATEGORIAS_ID`, `TRG_PLATAFORMAS_ID`, `TRG_PRODUCTOS_ID`. Son `BEFORE INSERT` y asignan `NEXTVAL` cuando el ID llega nulo |
| Índices (8) | 3 de las PK, 3 de las UNIQUE y 2 sobre las FK (`IX_PRODUCTOS_CATEGORIA`, `IX_PRODUCTOS_PLATAFORMA`) |
| Restricciones (23) | 3 PK, 3 UNIQUE (`NOMBRE` en cada catálogo y `SKU`), 11 NOT NULL, 4 CHECK (precio ≥ 0, stock ≥ 0, stock mínimo ≥ 0, formato de `SKU` con `REGEXP_LIKE`), 2 FK |
| Relaciones | `PRODUCTOS.ID_CATEGORIA` → `CATEGORIAS` y `PRODUCTOS.ID_PLATAFORMA` → `PLATAFORMAS`. Ambas son N:1, sin `ON DELETE CASCADE`: borrar un catálogo con productos da `ORA-02292` |
| Comentarios | 1 de tabla y 3 de columna en `PRODUCTOS` |
| Datos (`03_seed_data.sql`) | 7 categorías, 4 plataformas y 10 productos. **No forman parte de esta fase** |

### Permisos que necesita realmente la aplicación

El backend (`repositories/`) solo ejecuta las siguientes sentencias:
- `SELECT` sobre las 3 tablas, incluidos `JOIN` y `COUNT`.
- `INSERT`, `UPDATE` y `DELETE` sobre `PRODUCTOS`.
- `SELECT ... FROM DUAL` con `SYSTIMESTAMP`, `USER` y `SYS_CONTEXT`.

Como `NEXUS_APP` es **dueño** de sus tablas, puede hacer todo eso sin privilegios adicionales. `DUAL` y `SYS_CONTEXT` son públicos. Lo único indispensable es:

| Privilegio | Motivo |
|---|---|
| `CREATE SESSION` | Iniciar sesión |
| `QUOTA 100M ON DATA` | Guardar filas. Los segmentos pertenecen al dueño de las tablas. ADB no tiene tablespace `USERS` |

`NEXUS_APP` **no recibe** `CREATE TABLE/SEQUENCE/TRIGGER/VIEW` ni los roles `CONNECT`, `RESOURCE` o `DWROLE`. Tampoco recibe ningún privilegio `ANY`. ADMIN crea los objetos dentro del esquema `NEXUS_APP` usando `ALTER SESSION SET CURRENT_SCHEMA`. En local, la imagen de Docker le dio `CONNECT` y `RESOURCE` a `NEXUS_APP`, que es más de lo necesario. Ese entorno no se cambió.

Como dueño, `NEXUS_APP` todavía podría borrar o alterar sus propias tablas. Para eliminar también esa posibilidad haría falta un segundo usuario, solo dueño y sin sesión, y conceder a `NEXUS_APP` únicamente `SELECT/INSERT/UPDATE/DELETE` sobre él. No se hizo para conservar el mismo modelo que en local.

### Compatibilidad con Oracle 26ai (servidor 23.26.4, `compatible=23.5.0`)

| Elemento | Resultado |
|---|---|
| `NUMBER`, `VARCHAR2`, `DATE`, `DEFAULT SYSDATE` | Compatibles |
| PK, UNIQUE, NOT NULL, CHECK con `REGEXP_LIKE`, FK con nombre | Compatibles |
| `CREATE SEQUENCE ... NOCACHE` y triggers `BEFORE INSERT ... WHEN` | Compatibles. `NOCACHE` es algo más lento en ADB, que funciona sobre RAC, pero es irrelevante con este volumen |
| `COMMENT ON` | Compatible |
| `SEARCH_CONDITION_VC` (en `04_validation_queries.sql`) | Compatible (disponible desde 12c) |
| Tablespace `USERS` en `database/00_create_user.sql` | **No compatible**: ADB solo tiene `DATA`. Por eso existe `database/cloud/00_create_app_user.sql` |
| `SET DEFINE OFF` / `@@` | Son comandos de SQL*Plus, no de SQL. `cloud-setup.ts` los interpreta: ignora `SET` y resuelve `@@` |
| Contraseña del usuario | Debe cumplir `CLOUD_VERIFY_FUNCTION`: de 12 a 30 caracteres, con mayúscula, minúscula y dígito, sin `"`. La contraseña generada tiene 24 caracteres |

Los scripts `01_create_tables.sql` y `02_sequences.sql` se reutilizan **sin cambios**.

### Scripts

- `database/cloud/00_create_app_user.sql`: es **idempotente**.
  - Crea `NEXUS_APP` solo si no existe y no cambia su contraseña si ya existe.
  - `ALTER USER ... QUOTA` y `GRANT` se pueden repetir sin error.
  - La contraseña llega como bind `:app_password`.
- `database/cloud/01_create_schema.sql`: ejecuta `ALTER SESSION SET CURRENT_SCHEMA = NEXUS_APP` y después `@@../01_create_tables.sql` y `@@../02_sequences.sql`. No incluye datos.
- `backend/scripts/cloud-setup.ts` (`npm run cloud:setup`) los ejecuta como ADMIN y tiene tres modos:
  - `--dry-run` no se conecta; solo lista las 19 sentencias.
  - `--check` es de solo lectura: muestra el usuario, los privilegios, las cuotas y los objetos.
  - `--apply` aplica los dos pasos:
    1. Ejecuta el script del usuario. Si el usuario no existía, genera una contraseña aleatoria y escribe `backend/.env.cloud` con `NEXUS_APP`, con permisos 600. Nunca la imprime.
    2. Crea el esquema **solo si no existe ninguno** de los 17 objetos esperados. Si ya están los 17, no hace nada. Si hay una cantidad parcial, se detiene sin tocar nada.

    Nunca ejecuta `DROP` ni `DELETE`, y termina con una verificación.

### Credenciales (todas fuera de Git, con permisos 600)

| Archivo | Contenido | Uso |
|---|---|---|
| `backend/.env.cloud.admin` | ADMIN + wallet | Solo `npm run cloud:setup` |
| `backend/.env.cloud` | `NEXUS_APP` + wallet (lo genera `--apply`) | Backend (`DB_ENV=cloud`) y `npm run test:cloud` |

### Comandos

```bash
cd backend
npm run cloud:setup -- --dry-run     # revisar las sentencias
npm run cloud:setup -- --check       # estado actual (solo lectura)
npm run cloud:setup -- --apply       # crear NEXUS_APP y el esquema (sin datos)
npm run test:cloud                   # debe mostrar "Usuario : NEXUS_APP"
```

### Catálogo de videojuegos reales (aplicado el 2026-12-09)

`npm run cloud:catalog -- --dry-run | --check | --apply` ejecuta `database/05_catalogo_real.sql` como `NEXUS_APP`.
- Solo admite UPDATE e INSERT condicionales.
- Exige que el estado previo sea INICIAL (10 SKUs ficticios) o APLICADO (18 SKUs reales); con cualquier otro se detiene sin cambios.
- Verifica conteos, IDs y relaciones antes del COMMIT y hace ROLLBACK si algo falla.
- Una segunda ejecución afecta 0 filas.

Detalle del catálogo y descripciones: `docs/CATALOGO.md`. Los precios son demostrativos.

### Carga de datos y pruebas CRUD en la nube (ejecutadas el 2026-12-09)

Todas las operaciones se ejecutan como `NEXUS_APP` con `DB_ENV=cloud`. Los scripts se detienen si la sesión es otro usuario (`scripts/lib/cloud-session.ts`).

```bash
cd backend
npm run cloud:seed                          # carga 03_seed_data.sql (solo si las tablas están vacías)
DB_ENV=cloud PORT=4100 npm run dev          # API contra la nube
cd .. && DB_ENV=cloud bash scripts/test-crud.sh
```

- `cloud:seed`:
  - Solo admite `INSERT` y `COMMIT`.
  - Ejecuta todo en una transacción y hace `ROLLBACK` si algo falla.
  - Si ya hay datos, no hace nada.
- `scripts/test-crud.sh` con `DB_ENV=cloud`:
  1. Exige que `/api/health` responda `"environment":"cloud"` y `"USUARIO":"NEXUS_APP"`. Así nunca escribe en la base local. Envía la cabecera `x-api-key`, que toma de `backend/.env.cloud` (ver `docs/DEPLOY.md`).
  2. Verifica cada operación directamente en Oracle con `backend/scripts/db-query.ts`, que solo permite SELECT y conecta como `NEXUS_APP`.
  3. Usa un registro identificable (`NX-TEST-hhmmss`) y borra solo ese registro, por su ID. También lo hace si la prueba se interrumpe (`trap`).
- Resultados: 13/13 comprobaciones correctas y 0 registros de prueba restantes. Ver `docs/evidencias/prueba-crud-cloud.txt`.

## Estado del despliegue (2026-12-09)

- Oracle Cloud es la base de datos de producción. La API está publicada en Render (`https://nexus-games-api.onrender.com`) y el frontend en Vercel (`https://database-nexux-games-lis.vercel.app`). Guía: `docs/DEPLOY.md`.
- El entorno local (Docker, Oracle XE) se conserva para desarrollo y pruebas con escrituras, y no se modificó.
