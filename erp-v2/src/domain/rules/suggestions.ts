// Suggestion chips for the Inbox (owner 2026-12-15). Shibasan has not allowed automatic LINE messages yet, so the system
// only SUGGESTS: when a case happens (first class tomorrow · sessions running low · a holiday closing a class) one short chip
// appears above the composer; a click fills the full text, staff review / edit / send. The Log of what was sent stops the
// same message going out twice. Pure — no store, no UI.
import { addDays } from "../dates"
import type { Attendance, Brand, Course, DateStr, Entitlement, Holiday, ID, Klass, Session, Staff, Student } from "../types"
import { balance, lowBalanceAlert } from "./attendance"
import { dateArg, holidayMessage, nameArg, notice } from "./messages"
import { closesBranch } from "./scheduling"

export type SuggestKind = "firstClass" | "nextClass" | "renewal" | "holiday"

export const SUGGEST_KIND_LABEL: Record<SuggestKind, string> = { firstClass: "วันเรียนวันแรก", nextClass: "นัดเรียนครั้งถัดไป", renewal: "ใกล้หมดคอร์ส", holiday: "วันหยุด" }
/** days before the same message may be suggested again — null = once only */
export const RESEND_AFTER_DAYS: Record<SuggestKind, number | null> = { firstClass: null, nextClass: 1, renewal: 3, holiday: null }

export interface MessageLogEntry {
  id: ID
  conversationId: ID
  /** what the message was about — `kind:student:reference`, the same key the suggestion carries */
  key: string
  kind: SuggestKind
  text: string
  at: string
  by: ID
}

export interface Suggestion {
  key: string
  kind: SuggestKind
  /** the one short line on the chip: a Thai template + its arguments (the UI translates the template) */
  label: string
  labelArgs: string[]
  /** the full message the composer is filled with */
  text: string
  studentId?: ID
}

export interface SuggestCtx {
  today: DateStr
  brand: Brand | undefined
  branchId: ID
  kids: Pick<Student, "id" | "nickname" | "nicknameEn">[]
  sessions: Session[]
  attendance: Attendance[]
  classes: Klass[]
  entitlements: Entitlement[]
  courses: Pick<Course, "id" | "name">[]
  holidays: Holiday[]
  teachers: Pick<Staff, "id" | "nickname">[]
  thresholds: { low: number; days: number }
  log: MessageLogEntry[]
}

/** has this key been sent and is it still too soon to send again? (the latest log row decides) */
export function alreadySent(log: MessageLogEntry[], conversationId: ID, key: string, kind: SuggestKind, now: Date): MessageLogEntry | null {
  const last = log.filter((l) => l.conversationId === conversationId && l.key === key).sort((a, b) => a.at.localeCompare(b.at)).at(-1)
  if (!last) return null
  const days = RESEND_AFTER_DAYS[kind]
  if (days === null) return last
  return now.getTime() < new Date(last.at).getTime() + days * 86_400_000 ? last : null
}

/** when the log would let this message go out again (null = never / not sent) */
export function resendOn(entry: MessageLogEntry): DateStr | null {
  const days = RESEND_AFTER_DAYS[entry.kind]
  return days === null ? null : addDays(entry.at.slice(0, 10), days)
}

/** every case that is true right now for this family, whether or not it was already sent (the Log popup lists them all) */
export function caseSuggestions(c: SuggestCtx): Suggestion[] {
  const out: Suggestion[] = []
  const tomorrow = addDays(c.today, 1)
  const live = c.sessions.filter((s) => !s.cancelled)

  for (const k of c.kids) {
    // first class: the child's earliest session is tomorrow
    const mine = live.filter((s) => s.studentIds.includes(k.id) && !s.trial).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
    const first = mine[0]
    if (first && first.date === tomorrow) {
      const teacher = c.teachers.find((t) => t.id === first.teacherId)
      out.push({
        key: `firstClass:${k.id}:${first.date}`, kind: "firstClass", studentId: k.id,
        label: "{0} · เรียนวันแรกพรุ่งนี้", labelArgs: [k.nickname],
        text: notice(c.brand, "firstClass", nameArg(k.nickname), nameArg(first.subject), first.start, teacher?.nickname ?? ""),
      })
    }
    // running low: few sessions left (session pack) or the package ends within the renewal window (lowBalanceAlert — one rule for the whole app)
    for (const e of c.entitlements.filter((x) => x.studentId === k.id && x.to >= c.today)) {
      const b = balance(e, c.sessions, c.attendance, c.classes)
      if (b.remaining <= 0 || !lowBalanceAlert(e, b, c.today, { low: c.thresholds.low, days: c.thresholds.days })) continue
      const course = c.courses.find((x) => x.id === e.courseId)?.name ?? ""
      out.push({
        key: `renewal:${k.id}:${e.id}`, kind: "renewal", studentId: k.id,
        label: "{0} · เหลือ {1} คาบ", labelArgs: [k.nickname, String(b.remaining)],
        text: notice(c.brand, "renewal", nameArg(k.nickname), course, String(b.remaining), dateArg(e.to)),
      })
    }
  }

  // a holiday in the next 3 days that cancels a class one of the children has
  for (const h of c.holidays.filter((x) => x.date > c.today && x.date <= addDays(c.today, 3) && closesBranch(x, c.branchId))) {
    const hit = live.filter((s) => s.date === h.date && s.studentIds.some((id) => c.kids.some((k) => k.id === id)))
    if (!hit.length) continue
    out.push({ key: `holiday:-:${h.id}`, kind: "holiday", label: "{0} · คาบวันหยุด", labelArgs: [h.name], text: holidayMessage(c.brand, h.name, h.date, true) })
  }
  return out
}

/** the chips to show: cases that are true and not sent (or sent long enough ago to send again) */
export function suggestChips(c: SuggestCtx, conversationId: ID, now: Date): Suggestion[] {
  return caseSuggestions(c).filter((s) => !alreadySent(c.log, conversationId, s.key, s.kind, now))
}

/** one row of the "all messages" list: a case that is true now (`active`) or one staff can still make by hand */
export interface CatalogRow extends Suggestion { active: boolean }
/** what a kind needs before it can be written — shown on its placeholder row */
export const SUGGEST_KIND_NEEDS: Record<SuggestKind, string> = {
  firstClass: "ยังไม่มีน้องที่เรียนวันแรกพรุ่งนี้",
  nextClass: "ยังไม่มีคาบที่กำลังจะมาถึง",
  renewal: "ยังไม่มีแพ็กเกจที่ใช้อยู่",
  holiday: "ยังไม่มีวันหยุดที่จะถึง",
}

/** every kind of message for this family: the cases true now first, then the ones staff can make by hand (next class · a pack's balance ·
 *  the next holiday). A kind with nothing to write about still gets a row (`rowless`) so the list always shows every case. */
export function catalogRows(c: SuggestCtx): { rows: CatalogRow[]; rowless: SuggestKind[] } {
  const rows: CatalogRow[] = caseSuggestions(c).map((s) => ({ ...s, active: true }))
  const has = new Set(rows.map((r) => r.key))
  const live = c.sessions.filter((s) => !s.cancelled && s.date >= c.today)
  for (const k of c.kids) {
    const next = live.filter((s) => s.studentIds.includes(k.id)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
    if (next) {
      const teacher = c.teachers.find((t) => t.id === next.teacherId)
      rows.push({ key: `nextClass:${k.id}:${next.date}`, kind: "nextClass", studentId: k.id, active: false, label: "{0} · คาบถัดไป", labelArgs: [k.nickname],
        text: notice(c.brand, "nextClass", nameArg(k.nickname), nameArg(next.subject), dateArg(next.date, { weekday: true }), next.start, teacher?.nickname ?? "") })
    }
    const pack = c.entitlements.filter((e) => e.studentId === k.id && e.to >= c.today).sort((a, b) => b.to.localeCompare(a.to))[0]
    if (pack && !rows.some((r) => r.kind === "renewal" && r.studentId === k.id)) {
      const b = balance(pack, c.sessions, c.attendance, c.classes)
      rows.push({ key: `renewal:${k.id}:${pack.id}`, kind: "renewal", studentId: k.id, active: false, label: "{0} · เหลือ {1} คาบ", labelArgs: [k.nickname, String(b.remaining)],
        text: notice(c.brand, "renewal", nameArg(k.nickname), c.courses.find((x) => x.id === pack.courseId)?.name ?? "", String(b.remaining), dateArg(pack.to)) })
    }
  }
  const h = c.holidays.filter((x) => x.date >= c.today && closesBranch(x, c.branchId)).sort((a, b) => a.date.localeCompare(b.date))[0]
  if (h && !has.has(`holiday:-:${h.id}`)) {
    const hit = live.some((s) => s.date === h.date && s.studentIds.some((id) => c.kids.some((k) => k.id === id)))
    rows.push({ key: `holiday:-:${h.id}`, kind: "holiday", active: false, label: "{0} · วันหยุด", labelArgs: [h.name], text: holidayMessage(c.brand, h.name, h.date, hit) })
  }
  const kinds = Object.keys(SUGGEST_KIND_LABEL) as SuggestKind[]
  return { rows, rowless: kinds.filter((k) => !rows.some((r) => r.kind === k)) }
}
