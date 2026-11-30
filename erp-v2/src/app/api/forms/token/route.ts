import { NextResponse } from "next/server"
import { checkToken, createToken, peekToken } from "@/server/form-store"
import { claimSend } from "@/server/form-gate"
import type { Brand, FormLang, FormToken, FormPrefill, FormSubjectOffer, FormType } from "@/domain/types"

// Staff side: mint a one-time link for a lead, carrying the offered slots the admin picked
// ("ส่งฟอร์ม" flow in LeadSheet / Inbox).
export async function POST(req: Request) {
  let body: { type?: FormType; leadId?: string; branchId?: string; conversationId?: string | null; offers?: FormSubjectOffer[]; grades?: string[]; branchName?: string; provinceCode?: string; brand?: Brand; bus?: boolean; sources?: string[]; lang?: FormLang; prefill?: FormPrefill; subjectNames?: FormToken["subjectNames"]; visit?: FormToken["visit"] }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 })
  }
  if (!body.type || !body.leadId || !body.branchId || !body.offers?.length) return NextResponse.json({ ok: false, error: "missing fields" }, { status: 400 })
  // owner 2026-11-25: one live link per lead / chat
  const claim = await claimSend({ leadId: body.leadId, conversationId: body.conversationId }, body.type)
  if (!claim.ok) return NextResponse.json(claim)
  const token = await createToken({
    type: body.type, leadId: body.leadId, branchId: body.branchId,
    conversationId: body.conversationId ?? null, offers: body.offers, grades: body.grades ?? [],
    branchName: body.branchName, provinceCode: body.provinceCode, brand: body.brand, bus: body.bus, sources: body.sources, lang: body.lang, prefill: body.prefill, subjectNames: body.subjectNames, visit: body.visit,
  })
  return NextResponse.json({ ok: true, token })
}

// LIFF page side: look up what a token is for + its offered slots before rendering the form.
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token")
  if (!token) return NextResponse.json({ ok: false, error: "missing token" }, { status: 400 })
  // owner 2026-11-20: staff "Preview Form" — what was offered, even once the link is used / expired (read only)
  if (new URL(req.url).searchParams.get("peek") === "1") {
    const t = await peekToken(token)
    if (!t) return NextResponse.json({ ok: false, error: "ลิงก์นี้ไม่ถูกต้อง" })
    return NextResponse.json({ ok: true, type: t.type, offers: t.offers, grades: t.grades, branchName: t.branchName, provinceCode: t.provinceCode, bus: t.bus, used: t.used, brand: t.brand, sources: t.sources, subjectNames: t.subjectNames, lang: t.lang })
  }
  const check = await checkToken(token)
  if (!check.ok) return NextResponse.json(check)
  const t = check.token
  return NextResponse.json({ ok: true, type: t.type, offers: t.offers, grades: t.grades, branchName: t.branchName, provinceCode: t.provinceCode, brand: t.brand ?? "nockacademy", bus: t.bus, sources: t.sources, lang: t.lang ?? "th", subjectNames: t.subjectNames ?? {}, prefill: t.prefill ?? null, visit: t.visit ?? (t.type === "trial" ? "separate" : "same") })
}
