/**
 * Movimientos de inventario dentro de una transaccion abierta.
 *
 * Descuento atomico: un solo UPDATE con la condicion STOCK >= :cantidad.
 * Si otra sesion tiene bloqueada la fila (porque vende o renta el mismo
 * producto), Oracle espera a que confirme o revierta y vuelve a evaluar la
 * condicion con el valor ya confirmado. Si ya no alcanzan las unidades, el
 * UPDATE afecta 0 filas: se informa el motivo y la transaccion completa se
 * revierte. Nunca se lee primero y se escribe despues sin proteccion.
 *
 * Los productos se procesan en orden ascendente de ID para que dos
 * operaciones con los mismos productos bloqueen las filas en el mismo orden
 * y no se produzca un interbloqueo.
 */
import oracledb from "oracledb";
import { HttpError } from "../middleware/errorHandler";

export interface Item {
  idProducto: number;
  cantidad: number;
}

export function byProductId<T extends Item>(items: T[]): T[] {
  return [...items].sort((a, b) => a.idProducto - b.idProducto);
}

type Kind = "venta" | "renta";

/**
 * Descuenta unidades y devuelve el precio vigente leido en la misma sentencia.
 * - venta: STOCK y STOCK_TOTAL disminuyen; devuelve PRECIO.
 * - renta: solo STOCK disminuye; exige PRECIO_RENTA_DIA y lo devuelve.
 */
export async function takeUnits(conn: oracledb.Connection, kind: Kind, item: Item): Promise<number> {
  const sql =
    kind === "venta"
      ? `UPDATE PRODUCTOS
            SET STOCK = STOCK - :cantidad, STOCK_TOTAL = STOCK_TOTAL - :cantidad
          WHERE ID_PRODUCTO = :idProducto AND STOCK >= :cantidad
          RETURNING PRECIO INTO :precio`
      : `UPDATE PRODUCTOS
            SET STOCK = STOCK - :cantidad
          WHERE ID_PRODUCTO = :idProducto AND STOCK >= :cantidad
            AND PRECIO_RENTA_DIA IS NOT NULL
          RETURNING PRECIO_RENTA_DIA INTO :precio`;
  const result = await conn.execute(sql, {
    cantidad: item.cantidad,
    idProducto: item.idProducto,
    precio: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
  });
  if (result.rowsAffected !== 1) await explainRejection(conn, kind, item);
  return (result.outBinds as { precio: number[] }).precio[0];
}

/** Devuelve unidades al disponible (devolucion o cancelacion de renta). */
export async function returnUnits(conn: oracledb.Connection, item: Item): Promise<void> {
  // CK_PRODUCTOS_DISPONIBLE (STOCK <= STOCK_TOTAL) impide devolver de mas.
  await conn.execute(`UPDATE PRODUCTOS SET STOCK = STOCK + :cantidad WHERE ID_PRODUCTO = :idProducto`, {
    cantidad: item.cantidad,
    idProducto: item.idProducto,
  });
}

/** El UPDATE condicional no afecto filas: averigua por que (dentro de la misma transaccion). */
async function explainRejection(conn: oracledb.Connection, kind: Kind, item: Item): Promise<never> {
  const r = await conn.execute<{ NOMBRE: string; STOCK: number; PRECIO_RENTA_DIA: number | null }>(
    `SELECT NOMBRE, STOCK, PRECIO_RENTA_DIA FROM PRODUCTOS WHERE ID_PRODUCTO = :id`,
    { id: item.idProducto },
  );
  const p = r.rows?.[0];
  if (!p) throw new HttpError(404, `El producto ${item.idProducto} no existe`);
  if (kind === "renta" && p.PRECIO_RENTA_DIA === null) {
    throw new HttpError(400, `"${p.NOMBRE}" no está disponible para renta (no tiene precio por día)`);
  }
  const quedan = p.STOCK === 0 ? "No quedan unidades disponibles" : `Solo ${p.STOCK === 1 ? "queda 1 unidad disponible" : `quedan ${p.STOCK} unidades disponibles`}`;
  throw new HttpError(409, `${quedan} de "${p.NOMBRE}" (solicitadas: ${item.cantidad})`, [
    { idProducto: item.idProducto, disponible: p.STOCK, solicitado: item.cantidad },
  ]);
}

/** ORA-00001 sobre una restriccion concreta (p. ej. la clave de operacion repetida). */
export function isUniqueViolation(err: unknown, constraint: string): boolean {
  const e = err as { errorNum?: number; message?: string };
  return e.errorNum === 1 && String(e.message ?? "").includes(`.${constraint})`);
}
