/**
 * Diagnostico por etapas de la conexion a Oracle Autonomous Database (mTLS).
 *
 * Motivo: el alias del tnsnames.ora trae retry_count=20 y retry_delay=3, asi
 * que cualquier fallo de red o TLS se reintenta durante mas de 60 s y el pool
 * solo informa NJS-040 (queueTimeout). Este modulo separa las etapas para
 * saber DONDE falla:
 *
 *   1. Archivos     tnsnames.ora y ewallet.pem: existencia, estructura y huella
 *   2. Wallet       la contrasena descifra la clave privada (sin red)
 *   3. DNS          el host del alias resuelve
 *   4. TCP          el puerto del alias acepta conexiones
 *   5. TLS/mTLS     handshake con el certificado del wallet
 *   6. Oracle       sesion real (SELECT USER FROM DUAL)
 *
 * Reglas:
 * - Solo LEE los archivos del wallet; nunca los modifica.
 * - retry_count=0 se aplica SOLO a una copia en memoria del descriptor, para
 *   la conexion de diagnostico. El alias original y el pool no cambian.
 * - Cada etapa tiene un tiempo maximo; ninguna puede dejar el proceso colgado.
 * - Nunca imprime contrasenas, usuario/clave, hosts, IPs, nombres de servicio
 *   ni contenido del wallet. Las huellas SHA-256 son de 12 caracteres: sirven
 *   para comparar el archivo local con el de Render, no para reconstruirlo.
 */
import crypto from "node:crypto";
import dns from "node:dns";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";
import oracledb from "oracledb";
import { env } from "./env";

const TIMEOUT = { dns: 5_000, tcp: 5_000, tls: 8_000, oracle: 20_000 };

type Step = { n: number; name: string; ok: boolean | null; detail: string };

const log = (msg: string) => console.log(`[diag] ${msg}`);

/** Rechaza si la promesa no termina a tiempo (no deja nada esperando). */
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`${what}: sin respuesta en ${ms} ms`), { code: "TIMEOUT" })), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

/** Huella corta: exacta (bytes) y normalizada (sin \r ni espacios finales). */
function fingerprints(buf: Buffer) {
  const h = (b: Buffer | string) => crypto.createHash("sha256").update(b).digest("hex").slice(0, 12);
  const normalized = buf.toString("utf8").replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trim();
  return `sha256=${h(buf)} normalizada=${h(normalized)}`;
}

/** Busca el descriptor del alias en tnsnames.ora (soporta entradas multilinea). */
function findDescriptor(tns: string, alias: string): string | undefined {
  const re = new RegExp(`^\\s*${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*=`, "im");
  const m = re.exec(tns);
  if (!m) return undefined;
  const rest = tns.slice(m.index + m[0].length);
  let depth = 0;
  let out = "";
  for (const ch of rest) {
    if (ch === "(") depth++;
    if (depth > 0) out += ch;
    if (ch === ")" && --depth === 0) break;
  }
  return out.replace(/\s+/g, "") || undefined;
}

const param = (desc: string, key: string) => new RegExp(`\\(${key}=([^)]+)\\)`, "i").exec(desc)?.[1];

/** Copia en memoria con retry_count=0 (si no existe, se agrega). */
function withoutRetries(desc: string): string {
  return /\(retry_count=\d+\)/i.test(desc)
    ? desc.replace(/\(retry_count=\d+\)/gi, "(retry_count=0)")
    : desc.replace(/^\(description=/i, "(description=(retry_count=0)");
}

export async function runOracleDiagnostics(): Promise<boolean> {
  const steps: Step[] = [];
  const secrets: string[] = [];
  const mask = (s: unknown) => {
    let m = String((s as Error)?.message ?? s).split("\n")[0];
    for (const v of secrets) if (v) m = m.split(v).join("[oculto]");
    return m
      .replace(/\(DESCRIPTION=.*$/i, "(descriptor oculto)")
      .replace(/\b[\w.-]+\.oraclecloud\.com\b/gi, "[host]")
      .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, "[ip]")
      .replace(/\b[0-9a-f]{1,4}(:[0-9a-f]{0,4}){3,7}\b/gi, "[ip]")
      .slice(0, 220);
  };
  const code = (e: unknown) => (e as { code?: string })?.code ?? "SIN_CODIGO";
  const record = (n: number, name: string, ok: boolean | null, detail: string) => {
    steps.push({ n, name, ok, detail });
    log(`${n}/6 ${name.padEnd(9)} ${ok === null ? "OMITIDO" : ok ? "OK     " : "FALLO  "} ${detail}`);
  };

  log(`Inicio del diagnostico Oracle (node-oracledb ${oracledb.versionString}, ${oracledb.thin ? "Thin" : "Thick"}, Node ${process.version}, entorno ${env.DB_ENV})`);
  const dir = env.DB_WALLET_LOCATION;
  if (!dir) {
    log("DB_WALLET_LOCATION no esta definida: el diagnostico solo aplica a la conexion cloud con wallet.");
    return false;
  }

  // 1) Archivos -------------------------------------------------------------
  let descriptor: string | undefined;
  let pem: string | undefined;
  {
    const parts: string[] = [];
    let ok = true;
    const tnsPath = path.join(dir, "tnsnames.ora");
    const pemPath = path.join(dir, "ewallet.pem");
    if (fs.existsSync(tnsPath)) {
      const buf = fs.readFileSync(tnsPath);
      const isDescriptor = env.DB_CONNECT_STRING.trim().startsWith("(");
      descriptor = isDescriptor ? env.DB_CONNECT_STRING.replace(/\s+/g, "") : findDescriptor(buf.toString("utf8"), env.DB_CONNECT_STRING);
      parts.push(`tnsnames.ora ${buf.length} B ${fingerprints(buf)} alias=${descriptor ? "encontrado" : "NO ENCONTRADO"}${isDescriptor ? " (DB_CONNECT_STRING es un descriptor)" : ""}`);
      if (!descriptor) ok = false;
    } else {
      parts.push("tnsnames.ora NO EXISTE");
      ok = false;
    }
    if (fs.existsSync(pemPath)) {
      const buf = fs.readFileSync(pemPath);
      pem = buf.toString("utf8");
      const certs = (pem.match(/-----BEGIN CERTIFICATE-----/g) ?? []).length;
      const encKey = /-----BEGIN ENCRYPTED PRIVATE KEY-----/.test(pem);
      const plainKey = /-----BEGIN (RSA |EC )?PRIVATE KEY-----/.test(pem);
      const begins = (pem.match(/-----BEGIN /g) ?? []).length;
      const ends = (pem.match(/-----END /g) ?? []).length;
      const crlf = pem.includes("\r");
      parts.push(
        `ewallet.pem ${buf.length} B ${fingerprints(buf)} certificados=${certs} clave=${encKey ? "cifrada" : plainKey ? "sin cifrar" : "NINGUNA"} BEGIN/END=${begins}/${ends}${crlf ? " finesDeLinea=CRLF" : ""}`,
      );
      if (!certs || !(encKey || plainKey) || begins !== ends) ok = false;
    } else {
      parts.push("ewallet.pem NO EXISTE");
      ok = false;
    }
    record(1, "Archivos", ok, parts.join(" | "));
  }

  const host = descriptor ? param(descriptor, "host") : undefined;
  const port = Number(descriptor ? param(descriptor, "port") : NaN);
  const service = descriptor ? param(descriptor, "service_name") : undefined;
  secrets.push(host ?? "", service ?? "", env.DB_PASSWORD, env.DB_WALLET_PASSWORD ?? "", env.DB_USER);

  // 2) Contrasena del wallet (sin red) -------------------------------------
  let walletOk = false;
  {
    const wp = env.DB_WALLET_PASSWORD ?? "";
    const warn = [
      /^['"]|['"]$/.test(wp) ? "empieza/termina con comillas" : "",
      /^\s|\s$/.test(wp) ? "empieza/termina con espacios" : "",
      /^['"]|['"]$/.test(env.DB_PASSWORD) ? "DB_PASSWORD empieza/termina con comillas" : "",
      /^\s|\s$/.test(env.DB_PASSWORD) ? "DB_PASSWORD empieza/termina con espacios" : "",
    ].filter(Boolean);
    const warnTxt = warn.length ? ` AVISO: ${warn.join(", ")}` : "";
    const keyBlock = pem?.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z ]*PRIVATE KEY-----/)?.[0];
    if (!keyBlock) record(2, "Wallet", null, "sin clave privada en ewallet.pem (ver paso 1)" + warnTxt);
    else if (!wp) record(2, "Wallet", false, "DB_WALLET_PASSWORD vacia" + warnTxt);
    else {
      try {
        crypto.createPrivateKey({ key: keyBlock, format: "pem", passphrase: wp });
        walletOk = true;
        record(2, "Wallet", true, "la contrasena descifra la clave privada" + warnTxt);
      } catch (e) {
        record(2, "Wallet", false, `no descifra la clave privada (${code(e)}): DB_WALLET_PASSWORD incorrecta o PEM alterado${warnTxt}`);
      }
    }
  }

  // 3) DNS -------------------------------------------------------------------
  let dnsOk = false;
  if (!host) record(3, "DNS", null, "sin host en el descriptor (ver paso 1)");
  else {
    const t0 = Date.now();
    try {
      const addrs = await withTimeout(dns.promises.lookup(host, { all: true }), TIMEOUT.dns, "DNS");
      const v4 = addrs.filter((a) => a.family === 4).length;
      const v6 = addrs.length - v4;
      dnsOk = addrs.length > 0;
      record(3, "DNS", dnsOk, `${addrs.length} direccion(es): IPv4=${v4} IPv6=${v6} (${Date.now() - t0} ms)`);
    } catch (e) {
      record(3, "DNS", false, `${code(e)}: ${mask(e)} (${Date.now() - t0} ms)`);
    }
  }

  // 4) TCP -------------------------------------------------------------------
  let tcpOk = false;
  if (!dnsOk || !port) record(4, "TCP", null, "requiere el paso 3");
  else {
    const t0 = Date.now();
    const sock = new net.Socket();
    try {
      await withTimeout(
        new Promise<void>((resolve, reject) => {
          sock.once("connect", resolve).once("error", reject);
          sock.connect({ host, port });
        }),
        TIMEOUT.tcp,
        "TCP",
      );
      tcpOk = true;
      record(4, "TCP", true, `puerto ${port} acepta conexiones (${Date.now() - t0} ms)`);
    } catch (e) {
      record(4, "TCP", false, `puerto ${port}: ${code(e)} (${Date.now() - t0} ms)`);
    } finally {
      sock.destroy();
    }
  }

  // 5) TLS / mTLS (mismas opciones que usa el driver Thin) --------------------
  let tlsOk = false;
  if (!tcpOk || !walletOk || !pem) record(5, "TLS/mTLS", null, `requiere los pasos 2 y 4${!walletOk ? " (wallet no valido)" : ""}`);
  else {
    const t0 = Date.now();
    let sock: tls.TLSSocket | undefined;
    try {
      const info = await withTimeout(
        new Promise<string>((resolve, reject) => {
          sock = tls.connect(
            { host, port, servername: host, cert: pem, key: pem, ca: pem, passphrase: env.DB_WALLET_PASSWORD, rejectUnauthorized: true },
            () => resolve(`${sock!.getProtocol()} servidorAutorizado=${sock!.authorized}`),
          );
          sock.once("error", reject);
        }),
        TIMEOUT.tls,
        "TLS",
      );
      // Con TLS 1.3 el servidor valida el certificado del cliente justo despues
      // del handshake: se espera un instante por si lo rechaza.
      await new Promise((r) => setTimeout(r, 400));
      if (sock!.destroyed) throw Object.assign(new Error("el servidor cerro la conexion tras el handshake"), { code: "CERRADA" });
      tlsOk = true;
      record(5, "TLS/mTLS", true, `handshake completo ${info} (${Date.now() - t0} ms)`);
    } catch (e) {
      record(5, "TLS/mTLS", false, `${code(e)}: ${mask(e)} (${Date.now() - t0} ms)`);
    } finally {
      sock?.destroy();
    }
  }

  // 6) Oracle: sesion real, SIN reintentos (copia en memoria del descriptor) --
  if (!tlsOk || !descriptor) record(6, "Oracle", null, "requiere el paso 5");
  else {
    const t0 = Date.now();
    const attempt = oracledb.getConnection({
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      connectString: withoutRetries(descriptor),
      configDir: dir,
      walletLocation: dir,
      walletPassword: env.DB_WALLET_PASSWORD,
      connectTimeout: 15,
      transportConnectTimeout: 5,
    });
    try {
      const conn = await withTimeout(attempt, TIMEOUT.oracle, "Oracle");
      try {
        const r = await withTimeout(
          conn.execute<[string]>("SELECT USER FROM DUAL", [], { outFormat: oracledb.OUT_FORMAT_ARRAY }),
          TIMEOUT.oracle,
          "Consulta",
        );
        const user = r.rows?.[0]?.[0];
        record(6, "Oracle", true, `sesion abierta como ${user === "NEXUS_APP" ? "NEXUS_APP" : "otro usuario (revisar DB_USER)"} (${Date.now() - t0} ms)`);
      } finally {
        await conn.close().catch(() => {});
      }
    } catch (e) {
      // Si la conexion llegara despues del tiempo maximo, se cierra igualmente.
      attempt.then((c) => c.close()).catch(() => {});
      record(6, "Oracle", false, `${mask(e)} (${Date.now() - t0} ms)`);
    }
  }

  // Veredicto ----------------------------------------------------------------
  const first = steps.find((s) => s.ok === false);
  if (!first) {
    log("RESULTADO: las 6 etapas funcionan. La conexion a Oracle esta operativa desde este entorno.");
    return true;
  }
  const hint: Record<number, string> = {
    1: "revisar los Secret Files: nombres exactos y contenido (comparar huellas con `npm run diag:oracle` local)",
    2: "DB_WALLET_PASSWORD incorrecta (sin comillas ni espacios) o ewallet.pem alterado",
    3: "el host no resuelve en esta red: DNS del proveedor o alias/tnsnames incorrecto",
    4: "la red de salida no llega al puerto: bloqueo de red o ACL de la base",
    5: "TLS rechazado: certificado/clave del wallet, wallet rotado o reloj/CA",
    6: "la red y TLS funcionan; el error es de Oracle (ORA-01017 = usuario/contrasena; ORA-12514/12506 = servicio; ORA-28000 = cuenta bloqueada)",
  };
  log(`RESULTADO: falla en el paso ${first.n} (${first.name}) -> ${hint[first.n]}`);
  return false;
}
