import type { NextConfig } from "next";

/**
 * El navegador solo habla con Next.js en /api/*; Next.js reenvia esas
 * peticiones al backend Express. Asi el frontend nunca conoce credenciales
 * de Oracle y se evitan problemas de CORS.
 */
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
