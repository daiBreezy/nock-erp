// Height, inner space and gap of a part, changed in the side panel of /kit (owner 2026-12-24: "let me change it right here").
// Plain data and text. A class that names a size of globals.css (h-(--row-h-s)) = that size is changed; a plain one (py-1) = another step in the component's own code.
import { SIZE_TOKENS } from "@/data/design-system"

export type SpaceProp = "height" | "padX" | "padL" | "padR" | "padY" | "pad" | "gap"
/** where it is asked for: the class, its px, and whether that is what is on screen (another class may overrule it, or the content may be taller) */
export interface SpaceAsk { prop: SpaceProp; target: string; px: number; fits: boolean }

const CLS: Record<SpaceProp, string[]> = { height: ["h", "min-h", "size"], padX: ["px"], padL: ["pl"], padR: ["pr"], padY: ["py"], pad: ["p"], gap: ["gap", "gap-x"] }
const CSS: Record<string, string[]> = { h: ["height"], "min-h": ["min-height"], size: ["width", "height"], px: ["padding-inline"], pl: ["padding-left"], pr: ["padding-right"], py: ["padding-block"], p: ["padding"], gap: ["gap"], "gap-x": ["column-gap"] }
export const isSpace = (p: string): p is SpaceProp => p in CLS

const PARTS = /^(min-h|gap-x|h|size|px|pl|pr|py|p|gap)-(?:(\d+(?:\.\d+)?)|\(--([\w-]+)\))$/
const read = (cls: string) => { const m = PARTS.exec(cls); return m && { name: m[1], step: m[2] ?? null, token: m[3] ?? null } }
/** the size of globals.css a class takes its value from, when it can be changed on /kit */
export const tokenOf = (cls: string | null | undefined) => /\(--([\w-]+)\)$/.exec(cls ?? "")?.[1] ?? null
export const sizeToken = (cls: string | null | undefined) => { const t = tokenOf(cls); return SIZE_TOKENS.find((x) => x.name === t) ?? null }

/** the class that decides it: the last one that gives what is measured, else the last one. A p-2 answers for every side, a px-4 for left and right */
export function spaceAsk(classes: string, prop: "height" | "padL" | "padR" | "padY" | "gap", measured: number, tokenPx: (token: string) => number): SpaceAsk | null {
  const all: SpaceAsk[] = []
  for (const target of classes.split(/\s+/)) {
    const it = read(target)
    const own = it && (CLS[prop].includes(it.name) ? prop : it.name === "px" && (prop === "padL" || prop === "padR") ? ("padX" as const) : it.name === "p" && prop.startsWith("pad") ? ("pad" as const) : null)
    if (!it || !own) continue
    const px = it.step ? Number(it.step) * 4 : tokenPx(it.token!)
    all.push({ prop: own, target, px, fits: Math.abs(px - measured) < 0.6 })
  }
  return all.filter((a) => a.fits).pop() ?? all.pop() ?? null
}

/** a List row says its size; its four spaces are sizes of their own, whichever class puts them there */
export const rowSize = (classes: string) => { const z = /(?:^|\s)(?:min-)?h-\(--row-h-(xs|s|m|media-xs|media-m|media)\)/.exec(classes)?.[1]; return z && classes.includes(`--row-trail-${z}`) ? z : null }

/** what can be chosen, in px: the 4px grid for a height, smaller steps for a space; `also` = the one it has now */
export function spaceSteps(prop: SpaceProp | "icon", target: string, also: number): number[] {
  const list = prop === "height" ? [16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72] : prop === "icon" ? [12, 14, 16, 18, 20, 24, 28, 32] : [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 40]
  const t = sizeToken(target)
  return [...new Set([...list.filter((v) => !t || (v >= t.min && v <= t.max)), also])].sort((a, b) => a - b)
}

/** min-h-8 → min-h-10 (`step` = px / 4) */
export const spaceClass = (target: string, step: string) => `${read(target)!.name}-${step}`
/** what may be written into the code: a step of the scale, up to 72px, nothing else */
export const isSpaceClass = (to: string) => { const it = read(to); return !!it?.step && Number(it.step) <= 18 && Number(it.step) * 2 % 1 === 0 }
export const spaceCss = (to: string) => { const it = read(to)!; return CSS[it.name].map((p) => `${p}:calc(var(--spacing) * ${it.step})`).join(";") }
