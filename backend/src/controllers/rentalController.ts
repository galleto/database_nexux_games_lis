/** Controlador HTTP de rentas, devoluciones y cancelaciones. */
import type { Request, Response } from "express";
import * as repo from "../repositories/rentalRepository";
import { HttpError } from "../middleware/errorHandler";
import { rentalSchema, returnSchema } from "../validation/operationSchemas";
import { parseId, parsePage, parseSearch, parseWith } from "../validation/common";

const FILTERS = new Set(["ACTIVA", "DEVUELTA", "CANCELADA", "VENCIDA"]);

export async function list(req: Request, res: Response) {
  const raw = typeof req.query.estado === "string" ? req.query.estado.trim().toUpperCase() : "";
  if (raw && !FILTERS.has(raw)) throw new HttpError(400, "estado debe ser activa, vencida, devuelta o cancelada");
  res.json(
    await repo.findAll({ estado: (raw || undefined) as repo.RentalFilter | undefined, q: parseSearch(req.query.q), ...parsePage(req.query) }),
  );
}

export async function getOne(req: Request, res: Response) {
  const rental = await repo.findById(parseId(req.params.id));
  if (!rental) throw new HttpError(404, "Renta no encontrada");
  res.json(rental);
}

export async function create(req: Request, res: Response) {
  const { rental, repetida } = await repo.create(parseWith(rentalSchema, req.body));
  res.status(repetida ? 200 : 201).json({ ...rental, repetida });
}

export async function registerReturn(req: Request, res: Response) {
  res.json(await repo.registerReturn(parseId(req.params.id), parseWith(returnSchema, req.body ?? {})));
}

export async function cancel(req: Request, res: Response) {
  res.json(await repo.cancel(parseId(req.params.id)));
}
