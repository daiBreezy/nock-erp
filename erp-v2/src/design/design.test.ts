import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { DEMOS } from "@/components/kit/demos"
import { COMPONENTS, EDITABLE_COLOURS, HIDDEN_TOKENS, PICK_GROUPS, searchColours, RADIUS_INFO, SCHEME, SCHEME_CUSTOM, SCHEME_ROWS, SHADOW_INFO, ICON_TOKENS, isIconValue, isSizeValue, SIZE_TOKENS } from "@/data/design-system"
import { applyTokenEdits, isColourValue, parseTokens, pxOf, valueIn } from "./css-tokens"

const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8")
const tokens = parseTokens(css)

describe("Design System list = what the code has", () => {
  it("Primary Container is one solid colour: no see-through main colour at rest (hover may be)", () => {
    const loose = readdirSync(join(__dirname, ".."), { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|reports\/charts|kpi-visuals|kit\/kit-app/.test(f))
      .flatMap((f) => [...readFileSync(join(__dirname, "..", f), "utf8").matchAll(/([^\s"'`]*)bg-primary\/(?:5|10|15|20)(?!\d)/g)].filter((m) => !/hover|active|expanded/.test(m[1])).map((m) => `${f}: ${m[0]}`))
    expect(loose.filter((x) => !x.startsWith("components/app/data-grid.tsx"))).toEqual([]) // the column under the pointer
  })
  it("puts every colour on the scheme board once", () => {
    const board = [...SCHEME.flat().flatMap((f) => f.cells), ...SCHEME_ROWS.flat(), ...SCHEME_CUSTOM.flat()]
    expect([...board].sort()).toEqual(EDITABLE_COLOURS.map((c) => c.name).sort())
    expect(new Set(EDITABLE_COLOURS.map((c) => c.label)).size).toBe(EDITABLE_COLOURS.length)
  })
  it("the colour picker has every colour once, and finds them by name, code name or value", () => {
    expect(PICK_GROUPS.flatMap((g) => g.tokens).map((t) => t.name).sort()).toEqual(EDITABLE_COLOURS.map((c) => c.name).sort())
    const find = (q: string) => searchColours(q, (n) => (n === "primary" ? "#8a49cf" : "#000000")).flatMap((g) => g.tokens).map((t) => t.name)
    expect(find("secondary con")).toEqual(["secondary-solid", "secondary-solid-foreground", "secondary", "secondary-foreground"]) // "se·con·dary" holds "con"
    expect(find("primary-soft")).toEqual(["primary-soft"])
    expect(find("#8A49")).toEqual(["primary"])
    expect(find("zzz")).toEqual([])
    expect(find("")).toHaveLength(EDITABLE_COLOURS.length)
  })
  it("every token in globals.css is on /kit or has a reason not to be, and none is made up", () => {
    const listed = [...EDITABLE_COLOURS.map((c) => c.name), ...Object.keys(HIDDEN_TOKENS), ...SIZE_TOKENS.map((t) => t.name), ...ICON_TOKENS]
    expect(listed.slice().sort()).toEqual(Object.keys(tokens.light).sort())
    for (const r of [...RADIUS_INFO, ...SHADOW_INFO]) expect(tokens.theme, r.name).toHaveProperty(r.name)
  })
  it("every component has a demo, a real file and a rule", () => {
    expect(Object.keys(DEMOS).sort()).toEqual(COMPONENTS.map((c) => c.id).sort())
    for (const c of COMPONENTS) {
      expect(readFileSync(join(__dirname, "..", c.file), "utf8").length, c.id).toBeGreaterThan(0)
      expect(c.use.length * c.avoid.length, c.id).toBeGreaterThan(0)
    }
  })
})

describe("saving colours", () => {
  it("writes one mode only, keeps comments and takes the followers along", () => {
    const out = applyTokenEdits(css, [{ name: "foreground", mode: "light", value: "#112233" }])
    const t = parseTokens(out)
    expect([t.light.foreground, t.light["card-foreground"], t.light["popover-foreground"]]).toEqual(["#112233", "#112233", "#112233"])
    expect(t.dark).toEqual(tokens.dark)
    expect(out.split("\n").length).toBe(css.split("\n").length)
    expect(out).toContain("softened from 0.145")
  })
  it("gives dark its own value when it had none", () => {
    expect(tokens.dark.success).toBeUndefined()
    const t = parseTokens(applyTokenEdits(css, [{ name: "success", mode: "dark", value: "#00aa77" }]))
    expect([valueIn(t, "success", "light"), valueIn(t, "success", "dark")]).toEqual([tokens.light.success, "#00aa77"])
  })
  it("writes text and button sizes, inside their limits only", () => {
    const t = parseTokens(applyTokenEdits(css, [{ name: "type-sm", mode: "light", value: "0.9375rem" }, { name: "button-weight", mode: "light", value: "600" }]))
    expect([pxOf(t, "type-sm"), pxOf(t, "button-weight"), pxOf(t, "type-sm-line")]).toEqual([15, 600, pxOf(tokens, "type-sm-line")])
    for (const [name, value] of [["type-sm", "9rem"], ["type-sm", "#112233"], ["button-weight", "650"], ["primary", "1rem"]]) expect(() => applyTokenEdits(css, [{ name, mode: "light", value }])).toThrow()
    for (const n of ICON_TOKENS) expect(isIconValue(n, tokens.light[n]), n).toBe(true)
    for (const s of SIZE_TOKENS) expect(isSizeValue(s.name, tokens.light[s.name]), s.name).toBe(true)
  })
  it("refuses anything that is not a plain colour or a known token", () => {
    expect(() => applyTokenEdits(css, [{ name: "primary", mode: "light", value: "red; } body { display:none" }])).toThrow()
    expect(() => applyTokenEdits(css, [{ name: "nope", mode: "light", value: "#112233" }])).toThrow()
    expect(isColourValue("oklch(1 0 0 / 17%)")).toBe(true)
  })
})
