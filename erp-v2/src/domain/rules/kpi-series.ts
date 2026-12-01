import { addDays } from "../dates"
import type { DateStr } from "../types"

/** the month a day sits in and the month before it — for the Dashboard's month KPIs (owner 2026-11-27: every KPI card is "this month") */
export function monthBounds(today: DateStr) {
  const [y, m, d] = today.split("-").map(Number)
  const pad = (n: number) => String(n).padStart(2, "0")
  const py = m === 1 ? y - 1 : y
  const pm = m === 1 ? 12 : m - 1
  return {
    from: `${y}-${pad(m)}-01`, days: new Date(y, m, 0).getDate(), day: d,
    prevFrom: `${py}-${pad(pm)}-01`, prevDays: new Date(py, pm, 0).getDate(),
  }
}

/** running total at the end of day 1 … `upTo` of the month starting at `from` (a "pace" line) */
export function cumulativeByDay(rows: { date: DateStr; total: number }[], from: DateStr, days: number, upTo: number): number[] {
  const by = new Map<DateStr, number>()
  for (const r of rows) by.set(r.date, (by.get(r.date) ?? 0) + r.total)
  let sum = 0
  return Array.from({ length: Math.min(upTo, days) }, (_, i) => (sum += by.get(addDays(from, i)) ?? 0))
}

/**
 * owner 2026-12-01 — the YEARLY revenue goal: last calendar year's revenue + `growthPct` (default 5%). Whatever is already earned this year comes off it, and the rest is spread
 * over the months that are LEFT (this month included, counted from the start of the month) — so a month that beats its share lowers what later months must bring, and a short month raises it.
 */
export function revenueGoal(rows: { date: DateStr; total: number }[], today: DateStr, growthPct = 5) {
  const y = Number(today.slice(0, 4)), m0 = Number(today.slice(5, 7)) - 1 // 0..11
  const pad = (n: number) => String(n).padStart(2, "0")
  const sumWhere = (f: (d: DateStr) => boolean) => rows.reduce((a, r) => (f(r.date) ? a + r.total : a), 0)
  const lastYear = sumWhere((d) => d.startsWith(`${y - 1}-`))
  const yearTarget = Math.round(lastYear * (1 + growthPct / 100))
  const monthKey = `${y}-${pad(m0 + 1)}`
  const monthGot = sumWhere((d) => d.startsWith(monthKey))
  const before = sumWhere((d) => d.startsWith(`${y}-`) && d.slice(0, 7) < monthKey) // earned before this month
  const ytd = before + monthGot
  const monthsLeft = 12 - m0 // this month included
  const monthNeed = Math.max(0, Math.round((yearTarget - before) / monthsLeft)) // what THIS month should bring, given everything before it
  return {
    hasBase: lastYear > 0, growthPct, lastYear, yearTarget, ytd, yearLeft: Math.max(0, yearTarget - ytd), reached: yearTarget > 0 && ytd >= yearTarget,
    flatMonth: Math.round(yearTarget / 12), monthNeed,
    /** what to show as "this month should bring": the adjusted share, or — once the whole year is already covered (adjusted = 0) — the plain 1/12 */
    monthShare: monthNeed > 0 ? monthNeed : Math.round(yearTarget / 12), monthGot, monthLeft: Math.max(0, monthNeed - monthGot), monthsLeft,
    /** what each month AFTER this one should bring once this month's result is counted */
    nextNeed: monthsLeft > 1 ? Math.max(0, Math.round((yearTarget - ytd) / (monthsLeft - 1))) : 0,
  }
}
