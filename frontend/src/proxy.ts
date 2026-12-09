/**
 * Proxy de Next.js (se ejecuta en el servidor de Vercel antes de cada peticion).
 *
 * 1) Acceso de usuarios: HTTP Basic Auth para TODO el sitio (paginas y /api).
 *    Credenciales en APP_USER / APP_PASSWORD (variables de servidor, nunca
 *    llegan al navegador). El navegador muestra su ventana de inicio de sesion.
 *
 * 2) Llamadas a la API: /api/* se reenvia a BACKEND_URL (Render) agregando la
 *    cabecera secreta x-api-key (API_KEY) y la IP real del visitante para el
 *    limite de peticiones. Se eliminan las credenciales del usuario y cookies:
 *    Render nunca las recibe.
 *
 * En produccion, si falta alguna variable el sitio responde 503 (falla cerrado).
 * En `next dev` sin credenciales configuradas se permite el acceso (desarrollo).
 */
import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const REALM = 'Basic realm="NEXUS GAMES", charset="UTF-8"';
const isProd = process.env.NODE_ENV === "production";

/** Comparacion de tiempo constante (sobre hashes, asi no depende de la longitud). */
function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isAuthorized(request: NextRequest, user: string, password: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
  } catch {
    return false;
  }
  const sep = decoded.indexOf(":");
  if (sep < 0) return false;
  // Evaluar ambas comparaciones siempre (sin cortocircuito).
  const okUser = safeEqual(decoded.slice(0, sep), user);
  const okPass = safeEqual(decoded.slice(sep + 1), password);
  return okUser && okPass;
}

function plain(status: number, message: string, extra?: Record<string, string>) {
  return new NextResponse(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });
}

export function proxy(request: NextRequest) {
  const user = process.env.APP_USER;
  const password = process.env.APP_PASSWORD;

  // --- 1) Autenticacion del usuario -------------------------------------
  if (user && password) {
    if (!isAuthorized(request, user, password)) {
      return plain(401, "Autenticacion requerida", { "WWW-Authenticate": REALM });
    }
  } else if (isProd) {
    return plain(503, "Servicio no configurado");
  }

  // --- 2) Reenvio de /api/* al backend con la clave compartida ----------
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const backend = process.env.BACKEND_URL?.replace(/\/+$/, "") ?? (isProd ? undefined : "http://localhost:4000");
    const apiKey = process.env.API_KEY;
    if (!backend || (isProd && !apiKey)) return plain(503, "Servicio no configurado");

    const headers = new Headers(request.headers);
    headers.delete("authorization"); // credenciales del usuario: no salen de Vercel
    headers.delete("cookie");
    headers.delete("host"); // Render enruta por su propio dominio, no por el de Vercel
    headers.delete("x-forwarded-host");
    if (apiKey) headers.set("x-api-key", apiKey);
    else headers.delete("x-api-key");
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "";
    if (clientIp) headers.set("x-nexus-client-ip", clientIp);
    else headers.delete("x-nexus-client-ip");

    const target = new URL(`${backend}${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.rewrite(target, { request: { headers } });
  }

  return NextResponse.next();
}

export const config = {
  // Todo excepto los archivos estaticos internos de Next.js.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
