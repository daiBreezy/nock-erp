"use client"

// Shared orchestration for the Test/Trial form flow — the only place that calls the forms/LINE
// API routes, so LeadSheet and Inbox never duplicate this logic (CLAUDE.md rule #1: business
// logic lives in one place, not copy-pasted across components).

import { customFormMessage, formLinkMessage, holidayMessage, notice, surveyMessage, nameArg } from "@/domain/rules/messages"
import * as FB from "@/domain/rules/form-builder"
import { buildCatalog } from "@/domain/rules/catalog"
import { addDays } from "@/domain/dates"
import { branchHasBus } from "@/domain/rules/settings"
import { enrollTimeBands } from "@/domain/rules/enroll-slots"
import { familyThai } from "@/domain/rules/people"
import { formEnabled } from "@/domain/rules/forms"
import * as Bill from "@/domain/rules/billing"
import * as Doc from "@/domain/rules/documents"
import { notAnswered, surveyRecipients, surveyWindow } from "@/domain/rules/survey"
import type { InvoicePaperData } from "@/domain/types"
import type { CatalogToken, CustomFormToken, FormDef, Brand, EnrollSubmission, EnrollToken, ExitResponse, ExitToken, SurveyCampaign, SurveyToken, FormLang, FormOfferSlot, FormPrefill, FormSubjectOffer, FormSubmission, FormToken, FormType, ID, Result, EnrollClassOffer, EnrollInvoiceSnap, EnrollPlan } from "@/domain/types"
import { report } from "@/lib/feedback"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  return res.json() as Promise<T>
}

/** which brand a branch belongs to — picks the language of every parent message (Liclass: Japanese + English, NockAcademy: Thai + English) */
const brandOfBranch = (branchId: ID | undefined): Brand | undefined => useStore.getState().branches.find((b) => b.id === branchId)?.brand

export async function sendTestTrialForm(input: {
  leadId: ID; branchId: ID; conversationId: ID; lineUserId: string; type: FormType; offers: FormSubjectOffer[]; grades: string[]
  branchName?: string; brand?: Brand; lang?: FormLang; prefill?: FormPrefill; subjectNames?: FormToken["subjectNames"]; visit?: FormToken["visit"]
}): Promise<Result> {
  const tokenRes = await postJson<{ ok: boolean; token?: FormToken; error?: string }>("/api/forms/token", {
    type: input.type, leadId: input.leadId, branchId: input.branchId,
    conversationId: input.conversationId, offers: input.offers, grades: input.grades,
    branchName: input.branchName, brand: input.brand, bus: branchHasBus(useStore.getState().branches.find((b) => b.id === input.branchId)), sources: useStore.getState().branches.find((b) => b.id === input.branchId)?.sourceOptions?.filter(Boolean), lang: input.lang, prefill: input.prefill, subjectNames: input.subjectNames, visit: input.visit,
  })
  if (!tokenRes.ok || !tokenRes.token) return { ok: false, error: tokenRes.error ?? "สร้างลิงก์ไม่สำเร็จ" }

  const liffId = process.env.NEXT_PUBLIC_LIFF_ID
  if (!liffId) return { ok: false, error: "ยังไม่ได้ตั้งค่า NEXT_PUBLIC_LIFF_ID ใน .env.local" }

  const url = `https://liff.line.me/${liffId}?token=${tokenRes.token.token}`
  const text = formLinkMessage(input.brand ?? brandOfBranch(input.branchId), input.type, input.offers.map((o) => o.subject), url)

  const sendRes = await postJson<{ ok: boolean; error?: string }>("/api/line/send", {
    conversationId: input.conversationId, text,
    kind: "form_request",
    meta: { formKind: "form_request", token: tokenRes.token.token, type: input.type, subjects: input.offers.map((o) => o.subject) },
  })
  if (!sendRes.ok) return { ok: false, error: sendRes.error ?? "ส่งลิงก์ไม่สำเร็จ" }
  return { ok: true, value: undefined }
}

/** Books this one child's chosen slot(s) as a real Session (or joins an existing class) first — only
 *  marks the submission "approved" server-side if that actually succeeds, so a failed booking never
 *  shows as a false "approved" status. A child's own multiple same-day/same-time subject picks were
 *  already merged into one shared 2-hour room block by `submitForm` — no cross-submission grouping is
 *  needed here since each `FormSubmission` row is already one whole child (see `groupId` for how staff
 *  can tell "these children arrived together" without approval being forced to happen together too). */
/** owner 2026-12-15: the text the admin reviewed in the Confirm step — pushed to the parent's chat AFTER the booking succeeded (a failed booking never tells the parent
 *  anything); `send: false` = only record it (a sibling covered by the same message, or a parent with no LINE). Copied to the clipboard if LINE refuses, so nothing is lost. */
export type DecisionNotice = { text: string; sentBy: string; send?: boolean }
async function deliverNotice(sub: FormSubmission, n: DecisionNotice): Promise<NonNullable<FormSubmission["notice"]>> {
  let delivered = n.send === false
  if (n.send !== false && sub.conversationId) {
    const r = await postToChat(sub.conversationId, n.text)
    delivered = r.ok
    if (!r.ok) { try { await navigator.clipboard.writeText(n.text) } catch { /* clipboard may be blocked */ } report({ ok: false, error: `${r.error} — ${tx("คัดลอกข้อความไว้ให้แล้ว วางส่งในแชทเองได้")}` }, "") }
  }
  return { text: n.text, sentBy: n.sentBy, sentAt: new Date().toISOString(), delivered }
}
export async function approveSubmission(sub: FormSubmission, opts?: { applyChanges?: boolean; newFamily?: boolean; referredByFamilyId?: ID; retrialReason?: string; notice?: DecisionNotice }): Promise<Result<{ sessionId: ID; studentId: ID; leadId: ID; createdLead: boolean }>> {
  // a form sent from a chat that has no Lead (owner 2026-11-18): the answers already hold everything — make the Lead, then approve as usual
  const store = useStore.getState()
  const createdLead = !store.leads.some((l) => l.id === sub.primaryLeadId)
  if (createdLead) {
    const made = store.createLeadFromSubmission(sub)
    if (!made.ok) return made
  }
  const r = useStore.getState().approveTestTrialSubmission(sub, opts)
  if (!r.ok) return r
  // owner 2026-11-19: the admin matched who told them about us — the family remembers it; the teachers' point comes once they pay
  if (opts?.referredByFamilyId) {
    const fid = useStore.getState().students.find((x) => x.id === r.value.studentId)?.familyId
    if (fid) useStore.getState().setFamilyReferrer(fid, opts.referredByFamilyId)
  }
  const notice = opts?.notice ? await deliverNotice(sub, opts.notice) : undefined
  await postJson("/api/forms/review", { id: sub.id, status: "approved", sessionId: r.value.sessionId, studentId: r.value.studentId, notice })
  return { ok: true, value: { ...r.value, createdLead } }
}

/** declining a form — `createLead` keeps what the parent filled in as a Lead first (owner 2026-11-18) */
export async function rejectSubmission(sub: FormSubmission, opts?: { createLead?: boolean; notice?: DecisionNotice }): Promise<Result> {
  if (opts?.createLead) {
    const made = useStore.getState().createLeadFromSubmission(sub)
    if (!made.ok) return made
  }
  const notice = opts?.notice ? await deliverNotice(sub, opts.notice) : undefined
  await postJson("/api/forms/review", { id: sub.id, status: "rejected", notice })
  return { ok: true, value: undefined }
}

/** Admin correction — free to pick any subject/slot for one of this child's picks, not constrained to
 *  the token's original offers. */
export async function editSubmissionSlot(sub: FormSubmission, pickIndex: number, subject: string, slot: FormOfferSlot): Promise<Result> {
  const r = await postJson<{ ok: boolean; error?: string }>("/api/forms/edit", { id: sub.id, pickIndex, subject, slot })
  if (!r.ok) return { ok: false, error: r.error ?? "แก้ไขไม่สำเร็จ" }
  return { ok: true, value: undefined }
}

/** Admin correction of the answers the parent typed (owner 2026-11-20) — a field sent as null is cleared */
export async function editSubmissionAnswers(sub: FormSubmission, answers: Record<string, unknown>): Promise<Result> {
  const r = await postJson<{ ok: boolean; error?: string }>("/api/forms/edit", { id: sub.id, answers })
  if (!r.ok) return { ok: false, error: r.error ?? "แก้ไขไม่สำเร็จ" }
  return { ok: true, value: undefined }
}

/**
 * Exit form (owner 2026-10-05): mint the one-time link, then push it in the family's LINE chat when they have one.
 * Without LINE the admin copies the link (the page works in any browser — the token is all it needs).
 */
export async function sendExitForm(input: Omit<ExitToken, "token" | "kind" | "createdAt" | "expiresAt" | "used">): Promise<Result<{ token: string; url: string; sent: boolean }>> {
  const res = await postJson<{ ok: boolean; token?: ExitToken; error?: string }>("/api/parent-forms/token", input)
  if (!res.ok || !res.token) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID
  const isLine = !!input.conversationId?.startsWith("line_")
  const url = isLine && liffId ? `https://liff.line.me/${liffId}?token=${res.token.token}` : `${window.location.origin}/liff/exit?token=${res.token.token}`
  if (!isLine) return { ok: true, value: { token: res.token.token, url, sent: false } }
  const names = input.students.map((s) => s.nickname).join(", ")
  const sent = await postJson<{ ok: boolean; error?: string }>("/api/line/send", {
    conversationId: input.conversationId, text: notice(input.brand, "exitForm", nameArg(names), url),
  })
  if (!sent.ok) return { ok: false, error: sent.error ?? "ส่งทาง LINE ไม่สำเร็จ — คัดลอกลิงก์ส่งเองได้" }
  return { ok: true, value: { token: res.token.token, url, sent: true } }
}

export async function fetchExitResponse(token: string): Promise<ExitResponse | null> {
  const r = await fetch(`/api/parent-forms/responses?token=${encodeURIComponent(token)}`).then((x) => x.json()).catch(() => null)
  return r?.responses?.[0] ?? null
}

/** What the enroll-now form shows for a branch: its grades, subjects and active courses with today's prices. */
export function enrollSnapshot(branchId: ID) {
  const s = useStore.getState()
  const branch = s.branches.find((b) => b.id === branchId)!
  const courses = s.courses.filter((c) => c.branchId === branchId && c.active && (!c.to || c.to >= new Date().toISOString().slice(0, 10)))
  return {
    branchId, branchName: branch.name, provinceCode: branch.province, brand: branch.brand, bus: branchHasBus(branch), sources: branch.sourceOptions?.length ? branch.sourceOptions : undefined, lang: s.system.preferences.language, grades: branch.grades, subjects: branch.subjects, subjectNames: s.system.subjectNames, timeBands: enrollTimeBands(branch, s.classes),
    courses: courses.map((c) => ({ id: c.id, name: c.name, subjects: c.subjects, grades: c.grades, unit: c.unit, duration: c.duration, price: c.price + c.courseFee })),
  }
}

const enrollUrl = (token: string) => {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID
  return liffId ? `https://liff.line.me/${liffId}?token=${token}` : `${window.location.origin}/liff/form?token=${token}`
}

/** The branch's reusable link for the LINE Rich Menu — refreshing keeps the same token (the menu never breaks). */
export async function publishEnrollLink(branchId: ID, existingToken?: string): Promise<Result<{ token: string; url: string }>> {
  const res = await postJson<{ ok: boolean; token?: EnrollToken; error?: string }>("/api/parent-forms/enroll", { ...enrollSnapshot(branchId), reusable: true, token: existingToken, conversationId: null })
  if (!res.ok || !res.token) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  return { ok: true, value: { token: res.token.token, url: enrollUrl(res.token.token) } }
}

/** A one-time enroll link for one lead — pushed in their LINE chat when linked, else returned to copy. */
/** owner 2026-12-08: a branch can switch a base form template off (Settings › Branch › Forms) — nothing of that kind may be sent from it */
function formOffError(branchId: ID, key: string, name: string): Result<never> | null {
  const b = useStore.getState().branches.find((x) => x.id === branchId)
  return b && !formEnabled(b, key) ? { ok: false, error: `สาขา ${b.name} ปิดฟอร์ม ${name} ไว้ (ตั้งค่า › สาขา › ฟอร์ม)` } : null
}

export async function sendEnrollForm(lead: { id: ID; branchId: ID; name: string; phone: string; childGrade: string; lineUserId?: string }): Promise<Result<{ url: string; sent: boolean }>> {
  const off = formOffError(lead.branchId, "enroll", "Enroll"); if (off) return off
  const prefill: FormPrefill = { parents: lead.phone ? [{ name: lead.name, phone: lead.phone, primary: true }] : [], students: [{ name: "", grade: lead.childGrade }] }
  const conversationId = lead.lineUserId ? `line_${lead.lineUserId}` : null
  const res = await postJson<{ ok: boolean; token?: EnrollToken; error?: string }>("/api/parent-forms/enroll", { ...enrollSnapshot(lead.branchId), reusable: false, leadId: lead.id, conversationId, prefill })
  if (!res.ok || !res.token) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  const url = enrollUrl(res.token.token)
  if (!conversationId) return { ok: true, value: { url, sent: false } }
  const sent = await postJson<{ ok: boolean; error?: string }>("/api/line/send", { conversationId, text: notice(brandOfBranch(lead.branchId), "enrollGeneral", url) })
  if (!sent.ok) return { ok: false, error: sent.error ?? "ส่งทาง LINE ไม่สำเร็จ" }
  return { ok: true, value: { url, sent: true } }
}

export async function fetchEnrollSubmissions(): Promise<EnrollSubmission[]> {
  const r = await fetch("/api/parent-forms/enroll-submissions").then((x) => x.json()).catch(() => null)
  return r?.submissions ?? []
}

export async function markEnrollReviewed(id: ID, status: "approved" | "rejected", createdStudentIds?: ID[]) {
  await postJson("/api/parent-forms/enroll-submissions", { id, status, createdStudentIds })
}

const surveyUrl = (token: string) => {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID
  return liffId ? `https://liff.line.me/${liffId}?token=${token}` : `${window.location.origin}/liff/survey?token=${token}`
}
const surveyText = (url: string, brand?: Brand, remind = false) => surveyMessage(brand, url, remind)

/**
 * Yearly parent survey (owner 2026-10-05): one link per family with a child studying today, pushed in LINE where the
 * family has a chat. Dev: run this automatically on the window's first day; the prototype sends it from Settings.
 */
export async function sendYearlySurvey(year: number, from: string, to: string): Promise<Result<{ campaignId: ID; sent: number; lineSent: number }>> {
  const s = useStore.getState()
  const today = new Date().toISOString().slice(0, 10)
  const recips = surveyRecipients(s.families, s.students, s.entitlements, today)
  if (!recips.length) return { ok: false, error: "ยังไม่มีครอบครัวที่มีลูกเรียนอยู่" }
  const campaignId = `sv_${year}`
  const expiresAt = new Date(`${addDays(to, 7)}T23:59:59`).toISOString()
  const inputs = recips.map(({ family, kids }) => {
    const branch = s.branches.find((b) => b.id === kids[0].branchId)!
    const conv = s.conversations.find((c) => c.familyId === family.id)
    return {
      campaignId, year, familyId: family.id, familyName: familyThai(family.name), branchId: branch.id, branchName: branch.name, brand: branch.brand, lang: s.system.preferences.language,
      usesBus: kids.some((k) => k.usesBus), conversationId: conv?.id ?? null, expiresAt,
      children: kids.map((k) => {
        const mine = s.classes.filter((c) => c.studentIds.includes(k.id))
        const ids = [...new Set(mine.filter((c) => c.teacherId).map((c) => c.teacherId!))]
        // the real form's Q1 (subjects) — filled in from the classes, not asked
        return { id: k.id, nickname: k.nickname, grade: k.grade, teacherIds: ids, teacherNames: ids.map((t) => s.staff.find((x) => x.id === t)?.nickname ?? ""), subjects: [...new Set(mine.flatMap((c) => c.subjects?.length ? c.subjects : [c.subject]))] }
      }),
    }
  })
  const res = await postJson<{ ok: boolean; tokens?: SurveyToken[]; error?: string }>("/api/parent-forms/survey", { tokens: inputs })
  if (!res.ok || !res.tokens) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  let lineSent = 0
  for (const t of res.tokens) {
    if (!t.conversationId?.startsWith("line_")) continue
    const r = await postJson<{ ok: boolean }>("/api/line/send", { conversationId: t.conversationId, text: surveyText(surveyUrl(t.token), t.brand) })
    if (r.ok) lineSent++
  }
  const rec = s.recordSurveySent({ id: campaignId, year, from, to, recipients: res.tokens.map((t) => ({ familyId: t.familyId, branchId: t.branchId, token: t.token, viaLine: !!t.conversationId?.startsWith("line_") })) })
  if (!rec.ok) return rec
  return { ok: true, value: { campaignId, sent: res.tokens.length, lineSent } }
}

/** One reminder, 7 days after sending, to families who haven't answered (same link). */
export async function remindSurvey(campaign: SurveyCampaign): Promise<Result<{ reminded: number }>> {
  const s = useStore.getState()
  const waiting = notAnswered(campaign, s.surveyResponses).filter((x) => x.viaLine)
  let n = 0
  for (const x of waiting) {
    const conv = s.conversations.find((c) => c.familyId === x.familyId && c.id.startsWith("line_"))
    if (!conv) continue
    const r = await postJson<{ ok: boolean }>("/api/line/send", { conversationId: conv.id, text: surveyText(surveyUrl(x.token), brandOfBranch(x.branchId), true) })
    if (r.ok) n++
  }
  s.markSurveyReminded(campaign.id)
  return { ok: true, value: { reminded: n } }
}

/** Pull answers from the form server into the ERP (new ones only — unhappy families notify their managers). */
export async function pullSurveyResponses() {
  const r = await fetch("/api/parent-forms/survey-responses").then((x) => x.json()).catch(() => null)
  if (r?.responses) useStore.getState().syncSurveyResponses(r.responses)
}

export const surveyLink = (token: string) => (typeof window === "undefined" ? "" : `${window.location.origin}/liff/survey?token=${token}`)

// ---------------- Inbox "+" menu and Broadcast (owner 2026-10-05) ----------------

/** One message into one chat: pushed in real LINE chats, added to the thread for the prototype's mock chats. */
export async function postToChat(conversationId: ID, text: string): Promise<Result> {
  if (conversationId.startsWith("line_")) {
    const r = await postJson<{ ok: boolean; error?: string }>("/api/line/send", { conversationId, text })
    return r.ok ? { ok: true, value: undefined } : { ok: false, error: r.error ?? "ส่งทาง LINE ไม่สำเร็จ" }
  }
  return useStore.getState().sendChatMessage(conversationId, text)
}

/** owner 2026-11-19: a copy of the invoice that travels with the enroll form — what the parent sees, pays and attaches the slip to.
 *  owner 2026-11-25: several ids = a family SET travelling as one (one link, set total, each line named after its child). */
export function enrollInvoiceSnapshot(ids: ID | ID[]): EnrollInvoiceSnap | null {
  const list = Array.isArray(ids) ? ids : [ids]
  const s = useStore.getState()
  const invs = list.map((id) => s.invoices.find((x) => x.id === id))
  if (!list.length || invs.some((i) => !i)) return null
  const first = invs[0]!
  const branch = s.branches.find((b) => b.id === first.branchId)
  if (!branch) return null
  const many = list.length > 1
  const items: EnrollInvoiceSnap["items"] = []
  let total = 0, owed = 0
  for (const inv of invs as NonNullable<(typeof invs)[number]>[]) {
    const t = Bill.invoiceTotals(inv, { branch, courses: s.courses, classes: s.classes, holidays: s.holidays })
    const stu = s.students.find((x) => x.id === inv.studentId)
    const tag = (n: string) => (many && stu ? `${stu.nickname} · ${n}` : n)
    const mine: EnrollInvoiceSnap["items"] = t.lines.map((l) => ({ name: tag(l.course?.name ?? "คอร์ส"), amount: l.amount + l.courseFee - l.promotion }))
    for (const a of inv.advance) mine.push({ name: tag(a.name), amount: a.amount })
    if (t.bus + t.busExtra > 0) mine.push({ name: tag("ค่ารถรับส่ง"), amount: t.bus + t.busExtra, kind: "bus" as const })
    if (t.book > 0) mine.push({ name: tag("ค่าหนังสือ"), amount: t.book, kind: "book" as const })
    if (t.concession) mine.push({ name: tag("ส่วนลด"), amount: -Math.abs(t.concession), kind: "discount" as const })
    if (t.credit) mine.push({ name: tag("เครดิตคอร์ส"), amount: -Math.abs(t.credit), kind: "credit" as const })
    if (t.rounding) mine.push({ name: tag("ปัดเศษ"), amount: t.rounding, kind: "rounding" as const })
    const gap = t.total - mine.reduce((a, x) => a + x.amount, 0) // never show a list that doesn't add up to the total
    if (gap) mine.push({ name: tag("อื่นๆ"), amount: gap, kind: "other" as const })
    // a fixed-kind line of a set loses its translation (the name carries the child) — keep `kind` only for a single invoice
    items.push(...(many ? mine.map((x) => ({ name: x.name, amount: x.amount })) : mine))
    total += t.total
    owed += Bill.owedOn(inv, t.total)
  }
  const nick = (id: ID) => s.students.find((x) => x.id === id)?.nickname ?? ""
  const bank = first.bankSnapshot ?? branch.bankAccount
  // the real paper of every invoice, same data the ERP prints (PrintDocument)
  const papers: InvoicePaperData[] = (invs as NonNullable<(typeof invs)[number]>[]).flatMap((inv) => {
    const b = s.branches.find((x) => x.id === inv.branchId)
    const stu = s.students.find((x) => x.id === inv.studentId)
    if (!b || !stu) return []
    const fam = s.families.find((f) => f.id === stu.familyId)
    const t = Bill.invoiceTotals(inv, { branch: b, courses: s.courses, classes: s.classes, holidays: s.holidays })
    const { date, dueBy } = Doc.invoiceDates(inv)
    return [{
      lang: Doc.docLang(b.brand), company: s.system.company, number: inv.number ?? "DRAFT", date, dueBy, customer: Doc.customerOf(stu, fam), items: Doc.invoiceItems(inv, t, b), total: t.total,
      bank: inv.bankSnapshot ?? b.bankAccount, lineUrl: b.lineOa?.addFriendUrl,
      memo: Doc.invoiceMemo(inv, { brandMemo: s.system.invoiceMemos[b.brand], branch: b, courses: s.courses, classes: s.classes }).memo,
      signer: Doc.signatureName(inv.createdBy, s.staff), authorizer: Doc.signatureName(inv.approvedBy, s.staff),
    }]
  })
  return { invoiceId: first.id, invoiceIds: many ? list : undefined, number: invs.map((i) => i!.number ?? "").join(" · "),
    status: invs.some((i) => i!.status === "void") ? "void" : invs.every((i) => i!.status === "paid") ? "paid" : "open",
    studentNickname: invs.map((i) => nick(i!.studentId)).filter(Boolean).join(" + "), items, total, owed,
    bank: { bank: bank.bank, name: bank.name, number: bank.number }, promptPayId: bank.promptPayId, qrImage: bank.qrImage, papers: papers.length ? papers : undefined }
}

/** the invoice was voided / paid → the enroll links carrying it say so (the parent can't pay a dead invoice) */
export async function syncEnrollInvoice(invoiceId: ID, status: "void" | "paid" | "open", allPaid?: boolean) {
  await postJson("/api/parent-forms/enroll-invoice", { invoiceId, status, allPaid }).catch(() => undefined)
}

/** Enroll form for any chat — a lead's or an existing family's (a sibling) — prefilled with what we know. */
export async function sendEnrollToChat(conversationId: ID, classOffers?: EnrollClassOffer[], plan?: EnrollPlan, invoiceId?: ID | ID[]): Promise<Result<{ url: string }>> {
  const s = useStore.getState()
  const conv = s.conversations.find((c) => c.id === conversationId)
  if (!conv) return { ok: false, error: "ไม่พบบทสนทนานี้" }
  const off = formOffError(conv.branchId, "enroll", "Enroll"); if (off) return off
  const lead = conv.leadId ? s.leads.find((l) => l.id === conv.leadId) : undefined
  const fam = conv.familyId ? s.families.find((f) => f.id === conv.familyId) : undefined
  const invoice = invoiceId && (!Array.isArray(invoiceId) || invoiceId.length) ? enrollInvoiceSnapshot(invoiceId) ?? undefined : undefined
  if (invoiceId && (!Array.isArray(invoiceId) || invoiceId.length) && !invoice) return { ok: false, error: "ไม่พบใบแจ้งหนี้" }
  const prefill: FormPrefill = lead
    ? { parents: lead.phone ? [{ name: lead.name, phone: lead.phone, primary: true }] : [], students: [{ name: "", grade: lead.childGrade }] }
    : { parents: (fam?.parents ?? []).map((p) => ({ name: p.name, phone: p.phone, primary: !!p.primary })), students: [{ name: "", grade: "" }] }
  const res = await postJson<{ ok: boolean; token?: EnrollToken; error?: string }>("/api/parent-forms/enroll", { ...enrollSnapshot(conv.branchId), reusable: false, leadId: lead?.id, conversationId: conv.id.startsWith("line_") ? conv.id : null, prefill, classOffers, plan, invoice })
  if (!res.ok || !res.token) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  const url = enrollUrl(res.token.token)
  // owner 2026-10-15: with class offers the parent just picks the classes that suit them
  const sent = await postToChat(conv.id, invoice ? notice(brandOfBranch(conv.branchId), "enrollInvoice", url, invoice.number)
    : classOffers?.length
    ? notice(brandOfBranch(conv.branchId), "enrollPick", url)
    : classOffers ? notice(brandOfBranch(conv.branchId), "enrollPlan", url)
    : notice(brandOfBranch(conv.branchId), "enrollGeneral", url))
  if (!sent.ok) return sent
  // owner 2026-11-26: remember it — the family's "ฟอร์มทั้งหมด" and the overview snapshot follow this form until it is done
  const invIds = invoiceId ? (Array.isArray(invoiceId) ? invoiceId : [invoiceId]) : []
  const stuOfLead = lead ? s.students.find((x) => x.id === lead.convertedStudentId || x.id === lead.trialStudentId) : undefined
  const familyId = fam?.id ?? stuOfLead?.familyId
  if (familyId) s.logFormSend({ kind: "enroll", familyId, studentIds: [...new Set(invIds.map((id) => s.invoices.find((x) => x.id === id)?.studentId).filter(Boolean) as ID[])], token: res.token.token, title: "ใบสมัครเรียน", invoiceIds: invIds.length ? invIds : undefined })
  return { ok: true, value: { url } }
}

/** This year's survey link for one family — only once the year's round has been sent (Broadcast / Settings). */
export async function sendSurveyToChat(conversationId: ID): Promise<Result> {
  const s = useStore.getState()
  const conv = s.conversations.find((c) => c.id === conversationId)
  if (!conv?.familyId) return { ok: false, error: "แบบสอบถามส่งให้ครอบครัวที่เป็นลูกค้า — ผูกแชทนี้กับครอบครัวก่อน" }
  const off = formOffError(conv.branchId, "survey", "NPS"); if (off) return off
  const year = new Date().getFullYear()
  const camp = s.surveyCampaigns.find((c) => c.year === year)
  if (!camp) return { ok: false, error: `ยังไม่ได้เปิดรอบแบบสอบถามปี ${year + 543} — ส่งครั้งแรกด้วย Broadcast` }
  const rec = camp.recipients.find((r) => r.familyId === conv.familyId)
  if (!rec) return { ok: false, error: "ครอบครัวนี้ไม่ได้อยู่ในรอบนี้ (ตอนส่งไม่มีลูกที่เรียนอยู่)" }
  if (s.surveyResponses.some((r) => r.campaignId === camp.id && r.familyId === conv.familyId)) return { ok: false, error: "ครอบครัวนี้ตอบแบบสอบถามปีนี้แล้ว" }
  return postToChat(conv.id, surveyText(surveyUrl(rec.token)))
}

/** Broadcast a text to many chats at once — one send per chat, real LINE chats pushed one by one. */
export async function broadcastText(conversationIds: ID[], text: string): Promise<Result<{ sent: number; failed: number }>> {
  if (!text.trim()) return { ok: false, error: "พิมพ์ข้อความก่อน" }
  if (!conversationIds.length) return { ok: false, error: "ไม่มีแชทในกลุ่มที่เลือก" }
  let sent = 0, failed = 0
  for (const id of conversationIds) {
    if ((await postToChat(id, text)).ok) sent++
    else failed++
  }
  return { ok: true, value: { sent, failed } }
}

/** like broadcastText, but each chat gets its own text (per-brand language) */
export async function broadcastTexts(items: { id: ID; text: string }[]): Promise<Result<{ sent: number; failed: number }>> {
  if (!items.length) return { ok: false, error: "ไม่มีแชทในกลุ่มที่เลือก" }
  let sent = 0, failed = 0
  for (const it of items) { if ((await postToChat(it.id, it.text)).ok) sent++; else failed++ }
  return { ok: true, value: { sent, failed } }
}

/** The chat of each family whose children are in these sessions — real LINE chat first, else the demo chat. */
export function familyChatsOf(sessions: { studentIds: ID[] }[]): ID[] {
  const s = useStore.getState()
  const fams = new Set(sessions.flatMap((x) => x.studentIds).map((id) => s.students.find((st) => st.id === id)?.familyId).filter((f): f is ID => !!f))
  return [...fams].map((f) => {
    const convs = s.conversations.filter((c) => c.familyId === f)
    return (convs.find((c) => c.id.startsWith("line_")) ?? convs[0])?.id
  }).filter((c): c is ID => !!c)
}

/** A10 (owner 2026-10-09): the admin decides whether parents hear about a new holiday — default message to edit. */
export function holidayParentText(brand: Brand | undefined, name: string, date: string, cancelled: boolean) {
  return holidayMessage(brand, name, date, cancelled)
}

/** Broadcast the yearly survey: opens this year's round (one link per family) — mock chats get the link in the thread too. */
export async function broadcastSurvey(): Promise<Result<{ sent: number; lineSent: number }>> {
  const s = useStore.getState()
  const year = new Date().getFullYear()
  const win = surveyWindow(s.system, year)
  const today = new Date().toISOString().slice(0, 10)
  const r = await sendYearlySurvey(year, today < win.from ? today : win.from, win.to < today ? addDays(today, 30) : win.to)
  if (!r.ok) return r
  const camp = useStore.getState().surveyCampaigns.find((c) => c.year === year)
  for (const rec of camp?.recipients ?? []) {
    const conv = useStore.getState().conversations.find((c) => c.familyId === rec.familyId && !c.id.startsWith("line_"))
    if (conv) useStore.getState().sendChatMessage(conv.id, surveyText(surveyUrl(rec.token), brandOfBranch(rec.branchId)))
  }
  return { ok: true, value: { sent: r.value.sent, lineSent: r.value.lineSent } }
}

/** form builder (owner 2026-10-22): a one-time link to a company-made form for a family — the link carries a copy of the form */
async function customFormLink(form: FormDef, family: { id: ID; branchId: ID; conversationId?: ID | null }, offers?: Record<ID, string[]>): Promise<Result<{ url: string; text: string; token: string }>> {
  // round 2 (owner 2026-10-22): choices from the branch / the admin's offer, and the family's data filled in
  const s = useStore.getState()
  const branch = s.branches.find((b) => b.id === family.branchId)
  const fam = s.families.find((f) => f.id === family.id)
  const kids = s.students.filter((x) => x.familyId === family.id && !x.archived)
  const missing = FB.offerFields(form).find((x) => !offers?.[x.id]?.length)
  if (missing) return { ok: false, error: `เลือกตัวเลือกให้ “${missing.label}” ก่อนส่ง` }
  const sent = FB.resolveSources({ id: form.id, name: form.name, description: form.description, review: form.review, fields: form.fields.filter((x) => !x.hidden) }, { subjects: branch?.subjects ?? [], grades: branch?.grades ?? [], offers })
  const res = await postJson<{ ok: boolean; token?: CustomFormToken; error?: string }>("/api/parent-forms/custom-token", {
    formId: form.id, form: sent, prefill: fam ? FB.prefillFor(sent, fam, kids) : undefined,
    familyId: family.id, branchId: family.branchId, conversationId: family.conversationId ?? undefined,
  })
  if (!res.ok || !res.token) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID
  const url = family.conversationId?.startsWith("line_") && liffId ? `https://liff.line.me/${liffId}?token=${res.token.token}` : `${window.location.origin}/liff/custom?token=${res.token.token}`
  return { ok: true, value: { url, text: customFormMessage(branch?.brand, form.name, url), token: res.token.token } }
}

/** from the family panel: through LINE when the family has a LINE chat, otherwise just the link (copy and send it yourself) */
export async function sendCustomForm(form: FormDef, family: { id: ID; branchId: ID; conversationId?: ID | null }, offers?: Record<ID, string[]>): Promise<Result<{ url: string; sent: boolean }>> {
  const link = await customFormLink(form, family, offers)
  if (!link.ok) return link
  useStore.getState().logFormSend({ kind: "custom", familyId: family.id, studentIds: [], token: link.value.token, title: form.name, formId: form.id })
  if (!family.conversationId?.startsWith("line_")) return { ok: true, value: { url: link.value.url, sent: false } }
  const sent = await postToChat(family.conversationId, link.value.text)
  if (!sent.ok) return { ok: false, error: sent.error ?? "ส่งทาง LINE ไม่สำเร็จ — คัดลอกลิงก์ส่งเองได้" }
  return { ok: true, value: { url: link.value.url, sent: true } }
}

/** from Inbox › + › ฟอร์ม (owner 2026-10-22): post the link into this chat — the chat must belong to a family */
export async function sendCustomFormToChat(conversationId: ID, form: FormDef, offers?: Record<ID, string[]>): Promise<Result> {
  const s = useStore.getState()
  const conv = s.conversations.find((c) => c.id === conversationId)
  if (!conv?.familyId) return { ok: false, error: "ฟอร์มส่งให้ครอบครัว — ผูกแชทนี้กับครอบครัวก่อน" }
  const branchId = s.students.find((x) => x.familyId === conv.familyId)?.branchId ?? conv.branchId ?? s.branchId
  const link = await customFormLink(form, { id: conv.familyId, branchId, conversationId }, offers)
  if (!link.ok) return link
  const posted = await postToChat(conversationId, link.value.text)
  if (posted.ok) s.logFormSend({ kind: "custom", familyId: conv.familyId, studentIds: [], token: link.value.token, title: form.name, formId: form.id })
  return posted
}

export async function pullCustomFormResponses() {
  const r = await fetch("/api/parent-forms/custom-responses").then((x) => x.json()).catch(() => null)
  if (r?.responses) useStore.getState().syncFormResponses(r.responses)
}

// ---------- course catalog (owner 2026-10-22) ----------

/** the branch's courses + classes as the parent's catalog shows them (a snapshot — refreshed on every send) */
export function catalogSnapshot(branchId: ID) {
  const s = useStore.getState()
  const branch = s.branches.find((b) => b.id === branchId)!
  const { courses, classes } = buildCatalog(s.courses, s.classes, branchId, new Date().toISOString().slice(0, 10), (id) => s.staff.find((x) => x.id === id)?.nickname ?? "")
  return { branchId, branchName: branch.name, provinceCode: branch.province, brand: branch.brand, lang: s.system.preferences.language, grades: branch.grades, subjects: branch.subjects, subjectNames: s.system.subjectNames, courses, classes }
}

const catalogUrl = (token: string) => {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID
  return liffId ? `https://liff.line.me/${liffId}?token=${token}` : `${window.location.origin}/liff/catalog?token=${token}`
}

/** create / refresh the branch's one catalog link (same link every time — it can sit on the Rich Menu) */
export async function publishCatalogLink(branchId: ID): Promise<Result<{ token: string; url: string }>> {
  const s = useStore.getState()
  const branch = s.branches.find((b) => b.id === branchId)
  const res = await postJson<{ ok: boolean; token?: CatalogToken; error?: string }>("/api/catalog", { ...catalogSnapshot(branchId), token: branch?.catalogLink?.token })
  if (!res.ok || !res.token) return { ok: false, error: res.error ?? "สร้างลิงก์ไม่สำเร็จ" }
  const url = catalogUrl(res.token.token)
  s.setCatalogLink(branchId, { token: res.token.token, url, updatedAt: res.token.updatedAt })
  return { ok: true, value: { token: res.token.token, url } }
}

/** Inbox › + › Catalog: refresh the branch's catalog and post its link into the chat */
export async function sendCatalogToChat(conversationId: ID): Promise<Result> {
  const s = useStore.getState()
  const conv = s.conversations.find((c) => c.id === conversationId)
  if (!conv) return { ok: false, error: "ไม่พบบทสนทนานี้" }
  const link = await publishCatalogLink(conv.branchId)
  if (!link.ok) return link
  return postToChat(conv.id, notice(brandOfBranch(conv.branchId), "catalog", link.value.url))
}

// ---------------- owner 2026-11-25: where a sent link stands · cancel it ----------------
export type LinkStateName = "waiting" | "answered" | "expired" | "cancelled"

export async function fetchTokenStates(tokens: string[]): Promise<Record<string, LinkStateName>> {
  if (!tokens.length) return {}
  const r = await postJson<{ ok: boolean; states?: Record<string, LinkStateName> }>("/api/forms/token-state", { tokens }).catch(() => null)
  return r?.states ?? {}
}

export async function revokeFormLink(token: string): Promise<Result> {
  const r = await postJson<{ ok: boolean; error?: string }>("/api/forms/revoke", { token })
  return r.ok ? { ok: true, value: undefined } : { ok: false, error: r.error ?? "ยกเลิกลิงก์ไม่สำเร็จ" }
}

/**
 * owner 2026-11-26 — the ONE send point for "Enroll Form + Invoice": the invoices are approved + numbered, the admin confirmed.
 * One link carries the form and the invoice (or the whole family set); the invoices then count as sent and the binding is used up.
 */
export async function sendEnrollWithInvoices(conversationId: ID, invoiceIds: ID[]): Promise<Result<{ url: string }>> {
  const s = useStore.getState()
  const invs = invoiceIds.map((id) => s.invoices.find((x) => x.id === id))
  if (!invs.length || invs.some((i) => !i)) return { ok: false, error: "ไม่พบใบแจ้งหนี้" }
  const notReady = invs.find((i) => !i!.number || (i!.status !== "approved" && i!.status !== "sent"))
  if (notReady) return { ok: false, error: "ใบแจ้งหนี้ยังไม่อนุมัติ / ยังไม่ออกเลข Official — ส่งไม่ได้" }
  const r = await sendEnrollToChat(conversationId, [], undefined, invoiceIds)
  if (!r.ok) return r
  s.markEnrollSent(invoiceIds)
  return r
}
