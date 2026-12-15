import { describe, expect, it } from "vitest"
import { dayRange, packLane, planRoom } from "./visualize"

describe("visualize", () => {
  it("classes that overlap in one teacher's column stand side by side", () => {
    const p = packLane([{ id: "a", startMin: 540, endMin: 600 }, { id: "b", startMin: 570, endMin: 630 }, { id: "c", startMin: 660, endMin: 720 }])
    expect(p.get("a")).toEqual({ col: 0, cols: 2 })
    expect(p.get("b")).toEqual({ col: 1, cols: 2 })
    expect(p.get("c")).toEqual({ col: 0, cols: 1 })
  })
  it("seats stay inside the room and never overlap, for short and tall rooms", () => {
    for (const h of [100, 200, 400]) for (const n of [0, 1, 3, 6, 9, 20]) {
      const r = planRoom(n, 296, h)
      expect(r.seats.length + r.extra).toBe(n)
      r.seats.forEach((s) => { expect(s.x).toBeGreaterThan(0); expect(s.x).toBeLessThan(296); expect(s.y).toBeGreaterThanOrEqual(r.wallH); expect(s.y + 54).toBeLessThanOrEqual(h + 1) })
      expect(new Set(r.seats.map((s) => `${s.x.toFixed(1)}|${s.y.toFixed(1)}`)).size).toBe(r.seats.length)
    }
  })
  it("a short class drops the teacher's desk", () => { expect(planRoom(3, 296, 100).teacherDesk).toBe(false); expect(planRoom(3, 296, 200).teacherDesk).toBe(true) })
  it("board span: whole hours around the classes, at least 2 hours", () => {
    expect(dayRange([])).toEqual({ from: 540, to: 1080 })
    expect(dayRange([{ startMin: 9 * 60 + 40, endMin: 10 * 60 + 40 }])).toEqual({ from: 540, to: 660 })
    expect(dayRange([{ startMin: 600, endMin: 1210 }])).toEqual({ from: 600, to: 1260 })
  })
})
