import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { router } from "./routes";
import { errorHandler } from "./middleware/errorHandler";
import { requireApiKey } from "./middleware/auth";
import { generalLimiter, writeLimiter } from "./middleware/rateLimit";

export const app = express();

app.disable("x-powered-by");
// Detras del balanceador de Render: TRUST_PROXY=1 para que req.ip sea la IP real.
app.set("trust proxy", env.TRUST_PROXY);
app.use(cors({ origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()) }));
app.use(express.json({ limit: "100kb" }));

// 1) Health check PUBLICO para Render: responde 200 al instante. No consulta
//    Oracle, no exige API_KEY y no consume cuota del limite de peticiones.
//    El estado real de la base se consulta en /api/health (protegido).
app.get("/api/healthz", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// 2) Limite de peticiones para el resto de la API, incluso para intentos sin clave.
app.use("/api", generalLimiter);

// 3) Todo lo demas exige la clave compartida del proxy del frontend.
app.use("/api", requireApiKey, writeLimiter, router);
app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});
app.use(errorHandler);
