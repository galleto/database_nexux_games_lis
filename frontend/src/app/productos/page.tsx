"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Modal } from "@/components/Modal";
import { ProductForm } from "@/components/ProductForm";
import { useToast } from "@/components/Toast";
import { api, integer, money, type Option, type Product, type ProductInput } from "@/lib/api";

/**
 * Modulo de productos: SELECT, INSERT, UPDATE y DELETE sobre la tabla
 * PRODUCTOS de Oracle a traves de la API REST.
 */
export default function ProductsPage() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [platforms, setPlatforms] = useState<Option[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      setProducts(await api.products(q));
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([api.categories(), api.platforms()])
      .then(([c, p]) => {
        setCategories(c);
        setPlatforms(p);
      })
      .catch((e) => setLoadError((e as Error).message));
  }, []);

  // Busqueda con pequeno retraso para no consultar Oracle en cada tecla
  useEffect(() => {
    const t = setTimeout(() => load(query), 250);
    return () => clearTimeout(t);
  }, [query, load]);

  const save = async (data: ProductInput) => {
    if (editing === "new") {
      const p = await api.createProduct(data);
      toast("success", `Producto "${p.nombre}" registrado con ID ${p.id}.`);
    } else if (editing) {
      const p = await api.updateProduct(editing.id, data);
      toast("success", `Producto "${p.nombre}" actualizado.`);
    }
    setEditing(null);
    await load(query);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await api.deleteProduct(deleting.id);
      toast("success", `Producto "${deleting.nombre}" eliminado.`);
      setDeleting(null);
      await load(query);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Catalogo · Tabla PRODUCTOS"
        title="Productos"
        description="Alta, consulta, modificacion y baja de videojuegos registrados en Oracle."
        actions={
          <button
            onClick={() => setEditing("new")}
            className="flex items-center gap-2 rounded-md bg-signal px-4 py-2 text-sm font-medium text-ink-950 hover:bg-signal/90"
          >
            <Plus size={16} aria-hidden /> Nuevo producto
          </button>
        }
      />

      <div className="px-6 py-6 lg:px-10">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block w-full sm:max-w-sm">
            <span className="sr-only">Buscar productos</span>
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o SKU"
              className="w-full rounded-md border border-ink-700 bg-ink-900 py-2 pr-3 pl-9 text-sm text-white placeholder:text-mute hover:border-ink-600"
            />
          </label>
          <div className="flex items-center gap-3 text-xs text-mute">
            <span className="font-mono">{loading ? "Consultando Oracle..." : `${products.length} registros`}</span>
            <button onClick={() => load(query)} aria-label="Recargar" className="rounded p-1.5 hover:bg-ink-800 hover:text-white">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {loadError && (
          <div role="alert" className="mb-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            {loadError}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-ink-800 text-left font-mono text-[10px] tracking-wider text-mute uppercase">
                <th className="px-4 py-3 font-normal">ID</th>
                <th className="px-4 py-3 font-normal">SKU</th>
                <th className="px-4 py-3 font-normal">Producto</th>
                <th className="px-4 py-3 font-normal">Categoria</th>
                <th className="px-4 py-3 font-normal">Plataforma</th>
                <th className="px-4 py-3 text-right font-normal">Precio</th>
                <th className="px-4 py-3 text-right font-normal">Stock</th>
                <th className="px-4 py-3 font-normal">Registro</th>
                <th className="px-4 py-3 text-right font-normal">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-ink-800/70 last:border-0 hover:bg-ink-850">
                  <td className="px-4 py-3 font-mono text-xs text-mute">{p.id}</td>
                  <td className="px-4 py-3 font-mono text-xs text-mute">{p.sku}</td>
                  <td className="px-4 py-3 font-medium text-white">{p.nombre}</td>
                  <td className="px-4 py-3 text-soft">{p.categoria}</td>
                  <td className="px-4 py-3 text-soft">{p.plataforma}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-soft">{money.format(p.precio)}</td>
                  <td className="px-4 py-3 text-right">
                    <StockBadge stock={p.stock} min={p.stockMinimo} />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-mute">
                    {new Date(p.fechaRegistro).toLocaleDateString("es-MX")}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => setEditing(p)}
                        aria-label={`Editar ${p.nombre}`}
                        className="rounded p-1.5 text-mute hover:bg-ink-800 hover:text-signal"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setDeleting(p)}
                        aria-label={`Eliminar ${p.nombre}`}
                        className="rounded p-1.5 text-mute hover:bg-ink-800 hover:text-danger"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && products.length === 0 && !loadError && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-mute">
                    {query ? `Sin resultados para "${query}".` : "No hay productos registrados."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Registrar producto" : `Editar producto #${editing?.id ?? ""}`}
      >
        {editing !== null && (
          <ProductForm
            key={editing === "new" ? "new" : editing.id}
            initial={editing === "new" ? undefined : editing}
            categories={categories}
            platforms={platforms}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>

      <Modal open={deleting !== null} onClose={() => setDeleting(null)} title="Eliminar producto" width="max-w-md">
        {deleting && (
          <>
            <div className="px-5 py-5 text-sm text-soft">
              <p>
                Se eliminara permanentemente de Oracle el registro{" "}
                <span className="font-medium text-white">{deleting.nombre}</span> ({deleting.plataforma}).
              </p>
              <p className="mt-3 rounded-md border border-ink-800 bg-ink-950 px-3 py-2 font-mono text-xs text-mute">
                DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = {deleting.id}
              </p>
              <p className="mt-3 text-mute">Esta accion no se puede deshacer.</p>
            </div>
            <div className="flex justify-end gap-2 border-t border-ink-800 px-5 py-4">
              <button onClick={() => setDeleting(null)} className="rounded-md px-4 py-2 text-sm text-soft hover:bg-ink-800">
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                disabled={busyDelete}
                className="rounded-md bg-danger px-4 py-2 text-sm font-medium text-ink-950 hover:bg-danger/90 disabled:opacity-60"
              >
                {busyDelete ? "Eliminando..." : "Eliminar"}
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}

function StockBadge({ stock, min }: { stock: number; min: number }) {
  const tone =
    stock === 0
      ? "border-danger/40 text-danger"
      : stock <= min
        ? "border-warn/40 text-warn"
        : "border-ink-700 text-soft";
  return (
    <span className={`inline-block min-w-12 rounded border px-2 py-0.5 text-center font-mono text-xs ${tone}`}>
      {integer.format(stock)}
    </span>
  );
}
