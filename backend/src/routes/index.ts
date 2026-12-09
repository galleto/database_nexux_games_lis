import { Router } from "express";
import * as products from "../controllers/productController";
import * as clients from "../controllers/clientController";
import * as sales from "../controllers/saleController";
import * as rentals from "../controllers/rentalController";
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

// Clientes (CRUD)
router.get("/clients", clients.list);
router.get("/clients/:id", clients.getOne);
router.post("/clients", clients.create);
router.put("/clients/:id", clients.update);
router.delete("/clients/:id", clients.remove);

// Ventas (historial: se consultan y se registran; no se modifican ni se borran)
router.get("/sales", sales.list);
router.get("/sales/:id", sales.getOne);
router.post("/sales", sales.create);

// Rentas, devoluciones (totales o parciales) y cancelaciones
router.get("/rentals", rentals.list);
router.get("/rentals/:id", rentals.getOne);
router.post("/rentals", rentals.create);
router.post("/rentals/:id/returns", rentals.registerReturn);
router.post("/rentals/:id/cancel", rentals.cancel);

// Catalogos e indicadores
router.get("/categories", async (_req, res) => res.json(await catalogs.findCategories()));
router.get("/platforms", async (_req, res) => res.json(await catalogs.findPlatforms()));
router.get("/stats", products.stats);
