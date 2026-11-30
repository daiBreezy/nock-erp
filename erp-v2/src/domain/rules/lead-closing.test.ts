import { describe, expect, it } from "vitest"
import { leadClosing } from "./lead-closing"

const kids = [{ key: "k1", nickname: "Coco", grade: "ป.5", studentId: "s1" }, { key: "k2", nickname: "Jojo", grade: "ป.4", studentId: "s2" }]
const inv = (id: string, studentId: string, status: string, extra: object = {}) => ({ id, number: status === "draft" ? null : `INV-${id}`, status, studentId, bundleId: undefined, createdAt: "2026-11-30T10:00:00Z", ...extra }) as never
const link = (stage: "waiting_parent" | "needs_review" | "closed", studentIds: string[], invoiceIds: string[] = []) => ({ token: "t1", sendId: "send1", sentAt: "2026-11-30T11:00:00Z", state: stage === "waiting_parent" ? "waiting" : stage === "needs_review" ? "review" : "closed", studentIds, invoiceIds }) as never

describe("Lead closing — the path, one step at a time (2026-11-30)", () => {
  const stateOf = (c: ReturnType<typeof leadClosing>) => c.flow.steps.map((x) => `${x.key}:${x.state}`).join(" ")
  it("nothing yet: step 1 is current, the rest wait", () => {
    expect(stateOf(leadClosing({ kids, invoices: [], links: [] }))).toBe("issue:current approve:todo send:todo wait:todo confirm:todo")
  })
  it("every child has an invoice but one is not approved: step 2, open that invoice", () => {
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "approved"), inv("b", "s2", "draft")], links: [] })
    expect(c.flow.current).toBe("approve")
    expect(c.flow.action).toMatchObject({ kind: "open_invoice", invoiceId: "b" })
    expect(stateOf(c)).toBe("issue:done approve:current send:todo wait:todo confirm:todo")
  })
  it("all approved + numbered, nothing sent: step 3, the send button", () => {
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "approved"), inv("b", "s2", "approved")], links: [] })
    expect(c.flow.current).toBe("send")
    expect(c.flow.action).toMatchObject({ kind: "open_invoice", label: "ส่งใบแจ้งหนี้ + ใบสมัคร" })
  })
  it("sent and waiting: step 4 has no send button; a cancelled link brings step 3 back", () => {
    const sent = leadClosing({ kids, invoices: [inv("a", "s1", "sent"), inv("b", "s2", "sent")], links: [link("waiting_parent", ["s1", "s2"], ["a", "b"])] })
    expect(sent.flow.current).toBe("wait")
    expect(sent.flow.action).toEqual({ kind: "waiting", label: "รอผู้ปกครอง" })
    const cancelled = leadClosing({ kids, invoices: [inv("a", "s1", "sent"), inv("b", "s2", "sent")], links: [link("closed", ["s1", "s2"], ["a", "b"])] })
    expect(cancelled.flow.current).toBe("send")
  })
  it("a slip came in: step 5, open the invoice to confirm; all paid = done", () => {
    const slip = { payments: [{ confirmedBy: undefined }] }
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "sent", slip), inv("b", "s2", "sent", slip)], links: [link("needs_review", ["s1", "s2"])] })
    expect(c.flow.current).toBe("confirm")
    expect(c.flow.action).toMatchObject({ kind: "open_invoice", label: "เปิดใบแจ้งหนี้เพื่อยืนยันยอด" })
    const done = leadClosing({ kids, invoices: [inv("a", "s1", "paid"), inv("b", "s2", "paid")], links: [] })
    expect(done.flow.current).toBe("done")
    expect(stateOf(done)).toBe("issue:done approve:done send:done wait:done confirm:done")
  })
})

describe("Lead closing — who got what, and the menus (2026-11-30)", () => {
  it("nothing yet: the main button is the issue menu, every child can be picked", () => {
    const c = leadClosing({ kids, invoices: [], links: [] })
    expect(c.flow.action).toEqual({ kind: "issue", label: "ออกใบแจ้งหนี้ชุด + ใบสมัคร" })
    expect(c.invoiceOnly.set).toEqual({}); expect(c.withEnroll.byKid.k1).toEqual({})
  })
  it("one child: the button says so without 'ชุด'", () => {
    expect(leadClosing({ kids: [kids[0]], invoices: [], links: [] }).flow.action).toEqual({ kind: "issue", label: "ออกใบแจ้งหนี้ + ใบสมัคร" })
  })
  it("a draft opens that invoice instead of making another; the set is not offered over an existing invoice", () => {
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "draft")], links: [] })
    expect(c.flow.current).toBe("issue") // Jojo has none yet — the menu then only offers what is left (Coco opens the one he has)
    expect(c.invoiceOnly.byKid.k1).toEqual({ openInvoiceId: "a" })
    expect(c.invoiceOnly.byKid.k2).toEqual({})
    expect(c.invoiceOnly.set.disabled).toContain("เปิดใบของแต่ละคน")
  })
  it("a combined link: both children are on it, each row says it was sent with the other; the + Enroll group is locked", () => {
    const bundle = { bundleId: "b1" }
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "sent", bundle), inv("b", "s2", "sent", bundle)], links: [link("waiting_parent", ["s1", "s2"], ["a", "b"])] })
    expect(c.live).toMatchObject({ combined: true, names: ["Coco", "Jojo"] })
    expect(c.rows[0].link).toMatchObject({ combined: true, mates: ["Jojo"] })
    expect(c.rows[1].link).toMatchObject({ combined: true, mates: ["Coco"] })
    expect(c.rows[0].setWith).toEqual(["Jojo"])
    expect(c.flow.action).toEqual({ kind: "waiting", label: "รอผู้ปกครอง" })
    expect(c.withEnroll.byKid.k1).toEqual({ disabled: "ส่งแล้วให้ {0} — ยกเลิกลิงก์ก่อนถ้าจะส่งใหม่", args: ["Coco + Jojo"] })
    expect(c.withEnroll.set.disabled).toContain("ยกเลิกลิงก์")
    // invoice-only (a plain invoice, no link) stays open for a child that is not paid
    expect(c.invoiceOnly.byKid.k1.disabled).toBeUndefined()
  })
  it("a link for ONE child: only that row is on it, not combined", () => {
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "sent")], links: [link("waiting_parent", ["s1"], ["a"])] })
    expect(c.live?.combined).toBe(false)
    expect(c.rows[0].link).toMatchObject({ combined: false, mates: [] })
    expect(c.rows[1].link).toBeUndefined()
  })
  it("the parent answered (no slip yet): the step is to review the answer", () => {
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "sent"), inv("b", "s2", "sent")], links: [link("needs_review", ["s1", "s2"])] })
    expect(c.flow.action).toEqual({ kind: "review", label: "ตรวจคำตอบ" })
  })
  it("paid children cannot be picked again; all paid = no main button", () => {
    const paid = leadClosing({ kids, invoices: [inv("a", "s1", "paid"), inv("b", "s2", "paid")], links: [] })
    expect(paid.flow.action).toEqual({ kind: "none" })
    expect(paid.invoiceOnly.byKid.k1.disabled).toBe("จ่ายแล้ว")
    const one = leadClosing({ kids, invoices: [inv("a", "s1", "paid"), inv("b", "s2", "draft")], links: [] })
    expect(one.flow.action).toMatchObject({ kind: "open_invoice", invoiceId: "b" })
  })
  it("children not yet Students have no invoice and can still be picked", () => {
    const c = leadClosing({ kids: [{ key: "k1", nickname: "Coco" }, { key: "k2", nickname: "Jojo" }], invoices: [], links: [] })
    expect(c.rows.map((r) => r.invoice)).toEqual([undefined, undefined])
    expect(c.flow.action.kind).toBe("issue")
  })
  it("a cancelled / expired link is not live — the buttons are open again", () => {
    const c = leadClosing({ kids, invoices: [inv("a", "s1", "sent")], links: [link("closed", ["s1", "s2"], ["a"])] })
    expect(c.live).toBeUndefined()
    expect(c.rows[0].link).toBeUndefined()
    expect(c.withEnroll.byKid.k1.disabled).toBeUndefined()
  })
  it("a send log that does not say who: the form went to the whole family", () => {
    const c = leadClosing({ kids, invoices: [], links: [link("waiting_parent", [])] })
    expect(c.live).toMatchObject({ combined: true, names: ["Coco", "Jojo"] })
  })
  it("a void invoice does not count", () => {
    expect(leadClosing({ kids, invoices: [inv("a", "s1", "void")], links: [] }).flow.action.kind).toBe("issue")
  })
})
