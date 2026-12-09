"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { GameCover } from "@/components/GameCover";
import { CoverSkeleton, ErrorPanel } from "@/components/StatePanels";
import { databaseLabel, useHealth } from "@/components/HealthProvider";
import { api, integer, money, type Product, type Stats } from "@/lib/api";
import { platformTheme } from "@/lib/platform";

/**
 * Inicio. Todas las cifras salen de Oracle:
 * - GET /api/stats    -> COUNT, SUM y agregados por plataforma (calculados en la base)
 * - GET /api/products -> SELECT con JOIN a CATEGORIAS y PLATAFORMAS
 */
export default function HomePage() {
  const { data: health } = useHealth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, p] = await Promise.all([api.stats(), api.products()]);
      setStats(s);
      setProducts(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Ultimos registros: mayor ID = asignado mas recientemente por la secuencia SEQ_PRODUCTOS.
  const latest = products ? [...products].sort((a, b) => b.id - a.id).slice(0, 5) : null;
  const restock = products?.filter((p) => p.stock <= p.stockMinimo).sort((a, b) => a.stock - b.stock) ?? [];
  const maxUnits = Math.max(1, ...(stats?.porPlataforma.map((p) => p.unidades) ?? [1]));

  return (
    <div className="space-y-10 pt-8">
      {/* Portada: la estanteria con los ultimos juegos registrados en Oracle */}
      <section className="grid items-end gap-8 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <div>
          <h1 className="font-display text-3xl leading-[1.12] font-semibold tracking-tight text-balance text-ink sm:text-4xl">
            Ventas, rentas e inventario, en tiempo real.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-mute">
            {stats
              ? `${integer.format(stats.totalProductos)} productos en ${stats.porPlataforma.length} plataformas. `
              : ""}
            Cada cifra de esta página es el resultado de una consulta a {databaseLabel(health)}.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/productos" className="rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink transition-[filter] hover:brightness-110">
              Explorar el catálogo
            </Link>
            <Link href="/arquitectura" className="rounded-lg border border-line px-5 py-2.5 text-sm text-ink transition-colors hover:border-faint">
              Cómo se conecta con Oracle
            </Link>
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-medium text-mute">Agregados recientemente</h2>
            <button onClick={load} className="flex items-center gap-1.5 text-xs text-mute transition-colors hover:text-ink">
              <RefreshCw size={13} className={loading ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
              Actualizar
            </button>
          </div>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {latest
              ? latest.map((p, i) => (
                  <li key={p.id} className={i > 2 ? "hidden sm:block" : ""}>
                    <Link href={`/productos?q=${encodeURIComponent(p.sku)}`} className="block transition-transform duration-200 hover:-translate-y-1 motion-reduce:hover:translate-y-0">
                      <GameCover sku={p.sku} nombre={p.nombre} plataforma={p.plataforma} categoria={p.categoria} agotado={p.stock === 0} />
                    </Link>
                  </li>
                ))
              : Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className={i > 2 ? "hidden sm:block" : ""}>
                    <CoverSkeleton />
                  </li>
                ))}
          </ul>
        </div>
      </section>

      {error && <ErrorPanel message={error} onRetry={load} />}

      {/* Indicadores calculados por Oracle (GET /api/stats) */}
      <section aria-label="Indicadores de la tienda" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line-soft bg-line-soft lg:grid-cols-4">
        <Figure label="Productos registrados" value={stats && integer.format(stats.totalProductos)} note="Filas en PRODUCTOS" />
        <Figure
          label="Unidades disponibles"
          value={stats && integer.format(stats.totalUnidades)}
          note={stats ? `SUM(STOCK) · ${integer.format(stats.unidadesFisicas)} físicas` : "SUM(STOCK)"}
        />
        <Figure label="Ventas registradas" value={stats && integer.format(stats.ventasRegistradas)} note="Filas en VENTAS" />
        <Figure label="Ingresos por ventas" value={stats && money.format(stats.ingresosVentas)} note="SUM(VENTAS.TOTAL)" />
        <Figure
          label="Rentas activas"
          value={stats && integer.format(stats.rentasActivas)}
          note={stats ? `${integer.format(stats.unidadesRentadas)} unidades fuera · ${stats.rentasVencidas} vencida${stats.rentasVencidas === 1 ? "" : "s"}` : ""}
          tone={stats && stats.rentasVencidas > 0 ? "warn" : undefined}
        />
        <Figure label="Ingresos por rentas" value={stats && money.format(stats.ingresosRentas)} note="TOTAL + RECARGO, sin canceladas" />
        <Figure label="Valor del inventario" value={stats && money.format(stats.valorInventario)} note="SUM(STOCK_TOTAL × PRECIO)" />
        <Figure
          label="Por reabastecer"
          value={stats && integer.format(stats.stockBajo)}
          note={stats ? `${stats.sinStock} agotado${stats.sinStock === 1 ? "" : "s"}` : ""}
          tone={stats && stats.stockBajo > 0 ? "warn" : undefined}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-2xl border border-line-soft bg-deep p-6 lg:col-span-2">
          <h2 className="font-display text-base font-semibold text-ink">Existencias por plataforma</h2>
          <p className="mt-1 text-sm text-mute">Unidades disponibles agrupadas en Oracle con GROUP BY.</p>
          <ul className="mt-6 space-y-5">
            {stats
              ? stats.porPlataforma.map((p) => {
                  const theme = platformTheme(p.plataforma);
                  return (
                    <li key={p.plataforma}>
                      <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                        <span className="text-ink">{p.plataforma}</span>
                        <span className="text-xs text-mute tabular-nums">
                          {integer.format(p.unidades)} unidades, {p.productos} {p.productos === 1 ? "título" : "títulos"}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-raise">
                        <div className="h-full rounded-full" style={{ width: `${(p.unidades / maxUnits) * 100}%`, background: theme.color }} />
                      </div>
                    </li>
                  );
                })
              : Array.from({ length: 4 }, (_, i) => <li key={i} className="h-9 animate-pulse rounded-lg bg-raise motion-reduce:animate-none" />)}
          </ul>
        </section>

        <section className="rounded-2xl border border-line-soft bg-deep p-6 lg:col-span-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-ink">Por reabastecer</h2>
            <Link href="/productos" className="text-sm text-plasma hover:underline">
              Ir al catálogo
            </Link>
          </div>
          <p className="mt-1 text-sm text-mute">Productos con existencias iguales o menores a su stock mínimo.</p>

          {products && restock.length === 0 && (
            <p className="mt-6 rounded-xl bg-raise/60 px-4 py-5 text-sm text-mute">Todo el catálogo está por encima de su stock mínimo.</p>
          )}
          <ul className="mt-5 divide-y divide-line-soft">
            {restock.map((p) => (
              <li key={p.id} className="flex items-center gap-4 py-3">
                <GameCover sku={p.sku} nombre={p.nombre} plataforma={p.plataforma} categoria={p.categoria} className="w-11 shrink-0 rounded-md [&_p]:hidden" decorative />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{p.nombre}</p>
                  <p className="text-xs text-mute">{p.plataforma}</p>
                </div>
                <p className={`text-right text-sm tabular-nums ${p.stock === 0 ? "text-danger" : "text-warn"}`}>
                  <span className="font-semibold">{p.stock === 0 ? "Agotado" : `${p.stock} en stock`}</span>
                  <span className="block text-xs text-mute">mínimo {p.stockMinimo}</span>
                </p>
              </li>
            ))}
            {!products && !error && Array.from({ length: 3 }, (_, i) => <li key={i} className="my-2 h-12 animate-pulse rounded-lg bg-raise motion-reduce:animate-none" />)}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Figure({ label, value, note, tone }: { label: string; value: string | null; note: string; tone?: "warn" }) {
  return (
    <div className="bg-deep px-5 py-5 sm:px-6">
      <p className="text-[13px] text-mute">{label}</p>
      <p className={`mt-2 font-display text-xl font-semibold tabular-nums sm:text-2xl ${tone === "warn" ? "text-warn" : "text-ink"}`}>
        {value ?? <span className="inline-block h-7 w-24 animate-pulse rounded bg-raise align-middle motion-reduce:animate-none" />}
      </p>
      <p className="mt-1 font-mono text-[11px] text-faint">{note}</p>
    </div>
  );
}
