/**
 * Carga y valida las variables de entorno al iniciar.
 * Si falta alguna variable obligatoria, el servidor no arranca.
 *
 * DB_ENV selecciona el entorno de base de datos:
 *   - local (predeterminado): Oracle XE en Docker, variables en backend/.env
 *   - cloud: Oracle Autonomous Database con wallet (mTLS). Se lee primero
 *     backend/.env.cloud; de backend/.env solo se toman variables que NO
 *     empiezan con DB_ (p. ej. PORT o CORS_ORIGIN), para no mezclar nunca las
 *     credenciales locales con las de la nube.
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import dotenv from "dotenv";
import { z } from "zod";

const backendDir = path.resolve(__dirname, "..", "..");
const dbEnv = process.env.DB_ENV ?? "local";

// dotenv no sobrescribe variables ya definidas en el entorno del proceso.
const localFile = path.join(backendDir, ".env");
if (dbEnv === "cloud") {
  dotenv.config({ path: path.join(backendDir, ".env.cloud"), quiet: true });
  if (fs.existsSync(localFile)) {
    for (const [k, v] of Object.entries(dotenv.parse(fs.readFileSync(localFile)))) {
      if (!k.startsWith("DB_") && process.env[k] === undefined) process.env[k] = v;
    }
  }
} else {
  dotenv.config({ path: localFile, quiet: true });
}

/** Expande "~" al directorio personal y convierte la ruta en absoluta. */
function expandHome(p: string): string {
  const expanded = p === "~" || p.startsWith("~/") ? path.join(os.homedir(), p.slice(1)) : p;
  return path.resolve(expanded);
}

const schema = z
  .object({
    DB_ENV: z.enum(["local", "cloud"]).default("local"),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_CONNECT_STRING: z.string().min(1),
    DB_WALLET_LOCATION: z.string().min(1).transform(expandHome).optional(),
    DB_WALLET_PASSWORD: z.string().min(1).optional(),
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGIN: z.string().default("http://localhost:3000"),
    // Clave compartida entre el proxy del frontend (Vercel) y esta API (Render).
    // Obligatoria con DB_ENV=cloud; sin ella (solo local) la API no exige clave.
    API_KEY: z.string().min(32, "debe tener al menos 32 caracteres").optional(),
    // Saltos de proxy de confianza para calcular req.ip (1 en Render, 0 en local).
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    // Limite de peticiones por cliente y ventana (ventana fija, en memoria).
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    RATE_LIMIT_WRITE_MAX: z.coerce.number().int().positive().default(30),
    // "1" = ejecutar el diagnostico Oracle por etapas al arrancar aunque la conexion
    // funcione. Cualquier otro valor (o ausente) equivale a "0": nunca impide arrancar.
    DIAG_ORACLE: z
      .string()
      .optional()
      .transform((v): "0" | "1" => (v?.trim() === "1" ? "1" : "0")),
  })
  .superRefine((v, ctx) => {
    if (v.DB_ENV !== "cloud") return;
    for (const key of ["DB_WALLET_LOCATION", "DB_WALLET_PASSWORD", "API_KEY"] as const) {
      if (!v[key]) ctx.addIssue({ code: "custom", path: [key], message: "obligatoria con DB_ENV=cloud" });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Solo se muestran los NOMBRES de las variables, nunca sus valores.
  const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  console.error(`[config] Variables de entorno invalidas o faltantes (DB_ENV=${dbEnv}): ${missing}`);
  console.error(
    dbEnv === "cloud"
      ? "[config] Crea backend/.env.cloud con el bloque CLOUD de backend/.env.example."
      : "[config] Copia backend/.env.example a backend/.env y completa los valores.",
  );
  process.exit(1);
}

export const env = parsed.data;
