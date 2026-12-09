-- =====================================================================
-- NEXUS GAMES - Script 06: Ventas y rentas
-- Migracion sobre el esquema existente (despues de 01, 02 y 03/05).
--   * PRODUCTOS: conserva PRECIO (precio de venta) y STOCK (unidades
--     disponibles) y agrega STOCK_TOTAL y PRECIO_RENTA_DIA.
--   * Crea CLIENTES, VENTAS, DETALLE_VENTAS, RENTAS y DETALLE_RENTAS,
--     con sus secuencias, triggers e indices.
-- No elimina ni renombra columnas, no cambia identificadores y no usa
-- DROP, TRUNCATE ni DELETE. Compatible con Oracle XE 21c y Autonomous
-- Database 26ai (no usa IF NOT EXISTS ni BOOLEAN).
--
-- Fechas: FECHA_REGISTRO de CLIENTES, FECHA_VENTA y FECHA_RENTA guardan la hora local de Saltillo
-- (America/Monterrey), aunque el servidor de Oracle Cloud use UTC.
-- Regla de dias: una renta de N dias cobra N dias naturales empezando
-- por el dia de inicio (incluido). La fecha limite de devolucion es
-- TRUNC(FECHA_RENTA) + N; devolver ese dia o antes no genera recargo.
-- Cada dia natural de retraso despues de la fecha limite se cobra al
-- mismo precio diario.
-- =====================================================================
SET DEFINE OFF

-- ---------------------------------------------------------------------
-- 1. PRODUCTOS
-- ---------------------------------------------------------------------
ALTER TABLE PRODUCTOS ADD (
    STOCK_TOTAL       NUMBER(8),
    PRECIO_RENTA_DIA  NUMBER(10,2)
);

-- Antes de esta migracion no existen rentas: todas las unidades fisicas
-- estan disponibles.
UPDATE PRODUCTOS SET STOCK_TOTAL = STOCK WHERE STOCK_TOTAL IS NULL;
COMMIT;

ALTER TABLE PRODUCTOS MODIFY (STOCK_TOTAL CONSTRAINT NN_PRODUCTOS_STOCK_TOTAL NOT NULL);

ALTER TABLE PRODUCTOS ADD (
    CONSTRAINT CK_PRODUCTOS_STOCK_TOTAL  CHECK (STOCK_TOTAL >= 0),
    CONSTRAINT CK_PRODUCTOS_DISPONIBLE   CHECK (STOCK <= STOCK_TOTAL),
    CONSTRAINT CK_PRODUCTOS_PRECIO_RENTA CHECK (PRECIO_RENTA_DIA > 0)
);

COMMENT ON COLUMN PRODUCTOS.PRECIO           IS 'Precio de venta por unidad (MXN)';
COMMENT ON COLUMN PRODUCTOS.STOCK            IS 'Unidades disponibles para vender o rentar: STOCK_TOTAL menos las rentadas';
COMMENT ON COLUMN PRODUCTOS.STOCK_TOTAL      IS 'Unidades fisicas propiedad de la tienda, incluidas las rentadas';
COMMENT ON COLUMN PRODUCTOS.PRECIO_RENTA_DIA IS 'Precio de renta por dia (MXN); NULL = el producto no se renta';

-- Un producto nuevo empieza con todas sus unidades disponibles si no se
-- indica STOCK_TOTAL (mantiene compatible el INSERT anterior).
CREATE OR REPLACE TRIGGER TRG_PRODUCTOS_STOCK_TOTAL
BEFORE INSERT ON PRODUCTOS
FOR EACH ROW
WHEN (NEW.STOCK_TOTAL IS NULL)
BEGIN
    :NEW.STOCK_TOTAL := :NEW.STOCK;
END;
/

-- ---------------------------------------------------------------------
-- 2. CLIENTES
-- ---------------------------------------------------------------------
CREATE TABLE CLIENTES (
    ID_CLIENTE      NUMBER(10)     CONSTRAINT PK_CLIENTES PRIMARY KEY,
    NOMBRE          VARCHAR2(120)  CONSTRAINT NN_CLIENTES_NOMBRE NOT NULL,
    TELEFONO        VARCHAR2(10)   CONSTRAINT NN_CLIENTES_TELEFONO NOT NULL,
    EMAIL           VARCHAR2(120),
    FECHA_REGISTRO  DATE           DEFAULT CAST(SYSTIMESTAMP AT TIME ZONE 'America/Monterrey' AS DATE)
                                   CONSTRAINT NN_CLIENTES_FECHA NOT NULL,
    CONSTRAINT UQ_CLIENTES_TELEFONO UNIQUE (TELEFONO),
    CONSTRAINT UQ_CLIENTES_EMAIL    UNIQUE (EMAIL),
    CONSTRAINT CK_CLIENTES_NOMBRE   CHECK (LENGTH(TRIM(NOMBRE)) >= 2),
    CONSTRAINT CK_CLIENTES_TELEFONO CHECK (REGEXP_LIKE(TELEFONO, '^[0-9]{10}$')),
    CONSTRAINT CK_CLIENTES_EMAIL    CHECK (EMAIL = LOWER(EMAIL)
                                           AND REGEXP_LIKE(EMAIL, '^[^@ ]+@[^@ ]+\.[^@ ]+$'))
);

-- ---------------------------------------------------------------------
-- 3. VENTAS (encabezado) y DETALLE_VENTAS (renglones)
-- CLAVE_OPERACION: identificador unico que genera el navegador por cada
-- operacion; si la misma solicitud llega dos veces, no se duplica.
-- ---------------------------------------------------------------------
CREATE TABLE VENTAS (
    ID_VENTA         NUMBER(10)    CONSTRAINT PK_VENTAS PRIMARY KEY,
    ID_CLIENTE       NUMBER(10)    CONSTRAINT NN_VENTAS_CLIENTE NOT NULL,
    CLAVE_OPERACION  VARCHAR2(36)  CONSTRAINT NN_VENTAS_CLAVE NOT NULL,
    FECHA_VENTA      DATE          DEFAULT CAST(SYSTIMESTAMP AT TIME ZONE 'America/Monterrey' AS DATE)
                                   CONSTRAINT NN_VENTAS_FECHA NOT NULL,
    TOTAL            NUMBER(12,2)  DEFAULT 0
                                   CONSTRAINT NN_VENTAS_TOTAL NOT NULL,
    CONSTRAINT UQ_VENTAS_CLAVE   UNIQUE (CLAVE_OPERACION),
    CONSTRAINT CK_VENTAS_TOTAL   CHECK (TOTAL >= 0),
    CONSTRAINT CK_VENTAS_CLAVE   CHECK (REGEXP_LIKE(CLAVE_OPERACION,
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')),
    CONSTRAINT FK_VENTAS_CLIENTE FOREIGN KEY (ID_CLIENTE)
        REFERENCES CLIENTES (ID_CLIENTE)
);

CREATE TABLE DETALLE_VENTAS (
    ID_VENTA         NUMBER(10),
    ID_PRODUCTO      NUMBER(10),
    CANTIDAD         NUMBER(5)     CONSTRAINT NN_DET_VENTAS_CANTIDAD NOT NULL,
    PRECIO_UNITARIO  NUMBER(10,2)  CONSTRAINT NN_DET_VENTAS_PRECIO NOT NULL,
    SUBTOTAL         NUMBER(12,2)  GENERATED ALWAYS AS (CANTIDAD * PRECIO_UNITARIO) VIRTUAL,
    CONSTRAINT PK_DETALLE_VENTAS      PRIMARY KEY (ID_VENTA, ID_PRODUCTO),
    CONSTRAINT CK_DET_VENTAS_CANTIDAD CHECK (CANTIDAD > 0),
    CONSTRAINT CK_DET_VENTAS_PRECIO   CHECK (PRECIO_UNITARIO >= 0),
    CONSTRAINT FK_DET_VENTAS_VENTA    FOREIGN KEY (ID_VENTA)
        REFERENCES VENTAS (ID_VENTA),
    CONSTRAINT FK_DET_VENTAS_PRODUCTO FOREIGN KEY (ID_PRODUCTO)
        REFERENCES PRODUCTOS (ID_PRODUCTO)
);

-- ---------------------------------------------------------------------
-- 4. RENTAS (encabezado) y DETALLE_RENTAS (renglones)
-- ESTADO: ACTIVA (hay unidades pendientes), DEVUELTA (todas devueltas)
-- o CANCELADA (anulada sin devoluciones; no genera ingreso).
-- ---------------------------------------------------------------------
CREATE TABLE RENTAS (
    ID_RENTA         NUMBER(10)    CONSTRAINT PK_RENTAS PRIMARY KEY,
    ID_CLIENTE       NUMBER(10)    CONSTRAINT NN_RENTAS_CLIENTE NOT NULL,
    CLAVE_OPERACION  VARCHAR2(36)  CONSTRAINT NN_RENTAS_CLAVE NOT NULL,
    FECHA_RENTA      DATE          DEFAULT CAST(SYSTIMESTAMP AT TIME ZONE 'America/Monterrey' AS DATE)
                                   CONSTRAINT NN_RENTAS_FECHA NOT NULL,
    DIAS             NUMBER(3)     CONSTRAINT NN_RENTAS_DIAS NOT NULL,
    FECHA_LIMITE     DATE          GENERATED ALWAYS AS (TRUNC(FECHA_RENTA) + DIAS) VIRTUAL,
    ESTADO           VARCHAR2(10)  DEFAULT 'ACTIVA'
                                   CONSTRAINT NN_RENTAS_ESTADO NOT NULL,
    TOTAL            NUMBER(12,2)  DEFAULT 0
                                   CONSTRAINT NN_RENTAS_TOTAL NOT NULL,
    RECARGO          NUMBER(12,2)  DEFAULT 0
                                   CONSTRAINT NN_RENTAS_RECARGO NOT NULL,
    FECHA_CIERRE     DATE,
    CONSTRAINT UQ_RENTAS_CLAVE      UNIQUE (CLAVE_OPERACION),
    CONSTRAINT CK_RENTAS_CLAVE      CHECK (REGEXP_LIKE(CLAVE_OPERACION,
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')),
    CONSTRAINT CK_RENTAS_DIAS       CHECK (DIAS BETWEEN 1 AND 30),
    CONSTRAINT CK_RENTAS_ESTADO     CHECK (ESTADO IN ('ACTIVA', 'DEVUELTA', 'CANCELADA')),
    CONSTRAINT CK_RENTAS_TOTAL      CHECK (TOTAL >= 0),
    CONSTRAINT CK_RENTAS_RECARGO    CHECK (RECARGO >= 0),
    CONSTRAINT CK_RENTAS_CIERRE     CHECK (
        (ESTADO = 'ACTIVA' AND FECHA_CIERRE IS NULL) OR
        (ESTADO IN ('DEVUELTA', 'CANCELADA') AND FECHA_CIERRE >= FECHA_RENTA)),
    CONSTRAINT CK_RENTAS_CANCELADA  CHECK (ESTADO <> 'CANCELADA' OR RECARGO = 0),
    CONSTRAINT FK_RENTAS_CLIENTE    FOREIGN KEY (ID_CLIENTE)
        REFERENCES CLIENTES (ID_CLIENTE)
);

-- Cada renglon conserva el precio diario y los dias cobrados al registrar
-- la renta (precio historico), aunque despues cambie el precio del producto.
CREATE TABLE DETALLE_RENTAS (
    ID_RENTA           NUMBER(10),
    ID_PRODUCTO        NUMBER(10),
    CANTIDAD           NUMBER(3)     CONSTRAINT NN_DET_RENTAS_CANTIDAD NOT NULL,
    PRECIO_DIA         NUMBER(10,2)  CONSTRAINT NN_DET_RENTAS_PRECIO NOT NULL,
    DIAS               NUMBER(3)     CONSTRAINT NN_DET_RENTAS_DIAS NOT NULL,
    SUBTOTAL           NUMBER(12,2)  GENERATED ALWAYS AS (CANTIDAD * PRECIO_DIA * DIAS) VIRTUAL,
    CANTIDAD_DEVUELTA  NUMBER(3)     DEFAULT 0
                                     CONSTRAINT NN_DET_RENTAS_DEVUELTA NOT NULL,
    CONSTRAINT PK_DETALLE_RENTAS      PRIMARY KEY (ID_RENTA, ID_PRODUCTO),
    CONSTRAINT CK_DET_RENTAS_CANTIDAD CHECK (CANTIDAD > 0),
    CONSTRAINT CK_DET_RENTAS_PRECIO   CHECK (PRECIO_DIA > 0),
    CONSTRAINT CK_DET_RENTAS_DIAS     CHECK (DIAS BETWEEN 1 AND 30),
    CONSTRAINT CK_DET_RENTAS_DEVUELTA CHECK (CANTIDAD_DEVUELTA BETWEEN 0 AND CANTIDAD),
    CONSTRAINT FK_DET_RENTAS_RENTA    FOREIGN KEY (ID_RENTA)
        REFERENCES RENTAS (ID_RENTA),
    CONSTRAINT FK_DET_RENTAS_PRODUCTO FOREIGN KEY (ID_PRODUCTO)
        REFERENCES PRODUCTOS (ID_PRODUCTO)
);

-- ---------------------------------------------------------------------
-- 5. Indices de claves foraneas y consultas frecuentes
-- (la primera columna de cada PK compuesta ya esta indexada)
-- ---------------------------------------------------------------------
CREATE INDEX IX_VENTAS_CLIENTE      ON VENTAS (ID_CLIENTE);
CREATE INDEX IX_VENTAS_FECHA        ON VENTAS (FECHA_VENTA);
CREATE INDEX IX_RENTAS_CLIENTE      ON RENTAS (ID_CLIENTE);
CREATE INDEX IX_RENTAS_ESTADO       ON RENTAS (ESTADO, FECHA_RENTA);
CREATE INDEX IX_DET_VENTAS_PRODUCTO ON DETALLE_VENTAS (ID_PRODUCTO);
CREATE INDEX IX_DET_RENTAS_PRODUCTO ON DETALLE_RENTAS (ID_PRODUCTO);

-- ---------------------------------------------------------------------
-- 6. Secuencias y triggers (mismo patron que 02_sequences.sql)
-- ---------------------------------------------------------------------
CREATE SEQUENCE SEQ_CLIENTES START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE SEQ_VENTAS   START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE SEQ_RENTAS   START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE OR REPLACE TRIGGER TRG_CLIENTES_ID
BEFORE INSERT ON CLIENTES
FOR EACH ROW
WHEN (NEW.ID_CLIENTE IS NULL)
BEGIN
    :NEW.ID_CLIENTE := SEQ_CLIENTES.NEXTVAL;
END;
/

CREATE OR REPLACE TRIGGER TRG_VENTAS_ID
BEFORE INSERT ON VENTAS
FOR EACH ROW
WHEN (NEW.ID_VENTA IS NULL)
BEGIN
    :NEW.ID_VENTA := SEQ_VENTAS.NEXTVAL;
END;
/

CREATE OR REPLACE TRIGGER TRG_RENTAS_ID
BEFORE INSERT ON RENTAS
FOR EACH ROW
WHEN (NEW.ID_RENTA IS NULL)
BEGIN
    :NEW.ID_RENTA := SEQ_RENTAS.NEXTVAL;
END;
/
