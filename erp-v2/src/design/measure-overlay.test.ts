import { describe, expect, it } from "vitest"
import { between, insets, union } from "./measure-overlay"

const frame = { left: 0, top: 0, right: 99, bottom: 40 }, icon = { left: 16, top: 10, right: 36, bottom: 30 }, label = { left: 44, top: 10, right: 83, bottom: 30 }

describe("measuring lines on /kit", () => {
  it("a part: how far it is from each side of its control", () => {
    expect(Object.fromEntries(insets(icon, frame).map((l) => [l.side, l.px]))).toEqual({ top: 10, bottom: 10, left: 16, right: 63 })
  })
  it("a side with no room has no line", () => {
    expect(insets(frame, frame)).toEqual([])
  })
  it("the space between two parts, either way round", () => {
    expect(between(icon, label)?.px).toBe(8)
    expect(between(label, icon)?.px).toBe(8)
    expect(between(icon, icon)).toBeNull()
  })
  it("what is inside a control is the box round all its parts", () => {
    expect(union([icon, label])).toEqual({ left: 16, top: 10, right: 83, bottom: 30 })
    expect(union([])).toBeNull()
  })
})
