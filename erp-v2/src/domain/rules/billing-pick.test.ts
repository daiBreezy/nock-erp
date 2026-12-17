import { describe, expect, it } from "vitest"
import { pickWindow, quoteCourse } from "./billing"

// owner 2026-12-17: sessions picked by hand in the calendar (`${date}|${classId}`) replace the automatic pick
const monday = { id: "k1", weekday: 1, minutes: 60, branchId: "b1", start: "16:00" } as never
const run = (course: object, pickSlots?: string[], periods = 1) => {
  const r = quoteCourse({ course: course as never, klasses: [monday], startDate: "2027-01-04", periods, holidays: [], pickSlots })
  if (!r.ok) throw new Error(r.error)
  return r.value
}
const keys = (...d: string[]) => d.map((x) => `${x}|k1`)

describe("quoteCourse pickSlots", () => {
  const hour = { unit: "hour", duration: 4, price: 3000 }
  it("hour pack: exactly the picked sessions, and says how far from complete (same price)", () => {
    const v = run(hour, keys("2027-01-04", "2027-01-18", "2027-01-25"))
    expect(v.sessions).toEqual(["2027-01-04", "2027-01-18", "2027-01-25"])
    expect(v.manual).toMatchObject({ pickedMinutes: 180, needMinutes: 240, pickedCount: 3 })
    expect(v.leftoverMinutes).toBe(60)
    expect(v.total).toBe(3000)
  })
  it("a date that is not that class's weekday is ignored", () => {
    expect(run(hour, keys("2027-01-05", "2027-01-11")).sessions).toEqual(["2027-01-11"])
  })
  it("monthly pack: price follows the weeks that really have a picked session (4 weeks → full, 2 → 60%)", () => {
    const month = { unit: "month", duration: 1, price: 4800 }
    expect(run(month, keys("2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25")).total).toBe(4800)
    expect(run(month, keys("2027-01-04", "2027-01-11")).total).toBe(Math.round(4800 * 0.6))
  })
  it("monthly pack: a date outside its month is not counted", () => {
    const month = { unit: "month", duration: 1, price: 4800 }
    expect(run(month, keys("2027-01-04", "2027-02-01")).sessions).toEqual(["2027-01-04"])
  })
  it("nothing before the start date counts (it would lift a part-month to a full price)", () => {
    const month = { unit: "month", duration: 1, price: 4800 }
    const r = quoteCourse({ course: month as never, klasses: [monday], startDate: "2027-01-18", periods: 1, holidays: [], pickSlots: keys("2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25") })
    if (!r.ok) throw new Error(r.error)
    expect(r.value.sessions).toEqual(["2027-01-18", "2027-01-25"])
    expect(r.value.total).toBe(Math.round(4800 * 0.6))
  })
  it("pickWindow: month = its month, hour = none", () => {
    expect(pickWindow({ course: { unit: "month", duration: 1 }, klasses: [monday], startDate: "2027-01-04", periods: 1 })).toEqual({ from: "2027-01-01", to: "2027-01-31" })
    expect(pickWindow({ course: { unit: "hour", duration: 4 }, klasses: [monday], startDate: "2027-01-04", periods: 1 })).toBeNull()
  })
})
