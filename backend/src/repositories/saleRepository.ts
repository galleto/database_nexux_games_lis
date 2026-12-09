/**
 * Repositorio de VENTAS y DETALLE_VENTAS.
 *
 * Registrar una venta es UNA transaccion (withTransaction):
 *   1. INSERT del encabezado en VENTAS (con la clave unica de la operacion).
 *   2. Por cada producto, en orden de ID: UPDATE condicional del inventario
 *      (STOCK y STOCK_TOTAL disminuyen) que devuelve el precio vigente, e
 *      INSERT del renglon con ese precio (precio historico).
 *   3. UPDATE del total del encabezado = SUM(SUBTOTAL) de sus renglones.
 *   4. COMMIT. Cualquier error en cualquier paso: ROLLBACK de todo.
 * El precio nunca viene del navegador: lo lee Oracle al descontar la unidad.
 */
import oracledb from "oracledb";
import { withConnection, withTransaction } from "../config/db";
import type { SaleInput } from "../validation/operationSchemas";
import { byProductId, isUniqueViolation, takeUnits } from "./inventory";
import type { Page } from "./shared";

export interface SaleLine {
  idProducto: number;
  sku: string;
  nombre: string;
  plataforma: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface Sale {
  id: number;
  fecha: string;
  idCliente: number;
  cliente: string;
  unidades: number;
  total: number;
  detalle?: SaleLine[];
}

interface SaleRow {
  ID_VENTA: number;
  FECHA: string;
  ID_CLIENTE: number;
  CLIENTE: string;
  UNIDADES: number;
  TOTAL: number;
  TOTAL_FILAS?: number;
}

const SELECT_SALES = `
  SELECT V.ID_VENTA, TO_CHAR(V.FECHA_VENTA, 'YYYY-MM-DD"T"HH24:MI:SS') AS FECHA,
         V.ID_CLIENTE, C.NOMBRE AS CLIENTE, V.TOTAL,
         (SELECT NVL(SUM(D.CANTIDAD), 0) FROM DETALLE_VENTAS D WHERE D.ID_VENTA = V.ID_VENTA) AS UNIDADES`;

function toSale(r: SaleRow): Sale {
  return { id: r.ID_VENTA, fecha: r.FECHA, idCliente: r.ID_CLIENTE, cliente: r.CLIENTE, unidades: r.UNIDADES, total: r.TOTAL };
}

export async function findAll(opts: { q?: string; idCliente?: number; limit: number; offset: number }): Promise<Page<Sale>> {
  return withConnection(async (conn) => {
    const result = await conn.execute<SaleRow>(
      `${SELECT_SALES}, COUNT(*) OVER () AS TOTAL_FILAS
         FROM VENTAS V JOIN CLIENTES C ON C.ID_CLIENTE = V.ID_CLIENTE
        WHERE (:idCliente IS NULL OR V.ID_CLIENTE = :idCliente)
          AND (:q IS NULL OR UPPER(C.NOMBRE) LIKE '%' || UPPER(:q) || '%' OR TO_CHAR(V.ID_VENTA) = :q)
        ORDER BY V.ID_VENTA DESC
       OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY`,
      {
        q: { val: opts.q ?? null, type: oracledb.STRING },
        idCliente: { val: opts.idCliente ?? null, type: oracledb.NUMBER },
        offset: opts.offset,
        limit: opts.limit,
      },
    );
    const rows = result.rows ?? [];
    return { items: rows.map(toSale), total: rows[0]?.TOTAL_FILAS ?? 0, limit: opts.limit, offset: opts.offset };
  });
}

export async function findById(id: number): Promise<Sale | null> {
  return withConnection(async (conn) => {
    const h = await conn.execute<SaleRow>(
      `${SELECT_SALES} FROM VENTAS V JOIN CLIENTES C ON C.ID_CLIENTE = V.ID_CLIENTE WHERE V.ID_VENTA = :id`,
      { id },
    );
    const row = h.rows?.[0];
    if (!row) return null;
    const d = await conn.execute<{
      ID_PRODUCTO: number; SKU: string; NOMBRE: string; PLATAFORMA: string;
      CANTIDAD: number; PRECIO_UNITARIO: number; SUBTOTAL: number;
    }>(
      `SELECT D.ID_PRODUCTO, P.SKU, P.NOMBRE, PL.NOMBRE AS PLATAFORMA,
              D.CANTIDAD, D.PRECIO_UNITARIO, D.SUBTOTAL
         FROM DETALLE_VENTAS D
         JOIN PRODUCTOS P    ON P.ID_PRODUCTO    = D.ID_PRODUCTO
         JOIN PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA
        WHERE D.ID_VENTA = :id
        ORDER BY P.NOMBRE`,
      { id },
    );
    return {
      ...toSale(row),
      detalle: (d.rows ?? []).map((x) => ({
        idProducto: x.ID_PRODUCTO,
        sku: x.SKU,
        nombre: x.NOMBRE,
        plataforma: x.PLATAFORMA,
        cantidad: x.CANTIDAD,
        precioUnitario: x.PRECIO_UNITARIO,
        subtotal: x.SUBTOTAL,
      })),
    };
  });
}

async function idByKey(conn: oracledb.Connection, clave: string): Promise<number | undefined> {
  const r = await conn.execute<{ ID_VENTA: number }>(`SELECT ID_VENTA FROM VENTAS WHERE CLAVE_OPERACION = :clave`, { clave });
  return r.rows?.[0]?.ID_VENTA;
}

/**
 * Registra la venta. Si la misma claveOperacion ya existe (doble clic o
 * reintento de red), no se repite: se devuelve la venta original con repetida=true.
 */
export async function create(input: SaleInput): Promise<{ sale: Sale; repetida: boolean }> {
  let result: { id: number; repetida: boolean };
  try {
    result = await withTransaction(async (conn) => {
      const previous = await idByKey(conn, input.claveOperacion);
      if (previous) return { id: previous, repetida: true };

      const header = await conn.execute(
        `INSERT INTO VENTAS (ID_CLIENTE, CLAVE_OPERACION)
         VALUES (:idCliente, :clave)
         RETURNING ID_VENTA INTO :id`,
        { idCliente: input.idCliente, clave: input.claveOperacion, id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      const idVenta = (header.outBinds as { id: number[] }).id[0];

      for (const item of byProductId(input.items)) {
        const precio = await takeUnits(conn, "venta", item);
        await conn.execute(
          `INSERT INTO DETALLE_VENTAS (ID_VENTA, ID_PRODUCTO, CANTIDAD, PRECIO_UNITARIO)
           VALUES (:idVenta, :idProducto, :cantidad, :precio)`,
          { idVenta, idProducto: item.idProducto, cantidad: item.cantidad, precio },
        );
      }

      await conn.execute(
        `UPDATE VENTAS
            SET TOTAL = (SELECT SUM(SUBTOTAL) FROM DETALLE_VENTAS WHERE ID_VENTA = :idVenta)
          WHERE ID_VENTA = :idVenta`,
        { idVenta },
      );
      return { id: idVenta, repetida: false };
    });
  } catch (err) {
    // Dos envios simultaneos con la misma clave: el segundo espera al primero
    // y recibe ORA-00001; su transaccion ya se revirtio. Se devuelve la original.
    if (!isUniqueViolation(err, "UQ_VENTAS_CLAVE")) throw err;
    const id = await withConnection((conn) => idByKey(conn, input.claveOperacion));
    if (!id) throw err;
    result = { id, repetida: true };
  }
  return { sale: (await findById(result.id)) as Sale, repetida: result.repetida };
}
