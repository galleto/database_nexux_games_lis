# Diseño: ventas y rentas en NEXUS GAMES

**Estado:** propuesta para revisar. No se ha aplicado en Oracle Cloud, en Oracle XE local ni en el código.
**Fecha:** 2026-12-09.
**Validación:** el DDL y los flujos se ejecutaron en un contenedor Oracle XE 21c desechable (`nexus-ddl-check`), cargado con los scripts actuales `01`–`03` y eliminado al terminar. Los resultados están en la sección 9.

## 1. Decisiones que faltan confirmar

| # | Pregunta | Propuesta por defecto |
|---|---|---|
| D1 | Precio de renta por día de los 19 productos actuales | Columna opcional: `NULL` significa «no se renta» hasta que se le asigne precio. No se inventan precios |
| D2 | ¿Se permiten ventas sin cliente (venta de mostrador)? | Sí: `VENTAS.ID_CLIENTE` admite `NULL`. Las rentas siempre exigen cliente |
| D3 | ¿Cómo se cobra el atraso? | Recargo = días de atraso × importe diario de la renta. Un día iniciado cuenta como día completo (`CEIL`) |
| D4 | ¿Devolución parcial? | No: una renta se devuelve completa, con todos sus renglones |
| D5 | Duración permitida de una renta | De 1 a 30 días |
| D6 | ¿Qué cuenta como «por reabastecer»? | `STOCK_TOTAL <= STOCK_MINIMO` (unidades propias). «Sin unidades para atender» sigue siendo `STOCK = 0` |
| D7 | ¿Se pueden borrar o cancelar ventas y rentas? | No en esta entrega: son historial. El DELETE de la rúbrica sigue cubierto por productos y clientes |

## 2. Diagnóstico del esquema actual

Consultado el 2026-12-09 en Oracle Cloud como `NEXUS_APP`, solo con `SELECT` sobre `USER_TAB_COLUMNS`, `USER_CONSTRAINTS`, `USER_SEQUENCES` y `USER_TRIGGERS`. Coincide con `database/01_create_tables.sql` y `02_sequences.sql`.

| Tabla | Columnas | Restricciones |
|---|---|---|
| `CATEGORIAS` | `ID_CATEGORIA NUMBER(10)`, `NOMBRE VARCHAR2(50)`, `DESCRIPCION VARCHAR2(200)` nula | `PK_CATEGORIAS`, `UQ_CATEGORIAS_NOMBRE` |
| `PLATAFORMAS` | `ID_PLATAFORMA NUMBER(10)`, `NOMBRE VARCHAR2(50)`, `FABRICANTE VARCHAR2(50)` | `PK_PLATAFORMAS`, `UQ_PLATAFORMAS_NOMBRE` |
| `PRODUCTOS` | `ID_PRODUCTO NUMBER(10)`, `SKU VARCHAR2(20)`, `NOMBRE VARCHAR2(120)`, `ID_CATEGORIA`, `ID_PLATAFORMA`, `PRECIO NUMBER(10,2)`, `STOCK NUMBER(8)` (default 0), `STOCK_MINIMO NUMBER(8)` (default 5), `FECHA_REGISTRO DATE` (default `SYSDATE`) | `PK_PRODUCTOS`, `UQ_PRODUCTOS_SKU`, `CK_PRODUCTOS_PRECIO` (≥ 0), `CK_PRODUCTOS_STOCK` (≥ 0), `CK_PRODUCTOS_STOCK_MIN` (≥ 0), `CK_PRODUCTOS_SKU_FORMATO`, `FK_PRODUCTOS_CATEGORIA`, `FK_PRODUCTOS_PLATAFORMA` (ambas sin `ON DELETE`) |

- **Secuencias:** `SEQ_CATEGORIAS`, `SEQ_PLATAFORMAS` y `SEQ_PRODUCTOS`, todas `NOCACHE`. `SEQ_PRODUCTOS` va en 32.
- **Triggers:** `TRG_*_ID`, `BEFORE INSERT FOR EACH ROW WHEN (NEW.ID IS NULL)`, todos habilitados.
- **Índices:** 8 (3 PK, 3 UNIQUE, `IX_PRODUCTOS_CATEGORIA`, `IX_PRODUCTOS_PLATAFORMA`).
- **Comentario actual de `STOCK`:** «Existencias disponibles (no negativas)».
- **Datos:** 19 productos (18 del catálogo y el ID 31 del equipo). Los precios van de 130 a 1799 MXN, todos enteros. El stock va de 0 a 60, con 331 unidades en total: 1 producto agotado y 4 con stock bajo. No existe ningún precio de renta.
- **Privilegios:** `NEXUS_APP` solo tiene `CREATE SESSION`, con una cuota de 100 MB (0.69 MB usados). No puede crear tablas ni procedimientos. Por eso:
  - el DDL se aplica como ADMIN con `ALTER SESSION SET CURRENT_SCHEMA = NEXUS_APP`, igual que hoy `cloud:setup`;
  - la lógica transaccional va en el backend (`repositories/`), no en PL/SQL almacenado.
- **Oracle XE local 21c:** no admite `CREATE TABLE IF NOT EXISTS` ni el tipo `BOOLEAN` de 23ai. El DDL los evita para funcionar igual en las dos bases.

## 3. Modelo propuesto frente al esquema real

| Necesidad | Columna | Decisión |
|---|---|---|
| Precio de venta | `PRECIO` (existe) | **Se reutiliza**; solo cambia su comentario |
| Inventario disponible | `STOCK` (existe; su comentario ya dice «disponibles») | **Se reutiliza** como unidades disponibles para vender o rentar |
| Inventario total | `STOCK_TOTAL` (nueva) | Unidades físicas, incluidas las rentadas. Se inicializa con `STOCK`, porque hoy no hay rentas |
| Precio de renta por día | `PRECIO_RENTA_DIA` (nueva) | Opcional (D1), mayor que 0 si tiene valor |
| Umbral de alerta | `STOCK_MINIMO` (existe) | Sin cambios (D6) |

**Por qué no se renombra `STOCK` a `STOCK_DISPONIBLE`:** renombrarla rompería la API, el frontend, las pruebas automatizadas, las evidencias ya entregadas y el capítulo 6 del manual. Su significado actual ya es «disponible». Basta con el nuevo comentario y con la restricción `STOCK <= STOCK_TOTAL`.

**Invariante del inventario:** `STOCK_TOTAL - STOCK` = unidades en rentas activas. Se verifica con una consulta (sección 6.6).

## 4. DDL propuesto: `database/06_ventas_rentas.sql`

Es una migración que se aplica después de `01`–`03` (y de `05` en la nube). No modifica ni elimina columnas existentes, y no usa `DROP`, `TRUNCATE` ni `DELETE`.

```sql
-- =============================================================================
-- NEXUS GAMES - 06_ventas_rentas.sql (PROPUESTA, no aplicada)
-- Migracion sobre el esquema existente: amplia PRODUCTOS y crea CLIENTES,
-- VENTAS, DETALLE_VENTAS, RENTAS y DETALLE_RENTAS.
-- Compatible con Oracle XE 21c y Autonomous Database 26ai (sin IF NOT EXISTS,
-- sin BOOLEAN). Se ejecuta despues de 01..03 (y 05 en la nube).
-- =============================================================================
SET DEFINE OFF

-- 1. PRODUCTOS: se conservan PRECIO (= precio de venta) y STOCK (= disponible).
ALTER TABLE PRODUCTOS ADD (
    STOCK_TOTAL       NUMBER(8),
    PRECIO_RENTA_DIA  NUMBER(10,2)
);

-- Hoy no hay rentas: todas las unidades fisicas estan disponibles.
UPDATE PRODUCTOS SET STOCK_TOTAL = STOCK WHERE STOCK_TOTAL IS NULL;
COMMIT;

ALTER TABLE PRODUCTOS MODIFY (STOCK_TOTAL CONSTRAINT NN_PRODUCTOS_STOCK_TOTAL NOT NULL);

ALTER TABLE PRODUCTOS ADD (
    CONSTRAINT CK_PRODUCTOS_STOCK_TOTAL  CHECK (STOCK_TOTAL >= 0),
    CONSTRAINT CK_PRODUCTOS_DISPONIBLE   CHECK (STOCK <= STOCK_TOTAL),
    CONSTRAINT CK_PRODUCTOS_PRECIO_RENTA CHECK (PRECIO_RENTA_DIA > 0)
);

COMMENT ON COLUMN PRODUCTOS.PRECIO           IS 'Precio de venta por unidad';
COMMENT ON COLUMN PRODUCTOS.STOCK            IS 'Unidades disponibles para vender o rentar (STOCK_TOTAL menos unidades rentadas)';
COMMENT ON COLUMN PRODUCTOS.STOCK_TOTAL      IS 'Unidades fisicas de la tienda, incluidas las rentadas';
COMMENT ON COLUMN PRODUCTOS.PRECIO_RENTA_DIA IS 'Precio de renta por dia; NULL = no se renta';

-- 2. CLIENTES
CREATE TABLE CLIENTES (
    ID_CLIENTE      NUMBER(10)     CONSTRAINT PK_CLIENTES PRIMARY KEY,
    NOMBRE          VARCHAR2(120)  CONSTRAINT NN_CLIENTES_NOMBRE NOT NULL,
    TELEFONO        VARCHAR2(10)   CONSTRAINT NN_CLIENTES_TELEFONO NOT NULL,
    EMAIL           VARCHAR2(120),
    FECHA_REGISTRO  DATE           DEFAULT SYSDATE
                                   CONSTRAINT NN_CLIENTES_FECHA NOT NULL,
    CONSTRAINT UQ_CLIENTES_TELEFONO UNIQUE (TELEFONO),
    CONSTRAINT UQ_CLIENTES_EMAIL    UNIQUE (EMAIL),
    CONSTRAINT CK_CLIENTES_TELEFONO CHECK (REGEXP_LIKE(TELEFONO, '^[0-9]{10}$')),
    CONSTRAINT CK_CLIENTES_EMAIL    CHECK (EMAIL = LOWER(EMAIL)
                                           AND REGEXP_LIKE(EMAIL, '^[^@ ]+@[^@ ]+\.[^@ ]+$'))
);

-- 3. VENTAS (encabezado) y DETALLE_VENTAS (renglones)
CREATE TABLE VENTAS (
    ID_VENTA     NUMBER(10)    CONSTRAINT PK_VENTAS PRIMARY KEY,
    ID_CLIENTE   NUMBER(10),                       -- NULL = venta de mostrador
    FECHA_VENTA  DATE          DEFAULT SYSDATE
                               CONSTRAINT NN_VENTAS_FECHA NOT NULL,
    TOTAL        NUMBER(12,2)  CONSTRAINT NN_VENTAS_TOTAL NOT NULL,
    CONSTRAINT CK_VENTAS_TOTAL   CHECK (TOTAL >= 0),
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

-- 4. RENTAS (encabezado) y DETALLE_RENTAS (renglones)
CREATE TABLE RENTAS (
    ID_RENTA          NUMBER(10)    CONSTRAINT PK_RENTAS PRIMARY KEY,
    ID_CLIENTE        NUMBER(10)    CONSTRAINT NN_RENTAS_CLIENTE NOT NULL,
    FECHA_RENTA       DATE          DEFAULT SYSDATE
                                    CONSTRAINT NN_RENTAS_FECHA NOT NULL,
    DIAS              NUMBER(3)     CONSTRAINT NN_RENTAS_DIAS NOT NULL,
    FECHA_LIMITE      DATE          GENERATED ALWAYS AS (FECHA_RENTA + DIAS) VIRTUAL,
    FECHA_DEVOLUCION  DATE,
    ESTADO            VARCHAR2(10)  DEFAULT 'ACTIVA'
                                    CONSTRAINT NN_RENTAS_ESTADO NOT NULL,
    TOTAL             NUMBER(12,2)  CONSTRAINT NN_RENTAS_TOTAL NOT NULL,
    RECARGO           NUMBER(12,2)  DEFAULT 0
                                    CONSTRAINT NN_RENTAS_RECARGO NOT NULL,
    CONSTRAINT CK_RENTAS_DIAS       CHECK (DIAS BETWEEN 1 AND 30),
    CONSTRAINT CK_RENTAS_ESTADO     CHECK (ESTADO IN ('ACTIVA', 'DEVUELTA')),
    CONSTRAINT CK_RENTAS_TOTAL      CHECK (TOTAL >= 0),
    CONSTRAINT CK_RENTAS_RECARGO    CHECK (RECARGO >= 0),
    CONSTRAINT CK_RENTAS_DEVOLUCION CHECK (
        (ESTADO = 'ACTIVA'   AND FECHA_DEVOLUCION IS NULL AND RECARGO = 0) OR
        (ESTADO = 'DEVUELTA' AND FECHA_DEVOLUCION >= FECHA_RENTA)),
    CONSTRAINT FK_RENTAS_CLIENTE    FOREIGN KEY (ID_CLIENTE)
        REFERENCES CLIENTES (ID_CLIENTE)
);

CREATE TABLE DETALLE_RENTAS (
    ID_RENTA     NUMBER(10),
    ID_PRODUCTO  NUMBER(10),
    CANTIDAD     NUMBER(3)     CONSTRAINT NN_DET_RENTAS_CANTIDAD NOT NULL,
    PRECIO_DIA   NUMBER(10,2)  CONSTRAINT NN_DET_RENTAS_PRECIO NOT NULL,
    IMPORTE_DIA  NUMBER(12,2)  GENERATED ALWAYS AS (CANTIDAD * PRECIO_DIA) VIRTUAL,
    CONSTRAINT PK_DETALLE_RENTAS      PRIMARY KEY (ID_RENTA, ID_PRODUCTO),
    CONSTRAINT CK_DET_RENTAS_CANTIDAD CHECK (CANTIDAD > 0),
    CONSTRAINT CK_DET_RENTAS_PRECIO   CHECK (PRECIO_DIA > 0),
    CONSTRAINT FK_DET_RENTAS_RENTA    FOREIGN KEY (ID_RENTA)
        REFERENCES RENTAS (ID_RENTA),
    CONSTRAINT FK_DET_RENTAS_PRODUCTO FOREIGN KEY (ID_PRODUCTO)
        REFERENCES PRODUCTOS (ID_PRODUCTO)
);

-- 5. Indices de las claves foraneas (la primera columna de cada PK compuesta ya esta indexada)
CREATE INDEX IX_VENTAS_CLIENTE      ON VENTAS (ID_CLIENTE);
CREATE INDEX IX_VENTAS_FECHA        ON VENTAS (FECHA_VENTA);
CREATE INDEX IX_RENTAS_CLIENTE      ON RENTAS (ID_CLIENTE);
CREATE INDEX IX_RENTAS_ESTADO       ON RENTAS (ESTADO, FECHA_RENTA);
CREATE INDEX IX_DET_VENTAS_PRODUCTO ON DETALLE_VENTAS (ID_PRODUCTO);
CREATE INDEX IX_DET_RENTAS_PRODUCTO ON DETALLE_RENTAS (ID_PRODUCTO);

-- 6. Secuencias y triggers (mismo patron que 02_sequences.sql)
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
```

**Resultado en la base de prueba:** 8 tablas, 6 secuencias, 6 triggers y 21 índices, todos `VALID`, con 67 restricciones.

**Elección de claves:**
- Los detalles usan **PK compuesta** (`ID_VENTA, ID_PRODUCTO`). Así un producto aparece una sola vez por operación, y no hacen falta secuencias extra.
- `SUBTOTAL`, `IMPORTE_DIA` y `FECHA_LIMITE` son **columnas virtuales**: Oracle las calcula y no pueden quedar descuadradas (`ORA-54013` si se intenta escribirlas).
- «Vencida» no se guarda: es `ESTADO = 'ACTIVA' AND SYSDATE > FECHA_LIMITE`, porque una restricción CHECK no puede usar `SYSDATE` y un estado guardado se volvería obsoleto.

## 5. Relaciones

```mermaid
erDiagram
    CATEGORIAS ||--o{ PRODUCTOS : clasifica
    PLATAFORMAS ||--o{ PRODUCTOS : "corre en"
    CLIENTES |o--o{ VENTAS : "compra (opcional)"
    CLIENTES ||--o{ RENTAS : renta
    VENTAS ||--|{ DETALLE_VENTAS : contiene
    RENTAS ||--|{ DETALLE_RENTAS : contiene
    PRODUCTOS ||--o{ DETALLE_VENTAS : "se vende en"
    PRODUCTOS ||--o{ DETALLE_RENTAS : "se renta en"
```

- Ninguna FK nueva tiene `ON DELETE CASCADE`: el historial no debe borrarse en cascada.
- Borrar un producto o un cliente con historial devuelve `ORA-02292`, que la API ya traduce a 409.
- Que todo encabezado tenga al menos un renglón (`||--|{`) no se puede expresar con una FK. Lo garantiza la transacción: encabezado y renglones se confirman juntos o no se confirma nada.

## 6. Reglas transaccionales

Cada operación usa **una conexión y una transacción** (`autoCommit: false`), con `COMMIT` al final y `ROLLBACK` ante cualquier error. Hace falta un nuevo `withTransaction()` en `backend/src/config/db.ts`; hoy solo existe `withConnection()`, y las escrituras usan `autoCommit: true`.

**Los precios nunca vienen del cliente.** El backend los lee de `PRODUCTOS` dentro de la misma transacción y con la fila bloqueada. El cliente solo envía `idProducto` y `cantidad`.

### 6.1 Venta: `POST /api/sales`

1. Validar con Zod:
   - de 1 a 20 renglones;
   - cantidad de 1 a 99;
   - productos sin repetir;
   - `idCliente` opcional (D2).
2. Por cada producto, **ordenados por ID**:
   ```sql
   SELECT PRECIO, STOCK FROM PRODUCTOS
    WHERE ID_PRODUCTO = :id FOR UPDATE WAIT 5
   ```
   Si no existe, responder 404. Si `STOCK < cantidad`, responder 409 con el disponible real.
3. `INSERT INTO VENTAS (ID_CLIENTE, TOTAL) VALUES (:cliente, :total) RETURNING ID_VENTA INTO :id`. El total es la suma de cantidad × precio leído en el paso 2.
4. Insertar los renglones de `DETALLE_VENTAS` con `executeMany`.
5. Descontar las unidades con `executeMany` y comprobar `dmlRowCounts`:
   ```sql
   UPDATE PRODUCTOS SET STOCK = STOCK - :c, STOCK_TOTAL = STOCK_TOTAL - :c
    WHERE ID_PRODUCTO = :id AND STOCK >= :c
   ```
6. `COMMIT` y responder 201 con la venta y sus renglones.

### 6.2 Renta: `POST /api/rentals`

Es igual que la venta, con estas diferencias:
- `idCliente` es obligatorio y `dias` va de 1 a 30.
- El producto debe tener `PRECIO_RENTA_DIA`; si no, responde 400 con «no disponible para renta».
- `TOTAL = dias × SUM(cantidad × PRECIO_RENTA_DIA)`.
- Se descuenta **solo** `STOCK`:
  ```sql
  UPDATE PRODUCTOS SET STOCK = STOCK - :c
   WHERE ID_PRODUCTO = :id AND STOCK >= :c
  ```
  `STOCK_TOTAL` no cambia.

### 6.3 Devolución: `POST /api/rentals/:id/return`

1. Bloquear la renta:
   ```sql
   SELECT ESTADO FROM RENTAS WHERE ID_RENTA = :id FOR UPDATE WAIT 5
   ```
   Si no existe, responder 404. Si ya está `DEVUELTA`, responder 409.
2. Bloquear los productos de sus renglones, ordenados por ID.
3. Devolver las unidades al disponible:
   ```sql
   UPDATE PRODUCTOS P
      SET STOCK = STOCK + (SELECT D.CANTIDAD FROM DETALLE_RENTAS D
                            WHERE D.ID_RENTA = :id AND D.ID_PRODUCTO = P.ID_PRODUCTO)
    WHERE ID_PRODUCTO IN (SELECT ID_PRODUCTO FROM DETALLE_RENTAS WHERE ID_RENTA = :id)
   ```
4. Cerrar la renta y calcular el recargo:
   ```sql
   UPDATE RENTAS R
      SET ESTADO = 'DEVUELTA', FECHA_DEVOLUCION = SYSDATE,
          RECARGO = GREATEST(0, CEIL(SYSDATE - R.FECHA_LIMITE))
                    * (SELECT SUM(D.IMPORTE_DIA) FROM DETALLE_RENTAS D
                        WHERE D.ID_RENTA = R.ID_RENTA)
    WHERE ID_RENTA = :id AND ESTADO = 'ACTIVA'
   ```
5. `COMMIT` y responder 200 con el recargo.

El `AND ESTADO = 'ACTIVA'` evita que una doble devolución sume unidades dos veces: la segunda afecta 0 filas. Además, `CK_PRODUCTOS_DISPONIBLE` impide que el disponible supere al total.

### 6.4 Edición de un producto: `PUT /api/products/:id`

El formulario edita `STOCK_TOTAL` (compras o ajustes), no el disponible. El disponible se mueve en la misma cantidad que el total:

```sql
UPDATE PRODUCTOS SET ..., STOCK = STOCK + (:stockTotal - STOCK_TOTAL), STOCK_TOTAL = :stockTotal
 WHERE ID_PRODUCTO = :id
```

En Oracle, el lado derecho de `SET` usa los valores anteriores a la actualización. Si se intenta dejar el total por debajo de las unidades rentadas, `CK_PRODUCTOS_STOCK` rechaza el cambio, lo que se probó en la sección 9.

Al crear un producto, `STOCK = STOCK_TOTAL`.

### 6.5 Fechas

`SYSDATE` en Autonomous Database devuelve la hora UTC. Todas las fechas de renta, límite y devolución las asigna Oracle con la misma referencia, así que los cálculos son coherentes. El frontend las muestra en la zona `America/Monterrey` (Saltillo).

### 6.6 Consulta de integridad (para las pruebas y el manual)

```sql
SELECT P.ID_PRODUCTO, P.STOCK_TOTAL - P.STOCK AS FUERA_DE_TIENDA,
       NVL(SUM(CASE WHEN R.ESTADO = 'ACTIVA' THEN D.CANTIDAD END), 0) AS EN_RENTAS_ACTIVAS
  FROM PRODUCTOS P
  LEFT JOIN DETALLE_RENTAS D ON D.ID_PRODUCTO = P.ID_PRODUCTO
  LEFT JOIN RENTAS R ON R.ID_RENTA = D.ID_RENTA
 GROUP BY P.ID_PRODUCTO, P.STOCK_TOTAL, P.STOCK
HAVING P.STOCK_TOTAL - P.STOCK
       <> NVL(SUM(CASE WHEN R.ESTADO = 'ACTIVA' THEN D.CANTIDAD END), 0);
-- Debe devolver 0 filas. Igual para VENTAS.TOTAL = SUM(DETALLE_VENTAS.SUBTOTAL).
```

## 7. Concurrencia: las últimas unidades

Hay tres defensas, de la más visible a la última barrera:

1. **Bloqueo de fila** con `SELECT ... FOR UPDATE WAIT 5`. Una segunda venta o renta del mismo producto **espera** a que la primera confirme y luego lee el disponible ya actualizado. Esto permite responder un 409 claro, con el disponible real, y fija el precio durante la operación.
2. **Bloqueo en orden de ID.** Cada transacción bloquea sus productos de uno en uno y en orden ascendente. Dos ventas con los mismos productos nunca se bloquean en orden cruzado, así que no hay interbloqueo. Si ocurriera de todos modos, Oracle lo detecta (`ORA-00060`) y la API respondería 409 «reintenta».
3. **`UPDATE` condicional** (`WHERE STOCK >= :c`) y `CHECK (STOCK >= 0)`. Aunque se omitiera el bloqueo, el `UPDATE` espera la fila y vuelve a evaluar la condición con el valor confirmado: afecta 0 filas y la transacción se revierte. El CHECK es la última barrera.

Si la espera supera 5 s (`ORA-30006`), la API responde 409: «El inventario está ocupado por otra operación; intenta de nuevo».

## 8. Impacto en el proyecto

### 8.1 Endpoints

| Método | Ruta | Cambio |
|---|---|---|
| GET | `/api/products`, `/api/products/:id` | Agregar `stockTotal` y `precioRentaDia` a la respuesta. `stock` sigue siendo el disponible |
| POST, PUT | `/api/products` | La entrada usa `stockTotal` y `precioRentaDia`; el disponible lo calcula el backend (6.4) |
| DELETE | `/api/products/:id` | Sin cambio de SQL; 409 si tiene historial |
| GET | `/api/stats` | Agregar ventas del día, rentas activas y vencidas, e ingresos. El valor del inventario pasa a `SUM(STOCK_TOTAL * PRECIO)`. La alerta sigue D6 |
| GET, POST, PUT, DELETE | `/api/clients`, `/api/clients/:id` | **Nuevo** CRUD de clientes, con búsqueda `?q=` por nombre o teléfono |
| GET | `/api/sales`, `/api/sales/:id` | **Nuevo**: lista paginada por fecha, y detalle con sus renglones |
| POST | `/api/sales` | **Nuevo** (6.1) |
| GET | `/api/rentals?estado=activa\|vencida\|devuelta`, `/api/rentals/:id` | **Nuevo** |
| POST | `/api/rentals` | **Nuevo** (6.2) |
| POST | `/api/rentals/:id/return` | **Nuevo** (6.3) |

Las rutas nuevas quedan detrás de `x-api-key` y del límite de escrituras, sin cambios en `app.ts`.

### 8.2 Backend

| Archivo | Cambio |
|---|---|
| `src/config/db.ts` | Nuevo `withTransaction()`: commit, o rollback ante error |
| `src/middleware/errorHandler.ts` | Agregar `ORA-30006` y `ORA-00060` (409). Distinguir las restricciones por nombre en `ORA-02290` y `ORA-02291`; el mensaje actual de `2291` habla solo de categoría o plataforma. De paso, incluir `NJS-530` (hallazgo pendiente) |
| `src/repositories/productRepository.ts` | Columnas nuevas, regla 6.4 y estadísticas |
| `src/repositories/` nuevos | `clientRepository.ts`, `saleRepository.ts` y `rentalRepository.ts` (solo aquí va SQL) |
| `src/validation/` | Actualizar `productSchema.ts`; nuevos `clientSchema.ts`, `saleSchema.ts` y `rentalSchema.ts` |
| `src/controllers/` y `src/routes/index.ts` | Nuevos controladores y rutas |
| `scripts/` | Nuevo `cloud:migrate`, que aplica `06` como ADMIN con `CURRENT_SCHEMA` y sale sin cambios si ya está aplicado. `db-query.ts` sigue solo con SELECT |

### 8.3 Frontend

| Archivo | Cambio |
|---|---|
| `src/lib/api.ts` | Tipos `Product` (campos nuevos), `Client`, `Sale` y `Rental`, y sus funciones |
| `src/components/ProductForm.tsx` | Precio de venta, precio de renta por día e inventario total; disponible solo de lectura |
| `src/app/productos/page.tsx` | Mostrar disponible/total y precio de renta; acciones «Vender» y «Rentar» |
| `src/app/page.tsx` (Inicio) | Indicadores nuevos |
| `src/app/arquitectura/page.tsx` | Lista de tablas (hoy 3) y ejemplos SQL |
| `src/components/SiteHeader.tsx` | Enlaces Clientes, Ventas y Rentas |
| Nuevos | `app/clientes/page.tsx`, `app/ventas/page.tsx`, `app/rentas/page.tsx` (activas, vencidas, devolver), y un componente de renglones con total en vivo y selector de cliente |
| Sin cambios | `proxy.ts`, `GameCover.tsx`, `Modal.tsx`, `Toast.tsx` y `StatePanels.tsx` (se reutilizan) |

### 8.4 SQL, pruebas y documentación

- **`database/`:**
  - nuevo `06_ventas_rentas.sql`;
  - datos de prueba de clientes;
  - consultas de la sección 6.6 en `04_validation_queries.sql`;
  - `reset_schema.sql` (local) debe borrar primero los detalles.
- **Pruebas:**
  - ampliar `scripts/test-crud.sh` con clientes, venta, renta, devolución, 409 por falta de unidades e invariante;
  - nueva prueba de concurrencia (N peticiones simultáneas por la última unidad: debe confirmarse exactamente una);
  - ampliar `scripts/ui-e2e.js` y `test-security.sh` (rutas nuevas sin clave → 401).
  - Las pruebas que escriben en la nube deben limpiar solo sus propios registros.
- **Manual:**

  | Capítulo | Cambio |
  |---|---|
  | 1, 2 | Objetivos y requerimientos |
  | 3.2 | Recorrido de una transacción |
  | 4.12, 4.13 | Integridad y verificación con los nuevos conteos |
  | 5 | Normalización, modelo ER de 8 tablas, relaciones |
  | 6 | Diccionario, restricciones e índices |
  | 7 | 3 secuencias y triggers más, columnas virtuales |
  | 8 | Endpoints, errores, nueva sección de transacciones y concurrencia |
  | 9 | Páginas nuevas |
  | 10 | Clientes, venta, renta y devolución, con capturas |
  | 11 | Rúbrica y SQL |
  | 12.3 | Migración en la nube |
  | 14 | Pruebas |
  | 15 | Reglas de inventario |
  | 16 | Conclusiones |
  | Anexo A | Evidencias |

- **Otros documentos:** `PROGRESS.md`, `README.md` y `ORACLE_CLOUD.md`.

### 8.5 Orden de aplicación y riesgo

1. Implementar y probar todo contra Oracle XE local (`nexus-oracle`), aplicando `06` allí.
2. Aplicar `06` en Oracle Cloud y **desplegar Render y Vercel inmediatamente después**.

Entre el paso 2 y el despliegue, el backend anterior seguirá funcionando para leer. Crear un producto fallaría, porque no envía `STOCK_TOTAL`, y editar el stock por encima del total también: ambos casos responden con un error 400, sin dañar datos.

## 9. Validación realizada (base desechable)

Pruebas en Oracle XE 21c `gvenzl/oracle-xe:21-slim`, en un contenedor sin puertos ni volumen, eliminado al terminar. Se cargaron los scripts reales `01`–`03` (18 productos) y se aplicó la migración de la sección 4.

| Prueba | Resultado |
|---|---|
| Migración sobre datos existentes | Sin errores; 18 filas con `STOCK_TOTAL = STOCK`; 17 objetos nuevos, todos `VALID` |
| Disponible mayor que el total | Rechazado: `ORA-02290 CK_PRODUCTOS_DISPONIBLE` |
| Precio de renta 0 | Rechazado: `CK_PRODUCTOS_PRECIO_RENTA` |
| Teléfono inválido, duplicado; email en mayúsculas | Rechazados: `CK_CLIENTES_TELEFONO`, `UQ_CLIENTES_TELEFONO`, `CK_CLIENTES_EMAIL` |
| Venta con cliente inexistente | Rechazada: `ORA-02291 FK_VENTAS_CLIENTE` |
| Cantidad 0, precio negativo, producto repetido en una venta | Rechazados: `CK_DET_VENTAS_CANTIDAD`, `CK_DET_VENTAS_PRECIO`, `ORA-00001 PK_DETALLE_VENTAS` |
| Escribir una columna virtual | Rechazado: `ORA-54013` |
| Renta de 31 días; activa con fecha de devolución; estado desconocido | Rechazados: `CK_RENTAS_DIAS`, `CK_RENTAS_DEVOLUCION` |
| Venta de 2 + 1 unidades | Total 4397 = suma de subtotales; disponible y total 24 → 22 |
| Renta de 2 unidades | Disponible 22 → 20; total sin cambio; invariante 2 = 2 |
| Bajar el total por debajo de lo rentado | Rechazado: `CK_PRODUCTOS_STOCK` |
| Ajuste de +5 unidades con 2 rentadas | Disponible 12 → 17 y total 14 → 19 |
| Devolución con 2 días de atraso (renta de 3 días iniciada hace 5) | `DEVUELTA`; recargo 196 = 2 × 98; disponible vuelve a 22 |
| Segunda devolución | 0 filas afectadas |
| Borrar producto o cliente con historial | Rechazado: `ORA-02292` |
| Venta y renta simultáneas de la última unidad, con `FOR UPDATE WAIT 10` | La renta esperó 3 s, leyó disponible 0 y se rechazó; disponible final 0 |
| Igual, solo con `UPDATE` condicional | El `UPDATE` esperó y afectó 0 filas; rechazada |
| Igual, con `WAIT 1` | `ORA-30006` al segundo; la venta confirmó |
| 8 sesiones simultáneas por la última unidad | 1 confirmada, 7 rechazadas; disponible 0, 1 renglón vendido |

Falta probar en Oracle Cloud 26ai. El DDL no usa nada específico de 21c, pero no se ha ejecutado allí.
