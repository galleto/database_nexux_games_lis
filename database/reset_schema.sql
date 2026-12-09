-- =====================================================================
-- NEXUS GAMES - Utilidad: elimina los objetos del esquema para
-- volver a ejecutar los scripts 01-03 desde cero.
-- ATENCION: borra TODOS los datos de las tablas de NEXUS GAMES.
-- =====================================================================
DROP TABLE PRODUCTOS   CASCADE CONSTRAINTS PURGE;
DROP TABLE PLATAFORMAS CASCADE CONSTRAINTS PURGE;
DROP TABLE CATEGORIAS  CASCADE CONSTRAINTS PURGE;
DROP SEQUENCE SEQ_PRODUCTOS;
DROP SEQUENCE SEQ_PLATAFORMAS;
DROP SEQUENCE SEQ_CATEGORIAS;
