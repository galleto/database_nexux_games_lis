"use client";

import Link from "next/link";
import { HEALTH_COPY, databaseLabel, useHealth } from "./HealthProvider";

const DOT: Record<string, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
  idle: "bg-faint animate-pulse motion-reduce:animate-none",
};

/** Indicador compacto del encabezado. El detalle completo esta en /arquitectura. */
export function ConnectionStatus() {
  const { state, data, latencyMs } = useHealth();
  const copy = HEALTH_COPY[state];
  return (
    <Link
      href="/arquitectura"
      title="Ver el estado verificado de la conexion"
      className="flex items-center gap-2.5 rounded-full border border-line bg-deep/80 py-1.5 pr-3.5 pl-3 text-xs transition-colors hover:border-faint"
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[copy.tone]}`} aria-hidden />
      <span className="leading-tight">
        <span className={`block font-medium ${copy.tone === "ok" ? "text-ink" : copy.tone === "idle" ? "text-mute" : copy.tone === "warn" ? "text-warn" : "text-danger"}`}>
          {copy.label}
        </span>
        {state === "ok" && (
          <span className="hidden text-[11px] text-mute sm:block">
            {databaseLabel(data)}
            {latencyMs !== null && <span className="text-faint"> en {latencyMs} ms</span>}
          </span>
        )}
      </span>
    </Link>
  );
}
