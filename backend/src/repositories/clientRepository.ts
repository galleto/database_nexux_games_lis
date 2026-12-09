/**
 * Repositorio de CLIENTES. Consultas con variables de enlace.
 * Un cliente con ventas o rentas no se puede eliminar: lo impiden las claves
 * foraneas FK_VENTAS_CLIENTE y FK_RENTAS_CLIENTE (ORA-02292 -> 409).
 */
import oracledb from "oracledb";
import { withConnection } from "../config/db";
import type { ClientInput } from "../validation/operationSchemas";
import type { Page } from "./shared";

export interface Client {
  id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  fechaRegistro: string;
  ventas: number;
  rentas: number;
  rentasActivas: number;
}

interface ClientRow {
  ID_CLIENTE: number;
  NOMBRE: string;
  TELEFONO: string;
  EMAIL: string | null;
  FECHA_REGISTRO: string;
  VENTAS: number;
  RENTAS: number;
  RENTAS_ACTIVAS: number;
  TOTAL_FILAS?: number;
}

const SELECT_CLIENTS = `
  SELECT C.ID_CLIENTE, C.NOMBRE, C.TELEFONO, C.EMAIL,
         TO_CHAR(C.FECHA_REGISTRO, 'YYYY-MM-DD"T"HH24:MI:SS') AS FECHA_REGISTRO,
         (SELECT COUNT(*) FROM VENTAS V WHERE V.ID_CLIENTE = C.ID_CLIENTE) AS VENTAS,
         (SELECT COUNT(*) FROM RENTAS R WHERE R.ID_CLIENTE = C.ID_CLIENTE) AS RENTAS,
         (SELECT COUNT(*) FROM RENTAS R
           WHERE R.ID_CLIENTE = C.ID_CLIENTE AND R.ESTADO = 'ACTIVA')    AS RENTAS_ACTIVAS`;

function toClient(r: ClientRow): Client {
  return {
    id: r.ID_CLIENTE,
    nombre: r.NOMBRE,
    telefono: r.TELEFONO,
    email: r.EMAIL,
    fechaRegistro: r.FECHA_REGISTRO,
    ventas: r.VENTAS,
    rentas: r.RENTAS,
    rentasActivas: r.RENTAS_ACTIVAS,
  };
}

/** SELECT paginado; busca por nombre, telefono o correo. */
export async function findAll(opts: { q?: string; limit: number; offset: number }): Promise<Page<Client>> {
  return withConnection(async (conn) => {
    const result = await conn.execute<ClientRow>(
      `${SELECT_CLIENTS}, COUNT(*) OVER () AS TOTAL_FILAS
         FROM CLIENTES C
        WHERE :q IS NULL
           OR UPPER(C.NOMBRE) LIKE '%' || UPPER(:q) || '%'
           OR C.TELEFONO LIKE '%' || :q || '%'
           OR C.EMAIL LIKE '%' || LOWER(:q) || '%'
        ORDER BY C.NOMBRE, C.ID_CLIENTE
       OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY`,
      { q: { val: opts.q ?? null, type: oracledb.STRING }, offset: opts.offset, limit: opts.limit },
    );
    const rows = result.rows ?? [];
    return { items: rows.map(toClient), total: rows[0]?.TOTAL_FILAS ?? 0, limit: opts.limit, offset: opts.offset };
  });
}

export async function findById(id: number): Promise<Client | null> {
  return withConnection(async (conn) => {
    const result = await conn.execute<ClientRow>(`${SELECT_CLIENTS} FROM CLIENTES C WHERE C.ID_CLIENTE = :id`, { id });
    const row = result.rows?.[0];
    return row ? toClient(row) : null;
  });
}

/** INSERT: el ID lo asigna SEQ_CLIENTES mediante TRG_CLIENTES_ID. */
export async function create(data: ClientInput): Promise<Client> {
  const id = await withConnection(async (conn) => {
    const result = await conn.execute(
      `INSERT INTO CLIENTES (NOMBRE, TELEFONO, EMAIL)
       VALUES (:nombre, :telefono, :email)
       RETURNING ID_CLIENTE INTO :id`,
      {
        nombre: data.nombre,
        telefono: data.telefono,
        email: { val: data.email, type: oracledb.STRING },
        id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
      { autoCommit: true },
    );
    return (result.outBinds as { id: number[] }).id[0];
  });
  return (await findById(id)) as Client;
}

export async function update(id: number, data: ClientInput): Promise<Client | null> {
  const affected = await withConnection(async (conn) => {
    const result = await conn.execute(
      `UPDATE CLIENTES SET NOMBRE = :nombre, TELEFONO = :telefono, EMAIL = :email
        WHERE ID_CLIENTE = :id`,
      { nombre: data.nombre, telefono: data.telefono, email: { val: data.email, type: oracledb.STRING }, id },
      { autoCommit: true },
    );
    return result.rowsAffected ?? 0;
  });
  return affected === 0 ? null : findById(id);
}

export async function remove(id: number): Promise<boolean> {
  return withConnection(async (conn) => {
    const result = await conn.execute(`DELETE FROM CLIENTES WHERE ID_CLIENTE = :id`, { id }, { autoCommit: true });
    return (result.rowsAffected ?? 0) > 0;
  });
}
