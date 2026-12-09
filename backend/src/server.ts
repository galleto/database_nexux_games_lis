/** Punto de entrada: abre el pool de Oracle y luego levanta el servidor HTTP. */
import { app } from "./app";
import { env } from "./config/env";
import { initPool, closePool, driverInfo, describeOracleError, verifyConnection } from "./config/db";
import { runOracleDiagnostics } from "./config/oracleDiagnostics";

async function main() {
  try {
    await initPool();
    const info = driverInfo();
    console.log(
      `[oracle] Pool creado (${info.driver} ${info.driverVersion}, modo ${info.thinMode ? "Thin" : "Thick"}, entorno ${info.environment}) -> ${env.DB_CONNECT_STRING.trim().startsWith("(") ? "(descriptor de conexion)" : env.DB_CONNECT_STRING}`,
    );
  } catch (err) {
    console.error(`[oracle] No se pudo crear el pool: ${describeOracleError(err)}`);
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    console.log(
      `[api] NEXUS GAMES API escuchando en el puerto ${env.PORT} (/api)` +
        (env.API_KEY ? " - requiere x-api-key" : " - SIN clave (solo desarrollo local)"),
    );
    // Diagnostico en segundo plano: no bloquea el arranque ni el health check.
    // Si la conexion falla (o DIAG_ORACLE=1), se ejecuta el diagnostico por
    // etapas (archivos, wallet, DNS, TCP, TLS, Oracle) para ubicar la causa.
    void verifyConnection()
      .then((ok) => (!ok || env.DIAG_ORACLE === "1" ? runOracleDiagnostics() : undefined))
      .catch((err) => console.error(`[diag] Error inesperado en el diagnostico: ${describeOracleError(err)}`));
  });

  const shutdown = async () => {
    server.close();
    await closePool();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main();
