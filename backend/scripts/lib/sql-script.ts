/**
 * Lector minimo de scripts SQL*Plus para ejecutarlos con node-oracledb:
 * sentencias terminadas en ";" o bloques PL/SQL terminados en "/".
 * Resuelve @@archivo e ignora comentarios y comandos SET de SQL*Plus.
 */
import fs from "node:fs";
import path from "node:path";

export const DB_DIR = path.resolve(__dirname, "..", "..", "..", "database");

// ---------------------------------------------------------------------------
export type Stmt = { sql: string; plsql: boolean; file: string };

export function parseSqlFile(file: string): Stmt[] {
  const out: Stmt[] = [];
  let buf: string[] = [];
  let plsql = false;
  const rel = path.relative(DB_DIR, file);
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, "");
    const t = line.trim();
    if (buf.length === 0) {
      if (t === "" || t.startsWith("--")) continue;
      if (/^SET\s/i.test(t)) continue; // comandos de SQL*Plus
      if (t.startsWith("@@")) {
        out.push(...parseSqlFile(path.resolve(path.dirname(file), t.slice(2).trim())));
        continue;
      }
      plsql = /^(DECLARE|BEGIN|CREATE\s+(OR\s+REPLACE\s+)?(TRIGGER|PROCEDURE|FUNCTION|PACKAGE|TYPE))\b/i.test(t);
    }
    if (plsql) {
      if (t === "/") {
        out.push({ sql: buf.join("\n"), plsql, file: rel });
        buf = [];
      } else buf.push(line);
    } else {
      if (t.startsWith("--")) continue;
      buf.push(line);
      if (t.endsWith(";")) {
        out.push({ sql: buf.join("\n").replace(/;\s*$/, ""), plsql, file: rel });
        buf = [];
      }
    }
  }
  if (buf.join("").trim()) throw new Error(`Sentencia sin terminar al final de ${rel}`);
  return out;
}

export function summary(s: Stmt): string {
  return s.sql.replace(/\s+/g, " ").slice(0, 90);
}
