// owner 2026-11-30: what an invoice is ABOUT, at a glance — the Billing list shows it as small icons under the item name (what was bought) and under the
// amount (what reduced it), and filters by them. Everything is read from the invoice itself (nothing new is stored).
import type { Branch, Course, CreditNote, Holiday, Invoice, Klass, SessionCredit } from "../types"
import { invoiceTotals, quoteLine } from "./billing"

/** things bought on the invoice besides the course itself */
// (the book fee has no icon — it only names an invoice that bills nothing else; owner 2026-11-30: "too busy")
// owner 2026-12-02: cc = a line studied before paying (Credit Course) · cs = the invoice spends a Credit Note that came from Credit Session (school owed the student)
export type ItemFacet = "period" | "bus" | "exam" | "cc" | "cs"
/** things that make the amount lower than the list price */
export type MoneyFacet = "discount" | "concession" | "credit"
export type Facet = ItemFacet | MoneyFacet

export const ITEM_FACETS: ItemFacet[] = ["period", "bus", "exam", "cc", "cs"]
export const MONEY_FACETS: MoneyFacet[] = ["discount", "concession", "credit"]
export const FACET_LABEL: Record<Facet, string> = {
  period: "Special Period", bus: "รถ", exam: "Exam / Advance", cc: "Credit Course (CC) — เรียนก่อนจ่าย", cs: "Credit Session (CS) — คาบคืนจากช่วงพิเศษ", discount: "ส่วนลด", concession: "Concession", credit: "เครดิต",
}

export interface Reduction { kind: "promo" | "family" | "concession" | "credit"; label: string; amount: number }
export interface ItemDetail { kind: ItemFacet | "book"; label: string; amount?: number }

export interface InvoiceFacts {
  facets: Facet[]
  /** the full price before ANY reduction (rounding not included) */
  gross: number
  /** what the parent pays */
  net: number
  /** Liclass rounds up to the next ฿10 — shown in the breakdown only */
  rounding: number
  reductions: Reduction[]
  items: ItemDetail[]
  /** the amount is lower than the list price (a strike-through "gross" is shown) */
  reduced: boolean
}

export interface FactsCtx { branch: Branch; courses: Course[]; classes: Klass[]; holidays: Holiday[]; creditNotes?: CreditNote[]; sessionCredits?: SessionCredit[] }

export function invoiceFacts(inv: Invoice, ctx: FactsCtx): InvoiceFacts {
  const t = invoiceTotals(inv, ctx)
  const promos = inv.promotionId !== null
  const fam = inv.familyPromoPct ?? 0
  const reductions: Reduction[] = []
  // the promotion total mixes the branch promotion and Family Promotion — split them per line the way quoteLine decided
  let branchOff = 0, familyOff = 0
  const branchNames = new Set<string>()
  for (const l of inv.lines) {
    const q = quoteLine(l, ctx, promos, fam, inv.familyMode)
    if (q.promotion <= 0) continue
    const q0 = quoteLine(l, ctx, promos, 0, inv.familyMode)
    if (q.family && inv.familyMode === "both" && q0.promotion > 0) { branchOff += q0.promotion; familyOff += q.promotion - q0.promotion; if (q0.promotionName) branchNames.add(q0.promotionName) }
    else if (q.family) familyOff += q.promotion
    else { branchOff += q.promotion; if (q.promotionName) branchNames.add(q.promotionName) }
  }
  if (branchOff > 0) reductions.push({ kind: "promo", label: [...branchNames].join(", ") || "โปรโมชันสาขา", amount: branchOff })
  if (familyOff > 0) reductions.push({ kind: "family", label: `Family Promotion −${fam}%`, amount: familyOff })
  if (t.concession > 0) reductions.push({ kind: "concession", label: inv.concession?.remark ? `Concession · ${inv.concession.remark}` : "Concession", amount: t.concession })
  if (t.credit > 0) {
    const nums = (inv.creditsUsed ?? []).map((c) => ctx.creditNotes?.find((n) => n.id === c.creditNoteId)?.number).filter(Boolean)
    reductions.push({ kind: "credit", label: nums.length ? `เครดิต · ${nums.join(", ")}` : "เครดิต (Credit Note)", amount: t.credit })
  }

  const items: ItemDetail[] = []
  const periodNames = [...new Set(inv.lines.map((l) => ctx.courses.find((c) => c.id === l.courseId)?.periodId).filter((id): id is string => !!id)
    .map((id) => ctx.branch.specialPeriods?.find((p) => p.id === id)?.name ?? "Special Period"))]
  periodNames.forEach((n) => items.push({ kind: "period", label: n }))
  if (inv.bus.length > 0 || (inv.busExtras?.length ?? 0) > 0) {
    const legs = inv.bus.length
    items.push({ kind: "bus", label: [legs ? `${legs} เที่ยว` : "", inv.busExtras?.length ? `ค่ารถเพิ่ม ${inv.busExtras.length} วัน` : ""].filter(Boolean).join(" · "), amount: t.bus + t.busExtra })
  }
  if (inv.bookFee > 0) items.push({ kind: "book", label: "ค่าหนังสือ", amount: inv.bookFee })
  const ccLines = inv.lines.filter((l) => l.creditId).length
  if (ccLines > 0) items.push({ kind: "cc", label: `${ccLines} คอร์ส — เรียนก่อนจ่าย` })
  const csNotes = (inv.creditsUsed ?? []).filter((c) => ctx.sessionCredits?.some((x) => x.settle?.creditNoteId === c.creditNoteId))
  if (csNotes.length > 0) {
    const sessions = ctx.sessionCredits!.filter((x) => csNotes.some((c) => c.creditNoteId === x.settle?.creditNoteId)).length
    items.push({ kind: "cs", label: `${sessions} คาบ — คืนจากช่วงพิเศษ` })
  }
  inv.advance.forEach((a) => items.push({ kind: "exam", label: a.name, amount: a.amount }))

  const facets: Facet[] = []
  const has = (k: ItemFacet) => items.some((i) => i.kind === k)
  ITEM_FACETS.forEach((k) => has(k) && facets.push(k))
  if (reductions.some((r) => r.kind === "promo" || r.kind === "family")) facets.push("discount")
  if (reductions.some((r) => r.kind === "concession")) facets.push("concession")
  // a Credit Course line (already paid, this invoice only links it) counts as credit too
  if (reductions.some((r) => r.kind === "credit") || inv.lines.some((l) => l.creditId)) facets.push("credit")

  const gross = t.course + t.courseFee + t.bus + t.busExtra + t.book + t.advance
  return { facets, gross, net: t.total, rounding: t.rounding, reductions, items, reduced: reductions.length > 0 }
}

/** several invoices (a family set) as one row: facets joined, money summed, reductions merged by kind */
export function combineFacts(list: InvoiceFacts[]): InvoiceFacts {
  const order: Facet[] = [...ITEM_FACETS, ...MONEY_FACETS]
  const facets = order.filter((f) => list.some((x) => x.facets.includes(f)))
  const reductions: Reduction[] = []
  for (const r of list.flatMap((x) => x.reductions)) {
    const same = reductions.find((y) => y.kind === r.kind && y.label === r.label)
    if (same) same.amount += r.amount; else reductions.push({ ...r })
  }
  return {
    facets, reductions, items: list.flatMap((x) => x.items),
    gross: list.reduce((a, x) => a + x.gross, 0), net: list.reduce((a, x) => a + x.net, 0), rounding: list.reduce((a, x) => a + x.rounding, 0),
    reduced: list.some((x) => x.reduced),
  }
}

/** the filter: an invoice matches when it has ANY of the picked facets (none picked = everything) */
export const matchesFacets = (facts: InvoiceFacts, picked: Facet[]) => picked.length === 0 || picked.some((f) => facts.facets.includes(f))

/** what the "รายการ" cell says: the courses, else the main thing bought (bus / exam / book) instead of a bare "ค่าอื่นๆ" */
export function itemTitle(inv: Invoice, courseNames: string[], facts: InvoiceFacts): string {
  if (courseNames.length) return courseNames.join(", ")
  const main = facts.items.find((i) => i.kind === "bus") ?? facts.items.find((i) => i.kind === "exam") ?? facts.items.find((i) => i.kind === "book")
  if (!main) return "ค่าอื่นๆ"
  const more = facts.items.filter((i) => i.kind !== "period").length - 1
  const head = main.kind === "bus" ? `ค่ารถรับส่ง${main.label ? ` · ${main.label}` : ""}` : main.label
  return more > 0 ? `${head} + อีก ${more} รายการ` : head
}
