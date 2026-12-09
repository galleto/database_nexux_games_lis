"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Minus, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { GameCover } from "./GameCover";
import { api, formatDate, formatDateTime, integer, money, type Client, type Product, type Rental, type RentalStatus, type Sale } from "@/lib/api";

/**
 * Piezas compartidas por los formularios de venta y de renta.
 * Los precios que se muestran aqui son los vigentes en el catalogo; el precio
 * que queda registrado lo lee Oracle al confirmar la operacion.
 */

export type Mode = "venta" | "renta";
export interface Line {
  product: Product;
  cantidad: number;
}

/** Precio por unidad segun la operacion: venta = PRECIO; renta = PRECIO_RENTA_DIA. */
export const unitPrice = (p: Product, mode: Mode) => (mode === "venta" ? p.precio : (p.precioRentaDia ?? 0));

export function lineSubtotal(line: Line, mode: Mode, dias: number) {
  return line.cantidad * unitPrice(line.product, mode) * (mode === "renta" ? dias : 1);
}

/* ------------------------------------------------------------------ Cliente */

export function ClientPicker({ value, onChange }: { value: Client | null; onChange: (c: Client | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Client[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (value) return;
    const t = setTimeout(() => {
      api
        .clients(query.trim(), 6)
        .then((page) => {
          setResults(page.items);
          setError(null);
        })
        .catch((e) => setError((e as Error).message));
    }, 250);
    return () => clearTimeout(t);
  }, [query, value]);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-abyss px-4 py-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raise text-plasma" aria-hidden>
          <UserRound size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{value.nombre}</p>
          <p className="text-xs text-mute tabular-nums">
            Tel. {value.telefono} · cliente #{value.id}
          </p>
        </div>
        <button type="button" onClick={() => onChange(null)} className="rounded-md px-2.5 py-1.5 text-xs text-plasma transition-colors hover:bg-raise">
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Buscar cliente</span>
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar cliente por nombre o teléfono"
          className="w-full rounded-lg border border-line bg-abyss py-2.5 pr-3 pl-10 text-sm text-ink placeholder:text-faint hover:border-faint"
        />
      </label>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <ul className="mt-2 divide-y divide-line-soft rounded-xl border border-line-soft" aria-label="Clientes encontrados">
        {results === null && <li className="h-11 animate-pulse bg-raise/40 motion-reduce:animate-none" />}
        {results?.length === 0 && (
          <li className="px-4 py-3 text-sm text-mute">
            No hay clientes que coincidan.{" "}
            <Link href="/clientes" className="text-plasma hover:underline">
              Registrar un cliente
            </Link>
          </li>
        )}
        {results?.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onChange(c)}
              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-raise/60"
            >
              <span className="truncate text-sm text-ink">{c.nombre}</span>
              <span className="shrink-0 text-xs text-mute tabular-nums">{c.telefono}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- Productos */

export function ProductPicker({
  products,
  mode,
  inCart,
  onAdd,
}: {
  products: Product[] | null;
  mode: Mode;
  inCart: Set<number>;
  onAdd: (p: Product) => void;
}) {
  const [query, setQuery] = useState("");
  const list = useMemo(() => {
    const t = query.trim().toUpperCase();
    return (products ?? [])
      .filter((p) => !t || p.nombre.toUpperCase().includes(t) || p.sku.includes(t) || p.plataforma.toUpperCase().includes(t))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [products, query]);

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Buscar videojuego</span>
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar videojuego por nombre, SKU o plataforma"
          className="w-full rounded-lg border border-line bg-abyss py-2.5 pr-3 pl-10 text-sm text-ink placeholder:text-faint hover:border-faint"
        />
      </label>
      <ul className="mt-2 max-h-72 divide-y divide-line-soft overflow-y-auto rounded-xl border border-line-soft" aria-label="Videojuegos">
        {products === null && Array.from({ length: 4 }, (_, i) => <li key={i} className="h-14 animate-pulse bg-raise/40 motion-reduce:animate-none" />)}
        {products && list.length === 0 && <li className="px-4 py-3 text-sm text-mute">Ningún videojuego coincide con la búsqueda.</li>}
        {list.map((p) => {
          const noRent = mode === "renta" && p.precioRentaDia === null;
          const reason = inCart.has(p.id) ? "Agregado" : noRent ? "No se renta" : p.stock === 0 ? "Sin unidades" : null;
          return (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <GameCover sku={p.sku} nombre={p.nombre} plataforma={p.plataforma} categoria={p.categoria} className="w-9 shrink-0 rounded [&_p]:hidden" decorative />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">{p.nombre}</p>
                <p className="truncate text-xs text-mute">
                  {p.plataforma} ·{" "}
                  {noRent ? "sin precio de renta" : mode === "venta" ? money.format(p.precio) : `${money.format(p.precioRentaDia ?? 0)}/día`} ·{" "}
                  <span className={p.stock === 0 ? "text-danger" : ""}>{integer.format(p.stock)} disponibles</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAdd(p)}
                disabled={reason !== null}
                aria-label={`Agregar ${p.nombre}`}
                className="flex shrink-0 items-center gap-1 rounded-md border border-line px-2.5 py-1.5 text-xs text-ink transition-colors hover:border-plasma hover:text-plasma disabled:cursor-not-allowed disabled:border-line-soft disabled:text-faint"
              >
                {reason ?? (
                  <>
                    <Plus size={13} aria-hidden /> Agregar
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- Renglones */

export function LinesTable({
  lines,
  mode,
  dias,
  onQty,
  onRemove,
}: {
  lines: Line[];
  mode: Mode;
  dias: number;
  onQty?: (id: number, qty: number) => void;
  onRemove?: (id: number) => void;
}) {
  if (lines.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-mute">
        Agrega videojuegos desde la lista para {mode === "venta" ? "venderlos" : "rentarlos"}.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line-soft text-left text-xs text-mute">
            <th className="py-2 pr-3 font-medium">Videojuego</th>
            <th className="px-3 py-2 text-right font-medium">{mode === "venta" ? "Precio unitario" : "Precio por día"}</th>
            <th className="px-3 py-2 text-center font-medium">Cantidad</th>
            {mode === "renta" && <th className="px-3 py-2 text-right font-medium">Días</th>}
            <th className="py-2 pl-3 text-right font-medium">Subtotal</th>
            {onRemove && (
              <th className="w-8">
                <span className="sr-only">Quitar</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.product.id} className="border-b border-line-soft/70 last:border-0">
              <td className="py-2.5 pr-3">
                <p className="text-ink">{l.product.nombre}</p>
                <p className="text-xs text-mute">
                  {l.product.plataforma} · {l.product.stock} disponibles
                </p>
              </td>
              <td className="px-3 py-2.5 text-right text-mute tabular-nums">{money.format(unitPrice(l.product, mode))}</td>
              <td className="px-3 py-2.5">
                {onQty ? (
                  <Stepper value={l.cantidad} max={Math.min(99, l.product.stock)} label={l.product.nombre} onChange={(q) => onQty(l.product.id, q)} />
                ) : (
                  <p className="text-center tabular-nums">{l.cantidad}</p>
                )}
              </td>
              {mode === "renta" && <td className="px-3 py-2.5 text-right text-mute tabular-nums">{dias}</td>}
              <td className="py-2.5 pl-3 text-right font-medium text-ink tabular-nums">{money.format(lineSubtotal(l, mode, dias))}</td>
              {onRemove && (
                <td className="pl-2 text-right">
                  <button type="button" onClick={() => onRemove(l.product.id)} aria-label={`Quitar ${l.product.nombre}`} className="rounded-md p-1.5 text-faint hover:bg-raise hover:text-danger">
                    <Trash2 size={15} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Stepper({ value, max, label, onChange }: { value: number; max: number; label: string; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(1, Math.min(max, Number.isFinite(v) ? Math.trunc(v) : 1));
  return (
    <div className="mx-auto flex w-fit items-center rounded-lg border border-line">
      <button type="button" onClick={() => onChange(clamp(value - 1))} disabled={value <= 1} aria-label={`Restar una unidad de ${label}`} className="p-1.5 text-mute hover:text-ink disabled:opacity-40">
        <Minus size={14} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
        aria-label={`Cantidad de ${label}`}
        className="w-10 bg-transparent text-center text-sm text-ink tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" onClick={() => onChange(clamp(value + 1))} disabled={value >= max} aria-label={`Sumar una unidad de ${label}`} className="p-1.5 text-mute hover:text-ink disabled:opacity-40">
        <Plus size={14} />
      </button>
    </div>
  );
}

/* --------------------------------------------------------------- Comprobante */

/** Comprobante con los datos que devolvio Oracle (precios historicos de los renglones). */
export function Receipt({ sale, rental }: { sale?: Sale; rental?: Rental }) {
  const title = sale ? `Venta #${sale.id}` : `Renta #${rental?.id}`;
  return (
    <div className="px-6 py-6">
      <div className="rounded-xl border border-line-soft bg-abyss">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-line px-5 py-4">
          <div>
            <p className="font-display text-base font-semibold text-ink">{title}</p>
            <p className="mt-0.5 text-xs text-mute">
              {sale ? formatDateTime(sale.fecha) : rental && formatDateTime(rental.fechaRenta)} · {sale?.cliente ?? rental?.cliente}
            </p>
          </div>
          {rental && <StatusBadge status={rental.estado} vencida={rental.vencida} />}
        </div>
        <ul className="divide-y divide-line-soft px-5">
          {sale?.detalle?.map((d) => (
            <li key={d.idProducto} className="flex justify-between gap-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate text-ink">{d.nombre}</span>
                <span className="text-xs text-mute tabular-nums">
                  {d.cantidad} × {money.format(d.precioUnitario)}
                </span>
              </span>
              <span className="text-ink tabular-nums">{money.format(d.subtotal)}</span>
            </li>
          ))}
          {rental?.detalle?.map((d) => (
            <li key={d.idProducto} className="flex justify-between gap-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate text-ink">{d.nombre}</span>
                <span className="text-xs text-mute tabular-nums">
                  {d.cantidad} × {money.format(d.precioDia)}/día × {d.dias} {d.dias === 1 ? "día" : "días"}
                  {d.devueltas > 0 ? ` · ${d.devueltas} devuelta${d.devueltas === 1 ? "" : "s"}` : ""}
                </span>
              </span>
              <span className="text-ink tabular-nums">{money.format(d.subtotal)}</span>
            </li>
          ))}
        </ul>
        {rental && (
          <dl className="grid grid-cols-2 gap-y-1 border-t border-line-soft px-5 py-3 text-xs text-mute">
            <dt>Fecha límite de devolución</dt>
            <dd className="text-right text-ink">{formatDate(rental.fechaLimite)}</dd>
            {rental.recargo > 0 && (
              <>
                <dt>Recargo por atraso</dt>
                <dd className="text-right text-warn tabular-nums">{money.format(rental.recargo)}</dd>
              </>
            )}
          </dl>
        )}
        <div className="flex items-baseline justify-between border-t border-dashed border-line px-5 py-4">
          <span className="text-sm text-mute">Total</span>
          <span className="font-display text-xl font-semibold text-ink tabular-nums">{money.format((sale?.total ?? rental?.total ?? 0) + (rental?.recargo ?? 0))}</span>
        </div>
      </div>
      <p className="mt-3 text-xs text-faint">
        Registrado en Oracle en una sola transacción: encabezado, renglones e inventario.
        {(sale?.repetida || rental?.repetida) && " La solicitud se recibió dos veces; se muestra la operación original sin duplicarla."}
      </p>
    </div>
  );
}

const STATUS: Record<RentalStatus | "VENCIDA", [string, string]> = {
  ACTIVA: ["Activa", "bg-ok/10 text-ok"],
  VENCIDA: ["Vencida", "bg-warn/12 text-warn"],
  DEVUELTA: ["Devuelta", "bg-raise text-mute"],
  CANCELADA: ["Cancelada", "bg-danger/10 text-danger"],
};

export function StatusBadge({ status, vencida }: { status: RentalStatus; vencida?: boolean }) {
  const [label, tone] = STATUS[status === "ACTIVA" && vencida ? "VENCIDA" : status];
  return <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${tone}`}>{label}</span>;
}

/** Tarjeta de seccion con el estilo del resto de la aplicacion. */
export function Panel({ title, step, children, aside }: { title: string; step?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line-soft bg-deep p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-sm font-semibold text-ink">
          {step && <span className="mr-2 text-plasma tabular-nums">{step}</span>}
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ClearButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-1 text-xs text-mute hover:text-ink">
      <X size={13} aria-hidden /> {children}
    </button>
  );
}
