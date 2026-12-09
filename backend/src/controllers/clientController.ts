/** Controlador HTTP de clientes (CRUD). */
import type { Request, Response } from "express";
import * as repo from "../repositories/clientRepository";
import { HttpError } from "../middleware/errorHandler";
import { clientSchema } from "../validation/operationSchemas";
import { parseId, parsePage, parseSearch, parseWith } from "../validation/common";

export async function list(req: Request, res: Response) {
  res.json(await repo.findAll({ q: parseSearch(req.query.q), ...parsePage(req.query) }));
}

export async function getOne(req: Request, res: Response) {
  const client = await repo.findById(parseId(req.params.id));
  if (!client) throw new HttpError(404, "Cliente no encontrado");
  res.json(client);
}

export async function create(req: Request, res: Response) {
  res.status(201).json(await repo.create(parseWith(clientSchema, req.body)));
}

export async function update(req: Request, res: Response) {
  const client = await repo.update(parseId(req.params.id), parseWith(clientSchema, req.body));
  if (!client) throw new HttpError(404, "Cliente no encontrado");
  res.json(client);
}

export async function remove(req: Request, res: Response) {
  const deleted = await repo.remove(parseId(req.params.id));
  if (!deleted) throw new HttpError(404, "Cliente no encontrado");
  res.status(204).end();
}
