import { describe, expect, it } from "vitest"
import { combineSteps, invoiceSteps } from "./invoice-steps"
import type { Invoice } from "../types"

const base = { status: "draft", number: null, delivery: undefined, payments: [], receiptNumber: undefined, receiptDelivery: undefined } as unknown as Invoice
const inv = (o: Partial<Invoice>) => ({ ...base, ...o }) as Invoice
const states = (o: Partial<Invoice>) => invoiceSteps(inv(o))!.map((s) => s.state)
const slip = { id: "p", amount: 1, method: "transfer", reference: "", recordedBy: "u", recordedAt: "" } as Invoice["payments"][number]

describe("invoiceSteps (approve → send → pay → receipt)", () => {
  it("draft / waiting for approval / waiting for the number", () => {
    expect(states({ status: "draft" })).toEqual(["idle", "idle", "idle", "idle"])
    expect(states({ status: "pending_approval" })).toEqual(["todo", "idle", "idle", "idle"])
    expect(states({ status: "approved", number: null })).toEqual(["todo", "idle", "idle", "idle"])
  })
  it("approved + numbered: the send is OUR next move", () => expect(states({ status: "approved", number: "INV-1" })).toEqual(["done", "todo", "idle", "idle"]))
  it("sent by LINE: waiting for the parent to pay", () => expect(states({ status: "sent", number: "INV-1", delivery: "delivered" })).toEqual(["done", "done", "waiting", "idle"]))
  it("sent without LINE = confirmed by hand: done (green) + manual badge, never red", () => {
    const s = invoiceSteps(inv({ status: "sent", number: "INV-1", delivery: "no_line" }))!
    expect(s[1]).toMatchObject({ state: "done", manual: true })
    expect(invoiceSteps(inv({ status: "sent", number: "INV-1", delivery: "failed" }))![1].state).toBe("todo")
  })
  it("a slip in, not confirmed yet → money", () => expect(states({ status: "sent", number: "INV-1", delivery: "delivered", payments: [slip] })[2]).toBe("money"))
  it("paid: receipt is a todo until issued, then done (manual when no LINE)", () => {
    expect(states({ status: "paid", number: "INV-1", delivery: "delivered" })).toEqual(["done", "done", "done", "todo"])
    expect(states({ status: "paid", number: "INV-1", delivery: "delivered", receiptNumber: "RC-1" })).toEqual(["done", "done", "done", "done"])
    expect(invoiceSteps(inv({ status: "paid", number: "INV-1", delivery: "delivered", receiptNumber: "RC-1", receiptDelivery: "no_line" }))![3]).toMatchObject({ state: "done", manual: true })
  })
  it("void has no steps", () => expect(invoiceSteps(inv({ status: "void" }))).toBeNull())
  it("no step is ever red-ish: there is no such state", () => {
    const all = (["draft", "pending_approval", "approved", "sent", "paid"] as const).flatMap((status) => (["delivered", "failed", "no_line", "sending", undefined] as const).flatMap((delivery) => invoiceSteps(inv({ status, number: "N", delivery }))!.map((s) => s.state)))
    expect(new Set(all)).toBeDefined(); expect(all.every((x) => ["idle", "todo", "waiting", "money", "done"].includes(x))).toBe(true)
  })
})

describe("combineSteps (a family set)", () => {
  it("shows the slowest member per step; manual if a finished member went by hand", () => {
    const a = invoiceSteps(inv({ status: "sent", number: "A", delivery: "no_line" }))
    const b = invoiceSteps(inv({ status: "approved", number: "B" }))
    const c = combineSteps([a, b])!
    expect(c[1].state).toBe("todo")
    const d = combineSteps([a, invoiceSteps(inv({ status: "sent", number: "C", delivery: "delivered" }))])!
    expect(d[1]).toMatchObject({ state: "done", manual: true })
  })
  it("all void → null", () => expect(combineSteps([null, null])).toBeNull())
})
