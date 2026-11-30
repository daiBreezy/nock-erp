import { NextResponse } from "next/server"
import { declineEnroll } from "@/server/parent-form-store"
import { recordInboundMessage } from "@/server/line-store"
import { canDecline, declineSummary, ENROLL_DECLINE_REASONS } from "@/domain/rules/enroll-decline"
import type { FormLang, FormParentInput } from "@/domain/types"

// Parent page: "not OK with this invoice" — send the Enroll Form back with chip reasons + an optional note.
// Shows up in the family's Inbox thread at once, and as "ตรวจคำตอบ" on the form card.
export async function POST(req: Request) {
  let body: { token?: string; lineUserId?: string; lineName?: string; parents?: FormParentInput[]; lang?: FormLang; invoiceId?: string; invoiceIds?: string[]; reasons?: string[]; note?: string }
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 }) }
  const known = new Set(ENROLL_DECLINE_REASONS.map((r) => r.id))
  const reasons = (Array.isArray(body.reasons) ? body.reasons : []).filter((x): x is string => typeof x === "string" && known.has(x))
  const declined = { reasons, note: body.note?.trim().slice(0, 500) || undefined }
  if (!body.token || !canDecline(declined)) return NextResponse.json({ ok: false, error: "เลือกเหตุผลก่อน" }, { status: 400 })
  const r = await declineEnroll(body.token, {
    lineUserId: body.lineUserId, lineName: body.lineName, lang: body.lang ?? "th", parents: Array.isArray(body.parents) ? body.parents : [],
    invoiceId: body.invoiceId, invoiceIds: Array.isArray(body.invoiceIds) ? body.invoiceIds.filter((x) => typeof x === "string") : undefined, declined,
  })
  if (!r.ok) return NextResponse.json(r)
  if (body.lineUserId) await recordInboundMessage(body.lineUserId, body.lineName ?? null, `↩️ ผู้ปกครองไม่โอเคกับใบแจ้งหนี้: ${declineSummary(declined)}`).catch(() => undefined)
  return NextResponse.json({ ok: true, id: r.submission.id })
}
