// Colour maths shared by the personal theme (theme-settings), the Kit engine (colour-engine) and /kit. Pure, no React.
export type Rgb = [number, number, number]

// ---------- colour maths (OKLCH ⇄ sRGB) ----------
export function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "")
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
}
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const enc = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
export function rgbToOklch([r, g, b]: Rgb): Rgb {
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360]
}
export function oklchToRgb(L: number, C: number, H: number): Rgb {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return rgb.map((x) => Math.min(1, Math.max(0, enc(Math.max(0, x))))) as Rgb
}
const luminance = (rgb: Rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

export const rgbToHex = (c: Rgb) => "#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")

/** "#rrggbb" or "oklch(L C H)" → sRGB; null for see-through or anything else */
export function parseColour(v: string): Rgb | null {
  if (/^#[0-9a-f]{6}$/i.test(v)) return hexToRgb(v)
  const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(v)
  return m ? oklchToRgb(+m[1], +m[2], +m[3]) : null
}

/** Material Design's "tone": CIE L*, 0 black – 100 white. Two colours 50 tones apart always reach 4.5:1, 40 apart 3:1 — whatever their hue. */
export const toneOf = (c: Rgb) => { const y = luminance(c); return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27 }

const inGamut = (L: number, C: number, H: number) => {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].every((v) => v >= -0.0005 && v <= 1.0005)
}
/** the colour of this hue at exactly this tone; the chroma gives way when a screen cannot show it (as MD3 does) */
export function atTone(tone: number, chroma: number, hue: number): string {
  const lightness = (C: number) => { let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (toneOf(oklchToRgb(mid, C, hue)) < tone) lo = mid; else hi = mid } return lo }
  let C = chroma
  if (!inGamut(lightness(C), C, hue)) {
    // the most colour a screen can show here: found from both sides, so nearly the same input ends at the same place
    let lo = 0, hi = C
    for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (inGamut(lightness(mid), mid, hue)) lo = mid; else hi = mid }
    C = Math.floor(lo * 1000) / 1000
  }
  return `oklch(${+lightness(C).toFixed(3)} ${+C.toFixed(3)} ${+hue.toFixed(1)})`
}

/** the main colour's own tone, and the tone each of its roles takes */
export const PRIMARY_TONE = 45
export const PRIMARY_ROLES = {
  light: { primary: PRIMARY_TONE, "primary-foreground": 100, "primary-soft": 95, "primary-ink": 30, "sidebar-accent": 95, "sidebar-accent-foreground": 30 },
  dark: { primary: 70, "primary-foreground": 10, "primary-soft": 20, "primary-ink": 90 },
} as const
/** a main colour as a screen can show it at its own tone → [chroma, hue]: what its whole palette is made with */
export function primaryAt(hex: string): [number, number] {
  const [, C0, H0] = rgbToOklch(parseColour(hex) ?? [0, 0, 0])
  const [, C, H] = atTone(PRIMARY_TONE, Math.min(C0, 0.2), H0).slice(6, -1).split(" ").map(Number)
  return [C, H]
}
/**
 * One colour → the brand-driven tokens, light and dark. The hue is kept; the tone is fixed, so any colour gives a button that reads.
 * Used by a person's own theme (theme-settings) and by the Kit engine (colour-engine).
 */
export function tokensFromColour(hex: string, dark: boolean): Record<string, string> {
  const [C, H] = primaryAt(hex)
  const roles = Object.fromEntries(Object.entries(PRIMARY_ROLES[dark ? "dark" : "light"]).map(([name, tone]) => [`--${name}`, atTone(tone, C, H)]))
  // the ring and the menu's fill are greys; only a person's own theme takes these two from here
  return dark ? { ...roles, "--ring": "oklch(0.556 0 0)" } : { ...roles, "--ring": "oklch(0.708 0 0)", "--sidebar": `oklch(0.985 ${+(0.003 * Math.min(1, C / 0.1)).toFixed(3)} ${H})` }
}
