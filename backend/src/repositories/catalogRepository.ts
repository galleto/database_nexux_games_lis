/** Catalogos de apoyo (CATEGORIAS y PLATAFORMAS) para los formularios. */
import { withConnection } from "../config/db";

export async function findCategories() {
  return withConnection(async (conn) => {
    const r = await conn.execute<{ ID_CATEGORIA: number; NOMBRE: string }>(
      `SELECT ID_CATEGORIA, NOMBRE FROM CATEGORIAS ORDER BY NOMBRE`,
    );
    return (r.rows ?? []).map((x) => ({ id: x.ID_CATEGORIA, nombre: x.NOMBRE }));
  });
}

export async function findPlatforms() {
  return withConnection(async (conn) => {
    const r = await conn.execute<{ ID_PLATAFORMA: number; NOMBRE: string; FABRICANTE: string }>(
      `SELECT ID_PLATAFORMA, NOMBRE, FABRICANTE FROM PLATAFORMAS ORDER BY NOMBRE`,
    );
    return (r.rows ?? []).map((x) => ({
      id: x.ID_PLATAFORMA,
      nombre: x.NOMBRE,
      fabricante: x.FABRICANTE,
    }));
  });
}

/** Prueba de conexion: consulta la version y la hora del servidor Oracle. */
export async function ping() {
  return withConnection(async (conn) => {
    const r = await conn.execute<{ AHORA: Date; USUARIO: string; SERVICIO: string }>(
      `SELECT SYSTIMESTAMP AS AHORA, USER AS USUARIO,
              SYS_CONTEXT('USERENV', 'SERVICE_NAME') AS SERVICIO
       FROM DUAL`,
    );
    return { ...r.rows![0], serverVersion: conn.oracleServerVersionString };
  });
}
