/**
 * Repositorio de RENTAS y DETALLE_RENTAS.
 *
 * Reglas:
 * - Una renta de N dias cobra N dias naturales desde el dia de inicio
 *   (incluido). FECHA_LIMITE = TRUNC(FECHA_RENTA) + N (columna virtual):
 *   devolver ese dia o antes no genera recargo; cada dia natural de retraso
 *   se cobra al precio diario historico del renglon.
 * - Rentar solo descuenta STOCK (disponible); STOCK_TOTAL no cambia.
 * - Devolver suma las unidades devueltas a STOCK y a CANTIDAD_DEVUELTA.
 *   Se permiten devoluciones parciales por producto y cantidad.
 * - Estados: ACTIVA -> DEVUELTA (todas las unidades devueltas) o
 *   ACTIVA -> CANCELADA (solo si no se ha devuelto nada; regresan todas las
 *   unidades y la renta no cuenta como ingreso). Una renta DEVUELTA o
 *   CANCELADA ya no admite devoluciones ni cancelacion.
 * Cada operacion es una transaccion: encabezado, renglones e inventario se
 * confirman juntos o se revierten juntos.
 */
import oracledb from "oracledb";
import { withConnection, withTransaction } from "../config/db";
import { HttpError } from "../middleware/errorHandler";
import type { RentalInput, ReturnInput } from "../validation/operationSchemas";
import { byProductId, isUniqueViolation, returnUnits, takeUnits, type Item } from "./inventory";
import { LOCAL_NOW, type Page } from "./shared";

export type RentalStatus = "ACTIVA" | "DEVUELTA" | "CANCELADA";

export interface RentalLine {
  idProducto: number;
  sku: string;
  nombre: string;
  plataforma: string;
  cantidad: number;
  devueltas: number;
  pendientes: number;
  precioDia: number;
  dias: number;
  subtotal: number;
}

export interface Rental {
  id: number;
  fechaRenta: string;
  dias: number;
  fechaLimite: string;
  estado: RentalStatus;
  vencida: boolean;
  diasAtraso: number;
  idCliente: number;
  cliente: string;
  telefono: string;
  unidades: number;
  pendientes: number;
  total: number;
  recargo: number;
  fechaCierre: string | null;
  detalle?: RentalLine[];
}

interface RentalRow {
  ID_RENTA: number;
  FECHA_RENTA: string;
  DIAS: number;
  FECHA_LIMITE: string;
  ESTADO: RentalStatus;
  DIAS_ATRASO: number;
  ID_CLIENTE: number;
  CLIENTE: string;
  TELEFONO: string;
  UNIDADES: number;
  PENDIENTES: number;
  TOTAL: number;
  RECARGO: number;
  FECHA_CIERRE: string | null;
  TOTAL_FILAS?: number;
}

const ATRASO = `CASE WHEN R.ESTADO = 'ACTIVA' THEN GREATEST(0, TRUNC(${LOCAL_NOW}) - R.FECHA_LIMITE) ELSE 0 END`;

const SELECT_RENTALS = `
  SELECT R.ID_RENTA,
         TO_CHAR(R.FECHA_RENTA, 'YYYY-MM-DD"T"HH24:MI:SS')  AS FECHA_RENTA,
         R.DIAS, TO_CHAR(R.FECHA_LIMITE, 'YYYY-MM-DD')        AS FECHA_LIMITE,
         R.ESTADO, ${ATRASO}                                  AS DIAS_ATRASO,
         R.ID_CLIENTE, C.NOMBRE AS CLIENTE, C.TELEFONO,
         (SELECT NVL(SUM(D.CANTIDAD), 0) FROM DETALLE_RENTAS D WHERE D.ID_RENTA = R.ID_RENTA) AS UNIDADES,
         (SELECT NVL(SUM(D.CANTIDAD - D.CANTIDAD_DEVUELTA), 0)
            FROM DETALLE_RENTAS D WHERE D.ID_RENTA = R.ID_RENTA)                          AS PENDIENTES,
         R.TOTAL, R.RECARGO,
         TO_CHAR(R.FECHA_CIERRE, 'YYYY-MM-DD"T"HH24:MI:SS') AS FECHA_CIERRE`;

function toRental(r: RentalRow): Rental {
  return {
    id: r.ID_RENTA,
    fechaRenta: r.FECHA_RENTA,
    dias: r.DIAS,
    fechaLimite: r.FECHA_LIMITE,
    estado: r.ESTADO,
    vencida: r.ESTADO === "ACTIVA" && r.DIAS_ATRASO > 0,
    diasAtraso: r.DIAS_ATRASO,
    idCliente: r.ID_CLIENTE,
    cliente: r.CLIENTE,
    telefono: r.TELEFONO,
    unidades: r.UNIDADES,
    pendientes: r.ESTADO === "ACTIVA" ? r.PENDIENTES : 0,
    total: r.TOTAL,
    recargo: r.RECARGO,
    fechaCierre: r.FECHA_CIERRE,
  };
}

export type RentalFilter = RentalStatus | "VENCIDA";

export async function findAll(opts: {
  estado?: RentalFilter;
  q?: string;
  limit: number;
  offset: number;
}): Promise<Page<Rental>> {
  return withConnection(async (conn) => {
    const result = await conn.execute<RentalRow>(
      `${SELECT_RENTALS}, COUNT(*) OVER () AS TOTAL_FILAS
         FROM RENTAS R JOIN CLIENTES C ON C.ID_CLIENTE = R.ID_CLIENTE
        WHERE (:estado IS NULL
               OR (:estado = 'VENCIDA' AND R.ESTADO = 'ACTIVA' AND TRUNC(${LOCAL_NOW}) > R.FECHA_LIMITE)
               OR R.ESTADO = :estado)
          AND (:q IS NULL OR UPPER(C.NOMBRE) LIKE '%' || UPPER(:q) || '%'
               OR C.TELEFONO LIKE '%' || :q || '%' OR TO_CHAR(R.ID_RENTA) = :q)
        ORDER BY CASE R.ESTADO WHEN 'ACTIVA' THEN 0 ELSE 1 END, R.FECHA_LIMITE, R.ID_RENTA DESC
       OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY`,
      {
        estado: { val: opts.estado ?? null, type: oracledb.STRING },
        q: { val: opts.q ?? null, type: oracledb.STRING },
        offset: opts.offset,
        limit: opts.limit,
      },
    );
    const rows = result.rows ?? [];
    return { items: rows.map(toRental), total: rows[0]?.TOTAL_FILAS ?? 0, limit: opts.limit, offset: opts.offset };
  });
}

async function loadRental(conn: oracledb.Connection, id: number): Promise<Rental | null> {
  const h = await conn.execute<RentalRow>(
    `${SELECT_RENTALS} FROM RENTAS R JOIN CLIENTES C ON C.ID_CLIENTE = R.ID_CLIENTE WHERE R.ID_RENTA = :id`,
    { id },
  );
  const row = h.rows?.[0];
  if (!row) return null;
  const d = await conn.execute<{
    ID_PRODUCTO: number; SKU: string; NOMBRE: string; PLATAFORMA: string; CANTIDAD: number;
    CANTIDAD_DEVUELTA: number; PRECIO_DIA: number; DIAS: number; SUBTOTAL: number;
  }>(
    `SELECT D.ID_PRODUCTO, P.SKU, P.NOMBRE, PL.NOMBRE AS PLATAFORMA, D.CANTIDAD,
            D.CANTIDAD_DEVUELTA, D.PRECIO_DIA, D.DIAS, D.SUBTOTAL
       FROM DETALLE_RENTAS D
       JOIN PRODUCTOS P    ON P.ID_PRODUCTO    = D.ID_PRODUCTO
       JOIN PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA
      WHERE D.ID_RENTA = :id
      ORDER BY P.NOMBRE`,
    { id },
  );
  const rental = toRental(row);
  return {
    ...rental,
    detalle: (d.rows ?? []).map((x) => ({
      idProducto: x.ID_PRODUCTO,
      sku: x.SKU,
      nombre: x.NOMBRE,
      plataforma: x.PLATAFORMA,
      cantidad: x.CANTIDAD,
      devueltas: x.CANTIDAD_DEVUELTA,
      pendientes: rental.estado === "ACTIVA" ? x.CANTIDAD - x.CANTIDAD_DEVUELTA : 0,
      precioDia: x.PRECIO_DIA,
      dias: x.DIAS,
      subtotal: x.SUBTOTAL,
    })),
  };
}

export async function findById(id: number): Promise<Rental | null> {
  return withConnection((conn) => loadRental(conn, id));
}

async function idByKey(conn: oracledb.Connection, clave: string): Promise<number | undefined> {
  const r = await conn.execute<{ ID_RENTA: number }>(`SELECT ID_RENTA FROM RENTAS WHERE CLAVE_OPERACION = :clave`, { clave });
  return r.rows?.[0]?.ID_RENTA;
}

/**
 * Registra la renta: encabezado, renglones con precio diario y dias cobrados,
 * y descuento atomico del disponible. Clave repetida -> devuelve la original.
 */
export async function create(input: RentalInput): Promise<{ rental: Rental; repetida: boolean }> {
  let result: { id: number; repetida: boolean };
  try {
    result = await withTransaction(async (conn) => {
      const previous = await idByKey(conn, input.claveOperacion);
      if (previous) return { id: previous, repetida: true };

      const header = await conn.execute(
        `INSERT INTO RENTAS (ID_CLIENTE, CLAVE_OPERACION, DIAS)
         VALUES (:idCliente, :clave, :dias)
         RETURNING ID_RENTA INTO :id`,
        {
          idCliente: input.idCliente,
          clave: input.claveOperacion,
          dias: input.dias,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const idRenta = (header.outBinds as { id: number[] }).id[0];

      for (const item of byProductId(input.items)) {
        const precioDia = await takeUnits(conn, "renta", item);
        await conn.execute(
          `INSERT INTO DETALLE_RENTAS (ID_RENTA, ID_PRODUCTO, CANTIDAD, PRECIO_DIA, DIAS)
           VALUES (:idRenta, :idProducto, :cantidad, :precioDia, :dias)`,
          { idRenta, idProducto: item.idProducto, cantidad: item.cantidad, precioDia, dias: input.dias },
        );
      }

      await conn.execute(
        `UPDATE RENTAS
            SET TOTAL = (SELECT SUM(SUBTOTAL) FROM DETALLE_RENTAS WHERE ID_RENTA = :idRenta)
          WHERE ID_RENTA = :idRenta`,
        { idRenta },
      );
      return { id: idRenta, repetida: false };
    });
  } catch (err) {
    if (!isUniqueViolation(err, "UQ_RENTAS_CLAVE")) throw err;
    const id = await withConnection((conn) => idByKey(conn, input.claveOperacion));
    if (!id) throw err;
    result = { id, repetida: true };
  }
  return { rental: (await findById(result.id)) as Rental, repetida: result.repetida };
}

/**
 * Bloquea el encabezado de la renta (SELECT ... FOR UPDATE WAIT 5) para que
 * dos devoluciones o cancelaciones de la misma renta se ejecuten una tras
 * otra: la segunda ve el estado que dejo la primera.
 */
async function lockRental(conn: oracledb.Connection, id: number) {
  const r = await conn.execute<{ ESTADO: RentalStatus; DIAS_ATRASO: number }>(
    `SELECT ESTADO, GREATEST(0, TRUNC(${LOCAL_NOW}) - FECHA_LIMITE) AS DIAS_ATRASO
       FROM RENTAS WHERE ID_RENTA = :id
        FOR UPDATE WAIT 5`,
    { id },
  );
  const row = r.rows?.[0];
  if (!row) throw new HttpError(404, "Renta no encontrada");
  if (row.ESTADO === "DEVUELTA") throw new HttpError(409, "La renta ya fue devuelta por completo");
  if (row.ESTADO === "CANCELADA") throw new HttpError(409, "La renta está cancelada");
  const lines = await conn.execute<{ ID_PRODUCTO: number; PENDIENTES: number; DEVUELTAS: number; PRECIO_DIA: number }>(
    `SELECT ID_PRODUCTO, CANTIDAD - CANTIDAD_DEVUELTA AS PENDIENTES,
            CANTIDAD_DEVUELTA AS DEVUELTAS, PRECIO_DIA
       FROM DETALLE_RENTAS WHERE ID_RENTA = :id
      ORDER BY ID_PRODUCTO`,
    { id },
  );
  return { diasAtraso: row.DIAS_ATRASO, lines: lines.rows ?? [] };
}

export interface ReturnResult {
  rental: Rental;
  unidades: number;
  diasAtraso: number;
  recargo: number;
}

/** Devolucion total (sin items) o parcial (productos y cantidades indicados). */
export async function registerReturn(id: number, input: ReturnInput): Promise<ReturnResult> {
  const outcome = await withTransaction(async (conn) => {
    const { diasAtraso, lines } = await lockRental(conn, id);
    const pending = new Map(lines.map((l) => [l.ID_PRODUCTO, l]));

    const requested: Item[] = input.items
      ? input.items
      : lines.filter((l) => l.PENDIENTES > 0).map((l) => ({ idProducto: l.ID_PRODUCTO, cantidad: l.PENDIENTES }));

    let recargo = 0;
    let unidades = 0;
    for (const item of byProductId(requested)) {
      const line = pending.get(item.idProducto);
      if (!line) throw new HttpError(400, `El producto ${item.idProducto} no forma parte de la renta ${id}`);
      if (item.cantidad > line.PENDIENTES) {
        throw new HttpError(
          409,
          line.PENDIENTES === 0
            ? `Las unidades del producto ${item.idProducto} ya fueron devueltas`
            : `Del producto ${item.idProducto} solo quedan ${line.PENDIENTES} unidades por devolver`,
        );
      }
      // Condicion repetida en SQL: aunque cambiara el dato, nunca se devuelve de mas.
      const upd = await conn.execute(
        `UPDATE DETALLE_RENTAS
            SET CANTIDAD_DEVUELTA = CANTIDAD_DEVUELTA + :cantidad
          WHERE ID_RENTA = :id AND ID_PRODUCTO = :idProducto
            AND CANTIDAD - CANTIDAD_DEVUELTA >= :cantidad`,
        { cantidad: item.cantidad, id, idProducto: item.idProducto },
      );
      if (upd.rowsAffected !== 1) throw new HttpError(409, "La devolución ya fue registrada");
      await returnUnits(conn, item);
      recargo += diasAtraso * line.PRECIO_DIA * item.cantidad;
      unidades += item.cantidad;
    }

    // Cierra la renta cuando ya no quedan unidades pendientes.
    await conn.execute(
      `UPDATE RENTAS R
          SET RECARGO = RECARGO + :recargo,
              ESTADO = CASE WHEN (SELECT SUM(D.CANTIDAD - D.CANTIDAD_DEVUELTA)
                                    FROM DETALLE_RENTAS D WHERE D.ID_RENTA = R.ID_RENTA) = 0
                            THEN 'DEVUELTA' ELSE 'ACTIVA' END,
              FECHA_CIERRE = CASE WHEN (SELECT SUM(D.CANTIDAD - D.CANTIDAD_DEVUELTA)
                                          FROM DETALLE_RENTAS D WHERE D.ID_RENTA = R.ID_RENTA) = 0
                                  THEN ${LOCAL_NOW} END
        WHERE ID_RENTA = :id`,
      { recargo: Math.round(recargo * 100) / 100, id },
    );
    return { unidades, diasAtraso, recargo: Math.round(recargo * 100) / 100 };
  });
  return { ...outcome, rental: (await findById(id)) as Rental };
}

/** Cancela una renta activa sin devoluciones: regresan todas sus unidades. */
export async function cancel(id: number): Promise<Rental> {
  await withTransaction(async (conn) => {
    const { lines } = await lockRental(conn, id);
    if (lines.some((l) => l.DEVUELTAS > 0)) {
      throw new HttpError(409, "La renta ya tiene devoluciones registradas; registra la devolución del resto en lugar de cancelarla");
    }
    for (const l of lines) await returnUnits(conn, { idProducto: l.ID_PRODUCTO, cantidad: l.PENDIENTES });
    await conn.execute(
      `UPDATE RENTAS SET ESTADO = 'CANCELADA', FECHA_CIERRE = ${LOCAL_NOW}
        WHERE ID_RENTA = :id AND ESTADO = 'ACTIVA'`,
      { id },
    );
  });
  return (await findById(id)) as Rental;
}
