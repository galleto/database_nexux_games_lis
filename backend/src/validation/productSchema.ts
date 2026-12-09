/**
 * Validacion de datos de entrada (backend). Replica las restricciones
 * de la tabla PRODUCTOS para devolver mensajes claros antes de llegar a
 * Oracle; Oracle sigue siendo la ultima linea de defensa (CHECK, UNIQUE, FK).
 *
 * stockTotal = unidades fisicas de la tienda. El disponible (STOCK) no se
 * escribe directamente: lo calcula el repositorio (ver productRepository).
 * Por compatibilidad con clientes anteriores, "stock" se acepta como
 * sinonimo de stockTotal.
 */
import { z } from "zod";

const optionalPrice = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? null : Number(v)),
  z.number().positive("El precio de renta debe ser mayor que 0").max(99999999.99).nullable(),
);

const units = z.coerce.number().int("Las unidades deben ser enteras").min(0, "Las unidades no pueden ser negativas").max(99999999);

export const productSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{4,20}$/, "El SKU debe tener de 4 a 20 caracteres: letras, numeros o guiones"),
    nombre: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120),
    idCategoria: z.coerce.number().int().positive("Selecciona una categoria"),
    idPlataforma: z.coerce.number().int().positive("Selecciona una plataforma"),
    precio: z.coerce.number().min(0, "El precio no puede ser negativo").max(99999999.99),
    precioRentaDia: optionalPrice.optional(),
    stockTotal: units.optional(),
    stock: units.optional(),
    stockMinimo: z.coerce.number().int().min(0).max(99999999).default(5),
  })
  .superRefine((v, ctx) => {
    if (v.stockTotal === undefined && v.stock === undefined) {
      ctx.addIssue({ code: "custom", path: ["stockTotal"], message: "Indica las unidades totales" });
    }
  })
  .transform(({ stock, stockTotal, precioRentaDia, ...rest }) => ({
    ...rest,
    precioRentaDia: precioRentaDia ?? null,
    stockTotal: (stockTotal ?? stock) as number,
  }));

export type ProductInput = z.infer<typeof productSchema>;
