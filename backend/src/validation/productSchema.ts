/**
 * Validacion de datos de entrada (backend). Replica las restricciones
 * de la tabla PRODUCTOS para devolver mensajes claros antes de llegar a
 * Oracle; Oracle sigue siendo la ultima linea de defensa (CHECK, UNIQUE, FK).
 */
import { z } from "zod";

export const productSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/, "El SKU debe tener de 4 a 20 caracteres: letras, numeros o guiones"),
  nombre: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120),
  idCategoria: z.coerce.number().int().positive("Selecciona una categoria"),
  idPlataforma: z.coerce.number().int().positive("Selecciona una plataforma"),
  precio: z.coerce.number().min(0, "El precio no puede ser negativo").max(99999999.99),
  stock: z.coerce.number().int("El stock debe ser entero").min(0, "El stock no puede ser negativo").max(99999999),
  stockMinimo: z.coerce.number().int().min(0).max(99999999).default(5),
});

export type ProductInput = z.infer<typeof productSchema>;
