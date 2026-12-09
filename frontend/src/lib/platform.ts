/**
 * Identidad visual por plataforma y categoria. Solo presentacion: los datos
 * siguen viniendo de Oracle (PLATAFORMAS.NOMBRE y CATEGORIAS.NOMBRE).
 */

export interface PlatformTheme {
  /** Texto corto para la franja de la caja. */
  short: string;
  /** Color de la franja, como el lomo de los estuches fisicos. */
  color: string;
  /** Color legible encima de la franja. */
  onColor: string;
}

const PLATFORMS: { match: RegExp; theme: PlatformTheme }[] = [
  { match: /playstation|ps5/i, theme: { short: "PS5", color: "var(--color-ps)", onColor: "#fff" } },
  { match: /xbox/i, theme: { short: "XBOX SERIES X|S", color: "var(--color-xbox)", onColor: "#06210f" } },
  { match: /switch/i, theme: { short: "SWITCH 2", color: "var(--color-switch)", onColor: "#fff" } },
  { match: /^pc$|windows|steam/i, theme: { short: "PC", color: "var(--color-pc)", onColor: "#2a1800" } },
];

export function platformTheme(name: string): PlatformTheme {
  return PLATFORMS.find((p) => p.match.test(name))?.theme ?? { short: name.toUpperCase(), color: "var(--color-faint)", onColor: "#fff" };
}

/** Tono base (HSL) del arte de portada segun la categoria del juego. */
const CATEGORY_HUE: Record<string, number> = {
  accion: 4,
  rpg: 268,
  shooter: 205,
  deportes: 140,
  carreras: 24,
  estrategia: 178,
  plataformas: 45,
};

export function categoryHue(name: string): number {
  const key = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  return CATEGORY_HUE[key] ?? 230;
}

/** Hash estable (FNV-1a) para que cada SKU tenga siempre el mismo arte. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
