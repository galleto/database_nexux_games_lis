"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Boxes, PackageX, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { api, integer, money, type Product, type Stats } from "@/lib/api";

/** Dashboard: todos los indicadores se calculan en Oracle (GET /api/stats). */
export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [low, setLow] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, products] = await Promise.all([api.stats(), api.products()]);
      setStats(s);
      setLow(products.filter((p) => p.stock <= p.stockMinimo).sort((a, b) => a.stock - b.stock));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const maxUnits = Math.max(1, ...(stats?.porPlataforma.map((p) => p.unidades) ?? [1]));

  return (
    <>
      <PageHeader
        eyebrow="Panel general"
        title="Dashboard de inventario"
        description="Indicadores calculados en tiempo real sobre la base de datos Oracle."
        actions={
          <button
            onClick={load}
            className="flex items-center gap-2 rounded-md border border-ink-700 px-3 py-2 text-sm text-soft hover:border-ink-600 hover:text-white"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden />
            Actualizar
          </button>
        }
      />

      <div className="space-y-6 px-6 py-6 lg:px-10">
        {error && (
          <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </div>
        )}

        <section aria-label="Indicadores" className="grid gap-px overflow-hidden rounded-xl border border-ink-800 bg-ink-800 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Productos registrados" value={stats && integer.format(stats.totalProductos)} hint="SKUs en catalogo" />
          <Kpi label="Existencias totales" value={stats && integer.format(stats.totalUnidades)} hint="Unidades en almacen" />
          <Kpi label="Valor del inventario" value={stats && money.format(stats.valorInventario)} hint="Precio x existencias" />
          <Kpi
            label="Alertas de stock"
            value={stats && integer.format(stats.stockBajo)}
            hint={stats ? `${stats.sinStock} sin existencias` : ""}
            tone={stats && stats.stockBajo > 0 ? "warn" : undefined}
          />
        </section>

        <div className="grid gap-6 xl:grid-cols-5">
          <section className="rounded-xl border border-ink-800 bg-ink-900 xl:col-span-2">
            <h2 className="flex items-center gap-2 border-b border-ink-800 px-5 py-4 text-sm font-medium text-white">
              <Boxes size={16} className="text-volt" aria-hidden /> Existencias por plataforma
            </h2>
            <ul className="space-y-4 px-5 py-5">
              {stats?.porPlataforma.map((p) => (
                <li key={p.plataforma}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="text-soft">{p.plataforma}</span>
                    <span className="font-mono text-xs text-mute">
                      {integer.format(p.unidades)} u · {p.productos} SKU
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-ink-800">
                    <div className="h-full rounded-full bg-volt" style={{ width: `${(p.unidades / maxUnits) * 100}%` }} />
                  </div>
                </li>
              ))}
              {!stats && !error && <li className="text-sm text-mute">Cargando...</li>}
            </ul>
          </section>

          <section className="rounded-xl border border-ink-800 bg-ink-900 xl:col-span-3">
            <div className="flex items-center justify-between border-b border-ink-800 px-5 py-4">
              <h2 className="flex items-center gap-2 text-sm font-medium text-white">
                <AlertTriangle size={16} className="text-warn" aria-hidden /> Requieren reabastecimiento
              </h2>
              <Link href="/productos" className="flex items-center gap-1 text-xs text-signal hover:underline">
                Ver catalogo <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
            {low.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-mute">
                <PackageX size={16} aria-hidden /> {loading ? "Cargando..." : "Ningun producto por debajo del minimo."}
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left font-mono text-[10px] tracking-wider text-mute uppercase">
                    <th className="px-5 py-2 font-normal">SKU</th>
                    <th className="px-2 py-2 font-normal">Producto</th>
                    <th className="px-5 py-2 text-right font-normal whitespace-nowrap">Stock / min</th>
                  </tr>
                </thead>
                <tbody>
                  {low.map((p) => (
                    <tr key={p.id} className="border-t border-ink-800">
                      <td className="px-5 py-2.5 font-mono text-xs whitespace-nowrap text-mute">{p.sku}</td>
                      <td className="px-2 py-2.5 text-soft">
                        {p.nombre} <span className="text-mute">· {p.plataforma}</span>
                      </td>
                      <td className={`px-5 py-2.5 text-right font-mono ${p.stock === 0 ? "text-danger" : "text-warn"}`}>
                        {p.stock} / {p.stockMinimo}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string | null;
  hint: string;
  tone?: "warn";
}) {
  return (
    <div className="bg-ink-900 px-5 py-5">
      <p className="text-xs text-mute">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${tone === "warn" ? "text-warn" : "text-white"}`}>
        {value ?? <span className="inline-block h-7 w-20 animate-pulse rounded bg-ink-800" />}
      </p>
      <p className="mt-1 font-mono text-[11px] text-mute">{hint}</p>
    </div>
  );
}
