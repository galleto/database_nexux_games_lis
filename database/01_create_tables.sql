-- =====================================================================
-- NEXUS GAMES - Enterprise Video Game Inventory Management System
-- Script 01: Creacion de tablas
-- Ejecutar conectado como el usuario de aplicacion NEXUS_APP
-- Base de datos: Oracle Database 21c Express Edition (compatible 12c+)
-- =====================================================================

-- ---------------------------------------------------------------------
-- CATEGORIAS: genero del videojuego (RPG, Shooter, Deportes, ...)
-- Se separa de PRODUCTOS para evitar redundancia (3FN): el nombre de la
-- categoria se guarda una sola vez y se referencia por clave foranea.
-- ---------------------------------------------------------------------
CREATE TABLE CATEGORIAS (
    ID_CATEGORIA   NUMBER(10)     CONSTRAINT PK_CATEGORIAS PRIMARY KEY,
    NOMBRE         VARCHAR2(50)   CONSTRAINT NN_CATEGORIAS_NOMBRE NOT NULL,
    DESCRIPCION    VARCHAR2(200),
    CONSTRAINT UQ_CATEGORIAS_NOMBRE UNIQUE (NOMBRE)
);

-- ---------------------------------------------------------------------
-- PLATAFORMAS: consola o sistema (PS5, Xbox Series X|S, Switch, PC, ...)
-- ---------------------------------------------------------------------
CREATE TABLE PLATAFORMAS (
    ID_PLATAFORMA  NUMBER(10)     CONSTRAINT PK_PLATAFORMAS PRIMARY KEY,
    NOMBRE         VARCHAR2(50)   CONSTRAINT NN_PLATAFORMAS_NOMBRE NOT NULL,
    FABRICANTE     VARCHAR2(50)   CONSTRAINT NN_PLATAFORMAS_FABRICANTE NOT NULL,
    CONSTRAINT UQ_PLATAFORMAS_NOMBRE UNIQUE (NOMBRE)
);

-- ---------------------------------------------------------------------
-- PRODUCTOS: tabla principal del sistema. Cada registro es un SKU,
-- es decir, un videojuego en una plataforma concreta (la version de PS5
-- y la de Switch tienen precio y existencias distintas).
-- ---------------------------------------------------------------------
CREATE TABLE PRODUCTOS (
    ID_PRODUCTO     NUMBER(10)     CONSTRAINT PK_PRODUCTOS PRIMARY KEY,
    SKU             VARCHAR2(20)   CONSTRAINT NN_PRODUCTOS_SKU NOT NULL,
    NOMBRE          VARCHAR2(120)  CONSTRAINT NN_PRODUCTOS_NOMBRE NOT NULL,
    ID_CATEGORIA    NUMBER(10)     CONSTRAINT NN_PRODUCTOS_CATEGORIA NOT NULL,
    ID_PLATAFORMA   NUMBER(10)     CONSTRAINT NN_PRODUCTOS_PLATAFORMA NOT NULL,
    PRECIO          NUMBER(10,2)   CONSTRAINT NN_PRODUCTOS_PRECIO NOT NULL,
    STOCK           NUMBER(8)      DEFAULT 0
                                   CONSTRAINT NN_PRODUCTOS_STOCK NOT NULL,
    STOCK_MINIMO    NUMBER(8)      DEFAULT 5
                                   CONSTRAINT NN_PRODUCTOS_STOCK_MIN NOT NULL,
    FECHA_REGISTRO  DATE           DEFAULT SYSDATE
                                   CONSTRAINT NN_PRODUCTOS_FECHA NOT NULL,
    CONSTRAINT UQ_PRODUCTOS_SKU        UNIQUE (SKU),
    CONSTRAINT CK_PRODUCTOS_PRECIO     CHECK (PRECIO >= 0),
    CONSTRAINT CK_PRODUCTOS_STOCK      CHECK (STOCK >= 0),
    CONSTRAINT CK_PRODUCTOS_STOCK_MIN  CHECK (STOCK_MINIMO >= 0),
    CONSTRAINT CK_PRODUCTOS_SKU_FORMATO CHECK (REGEXP_LIKE(SKU, '^[A-Z0-9-]{4,20}$')),
    CONSTRAINT FK_PRODUCTOS_CATEGORIA  FOREIGN KEY (ID_CATEGORIA)
        REFERENCES CATEGORIAS (ID_CATEGORIA),
    CONSTRAINT FK_PRODUCTOS_PLATAFORMA FOREIGN KEY (ID_PLATAFORMA)
        REFERENCES PLATAFORMAS (ID_PLATAFORMA)
);

-- Indices sobre las claves foraneas (Oracle no los crea automaticamente)
CREATE INDEX IX_PRODUCTOS_CATEGORIA  ON PRODUCTOS (ID_CATEGORIA);
CREATE INDEX IX_PRODUCTOS_PLATAFORMA ON PRODUCTOS (ID_PLATAFORMA);

COMMENT ON TABLE  PRODUCTOS              IS 'Catalogo de videojuegos (SKU = juego + plataforma)';
COMMENT ON COLUMN PRODUCTOS.SKU          IS 'Codigo unico de inventario';
COMMENT ON COLUMN PRODUCTOS.STOCK        IS 'Existencias disponibles (no negativas)';
COMMENT ON COLUMN PRODUCTOS.STOCK_MINIMO IS 'Umbral para alerta de stock bajo';
