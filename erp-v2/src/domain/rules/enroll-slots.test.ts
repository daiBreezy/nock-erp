import { describe, expect, it } from "vitest"
import { enrollTimeBands, groupsToShow, prefSummary, pruneSlots } from "./enroll-slots"
import type { Weekday } from "../types"

const hrs = (open: string, close: string) => ({ open, close })
const branch = { id: "b1", hours: { 0: hrs("09:00", "18:00"), 1: hrs("09:00", "20:00"), 2: hrs("09:00", "20:00"), 3: hrs("09:00", "20:00"), 4: hrs("09:00", "20:00"), 5: hrs("09:00", "20:00"), 6: hrs("09:00", "18:00") } as never }
const cls = (weekday: Weekday, start: string, minutes = 90, extra: object = {}) => ({ branchId: "b1", kind: "learning" as const, active: true, weekday, start, minutes, ...extra })

describe("Enroll Form (no invoice) — parts of the day from the branch's classes (2026-11-30)", () => {
  it("weekday parts follow the real classes: first class 16:00 → one evening part 16:00–20:00", () => {
    const b = enrollTimeBands(branch, [cls(1, "16:00"), cls(2, "16:00"), cls(3, "18:00")])
    expect(b.weekday).toEqual([{ id: "eve", from: "16:00", to: "20:00" }])
  })
  it("weekend has its own parts, morning + afternoon here", () => {
    const b = enrollTimeBands(branch, [cls(6, "09:00"), cls(6, "13:00"), cls(0, "09:30", 60)])
    expect(b.weekend).toEqual([{ id: "am", from: "09:00", to: "11:00" }, { id: "pm", from: "13:00", to: "15:00" }])
  })
  it("a branch with no classes falls back to broad parts of the open hours", () => {
    const b = enrollTimeBands(branch, [])
    expect(b.weekday.map((x) => [x.id, x.from, x.to])).toEqual([["am", "09:00", "12:00"], ["pm", "12:00", "16:00"], ["eve", "16:00", "20:00"]])
    expect(b.weekend.map((x) => [x.id, x.from, x.to])).toEqual([["am", "09:00", "12:00"], ["pm", "12:00", "16:00"], ["eve", "16:00", "18:00"]])
  })
  it("a part with less than an hour of open time is not offered, closed days give no parts", () => {
    const b = enrollTimeBands({ id: "b1", hours: { 1: hrs("15:30", "16:30"), 6: null, 0: null } as never }, [])
    expect(b.weekday).toEqual([]) // 15:30–16:00 (30 min) and 16:00–16:30 (30 min)
    expect(b.weekend).toEqual([])
    expect(b.openDays).toEqual([1])
  })
  it("ignores other branches, archived, special-period and non-learning classes", () => {
    const b = enrollTimeBands(branch, [cls(1, "16:00", 90, { branchId: "other" }), cls(1, "16:00", 90, { active: false }), cls(1, "16:00", 90, { periodId: "p1" }), cls(1, "16:00", 90, { kind: "test" })])
    expect(b.weekday.map((x) => x.id)).toEqual(["am", "pm", "eve"]) // none counted → fallback
  })
  it("shows only the day types that were picked (no day picked = both)", () => {
    const b = enrollTimeBands(branch, [])
    expect(groupsToShow([], b).map((g) => g.group)).toEqual(["weekday", "weekend"])
    expect(groupsToShow([1, 3], b).map((g) => g.group)).toEqual(["weekday"])
    expect(groupsToShow([6], b).map((g) => g.group)).toEqual(["weekend"])
  })
  it("parts of a day type that is no longer picked are dropped", () => {
    expect(pruneSlots([1], ["weekday:eve", "weekend:am"])).toEqual(["weekday:eve"])
    expect(pruneSlots([], ["weekday:eve", "weekend:am"])).toEqual(["weekday:eve", "weekend:am"])
  })
  it("staff get one Thai line; nothing picked = any day / any time", () => {
    expect(prefSummary({ days: [1, 6], slots: ["weekday:eve"] })).toBe("วัน: จ, ส · เวลา: วันธรรมดา เย็น, วันหยุด เวลาไหนก็ได้")
    expect(prefSummary({ days: [1, 3], slots: ["weekday:eve", "weekend:am"] })).toBe("วัน: จ, พ · เวลา: วันธรรมดา เย็น")
    expect(prefSummary({ slots: ["weekend:am", "weekend:pm"] })).toBe("วัน: วันไหนก็ได้ · เวลา: วันธรรมดา เวลาไหนก็ได้, วันหยุด เช้า+บ่าย")
    expect(prefSummary({})).toBe("วัน: วันไหนก็ได้ · เวลา: เวลาไหนก็ได้")
  })
})
