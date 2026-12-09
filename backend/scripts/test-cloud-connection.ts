/**
 * Prueba independiente de conexion a Oracle Autonomous Database (mTLS).
 * Uso: npm run test:cloud
 *
 * Es de SOLO LECTURA: abre una conexion, ejecuta SELECT 1 FROM DUAL, consulta
 * el contexto de la sesion (SYS_CONTEXT) y cierra. No crea, modifica ni borra
 * nada. Nunca imprime contrasenas, rutas de secretos ni contenido del wallet.
 */
import fs from "node:fs";
import path from "node:path";

// Forzar el entorno cloud ANTES de cargar la configuracion.
process.env.DB_ENV = "cloud";

async function main() {
  const { env } = await import("../src/config/env");
  const { connectionOptions } = await import("../src/config/db");
  const { default: oracledb } = await import("oracledb");

  // Verificaciones previas sin abrir el contenido de los archivos.
  const wallet = env.DB_WALLET_LOCATION!;
  for (const f of ["tnsnames.ora", "ewallet.pem"]) {
    if (!fs.existsSync(path.join(wallet, f))) {
      console.error(`Falta ${f} en DB_WALLET_LOCATION. Extrae el wallet completo en esa carpeta.`);
      process.exit(1);
    }
  }

  console.log("Prueba de conexion a Oracle Autonomous Database");
  console.log("  Driver  : node-oracledb", oracledb.versionString, oracledb.thin ? "(modo Thin)" : "(modo Thick)");
  console.log("  Alias   :", env.DB_CONNECT_STRING);

  let conn: import("oracledb").Connection | undefined;
  const t0 = Date.now();
  try {
    conn = await oracledb.getConnection(connectionOptions());
    console.log(`Conexion exitosa (${Date.now() - t0} ms)`);

    const one = await conn.execute<[number]>("SELECT 1 FROM DUAL", [], { outFormat: oracledb.OUT_FORMAT_ARRAY });
    console.log("  SELECT 1 FROM DUAL ->", one.rows?.[0]?.[0]);

    const ctx = await conn.execute<[string, string, string]>(
      `SELECT SYS_CONTEXT('USERENV','DB_NAME'),
              SYS_CONTEXT('USERENV','SESSION_USER'),
              SYS_CONTEXT('USERENV','SERVICE_NAME')
         FROM DUAL`,
      [],
      { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    const [dbName, user, service] = ctx.rows?.[0] ?? [];
    console.log("  Base de datos :", dbName);
    console.log("  Usuario       :", user);
    console.log("  Servicio      :", service);
    console.log("  Servidor      : Oracle", conn.oracleServerVersionString);
  } catch (err) {
    // El mensaje de error de Oracle (ORA-/NJS-) no contiene credenciales.
    console.error("Error de conexion:", (err as Error).message);
    process.exitCode = 1;
  } finally {
    await conn?.close();
    if (conn) console.log("Conexion cerrada");
  }
}

main();
