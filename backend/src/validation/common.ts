/** Validaciones compartidas por los controladores. */
import { z } from "zod";
import { HttpError } from "../middleware/errorHandler";

/** Valida con Zod y responde 400 con la lista de campos invalidos. */
export function parseWith<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(
      400,
      "Datos invalidos",
      parsed.error.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message })),
    );
  }
  return parsed.data;
}

export function parseId(raw: unknown): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0 || id > 9_999_999_999) throw new HttpError(400, "El ID debe ser un entero positivo");
  return id;
}

/** Paginacion de los listados: limit de 1 a 100 (50 por defecto) y offset >= 0. */
export function parsePage(query: Record<string, unknown>): { limit: number; offset: number } {
  const limit = Number(query.limit ?? 50);
  const offset = Number(query.offset ?? 0);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new HttpError(400, "limit debe ser un entero de 1 a 100");
  if (!Number.isInteger(offset) || offset < 0) throw new HttpError(400, "offset debe ser un entero mayor o igual a 0");
  return { limit, offset };
}

export function parseSearch(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const q = raw.trim();
  if (q.length > 60) throw new HttpError(400, "La busqueda admite hasta 60 caracteres");
  return q || undefined;
}

/** Renglones de una venta o renta: de 1 a 20 productos distintos, cantidades de 1 a 99. */
export const itemsSchema = z
  .array(
    z.object({
      idProducto: z.coerce.number().int().positive("Producto invalido").max(9_999_999_999),
      cantidad: z.coerce.number().int("La cantidad debe ser entera").min(1, "La cantidad minima es 1").max(99, "La cantidad maxima es 99"),
    }),
  )
  .min(1, "Agrega al menos un producto")
  .max(20, "Maximo 20 productos por operacion")
  .refine((xs) => new Set(xs.map((x) => x.idProducto)).size === xs.length, "Cada producto debe aparecer una sola vez");

/** Clave unica de la operacion (UUID que genera el navegador) para no duplicar una solicitud repetida. */
export const operationKey = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, "claveOperacion debe ser un UUID");
