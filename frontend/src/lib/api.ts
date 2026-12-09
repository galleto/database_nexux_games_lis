/**
 * Cliente HTTP del frontend. Todas las llamadas van a /api/* (mismo origen);
 * Next.js las reenvia al backend Express, que es el unico que habla con Oracle.
 */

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
  /** Unidades fisicas de la tienda, incluidas las rentadas. */
  stockTotal: number;
  /** Unidades rentadas en este momento. */
  rentadas: number;
  stockMinimo: number;
  fechaRegistro: string;
}

export type ProductInput = Pick<
  Product,
  "sku" | "nombre" | "idCategoria" | "idPlataforma" | "precio" | "precioRentaDia" | "stockTotal" | "stockMinimo"
>;

export interface Option {
  id: number;
  nombre: string;
}

export interface Stats {
  totalProductos: number;
  totalUnidades: number;
  valorInventario: number;
  stockBajo: number;
  sinStock: number;
  unidadesFisicas: number;
  ventasRegistradas: number;
  ingresosVentas: number;
  rentasActivas: number;
  rentasVencidas: number;
  unidadesRentadas: number;
  ingresosRentas: number;
  porPlataforma: { plataforma: string; productos: number; unidades: number }[];
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Client {
  id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  fechaRegistro: string;
  ventas: number;
  rentas: number;
  rentasActivas: number;
}

export type ClientInput = Pick<Client, "nombre" | "telefono" | "email">;

/** Renglon que envia el formulario: solo producto y cantidad; el precio lo pone Oracle. */
export interface LineInput {
  idProducto: number;
  cantidad: number;
}

export interface SaleLine {
  idProducto: number;
  sku: string;
  nombre: string;
  plataforma: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface Sale {
  id: number;
  fecha: string;
  idCliente: number;
  cliente: string;
  unidades: number;
  total: number;
  repetida?: boolean;
  detalle?: SaleLine[];
}

export type RentalStatus = "ACTIVA" | "DEVUELTA" | "CANCELADA";

export interface RentalLine {
  idProducto: number;
  sku: string;
  nombre: string;
  plataforma: string;
  cantidad: number;
  devueltas: number;
  pendientes: number;
  precioDia: number;
  dias: number;
  subtotal: number;
}

export interface Rental {
  id: number;
  fechaRenta: string;
  dias: number;
  fechaLimite: string;
  estado: RentalStatus;
  vencida: boolean;
  diasAtraso: number;
  idCliente: number;
  cliente: string;
  telefono: string;
  unidades: number;
  pendientes: number;
  total: number;
  recargo: number;
  fechaCierre: string | null;
  repetida?: boolean;
  detalle?: RentalLine[];
}

export interface ReturnResult {
  rental: Rental;
  unidades: number;
  diasAtraso: number;
  recargo: number;
}

export interface Health {
  status: string;
  database: string;
  driver: string;
  driverVersion: string;
  thinMode: boolean;
  /** "cloud" (Oracle Autonomous Database) o "local" (Oracle XE). */
  environment?: string;
  oracle: { USUARIO: string; SERVICIO: string; serverVersion: string };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: { campo: string; mensaje: string }[],
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
      cache: "no-store",
    });
  } catch {
    throw new ApiError("No se pudo contactar al servidor", 0);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      res.status >= 500 && !body.error
        ? "El servidor de la API no responde. Verifica que el backend este en ejecucion."
        : (body.error ?? `Error ${res.status}`);
    throw new ApiError(message, res.status, body.details);
  }
  return body as T;
}

export const api = {
  health: () => request<Health>("/health"),
  stats: () => request<Stats>("/stats"),
  categories: () => request<Option[]>("/categories"),
  platforms: () => request<Option[]>("/platforms"),
  products: (q?: string) =>
    request<Product[]>(`/products${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createProduct: (data: ProductInput) =>
    request<Product>("/products", { method: "POST", body: JSON.stringify(data) }),
  updateProduct: (id: number, data: ProductInput) =>
    request<Product>(`/products/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteProduct: (id: number) => request<void>(`/products/${id}`, { method: "DELETE" }),

  clients: (q = "", limit = 50, offset = 0) =>
    request<Page<Client>>(`/clients?${params({ q, limit, offset })}`),
  createClient: (data: ClientInput) => request<Client>("/clients", { method: "POST", body: JSON.stringify(data) }),
  updateClient: (id: number, data: ClientInput) =>
    request<Client>(`/clients/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteClient: (id: number) => request<void>(`/clients/${id}`, { method: "DELETE" }),

  sales: (q = "", limit = 10, offset = 0) => request<Page<Sale>>(`/sales?${params({ q, limit, offset })}`),
  sale: (id: number) => request<Sale>(`/sales/${id}`),
  createSale: (data: { idCliente: number; claveOperacion: string; items: LineInput[] }) =>
    request<Sale>("/sales", { method: "POST", body: JSON.stringify(data) }),

  rentals: (estado = "", q = "", limit = 20, offset = 0) =>
    request<Page<Rental>>(`/rentals?${params({ estado, q, limit, offset })}`),
  rental: (id: number) => request<Rental>(`/rentals/${id}`),
  createRental: (data: { idCliente: number; claveOperacion: string; dias: number; items: LineInput[] }) =>
    request<Rental>("/rentals", { method: "POST", body: JSON.stringify(data) }),
  returnRental: (id: number, items?: LineInput[]) =>
    request<ReturnResult>(`/rentals/${id}/returns`, { method: "POST", body: JSON.stringify(items ? { items } : {}) }),
  cancelRental: (id: number) => request<Rental>(`/rentals/${id}/cancel`, { method: "POST" }),
};

function params(values: Record<string, string | number>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v !== "" && v !== undefined) p.set(k, String(v));
  return p.toString();
}

/**
 * Clave unica de una operacion (UUID). Se genera una por borrador de venta o
 * renta: si la misma solicitud se envia dos veces, la API no la duplica.
 */
export function newOperationKey(): string {
  return crypto.randomUUID();
}

/**
 * Las fechas de ventas y rentas llegan como hora local de Saltillo sin zona
 * ("2026-12-09T12:34:00"). Se construyen con sus mismas partes para que el
 * navegador no las desplace por la zona horaria.
 */
function parseLocal(value: string): Date {
  const [d, t = "00:00:00"] = value.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, mi, s] = t.split(":").map(Number);
  return new Date(y, m - 1, day, h, mi, s);
}

export const formatDate = (value: string) =>
  parseLocal(value).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

export const formatDateTime = (value: string) =>
  parseLocal(value).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Fecha de hoy en Saltillo (YYYY-MM-DD), la misma referencia que usa Oracle para las rentas. */
export function todayInStore(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Monterrey" }).format(new Date());
}

/** Suma dias naturales a una fecha YYYY-MM-DD. */
export function addDays(isoDate: string, days: number): string {
  const d = parseLocal(isoDate);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const integer = new Intl.NumberFormat("es-MX");
