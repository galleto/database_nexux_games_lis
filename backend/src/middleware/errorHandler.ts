/**
 * Manejo centralizado de errores. Convierte los errores de Oracle (ORA-xxxxx)
 * en respuestas HTTP comprensibles, sin exponer detalles internos.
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

const ORACLE_ERRORS: Record<number, { status: number; message: string }> = {
  1: { status: 409, message: "Ya existe un registro con ese valor unico (por ejemplo, el SKU)" },
  1400: { status: 400, message: "Falta un campo obligatorio" },
  2290: { status: 400, message: "Un valor no cumple una restriccion CHECK de la tabla" },
  2291: { status: 400, message: "La categoria o plataforma seleccionada no existe" },
  2292: { status: 409, message: "No se puede eliminar: el registro esta referenciado por otra tabla" },
  12899: { status: 400, message: "Un valor excede la longitud permitida" },
};

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  const errorNum = (err as { errorNum?: number }).errorNum;
  if (errorNum && ORACLE_ERRORS[errorNum]) {
    const { status, message } = ORACLE_ERRORS[errorNum];
    res.status(status).json({ error: message, oracle: `ORA-${String(errorNum).padStart(5, "0")}` });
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
