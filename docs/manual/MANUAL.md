<div class="portada">

<p class="inst">Tecnológico Nacional de México<br/>Campus Saltillo</p>
<p class="carrera">Ingeniería en Sistemas Computacionales</p>

<p class="materia">Taller de Base de Datos</p>
<p class="unidad">Proyecto: NEXUS GAMES · Unidad 6</p>

<h1 class="titulo">NEXUS GAMES</h1>
<p class="subtitulo">Enterprise Video Game Inventory Management System</p>
<p class="tipo">Manual técnico: conexión de Oracle Autonomous Database con Node.js (TypeScript)</p>

<table class="datos">
<tr><td>Integrantes</td><td>Gael Adrián Godina Guerrero<br/>Ximena Abigail Martínez Zapata</td></tr>
<tr><td>Grupo</td><td>9:00 AM – 10:00 AM</td></tr>
</table>

</div>

<div class="salto"></div>

## Índice

1. Introducción y objetivo
2. Requisitos y tecnologías
3. Arquitectura del sistema
4. Diseño de la base de datos
5. Tablas, relaciones y restricciones
6. Secuencias y triggers
7. Instalación y configuración
8. Frontend (Next.js)
9. Backend y API REST (Express)
10. **Conexión con Oracle Autonomous Database**
11. Oracle Wallet y autenticación mTLS
12. Despliegue: Vercel, Render y Oracle Cloud
13. Operaciones CRUD
14. Pruebas realizadas
15. Evidencias
16. Reglas de negocio
17. Conclusiones
18. Bibliografía
- Anexos

> **Cómo leer este manual.** Cada resultado indica si fue **verificado** (ejecutado y comprobado contra Oracle real, con su archivo de evidencia) o si está **pendiente**. Ningún resultado, captura ni dato se inventó. Las capturas se tomaron automáticamente con Playwright durante las pruebas.

<div class="salto"></div>

# 1. Introducción y objetivo

NEXUS GAMES es un sistema web administrativo para gestionar el catálogo y las existencias de una tienda de videojuegos. Es una herramienta interna de inventario, no una tienda en línea: permite consultar, registrar, modificar y eliminar productos y ver indicadores del inventario.

El objetivo académico central es demostrar la **conexión real entre un lenguaje de programación y Oracle Database**. Cada acción en la interfaz se convierte en una sentencia SQL (`SELECT`, `INSERT`, `UPDATE` o `DELETE`) que se ejecuta sobre la tabla `PRODUCTOS` almacenada en **Oracle Autonomous Database 26ai**, en Oracle Cloud. No se usan datos simulados, almacenamiento local ni otra base de datos.

### 1.1 Objetivo general

Desarrollar una aplicación web conectada a Oracle Database que administre el catálogo de productos de una tienda de videojuegos mediante consultas, inserciones, modificaciones y eliminaciones sobre un esquema relacional correcto.

### 1.2 Objetivos específicos

- Diseñar un esquema relacional normalizado con claves primarias, claves foráneas y restricciones `NOT NULL`, `UNIQUE` y `CHECK`.
- Crear la base de datos en Oracle Cloud con un usuario de aplicación de privilegios mínimos.
- Conectar Node.js con Oracle mediante el driver oficial **node-oracledb**, con autenticación mutua TLS (mTLS).
- Implementar una API REST que ejecute SQL parametrizado.
- Construir una interfaz web que consuma la API y muestre los datos reales.
- Verificar con pruebas automatizadas que cada operación modifica los registros en Oracle.

### 1.3 Módulos del sistema

| Módulo | Función | SQL principal |
|---|---|---|
| **Inicio** | Indicadores del inventario, existencias por plataforma, productos por reabastecer y últimos registros | `SELECT` con `COUNT`, `SUM`, `CASE`, `JOIN`, `GROUP BY` |
| **Catálogo** | Búsqueda, filtros, alta, edición y baja de videojuegos | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| **Arquitectura** | Estado de la conexión comprobado en vivo y recorrido de una operación | `SELECT ... FROM DUAL` |

### 1.4 Requerimientos funcionales

| ID | Requerimiento |
|---|---|
| RF-01 | Listar los productos almacenados en Oracle con su categoría y plataforma. |
| RF-02 | Buscar productos por nombre o SKU, y filtrarlos por plataforma y categoría. |
| RF-03 | Registrar un producto nuevo (INSERT). |
| RF-04 | Modificar un producto existente (UPDATE). |
| RF-05 | Eliminar un producto con confirmación previa (DELETE). |
| RF-06 | Mostrar indicadores de inventario calculados por Oracle. |
| RF-07 | Validar los datos y mostrar mensajes de éxito y de error. |
| RF-08 | Mostrar el estado real de la conexión con la API y con Oracle. |

### 1.5 Requerimientos no funcionales

- Las credenciales de Oracle solo existen en el servidor (variables de entorno y Secret Files). Nunca llegan al navegador ni a GitHub.
- Todas las consultas usan variables de enlace (*bind variables*) para evitar la inyección SQL.
- Las conexiones se administran con un *pool* y siempre se liberan.
- El acceso al sitio exige usuario y contraseña. La API solo responde con una clave compartida entre servicios.
- La interfaz es responsive, se puede usar con teclado y respeta la preferencia de movimiento reducido.

<div class="salto"></div>

# 2. Requisitos y tecnologías

### 2.1 Tecnologías

| Capa | Tecnología | Versión | Uso |
|---|---|---|---|
| Base de datos (producción) | **Oracle Autonomous Database 26ai** (`NEXUSGAMES`, región `us-phoenix-1`) | Servidor 23.26.4.1.0 | Base de datos del proyecto (obligatoria) |
| Base de datos (desarrollo) | Oracle Database 21c Express Edition en Docker (`nexus-oracle`) | 21.3.0.0.0 | Pruebas locales con escrituras |
| Driver | **node-oracledb**, modo Thin | 26.1.0 | Conexión de Node.js con Oracle, sin Instant Client |
| Backend | Node.js + TypeScript + Express | Node 24 · Express 5 | API REST |
| Validación | Zod | 4 | Validación de datos en el backend |
| Frontend | Next.js + React + Tailwind CSS | 16.5.1 · 19.3.1 · 4.3.3 | Interfaz web |
| Hospedaje | Vercel (frontend), Render (backend), Oracle Cloud Infrastructure (base de datos) | Planes gratuitos | Despliegue |
| Pruebas | Bash + curl, Playwright, SQL\*Plus | | Pruebas automatizadas verificadas en Oracle |
| Control de versiones | Git / GitHub | | Repositorio |

### 2.2 Requisitos para ejecutar el proyecto en un equipo

| Elemento | Requisito |
|---|---|
| Node.js | 24.x (instalado con nvm). Ambos `package.json` lo fijan en `engines` |
| Cuenta de Oracle Cloud | Autonomous Database con su wallet descargado (sección 11) |
| Docker | Solo para la base local de desarrollo (sección 7.4) |
| Sistema operativo | Linux, macOS o Windows. El desarrollo se hizo en Linux |
| RAM | 4 GB libres si se usa Oracle XE local (usa ~2 GB). Para usar solo la nube basta con menos |

<div class="salto"></div>

# 3. Arquitectura del sistema

### 3.1 Vista general

<pre class="mermaid">
flowchart LR
    U["Usuario<br/>navegador"] -->|"HTTPS<br/>usuario y contraseña"| V["Vercel<br/>Next.js 16 · proxy.ts"]
    V -->|"HTTPS /api/*<br/>+ x-api-key"| R["Render<br/>Express 5 · API REST"]
    R -->|"node-oracledb Thin<br/>TCPS + mTLS (wallet)"| O[("Oracle Cloud<br/>Autonomous Database 26ai<br/>esquema NEXUS_APP")]
</pre>

El sistema tiene **tres capas**, cada una en un servicio distinto:

1. **Presentación (Vercel).** Next.js sirve la interfaz. El navegador solo llama a `/api/...` en su mismo origen. El proxy de Next.js (`src/proxy.ts`) pide usuario y contraseña, quita las credenciales del navegador y reenvía la petición a Render con la clave `x-api-key`.
2. **Lógica y acceso a datos (Render).** Express valida la clave y los datos, ejecuta el SQL y traduce los errores de Oracle.
3. **Datos (Oracle Cloud).** Autonomous Database guarda las tablas en el esquema `NEXUS_APP`. Solo acepta conexiones cifradas y autenticadas con el certificado del wallet (mTLS).

### 3.2 Recorrido de una operación

El siguiente diagrama muestra lo que ocurre cuando el usuario guarda un producto nuevo. Las otras operaciones siguen el mismo camino; solo cambia la sentencia SQL.

<pre class="mermaid">
sequenceDiagram
    autonumber
    actor U as Usuario
    participant N as Next.js (Vercel)
    participant E as Express (Render)
    participant D as node-oracledb
    participant O as Oracle Cloud
    U->>N: POST /api/products (formulario)
    N->>N: Verifica usuario y contraseña
    N->>E: Reenvía con x-api-key
    E->>E: Valida la clave y los datos (Zod)
    E->>D: execute(INSERT ... RETURNING, binds)
    D->>O: Sesión del pool (TCPS + mTLS)
    O->>O: Trigger asigna ID y verifica restricciones
    O-->>D: ID_PRODUCTO nuevo · COMMIT
    D-->>E: outBinds.id
    E-->>N: 201 Created + producto
    N-->>U: Mensaje "Producto registrado con ID N"
</pre>

Si Oracle rechaza la operación (por ejemplo, un SKU duplicado), el error `ORA-00001` regresa por el mismo camino y Express lo traduce a un mensaje en español con código HTTP 409.

### 3.3 Entornos

El mismo código se conecta a dos bases de datos. La variable `DB_ENV` elige cuál:

| `DB_ENV` | Base de datos | Uso | Variables |
|---|---|---|---|
| `cloud` | Autonomous Database `NEXUSGAMES` | **Producción** (Render) y pruebas contra la nube | `backend/.env.cloud` (local) o variables de Render |
| `local` (predeterminado) | Oracle XE 21c en Docker | Desarrollo y pruebas con escrituras | `backend/.env` |

En modo `cloud`, de `backend/.env` solo se toman las variables que no empiezan con `DB_`, así que las credenciales de los dos entornos nunca se mezclan. Los dos archivos están en `.gitignore`.

### 3.4 Estructura del repositorio

```
database_nexux_games_lis/
├── backend/                     API REST (Node.js + Express + TypeScript)
│   ├── src/
│   │   ├── config/              env.ts · db.ts (conexión) · oracleDiagnostics.ts
│   │   ├── repositories/        productRepository.ts · catalogRepository.ts (único lugar con SQL)
│   │   ├── controllers/         productController.ts
│   │   ├── routes/              index.ts
│   │   ├── middleware/          auth.ts · rateLimit.ts · errorHandler.ts
│   │   ├── validation/          productSchema.ts
│   │   ├── app.ts · server.ts
│   └── scripts/                 test-connection · test-cloud-connection · diag-oracle
│                                cloud-setup · cloud-seed · cloud-catalog · db-query
├── frontend/                    Interfaz (Next.js 16 + Tailwind 4)
│   └── src/  app/ (inicio, productos, arquitectura) · components/ · lib/ · proxy.ts
├── database/                    Scripts SQL 00–05, reset_schema.sql y cloud/
├── scripts/                     test-crud.sh · test-security.sh · ui-e2e.js · build-manual.js
├── render.yaml                  Blueprint de Render (sin secretos)
└── docs/                        manual, evidencias, capturas, guías de despliegue
```

<div class="salto"></div>

# 4. Diseño de la base de datos

### 4.1 Análisis y normalización

La propuesta inicial guardaba la plataforma y la categoría como texto dentro de `PRODUCTOS`. Eso viola la **tercera forma normal (3FN)**: el nombre de una categoría depende de la categoría, no del producto. Además, permitiría inconsistencias como "PS5", "Ps5" y "PlayStation 5" para la misma consola.

Por eso el esquema separa dos tablas de catálogo:

- **CATEGORIAS**: género del videojuego (Acción, RPG, Shooter...).
- **PLATAFORMAS**: consola o sistema (PlayStation 5, Xbox Series X|S, Nintendo Switch 2, PC).
- **PRODUCTOS**: tabla principal. Cada registro es un **SKU**, es decir, un videojuego en una plataforma concreta, porque la versión de PS5 y la de PC tienen precio y existencias distintos.

Relaciones: una categoría clasifica a muchos productos (1:N) y una plataforma tiene muchos productos (1:N).

### 4.2 Modelo entidad-relación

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

### 4.3 Modelo relacional

- **CATEGORIAS** (<u>ID_CATEGORIA</u>, NOMBRE, DESCRIPCION)
- **PLATAFORMAS** (<u>ID_PLATAFORMA</u>, NOMBRE, FABRICANTE)
- **PRODUCTOS** (<u>ID_PRODUCTO</u>, SKU, NOMBRE, *ID_CATEGORIA*, *ID_PLATAFORMA*, PRECIO, STOCK, STOCK_MINIMO, FECHA_REGISTRO)
  - *ID_CATEGORIA* → CATEGORIAS(ID_CATEGORIA)
  - *ID_PLATAFORMA* → PLATAFORMAS(ID_PLATAFORMA)

<div class="salto"></div>

# 5. Tablas, relaciones y restricciones

### 5.1 Diccionario de datos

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

### 5.2 Relaciones

| Relación | Cardinalidad | Clave foránea | Al borrar el padre |
|---|---|---|---|
| CATEGORIAS → PRODUCTOS | 1:N | `FK_PRODUCTOS_CATEGORIA` | Se rechaza (`ORA-02292`) si tiene productos. No hay `ON DELETE CASCADE` |
| PLATAFORMAS → PRODUCTOS | 1:N | `FK_PRODUCTOS_PLATAFORMA` | Se rechaza (`ORA-02292`) si tiene productos |

### 5.3 Restricciones (verificadas en Oracle Cloud)

| Tipo | Cantidad | Detalle |
|---|---:|---|
| PRIMARY KEY | 3 | Una por tabla |
| UNIQUE | 3 | `NOMBRE` de categoría, `NOMBRE` de plataforma y `SKU` |
| NOT NULL | 11 | Columnas obligatorias, con nombre propio |
| CHECK | 4 | Precio ≥ 0, stock ≥ 0, stock mínimo ≥ 0 y formato de SKU con `REGEXP_LIKE` |
| FOREIGN KEY | 2 | Producto → categoría y producto → plataforma |
| **Total** | **23** | `npm run cloud:setup -- --check` informa 23/23 habilitadas y validadas (`esquema-cloud.txt`, `catalogo-real-cloud.txt`) |

Además hay 8 índices: 3 de las claves primarias, 3 de las restricciones UNIQUE y 2 creados a mano sobre las claves foráneas (`IX_PRODUCTOS_CATEGORIA`, `IX_PRODUCTOS_PLATAFORMA`), porque Oracle no los crea automáticamente.

### 5.4 Definición de la tabla principal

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

### 5.5 Scripts SQL

| Archivo | Contenido |
|---|---|
| `database/00_create_user.sql` | Creación manual del usuario de aplicación con privilegios mínimos (equivalente a lo que hizo el contenedor) |
| `database/01_create_tables.sql` | `CREATE TABLE` de las 3 tablas, restricciones, índices y comentarios |
| `database/02_sequences.sql` | Secuencias y triggers `BEFORE INSERT` que asignan las claves primarias |
| `database/03_seed_data.sql` | Datos iniciales: 7 categorías, 4 plataformas y 10 productos |
| `database/04_validation_queries.sql` | Consultas para verificar tablas, restricciones, relaciones y datos |
| `database/reset_schema.sql` | Elimina los objetos para recrear el esquema desde cero |
| `database/05_catalogo_real.sql` | Actualiza una base con la carga ficticia anterior al catálogo de 18 videojuegos reales (solo UPDATE e INSERT condicionales) |
| `database/cloud/00_create_app_user.sql` | Crea `NEXUS_APP` en Autonomous Database con `CREATE SESSION` y cuota en `DATA` (ADB no tiene tablespace `USERS`) |
| `database/cloud/01_create_schema.sql` | Crea el esquema en la nube reutilizando `01_create_tables.sql` y `02_sequences.sql` sin cambios |

<div class="salto"></div>

# 6. Secuencias y triggers

Cada tabla obtiene su clave primaria de una **secuencia** (`SEQ_CATEGORIAS`, `SEQ_PLATAFORMAS`, `SEQ_PRODUCTOS`, con `START WITH 1` y `NOCACHE`). Un **trigger** `BEFORE INSERT` asigna el siguiente valor cuando el INSERT no trae ID:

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

| Objeto | Tipo | Función |
|---|---|---|
| `SEQ_CATEGORIAS` / `TRG_CATEGORIAS_ID` | Secuencia + trigger | ID de `CATEGORIAS` |
| `SEQ_PLATAFORMAS` / `TRG_PLATAFORMAS_ID` | Secuencia + trigger | ID de `PLATAFORMAS` |
| `SEQ_PRODUCTOS` / `TRG_PRODUCTOS_ID` | Secuencia + trigger | ID de `PRODUCTOS` |

Se eligió secuencia + trigger en lugar de `GENERATED AS IDENTITY` para mostrar estos objetos clásicos de Oracle. La API recupera el ID asignado en la misma sentencia con `RETURNING ID_PRODUCTO INTO :id` (sección 13.2).

> **Huecos en los ID.** Un INSERT que falla (por ejemplo, por SKU duplicado) ya consumió un valor de la secuencia. Por eso en la nube los productos nuevos recibieron los ID 14–21 y no 11–18. Es el comportamiento normal de Oracle: las secuencias no garantizan números consecutivos.

Los 17 objetos del esquema (3 tablas, 3 secuencias, 3 triggers y 8 índices) existen en Oracle Cloud: `npm run cloud:setup -- --check` informó «Objetos esperados presentes: 17/17» (`docs/evidencias/esquema-cloud.txt`).

<div class="salto"></div>

# 7. Instalación y configuración

### 7.1 Clonar el repositorio e instalar dependencias

```bash
git clone <url-del-repositorio> nexus-games && cd nexus-games
source ~/.nvm/nvm.sh && nvm install 24 && nvm use 24
cd backend  && npm ci
cd ../frontend && npm ci
```

### 7.2 Crear la base de datos en Oracle Cloud

1. En la consola de OCI se creó la Autonomous Database **`NEXUSGAMES`** (26ai, Always Free, región Phoenix, `us-phoenix-1`), con acceso desde cualquier lugar y **mTLS obligatorio**.
2. Se descargó el wallet de la instancia y se extrajo **fuera del repositorio** (sección 11).
3. Se preparó `backend/.env.cloud.admin` con el usuario ADMIN. Ese archivo solo lo usa el script de preparación.
4. Se ejecutó la preparación del esquema, que crea `NEXUS_APP` y los 17 objetos y nunca ejecuta `DROP` ni `DELETE`:

```bash
cd backend
npm run cloud:setup -- --dry-run     # revisa las 19 sentencias sin conectarse
npm run cloud:setup -- --apply       # crea NEXUS_APP y el esquema (sin datos)
npm run cloud:setup -- --check       # verifica (solo lectura)
npm run cloud:seed                   # carga los datos iniciales, solo si las tablas están vacías
npm run cloud:catalog -- --apply     # pasa al catálogo de 18 videojuegos reales
```

`--apply` genera una contraseña aleatoria para `NEXUS_APP` y la escribe en `backend/.env.cloud` (permisos 600) sin imprimirla. A partir de ahí la aplicación **nunca usa ADMIN**.

### 7.3 Variables de entorno

**Backend** (`backend/.env.cloud` en local; en Render, variables del servicio):

| Variable | Contenido | ¿Secreta? |
|---|---|---|
| `DB_ENV` | `cloud` | No |
| `DB_USER` | `NEXUS_APP` | No |
| `DB_PASSWORD` | Contraseña de `NEXUS_APP` | **Sí** |
| `DB_CONNECT_STRING` | Alias TNS `nexusgames_tp` | No |
| `DB_WALLET_LOCATION` | Carpeta con `tnsnames.ora` y `ewallet.pem` | No |
| `DB_WALLET_PASSWORD` | Contraseña del wallet | **Sí** |
| `API_KEY` | Clave compartida con el frontend (≥ 32 caracteres) | **Sí** |
| `CORS_ORIGIN`, `PORT`, `TRUST_PROXY` | Origen permitido, puerto y proxy de confianza | No |

**Frontend** (`frontend/.env.local` en local; en Vercel, *Environment Variables*). Ninguna lleva el prefijo `NEXT_PUBLIC_`, así que ninguna llega al navegador:

| Variable | Contenido |
|---|---|
| `BACKEND_URL` | URL del backend. El build falla si falta o, en Vercel, si no usa `https://` |
| `API_KEY` | La misma clave que en el backend |
| `APP_USER` / `APP_PASSWORD` | Usuario y contraseña de acceso al sitio |

Las plantillas `backend/.env.example` y `frontend/.env.example` no contienen valores reales.

### 7.4 Base local de desarrollo (opcional)

Para probar escrituras sin tocar la nube se usa Oracle Database 21c XE en Docker, con volumen persistente:

```bash
docker run -d --name nexus-oracle -p 1521:1521 \
  -e ORACLE_PASSWORD="<contraseña_de_SYS>" \
  -e APP_USER=NEXUS_APP -e APP_USER_PASSWORD="<contraseña_de_NEXUS_APP>" \
  -v nexus-oracle-data:/opt/oracle/oradata gvenzl/oracle-xe:21-slim
docker logs -f nexus-oracle            # esperar "DATABASE IS READY TO USE!"
```

Después se ejecutan `database/01_create_tables.sql`, `02_sequences.sql` y `03_seed_data.sql` con SQL\*Plus como `NEXUS_APP`. Resultado real: 3 tablas, 2 índices, 3 secuencias, 3 triggers y 21 filas insertadas (`verificacion-esquema.txt`). La base local conserva la carga de 10 productos ficticios; la nube tiene el catálogo de 18 videojuegos reales.

### 7.5 Ejecutar en local

```bash
# Terminal 1: API contra Oracle Cloud (o DB_ENV=local para XE)
cd backend && DB_ENV=cloud PORT=4100 npm run dev
# Terminal 2: interfaz (frontend/.env.local con BACKEND_URL=http://localhost:4100)
cd frontend && npm run dev            # http://localhost:3000
```

<div class="salto"></div>

# 8. Frontend (Next.js)

### 8.1 Organización

| Archivo | Función |
|---|---|
| `src/proxy.ts` | Pide usuario y contraseña (Basic Auth) y reenvía `/api/*` al backend con `x-api-key`. Quita `authorization`, cookies y `host` antes de reenviar |
| `src/app/page.tsx` | **Inicio:** indicadores, existencias por plataforma, productos por reabastecer y últimos registros |
| `src/app/productos/page.tsx` | **Catálogo:** búsqueda, filtros, orden, vista de cuadrícula o tabla, y el CRUD completo |
| `src/app/arquitectura/page.tsx` | **Arquitectura:** estado verificado en vivo, recorrido de una operación, SQL de cada acción y modelo de datos |
| `src/components/HealthProvider.tsx` | Consulta `/api/health` cada 30 s y comparte el estado con toda la interfaz |
| `src/components/ProductForm.tsx` | Formulario con validación inmediata y vista previa de la portada |
| `src/components/GameCover.tsx` | Portada generada para cada producto (ver 8.3) |
| `src/lib/api.ts` | Cliente de la API: todas las llamadas pasan por `/api` |

### 8.2 Estado de la conexión: nunca se muestra sin verificar

El indicador de la cabecera y la página **Arquitectura** muestran solo lo que `GET /api/health` acaba de confirmar. Esa ruta ejecuta una consulta real a `DUAL` en Oracle. Los estados posibles son:

| Estado | Cuándo aparece |
|---|---|
| **Comprobando conexión** | Mientras llega la primera respuesta |
| **Oracle conectado** | La API respondió y Oracle ejecutó la consulta. Se muestra la latencia |
| **Oracle no disponible** | La API respondió 503: no pudo abrir una sesión en Oracle |
| **API sin respuesta** | El backend no respondió (por ejemplo, Render arrancando tras un periodo sin uso) |
| **Acceso a la API rechazado** | La API respondió 401: la clave entre servicios no coincide |

Los estados de error se probaron con servicios caídos a propósito. Con la API apagada, la interfaz mostró «API sin respuesta» y ninguna vez «Oracle conectado». Con una base inalcanzable mostró «Oracle no disponible», y la página de arquitectura dejó la sesión como «Sin verificar».

### 8.3 Diseño visual

- **Tema oscuro** con un color de acento violeta y un color por plataforma (PlayStation, Xbox, Nintendo y PC), que se usa en las portadas, los filtros y las barras de existencias.
- **Portadas generadas.** La tabla `PRODUCTOS` no tiene columna de imagen y el esquema no se modificó. Cada producto recibe una portada dibujada con CSS a partir de sus propios datos: una franja con el color de la plataforma, un tono según la categoría y un patrón derivado del SKU. No se usan imágenes con derechos de autor.
- **Estados de interfaz.** Esqueletos mientras carga, mensaje de error con botón «Reintentar» y aviso de arranque en frío de Render, estado vacío con acción sugerida, mensajes de éxito y confirmación de borrado que muestra la sentencia `DELETE`.
- **Responsive y accesible.** Funciona desde 390 px de ancho. Los campos tienen etiquetas asociadas, el foco es visible y las animaciones se desactivan con «reducir movimiento».

<div class="salto"></div>

# 9. Backend y API REST (Express)

### 9.1 Capas

| Capa | Archivo | Responsabilidad |
|---|---|---|
| Configuración | `config/env.ts` | Lee y valida las variables. Sin las obligatorias, el servidor no arranca |
| Conexión | `config/db.ts` | Pool de node-oracledb y traducción de errores sin secretos |
| Datos | `repositories/*.ts` | **Único lugar con SQL**, siempre con *bind variables* |
| Lógica | `controllers/productController.ts` | Valida con Zod y llama al repositorio |
| Rutas | `routes/index.ts` | Define los endpoints |
| Seguridad | `middleware/auth.ts`, `rateLimit.ts` | Clave `x-api-key` (comparación de tiempo constante) y límite de peticiones |
| Errores | `middleware/errorHandler.ts` | Traduce `ORA-` y `NJS-` a HTTP con mensajes en español |

### 9.2 Endpoints

| Método | Ruta | SQL | Respuestas |
|---|---|---|---|
| GET | `/api/healthz` | Ninguno (pública) | 200 `{"status":"ok"}` |
| GET | `/api/health` | `SELECT SYSTIMESTAMP, USER, SYS_CONTEXT(...) FROM DUAL` | 200 / 503 |
| GET | `/api/products?q=` | `SELECT` + `JOIN` con filtro opcional | 200 |
| GET | `/api/products/:id` | `SELECT ... WHERE ID_PRODUCTO = :id` | 200 / 404 |
| POST | `/api/products` | `INSERT ... RETURNING ID_PRODUCTO INTO :id` | 201 / 400 / 409 |
| PUT | `/api/products/:id` | `UPDATE ... WHERE ID_PRODUCTO = :id` | 200 / 400 / 404 / 409 |
| DELETE | `/api/products/:id` | `DELETE ... WHERE ID_PRODUCTO = :id` | 204 / 404 |
| GET | `/api/categories`, `/api/platforms` | `SELECT` de catálogos | 200 |
| GET | `/api/stats` | Agregados con `COUNT`, `SUM`, `CASE` y `GROUP BY` | 200 |

Todas las rutas, salvo `/api/healthz`, exigen la cabecera `x-api-key` y responden 401 sin ella. `/api/healthz` existe para el *health check* de Render: responde al instante sin consultar Oracle, de modo que el despliegue no depende de la base de datos.

### 9.3 Seguridad

- **Límite de peticiones:** 120 por minuto en general y 30 escrituras por minuto por visitante. Al superarlo se responde 429.
- **Falla cerrado:** con `DB_ENV=cloud`, la API no arranca sin `API_KEY`. En producción, el frontend responde 503 si le faltan sus variables.
- **Sin datos internos:** en la nube, `/api/health` no muestra el nombre del servicio de Oracle, sino «Oracle Autonomous Database». Los registros nunca imprimen contraseñas, hosts, IPs ni el contenido del wallet.

<div class="salto"></div>

# 10. Conexión con Oracle Autonomous Database

Esta sección describe paso a paso cómo se conectó **Node.js (TypeScript)** con **Oracle Autonomous Database** usando el driver oficial **node-oracledb**.

### 10.1 Paso 1: instalar el driver

```bash
cd backend
npm install oracledb express cors dotenv zod
npm install -D typescript tsx @types/node @types/express @types/cors @types/oracledb
```

### 10.2 Paso 2: modo Thin

node-oracledb tiene dos modos:

- **Thin** (predeterminado desde la versión 6): escrito en JavaScript, se conecta directamente a Oracle y **no requiere Oracle Instant Client**.
- **Thick:** usa las bibliotecas nativas de Oracle Client.

Se usa el modo **Thin**: basta con `npm install` y funciona igual en el equipo de desarrollo y en Render. Con mTLS, el modo Thin lee `tnsnames.ora` para resolver el alias y `ewallet.pem` para el certificado (sección 11). La propiedad `oracledb.thin` devuelve `true`.

### 10.3 Paso 3: opciones de conexión según el entorno

Una sola función arma las opciones de conexión para el pool del servidor y para los scripts de prueba (`src/config/db.ts`):

```ts
export function connectionOptions(): oracledb.ConnectionAttributes {
  const base = {
    user: env.DB_USER,                  // NEXUS_APP
    password: env.DB_PASSWORD,
    connectString: env.DB_CONNECT_STRING, // local: localhost:1521/XEPDB1 · nube: nexusgames_tp
  };
  if (env.DB_ENV === "cloud" || env.DB_WALLET_LOCATION) {
    return {
      ...base,
      configDir: env.DB_WALLET_LOCATION,      // donde está tnsnames.ora
      walletLocation: env.DB_WALLET_LOCATION, // donde está ewallet.pem
      walletPassword: env.DB_WALLET_PASSWORD,
    };
  }
  return base;
}
```

- En **local**, `connectString` usa *Easy Connect* (`host:puerto/servicio`).
- En la **nube**, `connectString` es un **alias TNS**. El alias `nexusgames_tp` apunta al servicio *TP* (transaccional) de la base y se resuelve con el `tnsnames.ora` del wallet.

### 10.4 Paso 4: primera conexión a la nube

`backend/scripts/test-cloud-connection.ts` (`npm run test:cloud`) es de solo lectura: comprueba que existan los archivos del wallet sin leer su contenido, abre una conexión, ejecuta `SELECT 1 FROM DUAL`, muestra la sesión y la cierra.

**Resultado real** (`docs/evidencias/esquema-cloud.txt`, 2026-12-09):

```
Prueba de conexion a Oracle Autonomous Database
  Driver  : node-oracledb 26.1.0 (modo Thin)
  Alias   : nexusgames_tp
Conexion exitosa (465 ms)
  SELECT 1 FROM DUAL -> 1
  Base de datos : GD59B14E4CC18FF_NEXUSGAMES
  Usuario       : NEXUS_APP
  Servidor      : Oracle 23.26.4.1.0
Conexion cerrada
```

La versión de servidor 23.26 corresponde a Oracle AI Database 26ai.

### 10.5 Paso 5: pool de conexiones

Abrir una conexión nueva para cada petición sería lento, sobre todo con TLS. La API crea un **pool** al iniciar y presta sus conexiones:

```ts
export async function initPool(): Promise<void> {
  pool = await oracledb.createPool({
    ...connectionOptions(),
    poolMin: 1, poolMax: 5, poolIncrement: 1,
    queueTimeout: 15_000,   // sin conexión libre, falla a los 15 s (NJS-040)
  });
}

export async function withConnection<T>(fn: (c: oracledb.Connection) => Promise<T>) {
  const conn = await pool!.getConnection();
  try { return await fn(conn); }
  finally { await conn.close(); }   // siempre se devuelve al pool
}
```

En modo Thin, `createPool` no abre conexiones de inmediato. Por eso, al arrancar, el servidor **verifica** la conexión en segundo plano y escribe `[oracle] Conexion verificada como NEXUS_APP` o el código de error, sin secretos.

### 10.6 Paso 6: verificar en cualquier momento (`/api/health`)

```sql
SELECT SYSTIMESTAMP AS AHORA, USER AS USUARIO,
       SYS_CONTEXT('USERENV', 'SERVICE_NAME') AS SERVICIO
FROM DUAL
```

La interfaz usa esta respuesta para el indicador «Oracle conectado» y la página **Arquitectura** (figura 14).

### 10.7 Paso 7: consultas parametrizadas (*bind variables*)

Los valores viajan **separados** del texto SQL, así que no es posible inyectar SQL:

```ts
// CORRECTO (lo que usa el proyecto)
await conn.execute(`DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id`, { id });

// INCORRECTO (vulnerable a inyección SQL, NO se usa)
await conn.execute(`DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = ${id}`);
```

### 10.8 Diagnóstico de la conexión

El alias del wallet reintenta la conexión 20 veces (`retry_count=20`, `retry_delay=3`). Por eso cualquier falla de red o de TLS se ve solo como `NJS-040` después de más de 60 s. Para encontrar la causa real, `src/config/oracleDiagnostics.ts` comprueba **seis etapas** por separado, con tiempos máximos. Se ejecuta automáticamente si la verificación de arranque falla, con `DIAG_ORACLE=1` o con `npm run diag:oracle`:

| Etapa | Qué comprueba |
|---|---|
| 1. Archivos | Existen `tnsnames.ora` y `ewallet.pem`, el alias está presente; huellas SHA-256 cortas |
| 2. Wallet | La contraseña descifra la clave privada, sin usar la red |
| 3. DNS | El host del alias se resuelve |
| 4. TCP | El puerto acepta conexiones |
| 5. TLS/mTLS | El *handshake* con el certificado del wallet se completa |
| 6. Oracle | Se abre una sesión real como `NEXUS_APP`, sin reintentos |

Este diagnóstico encontró un problema real en Render: la etapa 2 informó `ERR_OSSL_BAD_DECRYPT`, porque la contraseña del wallet estaba mal capturada en el panel. Se corrigió escribiéndola de nuevo, sin comillas (sección 12.2).

### 10.9 Errores frecuentes

| Error | Causa probable |
|---|---|
| `[config] Variables ... faltantes (DB_ENV=cloud)` | Falta `backend/.env.cloud` o alguna variable |
| `NJS-516` / `NJS-517` | No se encuentra `tnsnames.ora` o el alias no está en él |
| `ERR_OSSL_BAD_DECRYPT` en la etapa 2 | `DB_WALLET_PASSWORD` incorrecta |
| `ORA-01017` | Usuario o contraseña de la base incorrectos |
| `NJS-040` / `NJS-510` | Red bloqueada (ACL), base detenida, o cualquiera de las anteriores enmascarada por los reintentos: ejecutar el diagnóstico |
| `NJS-503` | Oracle local no iniciado (`docker start nexus-oracle`) |

<div class="salto"></div>

# 11. Oracle Wallet y autenticación mTLS

### 11.1 Qué es

Autonomous Database exige **TLS mutuo (mTLS)**: el cliente y el servidor se autentican con certificados. El **wallet** es un archivo ZIP que se descarga de la consola de OCI y contiene esos certificados y la configuración de red. Se protege con una contraseña elegida al descargarlo.

| Archivo | ¿Lo usa el modo Thin? | Contenido |
|---|---|---|
| `tnsnames.ora` | **Sí** | Alias de conexión (`nexusgames_tp`, `_high`, `_low`...) con el host, el puerto y los reintentos |
| `ewallet.pem` | **Sí** | Certificados y clave privada del cliente, cifrada con la contraseña del wallet |
| `cwallet.sso`, `ewallet.p12`, `sqlnet.ora`, `keystore.jks`, etc. | No | Formatos para el modo Thick, Java y otras herramientas |

### 11.2 Cómo se guardó

```bash
mkdir -p ~/.config/nexus-games/oracle-wallet
unzip -o ~/Downloads/Wallet_NEXUSGAMES.zip -d ~/.config/nexus-games/oracle-wallet
chmod 700 ~/.config/nexus-games ~/.config/nexus-games/oracle-wallet
chmod 600 ~/.config/nexus-games/oracle-wallet/*
```

- El wallet vive **fuera del repositorio**, con permisos solo para su dueño, y `.gitignore` excluye además cualquier carpeta de wallet.
- En **Render** se suben solo `tnsnames.ora` y `ewallet.pem` como *Secret Files*. Render los publica en `/etc/secrets/`, y `DB_WALLET_LOCATION=/etc/secrets`.
- La contraseña del wallet solo existe en `backend/.env.cloud` (local) y en las variables de Render.

### 11.3 Cómo funciona la conexión cifrada

<pre class="mermaid">
sequenceDiagram
    participant D as node-oracledb (Thin)
    participant O as Autonomous Database
    D->>D: Lee tnsnames.ora y resuelve nexusgames_tp
    D->>D: Descifra la clave de ewallet.pem con walletPassword
    D->>O: TCPS: inicia TLS
    O-->>D: Certificado del servidor
    D->>D: Verifica el certificado y el nombre del servidor
    D->>O: Certificado del cliente (mTLS)
    O-->>D: Canal cifrado y autenticado
    D->>O: Inicio de sesión de NEXUS_APP (usuario y contraseña)
    O-->>D: Sesión lista
</pre>

El certificado prueba que el cliente tiene un wallet válido de esa base. El usuario y la contraseña identifican al usuario de base de datos. Se necesitan los dos.

<div class="salto"></div>

# 12. Despliegue: Vercel, Render y Oracle Cloud

| Componente | Servicio | Plan | Estado |
|---|---|---|---|
| Base de datos | Oracle Cloud · Autonomous Database 26ai `NEXUSGAMES` | Always Free | **Verificado**: conexión, esquema, datos y CRUD (sección 14) |
| Backend | Render · Web Service `nexus-games-api` | Free | **Desplegado.** Ver 12.2 |
| Frontend | Vercel | Hobby | **[PENDIENTE]**: URL pública y verificación en producción |

### 12.1 Oracle Cloud

Pasos de las secciones 7.2 y 11. Puntos de operación:

- La base debe estar en estado *Available*. Always Free la detiene tras 7 días sin actividad.
- La conexión desde Render funciona con «acceso seguro desde cualquier lugar» y mTLS. Si se activa una lista de control de acceso (ACL), hay que agregar las IP de salida de Render.

### 12.2 Render (backend)

1. *New → Blueprint* con el repositorio. `render.yaml` crea el servicio: carpeta `backend`, Node 24, build `npm ci --include=dev && npm run build`, inicio `npm start` y *health check* `/api/healthz`. El archivo no contiene secretos.
2. Variables secretas capturadas en el panel: `DB_PASSWORD`, `DB_WALLET_PASSWORD`, `API_KEY` y `CORS_ORIGIN`. Las no secretas ya vienen en el Blueprint (`DB_ENV=cloud`, `DB_USER=NEXUS_APP`, `DB_CONNECT_STRING=nexusgames_tp`, `DB_WALLET_LOCATION=/etc/secrets`).
3. *Secret Files*: `tnsnames.ora` y `ewallet.pem`.
4. Despliegue manual (*Manual Deploy*).

**Verificación del 2026-12-09, 10:13 CST**, desde la terminal y sin clave:

| Petición | Resultado |
|---|---|
| `GET https://nexus-games-api.onrender.com/api/healthz` | **200** `{"status":"ok"}` en 0.40 s |
| `GET .../api/products` sin clave | **401** `{"error":"No autorizado"}` |
| `GET .../api/health` sin clave | **401** `{"error":"No autorizado"}` |

La conexión de Render con Oracle la confirmó el equipo en el registro del servicio («Conexion verificada como NEXUS_APP»), después de corregir la contraseña del wallet. Esa consulta no se repitió desde la terminal para este manual porque la clave de Render es distinta de la local, como debe ser.

> El plan Free de Render apaga el servicio tras 15 minutos sin tráfico. La primera petición después tarda de 30 a 60 s, y la interfaz muestra un aviso de arranque en frío con el botón «Reintentar». Conviene abrir la aplicación un minuto antes de una presentación.

### 12.3 Vercel (frontend)

1. *Add New → Project* con el repositorio y **Root Directory** `frontend`. Vercel detecta Next.js.
2. *Node.js Version* 24.x.
3. Variables para Production y Preview: `BACKEND_URL` (la URL de Render, con `https://`), `API_KEY` (la misma que en Render), `APP_USER` y `APP_PASSWORD`.
4. Desplegar y anotar la URL: **[PENDIENTE]**.
5. En Render, cambiar `CORS_ORIGIN` por esa URL y volver a desplegar.

**Comprobado antes de desplegar:** el build de producción compila las rutas `/`, `/productos` y `/arquitectura` más el proxy, y **falla a propósito** si falta `BACKEND_URL` («BACKEND_URL no esta configurada...»).

**[PENDIENTE] Verificación en producción:** abrir la URL de Vercel, iniciar sesión, comprobar «Oracle conectado» y los 18 productos, y hacer un CRUD con un SKU identificable (`NX-TEST-PROD-1`).

<div class="salto"></div>

# 13. Operaciones CRUD

Todo el SQL está en `backend/src/repositories/productRepository.ts`. Cada operación usa `autoCommit: true`: la sentencia se confirma en la misma llamada, así que el cambio queda guardado en Oracle de inmediato.

### 13.1 SELECT: consultar

```ts
const SELECT_PRODUCTS = `
  SELECT P.ID_PRODUCTO, P.SKU, P.NOMBRE,
         P.ID_CATEGORIA,  C.NOMBRE  AS CATEGORIA,
         P.ID_PLATAFORMA, PL.NOMBRE AS PLATAFORMA,
         P.PRECIO, P.STOCK, P.STOCK_MINIMO, P.FECHA_REGISTRO
  FROM   PRODUCTOS P
  JOIN   CATEGORIAS  C  ON C.ID_CATEGORIA   = P.ID_CATEGORIA
  JOIN   PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA`;

-- Búsqueda por nombre o SKU sin distinguir mayúsculas
WHERE UPPER(P.NOMBRE) LIKE '%' || UPPER(:term) || '%'
   OR UPPER(P.SKU)    LIKE '%' || UPPER(:term) || '%'
```

En la interfaz: **Catálogo** (figuras 2 y 3) y la búsqueda (figura 4). La búsqueda se ejecuta en Oracle; los filtros por plataforma y categoría se aplican sobre el resultado.

### 13.2 INSERT: registrar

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

En la interfaz: **Nuevo producto** → completar el formulario → **Registrar producto** (figuras 7 y 8). El trigger asigna el ID y el mensaje de éxito lo muestra.

### 13.3 UPDATE: modificar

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

En la interfaz: icono de lápiz → **Guardar cambios** (figuras 10 y 11).

### 13.4 DELETE: eliminar

```ts
const result = await conn.execute(
  `DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id`,
  { id },
  { autoCommit: true },
);
if (result.rowsAffected === 0) /* -> HTTP 404 */;
```

En la interfaz: icono de papelera → el cuadro de confirmación muestra la sentencia que se ejecutará → **Eliminar** (figuras 12 y 13).

### 13.5 Validación y errores

La validación ocurre en tres niveles: el **frontend** muestra mensajes inmediatos, el **backend** vuelve a validar con Zod porque nunca confía en el cliente, y las **restricciones de Oracle** son la última defensa. Los errores de Oracle se traducen así:

| Código | Causa | HTTP | Mensaje |
|---|---|---|---|
| ORA-00001 | SKU duplicado (UNIQUE) | 409 | «Ya existe un registro con ese valor único» |
| ORA-02290 | Viola un CHECK | 400 | «Un valor no cumple una restricción CHECK» |
| ORA-02291 | Categoría o plataforma inexistente (FK) | 400 | «La categoría o plataforma seleccionada no existe» |
| ORA-02292 | Registro referenciado | 409 | «No se puede eliminar: está referenciado» |
| ORA-01400 | Falta un campo obligatorio | 400 | «Falta un campo obligatorio» |
| NJS-040, NJS-503, ORA-12170... | Oracle no disponible | 503 | «Base de datos no disponible. Intenta de nuevo en unos segundos.» |

<div class="salto"></div>

# 14. Pruebas realizadas

Todas las pruebas se ejecutaron contra Oracle real con Node 24. Su salida completa está en `docs/evidencias/`.

> **Política de escrituras.** En **Oracle Cloud** las pruebas de escritura usan un registro identificable (`NX-TEST-hhmmss`) que se borra al terminar, incluso si la prueba se interrumpe. Las pruebas de la interfaz con escrituras se hicieron sobre **Oracle XE local**; en la nube, la prueba de la interfaz se hizo **en modo de solo lectura** y se comprobó que los datos no cambiaron.

| # | Prueba | Base | Resultado | Evidencia |
|---|---|---|---|---|
| 1 | Conexión mTLS como `NEXUS_APP` (`npm run test:cloud`) | Cloud | **OK** · 465 ms | `esquema-cloud.txt` |
| 2 | Esquema: 17/17 objetos, 23/23 restricciones, privilegios mínimos | Cloud | **OK** | `esquema-cloud.txt` |
| 3 | CRUD por API verificado con consultas directas (`test-crud.sh`) | Cloud | **13/13 OK** · 0 registros de prueba restantes | `prueba-crud-cloud.txt` |
| 4 | Interfaz en solo lectura (`ui-e2e.js`, `READONLY=1`) | Cloud | **9/9 OK** · datos sin cambios | `prueba-ui-e2e-cloud.txt` |
| 5 | Interfaz con escrituras: alta, error de duplicado, edición y baja | XE local | **12/12 OK** | `prueba-ui-e2e-local-v2.txt` |
| 6 | CRUD por API verificado en SQL\*Plus | XE local | **10/10 OK** | `prueba-crud-local-v2.txt` |
| 7 | Seguridad: Basic Auth, `x-api-key`, límites de peticiones (`SKIP_WRITES=1`) | Cloud | **26/26 OK** | `prueba-seguridad-v2.txt` |
| 8 | Despliegue: healthz 200 y rutas protegidas 401 en Render | Render | **OK** | sección 12.2 |
| 9 | Compilación: `tsc --noEmit` en ambos proyectos y `next build` | | **OK** | sección 12.3 |
| 10 | Estados de error de la interfaz (API caída, Oracle caído) | | **OK** | sección 8.2 |

### 14.1 CRUD por API en la nube (`DB_ENV=cloud bash scripts/test-crud.sh`)

El script ejecuta cada operación por la API y después **consulta Oracle directamente**, sin pasar por la aplicación, con `backend/scripts/db-query.ts`, que solo admite `SELECT` y se conecta como `NEXUS_APP`. Antes de escribir, exige que la API informe `"environment":"cloud"` y el usuario `NEXUS_APP`.

```
== 1. SELECT
  API devuelve 18 productos; Oracle tiene 18
== 2. INSERT (NX-TEST-073423)
  Oracle: 28 | NX-TEST-073423 | Prueba CRUD | 499.5
== 3. UPDATE (id=28)
  Oracle: Prueba CRUD Editada|650|20
== 4. Validaciones y restricciones
  [OK] SKU duplicado rechazado por UNIQUE de Oracle (HTTP 409, ORA-00001)
  [OK] Categoria inexistente rechazada por FK de Oracle (HTTP 400, ORA-02291)
== 5. DELETE (id=28)
  [OK] La fila ya no existe en Oracle
== 6. Estado final
  Registros de prueba restantes (SKU NX-TEST-%): 0
TODAS LAS PRUEBAS PASARON (cloud)
```

### 14.2 Interfaz contra Oracle Cloud, solo lectura

```
Estado inicial (filas|sum stock|sum precio|max id): 18|329|19752|21
[OK] SELECT: catalogo con 18 productos = SELECT COUNT(*) en Oracle (18)
[OK] Busqueda "Halo": 1 resultado(s) = Oracle (1)
[OK] Filtro "Nintendo Switch 2": 4 producto(s) = Oracle (4)
[OK] Formularios de edicion y borrado mostrados y cancelados; Oracle sigue con 18 productos
[OK] Arquitectura: API y Oracle verificados; sesion NEXUS_APP
Estado final   (filas|sum stock|sum precio|max id): 18|329|19752|21
RESULTADO: datos de Oracle Cloud sin cambios
```

### 14.3 Interfaz con escrituras, Oracle XE local

```
[OK] INSERT por la interfaz. Oracle: 17 | NX-TEST-UI-101004 | Prueba de interfaz NEXUS | 1599.9 | 15
[OK] Error ORA-00001 (SKU duplicado) traducido y mostrado
[OK] UPDATE por la interfaz. Oracle: Prueba de interfaz NEXUS Deluxe | 1899 | 40
[OK] DELETE por la interfaz. Filas en Oracle con ese SKU: 0
UI E2E: TODAS LAS PRUEBAS PASARON
```

Después de la prueba, XE quedó igual que antes (10 productos, 0 registros `NX-TEST`).

### 14.4 Pendientes

- **[PENDIENTE]** Verificación en producción a través de Vercel (sección 12.3).
- **[PENDIENTE]** Repetir la prueba de la interfaz con escrituras contra Oracle Cloud. Requiere autorización, porque escribe en la base de producción (aunque borre su registro de prueba).

<div class="salto"></div>

# 15. Evidencias

### 15.1 Capturas de la interfaz

Las figuras 1–6, 14 y 15 se tomaron con la aplicación conectada a **Oracle Cloud** (18 videojuegos reales). Las figuras 7–13 muestran las operaciones de escritura y se tomaron con la aplicación conectada a **Oracle XE local**, por la política de la sección 14. El indicador de la cabecera de cada captura muestra a qué base estaba conectada.

**Figura 1.** Inicio: indicadores calculados por Oracle Cloud, existencias por plataforma y productos por reabastecer.
![Inicio](../screenshots/v2/01-inicio.png)

**Figura 2.** SELECT: catálogo con los 18 productos de la tabla `PRODUCTOS` en Oracle Cloud.
![Catálogo](../screenshots/v2/02-catalogo.png)

**Figura 3.** Vista de tabla con ID, SKU, categoría, plataforma, precio, existencias y fecha de registro.
![Vista de tabla](../screenshots/v2/03-catalogo-tabla.png)

**Figura 4.** Búsqueda por nombre, ejecutada en Oracle con `LIKE`.
![Búsqueda](../screenshots/v2/04-busqueda.png)

**Figura 5.** Filtro por plataforma.
![Filtro por plataforma](../screenshots/v2/05-filtro-plataforma.png)

**Figura 6.** Validación de campos en el formulario.
![Validación](../screenshots/v2/06-validacion-formulario.png)

**Figura 7.** INSERT: formulario de registro con vista previa de la portada (Oracle XE local).
![Formulario de registro](../screenshots/v2/xe-local/07-insert-formulario.png)

**Figura 8.** INSERT: producto registrado; el ID lo asignó la secuencia (Oracle XE local).
![Registro exitoso](../screenshots/v2/xe-local/08-insert-exito.png)

**Figura 9.** Error ORA-00001 (SKU duplicado) traducido y mostrado (Oracle XE local).
![SKU duplicado](../screenshots/v2/xe-local/09-error-sku-duplicado.png)

**Figura 10.** UPDATE: edición del registro (Oracle XE local).
![Edición](../screenshots/v2/xe-local/10-update-formulario.png)

**Figura 11.** UPDATE: registro modificado (Oracle XE local).
![Edición exitosa](../screenshots/v2/xe-local/11-update-exito.png)

**Figura 12.** DELETE: confirmación con la sentencia que se ejecutará (Oracle XE local).
![Confirmación de borrado](../screenshots/v2/xe-local/12-delete-confirmacion.png)

**Figura 13.** DELETE: registro eliminado (Oracle XE local).
![Borrado exitoso](../screenshots/v2/xe-local/13-delete-exito.png)

**Figura 14.** Arquitectura: estado verificado en vivo contra Oracle Cloud (sesión `NEXUS_APP`, modo Thin) y recorrido de una operación.
![Arquitectura](../screenshots/v2/14-arquitectura.png)

**Figura 15.** Vista en un teléfono (390 px), conectada a Oracle Cloud.
![Móvil](../screenshots/v2/15-responsive-movil.png)

### 15.2 Evidencias por requisito de la rúbrica

| Requisito | Peso | Evidencia |
|---|---:|---|
| Esquema correcto | 25% | Scripts `database/01–03`; `esquema-cloud.txt` (17/17 objetos, 23 restricciones); `verificacion-esquema.txt`; secciones 4–6 |
| Conexión con una tabla | 50% | `esquema-cloud.txt` (`test:cloud`); `prueba-crud-cloud.txt` §1; `prueba-ui-e2e-cloud.txt`; figuras 2 y 14; sección 10 |
| Insertar | 8.3% | `prueba-crud-cloud.txt` §2; `prueba-ui-e2e-local-v2.txt`; figuras 7–8 |
| Modificar | 8.3% | `prueba-crud-cloud.txt` §3; figuras 10–11 |
| Borrar | 8.3% | `prueba-crud-cloud.txt` §5; figuras 12–13 |

<div class="salto"></div>

# 16. Reglas de negocio

| Regla | Dónde se aplica |
|---|---|
| Cada producto es un **SKU**: un videojuego en una plataforma. El mismo juego en PS5 y en PC son dos productos con precio y existencias propios | Modelo de datos |
| El SKU es **único**, de 4 a 20 caracteres, solo mayúsculas, dígitos y guiones (`^[A-Z0-9-]{4,20}$`) | Formulario, Zod, `UQ_PRODUCTOS_SKU` y `CK_PRODUCTOS_SKU_FORMATO` |
| El nombre del producto tiene de 2 a 120 caracteres | Formulario, Zod y `VARCHAR2(120) NOT NULL` |
| El precio, las existencias y el stock mínimo **no pueden ser negativos**; las existencias son enteras | Formulario, Zod y restricciones CHECK |
| El stock mínimo vale 5 si no se indica | Zod y `DEFAULT 5` |
| Todo producto pertenece a una categoría y a una plataforma existentes | Listas del formulario y claves foráneas |
| No se puede borrar una categoría o plataforma que tenga productos | Claves foráneas sin `ON DELETE CASCADE` (`ORA-02292`) |
| Un producto está **por reabastecer** cuando `STOCK <= STOCK_MINIMO`, y **agotado** cuando `STOCK = 0` | Consulta de `/api/stats`; etiquetas de la interfaz |
| El **valor del inventario** es `SUM(STOCK * PRECIO)` | Consulta de `/api/stats` |
| La fecha de registro la asigna Oracle (`DEFAULT SYSDATE`) | Esquema |
| Eliminar un producto siempre pide confirmación | Interfaz |
| Los precios del catálogo son **demostrativos** en pesos mexicanos; el stock es ficticio | `docs/CATALOGO.md` |

<div class="salto"></div>

# 17. Conclusiones

Se desarrolló NEXUS GAMES, un sistema web conectado a **Oracle Autonomous Database 26ai en Oracle Cloud** que cumple los requisitos del proyecto, verificados con pruebas reales:

- **Esquema correcto:** tres tablas en tercera forma normal, con claves primarias generadas por secuencias y triggers, claves foráneas y 23 restricciones, creadas en la nube con un usuario de privilegios mínimos.
- **Conexión con una tabla:** Node.js se conecta a Oracle Cloud con el driver oficial node-oracledb en modo Thin, por un canal cifrado con mTLS, y consulta la tabla `PRODUCTOS`.
- **Insertar, modificar y borrar:** las tres operaciones se ejecutaron desde la API contra Oracle Cloud y desde la interfaz contra Oracle XE, y se comprobaron consultando Oracle directamente.
- **Despliegue:** la API funciona en Render con el wallet como *Secret Files* y rutas protegidas. El frontend está listo para Vercel; su verificación en producción queda pendiente.

Conocimientos aplicados:

1. El modelado relacional y la normalización evitan redundancias e inconsistencias. Las restricciones en la base protegen los datos aunque la aplicación falle.
2. Conectarse a Oracle requiere el driver, una cadena de conexión y un usuario con privilegios. En la nube se suma el wallet: el certificado autentica al cliente y la contraseña, al usuario.
3. Separar la configuración en variables de entorno permitió usar el mismo código con Oracle XE local y con Oracle Cloud.
4. Las *bind variables* evitan la inyección SQL y permiten que Oracle reutilice los planes de ejecución.
5. Un pool de conexiones, el cierre en bloques `finally` y los tiempos máximos evitan agotar recursos y bloqueos largos.
6. Diagnosticar por etapas (archivos, wallet, DNS, TCP, TLS y Oracle) convierte un error genérico como `NJS-040` en una causa concreta.

**Trabajo futuro:** verificación del frontend en Vercel; módulos de proveedores, almacenes y movimientos de inventario con procedimientos PL/SQL transaccionales; inicio de sesión con varios usuarios; e imágenes reales de portada (requiere agregar una columna al esquema).

<div class="salto"></div>

# 18. Bibliografía

1. Oracle Corporation. *node-oracledb Documentation*. https://node-oracledb.readthedocs.io/
2. Oracle Corporation. *node-oracledb: Connecting to Oracle Cloud Autonomous Databases*. https://node-oracledb.readthedocs.io/en/latest/user_guide/connection_handling.html
3. Oracle Corporation. *Using Oracle Autonomous Database Serverless: Connect with Client Applications*. https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/adbsb/connect-preparing.html
4. Oracle Corporation. *Download Client Credentials (Wallets)*. https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/adbsb/connect-download-wallet.html
5. Oracle Corporation. *Oracle Cloud Infrastructure: Always Free Resources*. https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
6. Oracle Corporation. *Oracle Database SQL Language Reference*. https://docs.oracle.com/en/database/oracle/oracle-database/23/sqlrf/
7. Oracle Corporation. *Oracle Database Express Edition (XE) 21c Documentation*. https://docs.oracle.com/en/database/oracle/oracle-database/21/xeinl/
8. Oracle Corporation. *SQL\*Plus User's Guide and Reference*. https://docs.oracle.com/en/database/oracle/oracle-database/21/sqpug/
9. Venzl, G. *gvenzl/oracle-xe: Oracle Database XE container images*. Docker Hub. https://hub.docker.com/r/gvenzl/oracle-xe
10. Render. *Render Blueprints (render.yaml)* y *Secret Files*. https://render.com/docs/blueprint-spec · https://render.com/docs/configure-environment-variables
11. Vercel Inc. *Next.js Documentation*. https://nextjs.org/docs
12. Vercel Inc. *Vercel: Environment Variables*. https://vercel.com/docs/environment-variables
13. OpenJS Foundation. *Express 5.x API Reference*. https://expressjs.com/
14. Node.js Project. *Node.js Documentation*. https://nodejs.org/docs/latest/api/
15. Microsoft. *TypeScript Documentation*. https://www.typescriptlang.org/docs/
16. Zod. *Zod Documentation*. https://zod.dev/
17. Tailwind Labs. *Tailwind CSS Documentation*. https://tailwindcss.com/docs
18. Microsoft. *Playwright Documentation*. https://playwright.dev/docs/intro
19. Elmasri, R. y Navathe, S. B. (2016). *Fundamentals of Database Systems* (7.ª ed.). Pearson.
20. OWASP Foundation. *SQL Injection Prevention Cheat Sheet*. https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html

<div class="salto"></div>

# Anexos

## Anexo A: Archivos de evidencia

| Archivo | Contenido |
|---|---|
| `docs/evidencias/prueba-conexion-cloud.txt` | Primera conexión a Oracle Cloud (como ADMIN, antes de crear `NEXUS_APP`) |
| `docs/evidencias/esquema-cloud.txt` | Estado del esquema en la nube y conexión como `NEXUS_APP` |
| `docs/evidencias/carga-datos-cloud.txt` | Carga inicial en la nube y prueba de idempotencia |
| `docs/evidencias/catalogo-real-cloud.txt` | Paso al catálogo de 18 videojuegos reales |
| `docs/evidencias/prueba-crud-cloud.txt` | CRUD por API en la nube (13/13) |
| `docs/evidencias/prueba-crud-lectura-cloud.txt` | Pruebas de solo lectura en la nube tras el cambio de *health check* |
| `docs/evidencias/prueba-ui-e2e-cloud.txt` | Interfaz rediseñada contra la nube, solo lectura |
| `docs/evidencias/prueba-ui-e2e-local-v2.txt` | Interfaz rediseñada con escrituras contra XE local |
| `docs/evidencias/prueba-crud-local-v2.txt` | CRUD por API contra XE local |
| `docs/evidencias/prueba-seguridad.txt`, `prueba-seguridad-v2.txt` | Pruebas de seguridad (antes y después del rediseño) |
| `docs/evidencias/prueba-conexion.txt`, `health.json`, `prueba-crud-api.txt`, `prueba-ui-e2e.txt`, `verificacion-esquema.txt` | Primeras pruebas contra Oracle XE local (interfaz anterior) |

`docs/evidencias/diagnostico-oracle.txt` existe solo en el equipo de desarrollo y está excluido de Git, porque contiene huellas del wallet.

## Anexo B: Capturas anteriores

Las capturas de la primera versión de la interfaz, conectada a Oracle XE local, se conservan en `docs/screenshots/01-dashboard.png` … `12-responsive-movil.png`. Las de este manual están en `docs/screenshots/v2/`.

## Anexo C: Documentación complementaria del repositorio

| Documento | Contenido |
|---|---|
| `docs/ORACLE_CLOUD.md` | Detalle de la conexión con Autonomous Database, permisos y scripts de la nube |
| `docs/DEPLOY.md` | Guía de despliegue en Render y Vercel, y diagnóstico |
| `docs/CATALOGO.md` | Catálogo de videojuegos con descripciones |
| `docs/DECISIONS.md` | Registro de decisiones de arquitectura |
| `docs/PROGRESS.md` | Estado y pruebas de cada entrega |
