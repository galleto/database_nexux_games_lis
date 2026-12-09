"use client";

import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { HEALTH_COPY, databaseLabel, useHealth, type HealthState } from "@/components/HealthProvider";

/**
 * Arquitectura y estado de la conexion.
 * - "Verificado ahora": SOLO datos de la respuesta real de GET /api/health.
 * - "Configuracion del despliegue": lo que esta documentado (docs/DEPLOY.md);
 *   se presenta como configuracion, no como algo comprobado en vivo.
 * Nunca se muestran credenciales, claves, wallet ni cadenas de conexion.
 */

// Vercel define NEXT_PUBLIC_VERCEL_ENV durante el build; fuera de Vercel no existe.
const VERCEL_ENV = process.env.NEXT_PUBLIC_VERCEL_ENV;

const STEPS = [
  {
    where: "Navegador",
    title: "Usuario",
    text: "Usa la interfaz. Todas las llamadas van a /api en el mismo dominio del sitio.",
  },
  {
    where: "Vercel",
    title: "Frontend Next.js",
    text: "El proxy del servidor pide usuario y contraseña, y reenvía /api agregando la clave secreta x-api-key.",
  },
  {
    where: "Render",
    title: "API REST Express",
    text: "Comprueba la clave, limita las peticiones, valida los datos con Zod y ejecuta el SQL con bind variables.",
  },
  {
    where: "Render → Oracle Cloud",
    title: "node-oracledb (Thin)",
    text: "Conexión cifrada mTLS con el wallet de la base, a través de un pool de conexiones.",
  },
  {
    where: "Oracle Cloud",
    title: "Oracle Autonomous Database",
    text: "Esquema NEXUS_APP: tablas, secuencias, triggers y restricciones. La respuesta vuelve por el mismo camino en JSON.",
  },
];

const OPERATIONS = [
  { action: "Ver el catálogo", method: "GET", path: "/api/products", sql: "SELECT … FROM PRODUCTOS JOIN CATEGORIAS JOIN PLATAFORMAS" },
  { action: "Buscar", method: "GET", path: "/api/products?q=", sql: "… WHERE UPPER(NOMBRE) LIKE '%' || UPPER(:term) || '%'" },
  { action: "Registrar producto", method: "POST", path: "/api/products", sql: "INSERT INTO PRODUCTOS (…) VALUES (:sku, …) RETURNING ID_PRODUCTO INTO :id" },
  { action: "Guardar cambios", method: "PUT", path: "/api/products/:id", sql: "UPDATE PRODUCTOS SET … WHERE ID_PRODUCTO = :id" },
  { action: "Eliminar", method: "DELETE", path: "/api/products/:id", sql: "DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = :id" },
  { action: "Indicadores de Inicio", method: "GET", path: "/api/stats", sql: "SELECT COUNT(*), SUM(STOCK), SUM(STOCK_TOTAL * PRECIO), (SELECT SUM(TOTAL) FROM VENTAS) …" },
  { action: "Registrar cliente", method: "POST", path: "/api/clients", sql: "INSERT INTO CLIENTES (NOMBRE, TELEFONO, EMAIL) VALUES (:nombre, …) RETURNING ID_CLIENTE INTO :id" },
  { action: "Registrar venta", method: "POST", path: "/api/sales", sql: "INSERT INTO VENTAS …; UPDATE PRODUCTOS SET STOCK = STOCK - :n, STOCK_TOTAL = STOCK_TOTAL - :n WHERE STOCK >= :n; INSERT INTO DETALLE_VENTAS …; COMMIT" },
  { action: "Registrar renta", method: "POST", path: "/api/rentals", sql: "INSERT INTO RENTAS …; UPDATE PRODUCTOS SET STOCK = STOCK - :n WHERE STOCK >= :n; INSERT INTO DETALLE_RENTAS …; COMMIT" },
  { action: "Registrar devolución", method: "POST", path: "/api/rentals/:id/returns", sql: "SELECT … FOR UPDATE; UPDATE DETALLE_RENTAS SET CANTIDAD_DEVUELTA = CANTIDAD_DEVUELTA + :n …; UPDATE PRODUCTOS SET STOCK = STOCK + :n; COMMIT" },
  { action: "Cancelar renta", method: "POST", path: "/api/rentals/:id/cancel", sql: "UPDATE PRODUCTOS SET STOCK = STOCK + :n; UPDATE RENTAS SET ESTADO = 'CANCELADA' …; COMMIT" },
];

const TABLES = [
  { name: "CATEGORIAS", cols: "ID_CATEGORIA (PK), NOMBRE (UNIQUE), DESCRIPCION" },
  { name: "PLATAFORMAS", cols: "ID_PLATAFORMA (PK), NOMBRE (UNIQUE), FABRICANTE" },
  { name: "PRODUCTOS", cols: "ID_PRODUCTO (PK), SKU (UNIQUE), NOMBRE, ID_CATEGORIA (FK), ID_PLATAFORMA (FK), PRECIO (venta), PRECIO_RENTA_DIA, STOCK (disponibles), STOCK_TOTAL (físicas), STOCK_MINIMO, FECHA_REGISTRO" },
  { name: "CLIENTES", cols: "ID_CLIENTE (PK), NOMBRE, TELEFONO (UNIQUE), EMAIL (UNIQUE), FECHA_REGISTRO" },
  { name: "VENTAS", cols: "ID_VENTA (PK), ID_CLIENTE (FK), CLAVE_OPERACION (UNIQUE), FECHA_VENTA, TOTAL" },
  { name: "DETALLE_VENTAS", cols: "ID_VENTA + ID_PRODUCTO (PK, FK), CANTIDAD, PRECIO_UNITARIO (histórico), SUBTOTAL (virtual)" },
  { name: "RENTAS", cols: "ID_RENTA (PK), ID_CLIENTE (FK), CLAVE_OPERACION (UNIQUE), FECHA_RENTA, DIAS, FECHA_LIMITE (virtual), ESTADO, TOTAL, RECARGO, FECHA_CIERRE" },
  { name: "DETALLE_RENTAS", cols: "ID_RENTA + ID_PRODUCTO (PK, FK), CANTIDAD, PRECIO_DIA (histórico), DIAS, SUBTOTAL (virtual), CANTIDAD_DEVUELTA" },
];

const TONE_TEXT: Record<string, string> = { ok: "text-ok", warn: "text-warn", danger: "text-danger", idle: "text-mute" };

export default function ArchitecturePage() {
  const { state, data, latencyMs, checkedAt, refresh } = useHealth();
  const apiAnswered: Record<HealthState, boolean | null> = {
    checking: null,
    ok: true,
    "oracle-down": true,
    unauthorized: true,
    "api-down": false,
  };
  const api = apiAnswered[state];

  return (
    <>
      <PageHeader
        title="Arquitectura"
        description="Cómo viaja una operación desde el navegador hasta Oracle Autonomous Database y qué parte del sistema se comprobó en este momento."
      />

      {/* Estado verificado en vivo */}
      <section aria-labelledby="verificado" className="rounded-2xl border border-line-soft bg-deep">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-6 py-4">
          <div>
            <h2 id="verificado" className="font-display text-base font-semibold text-ink">
              Verificado ahora
            </h2>
            <p className="mt-0.5 text-sm text-mute">
              Resultado de GET /api/health, que ejecuta una consulta en Oracle.{" "}
              {checkedAt && <span className="text-faint">Última comprobación: {checkedAt.toLocaleTimeString("es-MX")}.</span>}
            </p>
          </div>
          <button
            onClick={refresh}
            className="flex items-center gap-2 rounded-lg border border-line px-3.5 py-2 text-sm text-ink transition-colors hover:border-faint"
          >
            <RefreshCw size={15} className={state === "checking" ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
            Comprobar de nuevo
          </button>
        </div>

        <dl className="grid divide-y divide-line-soft md:grid-cols-3 md:divide-x md:divide-y-0">
          <Check
            label="API REST"
            value={api === null ? "Comprobando…" : api ? "Respondió" : "Sin respuesta"}
            tone={api === null ? "idle" : api ? "ok" : "danger"}
            detail={
              api === false
                ? "No llegó respuesta. Si el servidor gratuito estuvo inactivo, tarda hasta un minuto en despertar."
                : latencyMs !== null
                  ? `Ida y vuelta completa en ${latencyMs} ms.`
                  : "Express 5 sobre Node.js."
            }
          />
          <Check
            label="Base de datos"
            value={HEALTH_COPY[state].label}
            tone={HEALTH_COPY[state].tone}
            detail={
              data
                ? `${databaseLabel(data)}, versión ${data.oracle.serverVersion}.`
                : state === "oracle-down"
                  ? "La API respondió, pero no pudo abrir una conexión con Oracle."
                  : "Sin datos verificados."
            }
          />
          <Check
            label="Sesión en Oracle"
            value={data ? data.oracle.USUARIO : "Sin verificar"}
            tone={data ? "ok" : "idle"}
            detail={data ? `${data.driver} ${data.driverVersion} en modo ${data.thinMode ? "Thin" : "Thick"}${data.environment ? `, entorno ${data.environment}` : ""}.` : "El usuario se obtiene de la consulta USER FROM DUAL."}
          />
        </dl>
        <p className="border-t border-line-soft px-6 py-3 text-xs text-faint">
          Frontend:{" "}
          {VERCEL_ENV ? `compilado en Vercel (entorno ${VERCEL_ENV}).` : "ejecución fuera de Vercel (desarrollo local)."} Credenciales, claves y wallet nunca llegan al navegador.
        </p>
      </section>

      {/* Recorrido de una peticion: es una secuencia real, por eso va numerado */}
      <section aria-labelledby="recorrido" className="mt-12">
        <h2 id="recorrido" className="font-display text-lg font-semibold text-ink">
          Recorrido de una operación
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-mute">Configuración del despliegue documentada en docs/DEPLOY.md.</p>
        <ol className="mt-6 grid gap-3 md:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-line-soft bg-deep p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-plasma/15 font-display text-xs font-semibold text-plasma">{i + 1}</span>
                <span className="text-xs text-mute">{s.where}</span>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-mute">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-12 grid gap-6 lg:grid-cols-5">
        {/* Que SQL ejecuta cada accion */}
        <section aria-labelledby="sql" className="lg:col-span-3">
          <h2 id="sql" className="font-display text-lg font-semibold text-ink">
            Qué ejecuta cada acción
          </h2>
          <p className="mt-1 text-sm text-mute">Todo el SQL vive en el backend (backend/src/repositories) y usa bind variables.</p>
          <div className="mt-5 overflow-x-auto rounded-2xl border border-line-soft bg-deep">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left text-xs text-mute">
                  <th className="px-4 py-3 font-medium">Acción</th>
                  <th className="px-4 py-3 font-medium">Petición</th>
                  <th className="px-4 py-3 font-medium">SQL en Oracle</th>
                </tr>
              </thead>
              <tbody>
                {OPERATIONS.map((o) => (
                  <tr key={o.action} className="border-b border-line-soft/70 align-top last:border-0">
                    <td className="px-4 py-3 text-ink">{o.action}</td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-mute">
                      <span className="text-plasma">{o.method}</span> {o.path}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-mute">{o.sql}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Modelo de datos */}
        <section aria-labelledby="modelo" className="lg:col-span-2">
          <h2 id="modelo" className="font-display text-lg font-semibold text-ink">
            Modelo de datos
          </h2>
          <p className="mt-1 text-sm text-mute">
            Ocho tablas: el catálogo, los clientes y las ventas y rentas con su detalle. Los ID los asignan secuencias mediante triggers.
          </p>
          <ul className="mt-5 space-y-3">
            {TABLES.map((t) => (
              <li key={t.name} className="rounded-2xl border border-line-soft bg-deep px-5 py-4">
                <p className="font-mono text-sm font-medium text-ink">{t.name}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-mute">{t.cols}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13px] leading-relaxed text-mute">
            80 restricciones: claves primarias y foráneas, UNIQUE en SKU, teléfono y claves de operación, CHECK de precios, cantidades, estados y STOCK ≤ STOCK_TOTAL, y NOT NULL en los campos obligatorios. Ventas, rentas y devoluciones se ejecutan en una transacción.
          </p>
        </section>
      </div>
    </>
  );
}

function Check({ label, value, tone, detail }: { label: string; value: string; tone: string; detail: string }) {
  return (
    <div className="px-6 py-5">
      <dt className="text-[13px] text-mute">{label}</dt>
      <dd className={`mt-1.5 font-display text-base font-semibold ${TONE_TEXT[tone]}`}>{value}</dd>
      <dd className="mt-1 text-[13px] leading-relaxed text-mute">{detail}</dd>
    </div>
  );
}
