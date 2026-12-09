"use client";

import { useEffect, useState } from "react";
import { api, type Health } from "@/lib/api";

/** Indicador real del estado de la conexion: consulta /api/health (SELECT ... FROM DUAL). */
export function ConnectionStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = () =>
      api
        .health()
        .then((h) => alive && (setHealth(h), setError(false)))
        .catch(() => alive && setError(true));
    check();
    const t = setInterval(check, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const ok = health && !error;
  return (
    <div className="rounded-lg border border-ink-800 bg-ink-850 p-3">
      <div className="flex items-center gap-2 text-xs font-medium">
        <span
          className={`h-2 w-2 rounded-full ${ok ? "bg-signal" : error ? "bg-danger" : "bg-ink-600"}`}
          aria-hidden
        />
        <span className={ok ? "text-soft" : error ? "text-danger" : "text-mute"}>
          {ok ? "Oracle conectado" : error ? "Sin conexion" : "Verificando..."}
        </span>
      </div>
      {ok && (
        <dl className="mt-2 space-y-0.5 font-mono text-[10px] leading-relaxed text-mute">
          <div>Oracle {health.oracle.serverVersion}</div>
          <div>
            {health.oracle.USUARIO}@{health.oracle.SERVICIO}
          </div>
          <div>
            {health.driver} {health.driverVersion} · {health.thinMode ? "Thin" : "Thick"}
          </div>
        </dl>
      )}
    </div>
  );
}
