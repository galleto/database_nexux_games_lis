"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Modal accesible basado en <dialog> nativo (Esc para cerrar, foco atrapado). */
export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${width} max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-line bg-deep p-0 text-ink shadow-2xl shadow-black/70 backdrop:bg-[#05070d]/75 backdrop:backdrop-blur-sm`}
    >
      {open && (
        <>
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-deep px-6 py-4">
            <h2 id={titleId} className="font-display text-base font-semibold text-ink">{title}</h2>
            <button onClick={onClose} aria-label="Cerrar" className="rounded-md p-1.5 text-mute transition-colors hover:bg-raise hover:text-ink">
              <X size={18} />
            </button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}
