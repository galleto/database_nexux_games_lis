"use client";

import { useEffect, useRef, type ReactNode } from "react";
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

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${width} rounded-xl border border-ink-700 bg-ink-900 p-0 text-[#e6ebf3] shadow-2xl shadow-black/60 backdrop:bg-black/60`}
    >
      {open && (
        <>
          <div className="flex items-center justify-between border-b border-ink-800 px-5 py-4">
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <button onClick={onClose} aria-label="Cerrar" className="rounded p-1 text-mute hover:bg-ink-800 hover:text-white">
              <X size={18} />
            </button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}
