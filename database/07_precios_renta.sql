-- =====================================================================
-- NEXUS GAMES - Script 07: Precio de renta por dia del catalogo
-- Asigna un precio de renta demostrativo a los 18 videojuegos del
-- catalogo real (05_catalogo_real.sql): 5 % del precio de venta,
-- redondeado a pesos enteros. Ejemplo: 1599 -> 80 por dia.
--
-- * Solo toca filas sin precio de renta (PRECIO_RENTA_DIA IS NULL):
--   ejecutarlo dos veces no cambia nada.
-- * Identifica cada producto por su SKU exacto. Los productos que no
--   estan en la lista (por ejemplo, ID 31 / PC-SLP) no se modifican.
-- * No cambia PRECIO, STOCK, STOCK_TOTAL ni ninguna otra columna.
-- =====================================================================
SET DEFINE OFF

UPDATE PRODUCTOS
   SET PRECIO_RENTA_DIA = ROUND(PRECIO * 0.05)
 WHERE PRECIO_RENTA_DIA IS NULL
   AND SKU IN (
       'NS2-ZELDA-TOTK', 'PS5-ELDEN-RING', 'PC-MINECRAFT', 'PS5-CYBERPUNK-2077',
       'PC-RDR2', 'PS5-GOW-RAGNAROK', 'PC-HOLLOW-KNIGHT', 'PS5-RE4',
       'PC-BALDURS-GATE-3', 'XBX-FORZA-H5', 'PC-ELDEN-RING', 'NS2-CYBERPUNK-2077',
       'PS5-MINECRAFT', 'PS5-EA-FC-25', 'PC-CIVILIZATION-VII', 'NS2-MARIO-KART-WORLD',
       'NS2-DK-BANANZA', 'XBX-HALO-INFINITE');

COMMIT;
