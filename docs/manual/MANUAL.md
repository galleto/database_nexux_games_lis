<section class="portada">
<div class="barra"></div>
<div class="p-top">
<div class="inst">Tecnológico Nacional de México</div>
<div class="inst">Instituto Tecnológico de Saltillo</div>
<div class="carrera">Ingeniería en Sistemas Computacionales</div>
</div>
<div class="p-main">
<p class="materia"><b>Taller de Base de Datos</b> · Unidad 6 — Proyecto final</p>
<p class="etiqueta">Manual técnico de implementación</p>
<h1>NEXUS GAMES</h1>
<div class="regla"></div>
<p class="sub">Sistema web de inventario de videojuegos sobre Oracle Autonomous Database</p>
<p class="desc">Arquitectura distribuida en la nube: Next.js en Vercel, API REST Express en Render y Oracle Autonomous Database en Oracle Cloud Infrastructure, conectados con node-oracledb en modo Thin y autenticación mTLS.</p>
</div>
<div class="p-band">
<svg viewBox="0 0 700 135" xmlns="http://www.w3.org/2000/svg" font-family="Plex Sans, DejaVu Sans, Arial, sans-serif">
  <g fill="none" stroke="#5a5a5a" stroke-width="1.5">
    <line x1="196" y1="60" x2="262" y2="60"/><line x1="438" y1="60" x2="504" y2="60"/>
  </g>
  <g fill="#C74634"><polygon points="262,55 272,60 262,65"/><polygon points="504,55 514,60 504,65"/></g>
  <g stroke="#7a7a7a" stroke-width="1.2" fill="#222">
    <rect x="16" y="30" width="180" height="60" rx="3"/><rect x="272" y="30" width="166" height="60" rx="3"/>
  </g>
  <rect x="514" y="30" width="170" height="60" rx="3" fill="#2a1512" stroke="#C74634" stroke-width="1.6"/>
  <g fill="#ffffff" font-size="15" font-weight="600">
    <text x="32" y="56">Vercel</text><text x="288" y="56">Render</text><text x="530" y="56">Oracle Cloud</text>
  </g>
  <g fill="#bdbdbd" font-size="11">
    <text x="32" y="76">Next.js · interfaz y proxy</text><text x="288" y="76">Express · API REST</text><text x="530" y="76">Autonomous Database</text>
  </g>
  <g fill="#ff9e8f" font-size="10">
    <text x="204" y="50">HTTPS</text><text x="446" y="50">mTLS</text>
  </g>
  <line x1="16" y1="118" x2="684" y2="118" stroke="#3a3a3a" stroke-width="1"/>
</svg>
<div class="datos">
<div><span class="lbl">Integrantes</span>Gael Adrián Godina Guerrero<br/>Ximena Abigail Martínez Zapata</div>
<div><span class="lbl">Grupo</span>9:00 AM – 10:00 AM</div>
</div>
</div>
</section>

<!-- indice -->

# 1. Introducción y objetivos

NEXUS GAMES es un sistema web para una tienda de videojuegos que **vende y renta** juegos físicos. Es una herramienta interna del mostrador, no una tienda en línea: administra el catálogo, los clientes, las ventas, las rentas por día y sus devoluciones, y controla el inventario por unidades físicas. Los indicadores los calcula la base de datos.

El objetivo académico central es demostrar la **conexión real entre un lenguaje de programación y Oracle Database**. Cada acción de la interfaz se convierte en sentencias SQL (`SELECT`, `INSERT`, `UPDATE` o `DELETE`) que se ejecutan sobre el esquema relacional, comenzando por la tabla `PRODUCTOS`, almacenada en **Oracle Autonomous Database**, dentro de **Oracle Cloud Infrastructure (OCI)**. No se usan datos simulados, almacenamiento local del navegador ni otra base de datos.

El proyecto va más allá de una interfaz conectada a una tabla: es una **solución distribuida en tres servicios en la nube**. Cada servicio tiene una responsabilidad única y una frontera de seguridad propia.

## 1.1 Objetivo general

Desarrollar una aplicación web conectada a Oracle Database que administre el catálogo, los clientes, las ventas y las rentas de una tienda de videojuegos mediante consultas, inserciones, modificaciones y eliminaciones sobre un esquema relacional correcto, con operaciones transaccionales que mantengan el inventario consistente, desplegada en la nube con Oracle Autonomous Database como base de datos.

## 1.2 Objetivos específicos

- Diseñar un esquema relacional normalizado de ocho tablas con claves primarias, claves foráneas y restricciones `NOT NULL`, `UNIQUE` y `CHECK`.
- Registrar ventas y rentas con encabezado y detalle en una sola transacción, conservando el precio histórico de cada renglón.
- Impedir que dos operaciones simultáneas vendan o renten la misma última unidad.
- Crear la base de datos en Oracle Cloud con un usuario de aplicación de privilegios mínimos, separado del administrador.
- Conectar Node.js con Oracle mediante el driver oficial **node-oracledb** en modo Thin, con autenticación mutua TLS (mTLS).
- Implementar una API REST que ejecute SQL parametrizado y traduzca los errores de Oracle.
- Construir una interfaz web que consuma la API y muestre solo datos reales.
- Verificar con pruebas automatizadas que cada operación modifica los registros en Oracle.

## 1.3 Cómo leer este manual

**Estado del módulo de ventas y rentas.** El diseño de ocho tablas (capítulos 5 a 8) está definido en `database/06_ventas_rentas.sql` y se validó primero en una base Oracle XE 21c desechable con el catálogo real. El 2026-12-09 se **aplicó en Oracle Cloud** con respaldo previo y verificación (`migracion-ventas-rentas-cloud.txt`). Las pruebas y capturas de los capítulos 4, 11 y 12 se tomaron antes de la migración, con las tres tablas originales. Cada dato del manual indica de qué base proviene.

Cada resultado indica si fue **verificado**, es decir, ejecutado y comprobado contra Oracle real con su archivo de evidencia en `docs/evidencias/`. Ningún resultado, captura ni dato se inventó. Las capturas de pantalla se tomaron automáticamente con Playwright durante las pruebas. Las contraseñas, claves, certificados y el contenido del wallet **no aparecen** en este documento.

# 2. Requisitos y tecnologías

## 2.1 Requerimientos funcionales

<p class="tab" id="t-rf">Requerimientos funcionales del sistema.</p>

| ID | Requerimiento |
|---|---|
| RF-01 | Listar los productos almacenados en Oracle con su categoría y plataforma. |
| RF-02 | Buscar productos por nombre o SKU; filtrarlos por plataforma y categoría; ordenarlos. |
| RF-03 | Registrar un producto nuevo (INSERT). |
| RF-04 | Modificar un producto existente (UPDATE). |
| RF-05 | Eliminar un producto con confirmación previa (DELETE). |
| RF-06 | Mostrar indicadores de inventario calculados por Oracle. |
| RF-07 | Validar los datos y mostrar mensajes de éxito y de error comprensibles. |
| RF-08 | Mostrar el estado real de la conexión con la API y con Oracle. |
| RF-09 | Registrar, consultar, modificar y eliminar clientes; impedir eliminar clientes con operaciones. |
| RF-10 | Registrar ventas de uno o varios videojuegos con cantidades, subtotales y total. |
| RF-11 | Registrar rentas por día de uno o varios videojuegos, con fecha límite de devolución. |
| RF-12 | Registrar devoluciones totales o parciales y cancelar rentas sin devoluciones. |
| RF-13 | Controlar el inventario por unidades: totales (propias de la tienda) y disponibles. |
| RF-14 | Mostrar ventas registradas, ingresos por ventas, rentas activas e ingresos por rentas. |

## 2.2 Requerimientos no funcionales

- **Confidencialidad:** las credenciales de Oracle solo existen en el servidor (variables de entorno y *Secret Files*). Nunca llegan al navegador ni a GitHub.
- **Seguridad del SQL:** todas las consultas usan variables de enlace (*bind variables*), lo que impide la inyección SQL.
- **Uso de recursos:** las conexiones se administran con un *pool* y siempre se devuelven.
- **Control de acceso:** el sitio exige usuario y contraseña, y la API solo responde con una clave compartida entre servicios.
- **Usabilidad:** la interfaz es responsive, se usa con teclado y respeta la preferencia de movimiento reducido.

## 2.3 Tecnologías

<p class="tab" id="t-tec">Tecnologías y versiones del proyecto.</p>

| Capa | Tecnología | Versión | Función |
|---|---|---|---|
| Base de datos | **Oracle Autonomous Database** (Always Free), instancia `NEXUSGAMES` | Oracle AI Database 26ai 23.26.4.1.0 | Base de datos de producción |
| Infraestructura | **Oracle Cloud Infrastructure**, región `us-phoenix-1` | | Aloja la base autónoma |
| Driver | **node-oracledb**, modo Thin | 26.1.0 | Conexión de Node.js con Oracle sin Instant Client |
| Backend | Node.js · Express · TypeScript · Zod | 24 · 5 · 7 · 4 | API REST |
| Frontend | Next.js · React · Tailwind CSS | 16.5.1 · 19.3.1 · 4.3.3 | Interfaz web |
| Hospedaje | Vercel (frontend), Render (backend) | Planes gratuitos | Despliegue |
| Desarrollo | Oracle Database 21c XE en Docker | 21.3.0.0.0 | Pruebas locales con escrituras |
| Pruebas | Bash + curl, Playwright, SQL\*Plus | | Pruebas verificadas en Oracle |

## 2.4 Requisitos para ejecutar el proyecto

<p class="tab" id="t-req">Requisitos del equipo de desarrollo.</p>

| Elemento | Requisito |
|---|---|
| Node.js | 24.x (con nvm). Ambos `package.json` lo fijan en `engines` |
| Oracle Cloud | Autonomous Database y su wallet descargado (capítulo 4) |
| Docker | Solo para la base local de desarrollo (capítulo 14) |
| Sistema operativo | Linux, macOS o Windows. El desarrollo se hizo en Linux |

# 3. Arquitectura del sistema

## 3.1 Vista general

NEXUS GAMES se divide en **tres servicios**, cada uno alojado en un proveedor distinto y con una responsabilidad única. La [[f-arq]] muestra qué hace cada uno y qué recibe del anterior.

<div class="arq">
<div class="usuario"><b>Usuario · navegador web</b></div>
<div class="bajada">↓ HTTPS · usuario y contraseña (Basic Auth)</div>
<div class="fila">
<div class="srv"><h4>Vercel</h4><div class="tec">Next.js 16 · React 19 · Tailwind 4</div>
<ul><li>Sirve la interfaz (Inicio, Catálogo, Arquitectura).</li><li>Pide usuario y contraseña en cada petición.</li><li>Reenvía <code>/api/*</code> a Render y agrega la clave <code>x-api-key</code>.</li><li>Quita las credenciales del navegador antes de reenviar.</li></ul>
<div class="ent">database-nexux-games-lis.vercel.app</div></div>
<div class="flecha">→</div>
<div class="srv"><h4>Render</h4><div class="tec">Node.js 24 · Express 5 · TypeScript · Zod</div>
<ul><li>Exige la clave <code>x-api-key</code> y limita las peticiones.</li><li>Valida los datos con Zod.</li><li>Ejecuta el SQL con <em>bind variables</em> mediante un pool.</li><li>Traduce los errores <code>ORA-</code> a HTTP.</li></ul>
<div class="ent">nexus-games-api.onrender.com</div></div>
<div class="flecha">→</div>
<div class="srv db"><h4>Oracle Cloud (OCI)</h4><div class="tec">Autonomous Database · 26ai</div>
<ul><li>Guarda las tablas del esquema <code>NEXUS_APP</code>.</li><li>Asigna los ID con secuencias y triggers.</li><li>Hace cumplir las 23 restricciones de integridad.</li><li>Solo acepta conexiones TCPS con mTLS.</li></ul>
<div class="ent">Región us-phoenix-1 · Always Free</div></div>
</div>
</div>
<p class="fig" id="f-arq">Arquitectura distribuida de NEXUS GAMES: tres servicios y sus responsabilidades.</p>

Entre Render y Oracle viaja la conexión de **node-oracledb en modo Thin** por **TCPS** (TCP cifrado con TLS) y con **autenticación mutua**: Render presenta el certificado del wallet de la base, además del usuario y la contraseña de `NEXUS_APP`.

## 3.2 Recorrido de una solicitud

El recorrido completo es **Usuario → Vercel (Next.js) → Render (Express) → node-oracledb → Oracle Autonomous Database**, y la respuesta regresa por el mismo camino. La [[f-flujo]] lo muestra para el registro de un producto. Las demás operaciones siguen el mismo camino; solo cambia la sentencia SQL.

<pre class="mermaid">
sequenceDiagram
    autonumber
    actor U as Usuario
    participant V as Vercel
    participant E as Render
    participant O as Oracle ADB
    U->>V: POST /api/products
    Note over V: Verifica usuario y contraseña
    V->>E: Reenvía con x-api-key
    Note over E: Valida clave y datos (Zod)<br/>node-oracledb: TCPS + mTLS
    E->>O: INSERT ... RETURNING
    Note over O: El trigger asigna el ID<br/>y se verifican las restricciones
    O-->>E: ID nuevo · COMMIT
    E-->>V: 201 Created
    V-->>U: «Producto registrado con ID N»
</pre>
<p class="fig" id="f-flujo">Recorrido de una solicitud de registro, desde el navegador hasta Oracle y de regreso.</p>

Si Oracle rechaza la operación, por ejemplo por un SKU duplicado, el error `ORA-00001` regresa por el mismo camino y Express lo convierte en una respuesta HTTP 409 con un mensaje en español.

## 3.3 URL públicas

<p class="tab" id="t-urls">Servicios publicados del proyecto.</p>

| Servicio | URL | Acceso |
|---|---|---|
| Frontend (Vercel) | https://database-nexux-games-lis.vercel.app | Pide usuario y contraseña del sitio |
| Backend (Render) | https://nexus-games-api.onrender.com | Solo `/api/healthz` es público; el resto exige `x-api-key` |
| Base de datos (OCI) | Sin URL pública de navegador | Solo conexiones TCPS con el wallet |

## 3.4 Entornos

El mismo código se conecta a dos bases de datos. La variable `DB_ENV` elige cuál, y las credenciales de cada entorno viven en archivos distintos, excluidos de Git.

<p class="tab" id="t-env">Entornos de base de datos.</p>

| `DB_ENV` | Base de datos | Uso | Configuración |
|---|---|---|---|
| `cloud` | Autonomous Database `NEXUSGAMES` | **Producción** (Render) y pruebas contra la nube | Variables de Render; en local, `backend/.env.cloud` |
| `local` | Oracle XE 21c en Docker | Desarrollo y pruebas con escrituras | `backend/.env` |

## 3.5 Estructura del repositorio

```
database_nexux_games_lis/
├── backend/                 API REST (Node.js + Express + TypeScript)
│   ├── src/config/          env.ts · db.ts (conexión) · oracleDiagnostics.ts
│   ├── src/repositories/    productRepository.ts · catalogRepository.ts (único lugar con SQL)
│   ├── src/controllers/     productController.ts
│   ├── src/middleware/      auth.ts · rateLimit.ts · errorHandler.ts
│   ├── src/validation/      productSchema.ts
│   └── scripts/             test-cloud-connection · diag-oracle · cloud-setup · db-query ...
├── frontend/                Next.js 16: app/ (inicio, productos, arquitectura) · components/ · proxy.ts
├── database/                Scripts SQL 00–05, reset_schema.sql y cloud/
├── scripts/                 test-crud.sh · test-security.sh · ui-e2e.js · build-manual.js
├── render.yaml              Blueprint de Render (sin secretos)
└── docs/                    manual, evidencias, capturas y guías
```

# 4. Oracle Cloud: Autonomous Database

Este capítulo explica la pieza central del proyecto: la base de datos Oracle desplegada en Oracle Cloud Infrastructure, cómo se protege y cómo se conecta la aplicación con ella.

## 4.1 Qué es Oracle Autonomous Database

**Oracle Autonomous Database** (que Oracle denomina actualmente *Autonomous AI Database*) es el servicio de base de datos administrada de Oracle Cloud. Es el mismo motor de Oracle Database, pero Oracle se encarga de las tareas que normalmente hace un administrador:

- **Aprovisionamiento:** la base se crea desde la consola en minutos, sin instalar software.
- **Parches y actualizaciones:** se aplican automáticamente.
- **Respaldos:** se hacen automáticamente.
- **Seguridad:** los datos se cifran en reposo, y las conexiones de red se cifran.
- **Ajuste:** el servicio administra la memoria y la configuración interna del motor.

Para el desarrollador, la diferencia práctica es que se trabaja solo con lo que corresponde a la aplicación: usuarios, tablas, restricciones y SQL. Todo lo demás lo administra el servicio.

## 4.2 Qué ofrece OCI para alojar bases de datos

Oracle Cloud Infrastructure es la nube de Oracle. Para este proyecto aportó:

- **Autonomous Database Always Free:** una base de datos Oracle completa sin costo, con recursos fijos. Según la documentación de Oracle, una base Always Free que pasa 7 días sin actividad se detiene automáticamente, conserva sus datos y puede volver a iniciarse desde la consola.
- **Regiones:** la base se creó en Phoenix (`us-phoenix-1`). El backend se desplegó en la región Oregon de Render, la más cercana.
- **Credenciales de cliente (wallet):** paquete descargable con los certificados para la conexión mTLS.
- **Control de acceso de red:** permite restringir por lista de IP (ACL) o aceptar conexiones desde cualquier lugar, siempre con mTLS.

## 4.3 Creación de la instancia Always Free

La instancia se creó desde la consola de OCI, en *Oracle Database → Autonomous Database → Create Autonomous Database*:

1. Nombre de la base: **`NEXUSGAMES`**.
2. Tipo de carga de trabajo: **Transaction Processing**. La sesión lo confirma: `SYS_CONTEXT('USERENV','CLOUD_SERVICE')` devuelve `OLTP`.
3. Opción **Always Free** activada.
4. Contraseña del usuario **ADMIN**, que no se usa en la aplicación (sección 4.6).
5. Acceso de red: **acceso seguro desde cualquier lugar**, con **mTLS obligatorio**.

## 4.4 Configuración de la instancia

Los datos de la [[t-inst]] se obtuvieron el 2026-12-09 con consultas de solo lectura como `NEXUS_APP` (`docs/evidencias/oracle-cloud-instancia.txt`) y con la prueba de conexión (`esquema-cloud.txt`).

<p class="tab" id="t-inst">Configuración verificada de la instancia NEXUSGAMES.</p>

| Característica | Valor verificado | Fuente |
|---|---|---|
| Producto | Oracle AI Database 26ai Enterprise Edition | `PRODUCT_COMPONENT_VERSION` |
| Versión del servidor | 23.26.4.1.0 | `PRODUCT_COMPONENT_VERSION` |
| Tipo de servicio | `OLTP` (Transaction Processing) | `SYS_CONTEXT('USERENV','CLOUD_SERVICE')` |
| Región | `us-phoenix-1` (Phoenix) | Consola de OCI |
| Protocolo de la sesión | `tcps` (TCP con TLS) | `SYS_CONTEXT('USERENV','NETWORK_PROTOCOL')` |
| Juego de caracteres | `AL32UTF8` (Unicode); nacional `AL16UTF16` | `NLS_DATABASE_PARAMETERS` |
| Alias de conexión usado | `nexusgames_tp` (servicio transaccional) | `tnsnames.ora` del wallet |
| Acceso de red | Desde cualquier lugar, mTLS obligatorio | Consola de OCI |

## 4.5 Creación del usuario NEXUS_APP

La aplicación no usa el administrador. El script `backend/scripts/cloud-setup.ts` (`npm run cloud:setup`) se conecta **una sola vez como ADMIN** y ejecuta dos scripts idempotentes:

1. `database/cloud/00_create_app_user.sql` crea el usuario solo si no existe. La contraseña llega como variable de enlace, y Autonomous Database usa el tablespace `DATA`, porque no tiene `USERS`:

```sql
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
ALTER USER NEXUS_APP QUOTA 100M ON DATA;
GRANT CREATE SESSION TO NEXUS_APP;
```

2. `database/cloud/01_create_schema.sql` cambia al esquema con `ALTER SESSION SET CURRENT_SCHEMA = NEXUS_APP` y reutiliza sin cambios `01_create_tables.sql` y `02_sequences.sql`.

El script genera una contraseña aleatoria de 24 caracteres para `NEXUS_APP`, que cumple la política de contraseñas de la base, y la guarda en `backend/.env.cloud` con permisos 600 sin imprimirla. Nunca ejecuta `DROP` ni `DELETE`. Si encuentra el esquema a medias, se detiene sin tocar nada.

## 4.6 Separación entre administrador y usuario de aplicación

<p class="tab" id="t-users">Usuario administrador frente a usuario de aplicación.</p>

| | ADMIN | NEXUS_APP |
|---|---|---|
| Para qué se usa | Crear el usuario y el esquema (una vez) | Todas las consultas de la aplicación |
| Dónde están sus credenciales | `backend/.env.cloud.admin`, solo en el equipo de desarrollo | `backend/.env.cloud` (local) y variables de Render |
| Privilegios de sistema | Administración de la base | Solo `CREATE SESSION` (verificado) |
| Roles | De administrador | **Ninguno** (verificado: 0 roles) |
| Espacio | | Cuota de 100 MB en `DATA`; usados 0.69 MB (verificado) |

`NEXUS_APP` es **dueño** de sus tablas, así que puede consultarlas y modificarlas sin más privilegios. No tiene `CREATE TABLE`, roles `CONNECT` o `RESOURCE`, ni privilegios `ANY`. Si alguien obtuviera sus credenciales, no podría crear objetos ni leer otros esquemas. Este es el **principio de mínimo privilegio**.

## 4.7 Oracle Wallet

Autonomous Database exige que cada cliente presente un certificado. Ese certificado viene en el **wallet**, un archivo ZIP que se descarga desde la consola (*Database connection → Download wallet*) y se protege con una contraseña elegida en ese momento.

<p class="tab" id="t-wallet">Archivos del wallet y su uso en el proyecto.</p>

| Archivo | ¿Lo usa el modo Thin? | Contenido |
|---|---|---|
| `tnsnames.ora` | **Sí** | Alias de conexión (`_tp`, `_high`, `_low`...) con host, puerto y reintentos |
| `ewallet.pem` | **Sí** | Certificados y clave privada del cliente, cifrada con la contraseña del wallet |
| `cwallet.sso`, `ewallet.p12`, `sqlnet.ora`, `keystore.jks`... | No | Formatos para otros clientes (modo Thick, Java) |

Cómo se protege el wallet en el proyecto:

- En el equipo de desarrollo se extrajo **fuera del repositorio**, en `~/.config/nexus-games/oracle-wallet`, con permisos solo para el dueño (`chmod 700` y `600`). `.gitignore` excluye además cualquier carpeta de wallet.
- En Render se subieron **solo** `tnsnames.ora` y `ewallet.pem` como *Secret Files*, que el servicio publica en `/etc/secrets/`.
- La contraseña del wallet existe solo en `backend/.env.cloud` y en las variables de Render.

## 4.8 Autenticación mTLS

En TLS normal (como en HTTPS) solo el servidor demuestra su identidad. En **TLS mutuo (mTLS)** también el cliente presenta un certificado. Autonomous Database rechaza cualquier conexión que no traiga un certificado de su wallet. Por eso la conexión requiere dos pruebas independientes: **el certificado** demuestra que el cliente tiene el wallet de esa base, y **el usuario y la contraseña** identifican al usuario de base de datos.

<pre class="mermaid">
sequenceDiagram
    participant C as node-oracledb (Render)
    participant O as Autonomous Database
    Note over C: Lee tnsnames.ora y resuelve nexusgames_tp
    Note over C: Descifra la clave de ewallet.pem<br/>con la contraseña del wallet
    C->>O: Inicia TLS sobre TCP (TCPS)
    O-->>C: Certificado del servidor
    Note over C: Verifica el certificado<br/>y el nombre del servidor
    C->>O: Certificado del cliente (mTLS)
    O-->>C: Canal cifrado y autenticado
    C->>O: Inicio de sesión de NEXUS_APP
    O-->>C: Sesión lista para ejecutar SQL
</pre>
<p class="fig" id="f-mtls">Establecimiento de la conexión TCPS con autenticación mutua (mTLS).</p>

La [[f-capas]] resume las capas que debe atravesar cualquier acceso a los datos.

<div class="capas">
<div><b>1. Acceso al sitio</b><span>Usuario y contraseña del sitio, verificados por el proxy de Next.js en Vercel.</span></div>
<div><b>2. Clave entre servicios</b><span>Render exige <code>x-api-key</code> (comparación de tiempo constante) y limita las peticiones.</span></div>
<div><b>3. Red cifrada</b><span>TCPS: el tráfico entre Render y Oracle viaja cifrado con TLS.</span></div>
<div><b>4. Certificado de cliente</b><span>mTLS: solo quien tiene el wallet de la base puede iniciar la conexión.</span></div>
<div><b>5. Usuario de base de datos</b><span><code>NEXUS_APP</code> con contraseña propia; nunca ADMIN.</span></div>
<div><b>6. Mínimo privilegio</b><span>Solo <code>CREATE SESSION</code> y cuota; ningún rol.</span></div>
<div><b>7. Integridad</b><span>PK, FK, UNIQUE, CHECK y NOT NULL rechazan datos inválidos aunque la aplicación falle.</span></div>
</div>
<p class="fig" id="f-capas">Capas de protección entre el usuario y los datos de Oracle.</p>

## 4.9 node-oracledb en modo Thin

**node-oracledb** es el driver oficial de Oracle para Node.js. Tiene dos modos:

- **Thin** (predeterminado desde la versión 6): implementa en JavaScript el protocolo de red de Oracle. Se conecta directamente a la base y **no requiere Oracle Instant Client**.
- **Thick:** usa las bibliotecas nativas de Oracle Client.

El proyecto usa el **modo Thin**. Con `npm install` basta, y funciona igual en el equipo de desarrollo y en los servidores de Render, donde no se puede instalar software nativo. Con mTLS, el modo Thin lee `tnsnames.ora` (indicado con `configDir`) para resolver el alias y `ewallet.pem` (indicado con `walletLocation`) para el certificado. La conexión TLS la establece el módulo `tls` de Node.js.

## 4.10 Configuración del backend

Una sola función arma las opciones de conexión para el pool del servidor y para los scripts de prueba (`backend/src/config/db.ts`):

```ts
export function connectionOptions(): oracledb.ConnectionAttributes {
  const base = {
    user: env.DB_USER,                    // NEXUS_APP
    password: env.DB_PASSWORD,
    connectString: env.DB_CONNECT_STRING, // nube: alias nexusgames_tp · local: localhost:1521/XEPDB1
  };
  if (env.DB_ENV === "cloud" || env.DB_WALLET_LOCATION) {
    return {
      ...base,
      configDir: env.DB_WALLET_LOCATION,      // carpeta de tnsnames.ora
      walletLocation: env.DB_WALLET_LOCATION, // carpeta de ewallet.pem
      walletPassword: env.DB_WALLET_PASSWORD,
    };
  }
  return base;
}
```

Al arrancar, el servidor crea un **pool** de conexiones (mínimo 1, máximo 5) con un tiempo máximo de espera de 15 s. En modo Thin, crear el pool no abre conexiones de inmediato. Por eso el servidor **verifica** la conexión en segundo plano y escribe `[oracle] Conexion verificada como NEXUS_APP` o el código del error, sin datos sensibles.

<p class="tab" id="t-vars-db">Variables de conexión del backend.</p>

| Variable | Contenido | ¿Secreta? |
|---|---|---|
| `DB_ENV` | `cloud` | No |
| `DB_USER` | `NEXUS_APP` | No |
| `DB_PASSWORD` | Contraseña de `NEXUS_APP` | **Sí** |
| `DB_CONNECT_STRING` | Alias TNS `nexusgames_tp` | No |
| `DB_WALLET_LOCATION` | Carpeta con `tnsnames.ora` y `ewallet.pem` (`/etc/secrets` en Render) | No |
| `DB_WALLET_PASSWORD` | Contraseña del wallet | **Sí** |

### Diagnóstico de la conexión

El alias del wallet reintenta 20 veces con 3 s de espera, así que cualquier falla de red o de TLS acaba informada como un genérico `NJS-040`. Para encontrar la causa real, `oracleDiagnostics.ts` comprueba por separado seis etapas: archivos del wallet, contraseña del wallet, DNS, TCP, TLS/mTLS e inicio de sesión. Se ejecuta automáticamente si la verificación de arranque falla, o con `npm run diag:oracle`. En el despliegue real, este diagnóstico detectó en la etapa 2 (`ERR_OSSL_BAD_DECRYPT`) que la contraseña del wallet estaba mal capturada en Render. Se corrigió escribiéndola de nuevo, sin comillas.

## 4.11 Ejecución de consultas SQL

Cada operación toma una conexión del pool, ejecuta una sentencia con variables de enlace y devuelve la conexión, incluso si ocurre un error:

```ts
export async function withConnection<T>(fn: (c: oracledb.Connection) => Promise<T>) {
  const conn = await pool!.getConnection();   // préstamo del pool
  try { return await fn(conn); }
  finally { await conn.close(); }             // siempre se devuelve
}

// Ejemplo: consulta parametrizada
await conn.execute(`DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id`, { id }, { autoCommit: true });
```

- **Variables de enlace:** el valor de `:id` viaja separado del texto SQL. Un usuario no puede inyectar SQL, y Oracle reutiliza el plan de ejecución.
- **`autoCommit: true`:** cada escritura se confirma en la misma llamada. Como cada operación es una sola sentencia, la transacción es atómica.
- **Filas como objetos:** `oracledb.outFormat = OUT_FORMAT_OBJECT` devuelve `{ COLUMNA: valor }`, que Express envía como JSON.

La conexión se comprobó contra Oracle Cloud con `npm run test:cloud` (`esquema-cloud.txt`):

```
Prueba de conexion a Oracle Autonomous Database
  Driver  : node-oracledb 26.1.0 (modo Thin)
  Alias   : nexusgames_tp
Conexion exitosa (465 ms)
  SELECT 1 FROM DUAL -> 1
  Usuario       : NEXUS_APP
  Servidor      : Oracle 23.26.4.1.0
Conexion cerrada
```

## 4.12 Integridad de los datos

La integridad no depende solo de la aplicación: **la base de datos la garantiza**. Las consultas al diccionario de datos del 2026-12-09 (`oracle-cloud-instancia.txt`) confirman el estado del esquema en la nube:

<p class="tab" id="t-integ">Verificación de integridad en Oracle Cloud.</p>

| Comprobación | Resultado |
|---|---|
| Objetos del esquema | 3 tablas, 3 secuencias, 3 triggers y 8 índices; los 17 en estado `VALID` |
| Restricciones | 23: 3 PK, 3 UNIQUE, 2 FK y 15 de tipo C (11 NOT NULL + 4 CHECK). Todas `ENABLED` y `VALIDATED` |
| Productos sin categoría o plataforma válida | 0 |
| SKU duplicados | 0 |
| Precios o existencias negativos | 0 |
| Filas | 7 categorías, 4 plataformas y 19 productos: los 18 del catálogo y un registro de prueba creado por el equipo (ID 31, `PC-SLP`), que se conserva |

Que las restricciones estén `VALIDATED` significa que Oracle comprobó que **todas las filas existentes** las cumplen, no solo las nuevas.

## 4.13 Verificación de las operaciones CRUD en Oracle

Para demostrar que cada operación llega realmente a Oracle, las pruebas **no confían en la respuesta de la API**. Después de cada operación consultan la base **directamente** con un verificador independiente: `backend/scripts/db-query.ts` en la nube (solo admite `SELECT`) y SQL\*Plus en local.

<pre class="mermaid">
flowchart TB
    T["Script de prueba<br/>test-crud.sh · ui-e2e.js"] -->|"1. Operación HTTP"| A["API Express"]
    A -->|"2. SQL con binds"| O[("Oracle")]
    T -->|"3. SELECT directo"| Q["Verificador independiente<br/>db-query.ts · SQL*Plus"]
    Q --> O
    Q -->|"4. Compara con lo esperado"| R["Resultado OK / FALLO"]
</pre>
<p class="fig" id="f-verif">Método de verificación: la prueba consulta Oracle por un camino independiente de la API.</p>

Resultado contra Oracle Cloud (`prueba-crud-cloud.txt`, 13/13 comprobaciones):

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

Antes de escribir, la prueba exige que la API informe el entorno `cloud` y el usuario `NEXUS_APP`. Usa un registro identificable (`NX-TEST-hhmmss`) y lo borra por su ID al terminar, incluso si la prueba se interrumpe.

# 5. Diseño de la base de datos

> **Estado (2026-12-09).** Este capítulo y los capítulos 6 a 8 describen el **diseño definitivo de ocho tablas**: los scripts `database/01` a `03` (catálogo) más la migración `database/06_ventas_rentas.sql`. La migración se probó primero en una base Oracle XE 21c desechable con el catálogo real y el 2026-12-09 se **aplicó en Oracle Cloud** (capítulo 15): las 23 restricciones originales (sección 4.12) pasaron a 80, y los 19 productos existentes conservaron todos sus valores.

## 5.1 Descripción del negocio

NEXUS GAMES es una tienda de videojuegos físicos que **vende** y **renta** juegos a clientes registrados.

- **Catálogo.** Cada producto es un **SKU**: un videojuego en una plataforma concreta. La versión de PS5 y la de PC son productos distintos, con precio y unidades propios.
- **Clientes.** Toda venta y toda renta pertenece a un cliente registrado, identificado por un teléfono único.
- **Ventas.** El cliente compra una o varias unidades de uno o varios juegos. Las unidades vendidas dejan de pertenecer a la tienda.
- **Rentas por día.** El cliente se lleva unidades durante un número de días y paga por día. Las unidades siguen siendo de la tienda y deben volver.
- **Devoluciones.** Cuando el cliente regresa unidades rentadas, vuelven a estar disponibles. Puede devolverlas todas juntas o en partes.

El inventario se controla por **unidades físicas** con dos cantidades por producto: `STOCK_TOTAL`, las unidades que pertenecen a la tienda, y `STOCK`, las unidades que están en el mostrador, disponibles para vender o rentar. La diferencia entre ambas son las unidades rentadas.

## 5.2 Análisis y normalización

Una primera propuesta guardaba la plataforma y la categoría como texto dentro de `PRODUCTOS`. Eso viola la **tercera forma normal (3FN)**: el nombre de una categoría depende de la categoría, no del producto. Además permitiría inconsistencias como «PS5», «Ps5» y «PlayStation 5» para la misma consola. Por eso existen las tablas de catálogo **CATEGORIAS** y **PLATAFORMAS**.

Las ventas y las rentas siguen el patrón **encabezado–detalle**:

- **1FN.** Una venta puede incluir varios juegos. Guardarlos en columnas repetidas (`PRODUCTO1`, `PRODUCTO2`...) o en una lista dentro de una celda viola la primera forma normal. Cada juego vendido es una fila de `DETALLE_VENTAS`.
- **2FN.** En el detalle, la cantidad y el precio dependen de la clave completa (venta y producto), no de una sola de sus partes. Los datos que dependen solo de la venta (cliente, fecha, total) están en el encabezado `VENTAS`.
- **3FN.** El nombre y el teléfono del cliente dependen del cliente, no de la venta: están en `CLIENTES` y la venta solo guarda `ID_CLIENTE`.
- **Precio histórico.** `PRECIO_UNITARIO` en el detalle no es una copia redundante de `PRODUCTOS.PRECIO`: registra el precio **al momento de la operación**, que debe conservarse aunque el precio del catálogo cambie después. Lo mismo ocurre con `PRECIO_DIA` y `DIAS` en `DETALLE_RENTAS`.

La relación entre ventas y productos es de **muchos a muchos** (una venta incluye varios productos y un producto aparece en muchas ventas). La tabla `DETALLE_VENTAS` la descompone en dos relaciones uno a muchos; `DETALLE_RENTAS` hace lo mismo con las rentas.

<div class="salto"></div>

## 5.3 Modelo entidad-relación

<pre class="mermaid er">
erDiagram
    CATEGORIAS ||--o{ PRODUCTOS : "clasifica"
    PLATAFORMAS ||--o{ PRODUCTOS : "corre en"
    CLIENTES ||--o{ VENTAS : "realiza"
    CLIENTES ||--o{ RENTAS : "realiza"
    VENTAS ||--|{ DETALLE_VENTAS : "contiene"
    RENTAS ||--|{ DETALLE_RENTAS : "contiene"
    PRODUCTOS ||--o{ DETALLE_VENTAS : "se vende en"
    PRODUCTOS ||--o{ DETALLE_RENTAS : "se renta en"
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
        NUMBER PRECIO "venta"
        NUMBER PRECIO_RENTA_DIA "renta por dia"
        NUMBER STOCK "disponibles"
        NUMBER STOCK_TOTAL "fisicas"
        NUMBER STOCK_MINIMO
        DATE FECHA_REGISTRO
    }
    CLIENTES {
        NUMBER ID_CLIENTE PK
        VARCHAR2 NOMBRE
        VARCHAR2 TELEFONO UK
        VARCHAR2 EMAIL UK
        DATE FECHA_REGISTRO
    }
    VENTAS {
        NUMBER ID_VENTA PK
        NUMBER ID_CLIENTE FK
        VARCHAR2 CLAVE_OPERACION UK
        DATE FECHA_VENTA
        NUMBER TOTAL
    }
    DETALLE_VENTAS {
        NUMBER ID_VENTA PK, FK
        NUMBER ID_PRODUCTO PK, FK
        NUMBER CANTIDAD
        NUMBER PRECIO_UNITARIO "historico"
        NUMBER SUBTOTAL "virtual"
    }
    RENTAS {
        NUMBER ID_RENTA PK
        NUMBER ID_CLIENTE FK
        VARCHAR2 CLAVE_OPERACION UK
        DATE FECHA_RENTA
        NUMBER DIAS
        DATE FECHA_LIMITE "virtual"
        VARCHAR2 ESTADO
        NUMBER TOTAL
        NUMBER RECARGO
        DATE FECHA_CIERRE
    }
    DETALLE_RENTAS {
        NUMBER ID_RENTA PK, FK
        NUMBER ID_PRODUCTO PK, FK
        NUMBER CANTIDAD
        NUMBER PRECIO_DIA "historico"
        NUMBER DIAS "cobrados"
        NUMBER SUBTOTAL "virtual"
        NUMBER CANTIDAD_DEVUELTA
    }
</pre>
<p class="fig" id="f-er">Modelo entidad-relación de las ocho tablas del esquema NEXUS_APP (diseño definitivo). PK: clave primaria; FK: clave foránea; UK: valor único.</p>

## 5.4 Modelo relacional

Las claves primarias van subrayadas y las foráneas en cursiva.

- **CATEGORIAS** (<u>ID_CATEGORIA</u>, NOMBRE, DESCRIPCION)
- **PLATAFORMAS** (<u>ID_PLATAFORMA</u>, NOMBRE, FABRICANTE)
- **PRODUCTOS** (<u>ID_PRODUCTO</u>, SKU, NOMBRE, *ID_CATEGORIA*, *ID_PLATAFORMA*, PRECIO, PRECIO_RENTA_DIA, STOCK, STOCK_TOTAL, STOCK_MINIMO, FECHA_REGISTRO)
- **CLIENTES** (<u>ID_CLIENTE</u>, NOMBRE, TELEFONO, EMAIL, FECHA_REGISTRO)
- **VENTAS** (<u>ID_VENTA</u>, *ID_CLIENTE*, CLAVE_OPERACION, FECHA_VENTA, TOTAL)
- **DETALLE_VENTAS** (<u>*ID_VENTA*, *ID_PRODUCTO*</u>, CANTIDAD, PRECIO_UNITARIO, SUBTOTAL)
- **RENTAS** (<u>ID_RENTA</u>, *ID_CLIENTE*, CLAVE_OPERACION, FECHA_RENTA, DIAS, FECHA_LIMITE, ESTADO, TOTAL, RECARGO, FECHA_CIERRE)
- **DETALLE_RENTAS** (<u>*ID_RENTA*, *ID_PRODUCTO*</u>, CANTIDAD, PRECIO_DIA, DIAS, SUBTOTAL, CANTIDAD_DEVUELTA)

## 5.5 Relaciones

<p class="tab" id="t-rel">Relaciones uno a muchos del esquema.</p>

| Padre → hijo | Cardinalidad | Clave foránea | Al borrar el registro padre |
|---|---|---|---|
| CATEGORIAS → PRODUCTOS | 1:N | `FK_PRODUCTOS_CATEGORIA` | Se rechaza con `ORA-02292` si tiene productos |
| PLATAFORMAS → PRODUCTOS | 1:N | `FK_PRODUCTOS_PLATAFORMA` | Se rechaza si tiene productos |
| CLIENTES → VENTAS | 1:N | `FK_VENTAS_CLIENTE` | Se rechaza si el cliente tiene ventas |
| CLIENTES → RENTAS | 1:N | `FK_RENTAS_CLIENTE` | Se rechaza si el cliente tiene rentas |
| VENTAS → DETALLE_VENTAS | 1:N (al menos 1) | `FK_DET_VENTAS_VENTA` | Las ventas no se borran: son historial |
| RENTAS → DETALLE_RENTAS | 1:N (al menos 1) | `FK_DET_RENTAS_RENTA` | Las rentas no se borran: son historial |
| PRODUCTOS → DETALLE_VENTAS | 1:N | `FK_DET_VENTAS_PRODUCTO` | Se rechaza si el producto se vendió |
| PRODUCTOS → DETALLE_RENTAS | 1:N | `FK_DET_RENTAS_PRODUCTO` | Se rechaza si el producto se rentó |

Ninguna clave foránea tiene `ON DELETE CASCADE`: borrar un cliente o un producto nunca puede eliminar en cascada el historial de operaciones. Que cada encabezado tenga **al menos un renglón** no se puede expresar con una clave foránea; lo garantiza la transacción, que confirma el encabezado y sus renglones juntos o no confirma nada (sección 8.3).

## 5.6 Decisiones de diseño

<p class="tab" id="t-equiv">Conceptos del negocio y cómo los representa el esquema.</p>

| Concepto | Representación en el esquema | Motivo |
|---|---|---|
| Precio de venta | `PRODUCTOS.PRECIO` (columna existente) | El esquema ya lo definía como precio de venta en MXN |
| Unidades disponibles | `PRODUCTOS.STOCK` (columna existente) | Su comentario ya decía «existencias disponibles»; renombrarla rompería la API, las pruebas y las evidencias entregadas |
| Unidades físicas | `PRODUCTOS.STOCK_TOTAL` (nueva) | Se inicializa con `STOCK`, porque antes de la migración no hay rentas |
| Nombre y apellidos del cliente | `CLIENTES.NOMBRE` (nombre completo) | Una sola columna basta para identificar y buscar al cliente |
| Correo del cliente | `CLIENTES.EMAIL` (opcional, único) | |
| Identificador del renglón | Clave primaria compuesta (`ID_VENTA`, `ID_PRODUCTO`) | Garantiza que un producto aparezca una sola vez por operación sin una secuencia adicional |
| Estado de la venta | No existe | Las ventas no se cancelan en este alcance: se conservan como historial |
| Fecha prevista de devolución | `RENTAS.FECHA_LIMITE` (columna virtual) | Oracle la calcula desde `FECHA_RENTA` y `DIAS`; no puede quedar descuadrada |
| Fecha real de devolución | `RENTAS.FECHA_CIERRE` | Fecha en que se devolvió la última unidad, o fecha de cancelación |
| Días de renta cobrados | `DETALLE_RENTAS.DIAS` | Valor histórico de cada renglón |
| Subtotal | Columnas virtuales `SUBTOTAL` | Oracle las calcula; no se pueden escribir ni descuadrar (`ORA-54013`) |
| Solicitud repetida | `CLAVE_OPERACION` única en `VENTAS` y `RENTAS` | Un doble clic o un reintento de red no registra la operación dos veces |
| Fechas locales | `CAST(SYSTIMESTAMP AT TIME ZONE 'America/Monterrey' AS DATE)` | Autonomous Database usa UTC; así «hoy» coincide con la tienda en Saltillo |

# 6. Tablas, restricciones e índices

## 6.1 Diccionario de datos

Las tablas CATEGORIAS y PLATAFORMAS no cambian. PRODUCTOS conserva todas sus columnas y suma dos. Las cinco tablas restantes son nuevas.

<p class="tab" id="t-dic-cat">Diccionario de datos de la tabla CATEGORIAS.</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_CATEGORIA | NUMBER(10) | No | PK `PK_CATEGORIAS` | Identificador (secuencia `SEQ_CATEGORIAS`) |
| NOMBRE | VARCHAR2(50) | No | UNIQUE `UQ_CATEGORIAS_NOMBRE` | Nombre del género |
| DESCRIPCION | VARCHAR2(200) | Sí | | Descripción |

<p class="tab" id="t-dic-plat">Diccionario de datos de la tabla PLATAFORMAS.</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_PLATAFORMA | NUMBER(10) | No | PK `PK_PLATAFORMAS` | Identificador (secuencia `SEQ_PLATAFORMAS`) |
| NOMBRE | VARCHAR2(50) | No | UNIQUE `UQ_PLATAFORMAS_NOMBRE` | Nombre de la plataforma |
| FABRICANTE | VARCHAR2(50) | No | | Empresa fabricante |

<p class="tab" id="t-dic-prod">Diccionario de datos de la tabla PRODUCTOS.</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_PRODUCTO | NUMBER(10) | No | PK `PK_PRODUCTOS` | Identificador (secuencia `SEQ_PRODUCTOS`) |
| SKU | VARCHAR2(20) | No | UNIQUE `UQ_PRODUCTOS_SKU`; CHECK formato `^[A-Z0-9-]{4,20}$` | Código único de inventario |
| NOMBRE | VARCHAR2(120) | No | | Título del videojuego |
| ID_CATEGORIA | NUMBER(10) | No | FK `FK_PRODUCTOS_CATEGORIA` | Categoría |
| ID_PLATAFORMA | NUMBER(10) | No | FK `FK_PRODUCTOS_PLATAFORMA` | Plataforma |
| PRECIO | NUMBER(10,2) | No | CHECK `PRECIO >= 0` | **Precio de venta** por unidad, en MXN |
| PRECIO_RENTA_DIA | NUMBER(10,2) | Sí | CHECK `PRECIO_RENTA_DIA > 0` | **Precio de renta por día**; `NULL` = el producto no se renta. *Nueva* |
| STOCK | NUMBER(8) | No | CHECK `STOCK >= 0`; CHECK `STOCK <= STOCK_TOTAL`; DEFAULT 0 | **Unidades disponibles** para vender o rentar |
| STOCK_TOTAL | NUMBER(8) | No | CHECK `STOCK_TOTAL >= 0` | **Unidades físicas** de la tienda, incluidas las rentadas. *Nueva* |
| STOCK_MINIMO | NUMBER(8) | No | CHECK `STOCK_MINIMO >= 0`; DEFAULT 5 | Umbral de alerta de reabastecimiento |
| FECHA_REGISTRO | DATE | No | DEFAULT `SYSDATE` | Fecha de alta |

<p class="tab" id="t-dic-cli">Diccionario de datos de la tabla CLIENTES.</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_CLIENTE | NUMBER(10) | No | PK `PK_CLIENTES` | Identificador (secuencia `SEQ_CLIENTES`) |
| NOMBRE | VARCHAR2(120) | No | CHECK al menos 2 caracteres | Nombre completo del cliente |
| TELEFONO | VARCHAR2(10) | No | UNIQUE `UQ_CLIENTES_TELEFONO`; CHECK 10 dígitos | Teléfono de contacto; identifica al cliente |
| EMAIL | VARCHAR2(120) | Sí | UNIQUE `UQ_CLIENTES_EMAIL`; CHECK formato y minúsculas | Correo electrónico (opcional) |
| FECHA_REGISTRO | DATE | No | DEFAULT hora local de Saltillo | Fecha de alta |

<p class="tab" id="t-dic-ven">Diccionario de datos de la tabla VENTAS (encabezado).</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_VENTA | NUMBER(10) | No | PK `PK_VENTAS` | Identificador (secuencia `SEQ_VENTAS`) |
| ID_CLIENTE | NUMBER(10) | No | FK `FK_VENTAS_CLIENTE` | Cliente que compra |
| CLAVE_OPERACION | VARCHAR2(36) | No | UNIQUE `UQ_VENTAS_CLAVE`; CHECK formato UUID | Identificador de la solicitud; evita duplicar la venta |
| FECHA_VENTA | DATE | No | DEFAULT hora local de Saltillo | Fecha y hora de la venta |
| TOTAL | NUMBER(12,2) | No | CHECK `TOTAL >= 0`; DEFAULT 0 | Suma de los subtotales de sus renglones |

<p class="tab" id="t-dic-dven">Diccionario de datos de la tabla DETALLE_VENTAS.</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_VENTA | NUMBER(10) | No | PK compuesta `PK_DETALLE_VENTAS`; FK `FK_DET_VENTAS_VENTA` | Venta a la que pertenece |
| ID_PRODUCTO | NUMBER(10) | No | PK compuesta; FK `FK_DET_VENTAS_PRODUCTO` | Producto vendido |
| CANTIDAD | NUMBER(5) | No | CHECK `CANTIDAD > 0` | Unidades vendidas |
| PRECIO_UNITARIO | NUMBER(10,2) | No | CHECK `PRECIO_UNITARIO >= 0` | Precio de venta vigente al registrar (histórico) |
| SUBTOTAL | NUMBER(12,2) | | Columna virtual | `CANTIDAD × PRECIO_UNITARIO` |

<p class="tab" id="t-dic-ren">Diccionario de datos de la tabla RENTAS (encabezado).</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_RENTA | NUMBER(10) | No | PK `PK_RENTAS` | Identificador (secuencia `SEQ_RENTAS`) |
| ID_CLIENTE | NUMBER(10) | No | FK `FK_RENTAS_CLIENTE` | Cliente que renta |
| CLAVE_OPERACION | VARCHAR2(36) | No | UNIQUE `UQ_RENTAS_CLAVE`; CHECK formato UUID | Identificador de la solicitud; evita duplicar la renta |
| FECHA_RENTA | DATE | No | DEFAULT hora local de Saltillo | Día de inicio (cuenta como primer día) |
| DIAS | NUMBER(3) | No | CHECK `DIAS BETWEEN 1 AND 30` | Días contratados |
| FECHA_LIMITE | DATE | | Columna virtual `TRUNC(FECHA_RENTA) + DIAS` | Fecha prevista de devolución |
| ESTADO | VARCHAR2(10) | No | CHECK `IN ('ACTIVA','DEVUELTA','CANCELADA')`; DEFAULT `'ACTIVA'` | Situación de la renta |
| TOTAL | NUMBER(12,2) | No | CHECK `TOTAL >= 0`; DEFAULT 0 | Importe de los días contratados |
| RECARGO | NUMBER(12,2) | No | CHECK `RECARGO >= 0`; 0 si está cancelada; DEFAULT 0 | Cobro por días de atraso |
| FECHA_CIERRE | DATE | Sí | CHECK: nula si `ACTIVA`; obligatoria si `DEVUELTA` o `CANCELADA` | Fecha real de devolución total o de cancelación |

<p class="tab" id="t-dic-dren">Diccionario de datos de la tabla DETALLE_RENTAS.</p>

| Columna | Tipo | Nulo | Restricción | Descripción |
|---|---|---|---|---|
| ID_RENTA | NUMBER(10) | No | PK compuesta `PK_DETALLE_RENTAS`; FK `FK_DET_RENTAS_RENTA` | Renta a la que pertenece |
| ID_PRODUCTO | NUMBER(10) | No | PK compuesta; FK `FK_DET_RENTAS_PRODUCTO` | Producto rentado |
| CANTIDAD | NUMBER(3) | No | CHECK `CANTIDAD > 0` | Unidades rentadas |
| PRECIO_DIA | NUMBER(10,2) | No | CHECK `PRECIO_DIA > 0` | Precio por día vigente al registrar (histórico) |
| DIAS | NUMBER(3) | No | CHECK `DIAS BETWEEN 1 AND 30` | Días cobrados |
| SUBTOTAL | NUMBER(12,2) | | Columna virtual | `CANTIDAD × PRECIO_DIA × DIAS` |
| CANTIDAD_DEVUELTA | NUMBER(3) | No | CHECK `BETWEEN 0 AND CANTIDAD`; DEFAULT 0 | Unidades ya devueltas; impide devolver de más |

## 6.2 Restricciones

<p class="tab" id="t-restr">Restricciones: esquema actual en Oracle Cloud y diseño definitivo.</p>

| Tipo | Oracle Cloud hoy (3 tablas) | Diseño definitivo (8 tablas) | Detalle de lo nuevo |
|---|---:|---:|---|
| PRIMARY KEY | 3 | 8 | `PK_CLIENTES`, `PK_VENTAS`, `PK_RENTAS` y las compuestas `PK_DETALLE_VENTAS`, `PK_DETALLE_RENTAS` |
| UNIQUE | 3 | 7 | `UQ_CLIENTES_TELEFONO`, `UQ_CLIENTES_EMAIL`, `UQ_VENTAS_CLAVE`, `UQ_RENTAS_CLAVE` |
| NOT NULL | 11 | 32 | Con nombre propio (`NN_*`) en las columnas obligatorias |
| CHECK | 4 | 25 | Ver [[t-check]] |
| FOREIGN KEY | 2 | 8 | Ver [[t-rel]] |
| **Total** | **23** | **80** | Todas `ENABLED` y `VALIDATED` en la base de validación |

Las cifras de Oracle Cloud se consultaron en la nube (sección 4.12). Las del diseño definitivo provienen del diccionario de datos de la base de validación después de ejecutar la migración.

<p class="tab" id="t-check">Restricciones CHECK del diseño definitivo.</p>

| Tabla | Restricción | Condición |
|---|---|---|
| PRODUCTOS | `CK_PRODUCTOS_PRECIO`, `CK_PRODUCTOS_STOCK`, `CK_PRODUCTOS_STOCK_MIN` | `PRECIO`, `STOCK` y `STOCK_MINIMO` ≥ 0 |
| PRODUCTOS | `CK_PRODUCTOS_SKU_FORMATO` | `REGEXP_LIKE(SKU, '^[A-Z0-9-]{4,20}$')` |
| PRODUCTOS | `CK_PRODUCTOS_STOCK_TOTAL` | `STOCK_TOTAL >= 0` |
| PRODUCTOS | `CK_PRODUCTOS_DISPONIBLE` | `STOCK <= STOCK_TOTAL` |
| PRODUCTOS | `CK_PRODUCTOS_PRECIO_RENTA` | `PRECIO_RENTA_DIA > 0` (si tiene valor) |
| CLIENTES | `CK_CLIENTES_NOMBRE`, `CK_CLIENTES_TELEFONO`, `CK_CLIENTES_EMAIL` | Nombre de 2+ caracteres; teléfono de 10 dígitos; correo en minúsculas con formato válido |
| VENTAS | `CK_VENTAS_TOTAL`, `CK_VENTAS_CLAVE` | `TOTAL >= 0`; clave con formato UUID |
| DETALLE_VENTAS | `CK_DET_VENTAS_CANTIDAD`, `CK_DET_VENTAS_PRECIO` | `CANTIDAD > 0`; `PRECIO_UNITARIO >= 0` |
| RENTAS | `CK_RENTAS_CLAVE`, `CK_RENTAS_DIAS`, `CK_RENTAS_ESTADO` | Formato UUID; de 1 a 30 días; estado válido |
| RENTAS | `CK_RENTAS_TOTAL`, `CK_RENTAS_RECARGO` | Importes ≥ 0 |
| RENTAS | `CK_RENTAS_CIERRE` | `ACTIVA` sin fecha de cierre; `DEVUELTA` o `CANCELADA` con fecha de cierre ≥ fecha de renta |
| RENTAS | `CK_RENTAS_CANCELADA` | Una renta cancelada no tiene recargo |
| DETALLE_RENTAS | `CK_DET_RENTAS_CANTIDAD`, `CK_DET_RENTAS_PRECIO`, `CK_DET_RENTAS_DIAS` | `CANTIDAD > 0`; `PRECIO_DIA > 0`; de 1 a 30 días |
| DETALLE_RENTAS | `CK_DET_RENTAS_DEVUELTA` | `CANTIDAD_DEVUELTA BETWEEN 0 AND CANTIDAD` |

## 6.3 Índices

<p class="tab" id="t-idx">Índices del diseño definitivo (23).</p>

| Índices | Tablas | Tipo | Origen |
|---|---|---|---|
| `PK_*` (8) | Todas | Único | Creados por Oracle para las claves primarias |
| `UQ_*` (7) | CATEGORIAS, PLATAFORMAS, PRODUCTOS, CLIENTES (2), VENTAS, RENTAS | Único | Creados por Oracle para las restricciones UNIQUE |
| `IX_PRODUCTOS_CATEGORIA`, `IX_PRODUCTOS_PLATAFORMA` | PRODUCTOS | No único | Claves foráneas del catálogo |
| `IX_VENTAS_CLIENTE`, `IX_RENTAS_CLIENTE` | VENTAS, RENTAS | No único | Claves foráneas hacia CLIENTES |
| `IX_DET_VENTAS_PRODUCTO`, `IX_DET_RENTAS_PRODUCTO` | Detalles | No único | Claves foráneas hacia PRODUCTOS |
| `IX_VENTAS_FECHA` | VENTAS | No único | Historial ordenado por fecha |
| `IX_RENTAS_ESTADO` (`ESTADO`, `FECHA_RENTA`) | RENTAS | No único | Listado de rentas activas y vencidas |

Oracle no indexa automáticamente las claves foráneas. Sin estos índices, borrar o modificar un registro padre obliga a revisar la tabla hija completa y a bloquearla. En las claves compuestas de los detalles, la primera columna (`ID_VENTA` o `ID_RENTA`) ya queda cubierta por el índice de la clave primaria.

## 6.4 Definición de las tablas

La tabla principal se crea con `01_create_tables.sql`:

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
    CONSTRAINT UQ_PRODUCTOS_SKU         UNIQUE (SKU),
    CONSTRAINT CK_PRODUCTOS_PRECIO      CHECK (PRECIO >= 0),
    CONSTRAINT CK_PRODUCTOS_STOCK       CHECK (STOCK >= 0),
    CONSTRAINT CK_PRODUCTOS_STOCK_MIN   CHECK (STOCK_MINIMO >= 0),
    CONSTRAINT CK_PRODUCTOS_SKU_FORMATO CHECK (REGEXP_LIKE(SKU, '^[A-Z0-9-]{4,20}$')),
    CONSTRAINT FK_PRODUCTOS_CATEGORIA   FOREIGN KEY (ID_CATEGORIA)
        REFERENCES CATEGORIAS (ID_CATEGORIA),
    CONSTRAINT FK_PRODUCTOS_PLATAFORMA  FOREIGN KEY (ID_PLATAFORMA)
        REFERENCES PLATAFORMAS (ID_PLATAFORMA)
);
```

La migración `06_ventas_rentas.sql` amplía `PRODUCTOS` sin borrar ni renombrar columnas. Primero agrega las columnas sin restricción, copia `STOCK` en `STOCK_TOTAL` y después exige el valor:

```sql
ALTER TABLE PRODUCTOS ADD (STOCK_TOTAL NUMBER(8), PRECIO_RENTA_DIA NUMBER(10,2));
UPDATE PRODUCTOS SET STOCK_TOTAL = STOCK WHERE STOCK_TOTAL IS NULL;
COMMIT;
ALTER TABLE PRODUCTOS MODIFY (STOCK_TOTAL CONSTRAINT NN_PRODUCTOS_STOCK_TOTAL NOT NULL);
ALTER TABLE PRODUCTOS ADD (
    CONSTRAINT CK_PRODUCTOS_STOCK_TOTAL  CHECK (STOCK_TOTAL >= 0),
    CONSTRAINT CK_PRODUCTOS_DISPONIBLE   CHECK (STOCK <= STOCK_TOTAL),
    CONSTRAINT CK_PRODUCTOS_PRECIO_RENTA CHECK (PRECIO_RENTA_DIA > 0)
);
```

Un detalle de renta muestra la clave compuesta, la columna virtual y el control de unidades devueltas:

```sql
CREATE TABLE DETALLE_RENTAS (
    ID_RENTA           NUMBER(10),
    ID_PRODUCTO        NUMBER(10),
    CANTIDAD           NUMBER(3)     CONSTRAINT NN_DET_RENTAS_CANTIDAD NOT NULL,
    PRECIO_DIA         NUMBER(10,2)  CONSTRAINT NN_DET_RENTAS_PRECIO NOT NULL,
    DIAS               NUMBER(3)     CONSTRAINT NN_DET_RENTAS_DIAS NOT NULL,
    SUBTOTAL           NUMBER(12,2)  GENERATED ALWAYS AS (CANTIDAD * PRECIO_DIA * DIAS) VIRTUAL,
    CANTIDAD_DEVUELTA  NUMBER(3)     DEFAULT 0 CONSTRAINT NN_DET_RENTAS_DEVUELTA NOT NULL,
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
```

## 6.5 Scripts SQL

<p class="tab" id="t-scripts">Scripts SQL del repositorio.</p>

| Archivo | Contenido |
|---|---|
| `database/00_create_user.sql` | Usuario de aplicación para una instalación local manual |
| `database/01_create_tables.sql` | `CREATE TABLE` de CATEGORIAS, PLATAFORMAS y PRODUCTOS, con restricciones, índices y comentarios |
| `database/02_sequences.sql` | Secuencias y triggers que asignan las claves primarias |
| `database/03_seed_data.sql` | Datos iniciales: 7 categorías, 4 plataformas y el catálogo |
| `database/04_validation_queries.sql` | Consultas de verificación al diccionario de datos |
| `database/05_catalogo_real.sql` | Pasa una base con la carga anterior al catálogo de 18 videojuegos (solo UPDATE e INSERT condicionales) |
| `database/06_ventas_rentas.sql` | **Migración de ventas y rentas:** amplía PRODUCTOS y crea las 5 tablas nuevas con sus secuencias, triggers e índices. Sin `DROP`, `TRUNCATE` ni `DELETE` |
| `database/07_precios_renta.sql` | Precio de renta demostrativo (5 % del precio de venta, redondeado) para los 18 juegos del catálogo, identificados por SKU. Solo toca filas sin precio de renta |
| `database/reset_schema.sql` | Elimina los objetos para recrear el esquema local desde cero |
| `database/cloud/00_create_app_user.sql` | Crea `NEXUS_APP` en Autonomous Database |
| `database/cloud/01_create_schema.sql` | Crea el esquema en la nube reutilizando 01 y 02 |

# 7. Secuencias y triggers

Cada tabla con clave simple obtiene su clave primaria de una **secuencia** (`START WITH 1`, `NOCACHE`). Un **trigger** `BEFORE INSERT` asigna el siguiente valor cuando el `INSERT` no trae ID:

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

<p class="tab" id="t-seq">Secuencias y triggers del diseño definitivo.</p>

| Secuencia | Trigger | Tipo y evento | Dónde está activo |
|---|---|---|---|
| `SEQ_CATEGORIAS` | `TRG_CATEGORIAS_ID` | BEFORE EACH ROW · INSERT | Oracle Cloud (verificado) y base de validación |
| `SEQ_PLATAFORMAS` | `TRG_PLATAFORMAS_ID` | BEFORE EACH ROW · INSERT | Oracle Cloud (verificado) y base de validación |
| `SEQ_PRODUCTOS` | `TRG_PRODUCTOS_ID` | BEFORE EACH ROW · INSERT | Oracle Cloud (verificado) y base de validación |
| `SEQ_CLIENTES` | `TRG_CLIENTES_ID` | BEFORE EACH ROW · INSERT | Base de validación (migración 06) |
| `SEQ_VENTAS` | `TRG_VENTAS_ID` | BEFORE EACH ROW · INSERT | Base de validación (migración 06) |
| `SEQ_RENTAS` | `TRG_RENTAS_ID` | BEFORE EACH ROW · INSERT | Base de validación (migración 06) |
| | `TRG_PRODUCTOS_STOCK_TOTAL` | BEFORE EACH ROW · INSERT | Base de validación (migración 06) |

`DETALLE_VENTAS` y `DETALLE_RENTAS` no necesitan secuencia: su clave primaria es la combinación de la operación y el producto.

`TRG_PRODUCTOS_STOCK_TOTAL` asigna `STOCK_TOTAL := STOCK` cuando un `INSERT` no indica las unidades totales: un producto nuevo empieza con todas sus unidades disponibles. Además mantiene compatible el `INSERT` de versiones anteriores de la API mientras se publica la nueva.

Se eligió secuencia más trigger, en lugar de `GENERATED AS IDENTITY`, para trabajar con estos objetos clásicos de Oracle. La API recupera el ID asignado en la misma sentencia con `RETURNING ... INTO :id` (capítulo 12).

> **Huecos en los ID.** Un `INSERT` que falla, por ejemplo por un SKU duplicado, ya consumió un valor de la secuencia. Por eso en la nube los productos nuevos del catálogo recibieron los ID 14–21. Es el comportamiento normal de Oracle: las secuencias no garantizan números consecutivos.

**Columnas virtuales.** `SUBTOTAL` (en los dos detalles) y `FECHA_LIMITE` (en RENTAS) se declaran con `GENERATED ALWAYS AS (...) VIRTUAL`. Oracle calcula su valor al consultarlas, no ocupan espacio y no pueden escribirse: un intento devuelve `ORA-54013`. Así el subtotal nunca difiere de cantidad × precio.

# 8. Ventas, rentas e inventario

## 8.1 Reglas de inventario

<p class="tab" id="t-inv">Efecto de cada operación sobre el inventario.</p>

| Operación | `STOCK_TOTAL` (físicas) | `STOCK` (disponibles) | Protección en Oracle |
|---|---|---|---|
| Alta de producto | = unidades indicadas | = unidades totales | `TRG_PRODUCTOS_STOCK_TOTAL` |
| **Venta** de *n* unidades | disminuye *n* | disminuye *n* | `UPDATE ... WHERE STOCK >= n`; `CK_PRODUCTOS_STOCK` |
| **Renta** de *n* unidades | no cambia | disminuye *n* | `UPDATE ... WHERE STOCK >= n`; `CK_PRODUCTOS_STOCK` |
| **Devolución** de *n* unidades | no cambia | aumenta *n* | `CK_DET_RENTAS_DEVUELTA`; `CK_PRODUCTOS_DISPONIBLE` |
| Cancelación de una renta | no cambia | aumenta lo rentado | Solo si la renta está activa y sin devoluciones |
| Compra o ajuste (editar el total a *t*) | = *t* | aumenta o disminuye lo mismo que el total | `CK_PRODUCTOS_STOCK`: el total no puede quedar por debajo de lo rentado |

Las reglas se resumen en tres invariantes que Oracle hace cumplir:

1. **Ninguna cantidad es negativa:** `STOCK >= 0`, `STOCK_TOTAL >= 0`, `CANTIDAD > 0`.
2. **Lo disponible nunca supera lo físico:** `STOCK <= STOCK_TOTAL`.
3. **La diferencia son las unidades rentadas:** `STOCK_TOTAL - STOCK` es igual a la suma de `CANTIDAD - CANTIDAD_DEVUELTA` de las rentas activas. Esta igualdad se comprueba con la consulta de la sección 8.7.

## 8.2 Cálculo de rentas por día

- **Días cobrados.** Una renta de *N* días cobra *N* días naturales y el **día de inicio cuenta como el primero**.
- **Fecha límite.** `FECHA_LIMITE = TRUNC(FECHA_RENTA) + N`. Devolver ese día o antes no genera recargo: el día de devolución no se cobra.
- **Subtotal de cada renglón:** `CANTIDAD × PRECIO_DIA × DIAS`. El total de la renta es la suma de sus subtotales.
- **Atraso.** Cada día natural después de la fecha límite se cobra al **mismo precio diario histórico** del renglón: `RECARGO = días de atraso × PRECIO_DIA × unidades devueltas`.
- **Duración permitida:** de 1 a 30 días.

**Ejemplo.** Un cliente renta 2 unidades de un juego con precio de **$35 MXN por día** durante **4 días**:

<p class="formula">35 × 4 × 2 = <strong>$280 MXN</strong></p>

Si la renta empieza el 9 de diciembre, cubre los días 9, 10, 11 y 12, y la fecha límite es el **13 de diciembre**. Si las dos unidades se devuelven el 15 de diciembre, hay 2 días de atraso y el recargo es 2 × 35 × 2 = **$140 MXN**.

```sql
-- Renglon de la renta: Oracle calcula el subtotal (columna virtual)
INSERT INTO DETALLE_RENTAS (ID_RENTA, ID_PRODUCTO, CANTIDAD, PRECIO_DIA, DIAS)
VALUES (:idRenta, :idProducto, 2, 35, 4);

SELECT CANTIDAD, PRECIO_DIA, DIAS, SUBTOTAL      -- 2 | 35 | 4 | 280
  FROM DETALLE_RENTAS
 WHERE ID_RENTA = :idRenta AND ID_PRODUCTO = :idProducto;
```

## 8.3 Transacciones y concurrencia

Cada venta, renta, devolución o cancelación es **una sola transacción**. Todas las sentencias usan la misma conexión con `autoCommit` desactivado. El `COMMIT` se ejecuta solo cuando todos los pasos terminaron bien; ante cualquier error se ejecuta `ROLLBACK` y no queda ni el encabezado, ni los renglones, ni el movimiento de inventario.

**Descuento atómico de unidades.** La aplicación nunca lee las existencias para después descontarlas: hacerlo permitiría que dos sesiones lean «queda 1» al mismo tiempo y ambas vendan. En su lugar ejecuta un único `UPDATE` condicional:

```sql
UPDATE PRODUCTOS
   SET STOCK = STOCK - :cantidad, STOCK_TOTAL = STOCK_TOTAL - :cantidad
 WHERE ID_PRODUCTO = :idProducto AND STOCK >= :cantidad
RETURNING PRECIO INTO :precio;
```

- Si otra sesión modificó la misma fila y no ha confirmado, Oracle **espera** a que termine y vuelve a evaluar `STOCK >= :cantidad` con el valor ya confirmado.
- Si ya no alcanzan las unidades, el `UPDATE` afecta **0 filas**: la aplicación lo detecta, informa cuántas quedan y revierte la transacción completa.
- `RETURNING PRECIO INTO :precio` lee el precio en la misma sentencia que bloquea la fila. Ese precio se guarda en el renglón como precio histórico; el navegador nunca envía precios.
- Los productos de una operación se procesan en **orden ascendente de ID**. Dos operaciones con los mismos productos bloquean las filas en el mismo orden y no pueden bloquearse mutuamente.
- La restricción `CK_PRODUCTOS_STOCK` (`STOCK >= 0`) es la última barrera.

**Solicitudes repetidas.** El navegador genera un identificador único (UUID) por cada operación y lo envía como `CLAVE_OPERACION`. Si la misma solicitud llega dos veces, la segunda encuentra la clave existente o recibe `ORA-00001` sobre `UQ_VENTAS_CLAVE`; su transacción se revierte y la API devuelve la operación original sin repetirla.

## 8.4 Flujo de venta

1. El usuario elige el cliente y los videojuegos con sus cantidades. La interfaz muestra el precio unitario, los subtotales y el total, y pide confirmación.
2. La API valida los datos: cliente, de 1 a 20 productos distintos, cantidades enteras de 1 a 99 y la clave de la operación.
3. Se inserta el encabezado:

   ```sql
   INSERT INTO VENTAS (ID_CLIENTE, CLAVE_OPERACION)
   VALUES (:idCliente, :clave)
   RETURNING ID_VENTA INTO :idVenta;
   ```

4. Por cada producto, en orden de ID: el `UPDATE` condicional de la sección 8.3, y después el renglón con el precio que devolvió:

   ```sql
   INSERT INTO DETALLE_VENTAS (ID_VENTA, ID_PRODUCTO, CANTIDAD, PRECIO_UNITARIO)
   VALUES (:idVenta, :idProducto, :cantidad, :precio);
   ```

5. Oracle calcula el total a partir de los renglones:

   ```sql
   UPDATE VENTAS
      SET TOTAL = (SELECT SUM(SUBTOTAL) FROM DETALLE_VENTAS WHERE ID_VENTA = :idVenta)
    WHERE ID_VENTA = :idVenta;
   ```

6. `COMMIT`. La interfaz muestra el comprobante con los precios registrados.

Si en el paso 4 un producto no tiene unidades suficientes, la API responde **409** con las unidades disponibles y ejecuta `ROLLBACK`: se deshacen el encabezado y los descuentos de los productos anteriores.

## 8.5 Flujo de renta

Sigue los mismos pasos que la venta, con estas diferencias:

- La API exige los **días de renta** (1 a 30). La fecha de renta la asigna Oracle con la hora local de Saltillo.
- El `UPDATE` descuenta **solo** `STOCK` y exige que el producto tenga precio de renta:

  ```sql
  UPDATE PRODUCTOS SET STOCK = STOCK - :cantidad
   WHERE ID_PRODUCTO = :idProducto AND STOCK >= :cantidad
     AND PRECIO_RENTA_DIA IS NOT NULL
  RETURNING PRECIO_RENTA_DIA INTO :precioDia;
  ```

- Cada renglón guarda el precio diario y los días cobrados:

  ```sql
  INSERT INTO DETALLE_RENTAS (ID_RENTA, ID_PRODUCTO, CANTIDAD, PRECIO_DIA, DIAS)
  VALUES (:idRenta, :idProducto, :cantidad, :precioDia, :dias);
  ```

- `RENTAS.TOTAL` es la suma de los subtotales (`CANTIDAD × PRECIO_DIA × DIAS`). La renta queda en estado `ACTIVA`.

## 8.6 Flujo de devolución y cancelación

<pre class="mermaid">
stateDiagram-v2
    direction LR
    [*] --> ACTIVA : registrar renta
    ACTIVA --> ACTIVA : devolución parcial
    ACTIVA --> DEVUELTA : se devuelve la última unidad
    ACTIVA --> CANCELADA : cancelar sin devoluciones
    DEVUELTA --> [*]
    CANCELADA --> [*]
</pre>
<p class="fig" id="f-estados">Estados de una renta. DEVUELTA y CANCELADA son finales: ya no admiten devoluciones ni cancelación.</p>

**Devolución** (total o parcial, por producto y cantidad):

1. Se bloquea el encabezado para que dos devoluciones de la misma renta se ejecuten una tras otra:

   ```sql
   SELECT ESTADO FROM RENTAS WHERE ID_RENTA = :id FOR UPDATE WAIT 5;
   ```

   Si la renta está `DEVUELTA` o `CANCELADA`, la API responde 409.
2. Por cada producto devuelto se suma la cantidad, con la misma condición en SQL para no devolver de más:

   ```sql
   UPDATE DETALLE_RENTAS
      SET CANTIDAD_DEVUELTA = CANTIDAD_DEVUELTA + :cantidad
    WHERE ID_RENTA = :id AND ID_PRODUCTO = :idProducto
      AND CANTIDAD - CANTIDAD_DEVUELTA >= :cantidad;

   UPDATE PRODUCTOS SET STOCK = STOCK + :cantidad WHERE ID_PRODUCTO = :idProducto;
   ```

3. Se suma el recargo por atraso, si lo hay. Cuando ya no quedan unidades pendientes, la renta pasa a `DEVUELTA` con su `FECHA_CIERRE`.
4. `COMMIT`.

Una devolución **no puede registrarse dos veces**: la segunda encuentra la renta ya devuelta (paso 1) o 0 unidades pendientes (paso 2), y `CK_DET_RENTAS_DEVUELTA` impide que `CANTIDAD_DEVUELTA` supere a `CANTIDAD`.

**Cancelación.** Una renta registrada por error se puede cancelar solo si está `ACTIVA` y **no tiene devoluciones**. Todas sus unidades vuelven a `STOCK`, la renta pasa a `CANCELADA` y deja de contar como ingreso. El registro no se borra: se conserva en el historial.

## 8.7 Consultas de verificación

Estas consultas comprueban la consistencia del inventario y de los totales. Cada una debe devolver **0 filas** (o 0).

```sql
-- 1. Invariante del inventario: fisicas - disponibles = pendientes en rentas activas
SELECT P.ID_PRODUCTO
  FROM PRODUCTOS P
  LEFT JOIN DETALLE_RENTAS D ON D.ID_PRODUCTO = P.ID_PRODUCTO
  LEFT JOIN RENTAS R ON R.ID_RENTA = D.ID_RENTA AND R.ESTADO = 'ACTIVA'
 GROUP BY P.ID_PRODUCTO, P.STOCK_TOTAL, P.STOCK
HAVING P.STOCK_TOTAL - P.STOCK
       <> NVL(SUM(CASE WHEN R.ID_RENTA IS NOT NULL
                       THEN D.CANTIDAD - D.CANTIDAD_DEVUELTA END), 0);

-- 2. Cada venta: TOTAL = suma de los subtotales de sus renglones
SELECT V.ID_VENTA FROM VENTAS V
 WHERE V.TOTAL <> (SELECT NVL(SUM(SUBTOTAL), 0)
                     FROM DETALLE_VENTAS D WHERE D.ID_VENTA = V.ID_VENTA);

-- 3. Rentas devueltas que aun tienen unidades pendientes
SELECT R.ID_RENTA FROM RENTAS R
 WHERE R.ESTADO = 'DEVUELTA'
   AND EXISTS (SELECT 1 FROM DETALLE_RENTAS D
                WHERE D.ID_RENTA = R.ID_RENTA AND D.CANTIDAD_DEVUELTA < D.CANTIDAD);

-- 4. Ingresos: ventas y rentas no canceladas (con recargos)
SELECT (SELECT NVL(SUM(TOTAL), 0) FROM VENTAS)                       AS INGRESOS_VENTAS,
       (SELECT NVL(SUM(TOTAL + RECARGO), 0) FROM RENTAS
         WHERE ESTADO <> 'CANCELADA')                                AS INGRESOS_RENTAS
  FROM DUAL;
```

## 8.8 Estado de la implementación

<p class="tab" id="t-estado-vr">Estado del módulo de ventas y rentas al 2026-12-09.</p>

| Componente | Estado | Comprobación |
|---|---|---|
| Migración `06_ventas_rentas.sql` y `07_precios_renta.sql` | Validadas en Oracle XE 21c desechable | 8 tablas, 6 secuencias, 7 triggers y 23 índices `VALID`; 80 restricciones validadas (capítulo 15) |
| Migración en Oracle Cloud | **Aplicada** (2026-12-09) | `npm run cloud:migrate -- --apply`: respaldo previo, 8 tablas, 80 restricciones validadas, 0 objetos inválidos, 19 productos sin cambios e ID 31 intacto (`migracion-ventas-rentas-cloud.txt`) |
| API: clientes, ventas, rentas, devoluciones y cancelaciones | Implementada; pendiente de publicar en Render | Contra Oracle Cloud: 56 de 56 comprobaciones (`prueba-operaciones-cloud.txt`) |
| Interfaz: Clientes, Ventas y Rentas | Implementada; pendiente de publicar en Vercel | 6 páginas contra Oracle Cloud y flujo con escrituras 8/8 en XE (`prueba-ui-ventas-rentas.txt`) |

# 9. Backend y API REST

## 9.1 Capas

<p class="tab" id="t-capas">Capas del backend.</p>

| Capa | Archivo | Responsabilidad |
|---|---|---|
| Configuración | `config/env.ts` | Lee y valida las variables; sin las obligatorias el servidor no arranca |
| Conexión | `config/db.ts` | Pool de node-oracledb y traducción de errores sin datos sensibles |
| Datos | `repositories/*.ts` | **Único lugar con SQL**, siempre con *bind variables* |
| Lógica | `controllers/productController.ts` | Valida con Zod y llama al repositorio |
| Rutas | `routes/index.ts` | Define los endpoints |
| Seguridad | `middleware/auth.ts`, `rateLimit.ts` | Clave `x-api-key` y límite de peticiones |
| Errores | `middleware/errorHandler.ts` | Traduce `ORA-` y `NJS-` a códigos HTTP con mensajes en español |

## 9.2 Endpoints

<p class="tab" id="t-endpoints">Endpoints de la API REST.</p>

| Método | Ruta | SQL que ejecuta | Respuestas |
|---|---|---|---|
| GET | `/api/healthz` | Ninguno (pública) | 200 |
| GET | `/api/health` | `SELECT SYSTIMESTAMP, USER, SYS_CONTEXT(...) FROM DUAL` | 200 / 503 |
| GET | `/api/products?q=` | `SELECT` con `JOIN` y filtro opcional | 200 |
| GET | `/api/products/:id` | `SELECT ... WHERE ID_PRODUCTO = :id` | 200 / 404 |
| POST | `/api/products` | `INSERT ... RETURNING ID_PRODUCTO INTO :id` | 201 / 400 / 409 |
| PUT | `/api/products/:id` | `UPDATE ... WHERE ID_PRODUCTO = :id` | 200 / 400 / 404 / 409 |
| DELETE | `/api/products/:id` | `DELETE ... WHERE ID_PRODUCTO = :id` | 204 / 404 |
| GET | `/api/categories`, `/api/platforms` | `SELECT` de los catálogos | 200 |
| GET | `/api/stats` | Agregados con `COUNT`, `SUM`, `CASE` y `GROUP BY` | 200 |

El módulo de ventas y rentas agrega estas rutas. Están implementadas en el código y probadas contra Oracle Cloud (capítulo 15):

<p class="tab" id="t-endpoints-vr">Endpoints del módulo de ventas y rentas.</p>

| Método | Ruta | Operación | Respuestas |
|---|---|---|---|
| GET, POST | `/api/clients` | Listar (búsqueda y paginación) y registrar clientes | 200 / 201 / 400 / 409 |
| PUT, DELETE | `/api/clients/:id` | Modificar y eliminar; eliminar un cliente con operaciones responde 409 | 200 / 204 / 404 / 409 |
| GET, POST | `/api/sales` | Historial paginado y registro de una venta (transacción) | 200 / 201 / 400 / 409 |
| GET | `/api/sales/:id` | Venta con sus renglones | 200 / 404 |
| GET, POST | `/api/rentals` | Listado por estado y registro de una renta (transacción) | 200 / 201 / 400 / 409 |
| GET | `/api/rentals/:id` | Renta con sus renglones y unidades pendientes | 200 / 404 |
| POST | `/api/rentals/:id/returns` | Devolución total o parcial | 200 / 400 / 404 / 409 |
| POST | `/api/rentals/:id/cancel` | Cancelación de una renta sin devoluciones | 200 / 404 / 409 |

Una solicitud de venta o renta repetida con la misma `claveOperacion` responde 200 con la operación original, sin registrarla otra vez.

Todas las rutas, salvo `/api/healthz`, exigen la cabecera `x-api-key` y responden 401 sin ella. `/api/healthz` existe para el *health check* de Render: responde al instante sin consultar Oracle, de modo que el despliegue no depende de que la base esté disponible.

## 9.3 Seguridad de la API

- **Límite de peticiones:** 120 por minuto en general y 30 escrituras por minuto por visitante. Al superarlo se responde 429.
- **Falla cerrado:** con `DB_ENV=cloud`, la API no arranca sin `API_KEY`. El frontend responde 503 en producción si le faltan sus variables.
- **Sin datos internos:** en la nube, `/api/health` no muestra el nombre interno del servicio de Oracle. Los registros no imprimen contraseñas, hosts, IP ni el contenido del wallet.

## 9.4 Traducción de errores

<p class="tab" id="t-errores">Errores de Oracle y respuesta de la API.</p>

| Código | Causa | HTTP | Mensaje al usuario |
|---|---|---|---|
| ORA-00001 | SKU duplicado (UNIQUE) | 409 | «Ya existe un registro con ese valor único» |
| ORA-02290 | Viola un CHECK | 400 | «Un valor no cumple una restricción CHECK» |
| ORA-02291 | Categoría o plataforma inexistente (FK) | 400 | «La categoría o plataforma seleccionada no existe» |
| ORA-02292 | Registro referenciado | 409 | «No se puede eliminar: está referenciado» |
| ORA-01400 | Falta un campo obligatorio | 400 | «Falta un campo obligatorio» |
| NJS-040, NJS-503, ORA-12170... | Oracle no disponible | 503 | «Base de datos no disponible. Intenta de nuevo en unos segundos.» |

# 10. Frontend

## 10.1 Organización

<p class="tab" id="t-front">Archivos principales del frontend.</p>

| Archivo | Función |
|---|---|
| `src/proxy.ts` | Pide usuario y contraseña y reenvía `/api/*` al backend con `x-api-key`; quita `authorization`, cookies y `host` |
| `src/app/page.tsx` | **Inicio:** indicadores, existencias por plataforma, productos por reabastecer y últimos registros |
| `src/app/productos/page.tsx` | **Catálogo:** búsqueda, filtros, orden, cuadrícula o tabla, y el CRUD completo |
| `src/app/arquitectura/page.tsx` | **Arquitectura:** estado verificado en vivo, recorrido de una operación y SQL de cada acción |
| `src/components/HealthProvider.tsx` | Consulta `/api/health` cada 30 s y comparte el estado con toda la interfaz |
| `src/components/ProductForm.tsx` | Formulario con validación inmediata y vista previa de la portada |
| `src/components/GameCover.tsx` | Portada generada para cada producto |

## 10.2 Estado de la conexión: nunca se muestra sin verificar

El indicador de la cabecera y la página Arquitectura muestran solo lo que `GET /api/health` acaba de confirmar con una consulta real a `DUAL`.

<p class="tab" id="t-estados">Estados del indicador de conexión.</p>

| Estado | Cuándo aparece |
|---|---|
| Comprobando conexión | Mientras llega la primera respuesta |
| **Oracle conectado** | La API respondió y Oracle ejecutó la consulta; se muestra la latencia |
| Oracle no disponible | La API respondió 503: no pudo abrir una sesión en Oracle |
| API sin respuesta | El backend no respondió (por ejemplo, Render arrancando tras un periodo sin uso) |
| Acceso a la API rechazado | La API respondió 401: la clave entre servicios no coincide |

## 10.3 Diseño visual

- **Tema oscuro**, con un color por plataforma (PlayStation, Xbox, Nintendo y PC) que se usa en las portadas, los filtros y las barras.
- **Portadas generadas.** La tabla `PRODUCTOS` no tiene columna de imagen y el esquema no se modificó. Cada producto recibe una portada dibujada con CSS a partir de sus datos: una franja con el color de la plataforma, un tono según la categoría y un patrón derivado del SKU. No se usan imágenes con derechos de autor.
- **Responsive y accesible.** Funciona desde 390 px de ancho; los campos tienen etiquetas asociadas y el foco es visible.

# 11. Funcionamiento de la aplicación

Las capturas de este capítulo son de la versión actual de la interfaz. Cada pie de figura indica a qué base estaba conectada la aplicación. El indicador de la esquina superior derecha también lo muestra: «Oracle Autonomous Database» para la nube y «Oracle Database 21c (local)» para la base de desarrollo. Las operaciones de escritura se fotografiaron contra la base local, por la política de pruebas del capítulo 15.

## 11.1 Inicio

La pantalla de inicio resume el inventario con datos calculados por Oracle en una sola consulta de agregados: número de productos (`COUNT(*)`), unidades (`SUM(STOCK)`), valor del inventario (`SUM(STOCK * PRECIO)`), productos por reabastecer y agotados. Debajo muestra las existencias por plataforma (`GROUP BY`), la lista de productos por reabastecer y los últimos registros.

![Inicio](../screenshots/v2/01-inicio.png)
<p class="fig" id="f-inicio">Inicio con los indicadores calculados por Oracle Cloud.</p>

## 11.2 Catálogo, búsqueda, filtros y orden

El catálogo lista los productos de la tabla `PRODUCTOS` con su categoría y plataforma (`JOIN`). La barra superior permite:

- **Buscar** por nombre o SKU. La búsqueda se ejecuta en Oracle con `LIKE` sin distinguir mayúsculas.
- **Filtrar** por plataforma (botones de color) y por categoría (lista desplegable).
- **Ordenar** por fecha de registro, nombre, precio o existencias.
- **Cambiar de vista** entre cuadrícula con portadas y tabla con todas las columnas.

El contador («18 de 18 productos») indica cuántos productos se muestran del total devuelto por Oracle.

![Catálogo](../screenshots/v2/02-catalogo.png)
<p class="fig" id="f-catalogo">Catálogo en vista de cuadrícula con los 18 productos de Oracle Cloud.</p>

![Vista de tabla](../screenshots/v2/03-catalogo-tabla.png)
<p class="fig" id="f-tabla">Vista de tabla: ID, SKU, categoría, plataforma, precio, existencias y fecha de registro.</p>

![Búsqueda](../screenshots/v2/04-busqueda.png)
<p class="fig" id="f-busqueda">Búsqueda por nombre; el resultado coincide con la consulta LIKE en Oracle.</p>

![Filtro por plataforma](../screenshots/v2/05-filtro-plataforma.png)
<p class="fig" id="f-filtro">Filtro por plataforma; el número coincide con el JOIN en Oracle.</p>

![Orden por precio](../screenshots/v2/estados/orden-precio.png)
<p class="fig" id="f-orden">Orden por precio, de mayor a menor (Oracle Cloud; la captura incluye el registro de prueba del equipo, ID 31).</p>

## 11.3 Estados de carga, vacío y error

Mientras Oracle responde, el catálogo muestra siluetas de las tarjetas y el texto «Consultando Oracle…». Si una búsqueda no encuentra nada, se ofrece limpiar los filtros. Si el servicio falla, un panel explica el problema y ofrece «Reintentar», con un aviso sobre el arranque en frío de Render.

![Cargando](../screenshots/v2/estados/cargando.png)
<p class="fig" id="f-cargando">Estado de carga mientras llega la respuesta de Oracle.</p>

![Sin resultados](../screenshots/v2/estados/sin-resultados.png)
<p class="fig" id="f-vacio">Búsqueda sin resultados, con la opción de limpiar los filtros.</p>

![API sin respuesta](../screenshots/v2/estados/api-sin-respuesta.png)
<p class="fig" id="f-apidown">Prueba controlada con el backend apagado: indicador «API sin respuesta» y botón «Reintentar».</p>

![Oracle no disponible](../screenshots/v2/estados/oracle-no-disponible.png)
<p class="fig" id="f-oradown">Prueba controlada con la base inalcanzable: la API responde 503 y la interfaz muestra «Oracle no disponible».</p>

## 11.4 Registro de productos (INSERT)

**Nuevo producto** abre el formulario. Mientras se escribe, una vista previa muestra la portada que tendrá el producto. Al pulsar **Registrar producto**, la API ejecuta el `INSERT`, el trigger asigna el ID y el mensaje de éxito lo muestra.

![Validación](../screenshots/v2/06-validacion-formulario.png)
<p class="fig" id="f-validacion">Validación inmediata: campos obligatorios y formato del SKU.</p>

![Formulario de registro](../screenshots/v2/xe-local/07-insert-formulario.png)
<p class="fig" id="f-insert">Formulario de registro con vista previa de la portada (Oracle XE local).</p>

![Registro exitoso](../screenshots/v2/xe-local/08-insert-exito.png)
<p class="fig" id="f-insert-ok">Producto registrado; el ID lo asignó la secuencia (Oracle XE local).</p>

![SKU duplicado](../screenshots/v2/xe-local/09-error-sku-duplicado.png)
<p class="fig" id="f-dup">Error ORA-00001 por SKU duplicado, traducido y mostrado en el formulario (Oracle XE local).</p>

## 11.5 Modificación (UPDATE)

El icono de lápiz abre el mismo formulario con los datos actuales. **Guardar cambios** ejecuta el `UPDATE` sobre el ID del producto.

![Edición](../screenshots/v2/xe-local/10-update-formulario.png)
<p class="fig" id="f-update">Edición de un producto (Oracle XE local).</p>

![Edición exitosa](../screenshots/v2/xe-local/11-update-exito.png)
<p class="fig" id="f-update-ok">Producto modificado: nombre, precio y existencias actualizados (Oracle XE local).</p>

## 11.6 Eliminación con confirmación (DELETE)

El icono de papelera abre una confirmación que muestra el producto y **la sentencia exacta que se ejecutará**. Solo al pulsar **Eliminar** se ejecuta el `DELETE`.

![Confirmación de borrado](../screenshots/v2/xe-local/12-delete-confirmacion.png)
<p class="fig" id="f-delete">Confirmación de borrado con la sentencia DELETE (Oracle XE local).</p>

![Borrado exitoso](../screenshots/v2/xe-local/13-delete-exito.png)
<p class="fig" id="f-delete-ok">Producto eliminado; el mensaje confirma la operación (Oracle XE local).</p>

## 11.7 Página Arquitectura

Esta página muestra **en vivo** lo que comprobó la última consulta a `/api/health`: si la API respondió y con qué latencia, la base y su versión, y la sesión en Oracle (usuario `NEXUS_APP`, driver y modo Thin). También explica el recorrido de una operación y el SQL de cada acción. Si Oracle no responde, la sesión aparece como «Sin verificar» en lugar de mostrar datos supuestos.

![Arquitectura](../screenshots/v2/14-arquitectura.png)
<p class="fig" id="f-arqpage">Página Arquitectura con el estado verificado contra Oracle Cloud.</p>

![Arquitectura sin Oracle](../screenshots/v2/estados/arquitectura-oracle-no-disponible.png)
<p class="fig" id="f-arqdown">La misma página en la prueba con la base inalcanzable: la sesión queda «Sin verificar».</p>

## 11.8 Vista en teléfono

![Vista movil](../screenshots/v2/15-responsive-movil.png)
<p class="fig" id="f-movil">Vista en un teléfono de 390 px de ancho, conectada a Oracle Cloud.</p>

# 12. Operaciones CRUD y rúbrica

## 12.1 Rúbrica del proyecto

<p class="tab" id="t-rubrica">Rúbrica y evidencia de cada requisito.</p>

| Requisito | Valor | Dónde se demuestra |
|---|---:|---|
| Esquema correcto | 25% | Capítulos 5–8; `esquema-cloud.txt` y `oracle-cloud-instancia.txt` (17 objetos, 23 restricciones) |
| Conexión con una tabla | 50% | Capítulo 4; `npm run test:cloud`; `prueba-crud-cloud.txt` §1; [[f-catalogo]] y [[f-arqpage]] |
| Insertar | 8.3% | Sección 12.3; `prueba-crud-cloud.txt` §2; [[f-insert]] y [[f-insert-ok]] |
| Modificar | 8.3% | Sección 12.4; `prueba-crud-cloud.txt` §3; [[f-update]] y [[f-update-ok]] |
| Eliminar | 8.3% | Sección 12.5; `prueba-crud-cloud.txt` §5; [[f-delete]] y [[f-delete-ok]] |

Todo el SQL está en `backend/src/repositories/productRepository.ts`. Cada operación es una sola sentencia con variables de enlace y `autoCommit: true`.

## 12.2 SELECT: consultar

```sql
SELECT P.ID_PRODUCTO, P.SKU, P.NOMBRE,
       P.ID_CATEGORIA,  C.NOMBRE  AS CATEGORIA,
       P.ID_PLATAFORMA, PL.NOMBRE AS PLATAFORMA,
       P.PRECIO, P.STOCK, P.STOCK_MINIMO, P.FECHA_REGISTRO
FROM   PRODUCTOS P
JOIN   CATEGORIAS  C  ON C.ID_CATEGORIA   = P.ID_CATEGORIA
JOIN   PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA
-- Con búsqueda: nombre o SKU, sin distinguir mayúsculas
WHERE  UPPER(P.NOMBRE) LIKE '%' || UPPER(:term) || '%'
   OR  UPPER(P.SKU)    LIKE '%' || UPPER(:term) || '%'
```

Los indicadores de Inicio salen de una consulta de agregados:

```sql
SELECT COUNT(*)                                          AS TOTAL_PRODUCTOS,
       NVL(SUM(STOCK), 0)                                AS TOTAL_UNIDADES,
       NVL(SUM(STOCK * PRECIO), 0)                       AS VALOR_INVENTARIO,
       COUNT(CASE WHEN STOCK <= STOCK_MINIMO THEN 1 END) AS STOCK_BAJO,
       COUNT(CASE WHEN STOCK = 0 THEN 1 END)             AS SIN_STOCK
FROM   PRODUCTOS
```

## 12.3 INSERT: registrar

```sql
INSERT INTO PRODUCTOS
       (SKU, NOMBRE, ID_CATEGORIA, ID_PLATAFORMA, PRECIO, STOCK, STOCK_MINIMO)
VALUES (:sku, :nombre, :idCategoria, :idPlataforma, :precio, :stock, :stockMinimo)
RETURNING ID_PRODUCTO INTO :id
```

En Node.js, `:id` se declara como variable de salida (`{ dir: oracledb.BIND_OUT, type: oracledb.NUMBER }`), así que el ID asignado por el trigger regresa en la misma llamada.

## 12.4 UPDATE: modificar

```sql
UPDATE PRODUCTOS
   SET SKU = :sku, NOMBRE = :nombre, ID_CATEGORIA = :idCategoria,
       ID_PLATAFORMA = :idPlataforma, PRECIO = :precio,
       STOCK = :stock, STOCK_MINIMO = :stockMinimo
 WHERE ID_PRODUCTO = :id
```

Si `rowsAffected` es 0, el producto no existe y la API responde 404.

## 12.5 DELETE: eliminar

```sql
DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id
```

Igual que en `UPDATE`, si no se afectó ninguna fila la API responde 404.

## 12.6 Cómo se comprueba que los cambios llegan a Oracle

<p class="tab" id="t-local-cloud">Pruebas CRUD: local frente a Oracle Cloud.</p>

| | Oracle Cloud (producción) | Oracle XE local (desarrollo) |
|---|---|---|
| CRUD por API con verificación directa | **13/13** (`prueba-crud-cloud.txt`) | **10/10** (`prueba-crud-local-v2.txt`) |
| Verificador independiente | `db-query.ts` (solo SELECT, como `NEXUS_APP`) | SQL\*Plus dentro del contenedor |
| Prueba de la interfaz | **Solo lectura**, 9/9; datos sin cambios (`prueba-ui-e2e-cloud.txt`) | **Con escrituras**, 12/12 (`prueba-ui-e2e-local-v2.txt`) |
| Registros de prueba restantes | 0 | 0 |

La política es deliberada: en la base de producción, las escrituras automatizadas se limitan a la prueba por API, que crea un único registro identificable y lo borra al terminar. La interfaz se prueba con escrituras contra la base local, que tiene exactamente el mismo esquema.

# 13. Despliegue en la nube

<p class="tab" id="t-deploy">Servicios del despliegue.</p>

| Componente | Servicio | Plan | URL |
|---|---|---|---|
| Frontend | Vercel | Hobby | https://database-nexux-games-lis.vercel.app |
| Backend | Render, Web Service `nexus-games-api` | Free | https://nexus-games-api.onrender.com |
| Base de datos | Oracle Cloud Infrastructure, Autonomous Database `NEXUSGAMES` | Always Free | Sin URL pública; conexión TCPS con wallet |

## 13.1 Vercel (frontend)

- **Proyecto:** el repositorio de GitHub con **Root Directory** `frontend`. Vercel detecta Next.js y compila con `next build`. Node.js 24.
- **Protección:** `src/proxy.ts` pide usuario y contraseña en todas las páginas y en `/api`.
- **Fallas tempranas:** el build falla si falta `BACKEND_URL` o si no usa `https://` en Vercel. Ambas condiciones se probaron el 2026-12-09.

<p class="tab" id="t-vercel">Variables de entorno de Vercel (sin valores).</p>

| Variable | Contenido |
|---|---|
| `BACKEND_URL` | URL del backend en Render, con `https://` |
| `API_KEY` | Clave compartida con Render (cabecera `x-api-key`) |
| `APP_USER` | Usuario de acceso al sitio |
| `APP_PASSWORD` | Contraseña de acceso al sitio |

Ninguna lleva el prefijo `NEXT_PUBLIC_`, así que ninguna llega al navegador.

## 13.2 Render (backend)

- **Blueprint:** `render.yaml` define el servicio: carpeta `backend`, Node 24, build `npm ci --include=dev && npm run build`, inicio `npm start` y *health check* `/api/healthz`. No contiene secretos.
- **Wallet:** `tnsnames.ora` y `ewallet.pem` como *Secret Files* en `/etc/secrets/`.
- **Conexión con Oracle:** al arrancar, el servidor verifica la conexión y escribe «Conexion verificada como NEXUS_APP» o el código de error. Si falla, ejecuta el diagnóstico de seis etapas (sección 4.10).

<p class="tab" id="t-render">Variables de entorno de Render (sin valores secretos).</p>

| Variable | Valor | ¿Secreta? |
|---|---|---|
| `NODE_VERSION` | `24` | No |
| `DB_ENV` | `cloud` | No |
| `DB_USER` | `NEXUS_APP` | No |
| `DB_CONNECT_STRING` | `nexusgames_tp` | No |
| `DB_WALLET_LOCATION` | `/etc/secrets` | No |
| `TRUST_PROXY` | `1` | No |
| `DB_PASSWORD` | Contraseña de `NEXUS_APP` | **Sí** |
| `DB_WALLET_PASSWORD` | Contraseña del wallet | **Sí** |
| `API_KEY` | Clave compartida con Vercel | **Sí** |
| `CORS_ORIGIN` | URL del frontend | No |

> **Plan gratuito y arranque en frío.** Render detiene el servicio tras 15 minutos sin tráfico. La primera petición después tarda de 30 a 60 s, mientras el servicio arranca y abre la conexión con Oracle. La interfaz lo explica en el panel de error con el botón «Reintentar». Conviene abrir la aplicación un minuto antes de una presentación.

## 13.3 Oracle Cloud (base de datos)

La base se creó y protegió como se describe en el capítulo 4: Autonomous Database Always Free, usuario `NEXUS_APP` de privilegios mínimos, wallet fuera del repositorio y conexión TCPS con mTLS obligatorio. La base debe estar en estado *Available*; una base Always Free sin actividad durante 7 días se detiene y hay que iniciarla desde la consola.

## 13.4 Verificación del despliegue

Comprobación del 2026-12-09, 10:37 CST, desde la terminal y **sin credenciales**:

<p class="tab" id="t-prod">Verificación pública de los servicios desplegados.</p>

| Petición | Resultado | Qué demuestra |
|---|---|---|
| `GET` frontend `/` | **401** con `WWW-Authenticate: Basic realm="NEXUS GAMES"`, servidor Vercel | El sitio está publicado y el proxy exige credenciales |
| `GET` frontend `/api/health` | **401** | La API tampoco es accesible sin credenciales del sitio |
| `GET` backend `/api/healthz` | **200** `{"status":"ok"}` en 0.37 s | El backend está en línea |
| `GET` backend `/api/products` sin clave | **401** `{"error":"No autorizado"}` | Llamar a Render directamente no expone datos |

Las credenciales de producción son distintas de las del entorno local, como debe ser, así que estas comprobaciones no incluyen una sesión iniciada en el sitio. La conexión de Render con Oracle quedó confirmada en el registro del servicio («Conexion verificada como NEXUS_APP») después de corregir la contraseña del wallet.

# 14. Instalación y ejecución local

## 14.1 Dependencias

```bash
git clone https://github.com/galleto/database_nexux_games_lis.git
cd database_nexux_games_lis
source ~/.nvm/nvm.sh && nvm install 24 && nvm use 24
cd backend  && npm ci
cd ../frontend && npm ci
```

## 14.2 Conexión con Oracle Cloud

1. Descargar el wallet de la instancia y extraerlo fuera del repositorio (sección 4.7).
2. Crear `backend/.env.cloud` a partir del bloque CLOUD de `backend/.env.example`. Si el esquema todavía no existe, ejecutar antes `npm run cloud:setup -- --apply` con las credenciales de ADMIN en `backend/.env.cloud.admin` (sección 4.5).
3. Probar la conexión y arrancar la API:

```bash
cd backend
npm run test:cloud                   # solo lectura: debe mostrar "Usuario : NEXUS_APP"
DB_ENV=cloud PORT=4100 npm run dev   # API contra Oracle Cloud
```

4. Crear `frontend/.env.local` a partir de `frontend/.env.example`, con `BACKEND_URL=http://localhost:4100`, y arrancar la interfaz con `npm run dev` en `frontend/` (http://localhost:3000).

## 14.3 Base local de desarrollo (opcional)

```bash
docker run -d --name nexus-oracle -p 1521:1521 \
  -e ORACLE_PASSWORD="<contraseña_de_SYS>" \
  -e APP_USER=NEXUS_APP -e APP_USER_PASSWORD="<contraseña_de_NEXUS_APP>" \
  -v nexus-oracle-data:/opt/oracle/oradata gvenzl/oracle-xe:21-slim
```

Cuando el registro diga `DATABASE IS READY TO USE!`, se ejecutan `01_create_tables.sql`, `02_sequences.sql` y `03_seed_data.sql` con SQL\*Plus como `NEXUS_APP`, y la API se arranca con `DB_ENV=local`. La base local conserva una carga de 10 productos ficticios; la nube tiene el catálogo de 18 videojuegos reales.

# 15. Pruebas y evidencias

Todas las pruebas se ejecutaron contra Oracle real con Node.js 24. La salida completa de cada una está en `docs/evidencias/`.

## 15.1 Resumen

<p class="tab" id="t-pruebas">Pruebas ejecutadas y su resultado.</p>

| Prueba | Base | Resultado | Evidencia |
|---|---|---|---|
| Typecheck (`tsc --noEmit`) de backend y frontend | | OK | Ejecución del 2026-12-09 sobre el commit publicado |
| Build del backend (`tsc`) | | OK | Ídem |
| Build del frontend (`next build`) | | OK: `/`, `/productos`, `/arquitectura` y el proxy | Ídem |
| Build sin `BACKEND_URL` o con `http://` en Vercel | | Falla a propósito, como debe | Ídem |
| Conexión mTLS como `NEXUS_APP` | Cloud | OK, 465 ms | `esquema-cloud.txt` |
| Esquema e integridad: 17 objetos válidos, 23 restricciones validadas, 0 huérfanos, 0 duplicados | Cloud | OK | `oracle-cloud-instancia.txt` |
| CRUD por API con verificación directa | Cloud | 13/13 | `prueba-crud-cloud.txt` |
| Interfaz, solo lectura | Cloud | 9/9; datos idénticos antes y después | `prueba-ui-e2e-cloud.txt` |
| CRUD por API con verificación en SQL\*Plus | XE local | 10/10 | `prueba-crud-local-v2.txt` |
| Interfaz con escrituras | XE local | 12/12; 0 registros de prueba restantes | `prueba-ui-e2e-local-v2.txt` |
| Seguridad: Basic Auth, `x-api-key`, límites de peticiones | Cloud | 26/26 | `prueba-seguridad-v2.txt` |
| Estados de error (API caída, Oracle inalcanzable) | | OK | [[f-apidown]], [[f-oradown]] y [[f-arqdown]] |
| Servicios publicados | Vercel y Render | OK | [[t-prod]] |
| Migración `06` y `07` de ventas y rentas: 8 tablas, 80 restricciones validadas, objetos `VALID` | XE de validación | OK | Diccionario de datos tras la migración (capítulo 6) |
| Migración `06` y `07` con respaldo previo; productos sin cambios, ID 31 intacto | Cloud | OK | `migracion-ventas-rentas-cloud.txt` |
| Ventas, rentas, devoluciones, cancelación, reversión, concurrencia e invariantes por API | Cloud | 56/56; 0 registros de prueba restantes | `prueba-operaciones-cloud.txt` |
| Interfaz: 6 páginas (Cloud, solo lectura) y flujo con escrituras (XE) | Cloud y XE | 6/6 y 8/8 | `prueba-ui-ventas-rentas.txt` |
| Ventas, rentas, devoluciones, cancelaciones, reversión, concurrencia (8 solicitudes por la última unidad: 1 aceptada, 7 rechazadas) e invariantes de inventario, por API con verificación directa en Oracle | XE de validación | 56/56; 0 registros de prueba restantes | `backend/scripts/test-operations.ts` |
| Compatibilidad del CRUD de productos con la API nueva | XE de validación | OK | `scripts/test-crud.sh` |

## 15.2 Interfaz contra Oracle Cloud, solo lectura

La prueba recorre la interfaz con un navegador automatizado y compara cada resultado con una consulta directa a Oracle. Antes y después toma una «huella» de la tabla (filas, suma de existencias, suma de precios e ID máximo) para demostrar que no cambió nada.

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

## 15.3 Interfaz con escrituras, Oracle XE local

```
[OK] INSERT por la interfaz. Oracle: 17 | NX-TEST-UI-101004 | Prueba de interfaz NEXUS | 1599.9 | 15
[OK] Error ORA-00001 (SKU duplicado) traducido y mostrado
[OK] UPDATE por la interfaz. Oracle: Prueba de interfaz NEXUS Deluxe | 1899 | 40
[OK] DELETE por la interfaz. Filas en Oracle con ese SKU: 0
UI E2E: TODAS LAS PRUEBAS PASARON
```

Después de la prueba, la base local quedó igual que antes: 10 productos y ningún registro `NX-TEST`.

## 15.4 Qué demuestra cada captura

<p class="tab" id="t-capturas">Capturas y lo que demuestran.</p>

| Figura | Base | Demuestra |
|---|---|---|
| [[f-inicio]] | Cloud | Agregados `COUNT`, `SUM` y `GROUP BY` calculados por Oracle |
| [[f-catalogo]], [[f-tabla]] | Cloud | Conexión con la tabla `PRODUCTOS`: SELECT con `JOIN` |
| [[f-busqueda]], [[f-filtro]], [[f-orden]] | Cloud | Búsqueda en Oracle, filtros y orden |
| [[f-cargando]], [[f-vacio]] | Cloud | Estados de carga y sin resultados |
| [[f-apidown]], [[f-oradown]], [[f-arqdown]] | Prueba controlada | La interfaz nunca muestra «conectado» sin verificarlo |
| [[f-validacion]], [[f-dup]] | Cloud / XE | Validación en el formulario y restricción UNIQUE de Oracle |
| [[f-insert]], [[f-insert-ok]] | XE | INSERT con ID asignado por la secuencia |
| [[f-update]], [[f-update-ok]] | XE | UPDATE |
| [[f-delete]], [[f-delete-ok]] | XE | DELETE con confirmación |
| [[f-arqpage]] | Cloud | Sesión real como `NEXUS_APP`, driver en modo Thin |
| [[f-movil]] | Cloud | Diseño responsive |

# 16. Reglas de negocio

<p class="tab" id="t-reglas">Reglas de negocio y dónde se aplican.</p>

| Regla | Dónde se aplica |
|---|---|
| Cada producto es un **SKU**: un videojuego en una plataforma. El mismo juego en PS5 y en PC son dos productos | Modelo de datos |
| El SKU es **único**, de 4 a 20 caracteres: mayúsculas, dígitos y guiones | Formulario, Zod, `UQ_PRODUCTOS_SKU` y `CK_PRODUCTOS_SKU_FORMATO` |
| El nombre tiene de 2 a 120 caracteres | Formulario, Zod y `VARCHAR2(120) NOT NULL` |
| Precio, existencias y stock mínimo **no pueden ser negativos**; las existencias son enteras | Formulario, Zod y restricciones CHECK |
| El stock mínimo vale 5 si no se indica | Zod y `DEFAULT 5` |
| Todo producto pertenece a una categoría y a una plataforma existentes | Listas del formulario y claves foráneas |
| No se puede borrar una categoría o plataforma con productos | Claves foráneas sin `ON DELETE CASCADE` (`ORA-02292`) |
| Un producto está **por reabastecer** si `STOCK <= STOCK_MINIMO`, y **agotado** si `STOCK = 0` | Consulta de `/api/stats` y etiquetas de la interfaz |
| El **valor del inventario** es `SUM(STOCK * PRECIO)` | Consulta de `/api/stats` |
| La fecha de registro la asigna Oracle | `DEFAULT SYSDATE` |
| Eliminar un producto siempre pide confirmación | Interfaz |
| Los precios del catálogo son **demostrativos** en pesos mexicanos y el stock es ficticio | `docs/CATALOGO.md` |
| Toda venta y toda renta pertenece a un **cliente registrado**; el teléfono del cliente es único | `FK_VENTAS_CLIENTE`, `FK_RENTAS_CLIENTE`, `UQ_CLIENTES_TELEFONO` |
| No se puede eliminar un cliente o un producto con ventas o rentas | Claves foráneas sin `ON DELETE CASCADE` (`ORA-02292`) |
| Una **venta** disminuye `STOCK_TOTAL` y `STOCK`; una **renta** disminuye solo `STOCK`; una **devolución** aumenta `STOCK` | Transacciones de la API (capítulo 8) |
| No se vende ni se renta más de lo disponible; el inventario nunca es negativo | `UPDATE ... WHERE STOCK >= :cantidad`, `CK_PRODUCTOS_STOCK`, `CK_PRODUCTOS_DISPONIBLE` |
| El **precio histórico** se conserva en cada renglón aunque cambie el catálogo | `PRECIO_UNITARIO`, `PRECIO_DIA` y `DIAS` en los detalles |
| Una renta cobra *cantidad × precio por día × días*, contando el día de inicio; cada día de atraso se cobra al mismo precio | Columna virtual `SUBTOTAL`; `RENTAS.RECARGO` |
| Solo se rentan productos con precio de renta | `UPDATE ... AND PRECIO_RENTA_DIA IS NOT NULL` |
| Una devolución no se registra dos veces ni supera lo rentado | Bloqueo `FOR UPDATE`, `CK_DET_RENTAS_DEVUELTA` |
| Una renta devuelta no se cancela; una cancelada no admite devoluciones | Estado de la renta y `CK_RENTAS_CIERRE` |
| Cada operación es **transaccional**: se registra completa o no se registra | `COMMIT` al final, `ROLLBACK` ante cualquier error |

# 17. Conclusiones

NEXUS GAMES cumple los requisitos del proyecto con una base de datos Oracle real desplegada en Oracle Cloud Infrastructure, y cada requisito está respaldado por pruebas y evidencias.

**Modelado relacional.** Separar categorías y plataformas en tablas propias (3FN) eliminó la redundancia y las variantes de escritura de un mismo valor. Definir el producto como un SKU (juego más plataforma) reflejó la realidad del inventario, donde cada versión tiene precio y existencias propios.

**Restricciones de integridad.** Las 23 restricciones hacen que Oracle rechace los datos inválidos aunque la aplicación falle o alguien la evite. La validación en tres niveles (formulario, Zod y Oracle) da mensajes inmediatos al usuario, pero la última palabra la tiene la base. Así lo demostraron las pruebas con `ORA-00001` y `ORA-02291`.

**API conectada a Oracle.** Conectar un lenguaje con Oracle requirió el driver oficial, una cadena de conexión y un usuario con privilegios. Las variables de enlace evitaron la inyección SQL, el pool controló los recursos y `RETURNING INTO` devolvió el ID generado por el trigger en la misma operación.

**Oracle Autonomous Database.** La base administrada permitió concentrarse en el esquema y el SQL, sin instalar ni mantener servidores, y aportó de forma nativa el cifrado de red y la autenticación con certificados. Separar ADMIN de `NEXUS_APP` aplicó el mínimo privilegio en un entorno real.

**Arquitectura distribuida.** Dividir el sistema en Vercel, Render y OCI dio a cada capa una responsabilidad y una frontera de seguridad: el navegador nunca conoce la clave de la API, y la API nunca expone las credenciales de Oracle. El mismo código funciona con la base local y con la nube cambiando solo variables de entorno.

**Retos técnicos resueltos:**

1. La conexión mTLS en modo Thin, que requiere `ewallet.pem` y su contraseña en lugar de los archivos del modo Thick.
2. El *health check* de Render, que se separó de Oracle para que el despliegue no dependiera de la base.
3. El error genérico `NJS-040`, que el diagnóstico por etapas convirtió en una causa concreta: la contraseña del wallet mal capturada.
4. Las pruebas en producción sin dejar rastros, con registros identificables, verificación independiente y huellas de la tabla antes y después.

**Ventas y rentas.** Ampliar el esquema a ocho tablas con el patrón encabezado–detalle permitió registrar operaciones de varios productos conservando el precio histórico. Separar las unidades físicas (`STOCK_TOTAL`) de las disponibles (`STOCK`) expresó la diferencia entre vender y rentar, y el `UPDATE` condicional dentro de una transacción resolvió la venta simultánea de la última unidad sin bloqueos adicionales. La migración se aplicó en Oracle Cloud sin alterar los productos existentes.

**Trabajo futuro:** módulos de proveedores y compras; inicio de sesión con varios usuarios; e imágenes reales de portada, que requieren agregar una columna al esquema.

# 18. Bibliografía

1. Oracle Corporation. *Oracle AI Database 26ai Documentation*. https://docs.oracle.com/en/database/oracle/oracle-database/
2. Oracle Corporation. *Oracle Database SQL Language Reference*. https://docs.oracle.com/en/database/oracle/oracle-database/23/sqlrf/
3. Oracle Corporation. *Oracle Autonomous Database Serverless*. https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/
4. Oracle Corporation. *Connect to Autonomous Database: Download Client Credentials (Wallets)*. https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/adbsb/connect-download-wallet.html
5. Oracle Corporation. *Oracle Cloud Infrastructure Documentation*. https://docs.oracle.com/en-us/iaas/Content/home.htm
6. Oracle Corporation. *OCI Always Free Resources*. https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
7. Oracle Corporation. *Always Free Autonomous AI Database*. https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/adbsb/autonomous-always-free.html
8. Oracle Corporation. *node-oracledb Documentation*. https://node-oracledb.readthedocs.io/
9. Oracle Corporation. *node-oracledb: Connection Handling*. https://node-oracledb.readthedocs.io/en/latest/user_guide/connection_handling.html
10. Oracle Corporation. *Oracle Database Express Edition 21c*. https://docs.oracle.com/en/database/oracle/oracle-database/21/xeinl/
11. Vercel Inc. *Next.js Documentation*. https://nextjs.org/docs
12. Vercel Inc. *Vercel Documentation: Environment Variables*. https://vercel.com/docs/environment-variables
13. OpenJS Foundation. *Express 5.x API Reference*. https://expressjs.com/en/5x/api.html
14. Render. *Blueprint YAML Reference*. https://render.com/docs/blueprint-spec
15. Render. *Environment Variables and Secrets*. https://render.com/docs/configure-environment-variables
16. Node.js Project. *Node.js Documentation*. https://nodejs.org/docs/latest/api/
17. Zod. *Zod Documentation*. https://zod.dev/
18. Microsoft. *Playwright Documentation*. https://playwright.dev/docs/intro
19. Elmasri, R. y Navathe, S. B. (2016). *Fundamentals of Database Systems* (7.ª ed.). Pearson.
20. OWASP Foundation. *SQL Injection Prevention Cheat Sheet*. https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html

# Anexos

## Anexo A: Archivos de evidencia

<p class="tab" id="t-evid">Archivos de evidencia del repositorio.</p>

| Archivo | Contenido |
|---|---|
| `docs/evidencias/oracle-cloud-instancia.txt` | Configuración de la instancia, objetos, restricciones, privilegios e integridad |
| `docs/evidencias/esquema-cloud.txt` | Estado del esquema en la nube y conexión como `NEXUS_APP` |
| `docs/evidencias/prueba-conexion-cloud.txt` | Primera conexión a la nube (como ADMIN, antes de crear `NEXUS_APP`) |
| `docs/evidencias/carga-datos-cloud.txt` | Carga inicial en la nube y prueba de idempotencia |
| `docs/evidencias/catalogo-real-cloud.txt` | Paso al catálogo de 18 videojuegos |
| `docs/evidencias/prueba-crud-cloud.txt` | CRUD por API en la nube (13/13) |
| `docs/evidencias/prueba-crud-lectura-cloud.txt` | Pruebas de solo lectura tras separar el *health check* |
| `docs/evidencias/prueba-ui-e2e-cloud.txt` | Interfaz contra la nube, solo lectura |
| `docs/evidencias/prueba-ui-e2e-local-v2.txt` | Interfaz con escrituras contra XE local |
| `docs/evidencias/prueba-crud-local-v2.txt` | CRUD por API contra XE local |
| `docs/evidencias/prueba-seguridad-v2.txt` | Pruebas de seguridad |
| `prueba-conexion.txt`, `health.json`, `prueba-crud-api.txt`, `prueba-ui-e2e.txt`, `verificacion-esquema.txt`, `prueba-seguridad.txt` | Primeras pruebas contra XE local y de seguridad (versiones anteriores de la interfaz) |

`docs/evidencias/diagnostico-oracle.txt` existe solo en el equipo de desarrollo y está excluido de Git, porque contiene huellas del wallet.

## Anexo B: Documentación complementaria

<p class="tab" id="t-docs">Documentos complementarios del repositorio.</p>

| Documento | Contenido |
|---|---|
| `docs/ORACLE_CLOUD.md` | Detalle de la conexión con Autonomous Database, permisos y scripts de la nube |
| `docs/DEPLOY.md` | Guía de despliegue en Render y Vercel, y diagnóstico |
| `docs/CATALOGO.md` | Catálogo de videojuegos con descripciones |
| `docs/DECISIONS.md` | Registro de decisiones de arquitectura |
| `docs/PROGRESS.md` | Estado y pruebas de cada entrega |

Las capturas de la primera versión de la interfaz se conservan en `docs/screenshots/01-dashboard.png` … `12-responsive-movil.png` y no se usan en este manual.
