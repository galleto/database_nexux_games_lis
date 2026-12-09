"use client";

import { cloneElement, useId, useState, type FormEvent, type ReactElement } from "react";
import { ApiError, type Option, type Product, type ProductInput } from "@/lib/api";

type Errors = Partial<Record<keyof ProductInput, string>>;

/** Validacion en el frontend; el backend y Oracle vuelven a validar. */
function validate(v: ProductInput): Errors {
  const e: Errors = {};
  if (!/^[A-Z0-9-]{4,20}$/.test(v.sku)) e.sku = "4 a 20 caracteres: letras mayusculas, numeros o guiones.";
  if (v.nombre.trim().length < 2) e.nombre = "Escribe el nombre del videojuego.";
  if (!v.idCategoria) e.idCategoria = "Selecciona una categoria.";
  if (!v.idPlataforma) e.idPlataforma = "Selecciona una plataforma.";
  if (!Number.isFinite(v.precio) || v.precio < 0) e.precio = "El precio debe ser 0 o mayor.";
  if (!Number.isInteger(v.stock) || v.stock < 0) e.stock = "Entero, 0 o mayor.";
  if (!Number.isInteger(v.stockMinimo) || v.stockMinimo < 0) e.stockMinimo = "Entero, 0 o mayor.";
  return e;
}

export function ProductForm({
  initial,
  categories,
  platforms,
  onSubmit,
  onCancel,
}: {
  initial?: Product;
  categories: Option[];
  platforms: Option[];
  onSubmit: (data: ProductInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({
    sku: initial?.sku ?? "",
    nombre: initial?.nombre ?? "",
    idCategoria: String(initial?.idCategoria ?? ""),
    idPlataforma: String(initial?.idPlataforma ?? ""),
    precio: String(initial?.precio ?? ""),
    stock: String(initial?.stock ?? "0"),
    stockMinimo: String(initial?.stockMinimo ?? "5"),
  });
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (k: keyof typeof values) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [k]: k === "sku" ? e.target.value.toUpperCase() : e.target.value }));
    // Al corregir un campo se limpia su mensaje de error
    setErrors((errs) => (errs[k] ? { ...errs, [k]: undefined } : errs));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const data: ProductInput = {
      sku: values.sku.trim(),
      nombre: values.nombre.trim(),
      idCategoria: Number(values.idCategoria),
      idPlataforma: Number(values.idPlataforma),
      precio: values.precio === "" ? NaN : Number(values.precio),
      stock: values.stock === "" ? NaN : Number(values.stock),
      stockMinimo: values.stockMinimo === "" ? NaN : Number(values.stockMinimo),
    };
    const e = validate(data);
    setErrors(e);
    setServerError(null);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await onSubmit(data);
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.campo, d.mensaje])));
      }
      setServerError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-4 px-5 py-5 sm:grid-cols-2">
        <Field label="SKU" error={errors.sku} hint="Ej. PS5-ELDEN-RING">
          <input value={values.sku} onChange={set("sku")} maxLength={20} className={input(errors.sku) + " font-mono"} autoFocus />
        </Field>
        <Field label="Precio (MXN)" error={errors.precio}>
          <input type="number" min={0} step="0.01" value={values.precio} onChange={set("precio")} className={input(errors.precio)} />
        </Field>
        <Field label="Nombre del videojuego" error={errors.nombre} full>
          <input value={values.nombre} onChange={set("nombre")} maxLength={120} className={input(errors.nombre)} />
        </Field>
        <Field label="Categoria" error={errors.idCategoria}>
          <select value={values.idCategoria} onChange={set("idCategoria")} className={input(errors.idCategoria)}>
            <option value="">Seleccionar...</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Plataforma" error={errors.idPlataforma}>
          <select value={values.idPlataforma} onChange={set("idPlataforma")} className={input(errors.idPlataforma)}>
            <option value="">Seleccionar...</option>
            {platforms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Existencias" error={errors.stock}>
          <input type="number" min={0} step={1} value={values.stock} onChange={set("stock")} className={input(errors.stock)} />
        </Field>
        <Field label="Stock minimo" error={errors.stockMinimo}>
          <input type="number" min={0} step={1} value={values.stockMinimo} onChange={set("stockMinimo")} className={input(errors.stockMinimo)} />
        </Field>
      </div>

      {serverError && (
        <p role="alert" className="mx-5 mb-4 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {serverError}
        </p>
      )}

      <div className="flex justify-end gap-2 border-t border-ink-800 px-5 py-4">
        <button type="button" onClick={onCancel} className="rounded-md px-4 py-2 text-sm text-soft hover:bg-ink-800">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-signal px-4 py-2 text-sm font-medium text-ink-950 hover:bg-signal/90 disabled:opacity-60"
        >
          {saving ? "Guardando..." : initial ? "Guardar cambios" : "Registrar producto"}
        </button>
      </div>
    </form>
  );
}

const input = (err?: string) =>
  `w-full rounded-md border bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-600 ${
    err ? "border-danger/70" : "border-ink-700 hover:border-ink-600"
  }`;

function Field({
  label,
  error,
  hint,
  full,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  full?: boolean;
  children: ReactElement<{ id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }>;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-soft">
        {label}
      </label>
      {cloneElement(children, {
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": error || hint ? msgId : undefined,
      })}
      {error ? (
        <span id={msgId} className="mt-1 block text-xs text-danger">
          {error}
        </span>
      ) : hint ? (
        <span id={msgId} className="mt-1 block text-xs text-mute">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
