# Progreso de NEXUS GAMES

**Última actualización:** 2026-12-09, ~10:20 (CST)
**Fase actual:** listo para entrega (código, pruebas y manual completos).

## Requisitos de la rúbrica

| Requisito | Peso | Estado | Evidencia |
|---|---:|---|---|
| Esquema correcto | 25% | **IMPLEMENTADO Y PROBADO** | `database/01..03`, `docs/evidencias/verificacion-esquema.txt` |
| Conexión con una tabla | 50% | **IMPLEMENTADO Y PROBADO** | `docs/evidencias/prueba-conexion.txt`, `health.json`, captura 02 |
| Insertar registro | 8.3% | **IMPLEMENTADO Y PROBADO** | `prueba-crud-api.txt` §2, `prueba-ui-e2e.txt`, capturas 04–05 |
| Modificar registro | 8.3% | **IMPLEMENTADO Y PROBADO** | `prueba-crud-api.txt` §3, capturas 07–08 |
| Borrar registro | 8.3% | **IMPLEMENTADO Y PROBADO** | `prueba-crud-api.txt` §5, capturas 10–11 |
| Consultar (SELECT) | extra | **IMPLEMENTADO Y PROBADO** | `prueba-crud-api.txt` §1, captura 09 (búsqueda) |
| Manual | obligatorio | **IMPLEMENTADO** · portada con datos definitivos | `docs/manual/MANUAL.md` (+ PDF) |

## Otros entregables

| Elemento | Estado |
|---|---|
| Interfaz web (dashboard, productos, modales, mensajes) | IMPLEMENTADO Y PROBADO (prueba UI con navegador headless) |
| Validaciones frontend/backend/Oracle | IMPLEMENTADO Y PROBADO |
| Diseño responsive | IMPLEMENTADO Y PROBADO (captura 12, 390 px) |
| Oracle Cloud (Autonomous DB) | CONEXIÓN PROBADA (2026-12-09): `npm run test:cloud` conectó por mTLS en modo Thin a ADB `NEXUSGAMES` (Oracle 23.26.4.1.0, que es 26ai) como ADMIN; `SELECT 1 FROM DUAL` correcto (evidencia: `docs/evidencias/prueba-conexion-cloud.txt`). CRUD PROBADO EN LA NUBE (2026-12-09). **Catálogo de videojuegos reales aplicado** con `npm run cloud:catalog -- --apply` (`database/05_catalogo_real.sql`): 10 UPDATE que conservan los IDs 1–10 y 8 INSERT (IDs 14–21), en una transacción y sin DELETE, DROP, TRUNCATE ni cambios de estructura. Resultado: 18 productos, 0 SKUs `NX-`, 0 duplicados y 18/18 relaciones válidas. Categorías y plataformas sin cambios; 23/23 restricciones habilitadas. La segunda ejecución afectó 0 filas (idempotente). La API devuelve los juegos reales y la búsqueda funciona. `test-crud.sh` en la nube pasó 13/13. Evidencias: `catalogo-real-cloud.txt` y `prueba-crud-cloud.txt`. El XE local conserva el catálogo ficticio, intacto a propósito. PENDIENTE: capturas del manual y despliegue público |
| Preparación para producción (seguridad) | LISTO PARA DESPLEGAR, sin desplegar (2026-12-09): Basic Auth en todo el frontend (`src/proxy.ts`); clave `x-api-key` entre Vercel y Render, exigida por Express en todas las rutas salvo `/api/healthz`; límite de peticiones (120/min general, 30/min escrituras). En la nube, la API no arranca sin `API_KEY`. El build del frontend falla sin `BACKEND_URL`. Node 24 fijado; `render.yaml` sin secretos; guía en `docs/DEPLOY.md`. Pruebas con Node 24: `test-security.sh` 29/29 y `test-crud.sh` en la nube 13/13 (evidencias `prueba-seguridad.txt` y `prueba-crud-cloud.txt`) |
| Health check y diagnóstico (Render) | CORREGIDO, sin desplegar (2026-12-09). El primer deploy quedó en *In progress* porque `/api/healthz` consultaba Oracle y desde Render la conexión no se completa (en Thin, "Pool creado" no prueba la conexión). Ahora `/api/healthz` responde 200 sin Oracle; el arranque verifica la conexión en segundo plano y registra el código de error sin secretos; `queueTimeout` es de 15 s; Oracle no disponible devuelve 503. Probado con Oracle inalcanzable: healthz 200 en ~2 ms; /health 401 sin clave y 503 con clave (15 s). Con Oracle real: "Conexion verificada como NEXUS_APP"; seguridad 26/26 (`SKIP_WRITES=1`); CRUD sin escrituras, datos sin cambios (`prueba-crud-lectura-cloud.txt`). PENDIENTE: revisar la ACL de la base en OCI |
| Diagnóstico Oracle por etapas | IMPLEMENTADO, sin desplegar (2026-12-09). Render informa `NJS-040`, que oculta el error real porque el alias reintenta 20 veces. `oracleDiagnostics.ts` separa 6 etapas (archivos, wallet, DNS, TCP, TLS/mTLS, Oracle) con tiempos máximos; se ejecuta solo si falla la conexión o con `DIAG_ORACLE=1` (cualquier otro valor equivale a 0 y no impide arrancar); también con `npm run diag:oracle`. Probado: conexión correcta (6/6 OK) y 7 fallos simulados, cada uno detectado en su etapa (evidencia local `diagnostico-oracle.txt`, excluida de Git porque contiene huellas del wallet); sin fugas de secretos, hosts ni IPs; healthz 200 durante el diagnóstico; seguridad 26/26; CRUD sin escrituras, datos sin cambios. PENDIENTE: desplegar y leer el resultado `[diag]` en Render |
| Despliegue público | BACKEND DESPLEGADO en Render (verificado 2026-12-09 10:13: `/api/healthz` 200, `/api/products` y `/api/health` 401 sin clave; la conexión Render → Oracle la confirmó el usuario en el log tras corregir la contraseña del wallet). FRONTEND en Vercel: PENDIENTE de URL y verificación |
| Rediseño de la interfaz y manual v2 | IMPLEMENTADO Y PROBADO, sin commit ni deploy (2026-12-09). Tema oscuro, cabecera con estado verificado por `/api/health` (5 estados, nunca "conectado" sin verificar), Inicio, Catálogo (búsqueda, filtros, orden, cuadrícula/tabla, portadas generadas sin cambiar el esquema), página Arquitectura con datos en vivo; mismos contratos de API. Pruebas con Node 24: UI e2e contra Oracle Cloud en solo lectura 9/9 con datos sin cambios (`prueba-ui-e2e-cloud.txt`); UI e2e con escrituras contra XE local 12/12, 0 registros de prueba restantes (`prueba-ui-e2e-local-v2.txt`); `test-crud.sh` local 10/10 (`prueba-crud-local-v2.txt`); seguridad 26/26 con `SKIP_WRITES=1` (`prueba-seguridad-v2.txt`); typecheck backend y frontend OK; `next build` OK y falla sin `BACKEND_URL`; estados API caída / Oracle caído comprobados. Manual reescrito con 18 secciones y figuras v2 (`docs/screenshots/v2/`); PDF regenerado (57 páginas). `Sidebar.tsx` quedó sin uso (no se borró) |
| Proveedores, almacenes, movimientos | PENDIENTE (P2) |

## Pruebas ejecutadas (todas con resultado real)

> Lista de la primera entrega (Oracle XE local). Las pruebas posteriores, en la nube y del rediseño, están en las filas de arriba y en el capítulo 14 del manual.

1. `npm run test:connection`: conexión directa y SELECT a PRODUCTOS → OK.
2. `scripts/test-crud.sh`: 11 verificaciones por API y comprobación directa en SQL*Plus → TODAS OK.
3. `scripts/ui-e2e.js`: CRUD desde la interfaz con Playwright y verificación en Oracle → TODAS OK.
4. Recreación del esquema desde cero (`reset_schema.sql` + 01–03) → OK.
5. `tsc --noEmit` (backend) y `next build` (frontend) → sin errores.

## Problemas encontrados y solución

| Problema | Causa | Solución |
|---|---|---|
| SQL*Plus pidió "Enter value for lantern" al cargar datos | `&` es carácter de sustitución en SQL*Plus | `SET DEFINE OFF` al inicio de `03_seed_data.sql` |
| Script de prueba comparaba "10" con "\t10" | SQL*Plus alinea números con tabuladores | Limpiar espacios con `tr -d '[:space:]'` |
| El selector de "Plataforma" coincidía con la categoría "Plataformas" | Las etiquetas envolvían el `<select>` y su texto accesible incluía las opciones | `label htmlFor` + `id` (mejora de accesibilidad) |
| Los errores del formulario seguían visibles después de corregir el campo | El estado de errores no se limpiaba | Limpiar el error del campo al editarlo |

## Próxima acción
1. Portada completada (TecNM Campus Saltillo; integrantes y grupo). Los videos son opcionales y no se incluirán.
2. Ensayar la demo con `docs/manual/MANUAL.md` §11 (Ejecución).
3. Hacer commit y push (lo hace el usuario).
