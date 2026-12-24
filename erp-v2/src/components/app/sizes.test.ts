import { describe, expect, it } from "vitest"
import { listItemClass } from "./list-row"
import { BUTTON_H, radiusFor, ICON_SQ, FIELD_H, ROW_H, ROW_H_PHONE } from "./sizes"

describe("size ladder", () => {
  it("buttons and fields take their height from globals.css, a field = button s", () => {
    for (const k of ["xs", "s", "m"] as const) expect([BUTTON_H[k], ICON_SQ[k]]).toEqual([`h-(--button-h-${k})`, `size-(--button-icon-h-${k})`])
    expect(FIELD_H).toEqual(BUTTON_H)
  })
  it("list rows take their height from globals.css, in a popup and in a phone sheet", () => {
    for (const k of ["xs", "s", "m"] as const) expect([ROW_H[k], ROW_H_PHONE[k]]).toEqual([`h-(--row-h-${k})`, `max-sm:h-(--row-h-${k})`])
    expect(listItemClass("xs")).toContain("min-h-(--row-h-xs)")
    expect(listItemClass("s")).toContain("h-(--row-h-s)")
  })
  it("corner radius follows Apple's rule (22.37% of the short side, 12–28)", () => {
    expect(radiusFor(16)).toBe(12)
    expect(radiusFor(74)).toBe(17)
    expect(radiusFor(400)).toBe(28)
  })
})
