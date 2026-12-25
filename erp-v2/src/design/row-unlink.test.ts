import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { applyTokenEdits, parseTokens } from "./css-tokens"

const file = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8")
// what the owner has already unlinked on /kit is real data that changes: link it all back first, so each case starts clean
const css = applyTokenEdits(file, Object.keys(parseTokens(file).over ?? {}).map((name) => ({ name, mode: "light" as const, value: "" })))
const own = { name: "row-pr-s@switch", mode: "light" as const, value: "1rem" }

describe("a list value unlinked for one kind of row", () => {
  it("is written as a rule for that kind alone, and the shared value stays", () => {
    const next = applyTokenEdits(css, [own])
    expect(parseTokens(next).over).toEqual({ "row-pr-s@switch": "1rem" })
    expect(parseTokens(next).light["row-pr-s"]).toBe(parseTokens(css).light["row-pr-s"])
    expect(next).toContain(".list-row:has(> [data-slot=switch]) { --row-pr-s: 1rem; }")
  })
  it("is replaced when changed and gone when linked back", () => {
    const once = applyTokenEdits(css, [own]), twice = applyTokenEdits(once, [{ ...own, value: "0.5rem" }])
    expect(parseTokens(twice).over).toEqual({ "row-pr-s@switch": "0.5rem" })
    expect(applyTokenEdits(twice, [{ ...own, value: "" }]).trimEnd()).toBe(css.trimEnd())
  })
  it("refuses a kind or a value that does not exist", () => {
    expect(() => applyTokenEdits(css, [{ ...own, name: "row-pr-s@nothing" }])).toThrow()
    expect(() => applyTokenEdits(css, [{ ...own, value: "red" }])).toThrow()
  })
})

describe("a colour or a text size unlinked for one kind of row", () => {
  const ink = { name: "look-text-text@switch", mode: "light" as const, value: "color:var(--primary)" }
  it("is written for that part of the row, and gone when linked back", () => {
    const next = applyTokenEdits(css, [ink])
    expect(parseTokens(next).over).toEqual({ [ink.name]: ink.value })
    expect(next).toContain(".list-row:has(> [data-slot=switch]) [data-row-text] { color:var(--primary); }")
    expect(applyTokenEdits(next, [{ ...ink, value: "" }]).trimEnd()).toBe(css.trimEnd())
  })
  it("keeps every declaration of a text size", () => {
    const type = { ...ink, name: "look-type-row@text", value: "font-size:var(--type-sm);line-height:var(--type-sm-line)" }
    expect(parseTokens(applyTokenEdits(css, [type])).over).toEqual({ [type.name]: type.value })
  })
  it("refuses anything that is not one of the choices", () => {
    expect(() => applyTokenEdits(css, [{ ...ink, value: "color:red} body{display:none" }])).toThrow()
  })
})

describe("the size of a control in a row", () => {
  const own = { name: "ctl-switch-s@switch", mode: "light" as const, value: "xs" }
  it("is written for that row size and kind, replaced, and gone when linked back", () => {
    const next = applyTokenEdits(css, [own])
    expect(parseTokens(next).over).toEqual({ [own.name]: "xs" })
    expect(next).toContain(".list-row:has(> [data-slot=switch]).list-row-s [data-slot=switch] { width:2.25rem;height:1.25rem; }")
    expect(parseTokens(applyTokenEdits(next, [{ ...own, value: "s" }])).over).toEqual({ [own.name]: "s" })
    expect(applyTokenEdits(next, [{ ...own, value: "" }]).trimEnd()).toBe(css.trimEnd())
  })
  it("refuses a size the control does not have", () => {
    expect(() => applyTokenEdits(css, [{ ...own, value: "m" }])).toThrow()
  })
})
