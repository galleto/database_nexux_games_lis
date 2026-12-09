# Progreso de NEXUS GAMES

**Última actualización:** 2026-12-09, ~15:40 (CST)
**Fase actual:** ventas y rentas implementadas. **Oracle Cloud ya está migrado (8 tablas)**; falta publicar el código nuevo en Render y después en Vercel (ver «Próxima acción»).

## Estado del despliegue

| Componente | Servicio | URL | Verificación |
|---|---|---|---|
| Frontend | Vercel | https://database-nexux-games-lis.vercel.app | 2026-12-09 11:05: responde 401 con `WWW-Authenticate: Basic realm="NEXUS GAMES"` (sitio publicado, proxy activo). No se inició sesión desde la terminal: las credenciales de producción son distintas de las locales |
| Backend | Render | https://nexus-games-api.onrender.com | 2026-12-09 11:05: `/api/healthz` 200; `/api/products` 401 sin clave. La conexión Render → Oracle la confirmó el usuario en el log del servicio («Conexion verificada como NEXUS_APP») tras corregir la contraseña del wallet |
| Base de datos | Oracle Cloud, Autonomous Database `NEXUSGAMES` (26ai, `us-phoenix-1`) | Sin URL pública | 2026-12-09 15:15: migración 06 + 07 aplicada y verificada (`migracion-ventas-rentas-cloud.txt`): 8 tablas, 23 índices, 6 secuencias, 7 triggers, 80 restricciones validadas, 0 objetos inválidos; 19 productos idénticos al respaldo previo, ID 31 intacto (sin precio de renta). Respaldo lógico previo en `~/.local/share/nexus-games/backups/` (fuera del repositorio) |

**Registro ID 31 (`PC-SLP`, «Soy la prueba»):** lo creó el usuario el 2026-12-09 a las 10:32 CST y **se conserva**. No forma parte de las pruebas automatizadas.

## Requisitos de la rúbrica

| Requisito | Peso | Estado | Evidencia principal |
|---|---:|---|---|
| Esquema correcto | 25% | **DEMOSTRADO** en Oracle Cloud y en XE local | `esquema-cloud.txt` (17/17 objetos), `oracle-cloud-instancia.txt` (17 objetos VALID, 23 restricciones ENABLED/VALIDATED, 0 huérfanos, 0 duplicados), `verificacion-esquema.txt`; manual cap. 5–7 |
| Conexión con una tabla | 50% | **DEMOSTRADO** en Oracle Cloud (mTLS, Thin, `NEXUS_APP`) | `esquema-cloud.txt` (`npm run test:cloud`), `prueba-crud-cloud.txt` §1 (API 18 = Oracle 18), `prueba-ui-e2e-cloud.txt`; manual cap. 4 y figuras 8 y 25 |
| Insertar registro | 8.3% | **DEMOSTRADO** | Cloud por API: `prueba-crud-cloud.txt` §2. Interfaz: `prueba-ui-e2e-local-v2.txt` (XE local); figuras 18–19 |
| Modificar registro | 8.3% | **DEMOSTRADO** | Cloud por API: `prueba-crud-cloud.txt` §3. Interfaz: `prueba-ui-e2e-local-v2.txt`; figuras 21–22 |
| Borrar registro | 8.3% | **DEMOSTRADO** | Cloud por API: `prueba-crud-cloud.txt` §5. Interfaz: `prueba-ui-e2e-local-v2.txt`; figuras 23–24 |
| Consultar (SELECT) | extra | **DEMOSTRADO** | `prueba-crud-cloud.txt` §1; búsqueda y filtro en `prueba-ui-e2e-cloud.txt`; figuras 8–12 |
| Manual | obligatorio | **GENERADO** | `docs/manual/MANUAL.md` y `MANUAL_NEXUS_GAMES.pdf` (66 páginas carta, 27 figuras, 34 tablas, 20 referencias) |

Las escrituras desde la **interfaz** se probaron contra Oracle XE local, que tiene el mismo esquema. En Oracle Cloud, las escrituras automatizadas se hicieron por la **API** (13/13, con un registro identificable que se borra al terminar). La prueba de la interfaz contra la nube fue de solo lectura.

## Otros entregables

| Elemento | Estado |
|---|---|
| Interfaz web (Inicio, Catálogo, Arquitectura; modales y mensajes) | IMPLEMENTADA Y PROBADA (2026-12-09). Commit `9cc7990`. UI e2e: Cloud solo lectura 9/9 con datos sin cambios (`prueba-ui-e2e-cloud.txt`); XE local con escrituras 12/12 (`prueba-ui-e2e-local-v2.txt`) |
| Validaciones frontend / backend (Zod) / Oracle | IMPLEMENTADAS Y PROBADAS: datos inválidos 400, SKU duplicado 409 (ORA-00001), categoría inexistente 400 (ORA-02291) en `prueba-crud-cloud.txt` §4 |
| Estado de conexión verificado | IMPLEMENTADO Y PROBADO: con la API apagada muestra «API sin respuesta»; con la base inalcanzable, «Oracle no disponible» (capturas en `docs/screenshots/v2/estados/`) |
| Diseño responsive | IMPLEMENTADO Y PROBADO (390 px; `docs/screenshots/v2/15-responsive-movil.png`) |
| Oracle Cloud (Autonomous Database) | OPERATIVO. Usuario `NEXUS_APP` solo con `CREATE SESSION` y cuota de 100 MB (0 roles). Conexión TCPS con mTLS (`NETWORK_PROTOCOL = tcps`). Catálogo de 18 videojuegos reales aplicado con `cloud:catalog` (idempotente, sin DELETE/DROP). Evidencias: `prueba-conexion-cloud.txt`, `esquema-cloud.txt`, `carga-datos-cloud.txt`, `catalogo-real-cloud.txt`, `prueba-crud-cloud.txt`, `oracle-cloud-instancia.txt` |
| Seguridad para producción | IMPLEMENTADA Y DESPLEGADA: Basic Auth en el frontend (`src/proxy.ts`); `x-api-key` exigida por Express salvo en `/api/healthz`; límite de peticiones (120/min, 30 escrituras/min); la API no arranca en la nube sin `API_KEY`; el build falla sin `BACKEND_URL`. Pruebas: `prueba-seguridad.txt` (29/29, con escrituras) y `prueba-seguridad-v2.txt` (26/26, `SKIP_WRITES=1`) |
| Health check y diagnóstico Oracle por etapas | IMPLEMENTADOS Y DESPLEGADOS (commits `31369bc` y `344c3a4`). `/api/healthz` responde sin consultar Oracle. En Render, el diagnóstico detectó `ERR_OSSL_BAD_DECRYPT` en la etapa 2 (contraseña del wallet mal capturada); el usuario la corrigió. Evidencia local `diagnostico-oracle.txt`, excluida de Git |
| Manual técnico definitivo | GENERADO Y VERIFICADO (2026-12-09). 17 capítulos más anexos, identidad visual inspirada en Oracle, índice con páginas, índices de figuras y tablas. Sin marcadores pendientes ni texto fuera de márgenes; las 20 referencias respondieron 200; sin secretos ni el nombre interno de la base. Generador: `scripts/build-manual.js` |
| Ventas y rentas (solicitud de la profesora) | IMPLEMENTADO; Oracle Cloud MIGRADO (2026-12-09). Clientes, ventas, rentas por día, devoluciones totales/parciales y cancelaciones: API (`/api/clients`, `/api/sales`, `/api/rentals`) e interfaz (Clientes, Ventas, Rentas, Inicio con 8 indicadores). Probado contra Oracle Cloud con el código nuevo: 56/56 (`prueba-operaciones-cloud.txt`), CRUD de productos OK (`prueba-crud-cloud-v3.txt`), 6 páginas OK (`prueba-ui-ventas-rentas.txt`); en XE desechable: 56/56 con recargo por atraso y flujo de interfaz 8/8. PENDIENTE: deploy de Render y luego Vercel |
| Proveedores, almacenes, movimientos | FUERA DEL ALCANCE de esta entrega (trabajo futuro) |

## Pruebas ejecutadas (todas con resultado real)

| Prueba | Base | Resultado | Evidencia |
|---|---|---|---|
| Migración 06 + 07 (`npm run cloud:migrate -- --apply`) con respaldo previo y verificación | Cloud | OK: 80 restricciones, productos sin cambios, ID 31 intacto | `migracion-ventas-rentas-cloud.txt` |
| `test-operations.ts`: clientes, ventas, rentas, devoluciones, cancelación, rollback, concurrencia (8 por la última unidad: 1 OK, 7 × 409), invariantes | Cloud | 56/56; 0 registros de prueba restantes | `prueba-operaciones-cloud.txt` |
| Ídem con recargo por atraso (`ALLOW_BACKDATE=1`) | XE desechable | 56/56 | `prueba-operaciones-local.txt` |
| `DB_ENV=cloud scripts/test-crud.sh` con la API nueva | Cloud | OK; 19 productos | `prueba-crud-cloud-v3.txt` |
| Interfaz (build de producción): 6 páginas, solo lectura | Cloud | 6/6, sin errores de consola | `prueba-ui-ventas-rentas.txt` |
| Interfaz con escrituras: cliente, venta, renta, devolución, cancelación, cliente con historial | XE desechable | 8/8 | `prueba-ui-ventas-rentas.txt` |
| Typecheck y build de backend y frontend (`next build`: 7 rutas) | | OK | Ejecución del 2026-12-09 |
| `npm run test:cloud` (mTLS, `NEXUS_APP`) | Cloud | OK, 465 ms | `esquema-cloud.txt` |
| `DB_ENV=cloud scripts/test-crud.sh` | Cloud | 13/13; 0 registros de prueba restantes | `prueba-crud-cloud.txt` |
| `scripts/ui-e2e.js` con `READONLY=1` | Cloud | 9/9; datos idénticos antes y después | `prueba-ui-e2e-cloud.txt` |
| Consultas de diccionario e integridad (solo SELECT) | Cloud | 17 objetos VALID; 23 restricciones validadas; 0 huérfanos, 0 duplicados, 0 negativos | `oracle-cloud-instancia.txt` |
| `scripts/test-crud.sh` | XE local | 10/10 | `prueba-crud-local-v2.txt` |
| `scripts/ui-e2e.js` con escrituras | XE local | 12/12; 0 registros de prueba restantes | `prueba-ui-e2e-local-v2.txt` |
| `SKIP_WRITES=1 scripts/test-security.sh` | Cloud | 26/26 | `prueba-seguridad-v2.txt` |
| Typecheck (backend y frontend), build del backend y `next build` | | OK; el build falla a propósito sin `BACKEND_URL` o con `http://` en Vercel | Ejecutados sobre el commit `9cc7990` |
| Verificación HTTP de Vercel y Render (sin credenciales) | Producción | Vercel 401 con Basic Auth; Render healthz 200 y rutas protegidas 401 | Esta página, «Estado del despliegue» |
| Primera entrega: `test:connection`, `test-crud.sh` (11), `ui-e2e.js`, recreación del esquema | XE local | OK | `prueba-conexion.txt`, `prueba-crud-api.txt`, `prueba-ui-e2e.txt`, `verificacion-esquema.txt` |

## Problemas encontrados y solución

| Problema | Causa | Solución |
|---|---|---|
| SQL*Plus pidió "Enter value for lantern" al cargar datos | `&` es carácter de sustitución en SQL*Plus | `SET DEFINE OFF` al inicio de `03_seed_data.sql` |
| Script de prueba comparaba "10" con "\t10" | SQL*Plus alinea números con tabuladores | Limpiar espacios con `tr -d '[:space:]'` |
| El selector de "Plataforma" coincidía con la categoría "Plataformas" | Las etiquetas envolvían el `<select>` y su texto accesible incluía las opciones | `label htmlFor` + `id` (mejora de accesibilidad) |
| Los errores del formulario seguían visibles después de corregir el campo | El estado de errores no se limpiaba | Limpiar el error del campo al editarlo |
| El primer deploy de Render quedó en *In progress* | `/api/healthz` consultaba Oracle | `healthz` sin Oracle; verificación de la conexión en segundo plano |
| Render solo informaba `NJS-040` | El alias del wallet reintenta 20 veces y oculta el error real | Diagnóstico por etapas; reveló la contraseña del wallet mal capturada |

## Pendientes reales

0. **Deploy del código de ventas y rentas** (Render primero, luego Vercel; ver «Próxima acción»). Mientras Render tenga el código anterior, **no editar productos** en el sitio publicado: el backend anterior escribe `STOCK` sin `STOCK_TOTAL`.

1. **Verificación con sesión iniciada en el sitio publicado.** Abrir https://database-nexux-games-lis.vercel.app con las credenciales de producción y confirmar el diseño actual y el indicador «Oracle conectado». Desde la terminal solo se verificó sin credenciales.
2. **Hallazgo menor:** el error `NJS-530` (DNS) no se traduce a 503; la API responde un error genérico. No afecta al funcionamiento normal; corregirlo requiere un nuevo deploy.
3. **Recomendado:** cambiar la contraseña de ADMIN en OCI, porque se compartió en un chat.

## Próxima acción

1. Publicar ventas y rentas sin cortes (lo hace el usuario): commit 1 con `backend/`, `database/`, `scripts/` y `docs/` → push → Render *Manual Deploy* → comprobar `/api/healthz`; después commit 2 con `frontend/` → push (Vercel publica solo).
2. Ensayar la demostración: abrir la aplicación un minuto antes (arranque en frío de Render) y seguir el capítulo 10 del manual (funcionamiento) y el 13 (ejecución local).
