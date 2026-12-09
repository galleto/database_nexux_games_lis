import { categoryHue, hash, platformTheme } from "@/lib/platform";

/**
 * Portada generada para un producto. El esquema de Oracle no guarda imagenes,
 * asi que la "caja" se compone con datos reales del registro:
 * - franja superior con el color y el nombre corto de la PLATAFORMA (como el
 *   lomo de los estuches fisicos);
 * - tono base segun la CATEGORIA;
 * - motivo geometrico y posiciones derivados del SKU (siempre el mismo arte
 *   para el mismo SKU);
 * - el NOMBRE del juego como titulo.
 * No usa logotipos ni arte con derechos de autor.
 */
export function GameCover({
  sku,
  nombre,
  plataforma,
  categoria,
  agotado = false,
  decorative = false,
  className = "",
}: {
  sku: string;
  nombre: string;
  plataforma: string;
  categoria: string;
  agotado?: boolean;
  /** true cuando el nombre ya aparece como texto al lado: la portada se oculta a lectores de pantalla. */
  decorative?: boolean;
  className?: string;
}) {
  const p = platformTheme(plataforma);
  const h = hash(sku || nombre || "nexus");
  const hue = categoryHue(categoria);
  const hue2 = (hue + 25 + (h % 50)) % 360;
  const x = 20 + (h % 60);
  const y = 18 + ((h >> 6) % 45);
  const angle = 20 + ((h >> 12) % 140);
  const motif = (h >> 18) % 4;

  const art = [
    `radial-gradient(circle at ${x}% ${y}%, hsl(${hue2} 90% 62% / .55), transparent 46%)`,
    `repeating-linear-gradient(${angle}deg, transparent 0 13px, hsl(${hue} 80% 75% / .07) 13px 14px)`,
    `linear-gradient(165deg, hsl(${hue} 58% 27%), hsl(${hue2} 55% 9%) 78%)`,
  ].join(",");

  return (
    <div
      className={`relative isolate flex aspect-[3/4] flex-col overflow-hidden rounded-lg bg-deep shadow-[0_10px_30px_-12px_rgb(0_0_0/0.7)] ring-1 ring-white/10 [container-type:inline-size] ${className}`}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `Portada de ${nombre} para ${plataforma}` })}
    >
      <div
        className="flex h-[11%] min-h-3 shrink-0 items-center overflow-hidden px-[6%] font-display font-semibold tracking-[0.06em] whitespace-nowrap"
        style={{ background: p.color, color: p.onColor, fontSize: "max(6px, 5.4cqw)" }}
      >
        {/* En miniaturas muy pequenas solo queda la franja de color */}
        <span className="@max-[60px]:hidden">{p.short}</span>
      </div>

      <div className="relative flex-1" style={{ background: art }}>
        <Motif kind={motif} hue={hue2} seed={h} />
        {agotado && (
          <span
            className="absolute top-[5%] right-0 rounded-l-sm bg-danger px-[5%] py-[1.5%] font-semibold text-abyss"
            style={{ fontSize: "max(8px, 5cqw)" }}
          >
            Agotado
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-[7%] pt-[30%] pb-[7%]">
          <p
            className="line-clamp-3 font-display leading-[1.08] font-semibold text-balance text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]"
            style={{ fontSize: "max(10px, 9.2cqw)" }}
          >
            {nombre || "Sin titulo"}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Uno de cuatro motivos geometricos, elegido por el SKU. Solo decorativo. */
function Motif({ kind, hue, seed }: { kind: number; hue: number; seed: number }) {
  const stroke = `hsl(${hue} 90% 80% / .35)`;
  const rot = (seed >> 3) % 360;
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g transform={`rotate(${rot} 50 50)`} fill="none" stroke={stroke} strokeWidth="0.8">
        {kind === 0 && (
          <>
            <circle cx="62" cy="38" r="26" />
            <circle cx="62" cy="38" r="17" />
          </>
        )}
        {kind === 1 && <polygon points="50,12 86,74 14,74" />}
        {kind === 2 && (
          <>
            <path d="M10 40 L50 20 L90 40" />
            <path d="M10 55 L50 35 L90 55" />
            <path d="M10 70 L50 50 L90 70" />
          </>
        )}
        {kind === 3 && <polygon points="50,14 81,32 81,68 50,86 19,68 19,32" />}
      </g>
    </svg>
  );
}
