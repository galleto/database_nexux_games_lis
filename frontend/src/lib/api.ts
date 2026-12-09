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
  precio: number;
  stock: number;
  stockMinimo: number;
  fechaRegistro: string;
}

export type ProductInput = Pick<
  Product,
  "sku" | "nombre" | "idCategoria" | "idPlataforma" | "precio" | "stock" | "stockMinimo"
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
  porPlataforma: { plataforma: string; productos: number; unidades: number }[];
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
};

export const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const integer = new Intl.NumberFormat("es-MX");
