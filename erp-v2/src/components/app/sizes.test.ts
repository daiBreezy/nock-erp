import { describe, expect, it } from "vitest"
import { BUTTON_H, radiusFor, BUTTON_SQ, FIELD_H, ROW_H, ROW_H_PHONE, SIZE_PX } from "./sizes"

// Tailwind v4: `h-N` = N × 4px — every class written in sizes.ts must say the same px as SIZE_PX
const px = (cls: string, re: RegExp) => Number(cls.match(re)![1]) * 4

describe("size ladder", () => {
  it("button heights / squares", () => {
    for (const k of Object.keys(SIZE_PX.button) as (keyof typeof SIZE_PX.button)[]) {
      expect(px(BUTTON_H[k], /^h-(\d+)$/)).toBe(SIZE_PX.button[k])
      expect(px(BUTTON_SQ[k], /^size-(\d+)$/)).toBe(SIZE_PX.button[k])
    }
  })
  it("row heights", () => {
    for (const k of Object.keys(SIZE_PX.row) as (keyof typeof SIZE_PX.row)[]) {
      expect(px(ROW_H[k], /^h-(\d+)$/)).toBe(SIZE_PX.row[k])
      expect(px(ROW_H_PHONE[k], /^max-sm:h-(\d+)$/)).toBe(SIZE_PX.row[k])
    }
  })
  it("field height (40 + tap area 48, one size)", () => {
    for (const k of Object.keys(SIZE_PX.field) as (keyof typeof SIZE_PX.field)[]) {
      expect(px(FIELD_H[k], /^h-(\d+)$/)).toBe(SIZE_PX.field[k])
    }
    expect(SIZE_PX.field.s).toBe(SIZE_PX.button.s)
  })
  it("corner radius follows Apple's rule (22.37% of the short side, 12–28)", () => {
    expect(radiusFor(16)).toBe(12)
    expect(radiusFor(74)).toBe(17)
    expect(radiusFor(400)).toBe(28)
  })
})
