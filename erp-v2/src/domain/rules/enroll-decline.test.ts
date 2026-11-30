import { describe, expect, it } from "vitest"
import { buildFormItems } from "./form-hub"
import { canDecline, declineLabel, declineSummary, ENROLL_DECLINE_REASONS } from "./enroll-decline"

describe("Enroll Form — parent sends the invoice back (2026-11-30)", () => {
  it("needs at least one reason; \"other\" also needs a note", () => {
    expect(canDecline({ reasons: [] })).toBe(false)
    expect(canDecline({ reasons: ["start"] })).toBe(true)
    expect(canDecline({ reasons: ["other"] })).toBe(false)
    expect(canDecline({ reasons: ["other"], note: "  " })).toBe(false)
    expect(canDecline({ reasons: ["other"], note: "ขอคุยก่อน" })).toBe(true)
    expect(canDecline({ reasons: ["course", "other"], note: "x" })).toBe(true)
  })
  it("every reason has TH / EN / JA words", () => {
    for (const r of ENROLL_DECLINE_REASONS) { expect(r.th && r.en && r.ja).toBeTruthy(); expect(declineLabel(r.id, "en")).toBe(r.en) }
  })
  it("staff get one short Thai line", () => {
    expect(declineSummary({ reasons: ["start", "course"], note: "อยากเริ่มวันที่ 15" })).toBe('ต้องการแก้วันเริ่มเรียน, ต้องการแก้คอร์สเรียน — "อยากเริ่มวันที่ 15"')
    expect(declineSummary({ reasons: ["price"] })).toBe("ราคา / ส่วนลด ไม่ตรงที่คุยกัน")
  })
  it("a declined answer waits for staff on the form card and says why", () => {
    const base = { family: { id: "f1", enrollWaiting: false }, kids: [], invoices: [], responses: [], formNames: {}, surveys: [] }
    const sends = [{ id: "s1", kind: "enroll", familyId: "f1", token: "t1", title: "ใบสมัครเรียน", studentIds: [], sentAt: "2026-11-30T09:00:00Z", invoiceIds: ["i1"] }] as never
    const it1 = buildFormItems({ ...base, sends, enrollSubs: [{ id: "e1", token: "t1", status: "pending", submittedAt: "2026-11-30T10:00:00Z", declined: { reasons: ["days"], note: "เวลาไม่ตรง" } }] })[0]
    expect(it1.stage).toBe("needs_review")
    expect(it1.summary).toContain("ไม่โอเค")
    expect(it1.summary).toContain("เวลาไม่ตรง")
    const it2 = buildFormItems({ ...base, sends, enrollSubs: [{ id: "e1", token: "t1", status: "rejected", submittedAt: "2026-11-30T10:00:00Z", declined: { reasons: ["days"] } }] })[0]
    expect(it2.stage).toBe("done")
    expect(it2.summary).toContain("ปิดเรื่อง")
  })
})
