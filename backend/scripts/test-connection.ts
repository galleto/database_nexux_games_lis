/**
 * Prueba minima de conexion: abre UNA conexion a Oracle, ejecuta un SELECT
 * sobre la tabla PRODUCTOS y la cierra. Uso: npm run test:connection
 */
import oracledb from "oracledb";
import { connectionOptions } from "../src/config/db";

async function main() {
  let conn: oracledb.Connection | undefined;
  try {
    conn = await oracledb.getConnection(connectionOptions());
    console.log("Conexion exitosa");
    console.log("  Driver   : node-oracledb", oracledb.versionString, oracledb.thin ? "(modo Thin)" : "(modo Thick)");
    console.log("  Servidor : Oracle", conn.oracleServerVersionString);

    const r = await conn.execute<[number, string, number]>(
      "SELECT ID_PRODUCTO, NOMBRE, STOCK FROM PRODUCTOS ORDER BY ID_PRODUCTO FETCH FIRST 5 ROWS ONLY",
      [],
      { outFormat: oracledb.OUT_FORMAT_ARRAY },
    );
    console.log("Primeros registros de PRODUCTOS:");
    for (const [id, nombre, stock] of r.rows ?? []) console.log(`  ${id}\t${nombre}\t(stock ${stock})`);
  } catch (err) {
    console.error("Error de conexion:", (err as Error).message);
    process.exitCode = 1;
  } finally {
    await conn?.close();
  }
}

main();
