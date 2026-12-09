"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Modal } from "@/components/Modal";
import { Pager } from "@/components/Pager";
import { EmptyState, ErrorPanel } from "@/components/StatePanels";
import { useToast } from "@/components/Toast";
import {
  ClearButton,
  ClientPicker,
  LinesTable,
  Panel,
  ProductPicker,
  Receipt,
  StatusBadge,
  Stepper,
  lineSubtotal,
  type Line,
} from "@/components/Operation";
import {
  addDays,
  api,
  formatDate,
  integer,
  money,
  newOperationKey,
  todayInStore,
  type Client,
  type Page,
  type Product,
  type Rental,
  type ReturnResult,
} from "@/lib/api";

const PAGE = 10;
const FILTERS = [
  { value: "ACTIVA", label: "Activas" },
  { value: "VENCIDA", label: "Vencidas" },
  { value: "DEVUELTA", label: "Devueltas" },
  { value: "CANCELADA", label: "Canceladas" },
  { value: "", label: "Todas" },
];

/**
 * Rentas por dia, devoluciones y cancelaciones.
 * - Rentar descuenta solo las unidades disponibles (STOCK); el total no cambia.
 * - Devolver (total o parcial) regresa las unidades al disponible.
 * - Una renta de N dias cobra N dias desde hoy (incluido); la fecha limite
 *   es hoy + N. Cada dia de retraso se cobra al mismo precio diario.
 */
export default function RentalsPage() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [dias, setDias] = useState(3);
  const [key, setKey] = useState(newOperationKey);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Rental | null>(null);

  const [filter, setFilter] = useState("ACTIVA");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<Page<Rental> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [returning, setReturning] = useState<Rental | null>(null);
  const [cancelling, setCancelling] = useState<Rental | null>(null);

  const today = todayInStore();
  const limit = addDays(today, dias);

  const loadProducts = useCallback(async () => {
    const all = await api.products();
    setProducts(all);
    setLines((ls) => ls.map((l) => ({ ...l, product: all.find((p) => p.id === l.product.id) ?? l.product })));
    return all;
  }, []);

  const loadList = useCallback(async () => {
    setList(await api.rentals(filter, query.trim(), PAGE, offset));
  }, [filter, query, offset]);

  useEffect(() => {
    loadProducts().catch((e) => setLoadError((e as Error).message));
  }, [loadProducts]);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoadError(null);
      loadList().catch((e) => setLoadError((e as Error).message));
    }, 200);
    return () => clearTimeout(t);
  }, [loadList]);

  const total = lines.reduce((sum, l) => sum + lineSubtotal(l, "renta", dias), 0);
  const ready = client !== null && lines.length > 0;

  const refreshAll = async () => {
    await Promise.all([loadProducts(), loadList()]);
  };

  const confirm = async () => {
    if (!client) return;
    setSaving(true);
    setSaveError(null);
    try {
      const rental = await api.createRental({
        idCliente: client.id,
        claveOperacion: key,
        dias,
        items: lines.map((l) => ({ idProducto: l.product.id, cantidad: l.cantidad })),
      });
      setConfirming(false);
      setReceipt(rental);
      toast("success", `Renta #${rental.id} registrada por ${money.format(rental.total)}.`);
      setLines([]);
      setClient(null);
      setKey(newOperationKey());
      await refreshAll();
    } catch (e) {
      setSaveError((e as Error).message);
      loadProducts().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  const open = async (id: number, then: (r: Rental) => void) => {
    try {
      then(await api.rental(id));
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };

  return (
    <>
      <PageHeader
        title="Rentas"
        description="Renta videojuegos por día y registra sus devoluciones. Una renta aparta unidades disponibles sin cambiar el total de la tienda; al devolverlas, vuelven a estar disponibles."
      />

      {loadError && (
        <div className="mb-6">
          <ErrorPanel message={loadError} onRetry={() => refreshAll().catch((e) => setLoadError((e as Error).message))} />
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Panel step="1" title="Cliente">
            <ClientPicker value={client} onChange={setClient} />
          </Panel>
          <Panel step="2" title="Videojuegos" aside={lines.length > 0 && <ClearButton onClick={() => setLines([])}>Vaciar</ClearButton>}>
            <ProductPicker
              products={products}
              mode="renta"
              inCart={new Set(lines.map((l) => l.product.id))}
              onAdd={(p) => setLines((ls) => [...ls, { product: p, cantidad: 1 }])}
            />
            <div className="mt-5">
              <LinesTable
                lines={lines}
                mode="renta"
                dias={dias}
                onQty={(id, cantidad) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, cantidad } : l)))}
                onRemove={(id) => setLines((ls) => ls.filter((l) => l.product.id !== id))}
              />
            </div>
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-24">
          <Panel step="3" title="Periodo y total">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-mute">Fecha de renta</dt>
                <dd className="text-ink">{formatDate(today)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-mute">Días de renta</dt>
                <dd>
                  <Stepper value={dias} max={30} label="días de renta" onChange={setDias} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-mute">Devolver a más tardar</dt>
                <dd className="text-ink">{formatDate(limit)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-faint">
              Se cobran {dias} {dias === 1 ? "día" : "días"} contando hoy. Cada día de retraso después de la fecha límite se cobra al mismo precio diario.
            </p>
            <div className="mt-4 flex items-baseline justify-between border-t border-line-soft pt-4">
              <span className="text-sm text-mute">Total</span>
              <span className="font-display text-2xl font-semibold text-ink tabular-nums">{money.format(total)}</span>
            </div>
            <button
              onClick={() => {
                setSaveError(null);
                setConfirming(true);
              }}
              disabled={!ready}
              className="mt-5 w-full rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Revisar renta
            </button>
            {!ready && <p className="mt-2 text-xs text-faint">{client ? "Agrega al menos un videojuego." : "Selecciona un cliente."}</p>}
          </Panel>
        </aside>
      </div>

      {/* Rentas registradas y devoluciones (GET /api/rentals?estado=) */}
      <section className="mt-10">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="font-display text-base font-semibold text-ink">Rentas y devoluciones</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => {
                    setFilter(f.value);
                    setOffset(0);
                  }}
                  aria-pressed={filter === f.value}
                  className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                    filter === f.value ? "border-ink/40 bg-raise text-ink" : "border-line text-mute hover:border-faint hover:text-ink"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <label className="relative">
              <span className="sr-only">Buscar renta por cliente, teléfono o número</span>
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOffset(0);
                }}
                placeholder="Cliente, teléfono o #"
                className="w-48 rounded-lg border border-line bg-deep py-2 pr-3 pl-9 text-sm text-ink placeholder:text-faint hover:border-faint"
              />
            </label>
            <button onClick={() => refreshAll().catch(() => undefined)} aria-label="Actualizar" className="rounded-md p-2 text-mute hover:bg-raise hover:text-ink">
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {list && list.total === 0 ? (
          <EmptyState title={filter ? `No hay rentas ${FILTERS.find((f) => f.value === filter)?.label.toLowerCase()}` : "Todavía no hay rentas"}>
            {filter === "ACTIVA" ? "Cuando registres una renta aparecerá aquí hasta que se devuelva." : "Prueba con otro estado o búsqueda."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line-soft bg-deep">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left text-xs text-mute">
                  <th className="px-4 py-3 font-medium">Renta</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Periodo</th>
                  <th className="px-4 py-3 text-right font-medium">Pendientes</th>
                  <th className="px-4 py-3 text-right font-medium">Importe</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list?.items.map((r) => (
                  <tr key={r.id} className="border-b border-line-soft/70 last:border-0 hover:bg-raise/50">
                    <td className="px-4 py-3 font-mono text-xs text-mute">#{r.id}</td>
                    <td className="px-4 py-3">
                      <p className="text-ink">{r.cliente}</p>
                      <p className="text-xs text-mute tabular-nums">{r.telefono}</p>
                    </td>
                    <td className="px-4 py-3 text-mute">
                      {formatDate(r.fechaRenta)} → {formatDate(r.fechaLimite)}
                      <span className="block text-xs text-faint">
                        {r.dias} {r.dias === 1 ? "día" : "días"}
                        {r.vencida ? ` · ${r.diasAtraso} de atraso` : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className={r.pendientes > 0 ? "text-ink" : "text-faint"}>{r.pendientes}</span>
                      <span className="text-faint"> de {r.unidades}</span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="text-ink">{money.format(r.total)}</span>
                      {r.recargo > 0 && <span className="block text-xs text-warn">+ {money.format(r.recargo)} recargo</span>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.estado} vencida={r.vencida} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {r.estado === "ACTIVA" && (
                          <button onClick={() => open(r.id, setReturning)} className="rounded-md bg-plasma/15 px-2.5 py-1 text-xs font-medium text-plasma hover:bg-plasma/25">
                            Devolver
                          </button>
                        )}
                        {r.estado === "ACTIVA" && r.pendientes === r.unidades && (
                          <button onClick={() => open(r.id, setCancelling)} className="rounded-md px-2.5 py-1 text-xs text-mute hover:bg-raise hover:text-danger">
                            Cancelar
                          </button>
                        )}
                        <button onClick={() => open(r.id, setReceipt)} className="rounded-md px-2.5 py-1 text-xs text-mute hover:bg-raise hover:text-ink">
                          Detalle
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!list && Array.from({ length: 3 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-4 py-2">
                      <div className="h-9 animate-pulse rounded bg-raise motion-reduce:animate-none" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list && list.total > PAGE && <Pager offset={offset} total={list.total} size={PAGE} onChange={setOffset} />}
          </div>
        )}
      </section>

      <Modal open={confirming} onClose={() => !saving && setConfirming(false)} title="Confirmar renta" width="max-w-2xl">
        <div className="px-6 py-5">
          <p className="text-sm text-mute">
            Cliente: <span className="text-ink">{client?.nombre}</span> · del {formatDate(today)} al {formatDate(limit)} ({dias}{" "}
            {dias === 1 ? "día" : "días"})
          </p>
          <div className="mt-4">
            <LinesTable lines={lines} mode="renta" dias={dias} />
          </div>
          <div className="mt-4 flex items-baseline justify-between border-t border-line-soft pt-4">
            <span className="text-sm text-mute">Total a cobrar</span>
            <span className="font-display text-xl font-semibold text-ink tabular-nums">{money.format(total)}</span>
          </div>
          {saveError && (
            <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger">
              {saveError}
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:justify-end">
          <button onClick={() => setConfirming(false)} disabled={saving} className="rounded-lg px-4 py-2.5 text-sm text-mute hover:bg-raise hover:text-ink">
            Seguir editando
          </button>
          <button onClick={confirm} disabled={saving} className="rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink hover:brightness-110 disabled:opacity-60">
            {saving ? "Registrando en Oracle…" : "Confirmar renta"}
          </button>
        </div>
      </Modal>

      <Modal open={receipt !== null} onClose={() => setReceipt(null)} title="Comprobante de renta" width="max-w-lg">
        {receipt && <Receipt rental={receipt} />}
      </Modal>

      <Modal open={returning !== null} onClose={() => setReturning(null)} title={`Devolución de la renta #${returning?.id ?? ""}`} width="max-w-2xl">
        {returning && (
          <ReturnForm
            key={returning.id}
            rental={returning}
            onDone={async (result) => {
              toast("success", `Devolución registrada: ${result.unidades} ${result.unidades === 1 ? "unidad" : "unidades"}.`);
              const fresh = await refreshAll().then(() => undefined, () => undefined);
              return fresh;
            }}
            loadProducts={loadProducts}
            onClose={() => setReturning(null)}
          />
        )}
      </Modal>

      <Modal open={cancelling !== null} onClose={() => setCancelling(null)} title={`Cancelar la renta #${cancelling?.id ?? ""}`} width="max-w-md">
        {cancelling && (
          <CancelForm
            rental={cancelling}
            onClose={() => setCancelling(null)}
            onDone={async (r) => {
              toast("success", `Renta #${r.id} cancelada; sus unidades volvieron al inventario.`);
              setCancelling(null);
              await refreshAll().catch(() => undefined);
            }}
          />
        )}
      </Modal>
    </>
  );
}

/** Devolucion total o parcial: una cantidad por producto, de 0 a sus unidades pendientes. */
function ReturnForm({
  rental,
  onDone,
  onClose,
  loadProducts,
}: {
  rental: Rental;
  onDone: (r: ReturnResult) => Promise<void>;
  onClose: () => void;
  loadProducts: () => Promise<Product[]>;
}) {
  const pendingLines = (rental.detalle ?? []).filter((d) => d.pendientes > 0);
  const [qty, setQty] = useState<Record<number, number>>(Object.fromEntries(pendingLines.map((d) => [d.idProducto, d.pendientes])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ data: ReturnResult; stock: Record<number, Product | undefined> } | null>(null);

  const items = pendingLines.map((d) => ({ idProducto: d.idProducto, cantidad: qty[d.idProducto] ?? 0 })).filter((i) => i.cantidad > 0);
  const units = items.reduce((s, i) => s + i.cantidad, 0);
  const estimate = rental.diasAtraso * pendingLines.reduce((s, d) => s + (qty[d.idProducto] ?? 0) * d.precioDia, 0);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = await api.returnRental(rental.id, items);
      const all = await loadProducts();
      setResult({ data, stock: Object.fromEntries(items.map((i) => [i.idProducto, all.find((p) => p.id === i.idProducto)])) });
      await onDone(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (result) {
    const r = result.data;
    return (
      <>
        <div className="px-6 py-6 text-sm">
          <p className="text-ink">
            Se devolvieron <span className="font-semibold">{r.unidades}</span> {r.unidades === 1 ? "unidad" : "unidades"}. La renta quedó{" "}
            <StatusBadge status={r.rental.estado} vencida={r.rental.vencida} />
            {r.rental.estado === "ACTIVA" && ` con ${r.rental.pendientes} pendientes`}.
          </p>
          {r.recargo > 0 && (
            <p className="mt-3 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-warn">
              Recargo por {r.diasAtraso} {r.diasAtraso === 1 ? "día" : "días"} de atraso: {money.format(r.recargo)}
            </p>
          )}
          <h3 className="mt-5 text-xs font-medium text-mute">Inventario actualizado en Oracle</h3>
          <ul className="mt-2 divide-y divide-line-soft rounded-xl border border-line-soft">
            {items.map((i) => {
              const p = result.stock[i.idProducto];
              return (
                <li key={i.idProducto} className="flex justify-between gap-3 px-4 py-2.5">
                  <span className="truncate text-ink">{p?.nombre ?? `Producto ${i.idProducto}`}</span>
                  <span className="shrink-0 text-mute tabular-nums">
                    +{i.cantidad} · {p ? `${p.stock} de ${p.stockTotal} disponibles` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="flex justify-end border-t border-line-soft px-6 py-4">
          <button onClick={onClose} className="rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink hover:brightness-110">
            Listo
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="px-6 py-5">
        <p className="text-sm text-mute">
          {rental.cliente} · rentada el {formatDate(rental.fechaRenta)}, límite {formatDate(rental.fechaLimite)}
          {rental.vencida && <span className="text-warn"> · {rental.diasAtraso} {rental.diasAtraso === 1 ? "día" : "días"} de atraso</span>}
        </p>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-line-soft text-left text-xs text-mute">
              <th className="py-2 pr-3 font-medium">Videojuego</th>
              <th className="px-3 py-2 text-right font-medium">Rentadas</th>
              <th className="px-3 py-2 text-right font-medium">Pendientes</th>
              <th className="py-2 pl-3 text-center font-medium">A devolver</th>
            </tr>
          </thead>
          <tbody>
            {(rental.detalle ?? []).map((d) => (
              <tr key={d.idProducto} className="border-b border-line-soft/70 last:border-0">
                <td className="py-2.5 pr-3">
                  <p className="text-ink">{d.nombre}</p>
                  <p className="text-xs text-mute">
                    {d.plataforma} · {money.format(d.precioDia)}/día
                  </p>
                </td>
                <td className="px-3 py-2.5 text-right text-mute tabular-nums">{d.cantidad}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{d.pendientes}</td>
                <td className="py-2.5 pl-3">
                  {d.pendientes > 0 ? (
                    <select
                      value={qty[d.idProducto] ?? 0}
                      onChange={(e) => setQty((q) => ({ ...q, [d.idProducto]: Number(e.target.value) }))}
                      aria-label={`Unidades a devolver de ${d.nombre}`}
                      className="mx-auto block rounded-lg border border-line bg-abyss px-2 py-1.5 text-sm text-ink"
                    >
                      {Array.from({ length: d.pendientes + 1 }, (_, n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-center text-xs text-faint">Devuelta</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {estimate > 0 && (
          <p className="mt-4 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-sm text-warn">
            Recargo estimado por atraso: {money.format(estimate)} ({rental.diasAtraso} × precio diario × unidades). Oracle calcula el definitivo.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
        <span className="mr-auto text-xs text-mute">{integer.format(units)} unidades seleccionadas</span>
        <button onClick={onClose} disabled={saving} className="rounded-lg px-4 py-2.5 text-sm text-mute hover:bg-raise hover:text-ink">
          Cerrar
        </button>
        <button onClick={submit} disabled={saving || units === 0} className="rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink hover:brightness-110 disabled:opacity-50">
          {saving ? "Registrando en Oracle…" : "Registrar devolución"}
        </button>
      </div>
    </>
  );
}

function CancelForm({ rental, onClose, onDone }: { rental: Rental; onClose: () => void; onDone: (r: Rental) => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onDone(await api.cancelRental(rental.id));
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };
  return (
    <>
      <div className="px-6 py-5 text-sm text-mute">
        <p className="text-ink">
          Se cancelará la renta de {rental.cliente} por {money.format(rental.total)}. Sus {rental.unidades}{" "}
          {rental.unidades === 1 ? "unidad vuelve" : "unidades vuelven"} al inventario disponible y la renta deja de contar como ingreso.
        </p>
        <p className="mt-3">Solo se puede cancelar una renta activa que todavía no tiene devoluciones. El registro se conserva en el historial.</p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-danger">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:justify-end">
        <button onClick={onClose} disabled={saving} className="rounded-lg px-4 py-2.5 text-sm text-mute hover:bg-raise hover:text-ink">
          Volver
        </button>
        <button onClick={submit} disabled={saving} className="rounded-lg bg-danger px-5 py-2.5 text-sm font-semibold text-abyss hover:brightness-110 disabled:opacity-60">
          {saving ? "Cancelando…" : "Cancelar renta"}
        </button>
      </div>
    </>
  );
}
