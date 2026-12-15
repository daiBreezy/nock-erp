import { describe, expect, it } from "vitest"
import type { MessageLogEntry, SuggestCtx } from "./suggestions"
import { alreadySent, caseSuggestions, resendOn, suggestChips } from "./suggestions"
import type { Entitlement, Holiday, Session } from "../types"

const today = "2026-12-15"
const kid = { id: "s1", nickname: "ต้น" }
const sess = (o: Partial<Session>): Session => ({ id: "x", branchId: "br_thl", classId: null, subject: "คณิต", date: "2026-12-16", start: "16:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: null, studentIds: ["s1"], trial: false, customized: false, cancelled: false, ...o }) as Session
const ent = (o: Partial<Entitlement> = {}): Entitlement => ({ id: "e1", studentId: "s1", courseId: "c1", subjects: ["คณิต"], classIds: [], invoiceId: null, kind: "sessions", from: "2026-10-01", to: "2027-01-31", sessionsTotal: 10, ...o }) as Entitlement
const ctx = (o: Partial<SuggestCtx> = {}): SuggestCtx => ({
  today, brand: "nockacademy", branchId: "br_thn", kids: [kid], sessions: [], attendance: [], classes: [], entitlements: [], courses: [{ id: "c1", name: "คณิต ป.5" }],
  holidays: [], teachers: [{ id: "t1", nickname: "ครูได" }], thresholds: { low: 2, days: 7 }, log: [], ...o,
})
const entry = (o: Partial<MessageLogEntry>): MessageLogEntry => ({ id: "l1", conversationId: "cv1", key: "k", kind: "renewal", text: "", at: "2026-12-14T03:00:00.000Z", by: "u1", ...o })

describe("suggestion chips", () => {
  it("first class tomorrow → one chip carrying the full text; a second session later is not 'first'", () => {
    const c = ctx({ sessions: [sess({ date: "2026-12-16" }), sess({ id: "y", date: "2026-12-23" })] })
    const r = caseSuggestions(c)
    expect(r).toHaveLength(1)
    expect(r[0].kind).toBe("firstClass")
    expect(r[0].text).toContain("พรุ่งนี้เป็นวันเรียนวันแรกของต้น")
    expect(r[0].text).toContain("16:00")
  })
  it("not the first class (an earlier session exists) or not tomorrow → no chip", () => {
    expect(caseSuggestions(ctx({ sessions: [sess({ id: "a", date: "2026-12-01" }), sess({ date: "2026-12-16" })] }))).toHaveLength(0)
    expect(caseSuggestions(ctx({ sessions: [sess({ date: "2026-12-18" })] }))).toHaveLength(0)
  })
  it("a cancelled session never counts", () => {
    expect(caseSuggestions(ctx({ sessions: [sess({ cancelled: true })] }))).toHaveLength(0)
  })
  it("a session pack with 2 sessions left → renewal chip naming the course and the count", () => {
    const sessions = Array.from({ length: 8 }, (_, i) => sess({ id: `p${i}`, date: `2026-11-${String(i + 1).padStart(2, "0")}` }))
    const attendance = sessions.map((s) => ({ id: s.id, sessionId: s.id, studentId: "s1", status: "present" })) as never
    const r = caseSuggestions(ctx({ sessions, attendance, entitlements: [ent()] }))
    const ren = r.find((x) => x.kind === "renewal")
    expect(ren?.labelArgs).toEqual(["ต้น", "2"])
    expect(ren?.text).toContain("คณิต ป.5")
  })
  it("a holiday in 2 days with a class → chip; with no class that day → none", () => {
    const h = { id: "h1", branchId: null, date: "2026-12-17", name: "วันหยุดทดสอบ", category: "company" } as Holiday
    expect(caseSuggestions(ctx({ holidays: [h], sessions: [sess({ date: "2026-12-17" })] })).some((x) => x.kind === "holiday")).toBe(true)
    expect(caseSuggestions(ctx({ holidays: [h], sessions: [sess({ date: "2026-12-18" })] })).some((x) => x.kind === "holiday")).toBe(false)
  })
  it("sent once → hidden; renewal comes back after 3 days, first-class never", () => {
    const now = new Date("2026-12-15T09:00:00.000Z")
    expect(alreadySent([entry({ key: "k", kind: "firstClass" })], "cv1", "k", "firstClass", new Date("2027-03-01"))).not.toBeNull()
    expect(alreadySent([entry({})], "cv1", "k", "renewal", now)).not.toBeNull()
    expect(alreadySent([entry({})], "cv1", "k", "renewal", new Date("2026-12-18T04:00:00.000Z"))).toBeNull()
    expect(alreadySent([entry({})], "cv2", "k", "renewal", now)).toBeNull()
    expect(resendOn(entry({}))).toBe("2026-12-17")
    expect(resendOn(entry({ kind: "firstClass" }))).toBeNull()
  })
  it("suggestChips drops what the Log says was sent", () => {
    const c = ctx({ sessions: [sess({})] })
    const [s] = caseSuggestions(c)
    expect(suggestChips(c, "cv1", new Date())).toHaveLength(1)
    expect(suggestChips({ ...c, log: [entry({ key: s.key, kind: "firstClass" })] }, "cv1", new Date())).toHaveLength(0)
  })
})
