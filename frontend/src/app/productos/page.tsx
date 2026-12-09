"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LayoutGrid, Pencil, Plus, RefreshCw, Rows3, Search, Trash2, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Modal } from "@/components/Modal";
import { ProductForm } from "@/components/ProductForm";
import { GameCover } from "@/components/GameCover";
import { CoverSkeleton, EmptyState, ErrorPanel } from "@/components/StatePanels";
import { useToast } from "@/components/Toast";
import { api, integer, money, type Option, type Product, type ProductInput } from "@/lib/api";
import { platformTheme } from "@/lib/platform";

type Sort = "recientes" | "nombre" | "precio-asc" | "precio-desc" | "stock";
type View = "cuadricula" | "tabla";

const SORTS: { value: Sort; label: string }[] = [
  { value: "recientes", label: "Más recientes" },
  { value: "nombre", label: "Nombre (A-Z)" },
  { value: "precio-asc", label: "Precio: menor a mayor" },
  { value: "precio-desc", label: "Precio: mayor a menor" },
  { value: "stock", label: "Menos disponibles" },
];

/**
 * Catalogo: SELECT, INSERT, UPDATE y DELETE sobre la tabla PRODUCTOS de Oracle
 * a traves de la API REST.
 * - La busqueda por texto se ejecuta en Oracle (GET /api/products?q=, LIKE con bind variable).
 * - Plataforma, categoria y orden filtran la lista ya recibida, en el navegador.
 */
export default function ProductsPage() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [platforms, setPlatforms] = useState<Option[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [platform, setPlatform] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<Sort>("recientes");
  const [view, setView] = useState<View>("cuadricula");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      setProducts(await api.products(q));
      setLoaded(true);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOptions = useCallback(() => {
    Promise.all([api.categories(), api.platforms()])
      .then(([c, p]) => {
        setCategories(c);
        setPlatforms(p);
      })
      .catch((e) => setLoadError((e as Error).message));
  }, []);

  // Busqueda inicial desde la URL (?q=), p. ej. al llegar desde Inicio.
  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get("q") ?? "");
    loadOptions();
  }, [loadOptions]);

  // Busqueda con un pequeno retraso para no consultar Oracle en cada tecla.
  useEffect(() => {
    if (query === null) return;
    const t = setTimeout(() => load(query), 250);
    return () => clearTimeout(t);
  }, [query, load]);

  const visible = useMemo(() => {
    const list = products.filter((p) => (!platform || p.plataforma === platform) && (!category || p.categoria === category));
    const by: Record<Sort, (a: Product, b: Product) => number> = {
      recientes: (a, b) => b.id - a.id,
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
      "precio-asc": (a, b) => a.precio - b.precio,
      "precio-desc": (a, b) => b.precio - a.precio,
      stock: (a, b) => a.stock - b.stock,
    };
    return list.sort(by[sort]);
  }, [products, platform, category, sort]);

  const filtersActive = Boolean(platform || category || query);
  const clearFilters = () => {
    setPlatform("");
    setCategory("");
    setQuery("");
  };

  const save = async (data: ProductInput) => {
    if (editing === "new") {
      const p = await api.createProduct(data);
      toast("success", `Producto "${p.nombre}" registrado con ID ${p.id}.`);
    } else if (editing) {
      const p = await api.updateProduct(editing.id, data);
      toast("success", `Producto "${p.nombre}" actualizado.`);
    }
    setEditing(null);
    await load(query ?? "");
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await api.deleteProduct(deleting.id);
      toast("success", `Producto "${deleting.nombre}" eliminado.`);
      setDeleting(null);
      await load(query ?? "");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Catálogo"
        description="Consulta, registra, modifica y elimina los videojuegos de la tabla PRODUCTOS en Oracle: precio de venta, precio de renta por día y unidades."
        actions={
          <button
            onClick={() => setEditing("new")}
            className="flex items-center gap-2 rounded-lg bg-plasma px-4 py-2.5 text-sm font-semibold text-plasma-ink transition-[filter] hover:brightness-110"
          >
            <Plus size={17} aria-hidden /> Nuevo producto
          </button>
        }
      />

      {/* Barra de busqueda y filtros */}
      <div className="mb-6 space-y-3 border-b border-line-soft pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative block w-full md:max-w-md">
            <span className="sr-only">Buscar productos</span>
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden />
            <input
              type="search"
              value={query ?? ""}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o SKU"
              className="w-full rounded-lg border border-line bg-deep py-2.5 pr-3 pl-10 text-sm text-ink placeholder:text-faint transition-colors hover:border-faint"
            />
          </label>

          <div className="flex items-center gap-2 md:ml-auto">
            <label className="sr-only" htmlFor="filtro-categoria">
              Filtrar por categoría
            </label>
            <select
              id="filtro-categoria"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-line bg-deep px-3 py-2.5 text-sm text-ink hover:border-faint md:flex-none"
            >
              <option value="">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.nombre}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="orden">
              Ordenar
            </label>
            <select
              id="orden"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="min-w-0 flex-1 rounded-lg border border-line bg-deep px-3 py-2.5 text-sm text-ink hover:border-faint md:flex-none"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <div className="hidden rounded-lg border border-line bg-deep p-0.5 sm:flex" role="group" aria-label="Vista">
              <ViewButton active={view === "cuadricula"} onClick={() => setView("cuadricula")} label="Cuadrícula">
                <LayoutGrid size={16} />
              </ViewButton>
              <ViewButton active={view === "tabla"} onClick={() => setView("tabla")} label="Tabla">
                <Rows3 size={16} />
              </ViewButton>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por plataforma">
            <Chip active={!platform} onClick={() => setPlatform("")}>
              Todas
            </Chip>
            {platforms.map((p) => (
              <Chip key={p.id} active={platform === p.nombre} color={platformTheme(p.nombre).color} onClick={() => setPlatform(platform === p.nombre ? "" : p.nombre)}>
                {p.nombre}
              </Chip>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 text-sm text-mute">
            <span aria-live="polite">
              {loading ? "Consultando Oracle…" : `${visible.length} de ${products.length} ${products.length === 1 ? "producto" : "productos"}`}
            </span>
            {filtersActive && (
              <button onClick={clearFilters} className="flex items-center gap-1 text-plasma hover:underline">
                <X size={14} aria-hidden /> Limpiar filtros
              </button>
            )}
            <button onClick={() => load(query ?? "")} aria-label="Recargar" className="rounded-md p-1.5 transition-colors hover:bg-raise hover:text-ink">
              <RefreshCw size={16} className={loading ? "animate-spin motion-reduce:animate-none" : ""} />
            </button>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="mb-6">
          <ErrorPanel
            message={loadError}
            onRetry={() => {
              loadOptions();
              load(query ?? "");
            }}
          />
        </div>
      )}

      {!loaded && !loadError ? (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" aria-label="Cargando productos">
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i}>
              <CoverSkeleton />
              <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-raise motion-reduce:animate-none" />
            </li>
          ))}
        </ul>
      ) : loaded && visible.length === 0 ? (
        <EmptyState
          title={filtersActive ? "Ningún producto coincide con la búsqueda" : "Todavía no hay productos"}
          action={
            filtersActive ? (
              <button onClick={clearFilters} className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-faint">
                Limpiar filtros
              </button>
            ) : (
              <button onClick={() => setEditing("new")} className="rounded-lg bg-plasma px-4 py-2 text-sm font-semibold text-plasma-ink">
                Registrar el primer producto
              </button>
            )
          }
        >
          {filtersActive
            ? query
              ? `Oracle no devolvió resultados para "${query}" con los filtros seleccionados.`
              : "Prueba con otra plataforma o categoría."
            : "Los productos que registres se guardan en la tabla PRODUCTOS de Oracle."}
        </EmptyState>
      ) : view === "cuadricula" ? (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {visible.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} onEdit={() => setEditing(p)} onDelete={() => setDeleting(p)} />
            </li>
          ))}
        </ul>
      ) : (
        <ProductTable products={visible} onEdit={setEditing} onDelete={setDeleting} />
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Registrar producto" : `Editar producto #${editing?.id ?? ""}`}
        width="max-w-2xl"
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
            <div className="flex gap-4 px-6 py-6 text-sm text-mute">
              <GameCover
                sku={deleting.sku}
                nombre={deleting.nombre}
                plataforma={deleting.plataforma}
                categoria={deleting.categoria}
                className="w-20 shrink-0 [&_p]:hidden"
                decorative
              />
              <div className="min-w-0">
                <p className="text-ink">
                  Se eliminará de Oracle <span className="font-semibold">{deleting.nombre}</span> ({deleting.plataforma}).
                </p>
                <p className="mt-3 rounded-lg border border-line-soft bg-abyss px-3 py-2 font-mono text-xs break-all text-mute">
                  DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = {deleting.id}
                </p>
                <p className="mt-3">Esta acción no se puede deshacer.</p>
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:justify-end">
              <button onClick={() => setDeleting(null)} className="rounded-lg px-4 py-2.5 text-sm text-mute transition-colors hover:bg-raise hover:text-ink">
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                disabled={busyDelete}
                className="rounded-lg bg-danger px-5 py-2.5 text-sm font-semibold text-abyss transition-[filter,opacity] hover:brightness-110 disabled:opacity-60"
              >
                {busyDelete ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}

function ProductCard({ product: p, onEdit, onDelete }: { product: Product; onEdit: () => void; onDelete: () => void }) {
  return (
    <article>
      <button
        onClick={onEdit}
        tabIndex={-1}
        aria-hidden
        className="block w-full rounded-lg text-left transition-transform duration-200 hover:-translate-y-1 motion-reduce:hover:translate-y-0"
      >
        <GameCover sku={p.sku} nombre={p.nombre} plataforma={p.plataforma} categoria={p.categoria} agotado={p.stock === 0} />
      </button>
      <div className="mt-3">
        <h3 className="line-clamp-2 text-sm leading-snug font-medium text-ink">{p.nombre}</h3>
        <p className="mt-0.5 text-xs text-mute">{p.categoria}</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="font-display text-sm font-semibold text-ink tabular-nums">{money.format(p.precio)}</span>
          <StockBadge stock={p.stock} min={p.stockMinimo} />
        </div>
        <p className="mt-1 flex justify-between gap-2 text-[11px] text-mute tabular-nums">
          <span>{p.precioRentaDia === null ? "No se renta" : `Renta ${money.format(p.precioRentaDia)}/día`}</span>
          <span title="Disponibles de las unidades totales">
            {p.stock}/{p.stockTotal}
            {p.rentadas > 0 ? ` · ${p.rentadas} rentada${p.rentadas === 1 ? "" : "s"}` : ""}
          </span>
        </p>
        <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-2">
          <span className="truncate font-mono text-[11px] text-faint">{p.sku}</span>
          <div className="flex shrink-0">
            <IconButton label={`Editar ${p.nombre}`} onClick={onEdit} tone="plasma">
              <Pencil size={15} />
            </IconButton>
            <IconButton label={`Eliminar ${p.nombre}`} onClick={onDelete} tone="danger">
              <Trash2 size={15} />
            </IconButton>
          </div>
        </div>
      </div>
    </article>
  );
}

function ProductTable({ products, onEdit, onDelete }: { products: Product[]; onEdit: (p: Product) => void; onDelete: (p: Product) => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line-soft bg-deep">
      <table className="w-full min-w-[940px] text-sm">
        <thead>
          <tr className="border-b border-line-soft text-left text-xs text-mute">
            <th className="px-4 py-3 font-medium">ID</th>
            <th className="px-4 py-3 font-medium">Producto</th>
            <th className="px-4 py-3 font-medium">SKU</th>
            <th className="px-4 py-3 font-medium">Categoría</th>
            <th className="px-4 py-3 font-medium">Plataforma</th>
            <th className="px-4 py-3 text-right font-medium">Venta</th>
            <th className="px-4 py-3 text-right font-medium">Renta/día</th>
            <th className="px-4 py-3 text-right font-medium">Disponibles</th>
            <th className="px-4 py-3 font-medium">Registro</th>
            <th className="px-4 py-3">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className="border-b border-line-soft/70 transition-colors last:border-0 hover:bg-raise/50">
              <td className="px-4 py-3 font-mono text-xs text-faint">{p.id}</td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <GameCover sku={p.sku} nombre={p.nombre} plataforma={p.plataforma} categoria={p.categoria} className="w-8 shrink-0 rounded [&_p]:hidden" decorative />
                  <span className="font-medium text-ink">{p.nombre}</span>
                </div>
              </td>
              <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-mute">{p.sku}</td>
              <td className="px-4 py-3 text-mute">{p.categoria}</td>
              <td className="px-4 py-3">
                <span className="inline-flex items-center gap-2 whitespace-nowrap text-mute">
                  <span className="h-2 w-2 rounded-full" style={{ background: platformTheme(p.plataforma).color }} aria-hidden />
                  {p.plataforma}
                </span>
              </td>
              <td className="px-4 py-3 text-right text-ink tabular-nums">{money.format(p.precio)}</td>
              <td className="px-4 py-3 text-right text-mute tabular-nums">{p.precioRentaDia === null ? "—" : money.format(p.precioRentaDia)}</td>
              <td className="px-4 py-3 text-right">
                <StockBadge stock={p.stock} min={p.stockMinimo} />
                <span className="mt-0.5 block text-[11px] text-faint tabular-nums">
                  de {p.stockTotal}
                  {p.rentadas > 0 ? `, ${p.rentadas} rentada${p.rentadas === 1 ? "" : "s"}` : ""}
                </span>
              </td>
              <td className="px-4 py-3 text-xs text-mute">{new Date(p.fechaRegistro).toLocaleDateString("es-MX")}</td>
              <td className="px-4 py-3">
                <div className="flex justify-end">
                  <IconButton label={`Editar ${p.nombre}`} onClick={() => onEdit(p)} tone="plasma">
                    <Pencil size={15} />
                  </IconButton>
                  <IconButton label={`Eliminar ${p.nombre}`} onClick={() => onDelete(p)} tone="danger">
                    <Trash2 size={15} />
                  </IconButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StockBadge({ stock, min }: { stock: number; min: number }) {
  const [tone, text] =
    stock === 0
      ? ["bg-danger/12 text-danger", "Agotado"]
      : stock <= min
        ? ["bg-warn/12 text-warn", `Quedan ${integer.format(stock)}`]
        : ["bg-ok/10 text-ok", `${integer.format(stock)} disponibles`];
  return <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums ${tone}`}>{text}</span>;
}

function Chip({ active, color, onClick, children }: { active: boolean; color?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] transition-colors ${
        active ? "border-ink/40 bg-raise text-ink" : "border-line text-mute hover:border-faint hover:text-ink"
      }`}
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />}
      {children}
    </button>
  );
}

function ViewButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      aria-label={`Vista de ${label.toLowerCase()}`}
      title={label}
      className={`rounded-md p-2 transition-colors ${active ? "bg-raise text-ink" : "text-faint hover:text-ink"}`}
    >
      {children}
    </button>
  );
}

function IconButton({ label, onClick, tone, children }: { label: string; onClick: () => void; tone: "plasma" | "danger"; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`rounded-md p-1.5 text-faint transition-colors hover:bg-raise ${tone === "plasma" ? "hover:text-plasma" : "hover:text-danger"}`}
    >
      {children}
    </button>
  );
}
