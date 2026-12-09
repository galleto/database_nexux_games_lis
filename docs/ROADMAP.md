# Roadmap

## Entrega Unidad 6 (2026-12-09), completado
- [x] P0 · Esquema Oracle (CATEGORIAS, PLATAFORMAS, PRODUCTOS) con PK, FK, UNIQUE, CHECK, NOT NULL
- [x] P0 · Conexión real Node.js ↔ Oracle (node-oracledb Thin, pool)
- [x] P0 · CRUD de PRODUCTOS (SELECT, INSERT, UPDATE, DELETE) probado
- [x] P0 · Manual técnico
- [x] P1 · Interfaz web (dashboard, catálogo, formularios, confirmaciones)
- [x] P1 · Validaciones y manejo de errores ORA
- [x] P1 · Pruebas automatizadas y evidencias

## Después de la entrega (P2)
- [x] Migrar a Oracle Autonomous Database 26ai (Always Free, `us-phoenix-1`) con usuario `NEXUS_APP` de privilegios mínimos
- [x] Catálogo de 18 videojuegos reales en la nube
- [x] Seguridad para producción: Basic Auth, `x-api-key`, límite de peticiones
- [x] Desplegar el backend en Render (wallet como Secret Files, health check `/api/healthz`)
- [x] Diagnóstico de conexión Oracle por etapas
- [x] Rediseño de la interfaz (tema oscuro, portadas generadas, página de arquitectura, estados verificados)
- [x] Desplegar el frontend en Vercel (https://database-nexux-games-lis.vercel.app)
- [x] Manual técnico definitivo con identidad visual Oracle (PDF de 66 páginas)
- [ ] CRUD de categorías y plataformas
- [ ] Proveedores y relación N:M PRODUCTO_PROVEEDOR
- [ ] Almacenes, INVENTARIO por almacén y MOVIMIENTOS con un procedimiento PL/SQL transaccional
- [ ] Autenticación y roles
