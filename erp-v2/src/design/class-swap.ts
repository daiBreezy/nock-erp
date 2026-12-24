// Giving one part of a component another of the app's colours, or another corner, text or icon size (owner 2026-12-24):
// bg-muted → bg-info-soft, rounded-full → rounded-xl, in the component's own source. Text in → text out, no files; used by /kit (try it) and /api/design-classes (find it, save it).
import { SHAPES, type ShapeProp } from "./shape"
import { isSpace, isSpaceClass, spaceClass, spaceCss, type SpaceProp } from "./space"

export type InkProp = "text" | "bg" | "border" | "ring"
export type SwapProp = InkProp | ShapeProp | SpaceProp
const isShape = (p: SwapProp): p is ShapeProp => p in SHAPES
/** where a colour on screen comes from: the element's classes and the one that asks for it (null = none does, it is inherited) */
export interface InkSource { classes: string; target: string | null; prop: SwapProp; variant: string | null; comps: string[] }
/** the one string in the code that holds it */
export interface Found { file: string; literal: string }
export interface ClassSwap extends Found { prop: SwapProp; /** from → to in words, for a corner or a size */ say?: [string, string]; from: string | null; to: string; /** the token chosen */ token: string; /** its classes that are on the element */ on: string[]; variant: string | null }

const words = (s: string) => s.split(/\s+/).filter(Boolean)
/** at least this much of a string has to be on the element (classes that a later one overrules are missing there) */
const ENOUGH = 0.7

/** the best match among the files, or null when nothing or more than one place fits */
export function findLiteral(files: { file: string; text: string }[], src: InkSource): Found | null {
  const has = new Set(words(src.classes))
  const hits: (Found & { score: number })[] = []
  for (const { file, text } of files) {
    const key = src.variant && !src.target ? new RegExp(`(?:^|[\\s{,])["']?${src.variant.replace(/[^\w-]/g, "")}["']?:\\s*"([^"\\n]*)"`, "g") : null
    if (!src.target && !key) return null
    for (const m of text.matchAll(key ?? /"([^"\n]*)"/g)) {
      const all = words(m[1]), on = all.filter((w) => has.has(w)).length
      if (!all.length || on / all.length < ENOUGH || (src.target && !all.includes(src.target))) continue
      hits.push({ file, literal: m[1], score: on })
    }
  }
  hits.sort((a, b) => b.score - a.score)
  if (!hits.length || hits[1]?.score === hits[0].score) return null
  const { file, literal } = hits[0]
  // written back by its text, so it may stand in the file only once
  return files.find((f) => f.file === file)!.text.split(`"${literal}"`).length === 2 ? { file, literal } : null
}

/** how a control sizes the icons in it that say nothing themselves */
export const ICONS_IN = "[&_svg:not([class*='size-'])]:"

/** the class that gives `token` in the same place: same dark: / hover:, same see-through amount */
export function classFor(src: Pick<InkSource, "target" | "prop">, token: string): string {
  if (isShape(src.prop)) return `${src.target?.startsWith(ICONS_IN) ? ICONS_IN : ""}${SHAPES[src.prop].cls}-${token}`
  if (isSpace(src.prop)) return spaceClass(src.target!, token)
  const before = /^((?:dark:|hover:)*)/.exec(src.target ?? "")![1]
  const alpha = src.target?.includes("[") ? "" : /\/\d+$/.exec(src.target ?? "")?.[0] ?? ""
  return `${before}${src.prop}-${token}${alpha}`
}

/** a class without its see-through amount */
const solid = (cls: string) => cls.replace(/\/\d{1,3}$/, "")
/** how much of the colour a class asks for, in % */
export const alphaOf = (cls: string | null) => Number(/\/(\d{1,3})$/.exec(cls ?? "")?.[1] ?? 100)
/** the same choice, see-through by another amount */
export const withAlpha = (s: ClassSwap, pct: number): ClassSwap => ({ ...s, to: pct < 100 ? `${solid(s.to)}/${pct}` : solid(s.to) })
/** is `s` a choice for the same class as the one `source` names? The amount of see-through may differ */
export const sameChoice = (s: ClassSwap) => solid(s.to) === solid(classFor({ target: s.from, prop: s.prop }, s.token))

/** without the measures a size may overrule (h-8, gap-1.5): the same string on another size is about the same thing. Kept when little else is left */
const steady = (on: string[], from: string | null) => {
  const rest = on.filter((w) => w === from || !/^(?:[hwpm]|[pm][xytrbl]|gap|size|min-[hw]|max-[hw]|text-(?:2xs|xs|sm|base|lg|xl|2xl))(?:-|$)/.test(w))
  return rest.length >= 4 ? rest : on
}

export function swapFor(found: Found, src: InkSource, token: string): ClassSwap {
  const has = new Set(words(src.classes))
  return { ...found, prop: src.prop, from: src.target, to: classFor(src, token), token, on: steady(words(found.literal).filter((w) => has.has(w)), src.target), variant: src.variant }
}
/** is this swap about the element with this source? A size may overrule some of a variant's classes, so there one is enough */
export const isAbout = (s: ClassSwap, src: InkSource) => {
  const has = new Set(words(src.classes))
  return s.prop === src.prop && s.from === src.target && solid(s.to) === solid(classFor(src, s.token)) && s.variant === src.variant && s.on.length > 0 && (s.variant ? s.on.some((w) => has.has(w)) : s.on.every((w) => has.has(w)))
}

const SAFE = /^(?:dark:|hover:)*(?:text|bg|border|ring)-([a-z]+(?:-[a-z]+)*)(?:\/\d{1,3})?$/
/** a corner or a size from the lists on /kit, nothing else */
const isShapeClass = (to: string) => Object.values(SHAPES).some((s) => Object.keys(s.css).some((t) => to === `${s.cls}-${t}` || (s.cls === "size" && to === `${ICONS_IN}size-${t}`)))
/** writes the swaps of one file; throws when the code is no longer what the swap was made for */
export function applySwaps(text: string, swaps: Pick<ClassSwap, "literal" | "from" | "to">[], tokens: Set<string>): string {
  let out = text
  for (const literal of new Set(swaps.map((s) => s.literal))) {
    if (out.split(`"${literal}"`).length !== 2) throw new Error("โค้ดเปลี่ยนไปแล้ว รีเฟรชหน้านี้แล้วลองใหม่")
    let next = words(literal)
    const [before, after] = [/^\s*/.exec(literal)![0], /\s*$/.exec(literal)![0]] // a string that is joined to another one needs its space
    for (const s of swaps.filter((x) => x.literal === literal)) {
      if (!isShapeClass(s.to) && !isSpaceClass(s.to) && !tokens.has(SAFE.exec(s.to)?.[1] ?? "")) throw new Error(`Not a colour class: ${s.to}`)
      if (s.from && !next.includes(s.from)) throw new Error(`Class not found: ${s.from}`)
      next = s.from ? next.map((w) => (w === s.from ? s.to : w)) : [...next, s.to]
    }
    out = out.replace(`"${literal}"`, () => `"${before}${next.join(" ")}${after}"`)
  }
  return out
}

const PROPERTY: Record<InkProp, string> = { text: "color", bg: "background-color", border: "border-color", ring: "--tw-ring-color" }
/** the same change as a stylesheet, to look at before it is saved; as strong as the class it stands for, so hover and selected still win */
export function swapCss(swaps: ClassSwap[], scope = ""): string {
  const esc = (w: string) => `.${w.replace(/[^\w-]/g, "\\$&")}`
  const rules = swaps.filter((s) => s.on.length).map((s) => {
    if (isShape(s.prop)) return `${scope && `:where(${scope}) `}${esc(s.on[0])}:where(${s.on.map(esc).join("")})${s.to.startsWith(ICONS_IN) ? " svg:not([class*='size-'])" : ""}{${SHAPES[s.prop].css[s.token]}}`
    if (isSpace(s.prop)) return `${scope && `:where(${scope}) `}${esc(s.on[0])}:where(${s.on.map(esc).join("")}){${spaceCss(s.to)}}`
    const alpha = Number(/\/(\d+)$/.exec(s.to)?.[1] ?? 100)
    const colour = alpha < 100 ? `color-mix(in oklab, var(--${s.token}) ${alpha}%, transparent)` : `var(--${s.token})`
    return `${s.to.includes("dark:") ? ".dark " : ""}${scope && `:where(${scope}) `}${s.variant ? `[data-variant="${s.variant}"]:where(${s.on.map(esc).join(",")})` : `${esc(s.on[0])}:where(${s.on.map(esc).join("")})`}${s.to.includes("hover:") ? ":hover" : ""}{${PROPERTY[s.prop]}:${colour}}`
  })
  return rules.length ? `@layer utilities{${rules.join("")}}` : ""
}
