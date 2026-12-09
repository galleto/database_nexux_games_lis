/**
 * Repositorio de PRODUCTOS: unica capa que contiene SQL.
 * Todas las consultas usan variables de enlace (bind variables, :nombre),
 * nunca concatenacion de texto, lo que previene la inyeccion SQL.
 */
import oracledb from "oracledb";
import { withConnection } from "../config/db";
import { LOCAL_NOW } from "./shared";
import type { ProductInput } from "../validation/productSchema";

export interface Product {
  id: number;
  sku: string;
  nombre: string;
  idCategoria: number;
  categoria: string;
  idPlataforma: number;
  plataforma: string;
  /** Precio de venta. */
  precio: number;
  /** Precio de renta por dia; null = no se renta. */
  precioRentaDia: number | null;
  /** Unidades disponibles para vender o rentar. */
  stock: number;
  /** Unidades fisicas de la tienda (incluye las rentadas). */
  stockTotal: number;
  /** Unidades que estan rentadas ahora (stockTotal - stock). */
  rentadas: number;
  stockMinimo: number;
  fechaRegistro: Date;
}

interface ProductRow {
  ID_PRODUCTO: number;
  SKU: string;
  NOMBRE: string;
  ID_CATEGORIA: number;
  CATEGORIA: string;
  ID_PLATAFORMA: number;
  PLATAFORMA: string;
  PRECIO: number;
  PRECIO_RENTA_DIA: number | null;
  STOCK: number;
  STOCK_TOTAL: number;
  STOCK_MINIMO: number;
  FECHA_REGISTRO: Date;
}

const SELECT_PRODUCTS = `
  SELECT P.ID_PRODUCTO, P.SKU, P.NOMBRE,
         P.ID_CATEGORIA,  C.NOMBRE  AS CATEGORIA,
         P.ID_PLATAFORMA, PL.NOMBRE AS PLATAFORMA,
         P.PRECIO, P.PRECIO_RENTA_DIA, P.STOCK, P.STOCK_TOTAL,
         P.STOCK_MINIMO, P.FECHA_REGISTRO
  FROM   PRODUCTOS P
  JOIN   CATEGORIAS  C  ON C.ID_CATEGORIA   = P.ID_CATEGORIA
  JOIN   PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA`;

function toProduct(r: ProductRow): Product {
  return {
    id: r.ID_PRODUCTO,
    sku: r.SKU,
    nombre: r.NOMBRE,
    idCategoria: r.ID_CATEGORIA,
    categoria: r.CATEGORIA,
    idPlataforma: r.ID_PLATAFORMA,
    plataforma: r.PLATAFORMA,
    precio: r.PRECIO,
    precioRentaDia: r.PRECIO_RENTA_DIA,
    stock: r.STOCK,
    stockTotal: r.STOCK_TOTAL,
    rentadas: r.STOCK_TOTAL - r.STOCK,
    stockMinimo: r.STOCK_MINIMO,
    fechaRegistro: r.FECHA_REGISTRO,
  };
}

/** SELECT: lista de productos, con busqueda opcional por nombre o SKU. */
export async function findAll(search?: string): Promise<Product[]> {
  return withConnection(async (conn) => {
    const term = search?.trim();
    const sql = term
      ? `${SELECT_PRODUCTS}
         WHERE UPPER(P.NOMBRE) LIKE '%' || UPPER(:term) || '%'
            OR UPPER(P.SKU)    LIKE '%' || UPPER(:term) || '%'
         ORDER BY P.ID_PRODUCTO`
      : `${SELECT_PRODUCTS} ORDER BY P.ID_PRODUCTO`;
    const result = await conn.execute<ProductRow>(sql, term ? { term } : {});
    return (result.rows ?? []).map(toProduct);
  });
}

/** SELECT por clave primaria. */
export async function findById(id: number): Promise<Product | null> {
  return withConnection(async (conn) => {
    const result = await conn.execute<ProductRow>(
      `${SELECT_PRODUCTS} WHERE P.ID_PRODUCTO = :id`,
      { id },
    );
    const row = result.rows?.[0];
    return row ? toProduct(row) : null;
  });
}

/**
 * INSERT: el ID lo asigna la secuencia SEQ_PRODUCTOS mediante el trigger.
 * Un producto nuevo no tiene rentas: disponible = total.
 */
export async function create(data: ProductInput): Promise<Product> {
  const newId = await withConnection(async (conn) => {
    const result = await conn.execute<unknown>(
      `INSERT INTO PRODUCTOS
         (SKU, NOMBRE, ID_CATEGORIA, ID_PLATAFORMA, PRECIO, PRECIO_RENTA_DIA,
          STOCK, STOCK_TOTAL, STOCK_MINIMO)
       VALUES
         (:sku, :nombre, :idCategoria, :idPlataforma, :precio, :precioRentaDia,
          :stockTotal, :stockTotal, :stockMinimo)
       RETURNING ID_PRODUCTO INTO :id`,
      {
        sku: data.sku,
        nombre: data.nombre,
        idCategoria: data.idCategoria,
        idPlataforma: data.idPlataforma,
        precio: data.precio,
        precioRentaDia: data.precioRentaDia,
        stockTotal: data.stockTotal,
        stockMinimo: data.stockMinimo,
        id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
      { autoCommit: true },
    );
    const out = result.outBinds as { id: number[] };
    return out.id[0];
  });
  return (await findById(newId)) as Product;
}

/**
 * UPDATE: devuelve null si el producto no existe.
 * Se edita el total de unidades (compras o ajustes); el disponible se mueve
 * en la misma cantidad. En Oracle el lado derecho del SET usa los valores
 * anteriores, asi que STOCK + (:stockTotal - STOCK_TOTAL) aplica la diferencia.
 * Si el nuevo total es menor que las unidades rentadas, el disponible quedaria
 * negativo y CK_PRODUCTOS_STOCK rechaza el cambio (409).
 */
export async function update(id: number, data: ProductInput): Promise<Product | null> {
  const affected = await withConnection(async (conn) => {
    const result = await conn.execute(
      `UPDATE PRODUCTOS
          SET SKU = :sku, NOMBRE = :nombre, ID_CATEGORIA = :idCategoria,
              ID_PLATAFORMA = :idPlataforma, PRECIO = :precio,
              PRECIO_RENTA_DIA = :precioRentaDia,
              STOCK = STOCK + (:stockTotal - STOCK_TOTAL),
              STOCK_TOTAL = :stockTotal,
              STOCK_MINIMO = :stockMinimo
        WHERE ID_PRODUCTO = :id`,
      {
        sku: data.sku,
        nombre: data.nombre,
        idCategoria: data.idCategoria,
        idPlataforma: data.idPlataforma,
        precio: data.precio,
        precioRentaDia: data.precioRentaDia,
        stockTotal: data.stockTotal,
        stockMinimo: data.stockMinimo,
        id,
      },
      { autoCommit: true },
    );
    return result.rowsAffected ?? 0;
  });
  return affected === 0 ? null : findById(id);
}

/** DELETE: devuelve true si se elimino una fila. */
export async function remove(id: number): Promise<boolean> {
  return withConnection(async (conn) => {
    const result = await conn.execute(
      `DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id`,
      { id },
      { autoCommit: true },
    );
    return (result.rowsAffected ?? 0) > 0;
  });
}

/** Indicadores del dashboard calculados por Oracle (inventario, ventas y rentas). */
export async function stats() {
  return withConnection(async (conn) => {
    const result = await conn.execute<{
      TOTAL_PRODUCTOS: number;
      TOTAL_UNIDADES: number;
      UNIDADES_FISICAS: number;
      VALOR_INVENTARIO: number;
      STOCK_BAJO: number;
      SIN_STOCK: number;
      VENTAS: number;
      INGRESOS_VENTAS: number;
      RENTAS_ACTIVAS: number;
      RENTAS_VENCIDAS: number;
      UNIDADES_RENTADAS: number;
      INGRESOS_RENTAS: number;
    }>(
      `SELECT P.*,
              (SELECT COUNT(*) FROM VENTAS)                         AS VENTAS,
              (SELECT NVL(SUM(TOTAL), 0) FROM VENTAS)               AS INGRESOS_VENTAS,
              (SELECT COUNT(*) FROM RENTAS WHERE ESTADO = 'ACTIVA') AS RENTAS_ACTIVAS,
              (SELECT COUNT(*) FROM RENTAS
                WHERE ESTADO = 'ACTIVA' AND TRUNC(${LOCAL_NOW}) > FECHA_LIMITE) AS RENTAS_VENCIDAS,
              (SELECT NVL(SUM(D.CANTIDAD - D.CANTIDAD_DEVUELTA), 0)
                 FROM DETALLE_RENTAS D JOIN RENTAS R ON R.ID_RENTA = D.ID_RENTA
                WHERE R.ESTADO = 'ACTIVA')                         AS UNIDADES_RENTADAS,
              (SELECT NVL(SUM(TOTAL + RECARGO), 0) FROM RENTAS
                WHERE ESTADO <> 'CANCELADA')                       AS INGRESOS_RENTAS
       FROM (SELECT COUNT(*)                                          AS TOTAL_PRODUCTOS,
                    NVL(SUM(STOCK), 0)                                AS TOTAL_UNIDADES,
                    NVL(SUM(STOCK_TOTAL), 0)                          AS UNIDADES_FISICAS,
                    NVL(SUM(STOCK_TOTAL * PRECIO), 0)                 AS VALOR_INVENTARIO,
                    COUNT(CASE WHEN STOCK <= STOCK_MINIMO THEN 1 END) AS STOCK_BAJO,
                    COUNT(CASE WHEN STOCK = 0 THEN 1 END)             AS SIN_STOCK
               FROM PRODUCTOS) P`,
    );
    const r = result.rows![0];
    const byPlatform = await conn.execute<{ PLATAFORMA: string; PRODUCTOS: number; UNIDADES: number }>(
      `SELECT PL.NOMBRE AS PLATAFORMA, COUNT(P.ID_PRODUCTO) AS PRODUCTOS,
              NVL(SUM(P.STOCK), 0) AS UNIDADES
       FROM   PLATAFORMAS PL
       LEFT JOIN PRODUCTOS P ON P.ID_PLATAFORMA = PL.ID_PLATAFORMA
       GROUP  BY PL.NOMBRE
       ORDER  BY UNIDADES DESC`,
    );
    return {
      totalProductos: r.TOTAL_PRODUCTOS,
      totalUnidades: r.TOTAL_UNIDADES,
      unidadesFisicas: r.UNIDADES_FISICAS,
      valorInventario: r.VALOR_INVENTARIO,
      stockBajo: r.STOCK_BAJO,
      sinStock: r.SIN_STOCK,
      ventasRegistradas: r.VENTAS,
      ingresosVentas: r.INGRESOS_VENTAS,
      rentasActivas: r.RENTAS_ACTIVAS,
      rentasVencidas: r.RENTAS_VENCIDAS,
      unidadesRentadas: r.UNIDADES_RENTADAS,
      ingresosRentas: r.INGRESOS_RENTAS,
      porPlataforma: (byPlatform.rows ?? []).map((x) => ({
        plataforma: x.PLATAFORMA,
        productos: x.PRODUCTOS,
        unidades: x.UNIDADES,
      })),
    };
  });
}
