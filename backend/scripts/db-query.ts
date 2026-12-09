/**
 * Verificador de SOLO LECTURA para las pruebas: ejecuta un SELECT directamente
 * en Oracle Cloud (sin pasar por la API) y escribe cada fila con columnas
 * separadas por "|". Uso: DB_ENV=cloud npx tsx scripts/db-query.ts "SELECT ..."
 *
 * Se conecta como NEXUS_APP (si no, se detiene). Rechaza, antes de conectarse,
 * cualquier texto que no sea una unica sentencia SELECT.
 */
import { connectAsAppUser } from "./lib/cloud-session";

async function main() {
  const sql = (process.argv[2] ?? "").trim().replace(/;\s*$/, "");
  if (!/^SELECT\b/i.test(sql) || sql.includes(";")) throw new Error("Solo se permite una sentencia SELECT");
  if (process.env.DB_ENV !== "cloud") throw new Error("Este verificador es para DB_ENV=cloud");
  const { conn, oracledb } = await connectAsAppUser();
  try {
    const r = await conn.execute<unknown[]>(sql, [], { outFormat: oracledb.OUT_FORMAT_ARRAY });
    for (const row of r.rows ?? []) console.log(row.map((v) => (v === null ? "" : String(v))).join("|"));
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("Error:", (err as Error).message);
  process.exitCode = 1;
});
