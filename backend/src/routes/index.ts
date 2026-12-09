import { Router } from "express";
import * as products from "../controllers/productController";
import * as catalogs from "../repositories/catalogRepository";
import { driverInfo } from "../config/db";

export const router = Router();

// Estado de la conexion con Oracle (consulta real a DUAL)
router.get("/health", async (_req, res) => {
  const db = await catalogs.ping();
  res.json({ status: "ok", database: "connected", ...driverInfo(), oracle: db });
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
