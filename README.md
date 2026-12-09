# NEXUS GAMES

**Enterprise Video Game Inventory Management System**: proyecto final de *Taller de Base de Datos* (Unidad 6), Ingeniería en Sistemas Computacionales.

Sistema web para administrar el catálogo y las existencias de una distribuidora de videojuegos, conectado a **Oracle Database** mediante **Node.js + node-oracledb**.

- 📘 **Manual técnico (obligatorio):** [`docs/manual/MANUAL_NEXUS_GAMES.pdf`](docs/manual/MANUAL_NEXUS_GAMES.pdf) · fuente: [`docs/manual/MANUAL.md`](docs/manual/MANUAL.md)
- ✅ Estado y pruebas: [`docs/PROGRESS.md`](docs/PROGRESS.md) · Decisiones: [`docs/DECISIONS.md`](docs/DECISIONS.md)

## Stack

| Capa | Tecnología |
|---|---|
| Base de datos | Oracle Database 21c XE (Docker `gvenzl/oracle-xe:21-slim`) |
| Conexión | node-oracledb 26 (modo Thin, sin Instant Client) |
| Backend | Node.js · Express 5 · TypeScript · Zod |
| Frontend | Next.js 16 · React 19 · Tailwind CSS 4 |

## Inicio rápido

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

## Oracle Cloud (opcional)

El backend también se conecta a Oracle Autonomous Database 26ai con wallet (mTLS), usando `DB_ENV=cloud` y `backend/.env.cloud`. Prueba de conexión de solo lectura: `cd backend && npm run test:cloud`. Guía completa en [`docs/ORACLE_CLOUD.md`](docs/ORACLE_CLOUD.md).

## Despliegue (Render + Vercel)

El backend se publica en Render y el frontend en Vercel. El sitio pide usuario y contraseña (Basic Auth), y Vercel se comunica con Render mediante una clave secreta (`x-api-key`). Guía completa: [`docs/DEPLOY.md`](docs/DEPLOY.md). Pruebas de seguridad: `bash scripts/test-security.sh`.

## API

| Método | Ruta | SQL |
|---|---|---|
| GET | `/api/health` | `SELECT ... FROM DUAL` |
| GET | `/api/products?q=` | `SELECT` + `JOIN` |
| GET | `/api/products/:id` | `SELECT ... WHERE` |
| POST | `/api/products` | `INSERT ... RETURNING` |
| PUT | `/api/products/:id` | `UPDATE` |
| DELETE | `/api/products/:id` | `DELETE` |
| GET | `/api/categories` · `/api/platforms` · `/api/stats` | catálogos e indicadores |

## Pruebas

```bash
scripts/test-crud.sh     # CRUD por API + verificación directa en Oracle (SQL*Plus)
```

`scripts/ui-e2e.js` (Playwright) prueba el CRUD desde la interfaz. Las salidas reales están en `docs/evidencias/`.

## Estructura

```
backend/    API REST (config → repositories → controllers → routes)
frontend/   Interfaz Next.js
database/   Scripts SQL 00–04 + reset_schema.sql
scripts/    Pruebas y generación del PDF del manual
docs/       Manual, evidencias, capturas, decisiones, progreso
```

## Seguridad

- `backend/.env` y cualquier wallet de Oracle están en `.gitignore`. **No subirlos.**
- La aplicación usa el usuario `NEXUS_APP` (no SYS/SYSTEM) y consultas con *bind variables*.
