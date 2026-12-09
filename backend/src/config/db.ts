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

/** Espera maxima (ms) por una conexion libre del pool antes de fallar con NJS-040. */
export const POOL_QUEUE_TIMEOUT_MS = 15_000;

export async function initPool(): Promise<void> {
  pool = await oracledb.createPool({
    ...connectionOptions(),
    poolMin: 1,
    poolMax: 5,
    poolIncrement: 1,
    // Sin conexion disponible, la peticion falla a los 15 s en vez de esperar 60 s
    // (valor por defecto del driver). queueMax sigue en su valor por defecto (500).
    queueTimeout: POOL_QUEUE_TIMEOUT_MS,
  });
}

/**
 * Describe un error de Oracle/node-oracledb con informacion tecnica util para
 * el log (codigo ORA-/NJS- y mensaje), SIN secretos: los mensajes del driver no
 * incluyen contrasenas, y aqui ademas se ocultan nombres de host, IPs y
 * descriptores de conexion completos.
 */
export function describeOracleError(err: unknown): string {
  const e = err as { code?: string; errorNum?: number; message?: string };
  const code = e.code ?? (e.errorNum ? `ORA-${String(e.errorNum).padStart(5, "0")}` : "SIN_CODIGO");
  const message = String(e.message ?? err)
    .split("\n")[0]
    .replace(/\(DESCRIPTION=.*$/i, "(descriptor oculto)")
    .replace(/\b[\w.-]+\.oraclecloud\.com\b/gi, "[host]")
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, "[ip]")
    .slice(0, 300);
  // Los mensajes del driver ya empiezan con su codigo ("NJS-503: ..."): no duplicarlo.
  return message.startsWith(code) ? message : `${code}: ${message}`;
}

/** Codigos que indican que Oracle no esta disponible (red, timeout, pool agotado). */
export function isOracleUnavailable(err: unknown): boolean {
  const e = err as { code?: string; errorNum?: number };
  if (e.code && /^NJS-(040|500|501|503|510|511|521|530)$/.test(e.code)) return true;
  return !!e.errorNum && [12170, 12514, 12541, 12543, 12545, 12547, 12560, 12506].includes(e.errorNum);
}

/**
 * Diagnostico en segundo plano: en modo Thin, createPool NO abre conexiones
 * (las crea una tarea de fondo), asi que "Pool creado" no prueba la conexion.
 * Esta funcion hace SELECT 1 FROM DUAL y deja el resultado en el log.
 */
export async function verifyConnection(): Promise<boolean> {
  const t0 = Date.now();
  try {
    const user = await withConnection(async (conn) => {
      const r = await conn.execute<[string]>("SELECT USER FROM DUAL", [], { outFormat: oracledb.OUT_FORMAT_ARRAY });
      return r.rows?.[0]?.[0];
    });
    console.log(`[oracle] Conexion verificada como ${user} (${Date.now() - t0} ms)`);
    return true;
  } catch (err) {
    console.error(`[oracle] ERROR: no se pudo abrir una conexion tras ${Date.now() - t0} ms -> ${describeOracleError(err)}`);
    console.error("[oracle] Revisar: acceso de red de la base (ACL), estado Available, Secret Files y credenciales.");
    return false;
  }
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

/**
 * Ejecuta varias sentencias como UNA transaccion: todas usan la misma
 * conexion con autoCommit desactivado (valor predeterminado del driver).
 * - Si fn termina bien: COMMIT y se devuelve su resultado.
 * - Si fn lanza cualquier error: ROLLBACK y el error se propaga.
 * Asi el encabezado, los renglones y el inventario se confirman o se
 * revierten juntos; nunca queda una operacion a medias.
 */
export async function withTransaction<T>(
  fn: (conn: oracledb.Connection) => Promise<T>,
): Promise<T> {
  return withConnection(async (conn) => {
    try {
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback().catch(() => undefined);
      throw err;
    }
  });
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
