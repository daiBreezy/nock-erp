// Credit Course (owner 2026-11-19): the admin adds a course straight to a student so they study now, and the invoice is made
// and chased later. The package (Entitlement) exists from day one with `credit` set and no invoice; it stays "credit" until
// the invoice that picks it up is paid. Pure functions — the store and the UI both read the state from here.

import { daysBetween } from "../dates"
import { daysToDue, dueTone } from "./billing"
import type { CreditCaseState, DateStr, Entitlement, ID, Invoice, Result, Staff } from "../types"

/** open = nobody has invoiced it yet · invoiced = on a live invoice that isn't paid · settled = paid (no longer credit) */
export type CreditState = "open" | "invoiced" | "settled"

/** the live (not void) invoice that carries this credit course, if any */
export const invoiceOfCredit = <I extends Pick<Invoice, "id" | "status" | "lines" | "number">>(e: Pick<Entitlement, "id">, invoices: I[]) =>
  invoices.find((i) => i.status !== "void" && i.lines.some((l) => l.creditId === e.id))

export function creditState(e: Pick<Entitlement, "id" | "invoiceId" | "credit">, invoices: Pick<Invoice, "id" | "status" | "lines" | "number">[]): CreditState | null {
  if (!e.credit) return null
  if (e.invoiceId) return "settled"
  return invoiceOfCredit(e, invoices) ? "invoiced" : "open"
}

/** a student's credit courses that still owe money (open + invoiced), oldest first */
export function creditsOwed(studentId: ID, ents: Entitlement[], invoices: Pick<Invoice, "id" | "status" | "lines" | "number">[]) {
  return ents
    .filter((e) => e.studentId === studentId && creditState(e, invoices) !== null && creditState(e, invoices) !== "settled")
    .sort((a, b) => a.credit!.at.localeCompare(b.credit!.at))
}

/** what an invoice can pick up: credits nobody has invoiced, plus the ones already on THIS invoice */
export const creditsAvailable = (studentId: ID, ents: Entitlement[], invoices: Pick<Invoice, "id" | "status" | "lines" | "number">[], exceptInvoiceId?: ID) =>
  creditsOwed(studentId, ents, invoices).filter((e) => {
    const on = invoiceOfCredit(e, invoices)
    return !on || on.id === exceptInvoiceId
  })

/** total tuition still owed on a student's credit courses */
export const creditOwedTotal = (list: Entitlement[]) => list.reduce((a, e) => a + (e.credit?.amount ?? 0), 0)

/** days since the credit was added */
export const creditAgeDays = (e: Pick<Entitlement, "credit">, today: DateStr) => (e.credit ? Math.max(0, daysBetween(e.credit.at.slice(0, 10), today)) : 0)

/** credit courses older than `days` and still not invoiced/paid — what the branch is reminded about */
export const creditsOverdue = (ents: Entitlement[], invoices: Pick<Invoice, "id" | "status" | "lines" | "number">[], today: DateStr, days: number) =>
  ents.filter((e) => { const st = creditState(e, invoices); return (st === "open" || st === "invoiced") && creditAgeDays(e, today) >= days })

/**
 * owner 2026-12-02: a CC is followed by the Due date of its invoice (no fixed "14 days"). Before the invoice has a pay-by date
 * it only counts the days since the student started studying.
 */
export interface CreditDue { ageDays: number; due: DateStr | null; days: number | null; tone: "red" | "amber" | "gray"; text: string }
export const CC_STATE_LABEL: Record<CreditCaseState, string> = { paused: "พักเรียน (ค้างชำระ)", writeoff_pending: "รออนุมัติหนี้เสีย", written_off: "หนี้เสีย" }

export function creditDue(e: Pick<Entitlement, "id" | "credit">, invoices: Pick<Invoice, "id" | "status" | "lines" | "number" | "dueDate">[], today: DateStr): CreditDue {
  const ageDays = creditAgeDays(e, today)
  const on = invoiceOfCredit(e, invoices)
  if (e.credit?.state === "written_off") return { ageDays, due: on?.dueDate ?? null, days: null, tone: "gray", text: "หนี้เสีย" }
  // owner 2026-12-02: a Draft already carries the Due date the Admin picked — count against it
  if (!on?.dueDate) return { ageDays, due: null, days: null, tone: "gray", text: `ติดมา ${ageDays} วัน · ยังไม่มีกำหนดชำระ` }
  const days = daysToDue(on.dueDate, today)
  const left = days < 0 ? `เลยกำหนด ${-days} วัน` : days === 0 ? "ครบกำหนดวันนี้" : `เหลือ ${days} วัน`
  return { ageDays, due: on.dueDate, days, tone: dueTone(days), text: `ติดมา ${ageDays} วัน · ${left}` }
}

/** owner 2026-12-02: this many days past the Due date → Admin + MGR + RMGR must talk and decide (extend / pause / write off) */
export const CC_DECIDE_DAYS = 3
/** owner 2026-12-02: a family's CC total reaching this → MGR / RMGR / Director are told once (ตั้งค่าได้ภายหลัง) */
export const CC_ALERT_TOTAL = 20000

/** CC that is past its Due date by at least `days` — what the three of them have to decide on */
export const creditsToDecide = (ents: Entitlement[], invoices: Pick<Invoice, "id" | "status" | "lines" | "number" | "dueDate">[], today: DateStr, days = CC_DECIDE_DAYS) =>
  ents.filter((e) => { const st = creditState(e, invoices); if (st !== "invoiced" || e.credit?.state) return false; const d = creditDue(e, invoices, today); return d.days !== null && d.days <= -days })

/** CC with no invoice yet — nobody can chase it (no amount owed on paper, no Due date) */
export const creditsNoInvoice = (ents: Entitlement[], invoices: Pick<Invoice, "id" | "status" | "lines" | "number">[]) => ents.filter((e) => creditState(e, invoices) === "open" && !e.credit?.state)

/** the system-wide switch (Settings › System › การเงิน) — off by default */
export const creditCourseOn = (settings: { creditCourse?: boolean } | undefined) => settings?.creditCourse === true

/** default "remind after N days" (owner 2026-11-19: warn only, never lock studying) */
export const CREDIT_REMIND_DAYS = 14

export function validateCreditCourse(i: { courseId: ID; classIds: ID[]; periods: number; reason: string }): Result {
  if (!i.courseId) return { ok: false, error: "เลือกคอร์ส" }
  if (!i.classIds.length) return { ok: false, error: "เลือกคลาสอย่างน้อย 1 คลาส" }
  if (!Number.isInteger(i.periods) || i.periods < 1) return { ok: false, error: "จำนวนงวดต้องตั้งแต่ 1 ขึ้นไป" }
  if (!i.reason.trim()) return { ok: false, error: "ใส่โน้ตนัดจ่าย" }
  return { ok: true, value: undefined }
}

/** CC waiting for an MGR / RMGR to approve a write-off */
export const creditsWriteOffPending = (ents: Entitlement[]) => ents.filter((e) => e.credit?.state === "writeoff_pending" && !e.invoiceId)

/** bad debt (approved write-offs) — kept apart from "owed" in the totals */
export const creditsWrittenOff = (ents: Entitlement[]) => ents.filter((e) => e.credit?.state === "written_off" && !e.invoiceId)

/** MGR / RMGR (and the Director / Super Admin above them) approve a write-off — a manager never approves their own request (owner 2026-12-02);
 *  owner 2026-12-03: the Director / Super Admin sit above that rule — they see and may decide every case, even one they asked for themselves */
export const canApproveWriteOff = (me: Pick<Staff, "id" | "roles">, requesterId: ID | undefined) =>
  me.roles.some((r) => r === "director" || r === "super_admin") || (me.id !== requesterId && me.roles.some((r) => r === "manager" || r === "area_manager"))

/** who asked for the write-off (the last request) */
export const writeOffRequester = (e: Pick<Entitlement, "credit">) => [...(e.credit?.events ?? [])].reverse().find((x) => x.action === "writeoff_request")?.by

/** owed money split for the summary: still chased (not written off) by age bucket, and the bad debt apart */
export function creditSummary(ents: Entitlement[], invoices: Pick<Invoice, "id" | "status" | "lines" | "number" | "dueDate">[], today: DateStr) {
  const chase = { notDue: 0, over1to7: 0, over8plus: 0, noDue: 0 }
  let chased = 0, badDebt = 0
  for (const e of ents) {
    if (!e.credit || e.invoiceId) continue
    const amount = e.credit.amount
    if (e.credit.state === "written_off") { badDebt += amount; continue }
    chased += amount
    const d = creditDue(e, invoices, today)
    if (d.days === null) chase.noDue += amount
    else if (d.days >= 0) chase.notDue += amount
    else if (d.days >= -7) chase.over1to7 += amount
    else chase.over8plus += amount
  }
  return { chased, badDebt, ...chase }
}
