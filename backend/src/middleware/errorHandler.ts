/**
 * Manejo centralizado de errores. Convierte los errores de Oracle (ORA-xxxxx)
 * en respuestas HTTP comprensibles, sin exponer detalles internos: al cliente
 * solo llegan un mensaje y el codigo ORA; el nombre de la restriccion se usa
 * aqui para elegir el mensaje, pero no se envia.
 */
import type { NextFunction, Request, Response } from "express";
import { describeOracleError, isOracleUnavailable } from "../config/db";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

type Mapped = { status: number; message: string };

/** Mensaje generico por codigo de error de Oracle. */
const ORACLE_ERRORS: Record<number, Mapped> = {
  1: { status: 409, message: "Ya existe un registro con ese valor unico (por ejemplo, el SKU)" },
  54: { status: 409, message: "El registro está ocupado por otra operación. Intenta de nuevo." },
  60: { status: 409, message: "Dos operaciones chocaron al mismo tiempo. Intenta de nuevo." },
  1400: { status: 400, message: "Falta un campo obligatorio" },
  2290: { status: 400, message: "Un valor no cumple una restriccion CHECK de la tabla" },
  2291: { status: 400, message: "La categoria o plataforma seleccionada no existe" },
  2292: { status: 409, message: "No se puede eliminar: el registro esta referenciado por otra tabla" },
  12899: { status: 400, message: "Un valor excede la longitud permitida" },
  30006: { status: 409, message: "El registro está ocupado por otra operación. Intenta de nuevo." },
};

/** Mensaje especifico por codigo y restriccion (ORA-xxxxx + nombre de la restriccion). */
const CONSTRAINT_ERRORS: Record<string, Mapped> = {
  "1:UQ_PRODUCTOS_SKU": { status: 409, message: "Ya existe un registro con ese valor unico (por ejemplo, el SKU)" },
  "1:UQ_CLIENTES_TELEFONO": { status: 409, message: "Ya existe un cliente con ese teléfono" },
  "1:UQ_CLIENTES_EMAIL": { status: 409, message: "Ya existe un cliente con ese correo electrónico" },
  "1:PK_DETALLE_VENTAS": { status: 400, message: "Un producto aparece dos veces en la venta" },
  "1:PK_DETALLE_RENTAS": { status: 400, message: "Un producto aparece dos veces en la renta" },
  "2291:FK_VENTAS_CLIENTE": { status: 400, message: "El cliente seleccionado no existe" },
  "2291:FK_RENTAS_CLIENTE": { status: 400, message: "El cliente seleccionado no existe" },
  "2291:FK_DET_VENTAS_PRODUCTO": { status: 400, message: "Uno de los productos no existe" },
  "2291:FK_DET_RENTAS_PRODUCTO": { status: 400, message: "Uno de los productos no existe" },
  "2292:FK_VENTAS_CLIENTE": { status: 409, message: "No se puede eliminar el cliente: tiene ventas o rentas registradas" },
  "2292:FK_RENTAS_CLIENTE": { status: 409, message: "No se puede eliminar el cliente: tiene ventas o rentas registradas" },
  "2292:FK_DET_VENTAS_PRODUCTO": { status: 409, message: "No se puede eliminar el producto: tiene ventas o rentas registradas" },
  "2292:FK_DET_RENTAS_PRODUCTO": { status: 409, message: "No se puede eliminar el producto: tiene ventas o rentas registradas" },
  "2290:CK_PRODUCTOS_STOCK": {
    status: 409,
    message: "Las unidades totales no pueden ser menores que las unidades que están rentadas",
  },
  "2290:CK_PRODUCTOS_DISPONIBLE": {
    status: 409,
    message: "Las unidades disponibles no pueden superar las unidades totales",
  },
};

/** Extrae el nombre de la restriccion de mensajes como "ORA-00001: ... (NEXUS_APP.UQ_X) ...". */
function constraintName(err: unknown): string | undefined {
  const m = /\(([A-Z0-9_$#]+)\.([A-Z0-9_$#]+)\)/.exec(String((err as { message?: string }).message ?? ""));
  return m?.[2];
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  const errorNum = (err as { errorNum?: number }).errorNum;
  const mapped = errorNum ? (CONSTRAINT_ERRORS[`${errorNum}:${constraintName(err)}`] ?? ORACLE_ERRORS[errorNum]) : undefined;
  if (errorNum && mapped) {
    res.status(mapped.status).json({ error: mapped.message, oracle: `ORA-${String(errorNum).padStart(5, "0")}` });
    return;
  }
  if ((err as { type?: string }).type === "entity.parse.failed") {
    res.status(400).json({ error: "El cuerpo de la peticion no es JSON valido" });
    return;
  }
  if (isOracleUnavailable(err)) {
    // Oracle inalcanzable o pool sin conexiones: 503 y detalle tecnico (sin secretos) en el log.
    console.error(`[oracle] Base de datos no disponible -> ${describeOracleError(err)}`);
    res.status(503).json({ error: "Base de datos no disponible. Intenta de nuevo en unos segundos." });
    return;
  }
  console.error(`[error] ${describeOracleError(err)}`);
  res.status(500).json({ error: "Error interno del servidor" });
}
