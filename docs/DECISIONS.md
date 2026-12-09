# Registro de decisiones de arquitectura (ADR)

Formato: contexto → decisión → consecuencias. Fecha: 2026-12-09.

## ADR-01 · Oracle Database 21c XE local en Docker (en lugar de Oracle Cloud, por ahora)
- **Contexto:** la entrega es hoy (9–10 AM). La cuenta de Oracle Cloud está en registro y no está confirmada la disponibilidad de Autonomous Database Always Free en la *home region* Monterrey. La máquina de desarrollo ya tenía Docker activo y la imagen `gvenzl/oracle-xe:21-slim` descargada.
- **Decisión:** usar **Oracle Database 21c Express Edition** (Oracle real, gratuita) en un contenedor nuevo `nexus-oracle`, puerto 1521, volumen persistente `nexus-oracle-data`. No se tocó el contenedor previo `oracle-xe` del usuario.
- **Consecuencias:** la conexión es real y verificable de inmediato. El código es el mismo para Oracle Cloud: solo cambian las variables de entorno (`DB_CONNECT_STRING`, `DB_WALLET_*`). Migrar a la nube queda como trabajo P2.

## ADR-02 · node-oracledb en modo Thin
- **Decisión:** usar `oracledb` 26.1 (driver oficial de Oracle) en su modo Thin predeterminado.
- **Consecuencias:** no se instala Oracle Instant Client; `npm install` es suficiente. Soporta Autonomous Database con wallet (mTLS) si se migra.

## ADR-03 · Backend Express separado + frontend Next.js
- **Decisión:** API REST en Express 5 + TypeScript (`backend/`) con capas `config → repositories → controllers → routes`. Frontend Next.js 16 + Tailwind 4 (`frontend/`) que reenvía `/api/*` al backend mediante `rewrites`.
- **Consecuencias:** las credenciales de Oracle solo existen en el backend. El SQL vive únicamente en `repositories/`, lo que facilita explicar la conexión en el manual. El navegador no necesita CORS porque todo pasa por el mismo origen.

## ADR-04 · Esquema normalizado de 3 tablas
- **Contexto:** la propuesta inicial tenía `PLATAFORMA` y `CATEGORIA` como texto dentro de `PRODUCTOS`.
- **Decisión:** separar `CATEGORIAS` y `PLATAFORMAS` en tablas propias referenciadas por FK desde `PRODUCTOS` (3FN). Cada producto es un SKU = juego + plataforma.
- **Consecuencias:** se evitan datos repetidos y errores de captura ("PS5" vs "PlayStation 5"). El CRUD calificado se hace sobre `PRODUCTOS`; las otras tablas son catálogos.

## ADR-05 · Identificadores con SEQUENCE + TRIGGER
- **Decisión:** secuencias `SEQ_*` y triggers `BEFORE INSERT` (en vez de `GENERATED AS IDENTITY`).
- **Razón:** coincide con la estructura de scripts pedida (`02_sequences.sql`) y muestra objetos clásicos de Oracle (secuencias y triggers PL/SQL).
- **Consecuencia conocida:** un INSERT que falla (por ejemplo, SKU duplicado) ya consumió un valor de la secuencia, así que pueden quedar huecos en los ID. Es el comportamiento normal de Oracle.

## ADR-06 · Borrado físico (DELETE real)
- **Decisión:** `DELETE FROM PRODUCTOS` real, porque la rúbrica pide "poder borrar un registro". No hay tablas hijas de `PRODUCTOS`, así que no aplica ORA-02292. El manejador de errores ya traduce ORA-02292 por si se agregan tablas de movimientos.

## ADR-07 · Validación en tres niveles
- Frontend (mensajes inmediatos) → backend con Zod (nunca confiar en el cliente) → restricciones de Oracle (CHECK, UNIQUE, FK, NOT NULL) como última defensa. Los errores ORA se traducen a HTTP 400/409 con mensajes en español.

## ADR-08 · Selección de entorno con DB_ENV (local / cloud)
- **Contexto:** se creó la Autonomous Database 26ai `NEXUSGAMES` (Phoenix, mTLS), y el entorno local XE debe seguir funcionando.
- **Decisión:** se agrega la variable `DB_ENV` (`local` por defecto, o `cloud`) y se conservan los nombres existentes (`DB_USER`, `DB_PASSWORD`, `DB_CONNECT_STRING`, `DB_WALLET_*`). En la nube los valores se leen de `backend/.env.cloud`, y de `backend/.env` solo se toman las variables sin prefijo `DB_`. Una única función `connectionOptions()` arma la conexión para el pool y para las pruebas. El wallet vive fuera del repositorio (`~/.config/nexus-games/oracle-wallet`).
- **Consecuencias:** se cambia de entorno sin editar código ni sobrescribir `.env`. Se mantiene el modo Thin: en mTLS usa `ewallet.pem`. Guía en `docs/ORACLE_CLOUD.md`.

