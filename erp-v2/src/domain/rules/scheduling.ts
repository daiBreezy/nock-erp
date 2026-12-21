// Scheduling rules: class → sessions, session state by time, conflicts, class validation & edits.
// Test IDs in comments refer to NockERP-Staging-Test-2026-09-24.xlsx.

import { subjectsAt, worksOn } from "./permissions"
import { addDays, at, endTime, fmtDate, fromMinutes, nextWeekday, overlaps, parseDate, toMinutes, weekdayOf } from "../dates"
import type { Brand, ClassBlock, ClassMove, DayBlocks, Attendance, Branch, DateStr, Holiday, ID, Klass, Result, Session, SpecialPeriod, Staff, TimeStr, Weekday } from "../types"

export const GENERATE_WEEKS = 8
/** Soft limits only (owner 2026-09-30): a class takes any number of students — the app warns above 6, and above 3 for a
 *  class tagged "เรียนเดี่ยว" (private). Never blocks. */
export const CAPACITY = { single: 3, group: 6 } as const

/** Recommended seats of a class by its type (a course's Max Student caps the course as a whole, not each class) */
export function classCapacity(k: { type: Klass["type"] } | undefined): number {
  return CAPACITY[k?.type ?? "group"]
}

const PRIORITY_RANK = { high: 3, medium: 2, low: 1 } as const

/** The active special period (e.g. Summer) covering this date — the highest priority wins when several overlap. */
export function periodOn(branch: Branch, date: DateStr) {
  return (branch.specialPeriods ?? [])
    .filter((p) => p.active && p.from <= date && date <= p.to)
    .sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority])[0]
}

/** Active special periods overlapping a date range — for banners on the calendar / holiday board. */
export function periodsIn(branch: Branch, from: DateStr, to: DateStr) {
  return (branch.specialPeriods ?? []).filter((p) => p.active && p.from <= to && from <= p.to).sort((a, b) => a.from.localeCompare(b.from))
}

/** Opening hours on a specific date: an active special period overrides the weekly hours */
export function hoursFor(branch: Branch, date: DateStr) {
  const sp = periodOn(branch, date)
  return (sp ? sp.hours : branch.hours)[weekdayOf(date)]
}

/** Why a slot can't be used on a date (closed / outside hours / break), or null */
export function slotProblem(branch: Branch, date: DateStr, start: TimeStr, minutes: number): string | null {
  const h = hoursFor(branch, date)
  const [s, e] = [toMinutes(start), toMinutes(start) + minutes]
  if (!h) return "สาขาปิด"
  if (s < toMinutes(h.open) || e > toMinutes(h.close)) return `นอกเวลาเปิด (${h.open}–${h.close})`
  return null
}

// Which brand each branch belongs to — the store keeps this in step with its branches (keep-brands.ts), so the
// holiday rules can stay `isHoliday(date, branchId, holidays)` everywhere. A branch it doesn't know counts as every brand.
let BRAND_OF: Record<ID, Brand> = {}
export function setBranchBrands(branches: { id: ID; brand: Brand }[]) {
  BRAND_OF = Object.fromEntries(branches.map((b) => [b.id, b.brand]))
}

// Brand switches (owner 2026-11-23, Shibasan): Liclass has no lesson summaries, no leave quota and no reschedule week-lock.
export const brandUsesSummary = (brand?: Brand) => brand !== "liclass"
export const brandHasLeaveQuota = (brand?: Brand) => brand !== "liclass"
export const brandLocksRescheduleWeek = (brand?: Brand) => brand !== "liclass"
/** by branch id — for rules that only have a session/class in hand (an unknown branch counts as Nock Academy) */
export const branchUsesSummary = (branchId: ID) => brandUsesSummary(BRAND_OF[branchId])
export const branchHasLeaveQuota = (branchId: ID) => brandHasLeaveQuota(BRAND_OF[branchId])
export const branchLocksRescheduleWeek = (branchId: ID) => brandLocksRescheduleWeek(BRAND_OF[branchId])

/** does this holiday concern the brand? (company-wide holidays can be for one brand only; branch ones always do) */
export function holidayForBrand(h: Pick<Holiday, "branchId" | "brand">, brand: Brand | undefined) {
  return h.branchId !== null || !h.brand || !brand || h.brand === brand
}

/** A company-wide holiday closes every branch of its brand (both when no brand is set) except those that toggled it off (openBranchIds). */
export function closesBranch(h: Holiday, branchId: ID) {
  if (h.branchId === branchId) return true
  return h.branchId === null && holidayForBrand(h, BRAND_OF[branchId]) && !h.openBranchIds?.includes(branchId)
}

export function isHoliday(date: DateStr, branchId: ID, holidays: Holiday[]) {
  return holidays.find((h) => h.date === date && closesBranch(h, branchId))
}

/** the same holiday in the years after it (month + day kept; 29 Feb only in leap years) — the "every year" default */
export function sameDayInYears(date: DateStr, years: number[]): DateStr[] {
  const [, m, d] = date.split("-")
  return years.flatMap((y) => {
    const out = `${y}-${m}-${d}`
    const real = new Date(`${out}T12:00:00`)
    return real.getMonth() + 1 === Number(m) && real.getDate() === Number(d) ? [out] : []
  })
}

/** Rows to lay out so every "every year" series reaches `throughYear` — the same day after its last row (owner 2026-11-09:
 *  the company's default holidays are set once and keep going; a year that already has the day is left alone). */
export function missingSeriesRows(holidays: Holiday[], throughYear: number): Omit<Holiday, "id">[] {
  const last = new Map<ID, Holiday>()
  for (const h of holidays) if (h.seriesId && (!last.has(h.seriesId) || h.date > last.get(h.seriesId)!.date)) last.set(h.seriesId, h)
  const out: Omit<Holiday, "id">[] = []
  for (const [seriesId, h] of last) {
    const from = Number(h.date.slice(0, 4)) + 1
    const years = Array.from({ length: Math.max(0, throughYear - from + 1) }, (_, i) => from + i)
    for (const date of sameDayInYears(h.date, years)) {
      if (holidays.some((x) => x.date === date && x.branchId === h.branchId && (x.brand === h.brand || !x.brand || !h.brand))) continue
      const rest: Partial<Holiday> = { ...h } // each year starts closed everywhere again
      delete rest.id; delete rest.openBranchIds
      out.push({ ...(rest as Omit<Holiday, "id">), date, seriesId })
    }
  }
  return out
}

/** A1/A12: learning classes repeat weekly for 8 weeks skipping holidays; other kinds are one-off. */
/** Every subject of a class/session (multi-subject classes list several; otherwise just the primary one). */
export function subjectsOf(x: { subject: string; subjects?: string[] }): string[] {
  return x.subjects?.length ? x.subjects : [x.subject]
}

/** Rows of one Create Class form that overlap each other (same weekday, times overlap) — they would clash
 *  with each other once created, which the existing-session check cannot see yet. */
export function overlappingRows(rows: { weekday: Weekday; start: TimeStr; minutes: number }[]): [number, number][] {
  const out: [number, number][] = []
  rows.forEach((a, i) => rows.forEach((b, j) => {
    if (j <= i || a.weekday !== b.weekday) return
    if (overlaps(toMinutes(a.start), toMinutes(a.start) + a.minutes, toMinutes(b.start), toMinutes(b.start) + b.minutes)) out.push([i, j])
  }))
  return out
}

export function generateSessions(k: Klass, holidays: Holiday[], newId: () => ID, weeks = GENERATE_WEEKS, until?: DateStr): Session[] {
  const first = nextWeekday(k.startDate, k.weekday)
  // a special-period class runs every week to the end of its period (`until`), however long that is
  const count = until ? Math.max(0, Math.floor((parseDate(until).getTime() - parseDate(first).getTime()) / (7 * 86_400_000)) + 1) : weeks
  const dates = k.kind === "learning" ? Array.from({ length: count }, (_, i) => addDays(first, i * 7)) : [first]
  return dates
    .filter((d) => !until || d <= until)
    .filter((d) => !isHoliday(d, k.branchId, holidays))
    .map((date) => sessionFromClass(k, date, newId()))
}

export function sessionFromClass(k: Klass, date: DateStr, id: ID): Session {
  return {
    id,
    branchId: k.branchId,
    classId: k.id,
    subject: k.subject,
    subjects: k.subjects,
    date,
    start: k.start,
    minutes: k.minutes,
    teacherId: k.teacherId,
    coTeacherIds: [...k.coTeacherIds],
    roomId: k.roomId,
    studentIds: [...k.studentIds], // B1: sessions always carry the class roster
    trial: false,
    customized: false,
    cancelled: false,
  }
}

/** Primary + co-teachers of a session/class */
export function teachersOf(s: { teacherId: ID | null; coTeacherIds?: ID[] }): ID[] {
  return [s.teacherId, ...(s.coTeacherIds ?? [])].filter((x): x is ID => !!x)
}

// ---------- state by time (B5, B6, C2) ----------

export type SessionState = "upcoming" | "live" | "ended" | "closed" | "cancelled"

/** Purely time-derived: no button press can make a future session "Live" or "Ended". */
export function sessionState(s: Session, now: Date): SessionState {
  if (s.cancelled) return "cancelled"
  const start = at(s.date, s.start)
  const end = at(s.date, endTime(s.start, s.minutes))
  if (now < start) return "upcoming"
  if (now < end) return "live"
  // closes at midnight after the session day
  const closeAt = at(addDays(s.date, 1), "00:00")
  return now < closeAt ? "ended" : "closed"
}

/** True once the session's end time has passed (ended or closed). Attendance & summaries stay editable before
 *  and after this, but a summary can only be submitted / sent once the session has ended (owner 2026-11-02). */
export function hasEnded(s: Session, now: Date): boolean {
  const st = sessionState(s, now)
  return st === "ended" || st === "closed"
}

export const STATE_LABEL: Record<SessionState, string> = {
  upcoming: "กำลังจะถึง",
  live: "กำลังเรียน",
  ended: "จบแล้ว",
  closed: "ปิดแล้ว",
  cancelled: "ยกเลิก",
}

// ---------- conflicts (A5, A6, E4, E5) ----------

export interface Conflict {
  kind: "teacher" | "room" | "rooms_full"
  sessionIds: ID[]
  message: string
  /** teacher nickname / room name / parallel count — for compact grouping in the UI */
  label: string
}

function span(s: { start: TimeStr; minutes: number }) {
  const a = toMinutes(s.start)
  return [a, a + s.minutes] as const
}

export function findConflicts(sessions: Session[], branch: Branch, staff: Staff[]): Conflict[] {
  const live = sessions.filter((s) => !s.cancelled && s.branchId === branch.id)
  const out: Conflict[] = []
  const byDate = new Map<DateStr, Session[]>()
  live.forEach((s) => byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]))

  for (const list of byDate.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]
        const [as, ae] = span(a), [bs, be] = span(b)
        if (!overlaps(as, ae, bs, be)) continue
        const shared = teachersOf(a).filter((t) => teachersOf(b).includes(t))
        for (const tid of shared) {
          const t = staff.find((x) => x.id === tid)
          out.push({ kind: "teacher", sessionIds: [a.id, b.id], message: `${t?.nickname ?? "ครู"} สอนชนเวลา ${a.start}`, label: t?.nickname ?? "ครู" })
        }
        if (a.roomId && a.roomId === b.roomId) {
          const r = branch.rooms.find((x) => x.id === a.roomId)
          out.push({ kind: "room", sessionIds: [a.id, b.id], message: `${r?.name ?? "ห้อง"} ถูกจองซ้ำเวลา ${a.start}`, label: r?.name ?? "ห้อง" })
        }
      }
    }
    // more sessions running at the same instant than rooms in the branch (sweep over start times)
    for (const p of [...new Set(list.map((x) => toMinutes(x.start)))]) {
      const parallel = list.filter((o) => { const [os, oe] = span(o); return os <= p && p < oe })
      if (parallel.length > branch.rooms.length) {
        const ids = parallel.map((x) => x.id).sort()
        if (!out.some((c) => c.kind === "rooms_full" && c.sessionIds.join() === ids.join()))
          out.push({ kind: "rooms_full", sessionIds: ids, message: `${parallel.length} คาบพร้อมกัน แต่สาขามี ${branch.rooms.length} ห้อง`, label: String(parallel.length) })
      }
    }
  }
  return out
}

/**
 * Conflicts a change would CREATE. Problems that already existed before the change are not the change's fault —
 * otherwise an admin could never move a class out of a clash one step at a time.
 */
export function introducedConflicts(before: Session[], after: Session[], changedIds: ID[], branch: Branch, staff: Staff[], kinds: Conflict["kind"][] = ["teacher", "room"]) {
  const key = (c: Conflict) => `${c.kind}|${c.label}|${[...c.sessionIds].sort().join()}`
  const old = new Set(findConflicts(before, branch, staff).map(key))
  const touches = (c: Conflict) => kinds.includes(c.kind) && c.sessionIds.some((x) => changedIds.includes(x))
  const now = findConflicts(after, branch, staff).filter(touches)
  return { added: now.filter((c) => !old.has(key(c))), remaining: now.filter((c) => old.has(key(c))) }
}

/**
 * Students who would be double-booked by a change (owner 2026-12-21): for the changed sessions in `after`, every other
 * live session the same day that overlaps in time and shares a student. Grouped by student with the dates, so an edit
 * dialog can say "ใบเตย ชนกับ ภาษาอังกฤษ 22 ธ.ค." before anything is saved.
 */
export function studentClashes(after: Session[], changedIds: ID[]): { studentId: ID; dates: DateStr[]; withSubject: string }[] {
  const out = new Map<ID, { dates: DateStr[]; withSubject: string }>()
  const changed = after.filter((x) => changedIds.includes(x.id) && !x.cancelled)
  for (const c of changed) {
    const [cs, ce] = span(c)
    for (const o of after) {
      if (o.id === c.id || o.cancelled || o.date !== c.date || o.branchId !== c.branchId) continue
      if (!overlaps(cs, ce, ...span(o))) continue
      for (const sid of c.studentIds.filter((x) => o.studentIds.includes(x))) {
        const cur = out.get(sid) ?? { dates: [], withSubject: o.subject }
        if (!cur.dates.includes(c.date)) cur.dates.push(c.date)
        out.set(sid, cur)
      }
    }
  }
  return [...out].map(([studentId, v]) => ({ studentId, ...v }))
}

// ---------- class validation (A3, A4, A5, A6, A7) ----------

export interface ClassDraft {
  branchId: ID
  subject: string
  subjects?: string[]
  kind: Klass["kind"]
  courseId?: ID | null
  type: Klass["type"]
  layout?: Klass["layout"]
  teacherId: ID | null
  coTeacherIds?: ID[]
  roomId: ID | null
  weekday: Klass["weekday"]
  start: TimeStr
  minutes: number
  startDate: DateStr
  studentIds: ID[]
  /** special-period class: runs only inside that period */
  periodId?: ID
  /** required to proceed past overridable blockers (closed day, teacher subject) */
  overrideReason?: string
}

export interface Issue {
  field: string
  message: string
  /** "block" = cannot save · "override" = can save with a reason · "warn" = info only */
  level: "block" | "override" | "warn"
  /** how loud a "warn" reads — red = closed day (A7), amber = outside opening hours (B2) (owner 2026-10-09) */
  tone?: "red" | "amber"
}

export function validateClass(d: ClassDraft, ctx: { branch: Branch; staff: Staff[]; sessions: Session[]; holidays: Holiday[]; ignoreClassId?: ID; now?: Date }): Issue[] {
  const issues: Issue[] = []
  const { branch } = ctx
  if (!d.subject) issues.push({ field: "subject", message: "เลือกวิชา", level: "block" })
  // owner 2026-09-28: session length is free, in 5-minute steps (it drives hour-package counting)
  if (!(d.minutes >= 5) || d.minutes % 5 !== 0) issues.push({ field: "minutes", message: "ความยาวคาบต้องอย่างน้อย 5 นาที และลงตัวทีละ 5 นาที", level: "block" })

  const cap = classCapacity(d)
  if (d.studentIds.length > cap)
    issues.push({ field: "studentIds", message: `${d.type === "single" ? "คลาสเรียนเดี่ยว" : "คลาส"}มี ${d.studentIds.length} คน — แนะนำไม่เกิน ${cap} คน`, level: "warn" })

  const [s, e] = [toMinutes(d.start), toMinutes(d.start) + d.minutes]

  const teacher = ctx.staff.find((t) => t.id === d.teacherId)
  const allTeachers = teachersOf(d)
  for (const tid of allTeachers) {
    const t = ctx.staff.find((x) => x.id === tid)
    if (t && !t.active) issues.push({ field: "teacherId", message: `${t.nickname} ไม่ได้ทำงานแล้ว`, level: "block" })
  }
  // subjects this teacher teaches at THIS branch (owner 2026-10-09: roles / subjects / days per branch)
  const missing = teacher ? subjectsOf(d).filter((x) => !subjectsAt(teacher, d.branchId).includes(x)) : []
  if (missing.length)
    issues.push({ field: "teacherId", message: `ครูหลัก ${teacher!.nickname} ไม่ได้สอนวิชา ${missing.join(", ")}`, level: "override" })
  // a teacher booked on a day they don't work at this branch — amber, still allowed (owner 2026-10-09)
  for (const tid of allTeachers) {
    const t = ctx.staff.find((x) => x.id === tid)
    if (t?.active && t.assignments?.length && !worksOn(t, d.branchId, d.weekday))
      issues.push({ field: "teacherId", message: `${t.nickname} ไม่ได้ทำงานที่สาขานี้วัน${["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"][d.weekday]}`, level: "warn", tone: "amber" })
  }
  if (!d.teacherId) issues.push({ field: "teacherId", message: "ต้องเลือกครูหลัก — คลาสที่ไม่มีครูสอนไม่ได้", level: "block" }) // owner 2026-12-21: a class always has a teacher

  // check every date the class will occupy
  const first = nextWeekday(d.startDate, d.weekday)
  const dates = d.kind === "learning" ? Array.from({ length: GENERATE_WEEKS }, (_, i) => addDays(first, i * 7)) : [first]
  const others = ctx.sessions.filter((x) => !x.cancelled && x.branchId === d.branchId && x.classId !== ctx.ignoreClassId)
  const teacherClash = new Set<DateStr>(), roomClash = new Set<DateStr>(), full = new Set<DateStr>(), clashNames = new Set<string>()
  // opening hours / special periods are checked per date (no break times — owner 2026-09-28: staff handle breaks themselves)
  const slotIssues = new Map<string, DateStr[]>()
  for (const date of dates) {
    if (isHoliday(date, d.branchId, ctx.holidays)) continue
    const p = slotProblem(branch, date, d.start, d.minutes)
    if (p) slotIssues.set(p, [...(slotIssues.get(p) ?? []), date])
  }
  // A7 / B2 (owner 2026-10-09): both can be created — closed day warns in red, outside opening hours in amber
  slotIssues.forEach((ds, p) =>
    issues.push({ field: "start", message: `${p}: ${ds.slice(0, 3).map((x) => fmtDate(x, { weekday: true })).join(", ")}${ds.length > 3 ? ` +${ds.length - 3} วัน` : ""}`, level: "warn", tone: p === "สาขาปิด" ? "red" : "amber" }),
  )
  for (const date of dates) {
    if (isHoliday(date, d.branchId, ctx.holidays)) continue
    const same = others.filter((x) => x.date === date && overlaps(s, e, ...span(x)))
    for (const x of same)
      for (const t of teachersOf(x).filter((t) => allTeachers.includes(t))) {
        teacherClash.add(date)
        clashNames.add(ctx.staff.find((st) => st.id === t)?.nickname ?? "ครู")
      }
    if (d.roomId && same.some((x) => x.roomId === d.roomId)) roomClash.add(date)
    if (same.length + 1 > branch.rooms.length) full.add(date)
  }
  const list = (set: Set<DateStr>) => [...set].slice(0, 3).map((x) => fmtDate(x, { weekday: true })).join(", ") + (set.size > 3 ? ` +${set.size - 3} วัน` : "")
  if (teacherClash.size) issues.push({ field: "teacherId", message: `${[...clashNames].join(", ")} มีสอนชนเวลา: ${list(teacherClash)}`, level: "block" })
  if (roomClash.size) issues.push({ field: "roomId", message: `ห้องนี้ถูกใช้แล้ว: ${list(roomClash)}`, level: "block" })
  if (full.size) issues.push({ field: "roomId", message: `ห้องเต็มทุกห้อง (${branch.rooms.length} ห้อง): ${list(full)}`, level: "block" })
  if (ctx.now && at(first, d.start) < ctx.now) issues.push({ field: "start", message: "เวลาเริ่มคาบแรกผ่านไปแล้ว — เลือกวัน/เวลาที่ยังไม่ถึง", level: "block" })
  if (d.weekday !== weekdayOf(first)) issues.push({ field: "weekday", message: "วันที่เริ่มไม่ตรงกับวันเรียน", level: "block" })
  return issues
}

export function canSave(issues: Issue[], overrideReason?: string) {
  if (issues.some((i) => i.level === "block")) return false
  if (issues.some((i) => i.level === "override")) return !!overrideReason?.trim()
  return true
}

// ---------- class edits (A8, A9, B3) ----------

/** Only sessions that haven't started, aren't individually customized and have no attendance are updated by class edits. */
export function editableByClass(s: Session, now: Date, attendance: Attendance[]) {
  return sessionState(s, now) === "upcoming" && !s.customized && !attendance.some((a) => a.sessionId === s.id)
}

export function applyClassEdit(
  k: Klass,
  patch: Partial<Pick<Klass, "teacherId" | "coTeacherIds" | "roomId" | "start" | "minutes" | "weekday">>,
  sessions: Session[],
  now: Date,
  attendance: Attendance[],
): { klass: Klass; sessions: Session[]; changed: number; kept: number } {
  const next = { ...k, ...patch }
  let changed = 0, kept = 0
  const updated = sessions.map((s) => {
    if (s.classId !== k.id) return s
    if (!editableByClass(s, now, attendance)) {
      kept++
      return s
    }
    changed++
    const dayShift = patch.weekday !== undefined ? (patch.weekday - k.weekday + 7) % 7 : 0
    return {
      ...s,
      date: dayShift ? addDays(s.date, dayShift) : s.date,
      start: next.start,
      minutes: next.minutes,
      teacherId: next.teacherId,
      coTeacherIds: next.coTeacherIds,
      roomId: next.roomId,
    }
  })
  return { klass: next, sessions: updated, changed, kept }
}

/** B3: editing one session updates that record in place — never creates a second session. */
export function editSingleSession(s: Session, patch: Partial<Pick<Session, "date" | "start" | "minutes" | "teacherId" | "coTeacherIds" | "roomId">>): Session {
  return { ...s, ...patch, customized: true }
}

// ---------- drag & drop moves ----------

export type MoveScope = "one" | "following"

export interface MoveTarget {
  date: DateStr
  start: TimeStr
  /** undefined = keep */
  teacherId?: ID | null
  roomId?: ID | null
}

/**
 * Move a session (drag & drop). "one" edits only this session (marked customized);
 * "following" shifts this and every later editable session of the same class by the same day delta,
 * and updates the class template so future generation follows the new slot.
 */
export function moveSession(
  sessions: Session[],
  sessionId: ID,
  target: MoveTarget,
  scope: MoveScope,
  now: Date,
  attendance: Attendance[],
): { sessions: Session[]; movedIds: ID[]; kept: number; classPatch?: Partial<Klass> } {
  const src = sessions.find((s) => s.id === sessionId)!
  const dayDelta = Math.round((parseDate(target.date).getTime() - parseDate(src.date).getTime()) / 86400000)
  const who = (s: Session) => ({
    teacherId: target.teacherId === undefined ? s.teacherId : target.teacherId,
    coTeacherIds: target.teacherId === undefined ? s.coTeacherIds : s.coTeacherIds.filter((c) => c !== target.teacherId),
    roomId: target.roomId === undefined ? s.roomId : target.roomId,
  })
  if (scope === "one" || !src.classId) {
    const moved = { ...src, ...who(src), date: target.date, start: target.start, customized: true }
    return { sessions: sessions.map((s) => (s.id === sessionId ? moved : s)), movedIds: [sessionId], kept: 0 }
  }
  let kept = 0
  const movedIds: ID[] = []
  const updated = sessions.map((s) => {
    if (s.classId !== src.classId || s.date < src.date) return s
    if (s.id !== src.id && !editableByClass(s, now, attendance)) {
      kept++
      return s
    }
    movedIds.push(s.id)
    return { ...s, ...who(s), date: addDays(s.date, dayDelta), start: target.start }
  })
  const w = who(src)
  return {
    sessions: updated,
    movedIds,
    kept,
    classPatch: { weekday: weekdayOf(target.date), start: target.start, teacherId: w.teacherId, coTeacherIds: w.coTeacherIds, roomId: w.roomId },
  }
}

// ---------- work state for scanning the calendar ----------

// owner 2026-11-26: 4 states only — attendance is "present" by default and summaries are optional, so nothing is "pending"
// ("done" = Past). See ATTENDANCE-SUMMARY-REDESIGN.md
export type WorkState = "scheduled" | "live" | "done" | "cancelled"

export interface WorkInfo {
  state: WorkState
  marked: number
  present: number
  summariesDone: number
  /** minutes until start (scheduled) or elapsed fraction 0..1 (live) */
  startsInMin?: number
  progress?: number
  overdue?: boolean
}

/**
 * The single status shown on a calendar card, from the admin's point of view:
 * Upcoming (รอเริ่ม) → Live (กำลังเรียน) → Past (จบแล้ว) · Cancelled (ยกเลิก). Nothing is "overdue" any more.
 */
export function workState(s: Session, now: Date, attendance: Attendance[], summaries: { sessionId: ID; studentId: ID; status: string }[]): WorkInfo {
  const t = sessionState(s, now)
  const att = attendance.filter((a) => a.sessionId === s.id)
  const present = att.filter((a) => a.status === "present")
  const summariesDone = present.filter((a) => summaries.some((x) => x.sessionId === s.id && x.studentId === a.studentId && x.status !== "draft" && x.status !== "changes_requested")).length
  const base = { marked: att.length, present: present.length, summariesDone }
  if (t === "cancelled") return { state: "cancelled", ...base }
  const start = at(s.date, s.start).getTime()
  if (t === "upcoming") return { state: "scheduled", ...base, startsInMin: Math.round((start - now.getTime()) / 60000) }
  if (t === "live") return { state: "live", ...base, progress: (now.getTime() - start) / (s.minutes * 60000) }
  return { state: "done", ...base }
}

// owner 2026-11-04: the shortest clear name in every language — status chips must not stretch a list / table row
export const WORK_LABEL: Record<WorkState, string> = {
  scheduled: "รอเริ่ม",
  live: "กำลังเรียน",
  done: "จบแล้ว",
  cancelled: "ยกเลิก",
}

// ---------- apply a change to one / following sessions (teachers, students) ----------

/**
 * Apply `change` to this session only, or to this and every later session of the same class
 * that `eligible` allows. Used for teacher changes and adding students from the session panel.
 */
/** A deleted class's leftover sessions (cancelled when the class was closed) — hidden from calendars and lists;
 *  a single session cancelled on its own stays visible (greyed) so the team knows to call the parents. */
export function removedWithClass(s: Pick<Session, "cancelled" | "classId">, classes: Pick<Klass, "id" | "active">[]) {
  return s.cancelled && !!s.classId && classes.find((k) => k.id === s.classId)?.active === false
}

/** Monday of the week a date falls in (weeks start Monday everywhere in this app) */
export function mondayOf(d: DateStr): DateStr {
  const wd = weekdayOf(d)
  return addDays(d, wd === 0 ? -6 : 1 - wd)
}

/**
 * Re-schedule — this one session only. Owner 2026-09-29: inside the same week; owner 2026-10-14: this week AND next
 * week ("ย้ายก็คือย้าย") — further than that is a leave. Every move is logged (who · when · from · to).
 */
export const RESCHEDULE_WEEKS = 2
export const MOVE_ONCE_ACTION = "ย้ายคาบ (Re-schedule)"
export const MOVE_CLASS_ACTION = "ย้ายคลาสถาวร"
export const MOVE_UNDO_ACTION = "ยกเลิกการย้ายคาบ"

/** every move of one student (one-off, permanent, undone), newest first — so nobody quietly shuffles a child around
 *  instead of recording a leave (owner 2026-10-14) */
export function movesOf<L extends { studentIds: ID[]; action: string; at: string }>(logs: L[], studentId: ID): L[] {
  return logs.filter((l) => l.studentIds.includes(studentId) && [MOVE_ONCE_ACTION, MOVE_CLASS_ACTION, MOVE_UNDO_ACTION].includes(l.action))
    .sort((a, b) => b.at.localeCompare(a.at))
}

/**
 * Permanent class change (owner 2026-10-14: "ย้ายตลอดไป" — the old day no longer works for the family): from this
 * session on the student is in another class of the same subject. The package keeps its end date — the new class gives
 * whatever sessions fall before it (no extension).
 */
/** a permanent move can be taken back until the student has been checked in at the new class (owner 2026-10-14) */
export function canUndoClassMove(m: Pick<ClassMove, "studentId" | "joinedSessionIds" | "undoneAt">, attendance: Pick<Attendance, "sessionId" | "studentId">[]): Result {
  if (m.undoneAt) return { ok: false, error: "ย้อนกลับไปแล้ว" }
  if (attendance.some((a) => a.studentId === m.studentId && m.joinedSessionIds.includes(a.sessionId))) return { ok: false, error: "เช็คชื่อในคลาสใหม่แล้ว — ย้อนกลับไม่ได้ ใช้ย้ายคลาสอีกครั้งแทน" }
  return { ok: true, value: undefined }
}

/** any open class in the branch — subject, grade, day and time are the admin's call (owner 2026-10-14); a different
 *  grade or a full class only warns */
export function canMoveToClass(from: Session, to: Pick<Klass, "id" | "active" | "branchId" | "studentIds" | "subject" | "subjects" | "type"> & { grades?: string[] }, studentId: ID, now: Date, grade?: string): Result {
  if (!from.classId) return { ok: false, error: "คาบนี้ไม่ได้อยู่ในคลาส — ใช้ย้ายครั้งเดียว" }
  if (from.classId === to.id) return { ok: false, error: "อยู่ในคลาสนี้อยู่แล้ว" }
  if (!to.active) return { ok: false, error: "คลาสนั้นปิดแล้ว" }
  if (to.branchId !== from.branchId) return { ok: false, error: "ย้ายได้เฉพาะคลาสในสาขาเดียวกัน" }
  // owner 2026-11-02: no time lock — managing a session is allowed any time until its summary is sent (enforced in the store)
  if (from.cancelled) return { ok: false, error: "คาบนี้ยกเลิกแล้ว" }
  if (to.studentIds.includes(studentId)) return { ok: false, error: "นักเรียนอยู่ในคลาสนั้นแล้ว" }
  const cap = classCapacity(to)
  const warnings = [
    ...(grade && to.grades?.length && !to.grades.includes(grade) ? [`คลาสนั้นสำหรับ ${to.grades.join(", ")} (นักเรียน ${grade})`] : []),
    ...(to.studentIds.length >= cap ? [`คลาสนั้นมี ${to.studentIds.length} คนแล้ว (แนะนำไม่เกิน ${cap})`] : []),
  ]
  return warnings.length ? { ok: true, value: undefined, warnings } : { ok: true, value: undefined }
}

/** one session → any other session (owner 2026-10-14: "เลือก Class ได้อิสระ ไม่สนว่าวิชาอะไร เกรดอะไร"), within
 *  RESCHEDULE_WEEKS (counted from the original week) */
export function canRescheduleStudent(from: Session, to: Session, studentId: ID, now: Date, capacity: number): Result {
  if (from.id === to.id) return { ok: false, error: "เลือกคาบอื่นที่ไม่ใช่คาบนี้" }
  if (!from.studentIds.includes(studentId)) return { ok: false, error: "นักเรียนไม่ได้อยู่ในคาบนี้" }
  // owner 2026-11-02: the source session can be moved any time (until locked); only the destination must be upcoming
  if (from.cancelled) return { ok: false, error: "คาบเดิมยกเลิกแล้ว" }
  if (to.cancelled || sessionState(to, now) !== "upcoming") return { ok: false, error: "ย้ายไปได้เฉพาะคาบที่ยังไม่เริ่ม" }
  const w0 = mondayOf(from.date), w = mondayOf(to.date)
  // owner 2026-11-23: Liclass has no reschedule week-lock — any upcoming session will do
  if (branchLocksRescheduleWeek(from.branchId) && (w < w0 || w > addDays(w0, 7 * (RESCHEDULE_WEEKS - 1)))) return { ok: false, error: "ย้ายได้ภายในสัปดาห์นี้และสัปดาห์หน้าเท่านั้น — ไกลกว่านั้นให้บันทึกเป็นการลา" }
  if (to.studentIds.includes(studentId)) return { ok: false, error: "นักเรียนอยู่ในคาบนั้นแล้ว" }
  // capacity is a soft limit — moving in is allowed, the admin just gets told (owner 2026-09-30)
  return to.studentIds.length >= capacity ? { ok: true, value: undefined, warnings: [`คาบนั้นมี ${to.studentIds.length} คนแล้ว (แนะนำไม่เกิน ${capacity})`] } : { ok: true, value: undefined }
}

/** Teachers change only before class — except a session that started with NO teacher may still get one,
 *  otherwise nobody can take attendance or write the summaries (E2E 2026-09-28). Closed/cancelled stay locked. */
export function canChangeTeachers(s: Session, now: Date): Result {
  // owner 2026-11-02: teachers can be changed any time until the session is locked (summary sent); only a cancelled
  // session is off-limits here (the sent-lock is enforced in the store).
  return sessionState(s, now) === "cancelled" ? { ok: false, error: "คาบนี้ยกเลิกแล้ว" } : { ok: true, value: undefined }
}

export function applyToSessions(
  sessions: Session[],
  sessionId: ID,
  scope: MoveScope,
  change: (s: Session) => Session,
  eligible: (s: Session) => boolean,
): { sessions: Session[]; changedIds: ID[]; kept: number } {
  const src = sessions.find((s) => s.id === sessionId)!
  let kept = 0
  const changedIds: ID[] = []
  const out = sessions.map((s) => {
    const inScope = s.id === src.id || (scope === "following" && !!src.classId && s.classId === src.classId && s.date > src.date)
    if (!inScope) return s
    if (s.id !== src.id && !eligible(s)) {
      kept++
      return s
    }
    changedIds.push(s.id)
    return scope === "one" ? { ...change(s), customized: true } : change(s)
  })
  return { sessions: out, changedIds, kept }
}

/** A10: sessions hit by a new holiday */
/** Sessions a holiday would cancel — for a company holiday, only at branches that stay closed. */
export function holidayImpact(date: DateStr, branchId: ID | null, sessions: Session[], openBranchIds: ID[] = [], brand?: Brand) {
  return sessions.filter((s) => !s.cancelled && s.date === date && (branchId === null ? !openBranchIds.includes(s.branchId) && holidayForBrand({ branchId: null, brand }, BRAND_OF[s.branchId]) : s.branchId === branchId))
}

const PRIO = { high: 3, medium: 2, low: 1 } as const

/** Active special periods covering a date, most important first (equal → the one added later). */
/** owner 2026-12-21: the days each brand really teaches — what the calendar shows (Liclass Mon–Fri · Nockacademy Wed–Sun) */
export const BRAND_WEEKDAYS: Record<Brand, Weekday[]> = { liclass: [1, 2, 3, 4, 5], nockacademy: [3, 4, 5, 6, 0] }

/** owner 2026-12-21: when a brand's classes normally run — the calendar's time axis starts / ends here (minutes from midnight; it widens to fit any class outside) */
export const BRAND_HOURS: Record<Brand, { start: number; end: number }> = { liclass: { start: 16 * 60, end: 19 * 60 }, nockacademy: { start: 10 * 60, end: 20 * 60 } }

/** Does the calendar show this day? The brand's teaching days, plus every day inside an active Special Period (it can run any day). */
export function showsDay(branch: Pick<Branch, "brand" | "specialPeriods">, date: DateStr): boolean {
  return BRAND_WEEKDAYS[branch.brand].includes(weekdayOf(date) as Weekday) || periodsOn(branch, date).length > 0
}

/** The time axis for a set of sessions: the brand's usual hours, widened (whole hours) so every class in view fits. */
export function dayRange(brand: Brand, sessions: Pick<Session, "start" | "minutes" | "cancelled">[]): { start: number; end: number } {
  let { start, end } = BRAND_HOURS[brand]
  for (const x of sessions) {
    if (x.cancelled) continue
    start = Math.min(start, Math.floor(toMinutes(x.start) / 60) * 60)
    end = Math.max(end, Math.ceil((toMinutes(x.start) + x.minutes) / 60) * 60)
  }
  return { start: Math.max(0, start), end: Math.min(24 * 60, end) }
}

/** The range cut down to the first / last hour a class really uses (folded view). No class → unchanged. */
export function usedRange(range: { start: number; end: number }, sessions: Pick<Session, "start" | "minutes" | "cancelled">[]): { start: number; end: number } {
  const live = sessions.filter((x) => !x.cancelled)
  if (!live.length) return range
  return {
    start: Math.max(range.start, Math.floor(Math.min(...live.map((x) => toMinutes(x.start))) / 60) * 60),
    end: Math.min(range.end, Math.ceil(Math.max(...live.map((x) => toMinutes(x.start) + x.minutes)) / 60) * 60),
  }
}

/** Whole hours inside the range that no class touches, merged into runs — the "fold" view cuts these out of the time axis. */
export function emptyRuns(range: { start: number; end: number }, sessions: Pick<Session, "start" | "minutes" | "cancelled">[]): { start: number; end: number }[] {
  const runs: { start: number; end: number }[] = []
  for (let h = range.start; h < range.end; h += 60) {
    const used = sessions.some((x) => !x.cancelled && toMinutes(x.start) < h + 60 && toMinutes(x.start) + x.minutes > h)
    if (used) continue
    const last = runs[runs.length - 1]
    if (last && last.end === h) last.end = h + 60
    else runs.push({ start: h, end: h + 60 })
  }
  return runs
}

/** The time axis as pixels: every folded run shrinks to a thin `gap` strip. `y` = minute → px, `at` = px → minute (a point inside a strip snaps to its start). */
export function timeAxis(range: { start: number; end: number }, runs: { start: number; end: number }[], hourPx: number, gap: number) {
  const y = (min: number) => {
    let px = ((min - range.start) / 60) * hourPx
    for (const r of runs) {
      if (min >= r.end) px -= ((r.end - r.start) / 60) * hourPx - gap
      else if (min > r.start) return ((r.start - range.start) / 60) * hourPx - runs.filter((q) => q.end <= r.start).reduce((a, q) => a + ((q.end - q.start) / 60) * hourPx - gap, 0)
    }
    return px
  }
  const at = (px: number) => {
    let lo = range.start, hi = range.end
    for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (y(mid) <= px) lo = mid; else hi = mid }
    return lo
  }
  return { y, at, height: y(range.end), runs, gap }
}

export function periodsOn(branch: Pick<Branch, "specialPeriods">, date: DateStr) {
  return branch.specialPeriods
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.active && p.from <= date && date <= p.to)
    .sort((a, b) => PRIO[b.p.priority] - PRIO[a.p.priority] || b.i - a.i)
    .map(({ p }) => p)
}

/**
 * The class blocks (rows of the teacher board) for a date (owner 2026-10-01):
 * 1. an active special period covering the date — its "this day only" blocks, else its blocks for that weekday
 * 2. a "this day only" change on a normal day
 * 3. the latest weekday plan that started on/before the date
 */
export function blocksOn(branch: Pick<Branch, "specialPeriods" | "blockDays" | "blockPlans">, date: DateStr): ClassBlock[] {
  const wd = weekdayOf(date)
  for (const p of periodsOn(branch, date)) {
    const own = p.blockDays?.[date] ?? p.blocks?.[wd]
    if (own) return sortBlocks(own)
  }
  if (branch.blockDays?.[date]) return sortBlocks(branch.blockDays[date])
  const plan = [...(branch.blockPlans ?? [])].filter((x) => x.from <= date).sort((a, b) => b.from.localeCompare(a.from))[0]
  return sortBlocks(plan?.byDay[wd] ?? [])
}

const sortBlocks = (b: ClassBlock[]) => [...b].sort((x, y) => x.start.localeCompare(y.start))

/** Which block a session starting at `time` belongs to. */
export function blockFor(blocks: ClassBlock[], time: TimeStr): ClassBlock | null {
  const m = toMinutes(time)
  return blocks.find((b) => m >= toMinutes(b.start) && m < toMinutes(b.end)) ?? null
}

export function validateBlocks(blocks: ClassBlock[]): string | null {
  const s = sortBlocks(blocks)
  for (const b of s) if (!b.start || !b.end || toMinutes(b.end) <= toMinutes(b.start)) return `ช่วง ${b.start || "?"}–${b.end || "?"} เวลาจบต้องหลังเวลาเริ่ม`
  for (let i = 1; i < s.length; i++) if (toMinutes(s[i].start) < toMinutes(s[i - 1].end)) return `ช่วง ${s[i - 1].start}–${s[i - 1].end} ทับกับ ${s[i].start}–${s[i].end}`
  return null
}

export type BlockScope = "day" | "following"
export type BlockDays = "same" | "weekdays" | "weekend" | "all"

const DAY_GROUP: Record<BlockDays, (wd: Weekday) => Weekday[]> = {
  same: (wd) => [wd],
  weekdays: () => [1, 2, 3, 4, 5],
  weekend: () => [6, 0],
  all: () => [0, 1, 2, 3, 4, 5, 6],
}

/**
 * Save blocks from a date (owner 2026-10-01). Inside an active special period the change stays in that period;
 * on normal days "day" = only that date, "following" = a new plan from that date for the chosen weekdays.
 */
export function applyBlocks(branch: Pick<Branch, "specialPeriods" | "blockDays" | "blockPlans">, date: DateStr, blocks: ClassBlock[], scope: BlockScope, days: BlockDays) {
  const clean = sortBlocks(blocks)
  const wds = DAY_GROUP[days](weekdayOf(date))
  const period = periodsOn(branch, date)[0]
  if (period) {
    const specialPeriods = branch.specialPeriods.map((p) => p.id !== period.id ? p
      : scope === "day" ? { ...p, blockDays: { ...p.blockDays, [date]: clean } }
      : { ...p, blocks: { ...p.blocks, ...Object.fromEntries(wds.map((w) => [w, clean])) } })
    return { specialPeriods, blockPlans: branch.blockPlans, blockDays: branch.blockDays, periodName: period.name }
  }
  if (scope === "day") return { specialPeriods: branch.specialPeriods, blockPlans: branch.blockPlans, blockDays: { ...branch.blockDays, [date]: clean }, periodName: null }
  const plans = branch.blockPlans ?? []
  const base = [...plans].filter((x) => x.from <= date).sort((a, b) => b.from.localeCompare(a.from))[0]
  const byDay: DayBlocks = { ...base?.byDay, ...Object.fromEntries(wds.map((w) => [w, clean])) }
  // later plans keep their own days but take this change for the same weekdays
  const later = plans.filter((x) => x.from > date).map((x) => ({ ...x, byDay: { ...x.byDay, ...Object.fromEntries(wds.map((w) => [w, clean])) } }))
  return { specialPeriods: branch.specialPeriods, blockPlans: [...plans.filter((x) => x.from < date), { from: date, byDay }, ...later], blockDays: branch.blockDays, periodName: null }
}

/** Which dates a block change from `date` reaches: that day, or every chosen weekday ahead (inside the period, if any). */
export function blockChangeReaches(branch: Pick<Branch, "specialPeriods">, date: DateStr, scope: BlockScope, days: BlockDays) {
  const wds = DAY_GROUP[days](weekdayOf(date))
  const period = periodsOn(branch, date)[0]
  return (d: DateStr) => scope === "day" ? d === date : d >= date && wds.includes(weekdayOf(d)) && (!period || d <= period.to)
}

/** Old block → new block, matched by position, only where the time actually moved. */
export function blockShifts(before: ClassBlock[], after: ClassBlock[]): { from: ClassBlock; to: ClassBlock }[] {
  const a = sortBlocks(before), b = sortBlocks(after)
  return a.slice(0, b.length).map((x, i) => ({ from: x, to: b[i] })).filter(({ from, to }) => from.start !== to.start || from.end !== to.end)
}

/**
 * Where a session/class at `start` (for `minutes`) goes when its block moves: same offset inside the block; one that
 * filled the whole old block fills the whole new one. null = its block didn't move.
 */
export function shiftInBlock(start: TimeStr, minutes: number, before: ClassBlock[], after: ClassBlock[]): { start: TimeStr; minutes: number } | null {
  const from = blockFor(before, start)
  if (!from) return null
  const m = blockShifts(before, after).find((x) => x.from.start === from.start)
  if (!m) return null
  const oldLen = toMinutes(m.from.end) - toMinutes(m.from.start)
  const newLen = toMinutes(m.to.end) - toMinutes(m.to.start)
  const at = toMinutes(m.to.start) + (toMinutes(start) - toMinutes(m.from.start))
  return { start: fromMinutes(at), minutes: minutes === oldLen && start === m.from.start ? newLen : minutes }
}

// ---------- special-period classes (owner 2026-10-01) ----------

/** Why a session sits out because of a special period — the period's id, or null when it runs. */
export function periodPause(s: Pick<Session, "date">, klass: Pick<Klass, "periodId"> | undefined, branch: Pick<Branch, "specialPeriods">): ID | null {
  if (!klass) return null // tests / trials / one-offs without a class are never paused
  if (klass.periodId) {
    const p = branch.specialPeriods.find((x) => x.id === klass.periodId)
    return !p || !p.active || s.date < p.from || s.date > p.to ? klass.periodId : null
  }
  // owner 2026-11-23: an active special period always replaces the normal calendar — regular classes never show inside it
  return periodsOn(branch, s.date)[0]?.id ?? null
}

/**
 * Bring sessions from today on in line with the branch's special periods: pause the ones that must sit out, bring back
 * the ones a period paused that may run again. Sessions cancelled for other reasons are left alone.
 */
export function syncPeriodSessions(sessions: Session[], classes: Klass[], branch: Branch, today: DateStr) {
  let paused = 0, restored = 0
  const out = sessions.map((s) => {
    if (s.branchId !== branch.id || s.date < today) return s
    const k = classes.find((x) => x.id === s.classId)
    const why = periodPause(s, k, branch)
    // regular classes the school itself stops extend the students' packages (owner 2026-10-09)
    const school = !!why && !k?.periodId && branch.specialPeriods.find((p) => p.id === why)?.pauseCause !== "other"
    if (why && !s.cancelled) { paused++; return { ...s, cancelled: true, pausedBy: why, pausedSchool: school || undefined, cancelReason: `หยุดช่วง ${branch.specialPeriods.find((p) => p.id === why)?.name ?? "พิเศษ"}` } }
    if (why && s.pausedBy === why && !!s.pausedSchool !== school) return { ...s, pausedSchool: school || undefined }
    if (!why && s.pausedBy) { restored++; return { ...s, cancelled: false, pausedBy: undefined, pausedSchool: undefined, cancelReason: undefined } }
    return s
  })
  return { sessions: out, paused, restored }
}

/** A special period got longer (owner 2026-10-09): its classes get the sessions they are missing up to the new end —
 *  every week from the class start (or today) on, skipping holidays and dates the class already has. */
export function fillPeriodClasses(sessions: Session[], classes: Klass[], branch: Branch, holidays: Holiday[], today: DateStr, newId: () => ID): Session[] {
  const added: Session[] = []
  for (const k of classes) {
    const p = k.periodId ? branch.specialPeriods.find((x) => x.id === k.periodId) : undefined
    if (!p || !p.active || !k.active || k.branchId !== branch.id || k.kind !== "learning") continue
    const have = new Set(sessions.filter((s) => s.classId === k.id).map((s) => s.date))
    for (let d = nextWeekday(k.startDate > today ? k.startDate : today, k.weekday); d <= p.to; d = addDays(d, 7))
      if (d >= p.from && !have.has(d) && !isHoliday(d, k.branchId, holidays)) added.push(sessionFromClass(k, d, newId()))
  }
  return added
}

/** A special period got shorter / moved (owner 2026-10-09): sessions of its classes that fall outside the new dates
 *  and still have students — the admin is warned before they are cancelled (paused). */
export function periodShrinkImpact(before: SpecialPeriod, after: SpecialPeriod, classes: Klass[], sessions: Session[], today: DateStr): Session[] {
  if (after.from <= before.from && after.to >= before.to) return []
  const ids = new Set(classes.filter((k) => k.periodId === before.id).map((k) => k.id))
  return sessions.filter((s) => !!s.classId && ids.has(s.classId) && !s.cancelled && s.date >= today && s.studentIds.length > 0 && (s.date < after.from || s.date > after.to))
}

/** Special classes of a period that still have students — asked about before the period is switched off or removed. */
export function periodClassesWithStudents(periodId: ID, classes: Klass[]) {
  return classes.filter((k) => k.periodId === periodId && k.active && k.studentIds.length > 0)
}

/** owner 2026-10-15: why a teacher is away — picked as chips; อื่นๆ asks for a note */
export const TEACHER_LEAVE_REASONS = ["ลาป่วย", "ลากิจ", "ลาพักร้อน", "เหตุฉุกเฉิน", "อื่นๆ"] as const
export type TeacherLeaveReason = (typeof TEACHER_LEAVE_REASONS)[number]
/** the reason as stored: the chip, or "อื่นๆ: <note>" — empty when it isn't complete yet */
export function leaveReasonText(pick: TeacherLeaveReason | "", note: string): string {
  if (!pick) return ""
  if (pick !== "อื่นๆ") return note.trim() ? `${pick}: ${note.trim()}` : pick
  return note.trim() ? `อื่นๆ: ${note.trim()}` : ""
}
