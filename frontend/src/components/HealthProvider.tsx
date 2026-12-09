"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError, type Health } from "@/lib/api";

/**
 * Estado de la conexion, compartido por toda la interfaz. Se obtiene SOLO de
 * respuestas reales de GET /api/health (que ejecuta una consulta en Oracle):
 *
 * - ok          la API respondio y Oracle ejecuto la consulta
 * - oracle-down la API respondio 503 "Base de datos no disponible"
 * - api-down    no hubo respuesta de la API (red, Render dormido, proxy sin configurar)
 * - unauthorized la API rechazo la peticion (clave del proxy incorrecta)
 * - checking    primera comprobacion en curso
 *
 * Nunca se muestra un servicio como conectado sin haberlo comprobado.
 */
export type HealthState = "checking" | "ok" | "oracle-down" | "api-down" | "unauthorized";

interface HealthValue {
  state: HealthState;
  data: Health | null;
  /** Tiempo de ida y vuelta de la ultima comprobacion (navegador -> Oracle -> navegador). */
  latencyMs: number | null;
  checkedAt: Date | null;
  refresh: () => Promise<void>;
}

const HealthContext = createContext<HealthValue>({
  state: "checking",
  data: null,
  latencyMs: null,
  checkedAt: null,
  refresh: async () => {},
});

export const useHealth = () => useContext(HealthContext);

const INTERVAL_MS = 30_000;

export function HealthProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<Omit<HealthValue, "refresh">>({
    state: "checking",
    data: null,
    latencyMs: null,
    checkedAt: null,
  });
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const t0 = performance.now();
    try {
      const data = await api.health();
      const ok = data.status === "ok" && data.database === "connected";
      setValue({ state: ok ? "ok" : "oracle-down", data: ok ? data : null, latencyMs: Math.round(performance.now() - t0), checkedAt: new Date() });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      const state: HealthState =
        status === 401 ? "unauthorized" : status === 503 && /base de datos/i.test((e as Error).message) ? "oracle-down" : "api-down";
      setValue({ state, data: null, latencyMs: null, checkedAt: new Date() });
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, INTERVAL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  return <HealthContext.Provider value={{ ...value, refresh }}>{children}</HealthContext.Provider>;
}

/** Texto y color de cada estado, para que todas las vistas digan lo mismo. */
export const HEALTH_COPY: Record<HealthState, { label: string; tone: "ok" | "warn" | "danger" | "idle" }> = {
  checking: { label: "Comprobando conexión", tone: "idle" },
  ok: { label: "Oracle conectado", tone: "ok" },
  "oracle-down": { label: "Oracle no disponible", tone: "warn" },
  "api-down": { label: "API sin respuesta", tone: "danger" },
  unauthorized: { label: "Acceso a la API rechazado", tone: "danger" },
};

export function databaseLabel(data: Health | null): string {
  if (!data) return "Oracle Database";
  return data.environment === "cloud" ? "Oracle Autonomous Database" : `Oracle Database ${data.oracle.serverVersion.split(".")[0]}c (local)`;
}
