/**
 * Carga los datos de ejemplo (database/03_seed_data.sql) en Oracle Cloud.
 * Uso: npm run cloud:seed
 *
 * - Se conecta como NEXUS_APP con DB_ENV=cloud (nunca como ADMIN).
 * - Idempotente: solo carga si las 3 tablas estan vacias. Si ya hay datos,
 *   no hace nada. Nunca ejecuta DELETE ni DROP.
 * - Todo en UNA transaccion: si una sentencia falla, ROLLBACK y no queda nada.
 */
import path from "node:path";
import { connectAsAppUser } from "./lib/cloud-session";
import { DB_DIR, parseSqlFile, summary } from "./lib/sql-script";

async function main() {
  const stmts = parseSqlFile(path.join(DB_DIR, "03_seed_data.sql"));
  const bad = stmts.filter((s) => !/^(INSERT\s+INTO|COMMIT)\b/i.test(s.sql.trim()));
  if (bad.length) throw new Error(`El script contiene sentencias no permitidas: ${bad.map(summary).join(" | ")}`);
  const inserts = stmts.filter((s) => /^INSERT/i.test(s.sql.trim()));

  const { conn, oracledb } = await connectAsAppUser();
  const counts = async () => {
    const r = await conn.execute<[number, number, number]>(
      "SELECT (SELECT COUNT(*) FROM CATEGORIAS), (SELECT COUNT(*) FROM PLATAFORMAS), (SELECT COUNT(*) FROM PRODUCTOS) FROM DUAL",
      [],
      { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    return r.rows![0];
  };
  try {
    console.log("Conectado a Oracle Cloud como NEXUS_APP");
    const [c0, p0, r0] = await counts();
    console.log(`Antes:   CATEGORIAS=${c0} PLATAFORMAS=${p0} PRODUCTOS=${r0}`);
    if (c0 + p0 + r0 > 0) {
      console.log("Las tablas ya tienen datos: no se carga nada (idempotente).");
      return;
    }
    try {
      for (const s of inserts) await conn.execute(s.sql, [], { autoCommit: false });
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw new Error(`Carga revertida (ROLLBACK): ${(err as Error).message}`);
    }
    const [c1, p1, r1] = await counts();
    console.log(`Despues: CATEGORIAS=${c1} PLATAFORMAS=${p1} PRODUCTOS=${r1} (${inserts.length} INSERT, 1 COMMIT)`);
    if (c1 !== 7 || p1 !== 4 || r1 !== 10) throw new Error("Los conteos no coinciden con 03_seed_data.sql (7/4/10)");
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("Error:", (err as Error).message);
  process.exitCode = 1;
});
