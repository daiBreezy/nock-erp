import { describe, expect, it } from "vitest"
import { applySwaps, classFor, findLiteral, swapCss, swapFor, type InkSource } from "./class-swap"
import { isSpaceClass, rowSize, sizeToken, spaceAsk, spaceSteps } from "./space"

const token = (t: string) => ({ "row-h-xs": 32, "row-pl-xs": 8 })[t] ?? 0
const row = "flex min-h-(--row-h-xs) h-auto gap-2 pl-(--row-pl-xs) py-1 text-sm"

describe("changing height, space and gap from the panel", () => {
  it("knows which class decides it", () => {
    expect(spaceAsk(row, "height", 32, token)).toEqual({ prop: "height", target: "min-h-(--row-h-xs)", px: 32, fits: true })
    expect(spaceAsk(row, "height", 44, token)?.fits).toBe(false) // two lines: the row is taller than its smallest height
    expect(spaceAsk(row, "padL", 8, token)?.target).toBe("pl-(--row-pl-xs)")
    expect(spaceAsk("px-4", "padR", 16, token)).toMatchObject({ prop: "padX", target: "px-4" })
    expect(rowSize("h-(--row-h-s) gap-(--row-trail-s)")).toBe("s")
    expect(rowSize("h-(--row-h-s) gap-3")).toBeNull()
    expect(spaceAsk("p-2 flex", "padY", 8, token)).toMatchObject({ prop: "pad", target: "p-2" })
    expect(spaceAsk("flex max-sm:h-12 h-full", "height", 48, token)).toBeNull()
  })
  it("a size of globals.css keeps its own limits", () => {
    expect(sizeToken("pl-(--row-pl-xs)")).toMatchObject({ name: "row-pl-xs" })
    expect(sizeToken("py-1")).toBeNull()
    expect(Math.max(...spaceSteps("padL", "pl-(--row-pl-xs)", 8))).toBe(40)
    expect(spaceSteps("gap", "gap-3.5", 13)).toContain(13)
  })
  it("tries it out and writes one class", () => {
    const src: InkSource = { classes: row, target: "py-1", prop: "padY", variant: null, comps: [] }, text = `const A = "${row}"`
    const swap = swapFor(findLiteral([{ file: "a.tsx", text }], src)!, src, "2.5")
    expect(classFor(src, "2.5")).toBe("py-2.5")
    expect(swapCss([swap])).toContain("{padding-block:calc(var(--spacing) * 2.5)}")
    expect(applySwaps(text, [swap], new Set())).toBe(text.replace("py-1", "py-2.5"))
  })
  it("refuses anything off the scale", () => {
    for (const bad of ["py-[3px]", "py-99", "py-1.3", "py-(--x)", 'h-1"', "w-4"]) expect(isSpaceClass(bad), bad).toBe(false)
  })
})
