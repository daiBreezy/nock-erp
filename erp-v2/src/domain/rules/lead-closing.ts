/**
 * owner 2026-11-30 — "ปิดการขาย" of a Lead with one or more children: who got what, and what the next button is.
 * ONE function reads the invoices + the enroll links, so the footer menu "ออกใบแจ้งหนี้ ⌄" and the step's own main button can never disagree.
 *  - per child: its invoice (and the set it belongs to), the link it was sent on, and who it was sent together with
 *  - a combined link (one link for several children) says so — the rows under it are the result of THAT send
 *  - while a link waits on the parent: nothing "+ Enroll Form" can be started (one live link per Lead — the same rule the server keeps)
 */
import type { ID, Invoice, InvoiceStatus } from "../types"

/** an enroll link sent from this Lead's chat — `state` is what the server says about the TOKEN (a cancelled / expired link is not live) */
export interface ClosingLink {
  token: string
  sendId?: ID
  sentAt?: string
  state: "waiting" | "review" | "closed"
  /** the children / invoices the send covers (from the send log) — empty = the log does not say: it was the whole family */
  studentIds: ID[]
  invoiceIds: ID[]
}

type LiveStage = "waiting_parent" | "needs_review"

export interface ClosingKid { key: string; nickname: string; grade?: string; /** the Student, once the child is one */ studentId?: ID }

export interface ClosingRow {
  key: string
  nickname: string
  grade?: string
  studentId?: ID
  invoice?: { id: ID; number?: string; status: InvoiceStatus; bundleId?: ID }
  /** the family set this child's invoice is in, with the other children's names (their money is one block) */
  setWith: string[]
  /** the link this child is on (waiting for the parent / being reviewed) */
  link?: { sendId?: ID; stage: LiveStage; sentAt?: string; combined: boolean; mates: string[] }
  paid: boolean
}

export interface MenuEntry {
  /** an invoice to open instead of making a new one */
  openInvoiceId?: ID
  /** why it cannot be picked (shown instead of acting) — a Thai text with {0} for `args` (translated by the screen) */
  disabled?: string
  args?: string[]
}

export type ClosingAction =
  | { kind: "issue"; label: string }
  | { kind: "open_invoice"; label: string; invoiceId: ID }
  | { kind: "review"; label: string }
  | { kind: "waiting"; label: string }
  | { kind: "none" }

/** the path of the closing step, one thing at a time (owner 2026-11-30): only the CURRENT step has a button */
export type FlowKey = "issue" | "approve" | "send" | "wait" | "confirm"
export interface FlowStep { key: FlowKey; label: string; state: "done" | "current" | "todo" }
export interface ClosingFlow { steps: FlowStep[]; current: FlowKey | "done"; action: ClosingAction }

export interface ClosingState {
  rows: ClosingRow[]
  /** the link waiting on the parent, if any */
  live?: { sendId?: ID; stage: LiveStage; sentAt?: string; combined: boolean; names: string[] }
  flow: ClosingFlow
  /** "ออกใบแจ้งหนี้เท่านั้น" group / "+ Enroll Form" group — one entry per child (by row key) + the whole family */
  invoiceOnly: { byKid: Record<string, MenuEntry>; set: MenuEntry }
  withEnroll: { byKid: Record<string, MenuEntry>; set: MenuEntry }
}

const NAME = (k: { nickname: string }, i: number) => k.nickname || `#${i + 1}`

export function leadClosing(input: {
  kids: ClosingKid[]
  invoices: (Pick<Invoice, "id" | "number" | "status" | "studentId" | "bundleId" | "createdAt"> & { payments?: { confirmedBy?: ID }[] })[]
  /** the enroll links sent from the chat (newest first) with what the server says about each token */
  links: ClosingLink[]
}): ClosingState {
  const { kids, invoices, links } = input
  const live = invoices.filter((i) => i.status !== "void")
  const found = links.find((x) => x.state === "waiting" || x.state === "review")
  const liveLink = found && { ...found, stage: (found.state === "review" ? "needs_review" : "waiting_parent") as LiveStage }
  // which children a link covers: the send log says; when it does not, the form went to the whole family
  const covers = (l: ClosingLink, k: ClosingKid, invId?: ID) => l.studentIds.length === 0 || (!!k.studentId && l.studentIds.includes(k.studentId)) || (!!invId && l.invoiceIds.includes(invId))
  const rows: ClosingRow[] = kids.map((k, i) => {
    const mine = k.studentId ? live.filter((v) => v.studentId === k.studentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []
    // a child's current invoice = the newest one still owed, else the newest
    const inv = mine.find((v) => v.status !== "paid") ?? mine[0]
    const setMates = inv?.bundleId ? kids.filter((o) => o.key !== k.key && o.studentId && live.some((v) => v.bundleId === inv.bundleId && v.studentId === o.studentId)) : []
    const onLink = !!liveLink && covers(liveLink, k, inv?.id)
    const invOf = (o: ClosingKid) => live.find((v) => v.studentId === o.studentId && liveLink?.invoiceIds.includes(v.id))?.id
    const mates = onLink ? kids.map((o, j) => ({ o, j })).filter(({ o }) => o.key !== k.key && covers(liveLink!, o, invOf(o))).map(({ o, j }) => NAME(o, j)) : []
    return {
      key: k.key, nickname: NAME(k, i), grade: k.grade, studentId: k.studentId,
      invoice: inv ? { id: inv.id, number: inv.number ?? undefined, status: inv.status, bundleId: inv.bundleId } : undefined,
      setWith: setMates.map(NAME),
      link: onLink ? { sendId: liveLink!.sendId, stage: liveLink!.stage, sentAt: liveLink!.sentAt, combined: mates.length > 0, mates } : undefined,
      paid: !!inv && inv.status === "paid",
    }
  })
  const onLinkRows = rows.filter((r) => r.link)
  const liveState = liveLink ? { sendId: liveLink.sendId, stage: liveLink.stage, sentAt: liveLink.sentAt, combined: onLinkRows.length > 1, names: onLinkRows.map((r) => r.nickname) } : undefined

  // ---- the menus (footer) + the main button (step) read the same facts
  const locked: MenuEntry | undefined = liveState ? { disabled: "ส่งแล้วให้ {0} — ยกเลิกลิงก์ก่อนถ้าจะส่งใหม่", args: [liveState.names.join(" + ") || "—"] } : undefined
  const entryOf = (r: ClosingRow, forEnroll: boolean): MenuEntry => {
    if (r.paid) return { disabled: "จ่ายแล้ว" }
    if (forEnroll && locked) return locked
    return r.invoice ? { openInvoiceId: r.invoice.id } : {}
  }
  const setEntry = (forEnroll: boolean): MenuEntry => {
    if (forEnroll && locked) return locked
    if (rows.every((r) => r.paid)) return { disabled: "จ่ายครบแล้ว" }
    // a set starts blank for EVERY child — if some child already has an invoice the set would duplicate it
    if (rows.some((r) => r.invoice)) return { disabled: "ลูกบางคนมีใบแล้ว — เปิดใบของแต่ละคนแทน" }
    return {}
  }
  const invoiceOnly = { byKid: Object.fromEntries(rows.map((r) => [r.key, entryOf(r, false)])), set: setEntry(false) }
  const withEnroll = { byKid: Object.fromEntries(rows.map((r) => [r.key, entryOf(r, true)])), set: setEntry(true) }

  // ---- the path, one step at a time: issue → approve (+ Run no.) → send → wait for the parent (fill + pay) → check the slip / confirm the money
  const many = kids.length > 1
  const mineInv = rows.map((r) => r.invoice).filter((x): x is NonNullable<ClosingRow["invoice"]> => !!x)
  const full = (id: ID) => live.find((v) => v.id === id)!
  const ready = (i: { id: ID; number?: string; status: InvoiceStatus }) => !!i.number && (i.status === "approved" || i.status === "sent" || i.status === "paid")
  const issued = rows.length > 0 && rows.every((r) => !!r.invoice)
  const approved = issued && mineInv.every(ready)
  const allPaid = issued && mineInv.every((i) => i.status === "paid")
  const awaiting = mineInv.some((i) => i.status !== "paid" && (full(i.id).payments ?? []).some((p) => !p.confirmedBy))
  const current: ClosingFlow["current"] = allPaid ? "done" : !issued ? "issue" : !approved ? "approve" : awaiting ? "confirm" : liveState ? "wait" : "send"
  const ORDER: FlowKey[] = ["issue", "approve", "send", "wait", "confirm"]
  const LABEL: Record<FlowKey, string> = { issue: "ออกใบแจ้งหนี้", approve: "อนุมัติ + ออกเลข", send: "ส่งให้ผู้ปกครอง", wait: "รอผู้ปกครองกรอก + จ่าย", confirm: "ตรวจสลิป / ยืนยันยอด" }
  const at = current === "done" ? ORDER.length : ORDER.indexOf(current)
  const steps: FlowStep[] = ORDER.map((key, i) => ({ key, label: LABEL[key], state: i < at ? "done" : i === at ? "current" : "todo" }))
  const firstOpen = (pred: (i: NonNullable<ClosingRow["invoice"]>) => boolean) => mineInv.find(pred)
  const action: ClosingAction =
    current === "issue" ? { kind: "issue", label: many ? "ออกใบแจ้งหนี้ชุด + ใบสมัคร" : "ออกใบแจ้งหนี้ + ใบสมัคร" }
    : current === "approve" ? { kind: "open_invoice", label: "เปิดใบแจ้งหนี้เพื่ออนุมัติ", invoiceId: firstOpen((i) => !ready(i))!.id }
    : current === "send" ? { kind: "open_invoice", label: "ส่งใบแจ้งหนี้ + ใบสมัคร", invoiceId: firstOpen((i) => i.status !== "paid")!.id }
    : current === "confirm" ? { kind: "open_invoice", label: "เปิดใบแจ้งหนี้เพื่อยืนยันยอด", invoiceId: firstOpen((i) => i.status !== "paid" && (full(i.id).payments ?? []).some((p) => !p.confirmedBy))!.id }
    : current === "wait" ? (liveState!.stage === "needs_review" ? { kind: "review", label: "ตรวจคำตอบ" } : { kind: "waiting", label: "รอผู้ปกครอง" })
    : { kind: "none" }
  return { rows, live: liveState, flow: { steps, current, action }, invoiceOnly, withEnroll }
}
