/**
 * Modulo de conexion a Oracle Database con node-oracledb.
 *
 * - Se usa el modo Thin (predeterminado en node-oracledb 6+): el driver es
 *   JavaScript puro y NO requiere instalar Oracle Instant Client.
 * - Se crea un pool de conexiones al iniciar el servidor; cada peticion
 *   toma una conexion del pool y la devuelve al terminar.
 * - Las credenciales vienen de variables de entorno (archivo .env), nunca
 *   del codigo fuente ni del frontend.
 */
import oracledb from "oracledb";
import { env } from "./env";

// Las filas se devuelven como objetos { COLUMNA: valor } en vez de arreglos.
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

let pool: oracledb.Pool | undefined;

/**
 * Opciones de conexion segun DB_ENV. Las comparten el pool del servidor y los
 * scripts de prueba, para que todos se conecten exactamente igual.
 *
 * - local: cadena Easy Connect (host:puerto/servicio), sin TLS.
 * - cloud: alias TNS (p. ej. nexusgames_tp) resuelto con el tnsnames.ora del
 *   wallet. En modo Thin, el driver usa ewallet.pem (protegido con
 *   walletPassword) para la autenticacion mTLS. No requiere Instant Client.
 */
export function connectionOptions(): oracledb.ConnectionAttributes {
  const base = {
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    connectString: env.DB_CONNECT_STRING,
  };
  if (env.DB_ENV === "cloud" || env.DB_WALLET_LOCATION) {
    return {
      ...base,
      configDir: env.DB_WALLET_LOCATION, // donde esta tnsnames.ora
      walletLocation: env.DB_WALLET_LOCATION, // donde esta ewallet.pem
      walletPassword: env.DB_WALLET_PASSWORD,
    };
  }
  return base;
}

export async function initPool(): Promise<void> {
  pool = await oracledb.createPool({
    ...connectionOptions(),
    poolMin: 1,
    poolMax: 5,
    poolIncrement: 1,
  });
}

/**
 * Ejecuta una funcion con una conexion del pool y la libera siempre,
 * incluso si ocurre un error.
 */
export async function withConnection<T>(
  fn: (conn: oracledb.Connection) => Promise<T>,
): Promise<T> {
  if (!pool) throw new Error("El pool de Oracle no ha sido inicializado");
  const conn = await pool.getConnection();
  try {
    return await fn(conn);
  } finally {
    await conn.close();
  }
}

export async function closePool(): Promise<void> {
  if (pool) await pool.close(10);
}

export function driverInfo() {
  return {
    driver: "node-oracledb",
    driverVersion: oracledb.versionString,
    thinMode: oracledb.thin,
    environment: env.DB_ENV,
  };
}
