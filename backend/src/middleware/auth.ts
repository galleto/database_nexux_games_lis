/**
 * Autenticacion entre servicios: el proxy del frontend (Vercel) envia la
 * cabecera "x-api-key" con una clave compartida que solo conocen Vercel y
 * Render. Sin ella, la API responde 401 y no ejecuta ninguna consulta.
 *
 * - La comparacion es de tiempo constante (sobre hashes SHA-256).
 * - Sin API_KEY configurada (solo en local) no se exige clave; con
 *   DB_ENV=cloud la API no arranca sin ella (ver config/env.ts).
 */
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

const expected = env.API_KEY ? crypto.createHash("sha256").update(env.API_KEY).digest() : undefined;

/** true si la peticion trae la clave correcta (o si no se exige clave). */
export function hasValidApiKey(req: Request): boolean {
  if (!expected) return true;
  const sent = req.get("x-api-key");
  if (!sent) return false;
  const digest = crypto.createHash("sha256").update(sent).digest();
  return crypto.timingSafeEqual(digest, expected);
}

export function requireApiKey(req: Request, res: Response, next: NextFunction) {
  if (hasValidApiKey(req)) return next();
  res.status(401).json({ error: "No autorizado" });
}
