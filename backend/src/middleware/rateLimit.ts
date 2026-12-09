/**
 * Limite de peticiones (ventana fija, en memoria). Suficiente para una sola
 * instancia (plan Free de Render) y sin dependencias externas.
 *
 * Clave del cliente:
 *   - Peticion con API key valida (viene del proxy de Vercel): la IP real del
 *     visitante, que el proxy envia en "x-nexus-client-ip". Solo se confia en
 *     esa cabecera cuando la clave es valida, porque nadie mas puede ponerla.
 *   - Cualquier otra peticion: req.ip (con TRUST_PROXY=1 en Render, la IP
 *     del cliente que llega al balanceador).
 *
 * Responde 429 con Retry-After y cabeceras RateLimit-* informativas.
 */
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { hasValidApiKey } from "./auth";

type Bucket = { count: number; resetAt: number };

function clientKey(req: Request): string {
  if (hasValidApiKey(req)) {
    const forwarded = req.get("x-nexus-client-ip")?.trim();
    if (forwarded && forwarded.length <= 64) return `c:${forwarded}`;
  }
  return `ip:${req.ip ?? "desconocida"}`;
}

export function rateLimit(name: string, max: number, windowMs = env.RATE_LIMIT_WINDOW_MS) {
  const buckets = new Map<string, Bucket>();

  // Limpieza periodica de ventanas vencidas (no mantiene vivo el proceso).
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = clientKey(req);
    let b = buckets.get(key);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(key, b);
    }
    b.count++;
    const resetSec = Math.ceil((b.resetAt - now) / 1000);
    res.setHeader("RateLimit-Policy", `${max};w=${Math.round(windowMs / 1000)};name="${name}"`);
    res.setHeader("RateLimit", `limit=${max}, remaining=${Math.max(0, max - b.count)}, reset=${resetSec}`);
    if (b.count > max) {
      res.setHeader("Retry-After", String(resetSec));
      res.status(429).json({ error: "Demasiadas peticiones. Intenta de nuevo en unos segundos." });
      return;
    }
    next();
  };
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Limite general para toda la API y uno mas estricto para escrituras. */
export const generalLimiter = rateLimit("general", env.RATE_LIMIT_MAX);
const writeLimiterInner = rateLimit("escritura", env.RATE_LIMIT_WRITE_MAX);
export function writeLimiter(req: Request, res: Response, next: NextFunction) {
  if (WRITE_METHODS.has(req.method)) return writeLimiterInner(req, res, next);
  next();
}
