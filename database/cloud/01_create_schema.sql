-- =====================================================================
-- NEXUS GAMES - Oracle Autonomous Database 26ai
-- Script cloud/01: crea el esquema DENTRO del usuario NEXUS_APP
--
-- Ejecutar como ADMIN despues de cloud/00. No duplica DDL: reutiliza los
-- scripts originales (los mismos que se probaron en Oracle XE local).
-- ALTER SESSION SET CURRENT_SCHEMA hace que los CREATE sin prefijo creen
-- los objetos en el esquema NEXUS_APP, que queda como su dueno.
--
-- Idempotencia: scripts/cloud-setup.ts revisa antes cuantos de los 17
-- objetos esperados ya existen. Con 0 los crea; con 17 no hace nada; con
-- otra cantidad se detiene sin tocar nada. Nunca ejecuta DROP.
--
-- NO incluye datos (03_seed_data.sql): la carga de datos es un paso aparte.
-- =====================================================================

ALTER SESSION SET CURRENT_SCHEMA = NEXUS_APP;

@@../01_create_tables.sql
@@../02_sequences.sql
