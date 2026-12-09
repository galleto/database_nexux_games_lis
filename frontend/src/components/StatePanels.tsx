import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";

/**
 * Error de carga con instrucciones concretas. Si la API no responde, lo mas
 * comun es que el servidor gratuito de Render este despertando (30-60 s).
 */
export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-danger/35 bg-danger/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium text-danger">{message}</p>
        <p className="mt-1 text-sm text-mute">
          Si el servidor estuvo inactivo, la primera respuesta puede tardar hasta un minuto. Vuelve a intentarlo en unos segundos.
        </p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-raise px-4 py-2 text-sm text-ink transition-colors hover:border-faint"
        >
          <RefreshCw size={15} aria-hidden /> Reintentar
        </button>
      )}
    </div>
  );
}

/** Pantalla vacia: dice que paso y que se puede hacer. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      {children && <div className="mt-2 max-w-md text-sm text-mute">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Portada en carga, con la misma proporcion que la real. */
export function CoverSkeleton() {
  return <div className="aspect-[3/4] animate-pulse rounded-lg bg-raise motion-reduce:animate-none" aria-hidden />;
}
