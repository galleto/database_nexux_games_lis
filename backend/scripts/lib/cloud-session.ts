/**
 * Conexion a Oracle Cloud SOLO como usuario de aplicacion. Fuerza DB_ENV=cloud
 * y se niega a continuar si la sesion no es NEXUS_APP (por ejemplo, ADMIN).
 */
import type { Connection } from "oracledb";

export async function connectAsAppUser(): Promise<{ conn: Connection; oracledb: typeof import("oracledb") }> {
  process.env.DB_ENV = "cloud";
  const { connectionOptions } = await import("../../src/config/db");
  const { default: oracledb } = await import("oracledb");
  const conn = await oracledb.getConnection(connectionOptions());
  const r = await conn.execute<[string]>("SELECT USER FROM DUAL", [], { outFormat: oracledb.OUT_FORMAT_ARRAY });
  const user = r.rows?.[0]?.[0];
  if (user !== "NEXUS_APP") {
    await conn.close();
    throw new Error(`La sesion es ${user}, no NEXUS_APP. Revisa backend/.env.cloud. No se ejecuto nada.`);
  }
  return { conn, oracledb };
}
