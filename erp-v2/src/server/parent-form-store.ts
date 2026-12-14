import { promises as fs } from "fs"
import path from "path"
import type { CatalogToken, CustomFormResponse, CustomFormToken, EnrollSubmission, EnrollToken, ExitAnswers, ExitResponse, ExitToken, SurveyAnswers, SurveyResponse, SurveyToken } from "@/domain/types"
import { DATA_DIR } from "./data-dir"
import { validateAnswers } from "@/domain/rules/form-builder"

// File-based store for parent forms that are not Test/Trial (owner 2026-10-05: exit form; the yearly survey next) —
// same reason as form-store.ts: the parent's page runs outside the ERP's localStorage, staff must see the answers.

const DATA_FILE = path.join(DATA_DIR, "parent-forms.json")

interface Store { tokens: ExitToken[]; responses: ExitResponse[] }

let queue: Promise<unknown> = Promise.resolve()

async function read(): Promise<Store> {
  try {
    const parsed = JSON.parse(await fs.readFile(DATA_FILE, "utf8")) as Store
    return { tokens: parsed.tokens ?? [], responses: parsed.responses ?? [] }
  } catch {
    return { tokens: [], responses: [] }
  }
}

function mutate<T>(fn: (s: Store) => T): Promise<T> {
  const result = queue.then(async () => {
    const s = await read()
    const v = fn(s)
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(DATA_FILE, JSON.stringify(s, null, 2), "utf8")
    return v
  })
  queue = result.catch(() => undefined)
  return result
}

/** "pf_" marks a parent-form token — the shared LIFF entry page sends these to /liff/exit */
const genToken = () => `pf_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

export function createExitToken(input: Omit<ExitToken, "token" | "kind" | "createdAt" | "expiresAt" | "used">): Promise<ExitToken> {
  return mutate((s) => {
    const now = new Date()
    const t: ExitToken = { ...input, token: genToken(), kind: "exit", createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 14 * 86_400_000).toISOString(), used: false }
    s.tokens.push(t)
    return t
  })
}

export async function checkExitToken(token: string): Promise<{ ok: true; token: ExitToken } | { ok: false; error: string }> {
  const s = await read()
  const t = s.tokens.find((x) => x.token === token)
  if (!t) return { ok: false, error: "invalid" }
  if (t.used) return { ok: false, error: "used" }
  if (new Date(t.expiresAt) < new Date()) return { ok: false, error: "expired" }
  return { ok: true, token: t }
}

export function submitExit(token: string, answers: ExitAnswers): Promise<{ ok: true; response: ExitResponse; token: ExitToken } | { ok: false; error: string }> {
  return mutate((s) => {
    const t = s.tokens.find((x) => x.token === token)
    if (!t) return { ok: false as const, error: "invalid" }
    if (t.used) return { ok: false as const, error: "used" }
    t.used = true
    const response: ExitResponse = { id: `ex_${Date.now().toString(36)}`, token, branchId: t.branchId, studentIds: t.students.map((x) => x.id), answers, submittedAt: new Date().toISOString() }
    s.responses.push(response)
    return { ok: true as const, response, token: t }
  })
}

export async function listExitResponses(token?: string) {
  const s = await read()
  return token ? s.responses.filter((r) => r.token === token) : s.responses
}

// ---------- enroll-now (owner 2026-10-05) ----------

interface EnrollStore { tokens: EnrollToken[]; submissions: EnrollSubmission[] }
const ENROLL_FILE = path.join(DATA_DIR, "enroll-forms.json")
let enrollQueue: Promise<unknown> = Promise.resolve()

async function readEnroll(): Promise<EnrollStore> {
  try {
    const parsed = JSON.parse(await fs.readFile(ENROLL_FILE, "utf8")) as EnrollStore
    return { tokens: parsed.tokens ?? [], submissions: parsed.submissions ?? [] }
  } catch {
    return { tokens: [], submissions: [] }
  }
}

function mutateEnroll<T>(fn: (s: EnrollStore) => T): Promise<T> {
  const result = enrollQueue.then(async () => {
    const s = await readEnroll()
    const v = fn(s)
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(ENROLL_FILE, JSON.stringify(s, null, 2), "utf8")
    return v
  })
  enrollQueue = result.catch(() => undefined)
  return result
}

/** "pe_" = enroll-now link. Reusable (Rich Menu) links keep their token when refreshed so the menu never breaks. */
export function upsertEnrollToken(input: Omit<EnrollToken, "token" | "kind" | "createdAt" | "used"> & { token?: string }): Promise<EnrollToken> {
  return mutateEnroll((s) => {
    const now = new Date()
    // a branch's Rich Menu link (reusable) has ONE fixed token per branch — so the menu keeps working after the server's temporary store is wiped (Vercel restart / redeploy; owner 2026-12-14)
    const fixed = input.reusable ? `pe_${input.branchId}` : undefined
    const existing = input.token ? s.tokens.find((t) => t.token === input.token) : fixed ? s.tokens.find((t) => t.token === fixed) : undefined
    if (existing) { Object.assign(existing, input, { token: existing.token, kind: "enroll" as const }); return existing }
    const t: EnrollToken = { ...input, token: fixed ?? `pe_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`, kind: "enroll", createdAt: now.toISOString(), used: false,
      expiresAt: input.reusable ? undefined : new Date(now.getTime() + 14 * 86_400_000).toISOString() }
    s.tokens.push(t)
    return t
  })
}

export async function checkEnrollToken(token: string): Promise<{ ok: true; token: EnrollToken } | { ok: false; error: string }> {
  const s = await readEnroll()
  const t = s.tokens.find((x) => x.token === token)
  if (!t) return { ok: false, error: "ลิงก์นี้ไม่ถูกต้อง" }
  if (t.revoked) return { ok: false, error: "ลิงก์นี้ถูกยกเลิกแล้ว — ติดต่อสถาบันเพื่อขอลิงก์ใหม่" }
  if (!t.reusable && t.used) return { ok: false, error: "ส่งใบสมัครนี้ไปแล้ว ขอบคุณค่ะ" }
  if (t.expiresAt && new Date(t.expiresAt) < new Date()) return { ok: false, error: "ลิงก์หมดอายุแล้ว — ติดต่อสถาบันเพื่อขอลิงก์ใหม่" }
  return { ok: true, token: t }
}

// ---------- owner 2026-11-25: one live link per lead / chat; staff can cancel a link ----------
const enrollState = (t: EnrollToken): "waiting" | "answered" | "expired" | "cancelled" => (t.revoked ? "cancelled" : t.used ? "answered" : t.expiresAt && new Date(t.expiresAt) < new Date() ? "expired" : "waiting")

export function revokeEnrollToken(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutateEnroll((s) => {
    const t = s.tokens.find((x) => x.token === token)
    if (!t) return { ok: false as const, error: "ลิงก์นี้ไม่ถูกต้อง" }
    if (t.reusable) return { ok: false as const, error: "ลิงก์ถาวรของสาขา (Rich Menu) ยกเลิกไม่ได้" }
    if (t.used) return { ok: false as const, error: "ผู้ปกครองกรอกมาแล้ว — ยกเลิกลิงก์ไม่ได้" }
    t.revoked = true
    return { ok: true as const }
  })
}

export async function enrollTokenStates(tokens: string[]) {
  const s = await readEnroll()
  return Object.fromEntries(s.tokens.filter((t) => tokens.includes(t.token)).map((t) => [t.token, enrollState(t)]))
}

/** the enroll links still waiting for the parent, for this lead or chat (the branch's permanent Rich Menu link is not "sent to someone") */
export async function waitingEnrollLinksFor(q: { leadId?: string; conversationId?: string | null }): Promise<{ token: string; kind: "enroll"; createdAt: string }[]> {
  const s = await readEnroll()
  return s.tokens.filter((x) => !x.reusable && enrollState(x) === "waiting" && ((q.leadId && x.leadId === q.leadId) || (q.conversationId && x.conversationId === q.conversationId))).map((t) => ({ token: t.token, kind: "enroll" as const, createdAt: t.createdAt }))
}

export function submitEnroll(token: string, input: Omit<EnrollSubmission, "id" | "token" | "branchId" | "leadId" | "conversationId" | "status" | "submittedAt">): Promise<{ ok: true; submission: EnrollSubmission } | { ok: false; error: string }> {
  return mutateEnroll((s) => {
    const t = s.tokens.find((x) => x.token === token)
    if (!t) return { ok: false as const, error: "ลิงก์นี้ไม่ถูกต้อง" }
    if (!t.reusable && t.used) return { ok: false as const, error: "ส่งใบสมัครนี้ไปแล้ว" }
    if (!t.reusable) t.used = true
    const submission: EnrollSubmission = {
      ...input, id: `en_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, token, branchId: t.branchId, leadId: t.leadId,
      conversationId: t.conversationId ?? (input.lineUserId ? `line_${input.lineUserId}` : null), status: "pending", submittedAt: new Date().toISOString(),
    }
    s.submissions.push(submission)
    return { ok: true as const, submission }
  })
}

/** owner 2026-11-30: the parent sent the invoice back from the form (not OK) — a submission with no children / slip, only `declined`.
 *  It uses up a one-time link (the invoice will change → staff send a new link), and lands in the same "needs review" place as an answer. */
export function declineEnroll(token: string, input: Pick<EnrollSubmission, "lineUserId" | "lineName" | "parents" | "lang" | "invoiceId" | "invoiceIds"> & { declined: NonNullable<EnrollSubmission["declined"]> }): Promise<{ ok: true; submission: EnrollSubmission } | { ok: false; error: string }> {
  return mutateEnroll((s) => {
    const t = s.tokens.find((x) => x.token === token)
    if (!t) return { ok: false as const, error: "ลิงก์นี้ไม่ถูกต้อง" }
    if (!t.reusable && t.used) return { ok: false as const, error: "ส่งใบสมัครนี้ไปแล้ว" }
    if (!t.reusable) t.used = true
    const submission: EnrollSubmission = {
      ...input, id: `en_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, token, branchId: t.branchId, leadId: t.leadId,
      conversationId: t.conversationId ?? (input.lineUserId ? `line_${input.lineUserId}` : null), children: [], acceptedTerms: false, status: "pending", submittedAt: new Date().toISOString(),
    }
    s.submissions.push(submission)
    return { ok: true as const, submission }
  })
}

/** the admin voided / the family paid this invoice: every enroll link carrying it follows (the form then says so) */
export function setEnrollInvoiceStatus(invoiceId: string, status: "void" | "paid" | "open", allPaid?: boolean) {
  return mutateEnroll((s) => {
    let n = 0
    for (const t of s.tokens) {
      const inv = t.invoice
      if (!inv || !(inv.invoiceIds ?? [inv.invoiceId]).includes(invoiceId)) continue
      // owner 2026-11-25: a family SET — any one voided kills the link; "paid" only once EVERY invoice in it is paid
      if (status === "paid" && (inv.invoiceIds?.length ?? 1) > 1 && !allPaid) continue
      inv.status = status; n++
    }
    return n
  })
}

export async function listEnrollSubmissions() {
  return (await readEnroll()).submissions
}

export function reviewEnroll(id: string, status: "approved" | "rejected", createdStudentIds?: string[]) {
  return mutateEnroll((s) => {
    const sub = s.submissions.find((x) => x.id === id)
    if (!sub) return false
    Object.assign(sub, { status, reviewedAt: new Date().toISOString(), createdStudentIds })
    return true
  })
}

// ---------- yearly parent survey (owner 2026-10-05) ----------

interface SurveyStore { tokens: SurveyToken[]; responses: SurveyResponse[] }
const SURVEY_FILE = path.join(DATA_DIR, "surveys.json")
let surveyQueue: Promise<unknown> = Promise.resolve()

async function readSurvey(): Promise<SurveyStore> {
  try {
    const parsed = JSON.parse(await fs.readFile(SURVEY_FILE, "utf8")) as SurveyStore
    return { tokens: parsed.tokens ?? [], responses: parsed.responses ?? [] }
  } catch {
    return { tokens: [], responses: [] }
  }
}

function mutateSurvey<T>(fn: (s: SurveyStore) => T): Promise<T> {
  const result = surveyQueue.then(async () => {
    const s = await readSurvey()
    const v = fn(s)
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(SURVEY_FILE, JSON.stringify(s, null, 2), "utf8")
    return v
  })
  surveyQueue = result.catch(() => undefined)
  return result
}

/** One link per family for a year's send-out ("ps_" tokens). */
export function createSurveyTokens(inputs: Omit<SurveyToken, "token" | "kind" | "createdAt" | "used">[]): Promise<SurveyToken[]> {
  return mutateSurvey((s) => {
    const now = new Date().toISOString()
    const made = inputs.map((x, i) => ({ ...x, token: `ps_${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind: "survey" as const, createdAt: now, used: false }))
    s.tokens.push(...made)
    return made
  })
}

export async function checkSurveyToken(token: string): Promise<{ ok: true; token: SurveyToken } | { ok: false; error: string }> {
  const s = await readSurvey()
  const t = s.tokens.find((x) => x.token === token)
  if (!t) return { ok: false, error: "invalid" }
  if (t.used) return { ok: false, error: "used" }
  if (new Date(t.expiresAt) < new Date()) return { ok: false, error: "expired" }
  return { ok: true, token: t }
}

export function submitSurvey(token: string, answers: SurveyAnswers, teachers: Record<string, string[]>): Promise<{ ok: true; response: SurveyResponse; token: SurveyToken } | { ok: false; error: string }> {
  return mutateSurvey((s) => {
    const t = s.tokens.find((x) => x.token === token)
    if (!t) return { ok: false as const, error: "invalid" }
    if (t.used) return { ok: false as const, error: "used" }
    t.used = true
    const response: SurveyResponse = { id: `svr_${Date.now().toString(36)}`, token, campaignId: t.campaignId, year: t.year, familyId: t.familyId, branchId: t.branchId, teachers,
      kids: t.children.map((c) => ({ grade: c.grade, subjects: c.subjects ?? [] })), answers, submittedAt: new Date().toISOString() }
    s.responses.push(response)
    return { ok: true as const, response, token: t }
  })
}

export async function listSurveyResponses() {
  return (await readSurvey()).responses
}

// ---------- custom forms made in the form builder (owner 2026-10-22) ----------

interface CustomStore { tokens: CustomFormToken[]; responses: CustomFormResponse[] }
const CUSTOM_FILE = path.join(DATA_DIR, "custom-forms.json")
let customQueue: Promise<unknown> = Promise.resolve()

async function readCustom(): Promise<CustomStore> {
  try {
    const parsed = JSON.parse(await fs.readFile(CUSTOM_FILE, "utf8")) as CustomStore
    return { tokens: parsed.tokens ?? [], responses: parsed.responses ?? [] }
  } catch {
    return { tokens: [], responses: [] }
  }
}

function mutateCustom<T>(fn: (s: CustomStore) => T): Promise<T> {
  const result = customQueue.then(async () => {
    const s = await readCustom()
    const v = fn(s)
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(CUSTOM_FILE, JSON.stringify(s, null, 2), "utf8")
    return v
  })
  customQueue = result.catch(() => undefined)
  return result
}

/** "pc_" = a custom-form link; it carries a copy of the form, so later edits don't change a link already sent */
export function createCustomToken(input: Omit<CustomFormToken, "token" | "kind" | "createdAt" | "expiresAt" | "used">): Promise<CustomFormToken> {
  return mutateCustom((s) => {
    const now = new Date()
    const t: CustomFormToken = { ...input, token: `pc_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`, kind: "custom", createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 30 * 86_400_000).toISOString(), used: false }
    s.tokens.push(t)
    return t
  })
}

export async function checkCustomToken(token: string): Promise<{ ok: true; token: CustomFormToken } | { ok: false; error: string }> {
  const s = await readCustom()
  const t = s.tokens.find((x) => x.token === token)
  if (!t) return { ok: false, error: "invalid" }
  if (t.used) return { ok: false, error: "used" }
  if (new Date(t.expiresAt) < new Date()) return { ok: false, error: "expired" }
  return { ok: true, token: t }
}

export function submitCustom(token: string, answers: CustomFormResponse["answers"]): Promise<{ ok: true; response: CustomFormResponse; token: CustomFormToken } | { ok: false; error: string; fields?: Record<string, string> }> {
  return mutateCustom((s) => {
    const t = s.tokens.find((x) => x.token === token)
    if (!t) return { ok: false as const, error: "invalid" }
    if (t.used) return { ok: false as const, error: "used" }
    const errs = validateAnswers(t.form, answers)
    if (Object.keys(errs).length) return { ok: false as const, error: "incomplete", fields: errs }
    t.used = true
    const response: CustomFormResponse = { id: `fr_${Date.now().toString(36)}`, formId: t.formId, token, familyId: t.familyId, branchId: t.branchId, answers, submittedAt: new Date().toISOString() }
    s.responses.push(response)
    return { ok: true as const, response, token: t }
  })
}

export async function listCustomResponses() {
  return (await readCustom()).responses
}

// ---------- course catalog (owner 2026-10-22) ----------

interface CatalogStore { tokens: CatalogToken[] }
const CATALOG_FILE = path.join(DATA_DIR, "catalogs.json")
let catalogQueue: Promise<unknown> = Promise.resolve()

async function readCatalog(): Promise<CatalogStore> {
  try { return { tokens: (JSON.parse(await fs.readFile(CATALOG_FILE, "utf8")) as CatalogStore).tokens ?? [] } } catch { return { tokens: [] } }
}

function mutateCatalog<T>(fn: (s: CatalogStore) => T): Promise<T> {
  const result = catalogQueue.then(async () => {
    const s = await readCatalog()
    const v = fn(s)
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(CATALOG_FILE, JSON.stringify(s, null, 2), "utf8")
    return v
  })
  catalogQueue = result.catch(() => undefined)
  return result
}

/** "pk_" = a branch's catalog link — one per branch, kept when refreshed so the Rich Menu link never changes */
export function upsertCatalogToken(input: Omit<CatalogToken, "token" | "kind" | "createdAt" | "updatedAt"> & { token?: string }): Promise<CatalogToken> {
  return mutateCatalog((s) => {
    const now = new Date().toISOString()
    const existing = (input.token && s.tokens.find((t) => t.token === input.token)) || s.tokens.find((t) => t.branchId === input.branchId)
    if (existing) { Object.assign(existing, input, { token: existing.token, kind: "catalog" as const, updatedAt: now }); return existing }
    // fixed per branch (not random): the Rich Menu link survives a wiped server store — pressing "อัปเดต" refills it under the same token (owner 2026-12-14)
    const t: CatalogToken = { ...input, token: `pk_${input.branchId}`, kind: "catalog", createdAt: now, updatedAt: now }
    s.tokens.push(t)
    return t
  })
}

export async function getCatalogToken(token: string): Promise<{ ok: true; token: CatalogToken } | { ok: false; error: string }> {
  const t = (await readCatalog()).tokens.find((x) => x.token === token)
  return t ? { ok: true, token: t } : { ok: false, error: "invalid" }
}
