/**
 * owner 2026-11-30 — Enroll Form WITHOUT an invoice asks which days + which part of the day suit the family.
 * The parts of the day are NOT fixed hours: they come from the branch's real classes (so nobody picks a time with no class),
 * split in two types — weekdays (Mon–Fri) and the weekend (Sat–Sun) — because the two run at very different hours.
 * A branch with no classes yet falls back to broad parts of the open hours (Settings › เวลาเปิด-ปิด), which the admin then sorts out.
 * Pure data — the parent's page words them in TH / EN / JA.
 */
import type { Branch, EnrollTimeBand, EnrollTimeBands, Klass, TimeStr, Weekday } from "../types"

export type DayGroup = "weekday" | "weekend"
export const DAY_GROUPS: Record<DayGroup, Weekday[]> = { weekday: [1, 2, 3, 4, 5], weekend: [6, 0] }
export const groupOf = (d: Weekday): DayGroup => (d === 0 || d === 6 ? "weekend" : "weekday")

/** morning < 12:00 · afternoon 12:00–16:00 · evening from 16:00 ("เย็น 4–6 โมง" — owner's example) */
const BANDS: { id: EnrollTimeBand["id"]; from: number; to: number }[] = [{ id: "am", from: 0, to: 12 * 60 }, { id: "pm", from: 12 * 60, to: 16 * 60 }, { id: "eve", from: 16 * 60, to: 24 * 60 }]

const mins = (t: TimeStr) => { const [h, m] = t.split(":").map(Number); return h * 60 + m }
const hhmm = (n: number): TimeStr => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`
const floorHour = (n: number) => Math.floor(n / 60) * 60
const ceilHour = (n: number) => Math.ceil(n / 60) * 60

type ClassLike = Pick<Klass, "branchId" | "kind" | "active" | "weekday" | "start" | "minutes"> & { periodId?: string }

/** the parts of the day to offer for one day type */
function bandsFor(group: DayGroup, branch: Pick<Branch, "hours">, classes: ClassLike[]): EnrollTimeBand[] {
  const open = DAY_GROUPS[group].filter((d) => branch.hours[d])
  if (!open.length) return []
  const mine = classes.filter((c) => open.includes(c.weekday))
  const out: EnrollTimeBand[] = []
  if (mine.length) {
    // the real classes: each part spans from the first class start to the last class end in it (whole hours)
    for (const b of BANDS) {
      const inBand = mine.filter((c) => mins(c.start) >= b.from && mins(c.start) < b.to)
      if (!inBand.length) continue
      out.push({ id: b.id, from: hhmm(floorHour(Math.min(...inBand.map((c) => mins(c.start))))), to: hhmm(Math.min(ceilHour(Math.max(...inBand.map((c) => mins(c.start) + c.minutes))), 24 * 60)) })
    }
    return out
  }
  // no classes yet: broad parts of the open hours (earliest open → latest close across the days of this type)
  const from = Math.min(...open.map((d) => mins(branch.hours[d]!.open))), to = Math.max(...open.map((d) => mins(branch.hours[d]!.close)))
  for (const b of BANDS) {
    const a = Math.max(b.from, from), z = Math.min(b.to, to)
    if (z - a >= 60) out.push({ id: b.id, from: hhmm(floorHour(a)), to: hhmm(Math.min(ceilHour(z), 24 * 60)) })
  }
  return out
}

export function enrollTimeBands(branch: Pick<Branch, "hours" | "id">, classes: ClassLike[]): EnrollTimeBands {
  const live = classes.filter((c) => c.branchId === branch.id && c.kind === "learning" && c.active && !c.periodId)
  return {
    openDays: ([1, 2, 3, 4, 5, 6, 0] as Weekday[]).filter((d) => branch.hours[d]),
    weekday: bandsFor("weekday", branch, live),
    weekend: bandsFor("weekend", branch, live),
  }
}

export const slotKey = (g: DayGroup, id: EnrollTimeBand["id"]) => `${g}:${id}`
export const bandRange = (b: EnrollTimeBand) => `${b.from}–${b.to}`

/** a day picked → its day type has parts to show; no day picked (= any day) shows both */
export const groupsToShow = (days: Weekday[], bands: EnrollTimeBands): { group: DayGroup; bands: EnrollTimeBand[] }[] =>
  (["weekday", "weekend"] as const).filter((g) => bands[g].length && (!days.length || days.some((d) => groupOf(d) === g))).map((g) => ({ group: g, bands: bands[g] }))

/** days / parts that no longer exist after the day choice changes are dropped (e.g. weekend picked off, its parts go too) */
export function pruneSlots(days: Weekday[], slots: string[]): string[] {
  if (!days.length) return slots
  const groups = new Set(days.map(groupOf))
  return slots.filter((k) => groups.has(k.split(":")[0] as DayGroup))
}

const DAY_TH = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"]
const PART_TH: Record<string, string> = { am: "เช้า", pm: "บ่าย", eve: "เย็น" }
const GROUP_TH: Record<DayGroup, string> = { weekday: "วันธรรมดา", weekend: "วันหยุด" }

/** one Thai line for staff: "วัน: จ, พ · เวลา: วันธรรมดา เย็น, วันหยุด เวลาไหนก็ได้" — a day type with no part picked = any time on it; nothing picked at all = any day / any time */
export function prefSummary(c: { days?: Weekday[]; slots?: string[] }): string {
  const days = c.days?.length ? c.days.map((d) => DAY_TH[d]).join(", ") : "วันไหนก็ได้"
  let time = "เวลาไหนก็ได้"
  if (c.slots?.length) {
    const groups = (["weekday", "weekend"] as const).filter((g) => !c.days?.length || c.days.some((d) => groupOf(d) === g))
    time = groups.map((g) => { const mine = c.slots!.filter((k) => k.startsWith(`${g}:`)).map((k) => PART_TH[k.split(":")[1]] ?? k); return `${GROUP_TH[g]} ${mine.length ? mine.join("+") : "เวลาไหนก็ได้"}` }).join(", ")
  }
  return `วัน: ${days} · เวลา: ${time}`
}
