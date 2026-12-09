import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { router } from "./routes";
import { errorHandler } from "./middleware/errorHandler";
import { requireApiKey } from "./middleware/auth";
import { generalLimiter, writeLimiter } from "./middleware/rateLimit";
import * as catalogs from "./repositories/catalogRepository";

export const app = express();

app.disable("x-powered-by");
// Detras del balanceador de Render: TRUST_PROXY=1 para que req.ip sea la IP real.
app.set("trust proxy", env.TRUST_PROXY);
app.use(cors({ origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()) }));
app.use(express.json({ limit: "100kb" }));

// 1) Limite de peticiones para todo, incluso para intentos sin clave.
app.use("/api", generalLimiter);

// 2) Health check PUBLICO (Render): solo "ok"/"error", sin datos internos.
app.get("/api/healthz", async (_req, res) => {
  try {
    res.json({ status: (await catalogs.alive()) ? "ok" : "error" });
  } catch {
    res.status(503).json({ status: "error" });
  }
});

// 3) Todo lo demas exige la clave compartida del proxy del frontend.
app.use("/api", requireApiKey, writeLimiter, router);
app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});
app.use(errorHandler);
