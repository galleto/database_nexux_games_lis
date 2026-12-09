"use client";

/** Paginacion de listados (la API pagina en Oracle con OFFSET ... FETCH NEXT). */
export function Pager({ offset, total, onChange, size = 10 }: { offset: number; total: number; onChange: (o: number) => void; size?: number }) {
  return (
    <div className="flex items-center justify-between border-t border-line-soft px-4 py-3 text-xs text-mute">
      <span className="tabular-nums">
        {offset + 1}–{Math.min(offset + size, total)} de {total}
      </span>
      <div className="flex gap-2">
        <button onClick={() => onChange(Math.max(0, offset - size))} disabled={offset === 0} className="rounded-md border border-line px-3 py-1.5 hover:border-faint disabled:opacity-40">
          Anteriores
        </button>
        <button onClick={() => onChange(offset + size)} disabled={offset + size >= total} className="rounded-md border border-line px-3 py-1.5 hover:border-faint disabled:opacity-40">
          Siguientes
        </button>
      </div>
    </div>
  );
}
