/**
 * Preparacion de NEXUS GAMES en Oracle Autonomous Database (como ADMIN).
 *
 *   npm run cloud:setup -- --dry-run   Lee los .sql y muestra las sentencias. No se conecta.
 *   npm run cloud:setup -- --check     Solo lectura: estado del usuario y de los objetos.
 *   npm run cloud:setup -- --apply     Crea NEXUS_APP y el esquema (sin datos).
 *
 * Credenciales de ADMIN: backend/.env.cloud.admin (ignorado por Git, permisos 600).
 * La contrasena de NEXUS_APP se genera aqui y se escribe solo en
 * backend/.env.cloud; nunca se imprime. Este script no ejecuta DROP, DELETE
 * ni carga datos.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import oracledb from "oracledb";
import { DB_DIR, parseSqlFile, summary } from "./lib/sql-script";

const BACKEND = path.resolve(__dirname, "..");
const ADMIN_ENV = path.join(BACKEND, ".env.cloud.admin");
const APP_ENV = path.join(BACKEND, ".env.cloud");
const APP_USER = "NEXUS_APP";

// Los 17 objetos que crean 01_create_tables.sql y 02_sequences.sql.
const EXPECTED: Record<string, string[]> = {
  TABLE: ["CATEGORIAS", "PLATAFORMAS", "PRODUCTOS"],
  INDEX: [
    "PK_CATEGORIAS", "UQ_CATEGORIAS_NOMBRE", "PK_PLATAFORMAS", "UQ_PLATAFORMAS_NOMBRE",
    "PK_PRODUCTOS", "UQ_PRODUCTOS_SKU", "IX_PRODUCTOS_CATEGORIA", "IX_PRODUCTOS_PLATAFORMA",
  ],
  SEQUENCE: ["SEQ_CATEGORIAS", "SEQ_PLATAFORMAS", "SEQ_PRODUCTOS"],
  TRIGGER: ["TRG_CATEGORIAS_ID", "TRG_PLATAFORMAS_ID", "TRG_PRODUCTOS_ID"],
};
const EXPECTED_TOTAL = Object.values(EXPECTED).flat().length;

// ---------------------------------------------------------------------------
function expandHome(p: string) {
  return path.resolve(p === "~" || p.startsWith("~/") ? path.join(os.homedir(), p.slice(1)) : p);
}

function adminConnection(): Promise<oracledb.Connection> {
  if (!fs.existsSync(ADMIN_ENV)) {
    throw new Error("Falta backend/.env.cloud.admin con las credenciales de ADMIN (ver docs/ORACLE_CLOUD.md).");
  }
  const e = dotenv.parse(fs.readFileSync(ADMIN_ENV));
  for (const k of ["DB_USER", "DB_PASSWORD", "DB_CONNECT_STRING", "DB_WALLET_LOCATION", "DB_WALLET_PASSWORD"]) {
    if (!e[k]) throw new Error(`Falta ${k} en backend/.env.cloud.admin`);
  }
  const wallet = expandHome(e.DB_WALLET_LOCATION);
  return oracledb.getConnection({
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    connectString: e.DB_CONNECT_STRING,
    configDir: wallet,
    walletLocation: wallet,
    walletPassword: e.DB_WALLET_PASSWORD,
  });
}

/** Contrasena aleatoria compatible con CLOUD_VERIFY_FUNCTION (24 caracteres). */
function generatePassword(): string {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789"];
  const all = sets.join("") + "_-";
  const pick = (s: string) => s[crypto.randomInt(s.length)];
  const chars = [...sets.map(pick), ...Array.from({ length: 21 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  const pw = chars.join("");
  return /^[A-Za-z]/.test(pw) ? pw : "N" + pw.slice(1); // empezar con letra
}

/** Escribe backend/.env.cloud con NEXUS_APP, conservando wallet y alias de ADMIN. */
function writeAppEnv(password: string) {
  const a = dotenv.parse(fs.readFileSync(ADMIN_ENV));
  const q = (v: string) => `'${v}'`;
  const content = [
    "# Oracle Autonomous Database 26ai (NEXUSGAMES) - usuario de la aplicacion.",
    "# Generado por scripts/cloud-setup.ts. NO subir a GitHub.",
    `DB_USER=${APP_USER}`,
    `DB_PASSWORD=${q(password)}`,
    `DB_CONNECT_STRING=${a.DB_CONNECT_STRING}`,
    `DB_WALLET_LOCATION=${a.DB_WALLET_LOCATION}`,
    `DB_WALLET_PASSWORD=${q(a.DB_WALLET_PASSWORD)}`,
    "",
  ].join("\n");
  const tmp = APP_ENV + ".tmp";
  fs.writeFileSync(tmp, content, { mode: 0o600 });
  fs.renameSync(tmp, APP_ENV);
  fs.chmodSync(APP_ENV, 0o600);
}

async function state(conn: oracledb.Connection) {
  const u = await conn.execute<[string]>(
    "SELECT ACCOUNT_STATUS FROM DBA_USERS WHERE USERNAME = :u", [APP_USER], { outFormat: oracledb.OUT_FORMAT_ARRAY },
  );
  const o = await conn.execute<[string, string, string]>(
    "SELECT OBJECT_TYPE, OBJECT_NAME, STATUS FROM DBA_OBJECTS WHERE OWNER = :u", [APP_USER],
    { outFormat: oracledb.OUT_FORMAT_ARRAY },
  );
  const objs = o.rows ?? [];
  const present = Object.entries(EXPECTED).flatMap(([type, names]) =>
    names.filter((n) => objs.some(([t, name]) => t === type && name === n)),
  );
  const invalid = objs.filter(([, , st]) => st !== "VALID").map(([t, n]) => `${t} ${n}`);
  return { userStatus: u.rows?.[0]?.[0], expectedPresent: present.length, totalObjects: objs.length, invalid };
}

async function report(conn: oracledb.Connection) {
  const s = await state(conn);
  console.log(`  Usuario ${APP_USER}: ${s.userStatus ?? "no existe"}`);
  console.log(`  Objetos esperados presentes: ${s.expectedPresent}/${EXPECTED_TOTAL} (objetos totales del esquema: ${s.totalObjects})`);
  if (s.invalid.length) console.log(`  Objetos NO validos: ${s.invalid.join(", ")}`);
  if (s.userStatus) {
    const p = await conn.execute<[string]>(
      "SELECT PRIVILEGE FROM DBA_SYS_PRIVS WHERE GRANTEE = :u ORDER BY 1", [APP_USER], { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    const r = await conn.execute<[string]>(
      "SELECT GRANTED_ROLE FROM DBA_ROLE_PRIVS WHERE GRANTEE = :u ORDER BY 1", [APP_USER], { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    const q = await conn.execute<[string, number]>(
      "SELECT TABLESPACE_NAME, MAX_BYTES FROM DBA_TS_QUOTAS WHERE USERNAME = :u", [APP_USER], { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    const c = await conn.execute<[number]>(
      "SELECT COUNT(*) FROM DBA_CONSTRAINTS WHERE OWNER = :u AND TABLE_NAME IN ('CATEGORIAS','PLATAFORMAS','PRODUCTOS')",
      [APP_USER], { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    console.log(`  Privilegios de sistema: ${(p.rows ?? []).map((x) => x[0]).join(", ") || "ninguno"}`);
    console.log(`  Roles: ${(r.rows ?? []).map((x) => x[0]).join(", ") || "ninguno"}`);
    console.log(`  Cuotas: ${(q.rows ?? []).map(([t, b]) => `${t} ${b === -1 ? "ilimitada" : `${b / 1024 / 1024} MB`}`).join(", ") || "ninguna"}`);
    console.log(`  Restricciones en las 3 tablas: ${c.rows?.[0]?.[0]}`);
  }
  return s;
}

async function main() {
  const mode = process.argv[2] ?? "--dry-run";
  const userScript = parseSqlFile(path.join(DB_DIR, "cloud", "00_create_app_user.sql"));
  const schemaScript = parseSqlFile(path.join(DB_DIR, "cloud", "01_create_schema.sql"));

  if (mode === "--dry-run") {
    for (const [title, stmts] of [["cloud/00_create_app_user.sql", userScript], ["cloud/01_create_schema.sql", schemaScript]] as const) {
      console.log(`\n${title}: ${stmts.length} sentencias`);
      stmts.forEach((s, i) => console.log(`  ${String(i + 1).padStart(2)}. [${s.file}] ${summary(s)}`));
    }
    console.log("\nDry run: no se abrio ninguna conexion.");
    return;
  }
  if (mode !== "--check" && mode !== "--apply") throw new Error("Uso: --dry-run | --check | --apply");

  const conn = await adminConnection();
  try {
    const who = await conn.execute<[string, string]>(
      "SELECT USER, SYS_CONTEXT('USERENV','DB_NAME') FROM DUAL", [], { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    console.log(`Conectado como ${who.rows?.[0]?.[0]} a ${who.rows?.[0]?.[1]}`);
    console.log("Estado actual:");
    const before = await report(conn);
    if (mode === "--check") return;

    // Paso 1: usuario (idempotente)
    console.log("\nPaso 1: usuario NEXUS_APP");
    let newPassword: string | undefined;
    if (!before.userStatus) newPassword = generatePassword();
    for (const s of userScript) {
      const binds = s.sql.includes(":app_password") ? { app_password: newPassword ?? "NO_SE_USA_Aa1" } : {};
      await conn.execute(s.sql, binds);
      console.log(`  OK  ${summary(s)}`);
    }
    if (newPassword) {
      writeAppEnv(newPassword);
      console.log("  Usuario creado. Contrasena generada y guardada en backend/.env.cloud (permisos 600).");
    } else {
      console.log("  El usuario ya existia: su contrasena NO se modifico.");
    }

    // Paso 2: esquema (solo si no existe ninguno de los objetos)
    console.log("\nPaso 2: esquema en NEXUS_APP");
    const mid = await state(conn);
    if (mid.expectedPresent === EXPECTED_TOTAL) {
      console.log("  Los 17 objetos ya existen: no se ejecuta nada.");
    } else if (mid.expectedPresent > 0 || mid.totalObjects > 0) {
      throw new Error(
        `El esquema NEXUS_APP esta incompleto (${mid.expectedPresent}/${EXPECTED_TOTAL}, ${mid.totalObjects} objetos). ` +
          "Se detiene sin cambios para revisarlo manualmente.",
      );
    } else {
      for (const s of schemaScript) {
        await conn.execute(s.sql);
        console.log(`  OK  [${s.file}] ${summary(s)}`);
      }
    }
    // Volver al esquema propio de ADMIN en esta sesion.
    await conn.execute("ALTER SESSION SET CURRENT_SCHEMA = ADMIN");

    console.log("\nEstado final:");
    const after = await report(conn);
    if (after.expectedPresent !== EXPECTED_TOTAL || after.invalid.length) {
      throw new Error("La verificacion final no coincide con lo esperado.");
    }
    console.log("\nListo. Siguiente: npm run test:cloud (ya se conecta como NEXUS_APP).");
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error("Error:", (err as Error).message);
  process.exitCode = 1;
});
