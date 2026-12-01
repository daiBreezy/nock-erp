import type { Invoice } from "../types"

/**
 * owner 2026-12-01 — the four steps of an invoice's life, for the Billing list's stepper: อนุมัติ → ส่ง → ชำระ → ใบเสร็จ ("create" is the row itself).
 * Each step has ONE state, coloured by the status language (components/app/badges.tsx › STATUS):
 *   idle    gray    not reached yet            todo   amber  OUR team has to act      waiting blue   waiting for the parent
 *   money   special money in, waiting to be confirmed                                    done   green  finished
 * No step is ever red: a failed LINE push is just "todo" (send again, or send it yourself). Red belongs to a cancelled (void) invoice, which has no steps.
 * "manual" = the family has no LINE, so the admin confirmed she sends it herself by another channel (shown as a link badge on a green step).
 */
export type StepKey = "approve" | "send" | "pay" | "receipt"
export type StepState = "idle" | "todo" | "waiting" | "money" | "done"
export interface InvoiceStep { key: StepKey; state: StepState; manual?: boolean; label: string; detail: string }

export const STEP_LABEL: Record<StepKey, string> = { approve: "อนุมัติ", send: "ส่ง", pay: "ชำระ", receipt: "ใบเสร็จ" }
/** how far along a state is — a set shows its slowest member */
export const STEP_RANK: Record<StepState, number> = { idle: 0, todo: 1, waiting: 2, money: 3, done: 4 }

type StepInput = Pick<Invoice, "status" | "number" | "delivery" | "payments" | "receiptNumber" | "receiptDelivery">

/** the steps of one invoice; a void invoice has none (null) */
export function invoiceSteps(inv: StepInput): InvoiceStep[] | null {
  if (inv.status === "void") return null
  const numbered = !!inv.number
  const sentOut = inv.status === "sent" || inv.status === "paid"
  const step = (key: StepKey, state: StepState, detail: string, manual?: boolean): InvoiceStep => ({ key, state, manual: manual || undefined, label: STEP_LABEL[key], detail })

  // 1 · approve (and the official number)
  const approve = inv.status === "draft" ? step("approve", "idle", "ร่าง — ยังไม่ส่งอนุมัติ")
    : inv.status === "pending_approval" ? step("approve", "todo", "รออนุมัติ (คนอื่นที่ไม่ใช่คนสร้าง)")
      : !numbered ? step("approve", "todo", "อนุมัติแล้ว — รอ Admin ออกเลข")
        : step("approve", "done", `อนุมัติ + ออกเลข ${inv.number}`)

  // 2 · send to the parent
  let send: InvoiceStep
  if (!sentOut) send = numbered && inv.status === "approved" ? step("send", "todo", "รอส่งให้ผู้ปกครอง") : step("send", "idle", "ยังไม่ถึงขั้นส่ง")
  else if (inv.delivery === "no_line") send = step("send", "done", "ไม่มี LINE — Admin ยืนยันว่าส่งเองทางอื่น", true)
  else if (inv.delivery === "failed") send = step("send", "todo", "ส่ง LINE ไม่สำเร็จ — ส่งอีกครั้ง หรือส่งเองทางอื่น")
  else if (inv.delivery === "sending") send = step("send", "waiting", "กำลังส่งทาง LINE…")
  else send = step("send", "done", "ส่งถึงผู้ปกครองทาง LINE แล้ว")

  // 3 · pay (slip → confirmed by someone else)
  const unconfirmed = inv.payments.some((p) => !p.confirmedBy)
  const pay = inv.status === "paid" ? step("pay", "done", "ชำระครบ ยืนยันยอดแล้ว")
    : inv.status !== "sent" ? step("pay", "idle", "ยังไม่ส่ง")
      : unconfirmed ? step("pay", "money", "รับเงินแล้ว — รอยืนยันยอด (อีกคนที่ไม่ใช่คนบันทึก)")
        : step("pay", "waiting", "รอผู้ปกครองชำระ")

  // 4 · receipt
  let receipt: InvoiceStep
  if (inv.status !== "paid") receipt = step("receipt", "idle", "ยังไม่ชำระ")
  else if (!inv.receiptNumber) receipt = step("receipt", "todo", "ชำระแล้ว — ยังไม่ออกใบเสร็จ")
  else if (inv.receiptDelivery === "failed") receipt = step("receipt", "todo", `ใบเสร็จ ${inv.receiptNumber} — ส่ง LINE ไม่สำเร็จ`)
  else if (inv.receiptDelivery === "no_line") receipt = step("receipt", "done", `ใบเสร็จ ${inv.receiptNumber} — ไม่มี LINE ส่งเองทางอื่น`, true)
  else receipt = step("receipt", "done", `ใบเสร็จ ${inv.receiptNumber}`)

  return [approve, send, pay, receipt]
}

/** a family set as one row: per step the slowest member, "manual" when any finished member went by hand; null when every member is void */
export function combineSteps(list: (InvoiceStep[] | null)[]): InvoiceStep[] | null {
  const live = list.filter((x): x is InvoiceStep[] => !!x)
  if (!live.length) return null
  return live[0].map((first, i) => {
    const col = live.map((s) => s[i])
    const slowest = col.reduce((a, b) => (STEP_RANK[b.state] < STEP_RANK[a.state] ? b : a))
    return { ...slowest, manual: slowest.state === "done" && col.some((c) => c.manual) ? true : undefined, detail: col.length > 1 ? `${slowest.detail} · ผ่านขั้นนี้แล้ว ${col.filter((c) => c.state === "done").length}/${col.length} ใบ` : slowest.detail }
  })
}
