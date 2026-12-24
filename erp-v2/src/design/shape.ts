// The corners, text sizes, weights and icon sizes a part can be given on /kit (owner 2026-12-24), as class → what it does.
// Plain data: read by the side panel (the lists), by class-swap (trying one out, and what may be written into the code).
const radius = (r: number) => `calc(var(--radius) * ${r})`
const RADII: Record<string, string> = {
  none: "0px", sm: radius(0.6), md: radius(0.8), lg: "var(--radius)", xl: radius(1.4), "2xl": radius(1.8), "3xl": radius(2.2), "4xl": radius(2.6),
  "5xl": "2rem", "6xl": "2.25rem", "7xl": "2.5rem",
  "card-sm": "1.0625rem", card: "1.75rem", dialog: "3rem", full: "calc(infinity * 1px)",
}
const all = (o: Record<string, string>, css: (v: string, k: string) => string) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, css(v, k)]))
const STEPS = ["2xs", "xs", "sm", "base", "lg", "xl", "2xl"]

export type ShapeProp = "radius" | "type" | "weight" | "icon"
export const SHAPES: Record<ShapeProp, { cls: string; css: Record<string, string> }> = {
  radius: { cls: "rounded", css: all(RADII, (v) => `border-radius:${v}`) },
  type: { cls: "text", css: Object.fromEntries(STEPS.map((k) => [k, `font-size:var(--type-${k});line-height:var(--type-${k}-line)`])) },
  weight: { cls: "font", css: all({ normal: "400", medium: "500", semibold: "600", bold: "700" }, (v) => `font-weight:${v}`) },
  icon: { cls: "size", css: all({ "3": "0.75rem", "4": "1rem", "5": "1.25rem", "6": "1.5rem", "10": "2.5rem" }, (v) => `width:${v};height:${v}`) },
}
/** the px of a choice; a pill has none of its own */
export function shapePx(prop: ShapeProp, key: string, sizeOf: (token: string) => number): number | null {
  if (prop === "type") return sizeOf(`type-${key}`)
  if (prop === "weight") return Number(SHAPES.weight.css[key].split(":")[1])
  if (prop === "icon") return Number(key) * 4
  if (key === "full") return null
  const v = RADII[key], times = /\* ([\d.]+)/.exec(v)?.[1]
  return v.startsWith("var") || times ? sizeOf("radius") * Number(times ?? 1) : parseFloat(v) * (v.endsWith("rem") ? 16 : 1)
}
/** the class on an element that decides it (the last one wins, as in the CSS) */
const ASKS: Record<ShapeProp, RegExp> = {
  radius: /^rounded(?:-(?!(?:[trblse]|[tb][lr]|[se][se])(?:-|$)).+)?$/,
  type: new RegExp(`^text-(?:${STEPS.join("|")})$`),
  weight: /^font-(?:normal|medium|semibold|bold|\(weight:.+\))$/,
  icon: /^size-(?:[\d.]+|\(--[\w-]+\))$/,
}
export const shapeAsk = (classes: string, prop: ShapeProp) => classes.split(/\s+/).filter((c) => ASKS[prop].test(c)).pop() ?? null
