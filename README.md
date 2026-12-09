# NEXUS GAMES

**Enterprise Video Game Inventory Management System**: proyecto final de *Taller de Base de Datos* (Unidad 6), Ingeniería en Sistemas Computacionales.

Sistema web para administrar el catálogo y las existencias de una distribuidora de videojuegos, conectado a **Oracle Autonomous Database 26ai (Oracle Cloud)** mediante **Node.js + node-oracledb** con autenticación mTLS.

```
Usuario → Next.js (Vercel) → Express (Render) → node-oracledb Thin + mTLS → Oracle Cloud (NEXUS_APP)
```

- 📘 **Manual técnico (obligatorio):** [`docs/manual/MANUAL_NEXUS_GAMES.pdf`](docs/manual/MANUAL_NEXUS_GAMES.pdf) · fuente: [`docs/manual/MANUAL.md`](docs/manual/MANUAL.md)
- ✅ Estado y pruebas: [`docs/PROGRESS.md`](docs/PROGRESS.md) · Decisiones: [`docs/DECISIONS.md`](docs/DECISIONS.md)

## Stack

| Capa | Tecnología |
|---|---|
| Base de datos | **Oracle Autonomous Database 26ai** `NEXUSGAMES` (producción) · Oracle XE 21c en Docker (desarrollo) |
| Conexión | node-oracledb 26 (modo Thin, sin Instant Client; wallet mTLS en la nube) |
| Backend | Node.js · Express 5 · TypeScript · Zod |
| Frontend | Next.js 16 · React 19 · Tailwind CSS 4 |
| Hospedaje | Vercel (frontend) · Render (backend) · Oracle Cloud (base de datos) |

## Oracle Cloud (base de datos principal)

La base de producción es Oracle Autonomous Database 26ai con wallet (mTLS), usando `DB_ENV=cloud` y `backend/.env.cloud` (fuera de Git). La aplicación se conecta como `NEXUS_APP`, nunca como ADMIN.

```bash
cd backend
npm run test:cloud                   # prueba de conexión de solo lectura
DB_ENV=cloud PORT=4100 npm run dev   # API contra la nube
npm run diag:oracle                  # diagnóstico por etapas si la conexión falla
```

Guía completa en [`docs/ORACLE_CLOUD.md`](docs/ORACLE_CLOUD.md).

## Inicio rápido con Oracle XE local (desarrollo)

```bash
# 1. Oracle (primera vez: crea el contenedor y el usuario NEXUS_APP)
docker run -d --name nexus-oracle -p 1521:1521 \
  -e ORACLE_PASSWORD="<pw_sys>" -e APP_USER=NEXUS_APP -e APP_USER_PASSWORD="<pw_app>" \
  -v nexus-oracle-data:/opt/oracle/oradata gvenzl/oracle-xe:21-slim
#    Siguientes veces: docker start nexus-oracle

# 2. Esquema (cuando el log diga DATABASE IS READY TO USE!)
docker cp database/. nexus-oracle:/tmp/nexus/
docker exec -it nexus-oracle sqlplus NEXUS_APP/<pw_app>@localhost:1521/XEPDB1
#    SQL> @/tmp/nexus/01_create_tables.sql
#    SQL> @/tmp/nexus/02_sequences.sql
#    SQL> @/tmp/nexus/03_seed_data.sql

# 3. Backend
cd backend && cp .env.example .env   # completar DB_PASSWORD
npm install
npm run test:connection              # prueba real de conexión
npm run dev                          # http://localhost:4000/api

# 4. Frontend (otra terminal)
cd frontend && npm install && npm run dev   # http://localhost:3000
```

## Despliegue (Render + Vercel)

El backend está publicado en Render (`/api/healthz` público; el resto exige clave) y el frontend en Vercel: https://database-nexux-games-lis.vercel.app (backend: https://nexus-games-api.onrender.com). El sitio pide usuario y contraseña (Basic Auth), y Vercel se comunica con Render mediante una clave secreta (`x-api-key`). Guía completa: [`docs/DEPLOY.md`](docs/DEPLOY.md). Pruebas de seguridad: `bash scripts/test-security.sh`.

## API

| Método | Ruta | SQL |
|---|---|---|
| GET | `/api/healthz` | ninguno (público, para el health check de Render) |
| GET | `/api/health` | `SELECT ... FROM DUAL` |
| GET | `/api/products?q=` | `SELECT` + `JOIN` |
| GET | `/api/products/:id` | `SELECT ... WHERE` |
| POST | `/api/products` | `INSERT ... RETURNING` |
| PUT | `/api/products/:id` | `UPDATE` |
| DELETE | `/api/products/:id` | `DELETE` |
| GET | `/api/categories` · `/api/platforms` · `/api/stats` | catálogos e indicadores |

## Pruebas

```bash
DB_ENV=cloud bash scripts/test-crud.sh    # CRUD por API + verificación directa en Oracle Cloud (API en :4100)
bash scripts/test-crud.sh                 # lo mismo contra XE local (SQL*Plus)
SKIP_WRITES=1 bash scripts/test-security.sh   # Basic Auth, x-api-key y límites de peticiones
# Interfaz (Playwright): BASE, DB_TARGET=local|cloud, READONLY=1 para no escribir
BASE=http://localhost:3000 DB_TARGET=cloud READONLY=1 node scripts/ui-e2e.js
```

Las salidas reales están en `docs/evidencias/` y las capturas en `docs/screenshots/v2/`.

## Estructura

```
backend/    API REST (config → repositories → controllers → routes)
frontend/   Interfaz Next.js (Inicio, Catálogo, Arquitectura)
database/   Scripts SQL 00–05, reset_schema.sql y cloud/
scripts/    Pruebas y generación del PDF del manual
docs/       Manual, evidencias, capturas, decisiones, progreso
```

## Seguridad

- `backend/.env`, `backend/.env.cloud*`, `frontend/.env.local` y cualquier wallet de Oracle están en `.gitignore`. **No subirlos.** El wallet vive fuera del repositorio.
- La aplicación usa el usuario `NEXUS_APP` (no SYS/SYSTEM) y consultas con *bind variables*.
