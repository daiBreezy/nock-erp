import { describe, expect, it } from "vitest"
import { zoomAt } from "./canvas"

describe("zooming the board", () => {
  const before = { x: 40, y: -20, z: 1 }
  const under = (v: typeof before) => [(300 - v.x) / v.z, (200 - v.y) / v.z]
  it("keeps the same spot under the pointer", () => expect(under(zoomAt(before, 2.5, 300, 200))).toEqual(under(before)))
  it("stops at its smallest and largest", () => expect([zoomAt(before, 99, 0, 0).z, zoomAt(before, 0.01, 0, 0).z]).toEqual([4, 0.25]))
})
