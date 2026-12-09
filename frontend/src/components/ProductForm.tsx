"use client";

import { cloneElement, useId, useState, type FormEvent, type ReactElement } from "react";
import { ApiError, type Option, type Product, type ProductInput } from "@/lib/api";
import { GameCover } from "./GameCover";

type Errors = Partial<Record<keyof ProductInput, string>>;

/** Validacion en el frontend; el backend y Oracle vuelven a validar. */
function validate(v: ProductInput): Errors {
  const e: Errors = {};
  if (!/^[A-Z0-9-]{4,20}$/.test(v.sku)) e.sku = "De 4 a 20 caracteres: letras mayúsculas, números o guiones.";
  if (v.nombre.trim().length < 2) e.nombre = "Escribe el nombre del videojuego.";
  if (!v.idCategoria) e.idCategoria = "Selecciona una categoría.";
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

  const categoryName = categories.find((c) => String(c.id) === values.idCategoria)?.nombre ?? "";
  const platformName = platforms.find((p) => String(p.id) === values.idPlataforma)?.nombre ?? "";

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-6 px-6 py-6 sm:grid-cols-[9.5rem_1fr]">
        {/* Vista previa: la portada se genera con los mismos datos que se guardaran en Oracle */}
        <div className="hidden sm:block" aria-hidden>
          <GameCover
            sku={values.sku}
            nombre={values.nombre || "Nombre del juego"}
            plataforma={platformName || "Plataforma"}
            categoria={categoryName}
            agotado={values.stock === "0"}
            decorative
          />
          <p className="mt-2 text-center text-[11px] leading-snug text-faint">Vista previa de la portada</p>
        </div>

        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label="Nombre del videojuego" error={errors.nombre} full>
            <input value={values.nombre} onChange={set("nombre")} maxLength={120} className={input(errors.nombre)} autoFocus />
          </Field>
          <Field label="SKU" error={errors.sku} hint="Ej. PS5-ELDEN-RING">
            <input value={values.sku} onChange={set("sku")} maxLength={20} className={input(errors.sku) + " font-mono uppercase"} />
          </Field>
          <Field label="Precio (MXN)" error={errors.precio}>
            <input type="number" inputMode="decimal" min={0} step="0.01" value={values.precio} onChange={set("precio")} className={input(errors.precio)} />
          </Field>
          <Field label="Categoría" error={errors.idCategoria}>
            <select value={values.idCategoria} onChange={set("idCategoria")} className={input(errors.idCategoria)}>
              <option value="">Seleccionar…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Plataforma" error={errors.idPlataforma}>
            <select value={values.idPlataforma} onChange={set("idPlataforma")} className={input(errors.idPlataforma)}>
              <option value="">Seleccionar…</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Existencias" error={errors.stock}>
            <input type="number" inputMode="numeric" min={0} step={1} value={values.stock} onChange={set("stock")} className={input(errors.stock)} />
          </Field>
          <Field label="Stock mínimo" error={errors.stockMinimo} hint="Por debajo se marca para reabastecer">
            <input type="number" inputMode="numeric" min={0} step={1} value={values.stockMinimo} onChange={set("stockMinimo")} className={input(errors.stockMinimo)} />
          </Field>
        </div>
      </div>

      {serverError && (
        <p role="alert" className="mx-6 mb-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger">
          {serverError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-6 py-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2.5 text-sm text-mute transition-colors hover:bg-raise hover:text-ink">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-plasma px-5 py-2.5 text-sm font-semibold text-plasma-ink transition-[filter,opacity] hover:brightness-110 disabled:opacity-60"
        >
          {saving ? "Guardando en Oracle…" : initial ? "Guardar cambios" : "Registrar producto"}
        </button>
      </div>
    </form>
  );
}

const input = (err?: string) =>
  `w-full rounded-lg border bg-abyss px-3 py-2.5 text-sm text-ink placeholder:text-faint transition-colors ${
    err ? "border-danger/70" : "border-line hover:border-faint"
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
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-mute">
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
        <span id={msgId} className="mt-1 block text-xs text-faint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
