/**
 * Aplica database/05_catalogo_real.sql (videojuegos reales) en Oracle Cloud.
 *
 *   npm run cloud:catalog -- --dry-run   Lee el script y lista las sentencias. No se conecta.
 *   npm run cloud:catalog -- --check     Solo lectura: conteos y condiciones previas.
 *   npm run cloud:catalog -- --apply     Ejecuta en UNA transaccion y verifica antes del COMMIT.
 *
 * - Solo DB_ENV=cloud y NEXUS_APP (lib/cloud-session.ts se detiene con otro usuario).
 * - Solo admite UPDATE e INSERT: nunca DELETE, DROP, TRUNCATE ni DDL.
 * - Estados validos antes de aplicar:
 *     INICIAL  -> los 10 SKUs ficticios presentes y 0 SKUs reales: se aplica.
 *     APLICADO -> 0 ficticios y 18 reales: se ejecuta igual y debe afectar 0 filas.
 *   Cualquier otro estado: se detiene sin modificar datos.
 * - Si la verificacion posterior falla: ROLLBACK.
 */
import path from "node:path";
import type { Connection } from "oracledb";
import { connectAsAppUser } from "./lib/cloud-session";
import { DB_DIR, parseSqlFile, summary } from "./lib/sql-script";

const FICTIONAL = [
  "NX-PS5-0001", "NX-XBX-0002", "NX-PC-0003", "NX-PS5-0004", "NX-XBX-0005",
  "NX-PC-0006", "NX-NS2-0007", "NX-PS5-0008", "NX-PC-0009", "NX-NS2-0010",
];
// SKU real que debe quedar en cada uno de los IDs 1..10 (se conservan los IDs).
const KEEP_IDS: Record<number, string> = {
  1: "NS2-ZELDA-TOTK", 2: "PS5-ELDEN-RING", 3: "PC-MINECRAFT", 4: "PS5-CYBERPUNK-2077",
  5: "PC-RDR2", 6: "PS5-GOW-RAGNAROK", 7: "PC-HOLLOW-KNIGHT", 8: "PS5-RE4",
  9: "PC-BALDURS-GATE-3", 10: "XBX-FORZA-H5",
};
const ADDED = [
  "PC-ELDEN-RING", "NS2-CYBERPUNK-2077", "PS5-MINECRAFT", "PS5-EA-FC-25",
  "PC-CIVILIZATION-VII", "NS2-MARIO-KART-WORLD", "NS2-DK-BANANZA", "XBX-HALO-INFINITE",
];
const REAL = [...Object.values(KEEP_IDS), ...ADDED];
const CATEGORIES = ["Accion", "Carreras", "Deportes", "Estrategia", "Plataformas", "RPG", "Shooter"];
const PLATFORMS = ["Nintendo Switch 2", "PC", "PlayStation 5", "Xbox Series X|S"];

const inList = (xs: string[]) => xs.map((x) => `'${x.replace(/'/g, "''")}'`).join(",");

async function snapshot(conn: Connection, oracledb: typeof import("oracledb")) {
  const one = async <T>(sql: string) =>
    (await conn.execute<T[]>(sql, [], { outFormat: oracledb.OUT_FORMAT_ARRAY })).rows ?? [];
  const [[total, fict, real]] = await one<number>(
    `SELECT COUNT(*),
            COUNT(CASE WHEN SKU IN (${inList(FICTIONAL)}) THEN 1 END),
            COUNT(CASE WHEN SKU IN (${inList(REAL)}) THEN 1 END)
       FROM PRODUCTOS`,
  ) as unknown as [[number, number, number]];
  const cats = (await one<string>("SELECT NOMBRE FROM CATEGORIAS ORDER BY NOMBRE")).map((r) => r[0]);
  const plats = (await one<string>("SELECT NOMBRE FROM PLATAFORMAS ORDER BY NOMBRE")).map((r) => r[0]);
  const ids = await one<string | number>(
    "SELECT ID_PRODUCTO, SKU FROM PRODUCTOS WHERE ID_PRODUCTO BETWEEN 1 AND 10 ORDER BY 1",
  );
  // Productos del catalogo real cuyas relaciones no resuelven (debe ser 0).
  const [[orphans]] = await one<number>(
    `SELECT COUNT(*) FROM PRODUCTOS P
       LEFT JOIN CATEGORIAS C ON C.ID_CATEGORIA = P.ID_CATEGORIA
       LEFT JOIN PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA
      WHERE P.SKU IN (${inList(REAL)}) AND (C.ID_CATEGORIA IS NULL OR PL.ID_PLATAFORMA IS NULL)`,
  ) as unknown as [[number]];
  return { total, fict, real, cats, plats, ids: ids as [number, string][], orphans };
}

function print(label: string, s: Awaited<ReturnType<typeof snapshot>>) {
  console.log(`${label}: PRODUCTOS=${s.total} | ficticios=${s.fict}/10 | reales=${s.real}/18 | ` +
    `CATEGORIAS=${s.cats.length} | PLATAFORMAS=${s.plats.length} | relaciones invalidas=${s.orphans}`);
}

async function main() {
  const mode = process.argv[2] ?? "--dry-run";
  const stmts = parseSqlFile(path.join(DB_DIR, "05_catalogo_real.sql"));
  const bad = stmts.filter((s) => !/^(UPDATE|INSERT)\b/i.test(s.sql.trim()));
  if (bad.length) throw new Error(`Sentencias no permitidas: ${bad.map(summary).join(" | ")}`);
  const nUpd = stmts.filter((s) => /^UPDATE/i.test(s.sql.trim())).length;
  const nIns = stmts.length - nUpd;

  if (mode === "--dry-run") {
    console.log(`database/05_catalogo_real.sql: ${stmts.length} sentencias (${nUpd} UPDATE, ${nIns} INSERT condicionales)`);
    stmts.forEach((s, i) => {
      const sku = s.sql.match(/'([A-Z0-9-]{4,20})'/)?.[1];
      const where = s.sql.match(/WHERE SKU = '([A-Z0-9-]+)'/)?.[1];
      console.log(`  ${String(i + 1).padStart(2)}. ${/^UPDATE/i.test(s.sql) ? `UPDATE ${where} -> ${sku}` : `INSERT si no existe ${sku}`}`);
    });
    console.log("Dry run: no se abrio ninguna conexion.");
    return;
  }
  if (mode !== "--check" && mode !== "--apply") throw new Error("Uso: --dry-run | --check | --apply");

  const { conn, oracledb } = await connectAsAppUser();
  try {
    console.log("Conectado a Oracle Cloud como NEXUS_APP (DB_ENV=cloud)");
    const before = await snapshot(conn, oracledb);
    print("Antes  ", before);

    // Condiciones previas
    const problems: string[] = [];
    if (JSON.stringify(before.cats) !== JSON.stringify(CATEGORIES)) problems.push(`categorias distintas: ${before.cats.join(", ")}`);
    if (JSON.stringify(before.plats) !== JSON.stringify(PLATFORMS)) problems.push(`plataformas distintas: ${before.plats.join(", ")}`);
    const initial = before.fict === 10 && before.real === 0;
    const applied = before.fict === 0 && before.real === 18;
    if (!initial && !applied) problems.push(`estado mixto (ficticios=${before.fict}, reales=${before.real})`);
    if (initial) {
      // Los ficticios deben ocupar exactamente los IDs 1..10, en orden.
      const ok = before.ids.length === 10 && before.ids.every(([id, sku]) => sku === FICTIONAL[id - 1]);
      if (!ok) problems.push("los IDs 1..10 no tienen los SKUs ficticios esperados");
    }
    const estado = initial ? "INICIAL (se aplicara)" : applied ? "APLICADO (debe afectar 0 filas)" : "NO VALIDO";
    console.log(`Estado: ${estado}`);
    if (problems.length) throw new Error(`Condiciones previas no cumplidas, no se modifico nada: ${problems.join("; ")}`);
    if (mode === "--check") {
      console.log(`Condiciones previas OK. Esperado tras --apply: PRODUCTOS=${before.total + (initial ? 8 : 0)}, ficticios=0, reales=18.`);
      return;
    }

    // Ejecucion en una sola transaccion
    let updated = 0;
    let inserted = 0;
    try {
      for (const s of stmts) {
        const r = await conn.execute(s.sql, [], { autoCommit: false });
        const n = r.rowsAffected ?? 0;
        if (/^UPDATE/i.test(s.sql)) updated += n; else inserted += n;
      }
      const after = await snapshot(conn, oracledb);
      const expectTotal = before.total + (initial ? 8 : 0);
      const idsOk = after.ids.length === 10 && after.ids.every(([id, sku]) => sku === KEEP_IDS[id]);
      const fails: string[] = [];
      if (after.total !== expectTotal) fails.push(`PRODUCTOS=${after.total}, esperado ${expectTotal}`);
      if (after.fict !== 0) fails.push(`quedan ${after.fict} ficticios`);
      if (after.real !== 18) fails.push(`reales=${after.real}, esperado 18`);
      if (after.orphans !== 0) fails.push(`${after.orphans} relaciones invalidas`);
      if (!idsOk) fails.push("los IDs 1..10 no tienen los SKUs reales esperados");
      if (initial && (updated !== 10 || inserted !== 8)) fails.push(`filas: ${updated} UPDATE / ${inserted} INSERT, esperado 10 / 8`);
      if (applied && (updated !== 0 || inserted !== 0)) fails.push(`segunda ejecucion afecto filas: ${updated} / ${inserted}`);
      if (fails.length) throw new Error(fails.join("; "));
      await conn.commit();
      print("Despues", after);
      console.log(`Filas afectadas: ${updated} UPDATE, ${inserted} INSERT. COMMIT realizado.`);
    } catch (err) {
      await conn.rollback();
      throw new Error(`ROLLBACK, no se modifico nada: ${(err as Error).message}`);
    }
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("Error:", (err as Error).message);
  process.exitCode = 1;
});
