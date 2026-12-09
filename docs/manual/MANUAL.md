<div class="portada">

<p class="inst">Tecnológico Nacional de México<br/>Campus Saltillo</p>
<p class="carrera">Ingeniería en Sistemas Computacionales</p>

<p class="materia">Taller de Base de Datos</p>
<p class="unidad">Proyecto: NEXUS GAMES · Unidad 6</p>

<h1 class="titulo">NEXUS GAMES</h1>
<p class="subtitulo">Enterprise Video Game Inventory Management System</p>
<p class="tipo">Manual técnico: conexión de Oracle Database con Node.js (TypeScript)</p>

<table class="datos">
<tr><td>Integrantes</td><td>Gael Adrián Godina Guerrero<br/>Ximena Abigail Martínez Zapata</td></tr>
<tr><td>Grupo</td><td>9:00 AM – 10:00 AM</td></tr>
</table>

</div>

<div class="salto"></div>

## Índice

1. Introducción
2. Objetivos
3. Descripción del sistema
4. Requerimientos
5. Herramientas utilizadas
6. Arquitectura
7. Diseño de la base de datos (modelo E-R, modelo relacional y diccionario de datos)
8. Instalación y configuración de Oracle Database
9. **Conexión de Oracle con el lenguaje de programación, paso a paso**
10. Implementación del CRUD
11. Ejecución del sistema
12. Pruebas realizadas
13. Solución de problemas
14. Conclusiones
15. Bibliografía
16. Anexos

<div class="salto"></div>

# INFORMACIÓN DEL PROYECTO

## 1. Introducción

NEXUS GAMES es un sistema web administrativo para gestionar el catálogo y las existencias de una distribuidora de videojuegos. No es una tienda en línea, sino una herramienta interna de tipo *Inventory Management System*: permite registrar, consultar, modificar y eliminar productos y ver indicadores del inventario.

El objetivo académico central del proyecto es demostrar la **conexión real entre un lenguaje de programación y Oracle Database**. Cada operación que el usuario hace en la interfaz se ejecuta como una sentencia SQL (`SELECT`, `INSERT`, `UPDATE` o `DELETE`) sobre las tablas almacenadas en Oracle. No se usan datos simulados ni almacenamiento local.

## 2. Objetivos

### 2.1 Objetivo general

Desarrollar una aplicación web conectada a Oracle Database que permita administrar el catálogo de productos de una distribuidora de videojuegos mediante operaciones de consulta, inserción, modificación y eliminación sobre un esquema relacional correcto.

### 2.2 Objetivos específicos

- Diseñar un esquema relacional normalizado con claves primarias, claves foráneas y restricciones `NOT NULL`, `UNIQUE` y `CHECK`.
- Instalar y configurar Oracle Database y crear un usuario de aplicación.
- Conectar Node.js con Oracle mediante el driver oficial **node-oracledb**.
- Implementar una API REST que ejecute consultas SQL parametrizadas.
- Construir una interfaz web que consuma la API y muestre los datos reales.
- Verificar con pruebas que cada operación modifica los registros en Oracle.

## 3. Descripción del sistema

El sistema tiene dos pantallas:

| Módulo | Función | Operaciones SQL |
|---|---|---|
| **Dashboard** | Indicadores: productos registrados, existencias totales, valor del inventario, alertas de stock bajo y existencias por plataforma | `SELECT` con `COUNT`, `SUM`, `CASE`, `JOIN`, `GROUP BY` |
| **Productos** | Listado, búsqueda, alta, edición y baja de videojuegos | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |

Además, la barra lateral muestra el **estado de la conexión con Oracle** (versión del servidor, usuario y servicio), obtenido con una consulta real a `DUAL`.

## 4. Requerimientos

### 4.1 Requerimientos funcionales

| ID | Requerimiento |
|---|---|
| RF-01 | Listar los productos almacenados en Oracle con su categoría y plataforma. |
| RF-02 | Buscar productos por nombre o SKU. |
| RF-03 | Registrar un producto nuevo (INSERT). |
| RF-04 | Modificar un producto existente (UPDATE). |
| RF-05 | Eliminar un producto previa confirmación (DELETE). |
| RF-06 | Mostrar indicadores de inventario calculados por Oracle. |
| RF-07 | Validar los datos y mostrar mensajes de éxito y de error. |

### 4.2 Requerimientos no funcionales

- Las credenciales de Oracle solo existen en el servidor (archivo `.env`), nunca en el navegador ni en GitHub.
- Todas las consultas usan variables de enlace (*bind variables*) para prevenir la inyección SQL.
- Las conexiones se administran con un *pool* y siempre se liberan.
- La interfaz es responsive y navegable con teclado.

### 4.3 Requisitos de software y hardware

| Elemento | Versión utilizada |
|---|---|
| Sistema operativo | Linux (CachyOS, kernel 7.3) |
| Docker | Engine con el servicio activo |
| Oracle Database | 21c Express Edition 21.3.0.0.0 (imagen `gvenzl/oracle-xe:21-slim`) |
| Node.js | v26.13.1 (instalado con nvm) |
| RAM recomendada | 4 GB libres como mínimo (Oracle XE usa ~2 GB) |

## 5. Herramientas utilizadas

| Herramienta | Uso |
|---|---|
| **Oracle Database 21c XE** | Sistema gestor de base de datos (obligatorio). |
| **SQL\*Plus** | Cliente de línea de comandos de Oracle (incluido en el contenedor) para ejecutar los scripts y verificar los datos. |
| **Docker** | Ejecuta Oracle en un contenedor aislado y reproducible. |
| **Node.js + TypeScript** | Lenguaje de programación del backend. |
| **node-oracledb 26.1.0** | Driver oficial de Oracle para Node.js (modo Thin). |
| **Express 5** | Framework para la API REST. |
| **Zod 4** | Validación de datos en el backend. |
| **Next.js 16 + React 19 + Tailwind CSS 4** | Interfaz web. |
| **Playwright** | Pruebas automatizadas de la interfaz. |
| **Git / GitHub** | Control de versiones. |

## 6. Arquitectura

<pre class="mermaid">
flowchart LR
    U[Usuario<br/>navegador] -->|HTTP :3000| F[Frontend<br/>Next.js + React]
    F -->|"/api/* (rewrite)"| B[Backend API REST<br/>Node.js + Express + TS]
    B -->|"node-oracledb (Thin)<br/>TCP :1521 · pool"| O[(Oracle Database 21c XE<br/>XEPDB1 · esquema NEXUS_APP)]
</pre>

El sistema sigue una arquitectura de **tres capas**:

1. **Presentación (frontend):** Next.js. El navegador solo llama a `/api/...` en su mismo origen; Next.js reenvía esas peticiones al backend. Así el frontend nunca conoce credenciales de Oracle.
2. **Lógica y acceso a datos (backend):** Express organizado en capas:
   - `config/`: variables de entorno y **módulo de conexión a Oracle** (`db.ts`).
   - `repositories/`: **único lugar con SQL**.
   - `controllers/`: convierten peticiones HTTP en llamadas al repositorio y validan los datos.
   - `routes/`: definen los endpoints.
   - `middleware/`: manejo centralizado de errores (traduce los códigos ORA).
3. **Datos:** Oracle Database, con el esquema del usuario `NEXUS_APP`.

### Endpoints de la API

| Método | Ruta | Operación SQL | Respuesta |
|---|---|---|---|
| GET | `/api/health` | `SELECT ... FROM DUAL` | Estado de la conexión |
| GET | `/api/products?q=` | `SELECT` + `JOIN` (con filtro opcional) | 200 + lista |
| GET | `/api/products/:id` | `SELECT ... WHERE ID_PRODUCTO = :id` | 200 / 404 |
| POST | `/api/products` | `INSERT ... RETURNING ID_PRODUCTO` | 201 / 400 / 409 |
| PUT | `/api/products/:id` | `UPDATE ... WHERE ID_PRODUCTO = :id` | 200 / 400 / 404 / 409 |
| DELETE | `/api/products/:id` | `DELETE ... WHERE ID_PRODUCTO = :id` | 204 / 404 |
| GET | `/api/categories`, `/api/platforms` | `SELECT` de catálogos | 200 |
| GET | `/api/stats` | `SELECT` agregados | 200 |

### Estructura del repositorio

```
database_nexux_games_lis/
├── backend/                 API REST (Node.js + Express + TypeScript)
│   ├── src/
│   │   ├── config/          env.ts (variables) · db.ts (conexión Oracle)
│   │   ├── repositories/    productRepository.ts · catalogRepository.ts (SQL)
│   │   ├── controllers/     productController.ts
│   │   ├── routes/          index.ts
│   │   ├── middleware/      errorHandler.ts
│   │   ├── validation/      productSchema.ts
│   │   ├── app.ts           configuración de Express
│   │   └── server.ts        punto de entrada
│   ├── scripts/test-connection.ts
│   └── .env.example
├── frontend/                Interfaz (Next.js + Tailwind)
├── database/                Scripts SQL 00–04 y reset_schema.sql
├── scripts/                 test-crud.sh · ui-e2e.js (pruebas)
└── docs/                    manual, evidencias, capturas, decisiones
```

<div class="salto"></div>

## 7. Diseño de la base de datos

### 7.1 Análisis y normalización

La propuesta inicial guardaba la plataforma y la categoría como texto dentro de `PRODUCTOS`. Eso viola la **tercera forma normal (3FN)**: el nombre de una categoría depende de la categoría, no del producto. Además, permitiría inconsistencias como "PS5", "Ps5" y "PlayStation 5" para la misma consola.

Por eso el esquema separa dos tablas de catálogo:

- **CATEGORIAS**: género del videojuego (Acción, RPG, Shooter...).
- **PLATAFORMAS**: consola o sistema (PlayStation 5, Xbox Series X|S, Nintendo Switch 2, PC).
- **PRODUCTOS**: tabla principal. Cada registro es un **SKU**, es decir, un videojuego en una plataforma concreta, porque la versión de PS5 y la de PC tienen precio y existencias distintos.

Relaciones: una categoría clasifica a muchos productos (1:N) y una plataforma tiene muchos productos (1:N).

### 7.2 Modelo entidad-relación

<pre class="mermaid">
erDiagram
    CATEGORIAS ||--o{ PRODUCTOS : "clasifica"
    PLATAFORMAS ||--o{ PRODUCTOS : "se publica en"
    CATEGORIAS {
        NUMBER ID_CATEGORIA PK
        VARCHAR2 NOMBRE UK
        VARCHAR2 DESCRIPCION
    }
    PLATAFORMAS {
        NUMBER ID_PLATAFORMA PK
        VARCHAR2 NOMBRE UK
        VARCHAR2 FABRICANTE
    }
    PRODUCTOS {
        NUMBER ID_PRODUCTO PK
        VARCHAR2 SKU UK
        VARCHAR2 NOMBRE
        NUMBER ID_CATEGORIA FK
        NUMBER ID_PLATAFORMA FK
        NUMBER PRECIO
        NUMBER STOCK
        NUMBER STOCK_MINIMO
        DATE FECHA_REGISTRO
    }
</pre>

### 7.3 Modelo relacional

- **CATEGORIAS** (<u>ID_CATEGORIA</u>, NOMBRE, DESCRIPCION)
- **PLATAFORMAS** (<u>ID_PLATAFORMA</u>, NOMBRE, FABRICANTE)
- **PRODUCTOS** (<u>ID_PRODUCTO</u>, SKU, NOMBRE, *ID_CATEGORIA*, *ID_PLATAFORMA*, PRECIO, STOCK, STOCK_MINIMO, FECHA_REGISTRO)
  - *ID_CATEGORIA* → CATEGORIAS(ID_CATEGORIA)
  - *ID_PLATAFORMA* → PLATAFORMAS(ID_PLATAFORMA)

### 7.4 Diccionario de datos

**Tabla CATEGORIAS**

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_CATEGORIA | NUMBER(10) | No | PK `PK_CATEGORIAS` | Identificador (secuencia `SEQ_CATEGORIAS`) |
| NOMBRE | VARCHAR2(50) | No | UNIQUE `UQ_CATEGORIAS_NOMBRE` | Nombre del género |
| DESCRIPCION | VARCHAR2(200) | Sí | | Descripción |

**Tabla PLATAFORMAS**

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_PLATAFORMA | NUMBER(10) | No | PK `PK_PLATAFORMAS` | Identificador (secuencia `SEQ_PLATAFORMAS`) |
| NOMBRE | VARCHAR2(50) | No | UNIQUE `UQ_PLATAFORMAS_NOMBRE` | Nombre de la plataforma |
| FABRICANTE | VARCHAR2(50) | No | | Empresa fabricante |

**Tabla PRODUCTOS**

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_PRODUCTO | NUMBER(10) | No | PK `PK_PRODUCTOS` | Identificador (secuencia `SEQ_PRODUCTOS`) |
| SKU | VARCHAR2(20) | No | UNIQUE `UQ_PRODUCTOS_SKU`; CHECK formato `^[A-Z0-9-]{4,20}$` | Código único de inventario |
| NOMBRE | VARCHAR2(120) | No | | Título del videojuego |
| ID_CATEGORIA | NUMBER(10) | No | FK `FK_PRODUCTOS_CATEGORIA` | Categoría |
| ID_PLATAFORMA | NUMBER(10) | No | FK `FK_PRODUCTOS_PLATAFORMA` | Plataforma |
| PRECIO | NUMBER(10,2) | No | CHECK `PRECIO >= 0` | Precio de venta en MXN |
| STOCK | NUMBER(8) | No | CHECK `STOCK >= 0`; DEFAULT 0 | Existencias disponibles |
| STOCK_MINIMO | NUMBER(8) | No | CHECK `STOCK_MINIMO >= 0`; DEFAULT 5 | Umbral de alerta |
| FECHA_REGISTRO | DATE | No | DEFAULT `SYSDATE` | Fecha de alta |

Objetos adicionales: índices `IX_PRODUCTOS_CATEGORIA` e `IX_PRODUCTOS_PLATAFORMA` sobre las claves foráneas (Oracle no los crea automáticamente), secuencias `SEQ_CATEGORIAS`, `SEQ_PLATAFORMAS` y `SEQ_PRODUCTOS`, y triggers `TRG_*_ID`.

### 7.5 Scripts SQL

| Archivo | Contenido |
|---|---|
| `database/00_create_user.sql` | Creación manual del usuario de aplicación con privilegios mínimos (equivalente a lo que hizo el contenedor) |
| `database/01_create_tables.sql` | `CREATE TABLE` de las 3 tablas, restricciones, índices y comentarios |
| `database/02_sequences.sql` | Secuencias y triggers `BEFORE INSERT` que asignan las claves primarias |
| `database/03_seed_data.sql` | Datos iniciales: 7 categorías, 4 plataformas y 10 productos |
| `database/04_validation_queries.sql` | Consultas para verificar tablas, restricciones, relaciones y datos |
| `database/reset_schema.sql` | Elimina los objetos para recrear el esquema desde cero |

Fragmento principal (`01_create_tables.sql`):

```sql
CREATE TABLE PRODUCTOS (
    ID_PRODUCTO     NUMBER(10)     CONSTRAINT PK_PRODUCTOS PRIMARY KEY,
    SKU             VARCHAR2(20)   CONSTRAINT NN_PRODUCTOS_SKU NOT NULL,
    NOMBRE          VARCHAR2(120)  CONSTRAINT NN_PRODUCTOS_NOMBRE NOT NULL,
    ID_CATEGORIA    NUMBER(10)     CONSTRAINT NN_PRODUCTOS_CATEGORIA NOT NULL,
    ID_PLATAFORMA   NUMBER(10)     CONSTRAINT NN_PRODUCTOS_PLATAFORMA NOT NULL,
    PRECIO          NUMBER(10,2)   CONSTRAINT NN_PRODUCTOS_PRECIO NOT NULL,
    STOCK           NUMBER(8)      DEFAULT 0 CONSTRAINT NN_PRODUCTOS_STOCK NOT NULL,
    STOCK_MINIMO    NUMBER(8)      DEFAULT 5 CONSTRAINT NN_PRODUCTOS_STOCK_MIN NOT NULL,
    FECHA_REGISTRO  DATE           DEFAULT SYSDATE CONSTRAINT NN_PRODUCTOS_FECHA NOT NULL,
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
```

Generación del identificador (`02_sequences.sql`):

```sql
CREATE SEQUENCE SEQ_PRODUCTOS START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE OR REPLACE TRIGGER TRG_PRODUCTOS_ID
BEFORE INSERT ON PRODUCTOS
FOR EACH ROW
WHEN (NEW.ID_PRODUCTO IS NULL)
BEGIN
    :NEW.ID_PRODUCTO := SEQ_PRODUCTOS.NEXTVAL;
END;
/
```

<div class="salto"></div>

## 8. Instalación y configuración de Oracle Database

### 8.1 Decisión: Oracle local en lugar de Oracle Cloud

La primera opción era Oracle Autonomous Database (Always Free) en Oracle Cloud. Al momento del desarrollo, la cuenta seguía en proceso de registro y no se había podido confirmar la disponibilidad del servicio gratuito en la región de origen (Monterrey). Para no bloquear el proyecto se usó **Oracle Database 21c Express Edition**, la edición gratuita oficial de Oracle, ejecutada en un contenedor Docker. **Sigue siendo Oracle Database**: el mismo motor, el mismo SQL y el mismo driver. La sección 9.9 explica qué cambiaría para conectarse a Oracle Cloud.

### 8.2 Paso 1: verificar Docker

Abrir una terminal y comprobar que Docker funciona y que el usuario pertenece al grupo `docker`:

```bash
docker --version
systemctl is-active docker     # debe responder: active
groups                         # debe incluir: docker
```

### 8.3 Paso 2: crear el contenedor de Oracle

Se usó la imagen `gvenzl/oracle-xe:21-slim`, la imagen comunitaria de Oracle XE más utilizada, mantenida por un empleado de Oracle. Al iniciar por primera vez, la imagen permite crear automáticamente un usuario de aplicación con las variables `APP_USER` y `APP_USER_PASSWORD`.

```bash
docker run -d --name nexus-oracle \
  -p 1521:1521 \
  -e ORACLE_PASSWORD="<contraseña_de_SYS_y_SYSTEM>" \
  -e APP_USER=NEXUS_APP \
  -e APP_USER_PASSWORD="<contraseña_de_NEXUS_APP>" \
  -v nexus-oracle-data:/opt/oracle/oradata \
  gvenzl/oracle-xe:21-slim
```

| Parámetro | Significado |
|---|---|
| `--name nexus-oracle` | Nombre del contenedor |
| `-p 1521:1521` | Publica el puerto del *listener* de Oracle en la máquina local |
| `ORACLE_PASSWORD` | Contraseña de los administradores `SYS` y `SYSTEM` |
| `APP_USER` / `APP_USER_PASSWORD` | Crea el usuario `NEXUS_APP` dentro de la base pluggable `XEPDB1` |
| `-v nexus-oracle-data:...` | Volumen persistente: los datos sobreviven si el contenedor se reinicia |

> Las contraseñas reales se generaron aleatoriamente y se guardaron solo en `backend/.env`, que está excluido de Git. Nunca deben escribirse en el manual ni subirse al repositorio.

### 8.4 Paso 3: esperar a que la base esté lista

```bash
docker logs -f nexus-oracle
```

Hay que esperar el mensaje:

```
DATABASE IS READY TO USE!
```

### 8.5 Paso 4: usuario de aplicación y privilegios

La aplicación **no usa SYS ni SYSTEM**, sino el usuario `NEXUS_APP`, dueño únicamente de las tablas del proyecto (principio de mínimo privilegio). La imagen le asignó los roles `CONNECT` y `RESOURCE` y el privilegio `CREATE VIEW`. Se verificó con:

```sql
SELECT * FROM SESSION_PRIVS ORDER BY 1;
SELECT GRANTED_ROLE FROM USER_ROLE_PRIVS;   -- CONNECT, RESOURCE
SELECT BANNER_FULL FROM V$VERSION;
-- Oracle Database 21c Express Edition Release 21.0.0.0.0 - Production
-- Version 21.3.0.0.0
```

Si se instala Oracle de otra forma (por ejemplo, en Oracle Cloud), el usuario se crea manualmente con `database/00_create_user.sql`, ejecutado como administrador:

```sql
CREATE USER NEXUS_APP IDENTIFIED BY "<contraseña>"
    DEFAULT TABLESPACE USERS QUOTA 100M ON USERS;
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE,
      CREATE TRIGGER, CREATE VIEW TO NEXUS_APP;
```

### 8.6 Paso 5: crear las tablas y cargar los datos

Se copiaron los scripts al contenedor y se ejecutaron con **SQL\*Plus** como `NEXUS_APP`:

```bash
docker cp database/. nexus-oracle:/tmp/nexus/
docker exec -it nexus-oracle sqlplus NEXUS_APP/<contraseña>@localhost:1521/XEPDB1
```

Dentro de SQL\*Plus:

```sql
@/tmp/nexus/01_create_tables.sql
@/tmp/nexus/02_sequences.sql
@/tmp/nexus/03_seed_data.sql
@/tmp/nexus/04_validation_queries.sql
```

Resultado real obtenido: `Table created.` (×3), `Index created.` (×2), `Sequence created.` (×3), `Trigger created.` (×3), 21 filas insertadas y `Commit complete.`. La salida completa de las consultas de verificación está en `docs/evidencias/verificacion-esquema.txt` (anexo B).

<div class="salto"></div>

## 9. Conexión de Oracle con el lenguaje de programación, paso a paso

Esta sección describe exactamente cómo se conectó **Node.js (TypeScript)** con **Oracle Database** usando el driver oficial **node-oracledb**.

### 9.1 Paso 1: instalar Node.js

Se usó **nvm** (Node Version Manager), que permite instalar Node.js sin permisos de administrador. En el equipo de desarrollo nvm ya estaba instalado; en un equipo nuevo se instala con la primera línea:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
source ~/.nvm/nvm.sh
nvm install node        # en el equipo se usó Node.js v26.13.1
node -v
npm -v
```

### 9.2 Paso 2: crear el proyecto backend e instalar las dependencias

```bash
mkdir backend && cd backend
npm init -y
npm install oracledb express cors dotenv zod
npm install -D typescript tsx @types/node @types/express @types/cors @types/oracledb
```

| Paquete | Para qué sirve |
|---|---|
| **oracledb** | Driver oficial de Oracle para Node.js: abre conexiones y ejecuta SQL |
| express | Servidor HTTP de la API REST |
| cors | Permite configurar qué orígenes pueden llamar a la API |
| dotenv | Lee las variables del archivo `.env` |
| zod | Valida los datos recibidos |
| typescript, tsx | Compilar y ejecutar TypeScript |
| @types/* | Tipos de TypeScript para las librerías |

### 9.3 Paso 3: elegir el modo Thin del driver

node-oracledb tiene dos modos:

- **Thin (predeterminado desde la versión 6):** escrito totalmente en JavaScript. Se conecta directamente al *listener* de Oracle por TCP y **no requiere instalar Oracle Instant Client**.
- **Thick:** usa las librerías nativas de Oracle Client. Solo hace falta para funciones avanzadas.

Se eligió el **modo Thin** porque basta con `npm install oracledb` y funciona igual en Linux, Windows y macOS. No se llama a `oracledb.initOracleClient()`, así que el driver queda en modo Thin. Se comprobó leyendo la propiedad `oracledb.thin`, que devolvió `true`.

### 9.4 Paso 4: configurar las variables de entorno

Se creó `backend/.env` (excluido de Git en `.gitignore`), con la plantilla `backend/.env.example`:

```ini
DB_USER=NEXUS_APP
DB_PASSWORD=<contraseña_de_NEXUS_APP>
DB_CONNECT_STRING=localhost:1521/XEPDB1
PORT=4000
CORS_ORIGIN=http://localhost:3000
```

La **cadena de conexión** `localhost:1521/XEPDB1` usa el formato *Easy Connect* de Oracle: `host:puerto/nombre_del_servicio`. `XEPDB1` es la base de datos *pluggable* donde vive el esquema `NEXUS_APP`.

El archivo `src/config/env.ts` valida al iniciar que existan todas las variables. Si falta alguna, el servidor no arranca y lo indica:

```ts
dotenv.config({ quiet: true });

const schema = z.object({
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_CONNECT_STRING: z.string().min(1),
  DB_WALLET_LOCATION: z.string().optional(),
  DB_WALLET_PASSWORD: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
});
```

### 9.5 Paso 5: primera conexión y primera consulta

Antes de construir la API se creó una prueba mínima, `backend/scripts/test-connection.ts`, que abre **una** conexión, consulta la tabla `PRODUCTOS` y la cierra:

```ts
import oracledb from "oracledb";
import dotenv from "dotenv";
dotenv.config({ quiet: true });

async function main() {
  let conn: oracledb.Connection | undefined;
  try {
    // 1. Abrir la conexión con usuario, contraseña y cadena de conexión
    conn = await oracledb.getConnection({
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      connectString: process.env.DB_CONNECT_STRING,
    });
    console.log("Conexion exitosa");
    console.log("  Driver   : node-oracledb", oracledb.versionString,
                oracledb.thin ? "(modo Thin)" : "(modo Thick)");
    console.log("  Servidor : Oracle", conn.oracleServerVersionString);

    // 2. Ejecutar un SELECT sobre la tabla
    const r = await conn.execute(
      "SELECT ID_PRODUCTO, NOMBRE, STOCK FROM PRODUCTOS ORDER BY ID_PRODUCTO FETCH FIRST 5 ROWS ONLY");
    for (const [id, nombre, stock] of r.rows ?? [])
      console.log(`  ${id}\t${nombre}\t(stock ${stock})`);
  } catch (err) {
    console.error("Error de conexion:", (err as Error).message);
    process.exitCode = 1;
  } finally {
    // 3. Cerrar siempre la conexión
    await conn?.close();
  }
}
main();
```

Se ejecuta con:

```bash
npm run test:connection
```

**Resultado real obtenido** (anexo B, `prueba-conexion.txt`):

```
Conexion exitosa
  Driver   : node-oracledb 26.1.0 (modo Thin)
  Servidor : Oracle 21.3.0.0.0
Primeros registros de PRODUCTOS:
  1	Iron Horizon	(stock 42)
  2	Iron Horizon	(stock 18)
  3	Chronicles of Veyra	(stock 65)
  4	Chronicles of Veyra	(stock 4)
  5	Sector Zero: Breach	(stock 30)
```

Con esto quedó comprobada la **conexión real con la tabla PRODUCTOS**: los datos impresos son los insertados por `03_seed_data.sql`.

### 9.6 Paso 6: módulo de conexión con pool (`src/config/db.ts`)

Una aplicación web atiende muchas peticiones, y abrir una conexión nueva en cada una es lento. Por eso la API usa un **pool de conexiones**: un conjunto de conexiones abiertas que se prestan y se devuelven.

```ts
import oracledb from "oracledb";
import { env } from "./env";

// Las filas se devuelven como objetos { COLUMNA: valor }
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

let pool: oracledb.Pool | undefined;

export async function initPool(): Promise<void> {
  pool = await oracledb.createPool({
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    connectString: env.DB_CONNECT_STRING,
    poolMin: 1,
    poolMax: 5,
    poolIncrement: 1,
  });
}

// Toma una conexión del pool, ejecuta la función y SIEMPRE la devuelve
export async function withConnection<T>(
  fn: (conn: oracledb.Connection) => Promise<T>,
): Promise<T> {
  if (!pool) throw new Error("El pool de Oracle no ha sido inicializado");
  const conn = await pool.getConnection();
  try {
    return await fn(conn);
  } finally {
    await conn.close();   // devuelve la conexión al pool
  }
}
```

El servidor (`src/server.ts`) crea el pool **antes** de aceptar peticiones. Si Oracle no responde, se detiene con un mensaje claro:

```ts
await initPool();
console.log(`[oracle] Pool creado (node-oracledb ..., modo Thin) -> ${env.DB_CONNECT_STRING}`);
app.listen(env.PORT, ...);
```

Salida real al iniciar el backend:

```
[oracle] Pool creado (node-oracledb 26.1.0, modo Thin) -> localhost:1521/XEPDB1
[api] NEXUS GAMES API escuchando en http://localhost:4000/api
```

### 9.7 Paso 7: endpoint de verificación `/api/health`

Para comprobar la conexión en cualquier momento se creó un endpoint que ejecuta una consulta real:

```sql
SELECT SYSTIMESTAMP AS AHORA, USER AS USUARIO,
       SYS_CONTEXT('USERENV', 'SERVICE_NAME') AS SERVICIO
FROM DUAL
```

Respuesta real (`docs/evidencias/health.json`):

```json
{"status":"ok","database":"connected","driver":"node-oracledb",
 "driverVersion":"26.1.0","thinMode":true,
 "oracle":{"USUARIO":"NEXUS_APP","SERVICIO":"xepdb1","serverVersion":"21.3.0.0.0", ...}}
```

La interfaz muestra estos datos en el indicador **"Oracle conectado"** de la barra lateral.

### 9.8 Paso 8: consultas parametrizadas (*bind variables*)

Todas las sentencias usan variables de enlace (`:id`, `:sku`, ...). Los valores viajan **separados** del texto SQL, así que un usuario no puede inyectar SQL:

```ts
// CORRECTO (lo que usa el proyecto)
await conn.execute(`DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id`, { id });

// INCORRECTO (vulnerable a inyección SQL, NO se usa)
await conn.execute(`DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = ${id}`);
```

### 9.9 Conexión a Oracle Cloud (Autonomous Database): procedimiento previsto

> **Estado: NO PROBADO.** La cuenta de Oracle Cloud no estaba confirmada al momento de la entrega. Se documenta el procedimiento según la documentación oficial y el código ya lo soporta, pero no se ejecutó.

1. En la consola de OCI: *Oracle Database → Autonomous Database → Create*, opción **Always Free**.
2. En la base creada: *Database connection → Download wallet*. Se descomprime en una carpeta **fuera del repositorio**.
3. En el modo Thin se usan `tnsnames.ora` y `ewallet.pem` del wallet.
4. Se crea el usuario con `00_create_user.sql` (conectado como `ADMIN`) y se ejecutan los scripts 01–03.
5. Se cambian solo las variables de entorno:

```ini
DB_CONNECT_STRING=<nombre>_high          # alias de tnsnames.ora
DB_WALLET_LOCATION=/ruta/al/wallet
DB_WALLET_PASSWORD=<contraseña del wallet>
```

`db.ts` ya pasa `configDir`, `walletLocation` y `walletPassword` al pool cuando existe `DB_WALLET_LOCATION`.

<div class="salto"></div>

## 10. Implementación del CRUD

Todo el SQL está en `backend/src/repositories/productRepository.ts`. Cada operación usa `autoCommit: true`: la sentencia se confirma (`COMMIT`) en la misma llamada, así que el cambio queda persistido en Oracle de inmediato. Cada operación es una sola sentencia, de modo que la transacción es atómica.

### 10.1 SELECT: consultar

```ts
const SELECT_PRODUCTS = `
  SELECT P.ID_PRODUCTO, P.SKU, P.NOMBRE,
         P.ID_CATEGORIA,  C.NOMBRE  AS CATEGORIA,
         P.ID_PLATAFORMA, PL.NOMBRE AS PLATAFORMA,
         P.PRECIO, P.STOCK, P.STOCK_MINIMO, P.FECHA_REGISTRO
  FROM   PRODUCTOS P
  JOIN   CATEGORIAS  C  ON C.ID_CATEGORIA   = P.ID_CATEGORIA
  JOIN   PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA`;

// Búsqueda por nombre o SKU sin distinguir mayúsculas
WHERE UPPER(P.NOMBRE) LIKE '%' || UPPER(:term) || '%'
   OR UPPER(P.SKU)    LIKE '%' || UPPER(:term) || '%'
```

### 10.2 INSERT: registrar

```ts
const result = await conn.execute(
  `INSERT INTO PRODUCTOS
     (SKU, NOMBRE, ID_CATEGORIA, ID_PLATAFORMA, PRECIO, STOCK, STOCK_MINIMO)
   VALUES
     (:sku, :nombre, :idCategoria, :idPlataforma, :precio, :stock, :stockMinimo)
   RETURNING ID_PRODUCTO INTO :id`,
  { ...datos, id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
  { autoCommit: true },
);
const nuevoId = result.outBinds.id[0];
```

El trigger `TRG_PRODUCTOS_ID` asigna el ID desde la secuencia, y la cláusula `RETURNING ... INTO` lo devuelve a Node.js en la misma operación.

### 10.3 UPDATE: modificar

```ts
const result = await conn.execute(
  `UPDATE PRODUCTOS
      SET SKU = :sku, NOMBRE = :nombre, ID_CATEGORIA = :idCategoria,
          ID_PLATAFORMA = :idPlataforma, PRECIO = :precio,
          STOCK = :stock, STOCK_MINIMO = :stockMinimo
    WHERE ID_PRODUCTO = :id`,
  { ...datos, id },
  { autoCommit: true },
);
if (result.rowsAffected === 0) /* -> HTTP 404 */;
```

### 10.4 DELETE: eliminar

```ts
const result = await conn.execute(
  `DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id`,
  { id },
  { autoCommit: true },
);
if (result.rowsAffected === 0) /* -> HTTP 404 */;
```

En la interfaz, el borrado pide confirmación en un cuadro de diálogo que muestra la sentencia que se ejecutará.

### 10.5 Validación y manejo de errores

La validación ocurre en tres niveles:

1. **Frontend:** mensajes inmediatos bajo cada campo.
2. **Backend (Zod):** vuelve a validar, porque nunca se confía en el cliente.
3. **Oracle:** las restricciones `CHECK`, `UNIQUE`, `FK` y `NOT NULL` son la última defensa.

Los errores de Oracle se traducen a mensajes comprensibles (`middleware/errorHandler.ts`):

| Código Oracle | Causa | Respuesta HTTP | Mensaje |
|---|---|---|---|
| ORA-00001 | SKU duplicado (UNIQUE) | 409 | "Ya existe un registro con ese valor único" |
| ORA-02290 | Viola un CHECK | 400 | "Un valor no cumple una restricción CHECK" |
| ORA-02291 | Categoría o plataforma inexistente (FK) | 400 | "La categoría o plataforma seleccionada no existe" |
| ORA-02292 | Registro referenciado | 409 | "No se puede eliminar: está referenciado" |
| ORA-01400 | Falta un campo obligatorio | 400 | "Falta un campo obligatorio" |

<div class="salto"></div>

## 11. Ejecución del sistema

Se necesitan **tres procesos**: Oracle, el backend y el frontend.

```bash
# 1) Oracle (si el contenedor ya existe solo se inicia)
docker start nexus-oracle
docker logs nexus-oracle | tail -1     # DATABASE IS READY TO USE!

# 2) Backend (terminal 1)
cd backend
cp .env.example .env                   # solo la primera vez; completar valores
npm install                            # solo la primera vez
npm run test:connection                # prueba rápida de conexión
npm run dev                            # API en http://localhost:4000/api

# 3) Frontend (terminal 2)
cd frontend
npm install                            # solo la primera vez
npm run dev                            # interfaz en http://localhost:3000
```

Después se abre `http://localhost:3000` en el navegador.

**Recorrido de demostración sugerido:**

1. Dashboard: el indicador "Oracle conectado" y los KPIs.
2. Productos → **Nuevo producto** → registrar (INSERT).
3. En SQL\*Plus: `SELECT * FROM PRODUCTOS WHERE SKU = '...';` muestra el registro nuevo.
4. Editar el producto (UPDATE) y repetir el SELECT.
5. Eliminar el producto (DELETE), confirmar y repetir el SELECT: devuelve 0 filas.

## 12. Pruebas realizadas

Todas las pruebas se ejecutaron sobre Oracle real y sus salidas completas están en `docs/evidencias/`.

### 12.1 Prueba de conexión
`npm run test:connection` → **OK** (sección 9.5).

### 12.2 Prueba del CRUD por API verificada en Oracle (`scripts/test-crud.sh`)

El script ejecuta cada operación por la API y luego **consulta Oracle directamente con SQL\*Plus**, sin pasar por la aplicación, para confirmar el cambio:

| # | Prueba | Resultado |
|---|---|---|
| 0 | `GET /api/health` responde "connected" | OK |
| 1 | El número de productos de la API es igual a `SELECT COUNT(*) FROM PRODUCTOS` | OK (10 = 10) |
| 2 | INSERT por API → la fila existe en Oracle | OK |
| 3 | UPDATE por API → Oracle devuelve los valores nuevos | OK |
| 4a | Datos inválidos → HTTP 400 | OK |
| 4b | SKU duplicado → HTTP 409 (ORA-00001) | OK |
| 4c | Categoría inexistente → HTTP 400 (ORA-02291) | OK |
| 5 | DELETE por API → la fila ya no existe en Oracle; GET devuelve 404 | OK |

### 12.3 Prueba de la interfaz (`scripts/ui-e2e.js`, Playwright)

Un navegador Chromium automatizado usó la interfaz como un usuario y, después de cada paso, consultó Oracle:

```
[OK] Dashboard cargado con datos de Oracle
[OK] SELECT: listado mostrado
[OK] Validacion de formulario visible
[OK] INSERT por UI. Oracle: 18 | NX-PS5-0099 | Neon Frontier | 1599.9 | 15
[OK] Error ORA-00001 traducido y mostrado en UI
[OK] UPDATE por UI. Oracle: Neon Frontier: Deluxe Edition | 1899 | 40
[OK] Busqueda filtrada en Oracle
[OK] DELETE por UI. Filas en Oracle con ese SKU: 0
[OK] Vista movil
UI E2E: TODAS LAS PRUEBAS PASARON
```

> El ID 18 (en lugar de 11) es normal: las pruebas de SKU duplicado consumen valores de la secuencia aunque el INSERT falle. Las secuencias de Oracle no garantizan números consecutivos.

### 12.4 Reproducibilidad del esquema
Se ejecutó `reset_schema.sql` seguido de los scripts 01–03 y el esquema se recreó sin errores.

## 13. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `NJS-503: connection to host localhost port 1521 could not be established` | Oracle no está iniciado o sigue arrancando | `docker start nexus-oracle` y esperar "DATABASE IS READY TO USE!" |
| `ORA-01017: invalid username/password` | Credenciales incorrectas en `.env` | Revisar `DB_USER` y `DB_PASSWORD` |
| `ORA-12514: listener does not currently know of service` | Nombre de servicio incorrecto | Usar `XEPDB1` (pluggable), no `XE` |
| `[config] Variables de entorno invalidas o faltantes` | No existe `backend/.env` | `cp .env.example .env` y completar |
| SQL\*Plus pide `Enter value for ...` | El texto contiene `&` | `SET DEFINE OFF` antes del script (ya incluido en `03_seed_data.sql`) |
| La interfaz muestra "Sin conexión" | El backend no está corriendo | Iniciar `npm run dev` en `backend/` |
| `ORA-00955: name is already used` | Las tablas ya existen | Ejecutar `reset_schema.sql` antes de 01–03 |

**Problemas reales encontrados durante el desarrollo:**

1. **Sustitución de `&` en SQL\*Plus:** al cargar el producto "Moss & Lantern", SQL\*Plus interpretó `& Lantern` como una variable y pidió un valor. Se corrigió el registro y se agregó `SET DEFINE OFF` al script.
2. **Comparación numérica en el script de pruebas:** SQL\*Plus alinea los números con tabuladores ("\t10"), y la comparación con "10" fallaba. Se eliminaron los espacios antes de comparar.
3. **Accesibilidad del formulario:** las etiquetas envolvían a los `<select>` y su nombre accesible incluía todas las opciones. Se cambió a `<label htmlFor>` + `id`.

<div class="salto"></div>

# CONCLUSIONES

Se desarrolló NEXUS GAMES, un sistema web conectado a **Oracle Database 21c Express Edition** que cumple los requisitos del proyecto, todos verificados con pruebas reales:

- **Esquema correcto:** tres tablas normalizadas en tercera forma normal, con claves primarias generadas por secuencias y triggers, claves foráneas, y restricciones `UNIQUE`, `CHECK` y `NOT NULL`. Las consultas al diccionario de datos (`USER_CONSTRAINTS`) confirman las 23 restricciones definidas.
- **Conexión con una tabla:** Node.js se conectó a Oracle mediante el driver oficial node-oracledb en modo Thin, sin instalar Oracle Instant Client, y consultó la tabla `PRODUCTOS`.
- **Insertar, modificar y borrar:** las tres operaciones se ejecutaron desde la API y desde la interfaz, y se comprobaron consultando Oracle directamente con SQL\*Plus.

Conocimientos aplicados:

1. El modelado relacional y la normalización evitan redundancia e inconsistencias. Las restricciones en la base de datos protegen los datos aunque la aplicación falle.
2. Conectar un lenguaje con Oracle requiere tres elementos: el driver, una cadena de conexión (`host:puerto/servicio`) y un usuario con privilegios. Separar las credenciales en variables de entorno permite cambiar de servidor (local o nube) sin modificar el código.
3. Las *bind variables* son indispensables: previenen la inyección SQL y permiten que Oracle reutilice los planes de ejecución.
4. Un pool de conexiones y el cierre de conexiones en bloques `finally` evitan agotar los recursos del servidor.
5. Los objetos propios de Oracle (secuencias, triggers PL/SQL, `RETURNING INTO`, diccionario de datos) dan herramientas que van más allá del SQL estándar.

**Limitaciones y trabajo futuro:** la migración a Oracle Autonomous Database en Oracle Cloud quedó pendiente porque la cuenta no estaba confirmada. El código ya acepta la configuración del wallet, pero esa ruta no fue probada. Quedan como mejoras: módulos de proveedores, almacenes y movimientos de inventario con procedimientos PL/SQL transaccionales, autenticación y despliegue público.

<div class="salto"></div>

# BIBLIOGRAFÍA

1. Oracle Corporation. *node-oracledb Documentation*. https://node-oracledb.readthedocs.io/
2. Oracle Corporation. *node-oracledb: Connecting to Oracle Database*. https://node-oracledb.readthedocs.io/en/latest/user_guide/connection_handling.html
3. Oracle Corporation. *Oracle Database Express Edition (XE) 21c Documentation*. https://docs.oracle.com/en/database/oracle/oracle-database/21/xeinl/
4. Oracle Corporation. *Oracle Database SQL Language Reference, 21c*. https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/
5. Oracle Corporation. *SQL\*Plus User's Guide and Reference, 21c*. https://docs.oracle.com/en/database/oracle/oracle-database/21/sqpug/
6. Oracle Corporation. *Oracle Cloud Infrastructure: Always Free Resources*. https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
7. Venzl, G. *gvenzl/oracle-xe: Oracle Database XE container images*. Docker Hub. https://hub.docker.com/r/gvenzl/oracle-xe
8. OpenJS Foundation. *Express 5.x API Reference*. https://expressjs.com/
9. Vercel Inc. *Next.js Documentation*. https://nextjs.org/docs
10. Node.js Project. *Node.js Documentation*. https://nodejs.org/docs/latest/api/
11. Microsoft. *TypeScript Documentation*. https://www.typescriptlang.org/docs/
12. Zod. *Zod Documentation*. https://zod.dev/
13. Tailwind Labs. *Tailwind CSS Documentation*. https://tailwindcss.com/docs
14. Elmasri, R. y Navathe, S. B. (2016). *Fundamentals of Database Systems* (7.ª ed.). Pearson.
15. OWASP Foundation. *SQL Injection Prevention Cheat Sheet*. https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html

<div class="salto"></div>

# ANEXOS

## Anexo A: Evidencias por requisito de la rúbrica

| Requisito | Peso | Evidencia |
|---|---:|---|
| Esquema correcto | 25% | Scripts `database/01–03`; salida de `04_validation_queries.sql` (anexo B); figuras A1–A2 |
| Conexión con una tabla | 50% | `prueba-conexion.txt`; `health.json`; figura A2 (listado de PRODUCTOS) |
| Insertar | 8.3% | Figuras A4–A5; `prueba-crud-api.txt` §2; `prueba-ui-e2e.txt` |
| Modificar | 8.3% | Figuras A6–A7; `prueba-crud-api.txt` §3 |
| Borrar | 8.3% | Figuras A9–A10; `prueba-crud-api.txt` §5 |

Todas las capturas son reales y se tomaron automáticamente con Playwright durante la prueba de la sección 12.3.

**Figura A1.** Dashboard con indicadores calculados por Oracle y el estado de conexión.
![Dashboard](../screenshots/01-dashboard.png)

**Figura A2.** SELECT: listado de la tabla PRODUCTOS.
![Listado](../screenshots/02-select-listado.png)

**Figura A3.** Validación de campos en el formulario.
![Validación](../screenshots/03-validacion-formulario.png)

**Figura A4.** INSERT: formulario de registro.
![Formulario de registro](../screenshots/04-insert-formulario.png)

**Figura A5.** INSERT: confirmación y nuevo registro (ID asignado por la secuencia).
![Insert exitoso](../screenshots/05-insert-exito.png)

**Figura A6.** Error ORA-00001 (SKU duplicado) traducido y mostrado al usuario.
![Error duplicado](../screenshots/06-error-sku-duplicado.png)

**Figura A7.** UPDATE: edición del registro.
![Formulario de edición](../screenshots/07-update-formulario.png)

**Figura A8.** UPDATE: registro modificado.
![Update exitoso](../screenshots/08-update-exito.png)

**Figura A9.** Búsqueda por nombre (filtro ejecutado en Oracle).
![Búsqueda](../screenshots/09-busqueda.png)

**Figura A10.** DELETE: confirmación con la sentencia que se ejecutará.
![Confirmación de borrado](../screenshots/10-delete-confirmacion.png)

**Figura A11.** DELETE: registro eliminado.
![Delete exitoso](../screenshots/11-delete-exito.png)

**Figura A12.** Vista responsive en un teléfono (390 px).
![Móvil](../screenshots/12-responsive-movil.png)

## Anexo B: Archivos de evidencia

| Archivo | Contenido |
|---|---|
| `docs/evidencias/prueba-conexion.txt` | Salida de `npm run test:connection` |
| `docs/evidencias/health.json` | Respuesta de `GET /api/health` |
| `docs/evidencias/prueba-crud-api.txt` | Salida de `scripts/test-crud.sh` |
| `docs/evidencias/prueba-ui-e2e.txt` | Salida de la prueba de interfaz |
| `docs/evidencias/verificacion-esquema.txt` | Salida de `04_validation_queries.sql` en SQL\*Plus |
