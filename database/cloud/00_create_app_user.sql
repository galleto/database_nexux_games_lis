-- =====================================================================
-- NEXUS GAMES - Oracle Autonomous Database 26ai
-- Script cloud/00: usuario de aplicacion NEXUS_APP (IDEMPOTENTE)
--
-- Ejecutar como ADMIN. Se puede repetir sin efectos secundarios:
--   * Si NEXUS_APP no existe, lo crea. Si ya existe, NO cambia su contrasena.
--   * ALTER USER ... QUOTA y GRANT pueden repetirse sin error.
--
-- :app_password es una variable bind. La proporciona scripts/cloud-setup.ts
-- (genera una contrasena aleatoria y la guarda solo en backend/.env.cloud),
-- o se pide al ejecutar el script en Database Actions (SQL Developer Web).
-- Requisitos de CLOUD_VERIFY_FUNCTION: 12 a 30 caracteres, con mayuscula,
-- minuscula y digito; sin comillas dobles y sin contener "NEXUS_APP".
--
-- Diferencias con database/00_create_user.sql (Oracle XE local):
--   * ADB no tiene tablespace USERS: se usa DATA.
--   * Solo recibe CREATE SESSION. Las tablas, secuencias y triggers los
--     crea ADMIN dentro del esquema NEXUS_APP (cloud/01_create_schema.sql),
--     asi que la aplicacion no necesita privilegios para crear objetos.
-- =====================================================================

DECLARE
    v_existe NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_existe FROM DBA_USERS WHERE USERNAME = 'NEXUS_APP';
    IF v_existe = 0 THEN
        EXECUTE IMMEDIATE 'CREATE USER NEXUS_APP IDENTIFIED BY "' || :app_password || '"'
            || ' DEFAULT TABLESPACE DATA TEMPORARY TABLESPACE TEMP';
    END IF;
END;
/

-- Cuota: espacio para los datos (las filas pertenecen al dueno de las tablas).
ALTER USER NEXUS_APP QUOTA 100M ON DATA;

-- Unico privilegio de sistema: iniciar sesion.
GRANT CREATE SESSION TO NEXUS_APP;
