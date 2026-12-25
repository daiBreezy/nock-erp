import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { midInset, plainRadius, SQUIRCLE_FACTOR, squircleRadius, fits } from "./squircle"

describe("a squircle as round as a plain corner", () => {
  it("is 1.841 times the plain radius, so the middle of both curves is the same point", () => {
    expect(SQUIRCLE_FACTOR).toBeCloseTo(1.8409, 4)
    for (const r of [8, 12, 20, 28]) expect(squircleRadius(r) * midInset(4)).toBeCloseTo(r * (1 - Math.SQRT1_2), 1)
  })
  it("a plain corner is the n = 2 curve: its middle is r(1 − 1/√2) in", () => {
    expect(midInset(2)).toBeCloseTo(1 - Math.SQRT1_2, 10)
  })
  it("says when the browser would shrink it", () => {
    expect(fits(squircleRadius(20), 74)).toBe(true) // 36.8 ≤ 37
    expect(fits(squircleRadius(28), 74)).toBe(false)
  })
  it("globals.css uses the same factor for real cards", () => {
    const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8")
    expect(Number(/--sq: ([\d.]+);/.exec(css)![1])).toBeCloseTo(SQUIRCLE_FACTOR, 3)
    expect(plainRadius("calc(calc(var(--radius) * 1.8) * var(--sq, 1))")).toBe("calc(var(--radius) * 1.8)")
  })
})
