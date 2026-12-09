-- =====================================================================
-- NEXUS GAMES - Script 00: Usuario de aplicacion con privilegios minimos
-- Ejecutar como administrador (SYSTEM en Oracle local, ADMIN en
-- Oracle Autonomous Database), conectado a la base PLUGGABLE (XEPDB1).
--
-- NOTA: en la instalacion local con Docker este paso lo realizo
-- automaticamente la imagen gvenzl/oracle-xe mediante las variables
-- APP_USER / APP_USER_PASSWORD (ver manual, seccion de configuracion).
-- Este script es el equivalente manual, por ejemplo para Oracle Cloud.
-- =====================================================================

CREATE USER NEXUS_APP IDENTIFIED BY "CambiaEstaContrasena_2026"
    DEFAULT TABLESPACE USERS
    QUOTA 100M ON USERS;

-- Solo lo necesario: iniciar sesion y crear sus propios objetos.
GRANT CREATE SESSION  TO NEXUS_APP;
GRANT CREATE TABLE    TO NEXUS_APP;
GRANT CREATE SEQUENCE TO NEXUS_APP;
GRANT CREATE TRIGGER  TO NEXUS_APP;
GRANT CREATE VIEW     TO NEXUS_APP;
