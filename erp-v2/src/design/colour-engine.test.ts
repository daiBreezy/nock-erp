import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { COLOUR_PAIRS } from "@/data/design-system"
import { COMPANIONS, generate, greyFor, KEY_NAMES, keysOf, offPalette, paletteOf, readings, runEngine, tintOf, TONES, withPrimary, type Keys, type Look } from "./colour-engine"
import { contrast, parseColour, toneOf } from "./colour-math"
import { applyTokenEdits, isColourValue, parseTokens, valueIn, type TokenEdit } from "./css-tokens"

const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8")
const lookAt = (source: string): Look => { const t = parseTokens(source); return (n, m) => valueIn(t, n, m) ?? "" }
const now = lookAt(css)
const base = keysOf(now)
const PICKS = ["#8a49cf", "#0369a1", "#047857", "#c2410c", "#facc15", "#00ffff", "#ff0000", "#334155", "#000000", "#ffffff"]
/** every colour tried as every key */
const all: [string, Keys][] = PICKS.flatMap((c) => KEY_NAMES.map((k): [string, Keys] => [`${k} ${c}`, { ...base, [k]: c }]))
const saved = new Map<Keys, Look>()
const save = (keys: Keys) => { let look = saved.get(keys); if (!look) saved.set(keys, look = lookAt(applyTokenEdits(css, generate(keys)))); return look }
all.forEach(([, keys]) => save(keys)) // made once, shared by the tests below

describe("colour engine", () => {
  it("everything reads, whatever colour is picked for whatever key, in both modes", () => {
    const bad = all.flatMap(([what, keys]) => { const look = save(keys); return (["light", "dark"] as const).flatMap((m) => readings(look, m, COLOUR_PAIRS).filter((x) => !x.ok).map((x) => `${what} → ${m} ${x.name} ${x.ratio.toFixed(2)}`)) })
    expect(bad).toEqual([])
  })
  it("the main colour reads on its own container (selected rows, tonal buttons)", () => {
    for (const [what, keys] of all) { const look = save(keys); for (const m of ["light", "dark"] as const) expect(contrast(parseColour(look("primary", m))!, parseColour(look("primary-soft", m))!), `${what} ${m}`).toBeGreaterThan(4.4) }
  })
  it("one role = one tone, whatever the hue", () => {
    const made = generate(base).filter((e) => e.mode === "light")
    for (const [part, tone] of [["", TONES.solid], ["-soft", TONES.softLight], ["-ink", TONES.inkLight]] as const)
      for (const n of ["success", "danger", "info", "special"]) expect(Math.abs(toneOf(parseColour(made.find((e) => e.name === n + part)!.value)!) - tone), n + part).toBeLessThan(0.6)
  })
  it("reads its key colours back from what was saved: running it again changes nothing", () => {
    const moved = all.flatMap(([what, keys]) => { const look = save(keys); return runEngine(keysOf(look), [], look).map((e) => `${what} → ${e.mode} ${e.name} ${look(e.name, e.mode)} → ${e.value}`) })
    expect(moved).toEqual([])
  })
  it("every theme colour is a swatch of its palette, exactly as the strip shows it", () => {
    for (const [what, keys] of all) for (const k of KEY_NAMES) {
      const strip = new Set(paletteOf(k, keys[k]).map((s) => s.value))
      // Secondary / Tertiary are MD3's companions: their own quieter palettes, not the key colour's strip
      const beside = new Set(COMPANIONS.flatMap((c) => Object.keys(c.roles.light)))
      expect(generate(keys, [k]).filter((e) => !beside.has(e.name) && !strip.has(e.value)), `${what} ${k}`).toEqual([])
    }
    const look = save(base)
    expect(offPalette(look)).toEqual([])
    const drawn = new Set(KEY_NAMES.flatMap((k) => paletteOf(k, base[k]).map((s) => s.value)))
    for (const n of ["muted", "sidebar", "primary-soft", "border"]) for (const m of ["light", "dark"] as const) expect(drawn.has(look(n, m)), `${m} ${n}`).toBe(true)
  })
  it("only makes values that can be saved", () => { for (const [what, keys] of all) for (const e of generate(keys)) expect(isColourValue(e.value), `${what} ${e.name} ${e.value}`).toBe(true) })
  it("greys that lean to the main colour follow it, plain greys stay plain", () => {
    for (const tint of ["none", "soft", "strong"] as const) {
      const look = save({ ...base, neutral: greyFor(base.primary, tint) })
      expect(tintOf(keysOf(look))).toBe(tint)
      // from the editor too: every grey takes the tint, surfaces and lines included, and gives it back
      const tinted = runEngine({ ...base, neutral: greyFor(base.primary, tint) }, [], now, ["neutral"]).map((e) => `${e.mode} ${e.name}`)
      if (tintOf(base) === "none" && tint !== "none") expect(tinted).toEqual(expect.arrayContaining(["light muted", "light border", "light foreground", "dark background", "dark card"]))
      expect(runEngine({ ...base, neutral: greyFor(base.primary, "none") }, [], look, ["neutral"]).some((e) => e.name === "muted")).toBe(tint !== "none")
      for (const m of ["light", "dark"] as const) expect(readings(look, m, COLOUR_PAIRS).filter((x) => !x.ok), tint).toEqual([])
      const blue = keysOf(save(withPrimary(keysOf(look), "#0369a1")))
      expect(tintOf(blue)).toBe(tint)
      expect(blue.neutral === keysOf(look).neutral).toBe(tint === "none")
    }
  })
  it("a palette runs from black to white", () => {
    const p = paletteOf("primary", base.primary)
    expect([toneOf(parseColour(p[0].value)!), toneOf(parseColour(p.at(-1)!.value)!)].map(Math.round)).toEqual([0, 100])
  })
  it("a run over the whole set keeps colours picked by hand; picking a key colour remakes only its own", () => {
    const hand: TokenEdit[] = [{ name: "success", mode: "light", value: "#123456" }, { name: "primary", mode: "light", value: "#111111" }]
    expect(runEngine(base, hand, now)).toEqual(expect.arrayContaining(hand))
    const out = runEngine({ ...base, primary: "#0369a1" }, hand, now, ["primary"])
    expect(out).toContainEqual(hand[0])
    expect(out).not.toContainEqual(hand[1])
    expect(out.some((e) => e.name.startsWith("info"))).toBe(false)
  })
})
