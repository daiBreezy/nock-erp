import { describe, expect, it } from "vitest"
import { cumulativeByDay, monthBounds, revenueGoal } from "./kpi-series"

describe("kpi series", () => {
  it("month bounds: this month, the one before (across a year), days in each", () => {
    expect(monthBounds("2026-11-27")).toEqual({ from: "2026-11-01", days: 30, day: 27, prevFrom: "2026-10-01", prevDays: 31 })
    expect(monthBounds("2026-01-05").prevFrom).toBe("2025-12-01")
    expect(monthBounds("2028-03-10").prevDays).toBe(29)
  })
  it("cumulative by day is a running total that never goes down", () => {
    const rows = [{ date: "2026-11-02", total: 100 }, { date: "2026-11-02", total: 50 }, { date: "2026-11-04", total: 20 }]
    expect(cumulativeByDay(rows, "2026-11-01", 30, 5)).toEqual([0, 150, 150, 170, 170])
    expect(cumulativeByDay(rows, "2026-11-01", 3, 10)).toHaveLength(3)
  })
})

describe("revenueGoal", () => {
  const rows = [{ date: "2025-06-10", total: 100000 }, { date: "2026-01-05", total: 5000 }, { date: "2026-02-05", total: 20000 }]
  it("target = last year + 5%, rest spread over the months left", () => {
    const g = revenueGoal(rows, "2026-02-20")
    expect(g.yearTarget).toBe(105000)
    expect(g.monthsLeft).toBe(11)
    expect(g.monthNeed).toBe(Math.round((105000 - 5000) / 11)) // Feb's share, given January
    expect(g.monthGot).toBe(20000)
    expect(g.monthLeft).toBe(0) // beat Feb's share (≈9,091)
  })
  it("a month that beats its share lowers what later months need", () => {
    const g = revenueGoal(rows, "2026-02-20")
    expect(g.nextNeed).toBe(Math.round((105000 - 25000) / 10))
    expect(g.nextNeed).toBeLessThan(g.monthNeed)
  })
  it("no last-year revenue = no base to set a goal from", () => {
    expect(revenueGoal([{ date: "2026-01-05", total: 5 }], "2026-02-20").hasBase).toBe(false)
  })
})
