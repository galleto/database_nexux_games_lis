"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Modal } from "@/components/Modal";
import { Pager } from "@/components/Pager";
import { EmptyState, ErrorPanel } from "@/components/StatePanels";
import { useToast } from "@/components/Toast";
import { api, formatDate, type Client, type ClientInput, type Page } from "@/lib/api";

const PAGE = 15;

/** Clientes: alta, edicion y baja. Un cliente con ventas o rentas no se puede eliminar (FK en Oracle). */
export default function ClientsPage() {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<Page<Client> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Client | "new" | null>(null);
  const [deleting, setDeleting] = useState<Client | null>(null);

  const load = useCallback(async () => {
    setList(await api.clients(query.trim(), PAGE, offset));
  }, [query, offset]);

  useEffect(() => {
    const t = setTimeout(() => {
      setError(null);
      load().catch((e) => setError((e as Error).message));
    }, 200);
    return () => clearTimeout(t);
  }, [load]);

  const reload = () => load().catch((e) => setError((e as Error).message));

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Toda venta y toda renta pertenece a un cliente registrado. El teléfono identifica a cada cliente y no se puede repetir."
        actions={
          <button
            onClick={() => setEditing("new")}
            className="inline-flex items-center gap-2 rounded-lg bg-plasma px-4 py-2.5 text-sm font-semibold text-plasma-ink hover:brightness-110"
          >
            <Plus size={16} aria-hidden /> Registrar cliente
          </button>
        }
      />

      <label className="relative mb-4 block max-w-sm">
        <span className="sr-only">Buscar cliente por nombre, teléfono o correo</span>
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOffset(0);
          }}
          placeholder="Nombre, teléfono o correo"
          className="w-full rounded-lg border border-line bg-deep py-2 pr-3 pl-9 text-sm text-ink placeholder:text-faint hover:border-faint"
        />
      </label>

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : list && list.total === 0 ? (
        <EmptyState
          title={query ? "Ningún cliente coincide con la búsqueda" : "Todavía no hay clientes"}
          action={
            !query && (
              <button onClick={() => setEditing("new")} className="rounded-lg bg-plasma px-4 py-2 text-sm font-semibold text-plasma-ink hover:brightness-110">
                Registrar cliente
              </button>
            )
          }
        >
          {query ? "Prueba con otro nombre o teléfono." : "Registra al primer cliente para poder venderle o rentarle videojuegos."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line-soft bg-deep">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs text-mute">
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Teléfono</th>
                <th className="px-4 py-3 font-medium">Correo</th>
                <th className="px-4 py-3 text-right font-medium">Ventas</th>
                <th className="px-4 py-3 text-right font-medium">Rentas</th>
                <th className="px-4 py-3 font-medium">Registro</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list?.items.map((c) => (
                <tr key={c.id} className="border-b border-line-soft/70 last:border-0 hover:bg-raise/50">
                  <td className="px-4 py-3 text-ink">{c.nombre}</td>
                  <td className="px-4 py-3 text-mute tabular-nums">{c.telefono}</td>
                  <td className="px-4 py-3 text-mute">{c.email ?? <span className="text-faint">Sin correo</span>}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.ventas}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {c.rentas}
                    {c.rentasActivas > 0 && <span className="block text-xs text-plasma">{c.rentasActivas} activas</span>}
                  </td>
                  <td className="px-4 py-3 text-mute">{formatDate(c.fechaRegistro)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => setEditing(c)} aria-label={`Editar a ${c.nombre}`} className="rounded-md p-2 text-mute hover:bg-raise hover:text-ink">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => setDeleting(c)} aria-label={`Eliminar a ${c.nombre}`} className="rounded-md p-2 text-mute hover:bg-raise hover:text-danger">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!list &&
                Array.from({ length: 4 }, (_, i) => (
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

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Registrar cliente" : "Editar cliente"} width="max-w-lg">
        {editing !== null && (
          <ClientForm
            key={editing === "new" ? "new" : editing.id}
            initial={editing === "new" ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(c, created) => {
              setEditing(null);
              toast("success", created ? `Cliente ${c.nombre} registrado.` : `Cliente ${c.nombre} actualizado.`);
              reload();
            }}
          />
        )}
      </Modal>

      <Modal open={deleting !== null} onClose={() => setDeleting(null)} title="Eliminar cliente" width="max-w-md">
        {deleting && (
          <DeleteClient
            client={deleting}
            onCancel={() => setDeleting(null)}
            onDeleted={() => {
              toast("success", `Cliente ${deleting.nombre} eliminado.`);
              setDeleting(null);
              if (list && list.items.length === 1 && offset > 0) setOffset(Math.max(0, offset - PAGE));
              else reload();
            }}
          />
        )}
      </Modal>
    </>
  );
}

const inputCls = (err?: string) =>
  `w-full rounded-lg border bg-abyss px-3 py-2.5 text-sm text-ink placeholder:text-faint transition-colors ${
    err ? "border-danger/70" : "border-line hover:border-faint"
  }`;

function ClientForm({ initial, onCancel, onSaved }: { initial: Client | null; onCancel: () => void; onSaved: (c: Client, created: boolean) => void }) {
  const [nombre, setNombre] = useState(initial?.nombre ?? "");
  const [telefono, setTelefono] = useState(initial?.telefono ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const validate = () => {
    const e: Record<string, string> = {};
    if (nombre.trim().length < 2) e.nombre = "Escribe al menos 2 caracteres.";
    if (!/^\d{10}$/.test(telefono.replace(/[\s()-]/g, ""))) e.telefono = "El teléfono debe tener 10 dígitos.";
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = "Escribe un correo válido o déjalo vacío.";
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    setServerError(null);
    const data: ClientInput = { nombre: nombre.trim(), telefono: telefono.replace(/[\s()-]/g, ""), email: email.trim().toLowerCase() || null };
    try {
      const saved = initial ? await api.updateClient(initial.id, data) : await api.createClient(data);
      onSaved(saved, !initial);
    } catch (err) {
      setServerError((err as Error).message);
      setSaving(false);
    }
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void, opts: { type?: string; placeholder?: string; hint?: string; inputMode?: "tel" | "email" }) => (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-mute">
        {label}
      </label>
      <input
        id={id}
        type={opts.type ?? "text"}
        inputMode={opts.inputMode}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={opts.placeholder}
        aria-invalid={Boolean(errors[id])}
        aria-describedby={`${id}-msg`}
        className={inputCls(errors[id])}
      />
      <span id={`${id}-msg`} className={`mt-1 block text-xs ${errors[id] ? "text-danger" : "text-faint"}`}>
        {errors[id] ?? opts.hint ?? ""}
      </span>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-3 px-6 py-5">
        {field("nombre", "Nombre completo", nombre, setNombre, { placeholder: "Ana López Ramírez" })}
        {field("telefono", "Teléfono", telefono, setTelefono, { type: "tel", inputMode: "tel", placeholder: "8441234567", hint: "10 dígitos, sin lada internacional." })}
        {field("email", "Correo (opcional)", email, setEmail, { type: "email", inputMode: "email", placeholder: "ana@correo.com" })}
        {serverError && (
          <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger">
            {serverError}
          </p>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-lg px-4 py-2.5 text-sm text-mute hover:bg-raise hover:text-ink">
          Cancelar
        </button>
        <button type="submit" disabled={saving} className="rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink hover:brightness-110 disabled:opacity-60">
          {saving ? "Guardando en Oracle…" : initial ? "Guardar cambios" : "Registrar cliente"}
        </button>
      </div>
    </form>
  );
}

function DeleteClient({ client, onCancel, onDeleted }: { client: Client; onCancel: () => void; onDeleted: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasHistory = client.ventas + client.rentas > 0;

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.deleteClient(client.id);
      onDeleted();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <>
      <div className="px-6 py-5 text-sm">
        {hasHistory ? (
          <p className="text-ink">
            {client.nombre} tiene {client.ventas} {client.ventas === 1 ? "venta" : "ventas"} y {client.rentas} {client.rentas === 1 ? "renta" : "rentas"} registradas. No se puede eliminar
            porque esas operaciones forman parte del historial de la tienda.
          </p>
        ) : (
          <p className="text-ink">
            Se eliminará a {client.nombre} ({client.telefono}). No tiene ventas ni rentas registradas. Esta acción no se puede deshacer.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-danger">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:justify-end">
        <button onClick={onCancel} disabled={saving} className="rounded-lg px-4 py-2.5 text-sm text-mute hover:bg-raise hover:text-ink">
          {hasHistory ? "Entendido" : "Cancelar"}
        </button>
        {!hasHistory && (
          <button onClick={submit} disabled={saving} className="rounded-lg bg-danger px-5 py-2.5 text-sm font-semibold text-abyss hover:brightness-110 disabled:opacity-60">
            {saving ? "Eliminando…" : "Eliminar cliente"}
          </button>
        )}
      </div>
    </>
  );
}
