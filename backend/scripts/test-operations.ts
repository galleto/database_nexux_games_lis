/**
 * Prueba de punta a punta de clientes, ventas, rentas y devoluciones.
 *
 * 1) Ejecuta cada operacion por la API REST.
 * 2) Verifica el resultado DIRECTAMENTE en Oracle con una conexion propia
 *    como NEXUS_APP (no usa la API), incluido el inventario antes y despues.
 *
 * Uso:
 *   API=http://localhost:4200/api npx tsx scripts/test-operations.ts            (base local, variables DB_*)
 *   DB_ENV=cloud API=http://localhost:4300/api npx tsx scripts/test-operations.ts (Oracle Cloud)
 *   ALLOW_BACKDATE=1: ademas prueba el recargo por atraso adelantando la fecha
 *   de una renta de prueba con SQL directo (solo en bases de prueba).
 *
 * Registros de prueba: productos con SKU "NX-TEST-<hora>-n" y clientes
 * "PRUEBA AUTOMATIZADA <hora>". Al terminar (tambien si falla) se borran
 * SOLO esos registros y las ventas y rentas que esta prueba registro, por ID.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Connection } from "oracledb";

const API = process.env.API ?? "http://localhost:4000/api";
const CLOUD = process.env.DB_ENV === "cloud";
const TAG = new Date().toISOString().slice(11, 19).replace(/:/g, "");

function apiKey(): string | undefined {
  if (process.env.API_KEY) return process.env.API_KEY;
  const f = path.resolve(__dirname, "..", ".env.cloud");
  if (CLOUD && fs.existsSync(f)) {
    const line = fs.readFileSync(f, "utf8").split("\n").find((l) => l.startsWith("API_KEY="));
    return line?.slice(8).trim().replace(/^'|'$/g, "");
  }
  return undefined;
}
const KEY = apiKey();

let db: Connection;
let passed = 0;
const created = { clients: [] as number[], products: [] as number[], sales: [] as number[], rentals: [] as number[] };

function ok(msg: string) {
  passed++;
  console.log(`  [OK] ${msg}`);
}
function check(cond: unknown, msg: string, extra?: unknown): asserts cond {
  if (!cond) {
    console.log(`  [FALLO] ${msg}${extra === undefined ? "" : ` -> ${JSON.stringify(extra)}`}`);
    throw new Error(`Fallo: ${msg}`);
  }
  ok(msg);
}

type Res = { status: number; body: any };
async function call(method: string, url: string, body?: unknown): Promise<Res> {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(KEY ? { "x-api-key": KEY } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** SELECT directo en Oracle (verificador independiente de la API). */
async function q<T = any>(sql: string, binds: Record<string, unknown> = {}): Promise<T[]> {
  const r = await db.execute<T>(sql, binds);
  return r.rows ?? [];
}
async function stock(id: number): Promise<{ STOCK: number; STOCK_TOTAL: number }> {
  return (await q(`SELECT STOCK, STOCK_TOTAL FROM PRODUCTOS WHERE ID_PRODUCTO = :id`, { id }))[0];
}
async function count(table: "VENTAS" | "RENTAS"): Promise<number> {
  return (await q<{ N: number }>(`SELECT COUNT(*) AS N FROM ${table}`))[0].N;
}
const uuid = () => crypto.randomUUID();

async function connectVerifier(): Promise<Connection> {
  if (CLOUD) {
    const { connectAsAppUser } = await import("./lib/cloud-session");
    return (await connectAsAppUser()).conn;
  }
  const { connectionOptions } = await import("../src/config/db");
  const { default: oracledb } = await import("oracledb");
  const conn = await oracledb.getConnection(connectionOptions());
  const r = await conn.execute<{ U: string }>("SELECT USER AS U FROM DUAL", [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
  if (r.rows?.[0]?.U !== "NEXUS_APP") throw new Error("El verificador debe conectarse como NEXUS_APP");
  return conn;
}

async function main() {
  const { default: oracledb } = await import("oracledb");
  oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
  db = await connectVerifier();
  const where = CLOUD ? "Oracle Cloud" : "Oracle local";
  console.log(`Prueba de ventas y rentas | API ${API} | verificacion directa en ${where} como NEXUS_APP | etiqueta ${TAG}\n`);

  // ---------------------------------------------------------------- clientes
  console.log("1. Clientes");
  const phone = (n: number) => `99${TAG}${String(n).padStart(2, "0")}`.slice(0, 10);
  let r = await call("POST", "/clients", { nombre: `PRUEBA AUTOMATIZADA ${TAG}`, telefono: phone(1), email: `prueba.${TAG}@test.invalid` });
  check(r.status === 201 && r.body.id, "Alta de cliente (POST /clients) -> 201", r);
  const c1 = r.body.id as number;
  created.clients.push(c1);
  let rows = await q(`SELECT NOMBRE, TELEFONO, EMAIL FROM CLIENTES WHERE ID_CLIENTE = :id`, { id: c1 });
  check(rows.length === 1 && rows[0].TELEFONO === phone(1), "Oracle: el cliente existe en CLIENTES con su telefono");

  r = await call("POST", "/clients", { nombre: "X", telefono: "12-34" });
  check(r.status === 400, "Cliente con nombre corto y telefono invalido -> 400", r.status);
  r = await call("POST", "/clients", { nombre: `PRUEBA AUTOMATIZADA ${TAG} B`, telefono: phone(1) });
  check(r.status === 409, "Telefono duplicado -> 409 (UQ_CLIENTES_TELEFONO)", r);

  r = await call("PUT", `/clients/${c1}`, { nombre: `PRUEBA AUTOMATIZADA ${TAG} EDITADO`, telefono: phone(1), email: `editado.${TAG}@test.invalid` });
  check(r.status === 200, "Modificacion de cliente (PUT /clients/:id) -> 200", r);
  rows = await q(`SELECT NOMBRE, EMAIL FROM CLIENTES WHERE ID_CLIENTE = :id`, { id: c1 });
  check(rows[0].EMAIL === `editado.${TAG}@test.invalid` && rows[0].NOMBRE.endsWith("EDITADO"), "Oracle: nombre y correo modificados");

  r = await call("POST", "/clients", { nombre: `PRUEBA AUTOMATIZADA ${TAG} C`, telefono: phone(2) });
  const c2 = r.body.id as number;
  created.clients.push(c2);
  r = await call("DELETE", `/clients/${c2}`);
  check(r.status === 204, "Eliminacion de cliente sin operaciones -> 204", r.status);
  rows = await q(`SELECT 1 FROM CLIENTES WHERE ID_CLIENTE = :id`, { id: c2 });
  check(rows.length === 0, "Oracle: el cliente sin operaciones ya no existe");

  // --------------------------------------------------------------- productos
  console.log("\n2. Productos de prueba (unidades totales y precio de renta)");
  const mk = async (n: number, precio: number, renta: number | null, total: number) => {
    const res = await call("POST", "/products", {
      sku: `NX-TEST-${TAG}-${n}`, nombre: `Prueba ventas ${TAG} ${n}`, idCategoria: 1, idPlataforma: 1,
      precio, precioRentaDia: renta, stockTotal: total, stockMinimo: 0,
    });
    if (res.status !== 201) throw new Error(`No se pudo crear el producto de prueba ${n}: ${JSON.stringify(res)}`);
    created.products.push(res.body.id);
    return res.body.id as number;
  };
  const p1 = await mk(1, 500, 25, 5);
  const p2 = await mk(2, 300, 15, 3);
  const p3 = await mk(3, 200, 20, 1);
  const p4 = await mk(4, 100, null, 4);
  let s1 = await stock(p1);
  check(s1.STOCK === 5 && s1.STOCK_TOTAL === 5, "Oracle: producto nuevo con STOCK = STOCK_TOTAL = 5");

  // ------------------------------------------------------------------ ventas
  console.log("\n3. Ventas");
  const ventasAntes = await count("VENTAS");
  const keySale = uuid();
  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: keySale, items: [{ idProducto: p2, cantidad: 1 }, { idProducto: p1, cantidad: 2 }] });
  check(r.status === 201 && r.body.total === 1300, "Venta con 2 productos (2 x 500 + 1 x 300) -> 201, total 1300", r);
  const v1 = r.body.id as number;
  created.sales.push(v1);
  rows = await q(`SELECT V.TOTAL, (SELECT SUM(SUBTOTAL) FROM DETALLE_VENTAS D WHERE D.ID_VENTA = V.ID_VENTA) AS SUMA,
                         (SELECT COUNT(*) FROM DETALLE_VENTAS D WHERE D.ID_VENTA = V.ID_VENTA) AS RENGLONES
                    FROM VENTAS V WHERE V.ID_VENTA = :id`, { id: v1 });
  check(rows[0].TOTAL === 1300 && rows[0].SUMA === 1300 && rows[0].RENGLONES === 2, "Oracle: encabezado y 2 renglones; TOTAL = SUM(SUBTOTAL) = 1300");
  rows = await q(`SELECT PRECIO_UNITARIO FROM DETALLE_VENTAS WHERE ID_VENTA = :v AND ID_PRODUCTO = :p`, { v: v1, p: p1 });
  check(rows[0].PRECIO_UNITARIO === 500, "Oracle: el renglon guarda el precio historico (500)");
  s1 = await stock(p1);
  let s2 = await stock(p2);
  check(s1.STOCK === 3 && s1.STOCK_TOTAL === 3 && s2.STOCK === 2 && s2.STOCK_TOTAL === 2, "Inventario: venta descuenta disponible y total (5/5 -> 3/3; 3/3 -> 2/2)");

  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: keySale, items: [{ idProducto: p2, cantidad: 1 }, { idProducto: p1, cantidad: 2 }] });
  check(r.status === 200 && r.body.repetida === true && r.body.id === v1, "Misma claveOperacion otra vez -> 200 repetida, misma venta", r);
  check((await count("VENTAS")) === ventasAntes + 1 && (await stock(p1)).STOCK === 3, "Oracle: la solicitud duplicada no creo otra venta ni desconto inventario");

  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: uuid(), items: [{ idProducto: p2, cantidad: 5 }] });
  check(r.status === 409, "Venta sin inventario suficiente (5 de 2) -> 409", r);

  // Rollback: el producto 1 se descuenta primero (orden por ID) y luego falla el 2.
  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 1 }, { idProducto: p2, cantidad: 3 }] });
  s1 = await stock(p1);
  check(r.status === 409 && s1.STOCK === 3 && s1.STOCK_TOTAL === 3 && (await count("VENTAS")) === ventasAntes + 1,
    "Rollback: falla el 2.o renglon -> el descuento del 1.o se revierte y no queda encabezado", { status: r.status, s1 });

  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 0 }] });
  check(r.status === 400, "Cantidad 0 -> 400 (Zod)", r.status);
  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 1 }, { idProducto: p1, cantidad: 1 }] });
  check(r.status === 400, "Producto repetido en la misma venta -> 400", r.status);
  r = await call("POST", "/sales", { idCliente: 999999999, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 1 }] });
  check(r.status === 400 && (await stock(p1)).STOCK === 3, "Cliente inexistente -> 400 (FK_VENTAS_CLIENTE) e inventario intacto", r);
  r = await call("POST", "/sales", { idCliente: c1, claveOperacion: uuid(), items: [{ idProducto: 999999999, cantidad: 1 }] });
  check(r.status === 404, "Producto inexistente -> 404", r.status);
  r = await call("POST", "/sales", { idCliente: c1, items: [{ idProducto: p1, cantidad: 1 }] });
  check(r.status === 400, "Venta sin claveOperacion -> 400", r.status);
  r = await call("GET", `/sales/${v1}`);
  check(r.status === 200 && r.body.detalle.length === 2, "GET /sales/:id devuelve el comprobante con sus renglones");

  // ------------------------------------------------------------------ rentas
  console.log("\n4. Rentas");
  r = await call("POST", "/rentals", { idCliente: c1, dias: 3, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 2 }, { idProducto: p2, cantidad: 1 }] });
  check(r.status === 201 && r.body.total === 195 && r.body.estado === "ACTIVA", "Renta por 3 dias ((2 x 25 + 1 x 15) x 3) -> 201, total 195, ACTIVA", r);
  const r1 = r.body.id as number;
  created.rentals.push(r1);
  rows = await q(`SELECT D.ID_PRODUCTO, D.CANTIDAD, D.PRECIO_DIA, D.DIAS, D.SUBTOTAL, D.CANTIDAD_DEVUELTA
                    FROM DETALLE_RENTAS D WHERE D.ID_RENTA = :id ORDER BY D.ID_PRODUCTO`, { id: r1 });
  check(rows.length === 2 && rows[0].PRECIO_DIA === 25 && rows[0].DIAS === 3 && rows[0].SUBTOTAL === 150 && rows[1].SUBTOTAL === 45,
    "Oracle: cada renglon guarda cantidad, precio diario, dias cobrados y subtotal (150 y 45)");
  rows = await q(`SELECT TO_CHAR(FECHA_LIMITE - TRUNC(FECHA_RENTA)) AS D FROM RENTAS WHERE ID_RENTA = :id`, { id: r1 });
  check(rows[0].D === "3", "Oracle: FECHA_LIMITE = dia de inicio + 3 dias");
  s1 = await stock(p1);
  s2 = await stock(p2);
  check(s1.STOCK === 1 && s1.STOCK_TOTAL === 3 && s2.STOCK === 1 && s2.STOCK_TOTAL === 2, "Inventario: renta descuenta solo el disponible (3/3 -> 1/3; 2/2 -> 1/2)");

  r = await call("POST", "/rentals", { idCliente: c1, dias: 2, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 2 }] });
  check(r.status === 409, "Renta sin disponibilidad (2 de 1) -> 409", r);
  r = await call("POST", "/rentals", { idCliente: c1, dias: 2, claveOperacion: uuid(), items: [{ idProducto: p4, cantidad: 1 }] });
  check(r.status === 400 && (await stock(p4)).STOCK === 4, "Producto sin precio de renta -> 400 e inventario intacto", r);
  r = await call("POST", "/rentals", { idCliente: c1, dias: 31, claveOperacion: uuid(), items: [{ idProducto: p2, cantidad: 1 }] });
  check(r.status === 400, "Renta de 31 dias -> 400", r.status);

  // ------------------------------------------------------------ devoluciones
  console.log("\n5. Devoluciones y cancelaciones");
  r = await call("POST", `/rentals/${r1}/returns`, { items: [{ idProducto: p1, cantidad: 1 }] });
  check(r.status === 200 && r.body.rental.estado === "ACTIVA" && r.body.unidades === 1, "Devolucion parcial (1 de 2 unidades del producto 1) -> 200, sigue ACTIVA", r);
  rows = await q(`SELECT CANTIDAD_DEVUELTA FROM DETALLE_RENTAS WHERE ID_RENTA = :r AND ID_PRODUCTO = :p`, { r: r1, p: p1 });
  check(rows[0].CANTIDAD_DEVUELTA === 1 && (await stock(p1)).STOCK === 2, "Oracle: CANTIDAD_DEVUELTA = 1 y disponible del producto 1 vuelve a 2");
  r = await call("POST", `/rentals/${r1}/returns`, { items: [{ idProducto: p1, cantidad: 2 }] });
  check(r.status === 409 && (await stock(p1)).STOCK === 2, "Devolver mas de lo pendiente (2 de 1) -> 409 e inventario intacto", r);

  r = await call("POST", `/rentals/${r1}/returns`, {});
  check(r.status === 200 && r.body.rental.estado === "DEVUELTA" && r.body.unidades === 2, "Devolucion total del resto (sin items) -> DEVUELTA", r);
  rows = await q(`SELECT ESTADO, FECHA_CIERRE FROM RENTAS WHERE ID_RENTA = :id`, { id: r1 });
  s1 = await stock(p1);
  s2 = await stock(p2);
  check(rows[0].ESTADO === "DEVUELTA" && rows[0].FECHA_CIERRE && s1.STOCK === 3 && s1.STOCK_TOTAL === 3 && s2.STOCK === 2 && s2.STOCK_TOTAL === 2,
    "Oracle: renta DEVUELTA con fecha de cierre; disponible = total (3/3 y 2/2)");
  r = await call("POST", `/rentals/${r1}/returns`, {});
  check(r.status === 409 && (await stock(p1)).STOCK === 3, "Doble devolucion -> 409 y el inventario no cambia", r);
  r = await call("POST", `/rentals/${r1}/cancel`);
  check(r.status === 409, "Cancelar una renta ya devuelta -> 409", r);

  r = await call("POST", "/rentals", { idCliente: c1, dias: 2, claveOperacion: uuid(), items: [{ idProducto: p2, cantidad: 1 }] });
  const r2 = r.body.id as number;
  created.rentals.push(r2);
  check((await stock(p2)).STOCK === 1, "Renta 2 registrada: disponible del producto 2 baja a 1");
  r = await call("POST", `/rentals/${r2}/cancel`);
  check(r.status === 200 && r.body.estado === "CANCELADA" && (await stock(p2)).STOCK === 2, "Cancelacion valida -> CANCELADA y la unidad vuelve (1 -> 2)", r);
  r = await call("POST", `/rentals/${r2}/cancel`);
  check(r.status === 409, "Cancelar dos veces -> 409", r.status);
  r = await call("POST", `/rentals/${r2}/returns`, {});
  check(r.status === 409, "Devolver una renta cancelada -> 409", r.status);

  // ------------------------------------------- reglas sobre historial y totales
  console.log("\n6. Historial, edicion de unidades y bajas");
  r = await call("DELETE", `/clients/${c1}`);
  check(r.status === 409, "Eliminar cliente con ventas o rentas -> 409", r);
  r = await call("DELETE", `/products/${p1}`);
  check(r.status === 409, "Eliminar producto con ventas o rentas -> 409", r);

  r = await call("POST", "/rentals", { idCliente: c1, dias: 1, claveOperacion: uuid(), items: [{ idProducto: p1, cantidad: 2 }] });
  const r3 = r.body.id as number;
  created.rentals.push(r3);
  const base = { sku: `NX-TEST-${TAG}-1`, nombre: `Prueba ventas ${TAG} 1`, idCategoria: 1, idPlataforma: 1, precio: 500, precioRentaDia: 25, stockMinimo: 0 };
  r = await call("PUT", `/products/${p1}`, { ...base, stockTotal: 1 });
  check(r.status === 409 && (await stock(p1)).STOCK_TOTAL === 3, "Bajar el total (1) por debajo de lo rentado (2) -> 409 (CK_PRODUCTOS_STOCK)", r);
  r = await call("PUT", `/products/${p1}`, { ...base, stockTotal: 6 });
  s1 = await stock(p1);
  check(r.status === 200 && s1.STOCK_TOTAL === 6 && s1.STOCK === 4, "Compra de 3 unidades con 2 rentadas: total 3 -> 6 y disponible 1 -> 4", { s1 });

  if (process.env.ALLOW_BACKDATE === "1" && !CLOUD) {
    // Simula que la renta 3 (1 dia) empezo hace 4 dias: limite hace 3 dias -> 3 dias de atraso.
    await db.execute(`UPDATE RENTAS SET FECHA_RENTA = FECHA_RENTA - 4 WHERE ID_RENTA = :id`, { id: r3 }, { autoCommit: true });
    r = await call("POST", `/rentals/${r3}/returns`, {});
    check(r.status === 200 && r.body.diasAtraso === 3 && r.body.recargo === 150 && r.body.rental.recargo === 150,
      "Devolucion con 3 dias de atraso: recargo = 3 x 25 x 2 = 150", r.body);
  } else {
    r = await call("POST", `/rentals/${r3}/returns`, {});
    check(r.status === 200 && r.body.diasAtraso === 0 && r.body.recargo === 0, "Devolucion a tiempo: sin recargo", r.body);
  }

  // ----------------------------------------------------------- concurrencia
  console.log("\n7. Concurrencia: 8 solicitudes simultaneas por la ultima unidad");
  const before3 = await stock(p3);
  const attempts = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      i % 2 === 0
        ? call("POST", "/sales", { idCliente: c1, claveOperacion: uuid(), items: [{ idProducto: p3, cantidad: 1 }] })
        : call("POST", "/rentals", { idCliente: c1, dias: 1, claveOperacion: uuid(), items: [{ idProducto: p3, cantidad: 1 }] }),
    ),
  );
  for (const a of attempts) if (a.status === 201) (a.body.fechaLimite ? created.rentals : created.sales).push(a.body.id);
  const won = attempts.filter((a) => a.status === 201).length;
  const lost = attempts.filter((a) => a.status === 409).length;
  const after3 = await stock(p3);
  const lines = (await q<{ N: number }>(
    `SELECT (SELECT COUNT(*) FROM DETALLE_VENTAS WHERE ID_PRODUCTO = :p) + (SELECT COUNT(*) FROM DETALLE_RENTAS WHERE ID_PRODUCTO = :p) AS N FROM DUAL`,
    { p: p3 },
  ))[0].N;
  check(before3.STOCK === 1 && won === 1 && lost === 7 && after3.STOCK === 0 && lines === 1,
    `Solo 1 de 8 confirmada (${won} x 201, ${lost} x 409); disponible 1 -> 0; 1 renglon en Oracle`,
    { statuses: attempts.map((a) => a.status), after3, lines });

  // -------------------------------------------------------- consistencia
  console.log("\n8. Consistencia de totales, detalles e inventario");
  const ids = created.products.join(",");
  rows = await q(`SELECT COUNT(*) AS N FROM (
                    SELECT P.ID_PRODUCTO FROM PRODUCTOS P
                      LEFT JOIN DETALLE_RENTAS D ON D.ID_PRODUCTO = P.ID_PRODUCTO
                      LEFT JOIN RENTAS R ON R.ID_RENTA = D.ID_RENTA AND R.ESTADO = 'ACTIVA'
                     WHERE P.ID_PRODUCTO IN (${ids})
                     GROUP BY P.ID_PRODUCTO, P.STOCK_TOTAL, P.STOCK
                    HAVING P.STOCK_TOTAL - P.STOCK <> NVL(SUM(CASE WHEN R.ID_RENTA IS NOT NULL THEN D.CANTIDAD - D.CANTIDAD_DEVUELTA END), 0))`);
  check(rows[0].N === 0, "Invariante: STOCK_TOTAL - STOCK = unidades pendientes en rentas activas (0 descuadres)");
  rows = await q(`SELECT COUNT(*) AS N FROM VENTAS V
                   WHERE V.TOTAL <> (SELECT NVL(SUM(SUBTOTAL), 0) FROM DETALLE_VENTAS D WHERE D.ID_VENTA = V.ID_VENTA)`);
  check(rows[0].N === 0, "Todas las ventas: TOTAL = SUM(SUBTOTAL) de sus renglones (0 descuadres)");
  rows = await q(`SELECT COUNT(*) AS N FROM RENTAS R
                   WHERE R.TOTAL <> (SELECT NVL(SUM(SUBTOTAL), 0) FROM DETALLE_RENTAS D WHERE D.ID_RENTA = R.ID_RENTA)
                      OR EXISTS (SELECT 1 FROM DETALLE_RENTAS D WHERE D.ID_RENTA = R.ID_RENTA AND D.DIAS <> R.DIAS)
                      OR (R.ESTADO = 'DEVUELTA' AND EXISTS (SELECT 1 FROM DETALLE_RENTAS D
                            WHERE D.ID_RENTA = R.ID_RENTA AND D.CANTIDAD_DEVUELTA < D.CANTIDAD))`);
  check(rows[0].N === 0, "Todas las rentas: TOTAL = SUM(SUBTOTAL), dias iguales y DEVUELTA sin pendientes (0 descuadres)");
  rows = await q(`SELECT COUNT(*) AS N FROM PRODUCTOS WHERE STOCK < 0 OR STOCK_TOTAL < 0 OR STOCK > STOCK_TOTAL`);
  check(rows[0].N === 0, "Ningun producto con cantidades negativas ni disponible mayor que el total");

  // ------------------------------------------------------- listados y stats
  console.log("\n9. Listados, paginacion e indicadores");
  r = await call("GET", "/sales?limit=2");
  check(r.status === 200 && r.body.items.length <= 2 && r.body.total >= 1, "GET /sales?limit=2 -> pagina con total", { total: r.body.total });
  r = await call("GET", "/sales?limit=500");
  check(r.status === 400, "limit fuera de rango -> 400", r.status);
  r = await call("GET", "/rentals?estado=devuelta&q=" + encodeURIComponent(`PRUEBA AUTOMATIZADA ${TAG}`));
  check(r.status === 200 && r.body.items.every((x: any) => x.estado === "DEVUELTA") && r.body.total >= 2, "GET /rentals?estado=devuelta filtra por estado y cliente", { total: r.body.total });
  r = await call("GET", "/clients?q=" + encodeURIComponent(`PRUEBA AUTOMATIZADA ${TAG}`));
  check(r.status === 200 && r.body.items[0]?.ventas >= 1 && r.body.items[0]?.rentas >= 3, "GET /clients muestra ventas y rentas del cliente");
  const st = (await call("GET", "/stats")).body;
  const sql = (await q(`SELECT (SELECT COUNT(*) FROM VENTAS) AS V, (SELECT NVL(SUM(TOTAL),0) FROM VENTAS) AS IV,
                               (SELECT COUNT(*) FROM RENTAS WHERE ESTADO = 'ACTIVA') AS RA,
                               (SELECT NVL(SUM(TOTAL + RECARGO),0) FROM RENTAS WHERE ESTADO <> 'CANCELADA') AS IR,
                               (SELECT NVL(SUM(STOCK),0) FROM PRODUCTOS) AS U FROM DUAL`))[0];
  check(st.ventasRegistradas === sql.V && st.ingresosVentas === sql.IV && st.rentasActivas === sql.RA && st.ingresosRentas === sql.IR && st.totalUnidades === sql.U,
    "GET /stats coincide con las consultas directas (ventas, ingresos, rentas activas, unidades)", { st, sql });

  console.log(`\nResultado: ${passed} comprobaciones correctas.`);
}

/** Borra SOLO lo que esta prueba creo (por ID), en orden de dependencias. */
async function cleanup() {
  if (!db) return;
  const del = async (sql: string, list: number[]) => {
    if (!list.length) return 0;
    const r = await db.execute(sql.replace(":ids", list.map((_, i) => `:i${i}`).join(",")), Object.fromEntries(list.map((v, i) => [`i${i}`, v])));
    return r.rowsAffected ?? 0;
  };
  try {
    const clientFilter = `AND ID_CLIENTE IN (SELECT ID_CLIENTE FROM CLIENTES WHERE NOMBRE LIKE 'PRUEBA AUTOMATIZADA %')`;
    const dv = await del(`DELETE FROM DETALLE_VENTAS WHERE ID_VENTA IN (SELECT ID_VENTA FROM VENTAS WHERE ID_VENTA IN (:ids) ${clientFilter})`, created.sales);
    const v = await del(`DELETE FROM VENTAS WHERE ID_VENTA IN (:ids) ${clientFilter}`, created.sales);
    const dr = await del(`DELETE FROM DETALLE_RENTAS WHERE ID_RENTA IN (SELECT ID_RENTA FROM RENTAS WHERE ID_RENTA IN (:ids) ${clientFilter})`, created.rentals);
    const rr = await del(`DELETE FROM RENTAS WHERE ID_RENTA IN (:ids) ${clientFilter}`, created.rentals);
    const p = await del(`DELETE FROM PRODUCTOS WHERE ID_PRODUCTO IN (:ids) AND SKU LIKE 'NX-TEST-%'`, created.products);
    const c = await del(`DELETE FROM CLIENTES WHERE ID_CLIENTE IN (:ids) AND NOMBRE LIKE 'PRUEBA AUTOMATIZADA %'`, created.clients);
    await db.commit();
    console.log(`Limpieza: ${v} ventas (${dv} renglones), ${rr} rentas (${dr} renglones), ${p} productos y ${c} clientes de prueba borrados.`);
    const left = (await q<{ N: number }>(`SELECT (SELECT COUNT(*) FROM PRODUCTOS WHERE SKU LIKE 'NX-TEST-%')
                                               + (SELECT COUNT(*) FROM CLIENTES WHERE NOMBRE LIKE 'PRUEBA AUTOMATIZADA %') AS N FROM DUAL`))[0].N;
    console.log(`Registros de prueba restantes en Oracle: ${left}`);
  } catch (err) {
    await db.rollback().catch(() => undefined);
    console.error("Error en la limpieza:", (err as Error).message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}

main()
  .catch((err) => {
    console.error(`\n${(err as Error).message}`);
    process.exitCode = 1;
  })
  .finally(cleanup);
