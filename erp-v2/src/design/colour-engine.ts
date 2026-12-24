// The colour engine (owner 2026-12-24): a few key colours → the whole colour set, light and dark. Works like Material Theme Builder
// (Dai's Figma tool): each key colour gives a tonal palette, each ROLE takes a fixed tone from it, so contrast holds for any hue.
// A role is ALWAYS a swatch of its palette as it is — never the same tone with more or less colour in it (owner 2026-12-24).
// Differences: hue and chroma are OKLCH (the app's colour space) instead of HCT; Secondary and Tertiary have no key of their own, they come from the main one;
// status colours are "extended colors" and never follow the main one.
// The key colours are not stored: `keysOf` reads them back from the colours themselves, so they cannot go out of step with globals.css.
import { atTone, contrast, parseColour, PRIMARY_ROLES, primaryAt, PRIMARY_TONE, rgbToHex, rgbToOklch } from "./colour-math"
import type { Mode, TokenEdit } from "./css-tokens"

export type KeyName = "primary" | "neutral" | "danger" | "success" | "warning" | "info" | "special" | HueName
/** what tells subjects and tags apart, next to the four status colours they share */
export const HUES = ["rose", "orange", "lime", "teal", "indigo", "pink", "slate"] as const
export type HueName = (typeof HUES)[number]
export type Keys = Record<KeyName, string>
/** the value a token has right now, edits included */
export type Look = (name: string, mode: Mode) => string

/** tone per role. solid 55 = 3.7:1 on white (icons, charts, white text on a badge) · ink on soft is 50+ tones apart = 4.5:1 or better */
export const TONES = { solid: 55, softLight: 95, inkLight: 30, softDark: 15, inkDark: 90, strong: 40, lineLight: 90, lineDark: 30, delete: 48, greyText: 46 } as const
/** yellow keeps a bright solid: dark enough to stand out, it would be brown — so it always goes with a text in the ink */
const SOLID: Partial<Record<KeyName, number>> = { warning: 72, lime: 70, orange: 60, indigo: 50, slate: 50 }
const solidTone = (key: KeyName) => SOLID[key] ?? TONES.solid

type Roles = Record<Mode, Record<string, number>>
const status = (key: KeyName): Roles => ({
  light: { [key]: solidTone(key), [`${key}-soft`]: TONES.softLight, [`${key}-ink`]: TONES.inkLight }, // dark uses the same solid
  dark: { [`${key}-soft`]: TONES.softDark, [`${key}-ink`]: TONES.inkDark },
})
/** a colour that also fills cards (subjects on the calendar): strong = white text sits on it, line = its border */
const full = (key: KeyName): Roles => {
  const s = status(key)
  return { light: { ...s.light, [`${key}-strong`]: TONES.strong, [`${key}-line`]: TONES.lineLight }, dark: { ...s.dark, [`${key}-line`]: TONES.lineDark } }
}
/** the tone each role takes from the palette of its key colour */
export const ROLES: Record<KeyName, Roles> = {
  primary: { light: { ...PRIMARY_ROLES.light }, dark: { ...PRIMARY_ROLES.dark } },
  neutral: {
    light: { background: 100, card: 100, popover: 100, sidebar: 98, muted: 96, border: 90, ring: 70, "muted-foreground": TONES.greyText, foreground: 10 },
    dark: { background: 5, sidebar: 10, card: 12, popover: 15, muted: 20, border: 30, input: 30, "sidebar-border": 30, ring: 50, "muted-foreground": 70, foreground: 98 },
  },
  danger: { light: { ...status("danger").light, destructive: TONES.delete }, dark: { ...status("danger").dark, destructive: 60 } },
  success: full("success"), warning: full("warning"), info: full("info"), special: full("special"),
  ...(Object.fromEntries(HUES.map((h) => [h, full(h)])) as Record<HueName, Roles>),
}
/** MD3's two companions of the main colour (owner 2026-12-24): Secondary = the same hue, much quieter · Tertiary = a neighbour hue.
 *  Tones are MD3's own: solid 40 / on 100 / container 90 / on-container 30, and 80 / 20 / 30 / 90 in dark. */
const companion = (solid: string, on: string, soft: string, ink: string): Roles => ({ light: { [solid]: 40, [on]: 100, [soft]: 90, [ink]: 30 }, dark: { [solid]: 80, [on]: 20, [soft]: 30, [ink]: 90 } })
export const COMPANIONS = [
  { letter: "S-", chroma: 0.045, turn: 0, roles: companion("secondary-solid", "secondary-solid-foreground", "secondary", "secondary-foreground") },
  { letter: "T-", chroma: 0.08, turn: 60, roles: companion("tertiary", "tertiary-foreground", "tertiary-soft", "tertiary-ink") },
]
function companions(primary: string): (TokenEdit & { letter: string; tone: number })[] {
  const [C, H] = primaryAt(primary)
  return COMPANIONS.flatMap((c) => (["light", "dark"] as const).flatMap((mode) => Object.entries(c.roles[mode]).map(([name, tone]) => ({ name, mode, value: atTone(tone, Math.min(C, c.chroma), (H + c.turn) % 360), letter: c.letter, tone }))))
}
/** a grey may lean to a colour, never become one */
const GREY_CHROMA = 0.03

/** the key colour as a screen can show it at its own tone → [chroma, hue]: its whole palette is made with these two */
function keyAt(key: KeyName, colour: string): [number, number] {
  if (key === "primary") return primaryAt(colour)
  const [, C0, H0] = rgbToOklch(parseColour(colour) ?? [0, 0, 0])
  if (key === "neutral" && C0 < 0.004) return [0, 0]
  const [, C, H] = atTone(key === "neutral" ? TONES.greyText : solidTone(key), key === "neutral" ? Math.min(C0, GREY_CHROMA) : C0, H0).slice(6, -1).split(" ").map(Number)
  return [C, H]
}

function fromKey(key: KeyName, colour: string): TokenEdit[] {
  const [C, H] = keyAt(key, colour)
  return (["light", "dark"] as const).flatMap((mode) => Object.entries(ROLES[key][mode]).map(([name, tone]) => ({ name, mode, value: atTone(tone, C, H) })))
}

export const KEY_NAMES: KeyName[] = ["primary", "danger", "neutral", "success", "warning", "info", "special", ...HUES]
export const generate = (keys: Keys, only: KeyName[] = KEY_NAMES): TokenEdit[] => only.flatMap((k) => [...fromKey(k, keys[k]), ...(k === "primary" ? companions(keys[k]).map(({ name, mode, value }) => ({ name, mode, value })) : [])])

/** which token shows a key colour */
const HOME: Partial<Record<KeyName, string>> = { neutral: "muted-foreground" }
export const keysOf = (look: Look) => Object.fromEntries(KEY_NAMES.map((k) => [k, rgbToHex(parseColour(look(HOME[k] ?? k, "light")) ?? [0, 0, 0])])) as Keys

/** "tinted neutral" (owner 2026-12-24): how much of the main colour the greys carry */
export type Tint = "none" | "soft" | "strong"
const TINT: Record<Tint, number> = { none: 0, soft: 0.014, strong: GREY_CHROMA }
const chromaHue = (colour: string) => rgbToOklch(parseColour(colour) ?? [0, 0, 0]).slice(1) as [number, number]
export const greyFor = (primary: string, tint: Tint) => rgbToHex(parseColour(atTone(TONES.greyText, TINT[tint], tint === "none" ? 0 : chromaHue(primary)[1])) ?? [0, 0, 0])
/** the level the greys are at now; null = they lean to some other colour than the main one */
export function tintOf(keys: Keys): Tint | null {
  const [C, H] = chromaHue(keys.neutral)
  if (C < 0.004) return "none"
  const apart = Math.abs(((H - chromaHue(keys.primary)[1] + 540) % 360) - 180)
  return apart > 15 ? null : C < (TINT.soft + TINT.strong) / 2 ? "soft" : "strong"
}
/** a new main colour; greys that lean to the old one follow it */
export function withPrimary(keys: Keys, primary: string): Keys {
  const tint = tintOf(keys)
  return { ...keys, primary, neutral: tint && tint !== "none" ? greyFor(primary, tint) : keys.neutral }
}

/** the palette of a key colour, as Material Theme Builder draws it: 0 = black, 100 = white, plus every tone a role takes, so each one can be found */
/** the steps /kit draws, the same for every colour (owner 2026-12-24): the strip is a sample, the roles may sit between them */
export const STRIP = [0, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]
export function paletteOf(key: KeyName, colour: string) {
  const [C, H] = keyAt(key, colour)
  const tones = new Set([...STRIP, key === "primary" ? PRIMARY_TONE : 0, ...Object.values(ROLES[key].light), ...Object.values(ROLES[key].dark)])
  return [...tones].sort((a, b) => a - b).map((tone) => ({ tone, value: atTone(tone, C, H) }))
}
/** where a colour comes from: "mode:name" → its palette and tone, for every role that is that very swatch now */
export function swatches(look: Look): Map<string, { key: KeyName; tone: number; letter?: string }> {
  const keys = keysOf(look)
  // a role with no tone of its own in dark is the light one there too
  const all = (key: KeyName) => fromKey(key, keys[key]).flatMap((e) => (e.mode === "light" && !(e.name in ROLES[key].dark) ? [e, { ...e, mode: "dark" as const }] : [e]))
  const own = KEY_NAMES.flatMap((key) => all(key).filter((e) => same(e.value, look(e.name, e.mode))).map((e) => [id(e), { key, tone: ROLES[key][e.mode][e.name] ?? ROLES[key].light[e.name] }] as const))
  const beside = companions(keys.primary).filter((e) => same(e.value, look(e.name, e.mode))).map((e) => [id(e), { key: "primary" as KeyName, tone: e.tone, letter: e.letter }] as const)
  return new Map<string, { key: KeyName; tone: number; letter?: string }>([...own, ...beside])
}
/** the roles that are not (picked by hand, or older than the engine) */
export const offPalette = (look: Look) => { const on = swatches(look); return KEY_NAMES.flatMap((k) => (["light", "dark"] as const).flatMap((mode) => Object.keys(ROLES[k][mode]).filter((name) => !on.has(`${mode}:${name}`)).map((name) => ({ mode, name })))) }

/** a difference nobody can see is not an edit */
const same = (a: string, b: string) => {
  const [x, y] = [parseColour(a), parseColour(b)]
  if (!x || !y) return a === b
  const [[L1, C1, H1], [L2, C2, H2]] = [rgbToOklch(x), rgbToOklch(y)]
  const turn = ((H1 - H2) * Math.PI) / 180
  return Math.hypot(L1 - L2, Math.sqrt(Math.max(0, C1 * C1 + C2 * C2 - 2 * C1 * C2 * Math.cos(turn)))) < 0.004 // OKLab distance: hex rounding only — a slight tint on a large surface is about 0.007 and must count
}
const id = (e: TokenEdit) => `${e.mode}:${e.name}`

/**
 * The edits after the engine has run. `only` = the key colours just picked: their own colours are made again, everything else stays.
 * Without it the whole set is made again, except the colours picked by hand. `saved` = the colours in globals.css: what ends up the same is no edit.
 */
export function runEngine(keys: Keys, edits: TokenEdit[], saved: Look, only?: KeyName[]): TokenEdit[] {
  const made = generate(keys, only)
  const names = new Set(made.map(id))
  const kept = edits.filter((e) => !names.has(id(e)) || (!only && !e.auto))
  const held = new Set(kept.map(id))
  return [...kept, ...made.filter((e) => !held.has(id(e)) && !same(e.value, saved(e.name, e.mode))).map((e) => ({ ...e, auto: true }))]
}

export interface Pair { name: string; against: string; min: number }
/** how well each colour stands out from what it is read against */
export function readings(look: Look, mode: Mode, pairs: Pair[]) {
  return pairs.flatMap((p) => {
    const [a, b] = [parseColour(look(p.name, mode)), parseColour(look(p.against, mode))]
    if (!a || !b) return []
    const ratio = contrast(a, b)
    return [{ ...p, ratio, ok: ratio >= p.min - 0.005 }]
  })
}
