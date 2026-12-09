import { Router } from "express";
import * as products from "../controllers/productController";
import * as catalogs from "../repositories/catalogRepository";
import { driverInfo } from "../config/db";
import { env } from "../config/env";

export const router = Router();

// Estado de la conexion con Oracle (consulta real a DUAL)
// (requiere la clave del proxy; en la nube no se expone el nombre interno del servicio)
router.get("/health", async (_req, res) => {
  const { SERVICIO, ...db } = await catalogs.ping();
  const oracle = env.DB_ENV === "cloud" ? { ...db, SERVICIO: "Oracle Autonomous Database" } : { ...db, SERVICIO };
  res.json({ status: "ok", database: "connected", ...driverInfo(), oracle });
});

// CRUD de productos
router.get("/products", products.list);
router.get("/products/:id", products.getOne);
router.post("/products", products.create);
router.put("/products/:id", products.update);
router.delete("/products/:id", products.remove);

// Catalogos e indicadores
router.get("/categories", async (_req, res) => res.json(await catalogs.findCategories()));
router.get("/platforms", async (_req, res) => res.json(await catalogs.findPlatforms()));
router.get("/stats", products.stats);
