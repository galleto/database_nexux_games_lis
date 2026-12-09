/** Controlador HTTP de ventas. Las ventas no se modifican ni se borran: son historial. */
import type { Request, Response } from "express";
import * as repo from "../repositories/saleRepository";
import { HttpError } from "../middleware/errorHandler";
import { saleSchema } from "../validation/operationSchemas";
import { parseId, parsePage, parseSearch, parseWith } from "../validation/common";

export async function list(req: Request, res: Response) {
  const idCliente = req.query.idCliente === undefined ? undefined : parseId(req.query.idCliente);
  res.json(await repo.findAll({ q: parseSearch(req.query.q), idCliente, ...parsePage(req.query) }));
}

export async function getOne(req: Request, res: Response) {
  const sale = await repo.findById(parseId(req.params.id));
  if (!sale) throw new HttpError(404, "Venta no encontrada");
  res.json(sale);
}

/** 201 si se registro; 200 si la misma claveOperacion ya existia (no se duplica). */
export async function create(req: Request, res: Response) {
  const { sale, repetida } = await repo.create(parseWith(saleSchema, req.body));
  res.status(repetida ? 200 : 201).json({ ...sale, repetida });
}
