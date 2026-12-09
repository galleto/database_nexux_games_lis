/**
 * Migracion de ventas y rentas en Oracle Autonomous Database.
 *
 *   npm run cloud:migrate -- --check    Solo lectura: estado del esquema NEXUS_APP.
 *   npm run cloud:migrate -- --backup   Respaldo logico (DDL + datos de las 3 tablas) fuera del repositorio.
 *   npm run cloud:migrate -- --apply    Respaldo, 06_ventas_rentas.sql y 07_precios_renta.sql, y verificacion.
 *
 * - 06 (DDL) se ejecuta como ADMIN con CURRENT_SCHEMA = NEXUS_APP, porque NEXUS_APP solo tiene
 *   CREATE SESSION (igual que cloud-setup.ts). 07 (UPDATE) se ejecuta como NEXUS_APP en una transaccion.
 * - Estados admitidos: ANTERIOR (3 tablas, sin objetos nuevos) -> se aplica; MIGRADO -> no se ejecuta DDL.
 *   Cualquier estado parcial se detiene sin cambios.
 * - No hay DROP, TRUNCATE ni DELETE. No cambia contrasenas ni el wallet. No imprime secretos.
 * - Verifica que los productos existentes (incluido el ID 31) conservan todos sus valores.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import oracledb from "oracledb";
import { connectAsAppUser } from "./lib/cloud-session";
import { DB_DIR, parseSqlFile, summary } from "./lib/sql-script";

const ADMIN_ENV = path.resolve(__dirname, "..", ".env.cloud.admin");
const BACKUP_ROOT = path.join(os.homedir(), ".local", "share", "nexus-games", "backups");
const APP = "NEXUS_APP";

const NEW_TABLES = ["CLIENTES", "VENTAS", "DETALLE_VENTAS", "RENTAS", "DETALLE_RENTAS"];
const EXPECTED_AFTER = { TABLE: 8, INDEX: 23, SEQUENCE: 6, TRIGGER: 7, CONSTRAINTS: 80 };
const PRODUCT_COLS = "ID_PRODUCTO, SKU, NOMBRE, ID_CATEGORIA, ID_PLATAFORMA, PRECIO, STOCK, STOCK_MINIMO, TO_CHAR(FECHA_REGISTRO, 'YYYY-MM-DD HH24:MI:SS') FECHA_REGISTRO";
const ARR = { outFormat: oracledb.OUT_FORMAT_ARRAY };
const OBJ = { outFormat: oracledb.OUT_FORMAT_OBJECT };

const expandHome = (p: string) => path.resolve(p === "~" || p.startsWith("~/") ? path.join(os.homedir(), p.slice(1)) : p);

function adminConnection() {
  if (!fs.existsSync(ADMIN_ENV)) throw new Error("Falta backend/.env.cloud.admin (ver docs/ORACLE_CLOUD.md).");
  const e = dotenv.parse(fs.readFileSync(ADMIN_ENV));
  for (const k of ["DB_USER", "DB_PASSWORD", "DB_CONNECT_STRING", "DB_WALLET_LOCATION", "DB_WALLET_PASSWORD"]) {
    if (!e[k]) throw new Error(`Falta ${k} en backend/.env.cloud.admin`);
  }
  const wallet = expandHome(e.DB_WALLET_LOCATION);
  return oracledb.getConnection({
    user: e.DB_USER, password: e.DB_PASSWORD, connectString: e.DB_CONNECT_STRING,
    configDir: wallet, walletLocation: wallet, walletPassword: e.DB_WALLET_PASSWORD,
  });
}

type State = { kind: "ANTERIOR" | "MIGRADO" | "PARCIAL"; detail: string; counts: Record<string, number> };

async function schemaState(conn: oracledb.Connection): Promise<State> {
  const objs = (await conn.execute<[string, number, number]>(
    `SELECT OBJECT_TYPE, COUNT(*), SUM(CASE WHEN STATUS <> 'VALID' THEN 1 ELSE 0 END)
       FROM USER_OBJECTS GROUP BY OBJECT_TYPE`, [], ARR)).rows ?? [];
  const counts: Record<string, number> = {};
  let invalid = 0;
  for (const [t, n, inv] of objs) { counts[t] = n; invalid += inv; }
  const [[cons, notValidated]] = ((await conn.execute<[number, number]>(
    `SELECT COUNT(*), SUM(CASE WHEN VALIDATED <> 'VALIDATED' OR STATUS <> 'ENABLED' THEN 1 ELSE 0 END)
       FROM USER_CONSTRAINTS`, [], ARR)).rows ?? [[0, 0]]) as [number, number][];
  counts.CONSTRAINTS = cons;
  const tables = ((await conn.execute<[string]>("SELECT TABLE_NAME FROM USER_TABLES", [], ARR)).rows ?? []).map((r) => r[0]);
  const cols = ((await conn.execute<[string]>(
    "SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME = 'PRODUCTOS' AND COLUMN_NAME IN ('STOCK_TOTAL','PRECIO_RENTA_DIA')",
    [], ARR)).rows ?? []).length;
  const newTables = NEW_TABLES.filter((t) => tables.includes(t)).length;
  const base = ["CATEGORIAS", "PLATAFORMAS", "PRODUCTOS"].every((t) => tables.includes(t));
  const detail = `tablas=${tables.length} (nuevas ${newTables}/5), columnas nuevas en PRODUCTOS=${cols}/2, ` +
    `indices=${counts.INDEX ?? 0}, secuencias=${counts.SEQUENCE ?? 0}, triggers=${counts.TRIGGER ?? 0}, ` +
    `restricciones=${cons} (sin validar ${notValidated ?? 0}), objetos invalidos=${invalid}`;
  if (base && tables.length === 3 && cols === 0 && newTables === 0) return { kind: "ANTERIOR", detail, counts };
  const ok = Object.entries(EXPECTED_AFTER).every(([k, v]) => counts[k] === v);
  if (base && newTables === 5 && cols === 2 && ok && !invalid && !notValidated) return { kind: "MIGRADO", detail, counts };
  return { kind: "PARCIAL", detail, counts };
}

async function rows(conn: oracledb.Connection, sql: string) {
  return ((await conn.execute<Record<string, unknown>>(sql, [], OBJ)).rows ?? []);
}

async function backup(conn: oracledb.Connection) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(BACKUP_ROOT, `nexus_app-${stamp}`);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const data = {
    fecha: new Date().toISOString(),
    categorias: await rows(conn, "SELECT * FROM CATEGORIAS ORDER BY 1"),
    plataformas: await rows(conn, "SELECT * FROM PLATAFORMAS ORDER BY 1"),
    productos: await rows(conn, `SELECT ${PRODUCT_COLS} FROM PRODUCTOS ORDER BY 1`),
  };
  fs.writeFileSync(path.join(dir, "datos.json"), JSON.stringify(data, null, 2), { mode: 0o600 });
  await conn.execute(`BEGIN
    DBMS_METADATA.SET_TRANSFORM_PARAM(DBMS_METADATA.SESSION_TRANSFORM, 'SQLTERMINATOR', TRUE);
    DBMS_METADATA.SET_TRANSFORM_PARAM(DBMS_METADATA.SESSION_TRANSFORM, 'STORAGE', FALSE);
    DBMS_METADATA.SET_TRANSFORM_PARAM(DBMS_METADATA.SESSION_TRANSFORM, 'SEGMENT_ATTRIBUTES', FALSE);
  END;`);
  const ddl = (await conn.execute<[string]>(
    `SELECT DBMS_METADATA.GET_DDL(OBJECT_TYPE, OBJECT_NAME) FROM USER_OBJECTS
      WHERE OBJECT_TYPE IN ('TABLE','SEQUENCE','TRIGGER') ORDER BY DECODE(OBJECT_TYPE,'TABLE',1,'SEQUENCE',2,3), OBJECT_NAME`,
    [], { outFormat: oracledb.OUT_FORMAT_ARRAY, fetchInfo: { "DBMS_METADATA.GET_DDL(OBJECT_TYPE,OBJECT_NAME)": { type: oracledb.STRING } } },
  )).rows ?? [];
  fs.writeFileSync(path.join(dir, "esquema.sql"), ddl.map((r) => String(r[0]).trim()).join("\n\n") + "\n", { mode: 0o600 });
  console.log(`  Respaldo: ${dir}`);
  console.log(`    ${data.categorias.length} categorias, ${data.plataformas.length} plataformas, ${data.productos.length} productos; DDL de ${ddl.length} objetos`);
  return { dir, productos: data.productos };
}

async function check(conn: oracledb.Connection) {
  const s = await schemaState(conn);
  console.log(`  Estado: ${s.kind}`);
  console.log(`  ${s.detail}`);
  const p = await rows(conn, `SELECT ${PRODUCT_COLS} FROM PRODUCTOS WHERE ID_PRODUCTO = 31`);
  const [{ N }] = await rows(conn, "SELECT COUNT(*) N FROM PRODUCTOS") as [{ N: number }];
  console.log(`  Productos: ${N}; ID 31: ${p.length ? `${p[0].SKU} | ${p[0].NOMBRE} | precio ${p[0].PRECIO} | stock ${p[0].STOCK}` : "NO EXISTE"}`);
  return s;
}

async function main() {
  const mode = process.argv.find((a) => ["--check", "--backup", "--apply"].includes(a));
  if (!mode) throw new Error("Uso: npm run cloud:migrate -- --check | --backup | --apply");
  const migration = parseSqlFile(path.join(DB_DIR, "06_ventas_rentas.sql"));
  const prices = parseSqlFile(path.join(DB_DIR, "07_precios_renta.sql"));
  if ([...migration, ...prices].some((s) => /^\s*(DROP|TRUNCATE|DELETE)\b/i.test(s.sql))) throw new Error("El script contiene DROP/TRUNCATE/DELETE.");

  const { conn: app } = await connectAsAppUser();
  try {
    console.log(`\n1. Estado actual (${APP})`);
    const before = await check(app);
    if (mode === "--check") return;

    console.log("\n2. Respaldo logico");
    const { productos: snapshot } = await backup(app);
    if (mode === "--backup") return;

    if (before.kind === "PARCIAL") throw new Error("El esquema esta en un estado parcial. No se ejecuta nada; revisalo manualmente.");
    if (before.kind === "ANTERIOR") {
      console.log(`\n3. Migracion 06 (ADMIN con CURRENT_SCHEMA = ${APP}): ${migration.length} sentencias`);
      const admin = await adminConnection();
      try {
        await admin.execute(`ALTER SESSION SET CURRENT_SCHEMA = ${APP}`);
        for (const s of migration) {
          await admin.execute(s.sql);
          console.log(`  OK  ${summary(s)}`);
        }
        await admin.commit();
        await admin.execute("ALTER SESSION SET CURRENT_SCHEMA = ADMIN");
      } finally {
        await admin.close();
      }
    } else {
      console.log("\n3. El esquema ya estaba migrado: no se ejecuta DDL.");
    }

    console.log(`\n4. Precios de renta (07) como ${APP}, en una transaccion`);
    let updated = 0;
    for (const s of prices) {
      if (/^COMMIT$/i.test(s.sql.trim())) continue;
      const r = await app.execute(s.sql);
      updated += r.rowsAffected ?? 0;
    }
    const [{ C31 }] = await rows(app, "SELECT COUNT(*) C31 FROM PRODUCTOS WHERE ID_PRODUCTO = 31 AND PRECIO_RENTA_DIA IS NULL") as [{ C31: number }];
    if (C31 !== 1) { await app.rollback(); throw new Error("El ID 31 recibio precio de renta: ROLLBACK."); }
    await app.commit();
    console.log(`  ${updated} productos con precio de renta asignado (0 si ya estaban). COMMIT.`);

    console.log("\n5. Verificacion");
    const after = await schemaState(app);
    console.log(`  Estado: ${after.kind}; ${after.detail}`);
    if (after.kind !== "MIGRADO") throw new Error("El esquema no quedo como se esperaba.");
    const now = await rows(app, `SELECT ${PRODUCT_COLS} FROM PRODUCTOS ORDER BY 1`);
    const diffs = snapshot.filter((old) => JSON.stringify(old) !== JSON.stringify(now.find((n) => n.ID_PRODUCTO === old.ID_PRODUCTO)));
    console.log(`  Productos antes ${snapshot.length}, despues ${now.length}; con valores distintos: ${diffs.length}`);
    const [inv] = await rows(app, `SELECT COUNT(*) N, SUM(CASE WHEN STOCK_TOTAL = STOCK THEN 1 ELSE 0 END) IGUALES,
                                          COUNT(PRECIO_RENTA_DIA) CON_RENTA FROM PRODUCTOS`) as [{ N: number; IGUALES: number; CON_RENTA: number }];
    console.log(`  STOCK_TOTAL = STOCK en ${inv.IGUALES}/${inv.N}; con precio de renta ${inv.CON_RENTA}`);
    const [p31] = await rows(app, "SELECT ID_PRODUCTO, SKU, NOMBRE, PRECIO, STOCK, STOCK_TOTAL, PRECIO_RENTA_DIA FROM PRODUCTOS WHERE ID_PRODUCTO = 31");
    console.log(`  ID 31: ${p31.SKU} | ${p31.NOMBRE} | precio ${p31.PRECIO} | stock ${p31.STOCK}/${p31.STOCK_TOTAL} | renta ${p31.PRECIO_RENTA_DIA ?? "no se renta"}`);
    const [ops] = await rows(app, `SELECT (SELECT COUNT(*) FROM CLIENTES) CLIENTES, (SELECT COUNT(*) FROM VENTAS) VENTAS,
                                          (SELECT COUNT(*) FROM RENTAS) RENTAS FROM DUAL`);
    console.log(`  Clientes ${ops.CLIENTES}, ventas ${ops.VENTAS}, rentas ${ops.RENTAS}`);
    // Recien migrado no hay operaciones: los productos deben ser identicos y todo el inventario disponible.
    if (before.kind === "ANTERIOR" && (snapshot.length !== now.length || diffs.length || inv.IGUALES !== inv.N)) {
      throw new Error("Los productos existentes cambiaron.");
    }
    console.log("\nMigracion verificada.");
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error("Error:", (err as Error).message);
  process.exitCode = 1;
});
