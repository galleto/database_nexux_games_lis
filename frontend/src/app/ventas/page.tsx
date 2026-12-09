"use client";

import { useCallback, useEffect, useState } from "react";
import { ReceiptText, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Pager } from "@/components/Pager";
import { Modal } from "@/components/Modal";
import { EmptyState, ErrorPanel } from "@/components/StatePanels";
import { useToast } from "@/components/Toast";
import { ClearButton, ClientPicker, LinesTable, Panel, ProductPicker, Receipt, lineSubtotal, type Line } from "@/components/Operation";
import { api, formatDateTime, integer, money, newOperationKey, type Client, type Page, type Product, type Sale } from "@/lib/api";

const PAGE = 10;

/**
 * Ventas: registra una venta (POST /api/sales) y consulta el historial.
 * Al confirmar, Oracle descuenta las unidades vendidas del disponible y del
 * total, guarda cada renglon con el precio vigente y calcula el total, todo
 * en una sola transaccion.
 */
export default function SalesPage() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [key, setKey] = useState(newOperationKey);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [history, setHistory] = useState<Page<Sale> | null>(null);
  const [offset, setOffset] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    const list = await api.products();
    setProducts(list);
    // Mantiene el borrador con las existencias recien consultadas.
    setLines((ls) => ls.map((l) => ({ ...l, product: list.find((p) => p.id === l.product.id) ?? l.product })));
  }, []);

  const loadHistory = useCallback(async (off: number) => {
    setHistory(await api.sales("", PAGE, off));
  }, []);

  const load = useCallback(() => {
    setLoadError(null);
    Promise.all([loadProducts(), loadHistory(offset)]).catch((e) => setLoadError((e as Error).message));
  }, [loadProducts, loadHistory, offset]);

  useEffect(() => {
    load();
  }, [load]);

  const total = lines.reduce((sum, l) => sum + lineSubtotal(l, "venta", 1), 0);
  const units = lines.reduce((sum, l) => sum + l.cantidad, 0);
  const ready = client !== null && lines.length > 0;

  const add = (p: Product) => setLines((ls) => [...ls, { product: p, cantidad: 1 }]);
  const setQty = (id: number, cantidad: number) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, cantidad } : l)));
  const remove = (id: number) => setLines((ls) => ls.filter((l) => l.product.id !== id));
  const reset = () => {
    setLines([]);
    setClient(null);
    setKey(newOperationKey());
  };

  const confirm = async () => {
    if (!client) return;
    setSaving(true);
    setSaveError(null);
    try {
      const sale = await api.createSale({
        idCliente: client.id,
        claveOperacion: key,
        items: lines.map((l) => ({ idProducto: l.product.id, cantidad: l.cantidad })),
      });
      setConfirming(false);
      setReceipt(sale);
      toast("success", `Venta #${sale.id} registrada por ${money.format(sale.total)}.`);
      reset();
      setOffset(0);
      await Promise.all([loadProducts(), loadHistory(0)]);
    } catch (e) {
      setSaveError((e as Error).message);
      // Las existencias pudieron cambiar por otra operacion: se vuelven a consultar.
      loadProducts().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  const openSale = async (id: number) => {
    try {
      setReceipt(await api.sale(id));
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };

  return (
    <>
      <PageHeader
        title="Ventas"
        description="Registra la venta de uno o varios videojuegos. Cada unidad vendida sale del inventario disponible y del total de la tienda."
      />

      {loadError && (
        <div className="mb-6">
          <ErrorPanel message={loadError} onRetry={load} />
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Panel step="1" title="Cliente">
            <ClientPicker value={client} onChange={setClient} />
          </Panel>
          <Panel step="2" title="Videojuegos" aside={lines.length > 0 && <ClearButton onClick={() => setLines([])}>Vaciar</ClearButton>}>
            <ProductPicker products={products} mode="venta" inCart={new Set(lines.map((l) => l.product.id))} onAdd={add} />
            <div className="mt-5">
              <LinesTable lines={lines} mode="venta" dias={1} onQty={setQty} onRemove={remove} />
            </div>
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-24">
          <Panel step="3" title="Resumen">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Cliente</dt>
                <dd className="truncate text-right text-ink">{client?.nombre ?? "Sin seleccionar"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Unidades</dt>
                <dd className="text-ink tabular-nums">{integer.format(units)}</dd>
              </div>
            </dl>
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
              Revisar venta
            </button>
            {!ready && <p className="mt-2 text-xs text-faint">{client ? "Agrega al menos un videojuego." : "Selecciona un cliente."}</p>}
          </Panel>
        </aside>
      </div>

      {/* Historial (GET /api/sales, paginado en Oracle con OFFSET/FETCH) */}
      <section className="mt-10">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-ink">Ventas registradas</h2>
          <button onClick={load} className="flex items-center gap-1.5 text-xs text-mute hover:text-ink">
            <RefreshCw size={13} aria-hidden /> Actualizar
          </button>
        </div>
        {history && history.total === 0 ? (
          <EmptyState title="Todavía no hay ventas">Las ventas que confirmes aparecerán aquí con su comprobante.</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line-soft bg-deep">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left text-xs text-mute">
                  <th className="px-4 py-3 font-medium">Venta</th>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 text-right font-medium">Unidades</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Comprobante</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {history?.items.map((s) => (
                  <tr key={s.id} className="border-b border-line-soft/70 last:border-0 hover:bg-raise/50">
                    <td className="px-4 py-3 font-mono text-xs text-mute">#{s.id}</td>
                    <td className="px-4 py-3 text-mute">{formatDateTime(s.fecha)}</td>
                    <td className="px-4 py-3 text-ink">{s.cliente}</td>
                    <td className="px-4 py-3 text-right text-mute tabular-nums">{s.unidades}</td>
                    <td className="px-4 py-3 text-right font-medium text-ink tabular-nums">{money.format(s.total)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openSale(s.id)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-plasma hover:bg-raise">
                        <ReceiptText size={14} aria-hidden /> Comprobante
                      </button>
                    </td>
                  </tr>
                ))}
                {!history && Array.from({ length: 3 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-2">
                      <div className="h-8 animate-pulse rounded bg-raise motion-reduce:animate-none" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {history && history.total > PAGE && (
              <Pager offset={offset} total={history.total} size={PAGE} onChange={setOffset} />
            )}
          </div>
        )}
      </section>

      <Modal open={confirming} onClose={() => !saving && setConfirming(false)} title="Confirmar venta" width="max-w-2xl">
        <div className="px-6 py-5">
          <p className="text-sm text-mute">
            Cliente: <span className="text-ink">{client?.nombre}</span>
          </p>
          <div className="mt-4">
            <LinesTable lines={lines} mode="venta" dias={1} />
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
            {saving ? "Registrando en Oracle…" : "Confirmar venta"}
          </button>
        </div>
      </Modal>

      <Modal open={receipt !== null} onClose={() => setReceipt(null)} title="Comprobante de venta" width="max-w-lg">
        {receipt && <Receipt sale={receipt} />}
      </Modal>
    </>
  );
}
