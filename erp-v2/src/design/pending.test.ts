import { describe, expect, it } from "vitest"
import type { CssTokens, TokenEdit } from "./css-tokens"
import { dirtyIds, drop, idsOf, NONE, take, type Changes } from "./pending"

const tokens: CssTokens = { light: { a: "1rem", b: "1rem" }, dark: {}, theme: {} }
const edit = (name: string, value: string): TokenEdit => ({ name, mode: "light", value })
const of = (...edits: TokenEdit[]): Changes => ({ ...NONE, edits })

describe("the /kit list of changes", () => {
  it("a value back at what the code has is not a change", () => {
    expect(idsOf(of(edit("a", "1rem"), edit("b", "2rem")), tokens)).toEqual(["t:b"])
  })
  it("saving one change leaves the others unsaved", () => {
    const work = of(edit("a", "2rem"), edit("b", "3rem")), saved = take(work, NONE, new Set(["t:a"]))
    expect(idsOf(saved, tokens)).toEqual(["t:a"])
    expect(dirtyIds(work, saved, tokens)).toEqual(["t:b"])
  })
  it("reverting goes back to what was saved, not to the code", () => {
    const saved = of(edit("a", "2rem")), work = of(edit("a", "4rem"))
    expect(dirtyIds(work, saved, tokens)).toEqual(["t:a"])
    expect(take(saved, work, new Set(["t:a"])).edits).toEqual(saved.edits)
  })
  it("cancelling one item leaves the rest", () => {
    expect(drop(of(edit("a", "2rem"), edit("b", "3rem")), new Set(["t:a"])).edits).toEqual([edit("b", "3rem")])
  })
})
