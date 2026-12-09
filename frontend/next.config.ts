import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * El navegador solo habla con Next.js en /api/*. El reenvio al backend
 * Express (con la clave compartida x-api-key) lo hace src/proxy.ts en el
 * servidor, asi el navegador nunca conoce credenciales ni la URL de Render.
 *
 * El build de produccion FALLA si BACKEND_URL no esta configurada o no es
 * una URL valida, para no publicar un frontend que apunte a localhost.
 */
export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    const backend = process.env.BACKEND_URL;
    if (!backend) {
      throw new Error("BACKEND_URL no esta configurada. Definela (p. ej. https://<servicio>.onrender.com) antes de compilar.");
    }
    let url: URL;
    try {
      url = new URL(backend);
    } catch {
      throw new Error("BACKEND_URL no es una URL valida.");
    }
    if (url.protocol !== "https:" && process.env.VERCEL) {
      throw new Error("En Vercel, BACKEND_URL debe usar https://");
    }
  }

  return {
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
