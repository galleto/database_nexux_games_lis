/** Controlador HTTP de productos: traduce peticiones REST a operaciones del repositorio. */
import type { Request, Response } from "express";
import * as repo from "../repositories/productRepository";
import { productSchema } from "../validation/productSchema";
import { HttpError } from "../middleware/errorHandler";
import { parseId, parseWith } from "../validation/common";

const parseBody = (body: unknown) => parseWith(productSchema, body);

export async function list(req: Request, res: Response) {
  const search = typeof req.query.q === "string" ? req.query.q : undefined;
  res.json(await repo.findAll(search));
}

export async function getOne(req: Request, res: Response) {
  const product = await repo.findById(parseId(req.params.id));
  if (!product) throw new HttpError(404, "Producto no encontrado");
  res.json(product);
}

export async function create(req: Request, res: Response) {
  const product = await repo.create(parseBody(req.body));
  res.status(201).json(product);
}

export async function update(req: Request, res: Response) {
  const product = await repo.update(parseId(req.params.id), parseBody(req.body));
  if (!product) throw new HttpError(404, "Producto no encontrado");
  res.json(product);
}

export async function remove(req: Request, res: Response) {
  const deleted = await repo.remove(parseId(req.params.id));
  if (!deleted) throw new HttpError(404, "Producto no encontrado");
  res.status(204).end();
}

export async function stats(_req: Request, res: Response) {
  res.json(await repo.stats());
}
