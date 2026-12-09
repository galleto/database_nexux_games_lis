/**
 * Diagnostico Oracle por etapas (archivos, wallet, DNS, TCP, TLS/mTLS, Oracle).
 * Uso: npm run diag:oracle
 *
 * Es el mismo diagnostico que el servidor escribe en el log de Render cuando
 * no logra conectarse. Ejecutarlo en local permite comparar las huellas
 * SHA-256 de tnsnames.ora y ewallet.pem con las de Render.
 * Solo lectura: no modifica el wallet ni Oracle y no imprime secretos.
 */
process.env.DB_ENV = process.env.DB_ENV ?? "cloud";

async function main() {
  const { runOracleDiagnostics } = await import("../src/config/oracleDiagnostics");
  const ok = await runOracleDiagnostics();
  process.exit(ok ? 0 : 1);
}

main();
