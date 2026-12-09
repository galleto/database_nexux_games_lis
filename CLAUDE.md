# CLAUDE.md: NEXUS GAMES

Proyecto académico (Taller de Base de Datos, Unidad 6). Rúbrica: esquema correcto 25%, **conexión con una tabla 50%**, insert/update/delete 8.3% c/u. **Sin manual no se califica.**

## Reglas permanentes
- Oracle Database es obligatorio. Nunca sustituir por otra base de datos, simular conexiones ni usar datos falsos o en memoria.
- No marcar nada como terminado sin probarlo contra Oracle real. Registrar el resultado en `docs/PROGRESS.md`.
- Mantener `docs/manual/MANUAL.md` al día con los pasos reales. Regenerar el PDF con `scripts/build-manual.js`.
- No inventar capturas, resultados ni datos personales (la portada usa marcadores `[PENDIENTE]`).
- Nunca imprimir ni hacer commit de secretos: `backend/.env` y los wallets están en `.gitignore`.
- **No hacer `git push`.** El usuario gestiona GitHub.
- No tocar el contenedor Docker previo `oracle-xe` del usuario; el del proyecto es `nexus-oracle`.

## Entorno
- Node.js vía nvm: `source ~/.nvm/nvm.sh` antes de usar node/npm.
- Oracle: contenedor `nexus-oracle` (21c XE), `localhost:1521/XEPDB1`, usuario `NEXUS_APP`.
- SQL*Plus: `docker exec -i -e PW=... nexus-oracle bash -c 'sqlplus -s "NEXUS_APP/$PW@localhost:1521/XEPDB1"'` (la contraseña sale de `backend/.env`).

## Comandos
- Backend: `cd backend && npm run dev` (:4000) · `npm run test:connection` · `npm run typecheck`
- Frontend: `cd frontend && npm run dev` (:3000) · `npm run build`
- Pruebas: `scripts/test-crud.sh` (requiere la API corriendo)

## Arquitectura
- `backend/src/config/db.ts`: pool de node-oracledb (Thin). `repositories/` es el ÚNICO lugar con SQL; siempre usar bind variables.
- Frontend: Next.js con `rewrites` de `/api/*` hacia el backend (`BACKEND_URL`). Componentes cliente; sin acceso directo a Oracle.
- Next.js 16 tiene cambios incompatibles con versiones anteriores: consultar `frontend/node_modules/next/dist/docs/` antes de usar APIs nuevas.
