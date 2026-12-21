import { describe, expect, it } from "vitest"
import { addDays, weekdayOf } from "../dates"
import { dayRange, emptyRuns, showsDay, timeAxis, usedRange } from "./scheduling"
import type { DateStr, SpecialPeriod } from "../types"

// owner 2026-12-21: Liclass shows Mon–Fri, Nockacademy Wed–Sun; a Special Period shows every day inside it
const MON: DateStr = "2026-12-21"
const week = Array.from({ length: 7 }, (_, i) => addDays(MON, i))
const period = { id: "p", active: true, from: addDays(MON, 5), to: addDays(MON, 6), priority: "high" } as unknown as SpecialPeriod

describe("calendar days", () => {
  it("Liclass: Mon–Fri", () => {
    expect(week.filter((d) => showsDay({ brand: "liclass", specialPeriods: [] }, d)).map(weekdayOf)).toEqual([1, 2, 3, 4, 5])
  })
  it("Nockacademy: Wed–Sun", () => {
    expect(week.filter((d) => showsDay({ brand: "nockacademy", specialPeriods: [] }, d)).map(weekdayOf)).toEqual([3, 4, 5, 6, 0])
  })
  it("an active Special Period shows every day inside it, an inactive one does not", () => {
    expect(week.filter((d) => showsDay({ brand: "liclass", specialPeriods: [period] }, d)).map(weekdayOf)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(week.filter((d) => showsDay({ brand: "liclass", specialPeriods: [{ ...period, active: false }] }, d)).length).toBe(5)
  })
  it("time axis: the brand's usual hours, widened to fit any class", () => {
    expect(dayRange("liclass", [])).toEqual({ start: 16 * 60, end: 19 * 60 })
    expect(dayRange("nockacademy", [])).toEqual({ start: 10 * 60, end: 20 * 60 })
    expect(dayRange("liclass", [{ start: "10:00", minutes: 60, cancelled: false }, { start: "18:30", minutes: 90, cancelled: false }])).toEqual({ start: 10 * 60, end: 20 * 60 })
    expect(dayRange("liclass", [{ start: "10:00", minutes: 60, cancelled: true }])).toEqual({ start: 16 * 60, end: 19 * 60 })
  })
  it("fold: hours nobody uses are cut, the axis keeps a thin strip", () => {
    const sess = [{ start: "10:00", minutes: 60, cancelled: false }, { start: "16:00", minutes: 120, cancelled: false }]
    const range = usedRange(dayRange("liclass", sess), sess)
    expect(range).toEqual({ start: 600, end: 1080 })
    const runs = emptyRuns(range, sess)
    expect(runs).toEqual([{ start: 660, end: 960 }, ])
    const ax = timeAxis(range, runs, 60, 10)
    expect(ax.y(600)).toBe(0)
    expect(ax.y(660)).toBe(60)
    expect(ax.y(960)).toBe(70)
    expect(ax.height).toBe(190)
    expect(Math.round(ax.at(70))).toBe(960)
  })
})
