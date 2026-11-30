import { describe, expect, it } from "vitest"
import { buildSeed } from "../../data/seed"
import { combineFacts, invoiceFacts, itemTitle, matchesFacets } from "./invoice-facts"
import type { Course, Invoice, Klass } from "../types"

// owner 2026-11-30: the Billing list's icons + strike-through gross + filter
describe("invoice facts", () => {
  const seed = buildSeed(new Date("2026-11-26T09:00:00"))
  const branch = seed.branches.find((b) => b.brand === "liclass")!
  const klass = seed.classes.find((k) => k.branchId === branch.id && k.kind === "learning")!
  const course = { ...seed.courses.find((c) => c.branchId === branch.id)!, id: "c1", unit: "month", duration: 1, price: 4000, courseFee: 0, periodId: undefined } as Course
  const k = { ...klass, courseId: course.id } as Klass
  const ctx = { branch, courses: [course], classes: [k], holidays: seed.holidays }
  const base = (over: Partial<Invoice> = {}): Invoice => ({
    id: "i1", branchId: branch.id, studentId: "s1", number: null, lines: [{ id: "l1", courseId: course.id, classIds: [k.id], startDate: "2026-12-07", periods: 1 }],
    bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "u", createdAt: "2026-11-26T09:00:00.000Z", payments: [], ...over,
  }) as unknown as Invoice

  it("a plain course invoice has no facets and shows no reduction", () => {
    const f = invoiceFacts(base(), ctx)
    expect(f.facets).toEqual([])
    expect(f.reduced).toBe(false)
    expect(f.gross).toBeGreaterThan(0)
  })
  it("exam / bus are item facets with their amount; the book fee is listed but has no icon", () => {
    const f = invoiceFacts(base({ bookFee: 300, advance: [{ feeId: "f1", name: "Mock Exam", amount: 500 }], bus: [{ date: "2026-12-08", pickup: true, dropoff: true }] }), ctx)
    expect(f.facets).toEqual(expect.arrayContaining(["bus", "exam"]))
    expect(f.facets).not.toContain("book")
    expect(f.items.find((i) => i.kind === "book")?.amount).toBe(300)
    expect(f.items.find((i) => i.kind === "exam")?.label).toBe("Mock Exam")
  })
  it("a course made for a special period marks the invoice", () => {
    const p = branch.specialPeriods[0]
    const f = invoiceFacts(base(), { ...ctx, courses: [{ ...course, periodId: p?.id ?? "p1" } as Course] })
    expect(f.facets).toContain("period")
  })
  it("concession and credit lower the amount: gross stays the full price, net is what the parent pays", () => {
    const plain = invoiceFacts(base(), ctx)
    const f = invoiceFacts(base({ concession: { amount: 200, remark: "ลูกครู" }, creditsUsed: [{ creditNoteId: "cn1", courseId: course.id, amount: 300 }] }), ctx)
    expect(f.facets).toEqual(expect.arrayContaining(["concession", "credit"]))
    expect(f.gross).toBe(plain.gross)
    expect(f.reduced).toBe(true)
    expect(f.reductions.map((r) => r.kind)).toEqual(["concession", "credit"])
    expect(f.gross - 500 + f.rounding).toBe(f.net)
  })
  it("Family Promotion and a branch promotion are listed apart", () => {
    const f = invoiceFacts(base({ familyPromoPct: 10 }), ctx)
    expect(f.reductions.some((r) => r.kind === "family")).toBe(true)
    expect(f.facets).toContain("discount")
  })
  it("a Credit Course line counts as credit even with no money taken off", () => {
    const f = invoiceFacts(base({ lines: [{ id: "l1", courseId: course.id, classIds: [k.id], startDate: "2026-12-07", periods: 1, creditId: "e1" }] }), ctx)
    expect(f.facets).toContain("credit")
  })
  it("the filter matches ANY picked facet; none picked = all", () => {
    const f = invoiceFacts(base({ bookFee: 300 }), ctx)
    expect(matchesFacets(f, [])).toBe(true)
    expect(matchesFacets(f, ["bus", "exam"])).toBe(false)
    expect(matchesFacets(f, ["bus", "credit"])).toBe(false)
    const g = invoiceFacts(base({ advance: [{ feeId: "f1", name: "Mock", amount: 100 }] }), ctx)
    expect(matchesFacets(g, ["bus", "exam"])).toBe(true)
  })
  it("a set joins facets and sums money", () => {
    const a = invoiceFacts(base({ advance: [{ feeId: "f1", name: "Mock", amount: 100 }] }), ctx), b = invoiceFacts(base({ id: "i2", concession: { amount: 100, remark: "" } }), ctx)
    const c = combineFacts([a, b])
    expect(c.facets).toEqual(["exam", "concession"])
    expect(c.gross).toBe(a.gross + b.gross)
    expect(c.net).toBe(a.net + b.net)
  })
  it("an invoice with no course is named after what it bills, not 'ค่าอื่นๆ'", () => {
    const bus = base({ lines: [], bus: [{ date: "2026-12-08", pickup: true, dropoff: true }] })
    expect(itemTitle(bus, [], invoiceFacts(bus, ctx))).toContain("ค่ารถรับส่ง")
    const book = base({ lines: [], bookFee: 300 })
    expect(itemTitle(book, [], invoiceFacts(book, ctx))).toBe("ค่าหนังสือ")
    const empty = base({ lines: [] })
    expect(itemTitle(empty, [], invoiceFacts(empty, ctx))).toBe("ค่าอื่นๆ")
  })
})
