/** Validacion de clientes, ventas, rentas y devoluciones. */
import { z } from "zod";
import { itemsSchema, operationKey } from "./common";

export const clientSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120, "Maximo 120 caracteres"),
  telefono: z
    .string()
    .transform((v) => v.replace(/[\s()-]/g, ""))
    .pipe(z.string().regex(/^[0-9]{10}$/, "El telefono debe tener 10 digitos")),
  email: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toLowerCase() || null : (v ?? null)),
    z.string().max(120).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Correo electronico invalido").nullable(),
  ),
});

export const saleSchema = z.object({
  idCliente: z.coerce.number().int().positive("Selecciona un cliente").max(9_999_999_999),
  claveOperacion: operationKey,
  items: itemsSchema,
});

export const rentalSchema = saleSchema.extend({
  dias: z.coerce.number().int("Los dias deben ser enteros").min(1, "Minimo 1 dia").max(30, "Maximo 30 dias"),
});

/** Sin "items" se devuelven todas las unidades pendientes de la renta. */
export const returnSchema = z.object({ items: itemsSchema.optional() });

export type ClientInput = z.infer<typeof clientSchema>;
export type SaleInput = z.infer<typeof saleSchema>;
export type RentalInput = z.infer<typeof rentalSchema>;
export type ReturnInput = z.infer<typeof returnSchema>;
