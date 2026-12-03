import { describe, expect, it } from "vitest"
import { buildPiles, unplacedTopics } from "./desk"
import type { Topic } from "./today"

const t = (key: string, count: number, urgent?: number): Topic => ({ key, group: "money", title: key, detail: "", count, urgent, href: "/x" })

describe("desk piles", () => {
  it("rows follow the story order, empty rows drop out, one kind of work sits in one pile", () => {
    const piles = buildPiles([t("invoice_overdue", 2), t("invoice_approve", 1), t("renewal", 3, 2), t("invoice_due_soon", 0), t("lead_new", 4)])
    const finance = piles.find((p) => p.key === "finance")!
    expect(finance.stages.map((s) => s.key)).toEqual(["invoice_approve", "invoice_overdue"])
    expect(finance.total).toBe(3)
    expect(finance.done.map((x) => x.key)).toEqual(["invoice_due_soon"]) // finished rows are kept (count 0), not dropped
    expect(finance.red).toBe(true) // overdue is red on its own
    expect(piles.find((p) => p.key === "customer")!.stages.map((s) => s.key)).toEqual(["renewal"])
    expect(piles.find((p) => p.key === "customer")!.red).toBe(true) // urgent renewals
    expect(piles.find((p) => p.key === "lead")!.red).toBe(false)
    const all = piles.flatMap((p) => p.stages.map((s) => s.key))
    expect(new Set(all).size).toBe(all.length)
  })
  it("suggestions are kept apart: never counted, never red, never a row of the story", () => {
    const c = buildPiles([t("no_teacher", 0), t("hint_lesson", 5), t("hint_student", 0)]).find((p) => p.key === "classroom")!
    expect(c.hints.map((h) => h.key)).toEqual(["hint_lesson"])
    expect(c.total).toBe(0)
    expect(c.red).toBe(false)
    expect(c.stages).toHaveLength(0)
  })
  it("rows the page draws itself still count toward their pile", () => {
    expect(buildPiles([], { impact: 2 }).find((p) => p.key === "impact")!.total).toBe(2)
  })
  it("registry: a new feature's topic that declares its pile shows up without touching desk.ts; one that declares nothing is reported", () => {
    const newTopic: Topic = { ...t("brand_new_work", 3), pile: "customer" }
    const customer = buildPiles([t("renewal", 1), newTopic]).find((p) => p.key === "customer")!
    expect(customer.stages.map((s) => s.key)).toEqual(["renewal", "brand_new_work"]) // listed story first, then the declared one
    expect(customer.total).toBe(4)
    expect(unplacedTopics([t("renewal", 1), newTopic, t("orphan", 2)]).map((x) => x.key)).toEqual(["orphan"])
  })
  it("rows of one story are ONE row: counts add, parts are told small, red if any part is, the link goes to the first part with work", () => {
    const money = (k: string, n: number, href: string): Topic => ({ key: k, group: "money", title: k, detail: "", count: n, href })
    const f = buildPiles([money("invoice_sent_waiting", 16, "/a"), money("invoice_due_soon", 3, "/a"), money("cc_decide", 1, "/c1"), money("cc_writeoff", 1, "/c2"), money("cc_noinvoice", 2, "/c3"), money("invoice_overdue", 7, "/o")]).find((p) => p.key === "finance")!
    expect(f.stages.map((s) => [s.title, s.count])).toEqual([["รอผู้ปกครองจ่าย", 19], ["invoice_overdue", 7], ["CC ที่ต้องจัดการ", 4]])
    expect(f.stages[0].sub).toBe("ใกล้ครบ 3")
    expect(f.stages[2].red).toBe(true)
    expect(f.stages[2].href).toBe("/c1")
    expect(f.total).toBe(30)
  })
})
