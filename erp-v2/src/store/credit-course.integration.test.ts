import { beforeAll, describe, expect, it, vi } from "vitest"
import { addDays, toDateStr } from "../domain/dates"
import { canApproveWriteOff, creditDue, creditState, creditSummary, creditsNoInvoice, creditsToDecide } from "../domain/rules/credit"
import { useStore } from "./store"

// the demo seed is dated from "today": pin it, or a run near the New Year holidays finds no class to study and fails
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-10T10:00:00+07:00")) })

// owner 2026-12-02: Credit Course (CC) end to end against the real store + demo seed
const st = () => useStore.getState()
const today = () => toDateStr(st().now())

describe("Credit Course — end to end", () => {
  beforeAll(() => { useStore.setState({ userId: "u_nock", branchId: "br_thl" }) })

  it("demo has every CC state: due soon · overdue (decide) · no invoice · draft · merged", () => {
    const owed = st().entitlements.filter((e) => e.credit && !e.invoiceId)
    expect(owed.length).toBeGreaterThanOrEqual(7)
    expect(creditsToDecide(owed, st().invoices, today()).map((e) => e.id)).toEqual(["ent_cc_1"])
    expect(creditsNoInvoice(owed, st().invoices).map((e) => e.id)).toEqual(["ent_cc_2"])
    expect(creditDue(owed.find((e) => e.id === "ent_cc_0")!, st().invoices, today())).toMatchObject({ days: 5, tone: "amber" })
    const merged = st().invoices.find((i) => i.id === "inv_cc_4")!
    expect(merged.lines.map((l) => l.creditId)).toEqual(["ent_cc_4", "ent_cc_5"])
    expect(st().system.settings?.creditCourse).toBe(true)
  })

  const pick = () => {
    const k = st().students.filter((x) => !x.archived && x.branchId === "br_thl" && !st().entitlements.some((e) => e.studentId === x.id && e.credit) && st().entitlements.some((e) => e.studentId === x.id && e.classIds.length > 0 && !e.credit))[1]
    const ent = st().entitlements.find((e) => e.studentId === k.id && e.classIds.length > 0)!
    const klass = st().classes.find((c) => ent.classIds.includes(c.id))!
    return { k, ent, klass, line: { courseId: ent.courseId, classIds: ent.classIds, startDate: addDays(today(), 1), periods: 1 } }
  }

  // a second, different course of the branch that has a class (the same course + class twice on one invoice is rightly refused)
  const other = (not: string) => {
    const k2 = st().classes.find((c) => c.branchId === "br_thl" && c.active && c.kind === "learning" && c.courseId && c.courseId !== not)!
    return { courseId: k2.courseId!, classIds: [k2.id], startDate: addDays(today(), 2), periods: 1 }
  }

  it("'no invoice now' leaves the CC as ยังไม่มีใบ with no draft", () => {
    const { k, line } = pick()
    const before = st().invoices.length
    const r = st().addCreditCourse({ studentId: k.id, lines: [line], reason: "สะดวกจ่ายกลางเดือน", makeDraft: false })
    expect(r.ok, JSON.stringify(r)).toBe(true)
    if (!r.ok) return
    expect(r.value.invoice).toBeNull()
    expect(st().invoices.length).toBe(before)
    expect(creditState(r.value.entitlements[0], st().invoices)).toBe("open")
    expect(creditDue(r.value.entitlements[0], st().invoices, today()).text).toContain("ยังไม่มีกำหนดชำระ")
  })

  it("a second CC can merge into the first one's unnumbered draft (no void)", () => {
    const { k, line } = pick()
    const a = st().addCreditCourse({ studentId: k.id, lines: [line], reason: "จ่ายพร้อมกัน" })
    expect(a.ok, JSON.stringify(a)).toBe(true)
    if (!a.ok || !a.value.invoice) return
    const b = st().addCreditCourse({ studentId: k.id, lines: [other(line.courseId)], reason: "จ่ายพร้อมกัน", mergeInvoiceId: a.value.invoice.id })
    expect(b.ok, JSON.stringify(b)).toBe(true)
    const inv = st().invoices.find((i) => i.id === a.value.invoice!.id)!
    expect(inv.lines.length).toBe(2)
    expect(st().invoices.filter((i) => i.studentId === k.id && i.status !== "void" && i.lines.some((l) => l.creditId && [...a.value.entitlements, ...(b.ok ? b.value.entitlements : [])].some((e) => e.id === l.creditId))).length).toBe(1)
  })

  it("merging two CCs with different Due dates keeps the FURTHEST date", () => {
    const { k, line } = pick()
    const near = addDays(today(), 5), far = addDays(today(), 20)
    const a = st().addCreditCourse({ studentId: k.id, lines: [line], reason: "ก", dueDate: near })
    if (!a.ok || !a.value.invoice) throw new Error("setup")
    expect(st().addCreditCourse({ studentId: k.id, lines: [other(line.courseId)], reason: "ข", mergeInvoiceId: a.value.invoice.id, dueDate: far }).ok).toBe(true)
    expect(st().invoices.find((i) => i.id === a.value.invoice!.id)!.dueDate).toBe(far)
  })

  it("an invoice with an official number cannot take more courses", () => {
    const numbered = st().invoices.find((i) => i.number && i.number !== "#" && i.status === "sent")!
    const { line } = pick()
    const r = st().addCreditCourse({ studentId: numbered.studentId, lines: [line], reason: "x", mergeInvoiceId: numbered.id })
    expect(r.ok).toBe(false)
  })

  describe("the team decides once a CC is 3 days past due", () => {
    const ent = (id: string) => st().entitlements.find((e) => e.id === id)!
    const owed = () => st().entitlements.filter((e) => e.credit && !e.invoiceId)

    it("extend: moves the invoice Due date, the CC leaves the decide pile; a note is required", () => {
      expect(st().extendCreditDue("ent_cc_1", addDays(today(), 7), " ").ok).toBe(false)
      expect(st().extendCreditDue("ent_cc_1", addDays(today(), -1), "x").ok).toBe(false)
      const r = st().extendCreditDue("ent_cc_1", addDays(today(), 7), "ผู้ปกครองขอเลื่อนเป็นสัปดาห์หน้า")
      expect(r.ok, JSON.stringify(r)).toBe(true)
      expect(creditDue(ent("ent_cc_1"), st().invoices, today())).toMatchObject({ days: 7 })
      expect(creditsToDecide(owed(), st().invoices, today())).toEqual([])
      expect(ent("ent_cc_1").credit!.events?.[0]).toMatchObject({ action: "extend" })
    })

    it("pause (this course) takes the student out of upcoming sessions; resume puts them back", () => {
      const e = ent("ent_cc_6")
      const mine = () => st().sessions.filter((x) => !x.cancelled && x.date >= today() && x.studentIds.includes(e.studentId) && x.classId && e.classIds.includes(x.classId)).length
      const before = mine()
      const r = st().pauseCreditStudy(["ent_cc_6"], "course", "เลยกำหนด ยังไม่ติดต่อกลับ")
      expect(r.ok, JSON.stringify(r)).toBe(true)
      expect(ent("ent_cc_6").credit!.state).toBe("paused")
      expect(mine()).toBe(0)
      const back = st().resumeCreditStudy("ent_cc_6")
      expect(back.ok).toBe(true)
      expect(ent("ent_cc_6").credit!.state).toBeUndefined()
      expect(mine()).toBeLessThanOrEqual(before)
    })

    it("write-off: Admin asks, the requester cannot approve, MGR / RMGR can; approved = bad debt apart from owed", () => {
      expect(st().requestCreditWriteOff(["ent_cc_0"], "").ok).toBe(false)
      expect(st().requestCreditWriteOff(["ent_cc_0"], "ผู้ปกครองติดต่อไม่ได้").ok).toBe(true)
      expect(ent("ent_cc_0").credit!.state).toBe("writeoff_pending")
      // owner 2026-12-03: a manager never approves their own request; the Director / Super Admin sit above that rule
      expect(canApproveWriteOff({ id: "m1", roles: ["manager"] }, "m1")).toBe(false)
      expect(canApproveWriteOff({ id: "m2", roles: ["manager"] }, "m1")).toBe(true)
      expect(canApproveWriteOff({ id: "d1", roles: ["director"] }, "d1")).toBe(true)
      expect(canApproveWriteOff({ id: "a1", roles: ["admin"] }, "m1")).toBe(false)
      st().decideCreditWriteOff(["ent_cc_0"], false, "") // no note → refused whoever asks
      const mgr = st().staff.find((x) => x.roles.includes("manager") && x.id !== "u_nock")!
      useStore.setState({ userId: mgr.id })
      const a = st().decideCreditWriteOff(["ent_cc_0"], true, "รับทราบ")
      useStore.setState({ userId: "u_nock" })
      expect(a.ok, JSON.stringify(a)).toBe(true)
      expect(ent("ent_cc_0").credit!.state).toBe("written_off")
      expect(creditDue(ent("ent_cc_0"), st().invoices, today()).text).toBe("หนี้เสีย")
      const sum = creditSummary(owed(), st().invoices, today())
      expect(sum.badDebt).toBe(4000 + 5500) // + the demo bad debt
      expect(sum.chased).toBeGreaterThan(0)
    })

    it("overdue Noti is sent once per CC", () => {
      useStore.setState({ entitlements: st().entitlements.map((e) => (e.id === "ent_cc_6" && e.credit ? { ...e, credit: { ...e.credit, decideNotifiedAt: undefined } } : e)), invoices: st().invoices.map((i) => (i.id === "inv_cc_6" ? { ...i, dueDate: addDays(today(), -5) } : i)) })
      const n0 = st().notifications.length
      st().notifyCreditOverdue()
      const n1 = st().notifications.length
      st().notifyCreditOverdue()
      expect(n1).toBeGreaterThan(n0)
      expect(st().notifications.length).toBe(n1)
    })
  })

  it("path 2: an approved invoice with no number turns into Credit Courses ('ให้เข้าเรียนก่อนชำระ')", () => {
    const { k, line } = pick()
    const inv = { ...st().invoices.find((x) => x.studentId !== k.id && x.lines.length)!, id: "inv_path2", studentId: k.id, branchId: k.branchId, number: null, status: "approved" as const, payments: [], lines: [{ id: "ln_p2", ...line }] }
    useStore.setState({ invoices: [inv, ...st().invoices] })
    expect(st().startStudyBeforePay("inv_path2", " ").ok).toBe(false)
    const r = st().startStudyBeforePay("inv_path2", "จ่ายต้นเดือนหน้า")
    expect(r.ok, JSON.stringify(r)).toBe(true)
    const after = st().invoices.find((x) => x.id === "inv_path2")!
    expect(after.status).toBe("approved")
    const ent = st().entitlements.find((e) => e.id === after.lines[0].creditId)!
    expect(ent.credit?.reason).toBe("จ่ายต้นเดือนหน้า")
    expect(creditState(ent, st().invoices)).toBe("invoiced")
    expect(st().startStudyBeforePay("inv_path2", "again").ok).toBe(false)
  })

  it("Sales Tax 'sent to Accounting' marks: Super Admin only", () => {
    expect(st().markTaxSent(["x"], true).ok).toBe(false)
    useStore.setState({ userId: st().staff.find((x) => x.roles.includes("super_admin"))!.id })
    expect(st().markTaxSent(["x"], true).ok).toBe(true)
    expect(st().taxSent.x).toBeTruthy()
    expect(st().markTaxSent(["x"], false).ok).toBe(true)
    expect(st().taxSent.x).toBeUndefined()
    useStore.setState({ userId: "u_nock" })
  })

  it("family CC total crossing ฿20,000 notifies MGR / RMGR / Director once", () => {
    const { k, line } = pick()
    const a = st().addCreditCourse({ studentId: k.id, lines: [line], reason: "ก่อน", makeDraft: false })
    expect(a.ok, JSON.stringify(a)).toBe(true)
    if (!a.ok) return
    const kids = new Set(st().students.filter((x) => k.familyId ? x.familyId === k.familyId : x.id === k.id).map((x) => x.id))
    const others = st().entitlements.filter((e) => kids.has(e.studentId) && e.credit && !e.invoiceId && e.id !== a.value.entitlements[0].id).reduce((m, e) => m + e.credit!.amount, 0)
    useStore.setState({ entitlements: st().entitlements.map((e) => (e.id === a.value.entitlements[0].id ? { ...e, credit: { ...e.credit!, amount: Math.max(0, 19_999 - others) } } : e)) })
    const before = st().notifications.filter((n) => n.title.startsWith("Credit Course ค้างเกิน")).length
    const b = st().addCreditCourse({ studentId: k.id, lines: [other(line.courseId)], reason: "ข้าม 20k", makeDraft: false })
    expect(b.ok, JSON.stringify(b)).toBe(true)
    const hits = st().notifications.filter((n) => n.title.startsWith("Credit Course ค้างเกิน"))
    expect(hits.length).toBe(before + 1)
    expect(hits[0].body).toContain("เรียนก่อนจ่าย")
  })
})
