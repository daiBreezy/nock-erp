import { interestCourseIdsFor } from "./crm"
// Regression tests: each case reproduces a bug found on Dev staging and proves the rule prevents it.
import { describe, expect, it } from "vitest"
import { agoLabel } from "../dates"
import { catalogInterests } from "./catalog"
import type { ExamResult, ExamTerm, DevTicket, NockAnswer, NockQuestion, Role, Assessment, Attendance, Branch, BusAddOn, CreditNote, LessonSummary, Course, Entitlement, Conversation, Family, FormSubmission, Lead, Student, Seat, FormOfferSlot, Holiday, Invoice, Klass, Session, Staff, StudentLeave, Weekday } from "../types"
import { applyClassEdit, applyToSessions, canChangeTeachers, canMoveToClass, canUndoClassMove, canRescheduleStudent, movesOf, mondayOf, removedWithClass, canSave, closesBranch, holidayImpact, setBranchBrands, sameDayInYears, missingSeriesRows, holidayForBrand, hoursFor, isHoliday, overlappingRows, periodsIn, introducedConflicts, editSingleSession, findConflicts, generateSessions, moveSession, sessionState, validateClass, workState } from "./scheduling"
import { leaveUnlimited, activeLeave, nextClassDates, teacherLeaveCancels, leaveRunSessions, balance, studentState, leaveLedger, packageCovers, canMark, canSaveLeave, coveringEntitlement, effectiveTo, leavesUsed, lowBalanceAlert, removeFromClass, renewalFollowUpDue, resolveEntitlements } from "./attendance"
import { bestPromotion, duplicateBusDay, billedOn, busAddOnAmount, pendingBusAddOns, validateBusAddOn, carriedMinutes, weekKey, classOptionsFor, defaultAdvance, entryFeeWaiver, invoiceSessionDates, invoiceTotals, validateInvoiceDraft, canApprove, canConfirmPayment, canForceApprove, canForceConfirmPayment, canSend, canVoid, isBackdated, defaultBusLegs, setAllBusLegs, usesNoBus, busTotal, nextInvoiceNumber, quoteCourse, roundUpTo, familyPromotion, receiptNumberOf, lastNoteFor, renumberDocuments, renewalCandidates, renewalDraft, bestBonusHours, FAMILY_PROMO_TIERS } from "./billing"
import { can } from "./permissions"
import { canDeleteCourse, chartPrice, defaultCourseName, filterCourses, validateCourse } from "./course"
import { brandPriceUnits, brandUsesBus, busRate, copyHours, gradeLabel, subjectLabel, priceOf, priceRange, setPrice, validateBranchInfo, validateDurations, validateHoliday, THAI_HOLIDAYS_FIXED, THAI_HOLIDAYS_MOVING, validatePromotion, validateSpecialPeriods, everyDay, subjectAbbr } from "./settings"
import { forceAudience, isUnread, messageAudience, noteRecipients, notify, validateMessage, visibleTo } from "./notifications"
import * as Sum from "./summaries"
import * as Pay from "./billing"
import { chatDayLabel, conversationType, groupByDay } from "./inbox"
import { composeAddress } from "./address"
import { addressFromNominatim } from "../../lib/reverse-geocode"
import { keepLineLinks, withoutLineLink } from "../../store/keep-line-links"
import { findFamilyDuplicates, findStudentDuplicates, familyFromLead, familyFromSubmission, familyNameFor, splitName, joinName, futureSessionsOf, matchExistingFamily, mergeSubmission, nicknameFrom, searchStudents, studentLabel, submissionChanges, uniqueFamilies, validateFamily, validateStaff, validateStudent } from "./people"
import { suggestFixes } from "./suggest"
import { childGradesOf, flatFromKids, leadKids, advanceStage, canSetStage, daysAgo, groupOf, leadFromSubmission, restoreStage, siblingLead, validateLead } from "./crm"
import { isAssessmentSession, allAssessmentsAttended, APPROVE_STAGE, assessmentsFollowSessions, ATTENDED_STAGE, buildFormPrefill, commonSlots, buildCombinedSessionDraft, buildSessionDraftFromSlot, findOfferSlots, lastAssessmentDate, openHourStarts, planApproval, priorApproval, sessionKindLabel, slotClashes, picksClash, canEditTogether, freeTeachersAt } from "./forms"
import { customerRows, filterCustomers } from "./customers"
import { invoiceMessage, invoiceBundleMessage, receiptMessage, voidMessage, familyReceiptMessage } from "./messages"
import * as Refund from "./refunds"
import * as Doc from "./documents"
import * as Seats from "./seats"
import * as ExamR from "./exams"
import * as Les from "./lessons"
import * as Sch from "./scheduling"
import * as NockR from "./nock"
import * as DevR from "./dev-tickets"
import { courseSeats } from "./course"
import * as Rep from "./reports"
import * as Loss from "./loss"
import * as Survey from "./survey"
import { courseSummaryMessage, formLinkMessage, summaryMessage } from "./messages"
import { awardFor, pointsByTeacher, suggestReferrers } from "./referral"
import { isDefaultPresent, isEffectivelyPresent, unsettledPresent } from "./attendance"
import { withFamilyNames } from "@/store/family-names"
import { familyThai, familyCore } from "./people"
import { ROLE_PERMISSIONS } from "./permissions"
import { applyRollover, nextGrade, rolloverDate, rolloverState } from "./rollover"
import { transferConflicts } from "./people"
import * as People from "./people"
import * as FamilyOv from "./family-overview"

const hours = { open: "09:00", close: "20:00" }
const branch: Branch = {
  id: "b1", code: "TST", name: "Test", brand: "nockacademy", branchNo: "002", province: "BKK",
  rooms: [{ id: "r1", name: "Room 1" }, { id: "r2", name: "Room 2" }],
  hours: { 0: null, 1: hours, 2: hours, 3: hours, 4: hours, 5: hours, 6: hours } as Record<Weekday, typeof hours | null>,
  subjects: ["Maths"], grades: ["P5"], defaultSessionMinutes: 60, busFeePerLeg: 150, specialPeriods: [], fees: [], promotions: [],
  active: true, phones: [], socials: [], packageDurations: { hour: [12, 24], week: [4] }, priceChart: [],
  bankAccount: { bank: "", branchName: "", name: "", number: "" }, lineOaConnected: false,
  lineOa: { channelId: "", botBasicId: "", addFriendUrl: "" },
}
const staff = (id: string, roles: Staff["roles"]): Staff => ({ id, name: id, nickname: id, roles, branchIds: ["b1"], subjects: ["Maths"], active: true, canLogin: true })
const director = staff("dir", ["director"]), admin = staff("adm", ["admin"]), manager = staff("mgr", ["manager"]), teacher = staff("t1", ["teacher"])
const holidays: Holiday[] = [{ id: "h1", branchId: "b1", date: "2026-10-13", name: "Holiday", category: "branch" }]
let n = 0
const id = () => `s${++n}`
const klass = (p: Partial<Klass> = {}): Klass => ({
  id: "k1", branchId: "b1", name: "Maths", subject: "Maths", grades: ["P5"], kind: "learning", type: "group", courseId: null,
  teacherId: "t1", coTeacherIds: [], roomId: "r1", weekday: 2, start: "10:00", minutes: 60, startDate: "2026-09-29", active: true, studentIds: ["a"], ...p,
})
const monthPkg: Course = { id: "c1", branchId: "b1", name: "Maths P5", kind: "single", format: "group", subjects: ["Maths"], grades: ["P5"], unit: "month", duration: 1, price: 4500, courseFee: 0, active: true }

describe("scheduling", () => {
  it("A1: 8 weekly sessions skipping holidays", () => {
    const s = generateSessions(klass(), holidays, id)
    expect(s).toHaveLength(7)
    expect(s.map((x) => x.date)).not.toContain("2026-10-13")
    expect(s[0].studentIds).toEqual(["a"]) // B1
  })

  it("B5/C2: state comes from the clock only", () => {
    const [s] = generateSessions(klass(), [], id)
    expect(sessionState(s, new Date(2026, 8, 29, 9, 0))).toBe("upcoming")
    expect(sessionState(s, new Date(2026, 8, 29, 10, 30))).toBe("live")
    expect(sessionState(s, new Date(2026, 8, 29, 15, 0))).toBe("ended")
    expect(sessionState(s, new Date(2026, 8, 30, 8, 0))).toBe("closed")
  })

  it("A4 (owner 2026-09-30): class size is a soft limit — warn above 3 for private, above 6 otherwise, never block", () => {
    const issues = validateClass({ ...klass({ type: "single", studentIds: ["a", "b", "c", "d"] }) }, { branch, staff: [teacher], sessions: [], holidays })
    expect(issues.find((i) => i.field === "studentIds")?.level).toBe("warn")
    expect(canSave(issues)).toBe(true)
    expect(validateClass({ ...klass({ type: "single", studentIds: ["a", "b"] }) }, { branch, staff: [teacher], sessions: [], holidays }).some((i) => i.field === "studentIds")).toBe(false)
  })

  it("A5: third parallel class blocked when branch has 2 rooms", () => {
    const existing = [
      ...generateSessions(klass({ id: "x", teacherId: null, roomId: "r1" }), [], id),
      ...generateSessions(klass({ id: "y", teacherId: null, roomId: "r2" }), [], id),
    ]
    const issues = validateClass(klass({ teacherId: null, roomId: null }), { branch, staff: [], sessions: existing, holidays: [] })
    expect(issues.some((i) => i.message.includes("ห้องเต็ม"))).toBe(true)
    expect(canSave(issues)).toBe(false)
  })

  it("A7 / B2: closed day warns red, outside hours warns amber — both can be saved (owner 2026-10-09)", () => {
    const closed = validateClass(klass({ weekday: 0, startDate: "2026-10-04" }), { branch, staff: [teacher], sessions: [], holidays: [] })
    expect(closed.find((i) => i.field === "start")).toMatchObject({ level: "warn", tone: "red" })
    expect(canSave(closed)).toBe(true)
    const late = validateClass(klass({ start: "19:30" }), { branch, staff: [teacher], sessions: [], holidays: [] })
    expect(late.find((i) => i.field === "start")).toMatchObject({ level: "warn", tone: "amber" })
    expect(canSave(late)).toBe(true)
  })

  it("A8: class edit never rewrites started or attended sessions", () => {
    const sessions = generateSessions(klass(), [], id)
    const att: Attendance[] = [{ sessionId: sessions[1].id, studentId: "a", status: "leave", markedBy: "t1", markedAt: "" }]
    const now = new Date(2026, 8, 29, 12, 0) // after the first session
    const r = applyClassEdit(klass(), { start: "16:00" }, sessions, now, att)
    expect(r.sessions[0].start).toBe("10:00") // ended
    expect(r.sessions[1].start).toBe("10:00") // has attendance
    expect(r.sessions[2].start).toBe("16:00")
    expect(r.kept).toBe(2)
  })

  it("B3: editing one session never duplicates it", () => {
    const sessions = generateSessions(klass(), [], id)
    const edited = sessions.map((s, i) => (i === 1 ? editSingleSession(s, { start: "17:00" }) : s))
    expect(edited).toHaveLength(sessions.length)
    expect(edited.filter((s) => s.date === sessions[1].date)).toHaveLength(1)
    expect(edited[1].customized).toBe(true)
  })

  it("E4/E5: conflicts detected even for sessions without a teacher", () => {
    const mk = (i: string, teacherId: string | null, roomId: string | null): Session => ({ ...generateSessions(klass({ id: i, teacherId, roomId }), [], id)[0] })
    const c = findConflicts([mk("a", "t1", "r1"), mk("b", null, null), mk("c", null, "r1")], branch, [teacher])
    expect(c.some((x) => x.kind === "rooms_full")).toBe(true)
    expect(c.some((x) => x.kind === "room")).toBe(true)
  })
})

describe("attendance", () => {
  const [s] = generateSessions(klass(), [], id)
  it("owner 2026-11-02: attendance can be edited any time — before, during and after the class (even a closed one)", () => {
    expect(canMark(s, "present", new Date(2026, 8, 28, 9, 0)).ok).toBe(true)
    expect(canMark(s, "leave", new Date(2026, 8, 28, 9, 0)).ok).toBe(true)
    // a session days in the past ("closed") is still editable now (lock is by sent-summary, not by time)
    expect(canMark(s, "present", new Date(2026, 9, 1, 9, 0)).ok).toBe(true)
  })

  it("F1: removing a student clears future sessions", () => {
    const sessions = generateSessions(klass(), [], id)
    const r = removeFromClass(klass(), "a", sessions, new Date(2026, 9, 1))
    expect(r.sessions[0].studentIds).toEqual(["a"]) // past stays
    expect(r.sessions.slice(1).every((x) => !x.studentIds.includes("a"))).toBe(true)
  })

  it("F4: no low-session alert for subscriptions", () => {
    const e = { id: "e", studentId: "a", courseId: "c", subjects: ["Maths"], classIds: ["k1"], invoiceId: "i", kind: "subscription" as const, from: "2026-09-01", to: "2026-12-31", sessionsTotal: 1 }
    expect(lowBalanceAlert(e, balance(e, [], []), "2026-09-24")).toBeNull()
  })

  it("owner 2026-10-06: renewalFollowUpDue hides a student until the date they asked to be tried again", () => {
    const fu = (nextTryOn?: string) => ({ id: "rfu1", at: "2026-10-01T10:00:00.000Z", by: "u1", channel: "call" as const, result: "no_answer" as const, nextTryOn })
    expect(renewalFollowUpDue({ renewalFollowUps: undefined }, "2026-10-06")).toBe(true) // never contacted — always due
    expect(renewalFollowUpDue({ renewalFollowUps: [fu()] }, "2026-10-06")).toBe(true) // contacted, no date chosen — still due
    expect(renewalFollowUpDue({ renewalFollowUps: [fu("2026-10-10")] }, "2026-10-06")).toBe(false) // snoozed
    expect(renewalFollowUpDue({ renewalFollowUps: [fu("2026-10-10")] }, "2026-10-10")).toBe(true) // the day arrives
  })

  describe("student leave (long leave excluded from leave quota, extends course end dates)", () => {
    const sessions = generateSessions(klass(), [], id)
    const e = { id: "e", studentId: "a", courseId: "c", subjects: ["Maths"], classIds: ["k1"], invoiceId: "i", kind: "sessions" as const, from: "2026-09-01", to: "2026-12-31", sessionsTotal: 5 }
    const leave: StudentLeave = { id: "lv1", studentId: "a", from: "2026-10-01", to: "2026-10-05", reason: "ไปต่างประเทศ", createdBy: "adm", createdAt: "" }
    const leaveAtt: Attendance = { sessionId: sessions[0].id, studentId: "a", status: "leave", markedBy: "t1", markedAt: "" } // sessions[0] date 2026-09-29, before the leave range

    it("effectiveTo extends `to` by the leave's day-span only when the leave overlaps the entitlement's window", () => {
      expect(effectiveTo(e, [leave])).toBe("2027-01-05") // 5 inclusive days (Oct 1-5) added to Dec 31
      const outside = { ...leave, from: "2027-02-01", to: "2027-02-05" } // after e.to — no overlap
      expect(effectiveTo(e, [outside])).toBe(e.to)
      expect(effectiveTo(e, [])).toBe(e.to)
    })

    it("resolveEntitlements patches `to` on the matching student only", () => {
      const other = { ...e, id: "e2", studentId: "b" }
      const [ra, rb] = resolveEntitlements([e, other], [leave])
      expect(ra.to).toBe("2027-01-05")
      expect(rb.to).toBe(other.to) // unaffected student
    })

    it("activeLeave matches only within [from, to], inclusive", () => {
      expect(activeLeave("a", "2026-09-30", [leave])).toBeUndefined()
      expect(activeLeave("a", "2026-10-01", [leave])).toBe(leave)
      expect(activeLeave("a", "2026-10-05", [leave])).toBe(leave)
      expect(activeLeave("a", "2026-10-06", [leave])).toBeUndefined()
    })

    it("leavesUsed excludes a leave mark whose session date falls inside an active leave range", () => {
      expect(leavesUsed(e, sessions, [leaveAtt])).toBe(1) // no leaves[] passed — counts normally
      expect(leavesUsed(e, sessions, [leaveAtt], [leave])).toBe(1) // session date (Sep 29) is outside this leave's range
      const sessInRange = { ...sessions[0], id: "s_in", date: "2026-10-01" }
      const attInRange: Attendance = { sessionId: "s_in", studentId: "a", status: "leave", markedBy: "t1", markedAt: "" }
      expect(leavesUsed(e, [...sessions, sessInRange], [attInRange], [leave])).toBe(0)
    })

    it("canSaveLeave blocks roles without the permission (teacher)", () => {
      expect(canSaveLeave(teacher, "2026-10-01", "2026-10-05", "ป่วยหนัก").ok).toBe(false)
    })

    it("canSaveLeave requires a valid date range and a non-empty reason", () => {
      expect(canSaveLeave(admin, "2026-10-05", "2026-10-01", "อุบัติเหตุ").ok).toBe(false) // to < from
      expect(canSaveLeave(admin, "2026-10-01", "2026-10-05", "").ok).toBe(false)
      expect(canSaveLeave(admin, "2026-10-01", "2026-10-05", "   ").ok).toBe(false)
      expect(canSaveLeave(admin, "2026-10-01", "2026-10-05", "อุบัติเหตุ").ok).toBe(true)
    })

    it("Admin or Manager can save directly — no escalation needed", () => {
      expect(canSaveLeave(admin, "2026-10-01", "2026-10-05", "ไปต่างประเทศ").ok).toBe(true)
      expect(canSaveLeave(manager, "2026-10-01", "2026-10-05", "ไปต่างประเทศ").ok).toBe(true)
    })
  })
})

describe("billing", () => {
  it("BL-2/BL-3: 2 months from 29 Sep = 4 sessions, 4 hours, 30% + 100%", () => {
    const r = quoteCourse({ course: monthPkg, klasses: [klass()], startDate: "2026-09-29", periods: 2, holidays })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.sessions).toEqual(["2026-09-29", "2026-10-06", "2026-10-20", "2026-10-27"])
    expect(r.value.skipped).toEqual(["2026-10-13"])
    expect(r.value.hours).toBe(4)
    expect(r.value.to).toBe("2026-10-31")
    expect(r.value.periods.map((p) => p.amount)).toEqual([1350, 4500])
  })

  it("BL-5: periods below 1 rejected", () => {
    expect(quoteCourse({ course: monthPkg, klasses: [klass()], startDate: "2026-09-29", periods: -1, holidays }).ok).toBe(false)
  })

  // owner Row 34 (2026-10-28): Liclass rounds the invoice total up to the next ฿10 (3,524 → 3,530), NockAcademy exact
  it("Row 34: Liclass rounds the invoice total up to the nearest ฿10", () => {
    expect(roundUpTo(3524, 10)).toBe(3530)
    expect(roundUpTo(3530, 10)).toBe(3530)
    expect(roundUpTo(0, 10)).toBe(0)
    const inv: Invoice = { id: "i", branchId: "b1", studentId: "a", number: null, lines: [], bus: [], bookFee: 3524, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] }
    const base = { courses: [], classes: [], holidays: [] }
    const na = invoiceTotals(inv, { ...base, branch })
    expect(na.total).toBe(3524)
    expect(na.rounding).toBe(0)
    const li = invoiceTotals(inv, { ...base, branch: { ...branch, brand: "liclass" } })
    expect(li.total).toBe(3530)
    expect(li.rounding).toBe(6)
  })

  it("BL-6: bus legs opt-in", () => {
    expect(busTotal(defaultBusLegs(["2026-09-29", "2026-10-06"], false), 150)).toBe(0)
    expect(busTotal(defaultBusLegs(["2026-09-29", "2026-10-06"], true), 150)).toBe(600)
  })

  it("BL-9: sequential numbers per branch and month", () => {
    // yymmdd(พ.ศ.)-business-branch-running (owner 2026-09-30): runs per day per business + branch
    expect(nextInvoiceNumber("INV", branch, "2026-09-30", ["INV-NAS-TST-690930-003", "INV-NAS-TST-690929-009", "INV-LIS-TST-690930-007", null])).toBe("INV-NAS-TST-690930-004")
    expect(nextInvoiceNumber("INV", { ...branch, brand: "liclass" }, "2026-09-30", ["INV-NAS-TST-690930-003"])).toBe("INV-LIS-TST-690930-001")
    expect(nextInvoiceNumber("CN", branch, "2026-10-01", ["INV-NAS-TST-690930-003"])).toBe("CN-NAS-TST-691001-001")
    // the owner's example: INV-LIS-TL-691105-002 · the receipt carries the same number with RC-
    expect(nextInvoiceNumber("INV", { brand: "liclass", code: "TL" }, "2026-11-05", ["INV-LIS-TL-691105-001"])).toBe("INV-LIS-TL-691105-002")
    expect(receiptNumberOf("INV-LIS-TL-691105-002")).toBe("RC-LIS-TL-691105-002")
  })

  const inv = (p: Partial<Invoice> = {}): Invoice => ({
    id: "i", branchId: "b1", studentId: "a", number: "INV-TST-2609-0001", lines: [], bus: [], bookFee: 0, advance: [],
    concession: null, noteToParent: "", status: "pending_approval", pdf: "ready", createdBy: "adm", createdAt: "", payments: [], ...p,
  })
  it("BL-14: creator and teachers cannot approve", () => {
    expect(canApprove(inv(), admin).ok).toBe(false)
    expect(canApprove(inv(), teacher).ok).toBe(false)
    expect(canApprove(inv(), director).ok).toBe(true)
  })
  it("BL-16: sending requires approval and a note", () => {
    expect(canSend(inv({ status: "approved" })).ok).toBe(false)
    expect(canSend(inv({ status: "approved", noteToParent: "โปรดชำระ" })).ok).toBe(true)
  })
  it("BL-7: void requires a reason and no payments", () => {
    expect(canVoid(inv(), " ").ok).toBe(false)
    expect(canVoid(inv({ payments: [{ id: "p", amount: 1, method: "cash", reference: "", recordedBy: "adm", recordedAt: "" }] }), "x").ok).toBe(false)
  })
  it("BL-18: recorder cannot confirm own payment", () => {
    expect(canConfirmPayment({ recordedBy: "adm" }, admin, "b1").ok).toBe(false)
    expect(canConfirmPayment({ recordedBy: "adm" }, director, "b1").ok).toBe(true)
  })
  it("owner 2026-09-26: approvers act only on their own branch — Director / Super Admin on any, Area Manager in their area (2026-10-09)", () => {
    const other = inv({ branchId: "b2" })
    const mgr = staff("mgr", ["manager"])
    expect(canApprove(inv(), mgr).ok).toBe(true)
    expect(canApprove(other, mgr).ok).toBe(false)
    expect(canConfirmPayment({ recordedBy: "adm" }, mgr, "b2").ok).toBe(false)
    expect(canApprove(other, { ...staff("am", ["area_manager"]), areaBranchIds: ["b1", "b2"] }).ok).toBe(true)
    expect(canApprove(other, { ...staff("am", ["area_manager"]), areaBranchIds: ["b1"] }).ok).toBe(false)
    expect(canApprove(other, staff("sa", ["super_admin"])).ok).toBe(true)
    expect(canApprove(other, director).ok).toBe(true)
  })
  it("owner 2026-09-26: teachers cannot create invoices at all", () => {
    expect(can(teacher, "billing.manage")).toBe(false)
    expect(can(teacher, "billing.approve")).toBe(false)
    expect(can(staff("am", ["area_manager"]), "billing.manage")).toBe(true)
  })
})

describe("permissions & summaries", () => {
  it("G2/G3: teachers have no billing or export", () => {
    expect(can(teacher, "billing.view")).toBe(false)
    expect(can(teacher, "student.export")).toBe(false)
    expect(can(director, "billing.approve")).toBe(true)
  })
  const summary = { id: "x", sessionId: "s", studentId: "a", text: "ok", status: "submitted" as const, authorId: "dir", lastEditorId: "dir", history: [] }
  it("D8: author cannot approve own summary", () => {
    expect(Sum.canApprove(summary, director).ok).toBe(false)
    expect(Sum.canApprove(summary, admin).ok).toBe(true)
  })
  it("D4 (owner 2026-10-09): an approved summary is locked — no edit, no sending back", () => {
    const approved = { ...summary, status: "approved" as const }
    expect(Sum.canEdit(approved, director).ok).toBe(false)
    expect(Sum.canRequestChanges(approved, admin).ok).toBe(false)
    expect(Sum.canRequestChanges(summary, admin).ok).toBe(true)
  })
  it("D5: cannot send before approval; reports undelivered without LINE", () => {
    expect(Sum.canSend(summary, []).ok).toBe(false)
    const r = Sum.canSend({ ...summary, status: "approved" }, [{ name: "p", phone: "", lineLinked: false, primary: true }])
    expect(r.ok && r.value.delivered).toBe(false)
  })
  it("owner 2026-11-13: an approved summary can be kept as History without sending; only after approval", () => {
    expect(Sum.canKeep(summary).ok).toBe(false) // draft
    expect(Sum.canKeep({ ...summary, status: "submitted" }).ok).toBe(false)
    expect(Sum.canKeep({ ...summary, status: "approved" }).ok).toBe(true)
    const kept = { ...summary, status: "sent" as const, toParent: false }
    expect(Sum.keptOnly(kept)).toBe(true)
    expect(Sum.keptOnly({ ...summary, status: "sent" as const })).toBe(false) // sent to the parent as before
    expect(Sum.summaryLabel(kept)).toBe("เก็บเป็น History")
    expect(Sum.summaryLabel({ ...summary, status: "sent" as const })).toBe("ส่งแล้ว")
  })
  it("owner 2026-10-06: courseSummaryDue — only once the package is ending soon or already over, not partway through", () => {
    expect(Sum.courseSummaryDue({ to: "2026-11-01" }, "2026-10-06", 14)).toBe(false) // 26 days left — too early
    expect(Sum.courseSummaryDue({ to: "2026-10-15" }, "2026-10-06", 14)).toBe(true) // 9 days left — within the window
    expect(Sum.courseSummaryDue({ to: "2026-09-01" }, "2026-10-06", 14)).toBe(true) // already over
  })
  it("owner 2026-10-06: a CourseSummary shares the same maker-checker rules as a LessonSummary (same status/authorId/lastEditorId shape)", () => {
    const cs = { id: "cs1", entitlementId: "e1", studentId: "a", overallProgress: "ok", toImprove: "", strengths: "", status: "submitted" as const, authorId: "dir", lastEditorId: "dir", history: [] }
    expect(Sum.canApprove(cs, director).ok).toBe(false) // author can't approve own
    expect(Sum.canApprove(cs, admin).ok).toBe(true)
  })
  it("owner 2026-10-06: courseSummaryDeadline — 7 days after the round ends, same shape as sendDeadline", () => {
    const d = Sum.courseSummaryDeadline({ to: "2026-10-01" }, new Date(2026, 9, 6, 10, 0))
    expect(d).toEqual({ deadline: "2026-10-08", overdue: false, daysLeft: 2 })
    expect(Sum.courseSummaryDeadline({ to: "2026-09-01" }, new Date(2026, 9, 6, 10, 0)).overdue).toBe(true)
  })
  it("owner 2026-10-06: entitlementRounds collapses back-to-back renewals of the same course into one round — a real gap (> LOST_AFTER_DAYS) starts a new one", () => {
    // the owner's own case: 11 monthly entitlements for one student/course, 3 real gaps (~2 months each)
    const e = (id: string, from: string, to: string) => ({ id, studentId: "stu_h222", courseId: "co_math5", from, to })
    const ents = [
      e("en_0", "2025-07-10", "2025-08-08"), e("en_1", "2025-08-09", "2025-09-07"), e("en_2", "2025-09-08", "2025-10-07"), e("en_3", "2025-10-08", "2025-11-06"),
      e("en_4", "2026-01-12", "2026-02-10"), e("en_5", "2026-02-11", "2026-03-12"), e("en_6", "2026-03-13", "2026-04-11"),
      e("en_7", "2026-06-01", "2026-06-30"), e("en_8", "2026-07-01", "2026-07-30"), e("en_9", "2026-07-31", "2026-08-29"), e("en_10", "2026-08-30", "2026-09-28"),
    ]
    const rounds = Sum.entitlementRounds(ents)
    expect(rounds.length).toBe(3)
    expect(rounds.map((r) => r.entitlementIds.length)).toEqual([4, 3, 4])
    expect(rounds.map((r) => r.representativeId)).toEqual(["en_3", "en_6", "en_10"])
    expect(rounds[0]).toMatchObject({ from: "2025-07-10", to: "2025-11-06" })
    // two different courses for the same student never merge into one round
    const twoCourses = [e("en_a", "2026-01-01", "2026-01-31"), { ...e("en_b", "2026-02-01", "2026-02-28"), courseId: "co_eng5" }]
    expect(Sum.entitlementRounds(twoCourses).length).toBe(2)
  })
  it("owner 2026-10-06: draftCourseSummary gathers the session notes into Overall Progress, and sorts the same notes into Strengths / To Improve by a fixed keyword match", () => {
    expect(Sum.draftCourseSummary([])).toEqual({ overallProgress: "", toImprove: "", strengths: "" })
    const d = Sum.draftCourseSummary([{ text: "ทำโจทย์ได้ดี มั่นใจขึ้นมาก" }, { text: "  " }, { text: "ยังสับสนเรื่องเศษส่วน ควรฝึกเพิ่ม" }])
    expect(d.overallProgress).toBe("สรุปจาก 2 คาบ: ทำโจทย์ได้ดี มั่นใจขึ้นมาก · ยังสับสนเรื่องเศษส่วน ควรฝึกเพิ่ม")
    expect(d.strengths).toBe("ทำโจทย์ได้ดี มั่นใจขึ้นมาก")
    expect(d.toImprove).toBe("ยังสับสนเรื่องเศษส่วน ควรฝึกเพิ่ม")
  })
})

describe("drag & drop, co-teachers, card state", () => {
  it("move 'one' changes only that session", () => {
    const sessions = generateSessions(klass(), [], id)
    const r = moveSession(sessions, sessions[2].id, { date: "2026-10-14", start: "14:00" }, "one", new Date(2026, 8, 28), [])
    expect(r.sessions.filter((x) => x.start === "14:00")).toHaveLength(1)
    expect(r.sessions[2]).toMatchObject({ date: "2026-10-14", customized: true })
    expect(r.sessions[3].date).toBe(sessions[3].date)
  })

  it("move 'following' shifts this + later sessions, keeps attended ones, updates class template", () => {
    const sessions = generateSessions(klass(), [], id) // Tuesdays from 29 Sep
    const att: Attendance[] = [{ sessionId: sessions[4].id, studentId: "a", status: "leave", markedBy: "t1", markedAt: "" }]
    const r = moveSession(sessions, sessions[2].id, { date: "2026-10-14", start: "15:00", teacherId: "t2" }, "following", new Date(2026, 8, 28), att)
    expect(r.sessions[1].date).toBe(sessions[1].date) // earlier untouched
    expect(r.sessions[2]).toMatchObject({ date: "2026-10-14", start: "15:00", teacherId: "t2" })
    expect(r.sessions[3].date).toBe("2026-10-21") // Tue → Wed
    expect(r.sessions[4].date).toBe(sessions[4].date) // has attendance → kept
    expect(r.kept).toBe(1)
    expect(r.classPatch).toMatchObject({ weekday: 3, start: "15:00", teacherId: "t2" })
  })

  it("co-teacher double booking is a teacher conflict", () => {
    const a = generateSessions(klass({ id: "a", teacherId: "t1", coTeacherIds: ["t9"], roomId: "r1" }), [], id)[0]
    const b = generateSessions(klass({ id: "b", teacherId: "t9", roomId: "r2" }), [], id)[0]
    expect(findConflicts([a, b], branch, [teacher]).some((c) => c.kind === "teacher")).toBe(true)
  })

  it("card state (owner 2026-11-26): รอเริ่ม → กำลังเรียน → จบแล้ว · ไม่มี 'รอเช็คชื่อ/รอสรุป/ค้าง' อีก", () => {
    const [s] = generateSessions(klass({ studentIds: ["a", "b"] }), [], id)
    const after = new Date(2026, 8, 29, 12, 0)
    expect(workState(s, new Date(2026, 8, 29, 9, 0), [], []).state).toBe("scheduled")
    expect(workState(s, new Date(2026, 8, 29, 10, 30), [], []).state).toBe("live")
    expect(workState(s, after, [], []).state).toBe("done") // nobody marked, no summary → still just Past
    expect(workState(s, new Date(2026, 8, 30, 9, 0), [], []).state).toBe("done")
    expect(workState({ ...s, cancelled: true }, after, [], []).state).toBe("cancelled")
  })
})

describe("rooms full uses simultaneous count", () => {
  it("sessions that never run at the same instant do not count together", () => {
    const mk = (i: string, start: string, minutes: number): Session => ({ ...generateSessions(klass({ id: i, teacherId: null, roomId: null, start, minutes }), [], id)[0] })
    // 10:00-12:00 overlaps both 10:00-11:00 and 11:00-12:00, but at most 2 run at once (2 rooms) → no conflict
    const c = findConflicts([mk("a", "10:00", 120), mk("b", "10:00", 60), mk("c", "11:00", 60)], branch, [])
    expect(c.some((x) => x.kind === "rooms_full")).toBe(false)
    const c2 = findConflicts([mk("a", "10:00", 120), mk("b", "10:00", 60), mk("c", "10:30", 60)], branch, [])
    expect(c2.some((x) => x.kind === "rooms_full")).toBe(true)
  })
})

describe("people & session panel rules", () => {
  it("S4: family validation rejects bad phone / postcode", () => {
    const base = { name: "ครอบครัวทดสอบ", parents: [{ name: "แม่", phone: "081-234-5678", lineLinked: false, primary: true }] }
    expect(validateFamily(base)).toHaveLength(0)
    expect(validateFamily({ ...base, parents: [{ ...base.parents[0], phone: "abc" }] }).length).toBe(1)
    expect(validateFamily({ ...base, postcode: "abcde" }).length).toBe(1)
  })
  it("family validation also rejects two parents sharing the same phone (owner 2026-09-29: caught in a reference form's own mock data)", () => {
    const dup = {
      name: "ครอบครัวทดสอบ",
      parents: [
        { name: "แม่", phone: "081-234-5678", lineLinked: false, primary: true },
        { name: "พ่อ", phone: "081-234-5678", lineLinked: false, primary: false },
      ],
    }
    const errs = validateFamily(dup)
    expect(errs.some((e) => e.field === "parent1.phone" && e.message.includes("ซ้ำ"))).toBe(true)
    // different phones (even formatted differently) never trip the duplicate check
    expect(validateFamily({ ...dup, parents: [dup.parents[0], { ...dup.parents[1], phone: "089-000-1111" }] }).some((e) => e.message.includes("ซ้ำ"))).toBe(false)
  })
  it("matchExistingFamily finds a family by LINE identity first, then by any parent's phone, and never both-fails-silently into a false match", () => {
    const families = [
      { id: "fa_1", name: "ครอบครัวเอ", parents: [{ name: "แม่เอ", phone: "081-111-1111", lineLinked: true, primary: true }], lineUserId: "U_line_a" },
      { id: "fa_2", name: "ครอบครัวบี", parents: [{ name: "แม่บี", phone: "082-222-2222", lineLinked: false, primary: true, altPhones: ["083-333-3333"] }] },
    ]
    expect(matchExistingFamily(families, { lineUserId: "U_line_a", phones: ["099-999-9999"] })?.id).toBe("fa_1")
    expect(matchExistingFamily(families, { phones: ["082-222-2222"] })?.id).toBe("fa_2")
    expect(matchExistingFamily(families, { phones: ["083-333-3333"] })?.id).toBe("fa_2") // matches an altPhone too
    expect(matchExistingFamily(families, { lineUserId: "U_someone_else", phones: ["099-999-9999"] })).toBeNull()
  })
  it("student birth date cannot be in the future", () => {
    expect(validateStudent({ name: "ก", nickname: "ก", grade: "ป.5", birthDate: "2030-01-01" }, "2026-09-24").length).toBe(1)
  })
  it("S5: no-login staff need no email; login staff need a unique one", () => {
    const st = { name: "a", nickname: "a", roles: ["teacher" as const], branchIds: ["b1"], canLogin: false }
    expect(validateStaff(st, [])).toHaveLength(0)
    expect(validateStaff({ ...st, canLogin: true }, []).length).toBe(1)
  })
  it("F2: future sessions of a teacher (primary or co) are found for hand-over", () => {
    const ss = generateSessions(klass({ teacherId: "t1", coTeacherIds: ["t2"] }), [], id)
    expect(futureSessionsOf("t2", ss, "2026-10-01").length).toBe(ss.filter((x) => x.date >= "2026-10-01").length)
  })
  it("add student to following sessions skips started ones", () => {
    const ss = generateSessions(klass(), [], id)
    const now = new Date(2026, 9, 7) // after 2 sessions
    const r = applyToSessions(ss, ss[2].id, "following", (x) => ({ ...x, studentIds: [...x.studentIds, "z"] }), (x) => sessionState(x, now) === "upcoming")
    expect(r.sessions[1].studentIds).not.toContain("z")
    expect(r.sessions.slice(2).every((x) => x.studentIds.includes("z"))).toBe(true)
  })
})

describe("package coverage", () => {
  const e = { id: "e", studentId: "a", courseId: "c", subjects: ["Maths"], classIds: ["k1"], invoiceId: "i", kind: "sessions" as const, from: "2026-09-01", to: "2026-12-31", sessionsTotal: 5 }
  it("covers sessions of its class and one-off make-ups of the same subject", () => {
    expect(coveringEntitlement("a", { classId: "k1", subject: "Maths", date: "2026-10-01" }, [e])).toBe(e)
    expect(coveringEntitlement("a", { classId: null, subject: "Maths", date: "2026-10-01" }, [e])).toBe(e) // make-up
    expect(coveringEntitlement("a", { classId: null, subject: "English", date: "2026-10-01" }, [e])).toBeNull()
    expect(coveringEntitlement("a", { classId: "other", subject: "Maths", date: "2026-10-01" }, [e])).toBeNull()
    expect(coveringEntitlement("a", { classId: "k1", subject: "Maths", date: "2027-01-05" }, [e])).toBeNull() // expired
  })
})

describe("moving out of an existing clash", () => {
  it("only NEW conflicts block; the old teacher clash remains a warning", () => {
    const a = { ...generateSessions(klass({ id: "a", teacherId: "t1", roomId: "r1" }), [], id)[0] }
    const b = { ...generateSessions(klass({ id: "b", teacherId: "t1", roomId: "r1" }), [], id)[0] } // teacher + room clash
    const r = moveSession([a, b], b.id, { date: b.date, start: b.start, roomId: "r2" }, "one", new Date(2026, 8, 28), [])
    const res = introducedConflicts([a, b], r.sessions, r.movedIds, branch, [teacher])
    expect(res.added).toHaveLength(0)
    expect(res.remaining.some((c) => c.kind === "teacher")).toBe(true)
    // moving into an occupied room is new → blocked
    const c = { ...generateSessions(klass({ id: "c", teacherId: null, roomId: "r2" }), [], id)[0] }
    const r2 = moveSession([a, c], a.id, { date: a.date, start: a.start, roomId: "r2" }, "one", new Date(2026, 8, 28), [])
    expect(introducedConflicts([a, c], r2.sessions, r2.movedIds, branch, [teacher]).added.some((x) => x.kind === "room")).toBe(true)
  })
})

describe("fix suggestions", () => {
  it("proposes a free room first, and a free teacher, for a double-booked slot", () => {
    const b3: Branch = { ...branch, rooms: [...branch.rooms, { id: "r3", name: "Room 3" }] }
    const t2 = { ...teacher, id: "t2", nickname: "t2" }
    const a = { ...generateSessions(klass({ id: "a", teacherId: "t1", roomId: "r1" }), [], id)[0] }
    const b = { ...generateSessions(klass({ id: "b", teacherId: "t1", roomId: "r1" }), [], id)[0] }
    const fixes = suggestFixes(b.id, { sessions: [a, b], branch: b3, staff: [teacher, t2], holidays: [], now: new Date(2026, 8, 28), attendance: [] })
    expect(fixes.some((f) => f.kind === "teacher" && f.target.teacherId === "t2")).toBe(true)
    expect(fixes.some((f) => f.kind === "time")).toBe(true)
    // teacher swap alone leaves the room clash; moving time (with a free room) clears everything
    expect(fixes[0].clearsAll).toBe(true)
  })
})

describe("crm", () => {
  it("groups test/trial sub-stages under one pipeline column", () => {
    expect(groupOf("test_scheduled").key).toBe("test")
    expect(groupOf("tested").key).toBe("test")
    expect(groupOf("new").key).toBe("contact")
  })

  it("drag-and-drop cannot set enrolled/archived directly — those need their own action", () => {
    expect(canSetStage("contacting", "test_scheduled").ok).toBe(true)
    expect(canSetStage("payment_pending", "enrolled").ok).toBe(false)
    expect(canSetStage("new", "archived").ok).toBe(false)
    expect(canSetStage("archived", "new").ok).toBe(false) // must reactivate via its own flow first
  })

  it("restoreStage sends a lead back to where it was archived from, defaulting to new (the store's restoreLead uses this, not moveLeadStage, so canSetStage's archived guard above never blocks a real restore)", () => {
    expect(restoreStage({ archivedFrom: "test_scheduled" })).toBe("test_scheduled")
    expect(restoreStage({ archivedFrom: undefined })).toBe("new")
    expect(restoreStage({ archivedFrom: "archived" })).toBe("new") // never trap a lead archived-from-archived
  })

  it("validateLead requires the fields the pipeline card depends on", () => {
    expect(validateLead({ name: "", childGrade: "P5", subject: "Math", phone: "08x" })).toMatch(/ชื่อ/)
    expect(validateLead({ name: "Mom", childGrade: "", subject: "Math", phone: "08x" })).toMatch(/ระดับชั้น/)
    expect(validateLead({ name: "Mom", childGrade: "P5", subject: "Math", phone: "" })).toMatch(/เบอร์โทรหรือ LINE ID/)
    expect(validateLead({ name: "Mom", childGrade: "P5", subject: "Math", phone: "", lineId: "@mom" })).toBeNull() // phone is not required (owner 2026-11-17)
    // added from the chat: the LINE account is known → the name alone is enough, grade / subject / phone come later
    expect(validateLead({ name: "สมชาย", childGrade: "", subject: "", phone: "", lineUserId: "U1" }, { quick: true })).toBeNull()
    expect(validateLead({ name: " ", childGrade: "", subject: "", phone: "", lineUserId: "U1" }, { quick: true })).toMatch(/ชื่อ/)
    // editing a lead that came from a LINE chat (no phone / LINE ID typed) still saves — its LINE account is the contact
    expect(validateLead({ name: "daiBreezy", childGrade: "ป.5", subject: "คณิต", phone: "", lineUserId: "U1" })).toBeNull()
    expect(validateLead({ name: "Mom", childGrade: "P5", subject: "Math", phone: "08x" })).toBeNull()
  })

  it("daysAgo counts whole days from createdAt to now", () => {
    const created = new Date(2026, 8, 20).toISOString()
    expect(daysAgo(created, new Date(2026, 8, 23))).toBe(3)
    expect(daysAgo(created, new Date(2026, 8, 20))).toBe(0)
  })
})

describe("forms", () => {
  it("owner 2026-09-28: free slots are every whole hour the branch is open, not a fixed list", () => {
    expect(openHourStarts(branch, "2026-09-27")).toEqual([]) // Sunday closed
    const starts = openHourStarts(branch, "2026-09-29")
    expect(starts[0]).toBe(hours.open)
    expect(starts.every((t) => t.endsWith(":00") && t < hours.close)).toBe(true)
    const slots = findOfferSlots({ branch, staff: [teacher], sessions: [], classes: [], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) })
    expect(slots.filter((s) => s.source === "generic").length).toBeGreaterThan(4)
  })
  it("findOfferSlots offers a generic time only when a qualified teacher and a room are both free", () => {
    const slots = findOfferSlots({ branch, staff: [teacher], sessions: [], classes: [], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) })
    expect(slots.some((s) => s.source === "generic" && s.start === "09:00" && s.teacherId === "t1")).toBe(true)

    const busy: Session = { id: "s_busy", branchId: "b1", classId: null, subject: "Maths", date: "2026-09-29", start: "09:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: [], trial: false, customized: true, cancelled: false }
    const busySlots = findOfferSlots({ branch, staff: [teacher], sessions: [busy], classes: [], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) })
    expect(busySlots.some((s) => s.source === "generic" && s.start === "09:00")).toBe(false)
  })

  it("owner 2026-11-19: freeTeachersAt lists every qualified teacher who is free the whole stretch", () => {
    const busy: Session = { id: "s_busy2", branchId: "b1", classId: null, subject: "Maths", date: "2026-09-29", start: "09:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: [], trial: false, customized: false, cancelled: false } as Session
    expect(freeTeachersAt([teacher], [], "b1", "Maths", "2026-09-29", "09:00", 60).map((t) => t.id)).toEqual(["t1"])
    expect(freeTeachersAt([teacher], [busy], "b1", "Maths", "2026-09-29", "09:00", 60)).toEqual([])
    expect(freeTeachersAt([teacher], [busy], "b1", "Maths", "2026-09-29", "08:00", 120)).toEqual([]) // a 2-hour stretch that touches the busy hour
    expect(freeTeachersAt([teacher], [busy], "b1", "Maths", "2026-09-29", "10:00", 60).map((t) => t.id)).toEqual(["t1"])
    expect(freeTeachersAt([teacher], [], "b1", "English", "2026-09-29", "09:00", 60)).toEqual([]) // not qualified for the subject
  })

  it("owner 2026-11-20: offered by course → only the picked courses' own classes (classIds) show, not every class of the subject", () => {
    const mk = (id: string, classId: string): Session => ({ id, branchId: "b1", classId, subject: "Maths", date: "2026-09-29", start: "15:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: [], trial: false, customized: false, cancelled: false } as Session)
    const sessions = [mk("s1", "k1"), mk("s2", "k2")]
    const base = { branch, staff: [teacher], sessions, classes: [klass({ id: "k1" }), klass({ id: "k2" })], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) }
    const classIdsOf = (p: Partial<Parameters<typeof findOfferSlots>[0]>) => findOfferSlots({ ...base, ...p }).filter((x) => x.source === "class").map((x) => x.classId)
    expect(classIdsOf({}).sort()).toEqual(["k1", "k2"])
    expect(classIdsOf({ classIds: ["k1"] })).toEqual(["k1"])
    expect(classIdsOf({ classIds: [] })).toEqual([])
  })

  it("owner 2026-11-20: a Lead's kids — legacy fields become kid 1; children from the forms fill blank names, then join as new kids", () => {
    const old = { childGrade: "ป.5", childCount: 2, subject: "คณิต", subjects: ["คณิต"], interestCourseIds: ["c1"] }
    const k = leadKids(old)
    expect(k.map((x) => [x.grade, x.subjects, x.courseIds])).toEqual([["ป.5", ["คณิต"], ["c1"]], ["", [], []]])
    // the form brings พี่ (ป.5) and น้อง (ป.3): they take the two blank names
    expect(leadKids(old, [{ name: "Test พี่", alias: "พี่", grade: "ป.5" }, { name: "Test น้อง", alias: "น้อง", grade: "ป.3" }]).map((x) => [x.name, x.grade])).toEqual([["พี่", "ป.5"], ["น้อง", "ป.3"]])
    // a third child joins as a new kid; a child already named is matched, never doubled
    const withNames = leadKids({ ...old, kids: [{ id: "a", name: "พี่", grade: "ป.5", subjects: [], courseIds: [], note: "x" }] }, [{ name: "Test พี่", alias: "พี่", grade: "ป.5" }, { name: "Test เล็ก", grade: "ป.1" }])
    expect(withNames.map((x) => x.name)).toEqual(["พี่", "Test เล็ก"])
    expect(withNames[0].note).toBe("x")
    // the flat fields follow the kids
    const flat = flatFromKids([{ id: "a", name: "", grade: "ป.5", subjects: ["คณิต"], courseIds: ["c1"], note: "" }, { id: "b", name: "", grade: "ป.3", subjects: ["อังกฤษ", "คณิต"], courseIds: ["c2"], note: "" }])
    expect([flat.childGrade, flat.childCount, flat.subjects, flat.interestCourseIds]).toEqual(["ป.5", 2, ["คณิต", "อังกฤษ"], ["c1", "c2"]])
  })

  it("owner 2026-11-20: a Lead's children are one grade each — the first is childGrade, older leads pad with a count", () => {
    expect(childGradesOf({ childGrade: "ป.5" })).toEqual(["ป.5"])
    expect(childGradesOf({ childGrade: "ป.5", childCount: 2 })).toEqual(["ป.5", ""])
    expect(childGradesOf({ childGrade: "ป.6", childGrades: ["ป.5", "ป.3", "ม.1"] })).toEqual(["ป.6", "ป.3", "ม.1"]) // the edit form's childGrade wins for child 1
    expect(childGradesOf({ childGrade: "" })).toEqual([""])
  })

  it("owner 2026-11-20: a chat stays a Lead until the sale is done — a family from an approved Test / Trial does not make it a Customer", () => {
    const L = (stage: string, winBackOf?: string) => ({ id: "L1", stage: stage as never, winBackOf })
    expect(conversationType({ familyId: "F1", leadId: "L1" }, [L("trial")])).toBe("lead")        // booked a trial: family exists, still a lead
    expect(conversationType({ familyId: "F1", leadId: "L1" }, [L("enrolled")])).toBe("customer") // enrolled → customer
    expect(conversationType({ familyId: "F1", leadId: "L1" }, [L("archived")])).toBe("customer") // lead closed
    expect(conversationType({ familyId: "F1", leadId: "L1" }, [L("contact", "stu9")])).toBe("customer") // win-back of a former student
    expect(conversationType({ familyId: "F1", leadId: null })).toBe("customer")
    expect(conversationType({ familyId: null, leadId: "L1" }, [L("contact")])).toBe("lead")
    expect(conversationType({ familyId: null, leadId: null })).toBe("contact")
  })

  it("owner 2026-11-20: one Trial per SUBJECT — a repeat is flagged (needs a reason); cancelled sessions and other children do not count", () => {
    const as = (p: Partial<Assessment>): Assessment => ({ id: "a1", type: "trial", leadId: "L1", studentId: "S1", sessionId: "x1", subject: "Maths", date: "2026-11-10", start: "10:00", ...p })
    const live = [{ id: "x1", cancelled: false }, { id: "x2", cancelled: true }]
    const who = { leadId: "L1", studentId: "S1" }
    expect(repeatTrials([as({})], live, who, ["Maths", "English"]).map((r) => r.subject)).toEqual(["Maths"])
    expect(repeatTrials([as({})], live, who, ["English"])).toEqual([])                         // another subject = a first Trial
    expect(repeatTrials([as({ sessionId: "x2" })], live, who, ["Maths"])).toEqual([])        // the earlier session was cancelled
    expect(repeatTrials([as({ type: "test" })], live, who, ["Maths"])).toEqual([])           // a placement Test is not a Trial
    expect(repeatTrials([as({ leadId: "L9", studentId: "S9" })], live, who, ["Maths"])).toEqual([]) // someone else's
    expect(repeatTrials([as({ submissionId: "sub1" })], live, who, ["Maths"], "sub1")).toEqual([])  // the submission being approved
  })

  it("owner 2026-11-20: a sibling's approval joins the visit the first child booked (same day/time/teacher/room), only for a Test", () => {
    const slot: FormOfferSlot = { id: "a", date: "2026-09-29", start: "09:00", minutes: 120, source: "generic", teacherId: "t1", roomId: "r1", classId: null } as FormOfferSlot
    const booked: Session = { id: "s_sib", branchId: "b1", classId: null, subject: "Maths + English", date: "2026-09-29", start: "09:00", minutes: 120, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["S1"], customized: false, cancelled: false, trial: true, assessment: "test" } as Session
    expect(siblingVisit([booked], slot, "b1", "test")?.id).toBe("s_sib")
    expect(siblingVisit([booked], slot, "b1", "trial")).toBeUndefined()
    expect(siblingVisit([{ ...booked, cancelled: true }], slot, "b1", "test")).toBeUndefined()
    expect(siblingVisit([{ ...booked, teacherId: "t2" }], slot, "b1", "test")).toBeUndefined()
  })

  it("owner 2026-11-20: a shared visit has ONE teacher who teaches at least one of the subjects; the offered times are merged across subjects", () => {
    const both = { ...teacher, id: "t2", subjects: ["Maths", "English"] }
    const eng = { ...teacher, id: "t3", subjects: ["English"] }
    // t1 teaches Maths only, t3 English only: either can take a Maths + English visit
    expect(visitTeachersAt([teacher, eng], [], "b1", ["Maths", "English"], "2026-09-29", "09:00", 120).map((t) => t.id)).toEqual(["t1", "t3"])
    // nobody teaches any of the subjects → no teacher
    expect(visitTeachersAt([{ ...teacher, subjects: ["Science"] }], [], "b1", ["Maths", "English"], "2026-09-29", "09:00", 120)).toEqual([])
    // the only teacher is busy in the stretch → nobody
    const busy: Session = { id: "s_b3", branchId: "b1", classId: null, subject: "Maths", date: "2026-09-29", start: "10:00", minutes: 60, teacherId: "t2", coTeacherIds: [], roomId: "r1", studentIds: [], trial: false, customized: false, cancelled: false } as Session
    expect(visitTeachersAt([both], [busy], "b1", ["Maths", "English"], "2026-09-29", "09:00", 120)).toEqual([])
    // offers: Maths has 09:00 and 10:00, English has 10:00 and 11:00 → every subject is offered 09:00, 10:00, 11:00 (a time any of them can staff)
    const slot = (id: string, start: string, over: Partial<FormOfferSlot> = {}): FormOfferSlot => ({ id, date: "2026-09-29", start, minutes: 60, source: "generic", teacherId: "t1", roomId: "r1", classId: null, sessionId: null, fits2h: true, ...over })
    const merged = visitOffers([{ subject: "Maths", slots: [slot("a", "09:00"), slot("b", "10:00")] }, { subject: "English", slots: [slot("a", "10:00"), slot("b", "11:00"), slot("c", "12:00", { fits2h: false }), slot("d", "13:00", { source: "class" })] }], ["Maths", "English"])
    expect(merged.map((o) => o.subject)).toEqual(["Maths", "English"])
    expect(merged[0].slots.map((x) => x.start)).toEqual(["09:00", "10:00", "11:00"])   // 12:00 can't grow to 2h, 13:00 is a class
    expect(new Set(merged[0].slots.map((x) => x.id)).size).toBe(3)                        // ids renumbered — no clash between subjects
    expect(merged[1].slots).toEqual(merged[0].slots)
  })

  it("owner 2026-11-18: findOfferSlots never offers a time that booking (validateClass) would refuse because every room's worth of sessions overlaps — even sessions with no room set", () => {
    const mk = (id: string): Session => ({ id, branchId: "b1", classId: null, subject: "Maths", date: "2026-09-29", start: "09:00", minutes: 60, teacherId: null, coTeacherIds: [], roomId: null, studentIds: [], trial: false, customized: true, cancelled: false })
    const crowded = branch.rooms.map((_, i) => mk(`s_crowd${i}`)) // as many overlapping sessions as rooms, none holding a room id
    const slots = findOfferSlots({ branch, staff: [teacher], sessions: crowded, classes: [], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) })
    expect(slots.some((s) => s.source === "generic" && s.start === "09:00")).toBe(false)
  })

  it("findOfferSlots excludes holiday and closed-day dates from generic candidates", () => {
    const holidaySlots = findOfferSlots({ branch, staff: [teacher], sessions: [], classes: [], holidays, subject: "Maths", from: "2026-10-13", to: "2026-10-13", now: new Date(2026, 8, 28) })
    expect(holidaySlots).toHaveLength(0)

    const closedDaySlots = findOfferSlots({ branch, staff: [teacher], sessions: [], classes: [], holidays: [], subject: "Maths", from: "2026-09-27", to: "2026-09-27", now: new Date(2026, 8, 20) }) // Sunday — branch closed
    expect(closedDaySlots).toHaveLength(0)
  })

  it("findOfferSlots includes a real class session as a class-sourced offer, and excludes it once full", () => {
    const [session] = generateSessions(klass(), [], id, 1)
    const slots = findOfferSlots({ branch, staff: [teacher], sessions: [session], classes: [klass()], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) })
    expect(slots.some((s) => s.source === "class" && s.sessionId === session.id)).toBe(true)

    const full = { ...session, studentIds: ["a", "b", "c", "d", "e", "f"] } // group capacity
    const fullSlots = findOfferSlots({ branch, staff: [teacher], sessions: [full], classes: [klass()], holidays: [], subject: "Maths", from: "2026-09-29", to: "2026-09-29", now: new Date(2026, 8, 28) })
    expect(fullSlots.some((s) => s.source === "class")).toBe(false)
  })

  it("buildSessionDraftFromSlot maps a generic slot into a bookable Session draft", () => {
    const slot: FormOfferSlot = { id: "off_g0", date: "2026-09-29", start: "09:00", minutes: 60, source: "generic", teacherId: "t1", roomId: "r1", classId: null, sessionId: null }
    const draft = buildSessionDraftFromSlot(slot, "Maths", "b1", "stu1", "test")
    expect(draft).toEqual({ branchId: "b1", classId: null, subject: "Maths", date: "2026-09-29", start: "09:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["stu1"], trial: true, assessment: "test" })
  })

  it("validateClass silently skips a holiday date for a single-date (non-learning) draft — the gap store.addSession's explicit isHoliday check works around", () => {
    const issues = validateClass(
      { branchId: "b1", subject: "Maths", kind: "other", type: "group", teacherId: "t1", coTeacherIds: [], roomId: "r1", weekday: 2, start: "10:00", minutes: 60, startDate: "2026-10-13", studentIds: [] },
      { branch, staff: [teacher], sessions: [], holidays },
    )
    expect(issues.some((i) => i.level === "block")).toBe(false)
  })

  it("buildCombinedSessionDraft merges 2 same-day, same-time generic picks into one 2-hour room block", () => {
    const slotA: FormOfferSlot = { id: "off_g0", date: "2026-09-29", start: "09:00", minutes: 60, source: "generic", teacherId: "t1", roomId: "r1", classId: null, sessionId: null }
    const slotB: FormOfferSlot = { id: "off_g1", date: "2026-09-29", start: "09:00", minutes: 60, source: "generic", teacherId: "t2", roomId: "r2", classId: null, sessionId: null }
    const draft = buildCombinedSessionDraft([{ subject: "Maths", slot: slotA }, { subject: "English", slot: slotB }], "b1", "stu1", branch, [], "test")
    expect(draft?.minutes).toBe(120)
    expect(draft?.subject).toBe("Maths + English")
    expect(draft?.teacherId).toBe("t1")
    expect(draft?.coTeacherIds).toEqual([]) // owner 2026-11-20: one visit = one teacher, no co-teachers
  })

  it("buildCombinedSessionDraft refuses to merge picks on different dates or times, or a class-sourced pick", () => {
    const slotA: FormOfferSlot = { id: "off_g0", date: "2026-09-29", start: "09:00", minutes: 60, source: "generic", teacherId: "t1", roomId: "r1", classId: null, sessionId: null }
    const slotDiffTime: FormOfferSlot = { ...slotA, id: "off_g1", start: "12:00" }
    const slotClass: FormOfferSlot = { ...slotA, id: "off_c0", source: "class", classId: "k1", sessionId: "se1" }
    expect(buildCombinedSessionDraft([{ subject: "Maths", slot: slotA }, { subject: "English", slot: slotDiffTime }], "b1", "stu1", branch, [], "test")).toBeNull()
    expect(buildCombinedSessionDraft([{ subject: "Maths", slot: slotA }, { subject: "English", slot: slotClass }], "b1", "stu1", branch, [], "test")).toBeNull()
    expect(buildCombinedSessionDraft([{ subject: "Maths", slot: slotA }], "b1", "stu1", branch, [], "test")).toBeNull()
  })
})

describe("force approve & central notifications (owner 2026-09-26)", () => {
  const inv = (p: Partial<Invoice> = {}): Invoice => ({
    id: "i", branchId: "b1", studentId: "a", number: "INV-TST-6909-0001", lines: [], bus: [], bookFee: 0, advance: [],
    concession: null, noteToParent: "", status: "pending_approval", pdf: "ready", createdBy: "adm", createdAt: "", payments: [], ...p,
  })
  it("creator can Force Approve their own invoice only with a remark", () => {
    expect(canForceApprove(inv(), admin, " ").ok).toBe(false)
    expect(canForceApprove(inv(), admin, "อยู่สาขาคนเดียว").ok).toBe(true)
  })
  it("Force never bypasses role, branch or status rules — and is not offered when normal approval works", () => {
    expect(canForceApprove(inv({ createdBy: "t1" }), teacher, "x").ok).toBe(false)
    expect(canForceApprove(inv({ createdBy: "adm", branchId: "b2" }), admin, "x").ok).toBe(false)
    expect(canForceApprove(inv({ status: "draft" }), admin, "x").ok).toBe(false)
    expect(canForceApprove(inv(), director, "x").ok).toBe(false) // director can simply approve
  })
  it("payment recorder can Force confirm with a remark", () => {
    expect(canForceConfirmPayment({ recordedBy: "adm" }, admin, "b1", "").ok).toBe(false)
    expect(canForceConfirmPayment({ recordedBy: "adm" }, admin, "b1", "ลูกค้ารอ").ok).toBe(true)
    expect(canForceConfirmPayment({ recordedBy: "adm" }, director, "b1", "x").ok).toBe(false)
  })
  it("summary author can Force approve with a remark", () => {
    const summary = { id: "x", sessionId: "s", studentId: "a", text: "ok", status: "submitted" as const, authorId: "adm", lastEditorId: "adm", history: [] }
    expect(Sum.canForceApprove(summary, admin, "").ok).toBe(false)
    expect(Sum.canForceApprove(summary, admin, "x").ok).toBe(true)
    expect(Sum.canForceApprove({ ...summary, authorId: "t1", lastEditorId: "t1" }, teacher, "x").ok).toBe(false)
  })
  it("force notice reaches everyone at the branch + every Director, not the other branch", () => {
    const d2 = { ...director, id: "dir2", branchIds: ["b2"] }
    const otherBranchTeacher = { ...teacher, id: "t9", branchIds: ["b2"] }
    const n = notify({ id: "n", at: new Date(), kind: "force_approved", title: "", body: "", fromId: "adm", audience: forceAudience("b1", [director, d2, admin, teacher]) })
    expect(visibleTo(n, teacher)).toBe(true)
    expect(visibleTo(n, manager)).toBe(true)
    expect(visibleTo(n, d2)).toBe(true)
    expect(visibleTo(n, otherBranchTeacher)).toBe(false)
  })
  it("read state is per person, and the sender never sees their own as unread", () => {
    const n = notify({ id: "n", at: new Date(), kind: "message", title: "", body: "hi", fromId: "adm", audience: messageAudience({ kind: "branch" }, "b1") })
    expect(isUnread(n, admin)).toBe(false)
    expect(isUnread(n, teacher)).toBe(true)
    expect(isUnread({ ...n, readBy: [...n.readBy, "mgr"] }, teacher)).toBe(true)
  })
  it("team message validation", () => {
    expect(validateMessage({ kind: "branch" }, " ")).toMatch(/ข้อความ/)
    expect(validateMessage({ kind: "people", staffIds: [] }, "hi")).toMatch(/ผู้รับ/)
    expect(validateMessage({ kind: "role", role: "teacher" }, "hi")).toBeNull()
  })
  // owner Row 12 (2026-10-28): a note on a class session pings that session's teacher(s), never the writer
  it("a session note pings the session's teachers, not the writer; no session pings no one", () => {
    expect(noteRecipients({ teacherId: "t1", coTeacherIds: ["t2"] }, "adm").sort()).toEqual(["t1", "t2"])
    expect(noteRecipients({ teacherId: "t1", coTeacherIds: ["t2"] }, "t1")).toEqual(["t2"]) // the teacher who wrote it isn't pinged
    expect(noteRecipients({ teacherId: null, coTeacherIds: [] }, "adm")).toEqual([]) // unstaffed class
    expect(noteRecipients(undefined, "adm")).toEqual([]) // a plain student note (no session) pings no one
  })
})

describe("settings (mirrors staging, 2026-09-28)", () => {
  it("price chart upserts / clears one cell and summarises a duration's range", () => {
    let chart = setPrice([], { unit: "hour", duration: 12, subject: "Maths", grade: "P5" }, 3000)
    chart = setPrice(chart, { unit: "hour", duration: 12, subject: "Maths", grade: "P6" }, 3200)
    chart = setPrice(chart, { unit: "hour", duration: 12, subject: "Maths", grade: "P5" }, 3100)
    const b = { ...branch, priceChart: chart }
    expect(priceOf(b, "hour", 12, "Maths", "P5")).toBe(3100)
    expect(priceRange(b, "hour", 12)).toEqual({ min: 3100, max: 3200, count: 2 })
    expect(priceOf({ ...b, priceChart: setPrice(chart, { unit: "hour", duration: 12, subject: "Maths", grade: "P5" }, null) }, "hour", 12, "Maths", "P5")).toBeNull()
  })
  it("bus rate comes from the General Fees bus type, else the legacy per-leg default", () => {
    expect(busRate(branch)).toBe(150)
    expect(busRate({ ...branch, fees: [{ id: "f1", kind: "bus", name: "Std", price: 180 }, { id: "f2", kind: "bus", name: "Far", price: 250 }] }, "f2")).toBe(250)
    expect(busRate({ ...branch, fees: [{ id: "f1", kind: "bus", name: "Std", price: 180 }] })).toBe(180)
  })
  it("promotions apply only to their package type once the minimum duration is bought", () => {
    const b = { ...branch, promotions: [{ id: "p", name: "48h", type: "amount" as const, value: 1000, unit: "hour" as const, minDuration: 48, active: true }] }
    expect(bestPromotion(b, { unit: "hour", amount: 24 }, 10000, "2026-09-28")).toBeNull()
    expect(bestPromotion(b, { unit: "hour", amount: 48 }, 10000, "2026-09-28")?.discount).toBe(1000)
    expect(bestPromotion(b, { unit: "month", amount: 48 }, 10000, "2026-09-28")).toBeNull()
  })
  it("validators: branch code, promotion, durations; copy hours to weekdays", () => {
    expect(validateBranchInfo({ name: "X", code: "th", rooms: branch.rooms, email: "" })).toMatch(/รหัส/)
    expect(validateBranchInfo({ name: "X", code: "THL", rooms: branch.rooms, email: "a@b.co" })).toBeNull()
    expect(validateBranchInfo({ name: "X", code: "THL", rooms: branch.rooms, email: "", province: "" })).toMatch(/จังหวัด/)
    expect(validateBranchInfo({ name: "X", code: "THL", rooms: branch.rooms, email: "", province: "CBR" })).toBeNull()
    expect(validatePromotion({ id: "p", name: "x", type: "pct", value: 120, unit: "month", minDuration: 1, active: true })).toMatch(/100/)
    expect(validateDurations([12, 12])).toMatch(/ซ้ำ/)
    const h = copyHours({ ...branch.hours, 1: { open: "07:00", close: "20:00" } }, 1, "weekdays")
    expect(h[5]).toEqual({ open: "07:00", close: "20:00" })
    expect(h[0]).toEqual(branch.hours[0])
  })
})

describe("holidays: company calendar + per-branch choice (owner 2026-09-28)", () => {
  const company: Holiday = { id: "c1", branchId: null, date: "2026-10-23", name: "Chulalongkorn Day", category: "traditional", openBranchIds: ["b2"] }
  it("a company holiday closes every branch except those that chose to open", () => {
    expect(closesBranch(company, "b1")).toBe(true)
    expect(closesBranch(company, "b2")).toBe(false)
    expect(isHoliday("2026-10-23", "b2", [company])).toBeUndefined()
    expect(isHoliday("2026-10-23", "b1", [company])?.id).toBe("c1")
  })
  it("impact of a company holiday skips branches that stay open", () => {
    const s = (branchId: string) => ({ id: branchId, branchId, date: "2026-10-23", cancelled: false }) as unknown as Session
    expect(holidayImpact("2026-10-23", null, [s("b1"), s("b2")], ["b2"]).map((x) => x.branchId)).toEqual(["b1"])
  })
  it("company holidays are traditional/company; branch-created ones are 'branch'", () => {
    expect(validateHoliday({ name: "x", date: "2026-10-01", branchId: null, category: "branch" })).toMatch(/บริษัท/)
    expect(validateHoliday({ name: "x", date: "2026-10-01", branchId: "b1", category: "company" })).toMatch(/สาขา/)
    expect(validateHoliday({ name: "x", date: "2026-10-01", branchId: "b1", category: "branch" })).toBeNull()
  })
})

describe("special periods (e.g. summer 08:00–22:00 every day)", () => {
  const summer = { id: "sp", name: "Summer", from: "2026-04-01", to: "2026-05-15", hours: everyDay({ open: "08:00", close: "22:00" }), active: true, priority: "medium" as const }
  it("replaces the weekly hours inside its date range only — including days normally closed", () => {
    const b = { ...branch, specialPeriods: [summer] }
    expect(hoursFor(b, "2026-04-05")).toEqual({ open: "08:00", close: "22:00" }) // Sunday: normally closed
    expect(hoursFor(b, "2026-05-20")).toEqual(branch.hours[3]) // Wednesday, back to normal hours
  })
  it("rejects overlapping ranges and bad hours", () => {
    expect(validateSpecialPeriods([summer, { ...summer, id: "sp2", name: "Exam", from: "2026-05-10", to: "2026-05-30" }])).toMatch(/ทับกัน/)
    // owner 2026-11-23: no overlap at all, whatever the priority
    expect(validateSpecialPeriods([summer, { ...summer, id: "sp2", name: "Exam", from: "2026-05-10", to: "2026-05-30", priority: "high" }])).toMatch(/ทับกัน/)
    expect(validateSpecialPeriods([summer, { ...summer, id: "sp2", name: "Exam", from: "2026-05-16", to: "2026-05-30" }])).toBeNull()
    expect(validateSpecialPeriods([{ ...summer, hours: everyDay({ open: "22:00", close: "08:00" }) }])).toMatch(/เวลาปิด/)
    expect(validateSpecialPeriods([summer])).toBeNull()
    expect(validateSpecialPeriods([summer, { ...summer, id: "old", active: false }])).toBeNull() // inactive copy may overlap
  })
  it("when periods overlap, the higher priority decides the hours", () => {
    const exam = { ...summer, id: "ex", name: "Exam", from: "2026-05-10", to: "2026-05-12", priority: "high" as const, hours: everyDay({ open: "09:00", close: "12:00" }) }
    expect(hoursFor({ ...branch, specialPeriods: [summer, exam] }, "2026-05-11")).toEqual({ open: "09:00", close: "12:00" })
    expect(hoursFor({ ...branch, specialPeriods: [summer, exam] }, "2026-05-13")).toEqual({ open: "08:00", close: "22:00" })
  })
  it("an inactive period is kept but has no effect on hours", () => {
    expect(hoursFor({ ...branch, specialPeriods: [{ ...summer, active: false }] }, "2026-04-05")).toBeNull()
    expect(periodsIn({ ...branch, specialPeriods: [summer] }, "2026-05-10", "2026-06-01").map((p) => p.id)).toEqual(["sp"])
  })
})

describe("course (mirrors staging Create Course, 2026-09-28)", () => {
  const b: Branch = {
    ...branch, subjects: ["Maths", "English"], grades: ["P5", "P6"],
    priceChart: [
      { unit: "month", duration: 1, subject: "Maths", grade: "P5", price: 4000 },
      { unit: "month", duration: 1, subject: "Maths", grade: "P6", price: 4200 },
      { unit: "month", duration: 1, subject: "English", grade: "P5", price: 3000 },
      { unit: "hour", duration: 12, subject: "Maths", grade: "P5", price: 3100 },
    ],
  }
  const c = (p: Partial<Course> = {}): Course => ({ id: "c", branchId: "b1", name: "", kind: "single", format: "group", subjects: ["Maths"], grades: ["P5"], unit: "month", duration: 1, price: 4000, courseFee: 0, active: true, ...p })
  it("price comes from the branch chart; a bundle adds its subjects", () => {
    expect(chartPrice(b, c()).price).toBe(4000)
    expect(chartPrice(b, c({ kind: "bundle", subjects: ["Maths", "English"] })).price).toBe(7000)
    expect(chartPrice(b, c({ unit: "hour", duration: 12 })).price).toBe(3100)
  })
  it("grades with different chart prices → no single suggestion (consider separate courses)", () => {
    const r = chartPrice(b, c({ grades: ["P5", "P6"] }))
    expect(r.mixed).toBe(true)
    expect(r.price).toBeNull()
  })
  it("a price that differs from the chart needs a reason; bundle needs 2+ subjects; hour/week need a duration", () => {
    expect(validateCourse(b, c())).toBeNull()
    expect(validateCourse(b, c({ price: 3500 }))).toMatch(/เหตุผล/)
    expect(validateCourse(b, c({ price: 3500, priceReason: "promo" }))).toBeNull()
    expect(validateCourse(b, c({ kind: "bundle" }))).toMatch(/Bundle/)
    expect(validateCourse(b, c({ unit: "hour", duration: 7, price: 3100 }))).toMatch(/ระยะเวลา/)
  })
  it("hour packs cover sessions by real session length; week packs are a window", () => {
    const hour = quoteCourse({ course: { unit: "hour", duration: 24, price: 6000 }, klasses: [klass({ minutes: 120 })], startDate: "2026-09-29", periods: 1, holidays: [] })
    const ninety = quoteCourse({ course: { unit: "hour", duration: 24, price: 6000 }, klasses: [klass({ minutes: 90 })], startDate: "2026-09-29", periods: 1, holidays: [] })
    expect(hour.ok && hour.value.sessions.length).toBe(12)
    expect(ninety.ok && ninety.value.sessions.length).toBe(16)
    const week = quoteCourse({ course: { unit: "week", duration: 4, price: 5000 }, klasses: [klass()], startDate: "2026-09-29", periods: 1, holidays: [] })
    expect(week.ok && week.value.sessions.length).toBe(4)
    expect(week.ok && week.value.total).toBe(5000)
  })
  it("default name from subjects + grades", () => {
    expect(defaultCourseName(["คณิต", "อังกฤษ"], ["ป.6", "ป.5"])).toBe("คณิต + อังกฤษ ป.5–ป.6")
  })
  it("delete a course only when nothing has ever used it (sheet row 22)", () => {
    const empty = { entitlements: [], invoices: [], classes: [] }
    expect(canDeleteCourse({ id: "c1" }, empty)).toBeNull()
    // a student bought it → blocked (keep ปิดขาย)
    expect(canDeleteCourse({ id: "c1" }, { ...empty, entitlements: [{ courseId: "c1" }] })).toMatch(/ซื้อ/)
    // on an invoice → blocked
    expect(canDeleteCourse({ id: "c1" }, { ...empty, invoices: [{ lines: [{ courseId: "c1" }] }] })).toMatch(/ใบแจ้งหนี้/)
    // a class is linked → blocked
    expect(canDeleteCourse({ id: "c1" }, { ...empty, classes: [{ courseId: "c1" }] })).toMatch(/คลาส/)
    // references to a DIFFERENT course don't block
    expect(canDeleteCourse({ id: "c1" }, { entitlements: [{ courseId: "c2" }], invoices: [{ lines: [{ courseId: "c2" }] }], classes: [{ courseId: "c2" }] })).toBeNull()
  })
})

describe("create class — many rows, free length, multi-subject (owner 2026-09-28)", () => {
  it("session length is free in 5-minute steps (min 5)", () => {
    const d = { branchId: "b1", subject: "Maths", kind: "learning" as const, type: "group" as const, teacherId: "t1", roomId: "r1", weekday: 2 as Weekday, start: "10:00", startDate: "2026-09-29", studentIds: [] }
    const ctx = { branch, staff: [teacher], sessions: [], holidays: [] }
    expect(validateClass({ ...d, minutes: 45 }, ctx).some((i) => i.field === "minutes")).toBe(false)
    expect(validateClass({ ...d, minutes: 5 }, ctx).some((i) => i.field === "minutes")).toBe(false)
    expect(validateClass({ ...d, minutes: 47 }, ctx).some((i) => i.field === "minutes")).toBe(true)
  })
  it("rows of one form that overlap each other are caught before creating", () => {
    expect(overlappingRows([{ weekday: 1, start: "10:00", minutes: 60 }, { weekday: 1, start: "10:30", minutes: 60 }, { weekday: 3, start: "10:00", minutes: 60 }])).toEqual([[0, 1]])
    expect(overlappingRows([{ weekday: 1, start: "10:00", minutes: 60 }, { weekday: 1, start: "11:00", minutes: 60 }])).toEqual([])
  })
  it("a multi-subject session is covered only by a course that includes every subject", () => {
    const e = { id: "e", studentId: "a", courseId: "c", subjects: ["Maths"], classIds: ["other"], invoiceId: "i", kind: "subscription" as const, from: "2026-09-01", to: "2026-12-31", sessionsTotal: 1 }
    const s = { classId: null, subject: "Maths", subjects: ["Maths", "English"], date: "2026-10-01" }
    expect(coveringEntitlement("a", s, [e])).toBeNull()
    expect(coveringEntitlement("a", s, [{ ...e, subjects: ["Maths", "English"] }])?.id).toBe("e")
  })
  it("teacher must teach every subject of the class (otherwise needs a reason)", () => {
    const d = { branchId: "b1", subject: "Maths", subjects: ["Maths", "English"], kind: "learning" as const, type: "group" as const, teacherId: "t1", roomId: "r1", weekday: 2 as Weekday, start: "10:00", minutes: 45, startDate: "2026-09-29", studentIds: [] }
    expect(validateClass(d, { branch, staff: [teacher], sessions: [], holidays: [] }).find((i) => i.field === "teacherId")?.message).toMatch(/English/)
  })
})

describe("student search scales (owner 2026-09-28: 100,000 students)", () => {
  const big = Array.from({ length: 100_000 }, (_, i) => ({ id: `s${i}`, name: `นักเรียน ${i}`, nickname: i === 77_777 ? "ใบเตย" : `n${i}`, grade: i % 2 ? "ป.5" : "ม.1" }))
  it("returns a capped list fast, never the whole school", () => {
    const t = performance.now()
    const r = searchStudents(big, "n1")
    expect(performance.now() - t).toBeLessThan(200)
    expect(r.items.length).toBe(8)
    expect(r.total).toBeGreaterThan(1000)
    expect(searchStudents(big, "").items).toEqual([])
    expect(searchStudents(big, "ใบเตย").items.map((s) => s.id)).toEqual(["s77777"])
  })
  it("class grades come first; already-chosen students are excluded", () => {
    const r = searchStudents(big, "n1", { preferGrades: ["ป.5"], exclude: ["s1"] })
    expect(r.items.every((s) => s.grade === "ป.5")).toBe(true)
    expect(r.items.some((s) => s.id === "s1")).toBe(false)
  })
})

// E2E loop test 2026-09-28: Inbox → Lead → Test/Trial → Invoice → Receipt → Student → Class → Summary → Renewal
describe("end-to-end loop gaps", () => {
  it("monthly invoice typed on 28 Sep for a Saturday class bills October, not 'September · 0 sessions · ฿0'", () => {
    const r = quoteCourse({ course: monthPkg, klasses: [klass({ weekday: 6 })], startDate: "2026-09-28", periods: 1, holidays: [] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.from).toBe("2026-10-03")
    expect(r.value.to).toBe("2026-10-31")
    expect(r.value.sessions).toHaveLength(5)
    expect(r.value.total).toBe(4500)
  })

  it("converting a lead keeps the parent: family named after the child's surname, lead is primary parent, LINE carries over", () => {
    const f = familyFromLead({ name: "คุณสมชาย ใจดี", phone: "0895551212", lineUserId: "U1" }, { studentName: "ด.ช. ภูมิ ใจดี" }, "f1")
    expect(f.name).toBe("ใจดี Family")
    expect(f.parents).toEqual([{ name: "คุณสมชาย ใจดี", phone: "0895551212", lineLinked: true, primary: true }])
    expect(f.lineUserId).toBe("U1")
    expect(validateFamily(f)).toEqual([])
    // no LINE yet → family still created, just not linked
    expect(familyFromLead({ name: "คุณแม่ดาว", phone: "081-234-5678" }, { studentName: "น้องฟ้า" }, "f2").parents[0].lineLinked).toBe(false)
  })

  it("student from a parent form gets a nickname, not the full name with title", () => {
    expect(nicknameFrom("ด.ช. ภูมิ ใจดี")).toBe("ภูมิ")
    expect(nicknameFrom("เด็กหญิงฟ้า สดใส")).toBe("ฟ้า")
    expect(nicknameFrom("มะปราง")).toBe("มะปราง")
  })

  it("owner 2026-11-02: a session's teacher can be changed any time (even after it started); only a cancelled one can't", () => {
    const base = generateSessions(klass({ teacherId: null }), [], id)[0] // Tue 29 Sep 10:00–11:00
    const during = new Date("2026-09-29T10:30:00")
    expect(canChangeTeachers(base, during).ok).toBe(true)
    expect(canChangeTeachers({ ...base, teacherId: "t1" }, during).ok).toBe(true) // staffed + started: now allowed (until locked)
    expect(canChangeTeachers({ ...base, cancelled: true }, during).ok).toBe(false)
    expect(canChangeTeachers({ ...base, teacherId: "t1" }, new Date("2026-09-28T10:00:00")).ok).toBe(true)
  })
})

// Owner round 2026-09-28 after the E2E test: stages move by themselves, Test → Trial → Invoice, renewals, customer picker
describe("lead flow runs by itself", () => {
  it("approving a form books the visit (นัดสอบ/นัดทดลอง); only attending moves to สอบแล้ว/ทดลองแล้ว", () => {
    expect(APPROVE_STAGE).toEqual({ test: "test_scheduled", trial: "trial_scheduled" })
    expect(ATTENDED_STAGE).toEqual({ test: "tested", trial: "trialed" })
  })

  it("automatic moves only go forward — a late test attendance never drags a paying lead back", () => {
    expect(advanceStage("test_scheduled", "tested")).toBe("tested")
    expect(advanceStage("payment_pending", "tested")).toBe("payment_pending")
    expect(advanceStage("trialed", "payment_pending")).toBe("payment_pending")
    expect(advanceStage("archived", "enrolled")).toBe("archived")
  })

  it("a test session reads สอบวัดระดับ, not ทดลอง", () => {
    expect(sessionKindLabel({ trial: true, assessment: "test" })).toBe("สอบวัดระดับ")
    expect(sessionKindLabel({ trial: true, assessment: "trial" })).toBe("ทดลองเรียน")
    expect(sessionKindLabel({ trial: false })).toBeNull()
  })

  it("paid but first class still ahead = Active (from payment confirmation), not Inactive", () => {
    const ent: Entitlement = { id: "e", studentId: "a", courseId: "c1", subjects: ["Maths"], classIds: ["k1"], invoiceId: "i", kind: "subscription", from: "2026-10-03", to: "2026-10-31", sessionsTotal: 5 }
    expect(studentState({ id: "a" }, [ent], [], "2026-09-28")).toEqual({ status: "active", startsOn: "2026-10-03" })
    expect(studentState({ id: "a" }, [], [], "2026-09-28").status).toBe("inactive")
  })

  it("Test → Trial → Invoice: paid classes must start after the last test/trial", () => {
    const asm = (date: string): Assessment => ({ id: date, type: "trial", leadId: "l", studentId: "a", sessionId: "s", subject: "Maths", date, start: "13:00" })
    expect(lastAssessmentDate("a", [asm("2026-09-29"), asm("2026-10-03")])).toBe("2026-10-03")
    expect(lastAssessmentDate("b", [asm("2026-10-03")])).toBeNull()
    const k = klass({ id: "k1", weekday: 6 })
    const draft = (startDate: string): Invoice => ({ id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l1", courseId: "c1", classIds: ["k1"], startDate, periods: 1 }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] })
    const ctx = { branch, courses: [monthPkg], classes: [k], holidays: [] }
    // start 1 Oct → first class Sat 3 Oct = the trial day → blocked
    expect(validateInvoiceDraft(draft("2026-10-01"), invoiceTotals(draft("2026-10-01"), ctx), { lastAssessment: "2026-10-03" }).join()).toContain("หลังวันสอบ/ทดลองเรียน")
    expect(validateInvoiceDraft(draft("2026-10-04"), invoiceTotals(draft("2026-10-04"), ctx), { lastAssessment: "2026-10-03" })).toEqual([])
  })
})

describe("renewals + customer picker tell same-nickname students apart", () => {
  const fam: Family = { id: "f1", name: "ครอบครัวใจดี", parents: [{ name: "คุณสมชาย", phone: "089-555-1212", lineLinked: true, primary: true }] }
  const stu = (id: string, name: string, nickname: string, grade: string, familyId: string | null): Student =>
    ({ id, familyId, branchId: "b1", name, nickname, grade, usesBus: false, createdAt: `2026-09-${id === "s1" ? "01" : "20"}T00:00:00Z`, createdBranchId: "b1" })
  const students = [stu("s1", "ด.ช. ภูมิ ใจดี", "ภูมิ", "ป.5", "f1"), stu("s2", "ด.ญ. ภูมิ รักเรียน", "ภูมิ", "ป.4", null)]
  const leads: Lead[] = [{ id: "l1", branchId: "b1", name: "คุณแม่ดาว", childGrade: "ป.5", subject: "Maths", source: "phone", stage: "contacting", assigneeId: null, phone: "081-111-2222", lineId: "", createdAt: "2026-09-25T00:00:00Z", notes: [] }]

  it("labels carry full name, grade and family", () => {
    expect(studentLabel(students[0], "ครอบครัวใจดี")).toBe("ภูมิ (ด.ช. ภูมิ ใจดี · ป.5 · ครอบครัวใจดี)")
    expect(studentLabel(students[1])).toBe("ภูมิ (ด.ญ. ภูมิ รักเรียน · ป.4)")
  })

  // owner Row 41 (2026-10-28): siblings collapse to one family; an unlinked student counts as its own
  it("uniqueFamilies: 4 students, 2 share a family, 1 unlinked = 3 families", () => {
    expect(uniqueFamilies([{ familyId: "f1" }, { familyId: "f1" }, { familyId: "f2" }, { familyId: null }])).toBe(3)
    expect(uniqueFamilies([])).toBe(0)
  })

  it("search by name / family / phone, filter by type and grade, sort", () => {
    const rows = customerRows({ students, families: [fam], leads }, ["student", "lead", "family"])
    const f = (q: string, extra: Partial<Parameters<typeof filterCustomers>[1]> = {}) => filterCustomers(rows, { q, kinds: ["student", "lead", "family"], grade: "", sort: "name", ...extra }).map((r) => `${r.kind}:${r.id}`)
    expect(f("ภูมิ")).toEqual(expect.arrayContaining(["student:s1", "student:s2", "family:f1"]))
    expect(f("5551212")).toEqual(expect.arrayContaining(["student:s1", "family:f1"]))
    expect(f("", { kinds: ["lead"] })).toEqual(["lead:l1"])
    expect(f("ภูมิ", { kinds: ["student"], grade: "ป.4" })).toEqual(["student:s2"])
    expect(f("", { kinds: ["student"], sort: "recent" })).toEqual(["student:s2", "student:s1"])
  })
})

describe("real LINE texts", () => {
  it("invoice message has the student, the period, the total and where to pay — dates formatted, never ISO", () => {
    const k = klass({ id: "k1", weekday: 6 })
    const inv: Invoice = { id: "i", branchId: "b1", studentId: "a", number: "INV-TST-6910-0001", lines: [{ id: "l1", courseId: "c1", classIds: ["k1"], startDate: "2026-10-01", periods: 1 }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "ค่าเรียน ต.ค.", status: "approved", pdf: "ready", createdBy: "adm", createdAt: "", payments: [] }
    const b = { ...branch, bankAccount: { bank: "กสิกร", branchName: "", name: "NockAcademy", number: "123-4-56789-0" } }
    const text = invoiceMessage(inv, invoiceTotals(inv, { branch: b, courses: [monthPkg], classes: [k], holidays: [] }), { student: { id: "a", familyId: null, branchId: "b1", name: "ด.ช. ภูมิ ใจดี", nickname: "ภูมิ", grade: "ป.5", usesBus: false, createdAt: "", createdBranchId: "b1" }, branch: b })
    expect(text).toContain("INV-TST-6910-0001")
    expect(text).toContain("฿4,500")
    expect(text).toContain("123-4-56789-0")
    expect(text).toContain("3 ต.ค.")
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })
})

// Owner 2026-09-29: leave with quota extends the package one class; re-schedule only inside the same week
describe("leave quota and re-schedule", () => {
  const k = klass({ id: "k1", weekday: 2, studentIds: ["a"] }) // Tuesdays 10:00
  const sessions = generateSessions(k, [], id).map((x) => ({ ...x, studentIds: ["a"] })) // 29 Sep, 6 Oct, 13 Oct, 20 Oct …
  const ent: Entitlement = { id: "e1", studentId: "a", courseId: "c1", subjects: ["Maths"], classIds: ["k1"], invoiceId: "i", kind: "subscription", from: "2026-09-29", to: "2026-10-27", sessionsTotal: 4 }
  const leave = (date: string): Attendance => ({ sessionId: sessions.find((x) => x.date === date)!.id, studentId: "a", status: "leave", markedBy: "adm", markedAt: "" })
  const ctx = (attendance: Attendance[]) => ({ sessions, attendance, classes: [k], holidays: [] })

  it("leave with quota left: quota used, package ends one class later (the next Tuesday)", () => {
    expect(leaveLedger(ent, ctx([leave("2026-10-06")]))).toEqual([{ sessionId: expect.any(String), date: "2026-10-06", quota: true }])
    expect(resolveEntitlements([ent], [], ctx([leave("2026-10-06")]))[0].to).toBe("2026-11-03")
  })

  it("leave after the quota is gone adds nothing — end date stays", () => {
    const two = ctx([leave("2026-10-06"), leave("2026-10-20")])
    expect(leaveLedger(ent, two).map((l) => l.quota)).toEqual([true, false])
    expect(resolveEntitlements([ent], [], two)[0].to).toBe("2026-11-03")
  })

  it("the extra class skips a holiday", () => {
    const hol: Holiday[] = [{ id: "h", branchId: "b1", date: "2026-11-03", name: "x", category: "branch" }]
    expect(resolveEntitlements([ent], [], { ...ctx([leave("2026-10-06")]), holidays: hol })[0].to).toBe("2026-11-10")
  })

  it("re-schedule within this week and next week (owner 2026-10-14), same subject, to a session not started yet", () => {
    const now = new Date("2026-09-28T08:00:00")
    const tue = sessions[0] // Tue 29 Sep
    const thu: Session = { ...tue, id: "thu", classId: "k2", date: "2026-10-01", studentIds: [] }
    const nextMon: Session = { ...tue, id: "mon", classId: "k2", date: "2026-10-05", studentIds: [] }
    const in2Weeks: Session = { ...tue, id: "mon2", classId: "k2", date: "2026-10-12", studentIds: [] }
    expect(mondayOf("2026-10-04")).toBe("2026-09-28")
    expect(canRescheduleStudent(tue, thu, "a", now, 6).ok).toBe(true)
    expect(canRescheduleStudent(tue, nextMon, "a", now, 6).ok).toBe(true)
    const r = canRescheduleStudent(tue, in2Weeks, "a", now, 6)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("การลา")
    // owner 2026-11-23: Liclass has no week-lock — two weeks away is fine, capacity still only warns
    setBranchBrands([{ id: tue.branchId, brand: "liclass" }])
    expect(canRescheduleStudent(tue, in2Weeks, "a", now, 6).ok).toBe(true)
    setBranchBrands([])
    // any subject (owner 2026-10-14: "ไม่สนว่าวิชาอะไร")
    expect(canRescheduleStudent(tue, { ...thu, subject: "English" }, "a", now, 6).ok).toBe(true)
    // a full session only warns (soft capacity, owner 2026-09-30)
    const full = canRescheduleStudent(tue, { ...thu, studentIds: ["x", "y"] }, "a", now, 2)
    expect(full.ok && full.warnings?.[0]).toContain("แนะนำไม่เกิน 2")
  })

  it("the session a student moved into still draws from their package", () => {
    const other: Session = { ...sessions[0], id: "o", classId: "k2", date: "2026-10-01" }
    expect(packageCovers(ent, other)).toBe(false)
    expect(packageCovers(ent, { ...other, rescheduledIn: ["a"] })).toBe(true)
  })
})

describe("summary send deadline (owner 2026-11-02)", () => {
  it("must reach the parent within 3 days after the class; past that it is overdue", () => {
    expect(Sum.sendDeadline({ date: "2026-09-29" }, new Date(2026, 9, 1))).toEqual({ deadline: "2026-10-02", overdue: false, daysLeft: 1 })
    expect(Sum.sendDeadline({ date: "2026-09-29" }, new Date(2026, 9, 8)).overdue).toBe(true)
  })
})

describe("session timing rules (owner 2026-11-02)", () => {
  const [s] = generateSessions(klass(), [], id)
  it("hasEnded: false before/during the class, true after its end time", () => {
    expect(Sch.hasEnded(s, new Date(2026, 8, 28, 9, 0))).toBe(false) // before it starts
    expect(Sch.hasEnded(s, new Date(2026, 9, 1, 9, 0))).toBe(true) // days later
  })
  it("sessionLocked: a session with a sent summary is locked; a draft does not lock it", () => {
    const sums = [{ sessionId: "se1", status: "sent" as const }, { sessionId: "se2", status: "draft" as const }]
    expect(Sum.sessionLocked("se1", sums)).toBe(true)
    expect(Sum.sessionLocked("se2", sums)).toBe(false)
    expect(Sum.sessionLocked("se3", sums)).toBe(false)
  })
})

describe("deleted class disappears from the calendar (owner 2026-09-29)", () => {
  it("hides cancelled sessions of a deleted class, keeps a single cancelled session visible", () => {
    const classes = [{ id: "gone", active: false }, { id: "live", active: true }]
    expect(removedWithClass({ cancelled: true, classId: "gone" }, classes)).toBe(true)
    expect(removedWithClass({ cancelled: true, classId: "live" }, classes)).toBe(false)
    expect(removedWithClass({ cancelled: false, classId: "gone" }, classes)).toBe(false)
  })
})

describe("next form is pre-filled (owner 2026-09-29: the Trial form must not start empty)", () => {
  const lead = { name: "คุณสมชาย ใจดี", phone: "089-555-1212", lineId: "@som", childGrade: "ป.5", subject: "คณิต", source: "walkin" as const }
  it("uses the family on file + every child with the subjects they already tested", () => {
    const family: Family = { id: "f", name: "ครอบครัวใจดี", parents: [{ name: "สมชาย ใจดี", phone: "089-555-1212", lineLinked: true, primary: true, relationship: "คุณพ่อ" }], address: "123 สุขุมวิท", postcode: "10110" }
    const kids = [{ id: "s1", name: "ด.ช. ภูมิ ใจดี", nickname: "ภูมิ", grade: "ป.5" }]
    const p = buildFormPrefill({ lead, family, students: kids, assessments: [{ studentId: "s1", subject: "คณิต" }, { studentId: "s1", subject: "คณิต" }] })
    expect(p.parents[0]).toMatchObject({ name: "สมชาย ใจดี", relationship: "คุณพ่อ", primary: true })
    expect(p.address).toBe("123 สุขุมวิท")
    expect(p.acquisitions).toEqual(["walkin"])
    expect(p.students).toEqual([expect.objectContaining({ name: "ด.ช. ภูมิ ใจดี", grade: "ป.5", interests: ["คณิต"] })])
  })
  it("no family yet → the lead's own name/phone/LINE ID, no children", () => {
    const p = buildFormPrefill({ lead, students: [], assessments: [] })
    expect(p.parents).toEqual([{ name: "คุณสมชาย ใจดี", phone: "089-555-1212", lineId: "@som", primary: true }])
    expect(p.students).toEqual([])
  })
})

describe("one visit for several subjects (owner 2026-09-30)", () => {
  const slot = (subject: string, date: string, start: string): FormOfferSlot => ({ id: `${subject}${date}${start}`, date, start, minutes: 60, source: "generic", teacherId: null, roomId: null, classId: null, sessionId: null })
  const offers = [
    { subject: "Maths", slots: [slot("Maths", "2026-10-01", "10:00"), slot("Maths", "2026-10-01", "13:00"), slot("Maths", "2026-10-02", "10:00")] },
    { subject: "English", slots: [slot("English", "2026-10-01", "13:00"), slot("English", "2026-10-02", "16:00")] },
  ]
  it("1 subject: its own times, 1 hour", () => {
    expect(commonSlots(offers, ["Maths"]).map((x) => `${x.date} ${x.start} ${x.minutes}`)).toEqual(["2026-10-01 10:00 60", "2026-10-01 13:00 60", "2026-10-02 10:00 60"])
  })
  it("2 subjects: a time whose teacher/room can't stay a 2nd hour (fits2h false) or that is someone's class is not offered", () => {
    const o2 = [
      { subject: "Maths", slots: [{ ...slot("Maths", "2026-10-01", "13:00"), fits2h: false }, slot("Maths", "2026-10-02", "10:00")] },
      { subject: "English", slots: [slot("English", "2026-10-01", "13:00"), { ...slot("English", "2026-10-02", "10:00"), source: "class" as const }] },
    ]
    expect(commonSlots(o2, ["Maths", "English"])).toEqual([])
    expect(commonSlots(o2, ["Maths"]).length).toBe(2) // alone, a 1-hour slot is fine
  })

  it("2 subjects: only the times both are free together, as one 2-hour block, picking sets both", () => {
    const r = commonSlots(offers, ["Maths", "English"])
    expect(r.map((x) => `${x.date} ${x.start} ${x.minutes}`)).toEqual(["2026-10-01 13:00 120"])
    expect(Object.keys(r[0].bySubject)).toEqual(["Maths", "English"])
  })
})

// grill (owner 2026-10-27): approving a Test/Trial form must be all-or-nothing and idempotent — the old
// store loop booked each pick then `set` it, so a later pick failing left the first as an orphan Session,
// and a re-approve after a transient error double-booked everything.
describe("form approval is all-or-nothing + idempotent (grill 2026-10-27)", () => {
  const teacher2 = staff("t2", ["teacher"])
  const gen = (subject: string, date: string, start: string, teacherId = "t1", roomId = "r1"): FormOfferSlot =>
    ({ id: `${subject}-${date}-${start}`, date, start, minutes: 60, source: "generic", teacherId, roomId, classId: null, sessionId: null })
  const pick = (subject: string, slot: FormOfferSlot) => ({ chosenSubject: subject, chosenSlot: slot })
  const base = { type: "test" as const, branch, staff: [teacher, teacher2], holidays, now: new Date("2026-09-20T09:00:00") }

  it("one infeasible pick (a holiday) fails the whole approval — nothing is booked, so no orphan session", () => {
    const r = planApproval({ ...base, sessions: [], picks: [pick("Maths", gen("Maths", "2026-10-01", "10:00")), pick("Maths", gen("Maths", "2026-10-13", "10:00"))] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("วันหยุด")
  })

  it("every pick feasible → one plan booking all of them, each as a new session", () => {
    const r = planApproval({ ...base, sessions: [], picks: [pick("Maths", gen("Maths", "2026-10-01", "10:00")), pick("Maths", gen("Maths", "2026-10-02", "10:00"))] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.oneVisit).toBe(false)
    expect(r.value.bookings.map((b) => b.kind)).toEqual(["new", "new"])
  })

  it("a later pick clashing with a session booked since the link was sent fails the whole plan (the first pick alone is fine)", () => {
    const busy = { id: "se0", branchId: "b1", classId: "k1", subject: "Maths", date: "2026-10-01", start: "13:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["x"], trial: false, customized: false, cancelled: false } as Session
    const ok = pick("Maths", gen("Maths", "2026-10-01", "10:00"))
    const clash = pick("Maths", gen("Maths", "2026-10-01", "13:00"))
    expect(planApproval({ ...base, sessions: [busy], picks: [ok, clash] }).ok).toBe(false)
    expect(planApproval({ ...base, sessions: [busy], picks: [ok] }).ok).toBe(true)
  })

  it("picks at the same date+time across subjects become one 2-hour visit, not two bookings", () => {
    const r = planApproval({ ...base, sessions: [], picks: [pick("Maths", gen("Maths", "2026-10-01", "10:00")), pick("English", gen("English", "2026-10-01", "10:00", "t2"))] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.oneVisit).toBe(true)
    expect(r.value.combinedDraft?.minutes).toBe(120)
  })

  it("re-approving the same submission is a no-op — priorApproval returns the first result (earliest session), so nothing is created twice", () => {
    const asm = (subId: string, sessionId: string, date: string, start: string): Assessment =>
      ({ id: `${subId}-${sessionId}`, type: "test", leadId: "l1", studentId: "stu1", sessionId, subject: "Maths", date, start, submissionId: subId })
    const assessments = [asm("sub1", "se2", "2026-10-02", "10:00"), asm("sub1", "se1", "2026-10-01", "10:00")]
    expect(priorApproval("sub1", assessments)).toEqual({ sessionId: "se1", studentId: "stu1", leadId: "l1" })
    expect(priorApproval("sub2", assessments)).toBeNull()
  })
})

describe("admin offers know which hours can become a 2-hour visit", () => {
  it("the hour before closing can't (branch closes 20:00), a free midday hour can", () => {
    const slots = findOfferSlots({ branch, staff: [teacher], sessions: [], classes: [], holidays: [], subject: "Maths", from: "2026-10-06", to: "2026-10-06", now: new Date(2026, 9, 1), minutes: 60 })
    expect(slots.find((x) => x.start === "19:00")?.fits2h).toBe(false)
    expect(slots.find((x) => x.start === "13:00")?.fits2h).toBe(true)
  })
})

describe("returning family edits details in a form (owner 2026-09-30)", () => {
  const family: Family = { id: "f", name: "ครอบครัวใจดี", parents: [{ name: "สมชาย ใจดี", phone: "089-555-1212", lineLinked: true, primary: true }], address: "123 สุขุมวิท", sources: ["walkin"] }
  const student: Student = { id: "s", familyId: "f", branchId: "b1", name: "ภูมิ ใจดี", nickname: "ภูมิ", grade: "ป.5", usesBus: false, createdAt: "", createdBranchId: "b1" }
  const sub = (p: Partial<FormSubmission>): FormSubmission => ({
    id: "x", token: "t", type: "trial", groupId: "g", primaryLeadId: "l", leadId: "l", branchId: "b1", conversationId: null, lineUserId: "U",
    parents: [{ name: "สมชาย ใจดี", phone: "0895551212", email: "som@mail.com" }], studentName: "ภูมิ ใจดี", studentGrade: "ป.6", picks: [], status: "pending", submittedAt: "", ...p,
  })

  it("lists only what really changed; blanks never erase", () => {
    const c = submissionChanges(family, student, sub({ familyAddress: "", studentSchool: "สาธิต", acquisitions: ["walkin", "facebook"] }))
    expect(c.map((x) => x.label)).toEqual(["ผู้ปกครอง สมชาย ใจดี: อีเมล", "รู้จักเราจาก", "นักเรียน: ชั้น", "นักเรียน: โรงเรียน"])
    expect(submissionChanges(family, student, sub({ parents: [{ name: "สมชาย ใจดี", phone: "089-555-1212" }], studentGrade: "ป.5" }))).toEqual([])
  })

  it("merge keeps what's on file for blank answers, adds a new parent, unions sources", () => {
    const m = mergeSubmission(family, student, sub({ parents: [{ name: "สมชาย ใจดี", phone: "0895551212", email: "som@mail.com" }, { name: "สมหญิง ใจดี", phone: "0811112222" }], familyAddress: "", acquisitions: ["facebook"] }))
    expect(m.family?.address).toBe("123 สุขุมวิท")
    expect(m.family?.parents.map((p) => p.name)).toEqual(["สมชาย ใจดี", "สมหญิง ใจดี"])
    expect(m.family?.parents[0].email).toBe("som@mail.com")
    expect(m.family?.sources).toEqual(["walkin", "facebook"])
    expect(m.student?.grade).toBe("ป.6")
  })
})

describe("parent form reads grades/subjects in its language (owner 2026-09-30)", () => {
  it("grades convert automatically", () => {
    expect(["อ.2", "ป.5", "ม.1", "ม.4"].map((g) => gradeLabel(g, "en"))).toEqual(["K2", "G5", "G7", "G10"])
    expect(["อ.3", "ป.5", "ม.2", "ม.6"].map((g) => gradeLabel(g, "ja"))).toEqual(["年長", "小5", "中2", "高3"])
    expect(gradeLabel("ป.5", "th")).toBe("ป.5")
  })
  it("subjects use the Settings name for that language, else the Thai name", () => {
    const names = { "คณิต": { en: "Math", ja: "数学" }, "วิทย์": { en: "" } }
    expect(subjectLabel("คณิต", "ja", names)).toBe("数学")
    expect(subjectLabel("วิทย์", "en", names)).toBe("วิทย์")
    expect(subjectLabel("คณิต", "th", names)).toBe("คณิต")
  })
})

describe("invoice with several courses (Staging, owner 2026-09-30)", () => {
  const maths = klass({ id: "k1", weekday: 2 })
  const eng = klass({ id: "k2", subject: "English", weekday: 4, minutes: 90 })
  const priv = klass({ id: "k3", type: "single", weekday: 5 })
  const engPkg: Course = { ...monthPkg, id: "c2", name: "English P5", subjects: ["English"], price: 3000, courseFee: 200 }
  const privPkg: Course = { ...monthPkg, id: "c3", name: "Maths Private", format: "single", unit: "hour", duration: 12, price: 7200 }
  const ctx = { branch, courses: [monthPkg, engPkg, privPkg], classes: [maths, eng, priv], holidays: [] }
  const inv = (lines: Invoice["lines"]): Invoice => ({ id: "i", branchId: "b1", studentId: "a", number: null, lines, bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] })

  it("each line is priced on its own and the invoice adds them up", () => {
    const t = invoiceTotals(inv([
      { id: "a", courseId: "c1", classIds: ["k1"], startDate: "2026-10-01", periods: 1 },
      { id: "b", courseId: "c2", classIds: ["k2"], startDate: "2026-10-01", periods: 1 },
    ]), ctx)
    expect(t.lines.map((l) => l.amount)).toEqual([4500, 3000])
    expect(t.courseFee).toBe(200)
    expect(t.total).toBe(7700)
    // bus legs follow the union of class days, once per day
    expect(invoiceSessionDates(t.lines)).toEqual([...new Set([...t.lines[0].quote!.sessions, ...t.lines[1].quote!.sessions])].sort())
  })

  it("the same course + class twice on one invoice is blocked; a line without a class names which course", () => {
    const dup = inv([{ id: "a", courseId: "c1", classIds: ["k1"], startDate: "2026-10-01", periods: 1 }, { id: "b", courseId: "c1", classIds: ["k1"], startDate: "2026-11-01", periods: 1 }])
    expect(validateInvoiceDraft(dup, invoiceTotals(dup, ctx)).join()).toContain("ซ้ำ")
    const noClass = inv([{ id: "a", courseId: "c1", classIds: ["k1"], startDate: "2026-10-01", periods: 1 }, { id: "b", courseId: "c2", classIds: [], startDate: "2026-10-01", periods: 1 }])
    expect(validateInvoiceDraft(noClass, invoiceTotals(noClass, ctx))).toEqual(["คอร์สที่ 2 (English P5): เลือกคลาสและวันเริ่มเรียน"])
  })

  it("class options match the course subject and format (เดี่ยว/กลุ่ม)", () => {
    expect(classOptionsFor(monthPkg, ctx.classes, "b1").map((k) => k.id)).toEqual(["k1"])
    expect(classOptionsFor(privPkg, ctx.classes, "b1").map((k) => k.id)).toEqual(["k3"])
    expect(classOptionsFor(monthPkg, ctx.classes, "b2")).toEqual([])
  })

  it("Select Course lists only this branch's active courses, filtered like Staging", () => {
    const other: Course = { ...monthPkg, id: "c9", branchId: "b2" }
    const ended: Course = { ...monthPkg, id: "c8", to: "2026-09-01" }
    const all = [monthPkg, engPkg, privPkg, other, ended]
    const f = (p: Partial<Parameters<typeof filterCourses>[2]>) => filterCourses(all, "b1", { q: "", subject: "", format: "", pack: "", ...p }, "2026-09-30").map((c) => c.id)
    expect(f({}).sort()).toEqual(["c1", "c2", "c3"])
    expect(f({ subject: "Maths" }).sort()).toEqual(["c1", "c3"])
    expect(f({ format: "single" })).toEqual(["c3"])
    expect(f({ pack: "hour:12" })).toEqual(["c3"])
    expect(f({ q: "english" })).toEqual(["c2"])
  })
})

describe("bus fee type + Advance Optional (Staging, owner 2026-09-30)", () => {
  const b: Branch = { ...branch, fees: [
    { id: "bs", kind: "bus", name: "Standard", price: 150 }, { id: "bf", kind: "bus", name: "โซนไกล", price: 200 },
    { id: "en", kind: "entry", name: "ค่าแรกเข้า", price: 1500 }, { id: "mk", kind: "mock", name: "Mock test", price: 800 },
  ] }
  const inv = (p: Partial<Invoice>): Invoice => ({ id: "i", branchId: "b1", studentId: "a", number: null, lines: [], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [], ...p })
  const ctx = { branch: b, courses: [], classes: [], holidays: [] }

  it("bus legs are priced by the chosen bus type", () => {
    const bus = [{ date: "2026-10-06", pickup: true, dropoff: true }]
    expect(invoiceTotals(inv({ bus, busFeeId: "bf" }), ctx).bus).toBe(400)
    expect(invoiceTotals(inv({ bus }), ctx).bus).toBe(300) // unset = first bus type
  })

  it("advance items add up; the entry fee is charged once — waived after a paid entry fee, or for an imported old student", () => {
    expect(invoiceTotals(inv({ advance: [{ feeId: "en", name: "ค่าแรกเข้า", amount: 1500 }, { feeId: "mk", name: "Mock", amount: 800 }] }), ctx).advance).toBe(2300)
    const stu = { id: "a" }
    expect(defaultAdvance(b, stu, []).map((x) => x.feeId)).toEqual(["en"])
    const paid = inv({ id: "p", status: "paid", number: "INV-1", advance: [{ feeId: "en", name: "ค่าแรกเข้า", amount: 1500 }] })
    expect(entryFeeWaiver(stu, [paid], b.fees)).toMatchObject({ reason: "paid", invoice: { number: "INV-1" } })
    expect(defaultAdvance(b, stu, [paid])).toEqual([])
    // editing that same invoice does not count it against itself
    expect(entryFeeWaiver(stu, [paid], b.fees, "p")).toBeNull()
    expect(defaultAdvance(b, undefined, [])).toEqual([])
    // strict Staging: a paid invoice without an entry fee does not waive it…
    expect(defaultAdvance(b, stu, [inv({ id: "old", status: "paid", number: "INV-0" })]).map((x) => x.feeId)).toEqual(["en"])
    // …but a student from the old-system import does, and the admin is told why (owner 2026-09-30)
    const old = { id: "a", imported: { at: "2026-06-01T00:00:00Z", source: "ระบบเดิม" } }
    expect(entryFeeWaiver(old, [], b.fees)).toMatchObject({ reason: "imported", source: "ระบบเดิม" })
    expect(defaultAdvance(b, old, [])).toEqual([])
  })
})

describe("one course on several classes + weeks pro-rate + hour packs in sessions (owner 2026-09-30)", () => {
  const tue = klass({ id: "tue", weekday: 2, start: "16:00" })
  const thu = klass({ id: "thu", weekday: 4, start: "16:00" })

  it("a monthly course on Tue + Thu is one price; the month is pro-rated by weeks with class, not by sessions", () => {
    // from Tue 20 Oct: 20, 22, 27, 29 Oct = 4 sessions but only 2 weeks → 60%
    const r = quoteCourse({ course: monthPkg, klasses: [tue, thu], startDate: "2026-10-20", periods: 1, holidays: [] })
    expect(r.ok && r.value.sessions).toEqual(["2026-10-20", "2026-10-22", "2026-10-27", "2026-10-29"])
    expect(r.ok && r.value.periods[0].weeks?.length).toBe(2)
    expect(r.ok && r.value.total).toBe(Math.round(4500 * 0.6))
    // every class meeting is its own slot, so enrolment knows which class each date belongs to
    expect(r.ok && r.value.slots.map((x) => x.classId)).toEqual(["tue", "thu", "tue", "thu"])
  })

  it("a week starts on the branch's first open day and is billed in that day's month", () => {
    const monFri = [1, 2, 3, 4, 5] as Weekday[], fromWed = [3, 4, 5, 6, 0] as Weekday[]
    expect(weekKey("2026-10-02", monFri)).toBe("2026-09-28")
    expect(weekKey("2026-10-02", fromWed)).toBe("2026-09-30")
  })

  it("hour packs become whole sessions at the class's real length; the rest is leftover minutes", () => {
    const k90 = klass({ minutes: 90 })
    const h = (duration: number, extra: Partial<Parameters<typeof quoteCourse>[0]> = {}) => {
      const r = quoteCourse({ course: { unit: "hour", duration, price: 6000 }, klasses: [k90], startDate: "2026-09-29", periods: 1, holidays: [], ...extra })
      if (!r.ok) throw new Error(r.error)
      return r.value
    }
    expect(h(24).slots.length).toBe(16) // 24 h ÷ 1:30
    expect(h(24).leftoverMinutes).toBe(0)
    expect(h(10).slots.length).toBe(6)
    expect(h(10).leftoverMinutes).toBe(60)
    expect(h(10, { leftover: "extra" }).slots.length).toBe(7) // one more session, not charged
    expect(h(10, { leftover: "extra" }).total).toBe(6000)
    expect(h(10, { leftover: "carry" }).carryOut).toBe(60)
    expect(h(10, { leftover: "drop" }).carryOut).toBe(0)
    // minutes kept last time come in: 10 h + 30 min = 7 × 90 min exactly
    expect(h(10, { carryIn: 30 }).slots.length).toBe(7)
    expect(h(10, { carryIn: 30 }).leftoverMinutes).toBe(0)
  })

  it("a leftover must be decided before the invoice can be saved", () => {
    const k90 = klass({ id: "k90", minutes: 90 })
    const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
    const inv = (leftover?: "carry"): Invoice => ({ id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] })
    const ctx = { branch, courses: [pkg], classes: [k90], holidays: [] }
    expect(validateInvoiceDraft(inv(), invoiceTotals(inv(), ctx)).join()).toContain("เศษ 60 นาที")
    expect(validateInvoiceDraft(inv("carry"), invoiceTotals(inv("carry"), ctx))).toEqual([])
  })

  it("kept minutes belong to the student + course and are used up once another invoice takes them", () => {
    const ent: Entitlement = { id: "e", studentId: "a", courseId: "h", subjects: ["Maths"], classIds: ["k"], invoiceId: "i0", kind: "sessions", from: "2026-09-01", to: "2026-10-31", sessionsTotal: 6, carryMinutes: 60 }
    const taking = (status: Invoice["status"]): Invoice => ({ id: "i1", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h", classIds: ["k"], startDate: "2026-11-01", periods: 1, carryIn: 60 }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status, pdf: "none", createdBy: "adm", createdAt: "", payments: [] })
    expect(carriedMinutes("a", "h", [ent], [])).toBe(60)
    expect(carriedMinutes("a", "other", [ent], [])).toBe(0)
    expect(carriedMinutes("b", "h", [ent], [])).toBe(0)
    expect(carriedMinutes("a", "h", [ent], [taking("draft")])).toBe(0)
    expect(carriedMinutes("a", "h", [ent], [taking("void")])).toBe(60)
    expect(carriedMinutes("a", "h", [ent], [taking("draft")], "i1")).toBe(60) // editing the invoice that holds them
  })

  it("a quota leave on a two-class package extends it to the next meeting of either class", () => {
    expect(nextClassDates([tue, thu], "2026-10-20", 2, [])).toEqual(["2026-10-22", "2026-10-27"])
  })
})

describe("extra bus days after paying (Liclass, owner 2026-09-30)", () => {
  const add = (id: string, date: string, studentId = "a"): BusAddOn => ({ id, branchId: "b1", studentId, date, pickup: true, dropoff: false, busFeeId: null, amount: 150, createdBy: "adm", createdAt: "" })
  const inv = (id: string, status: Invoice["status"], ids: string[]): Invoice => ({ id, branchId: "b1", studentId: "a", number: id, lines: [], bus: [], busExtras: ids.map((x) => ({ addOnId: x, date: "2026-10-01", pickup: true, dropoff: false, amount: 150 })), bookFee: 0, advance: [], concession: null, noteToParent: "", status, pdf: "none", createdBy: "adm", createdAt: "", payments: [] })
  const addOns = [add("x", "2026-10-02"), add("y", "2026-10-01"), add("z", "2026-10-01", "b")]

  it("legs × bus fee; at least one leg", () => {
    expect(busAddOnAmount({ pickup: true, dropoff: true }, 150)).toBe(300)
    expect(validateBusAddOn({ date: "2026-10-01", pickup: false, dropoff: false })).toMatch(/อย่างน้อย/)
  })

  it("stay pending until a live invoice charges them; a void invoice gives them back", () => {
    expect(pendingBusAddOns("a", addOns, []).map((x) => x.id)).toEqual(["y", "x"])
    expect(pendingBusAddOns("a", addOns, [inv("i1", "draft", ["y"])]).map((x) => x.id)).toEqual(["x"])
    expect(pendingBusAddOns("a", addOns, [inv("i1", "void", ["y"])]).map((x) => x.id)).toEqual(["y", "x"])
    // the invoice being edited still sees its own
    expect(pendingBusAddOns("a", addOns, [inv("i1", "draft", ["y"])], "i1").map((x) => x.id)).toEqual(["y", "x"])
    expect(billedOn("y", [inv("i1", "sent", ["y"])])?.id).toBe("i1")
  })

  it("the same leg on the same day is added once", () => {
    expect(duplicateBusDay("a", [{ date: "2026-10-02", pickup: true, dropoff: false }], addOns)).toBe("2026-10-02")
    expect(duplicateBusDay("a", [{ date: "2026-10-02", pickup: false, dropoff: true }], addOns)).toBeNull()
    expect(duplicateBusDay("a", [{ date: "2026-10-05", pickup: true, dropoff: false }, { date: "2026-10-05", pickup: true, dropoff: true }], addOns)).toBe("2026-10-05")
  })

  it("an invoice can carry only the bus charge — and it adds to the total", () => {
    const i = inv("i2", "draft", ["x", "y"])
    const t = invoiceTotals(i, { branch, courses: [], classes: [], holidays: [] })
    expect(t.busExtra).toBe(300)
    expect(t.total).toBe(300)
    expect(validateInvoiceDraft(i, t)).toEqual([])
  })
})

describe("Credit Note: refund or keep as course credit (owner 2026-09-30)", () => {
  const k = klass({ id: "k1", weekday: 2 })
  const ctx = { branch, courses: [monthPkg], classes: [k], holidays: [] }
  const paid: Invoice = {
    id: "i1", branchId: "b1", studentId: "a", number: "INV-1", lines: [{ id: "l1", courseId: "c1", classIds: ["k1"], startDate: "2026-10-01", periods: 1 }],
    bus: [{ date: "2026-10-06", pickup: true, dropoff: true }], bookFee: 350, advance: [], concession: null, noteToParent: "", status: "paid", pdf: "ready", createdBy: "adm", createdAt: "",
    payments: [{ id: "p", amount: 5150, method: "transfer", reference: "", recordedBy: "adm", recordedAt: "", confirmedBy: "mgr" }],
  }
  const totals = invoiceTotals(paid, ctx)
  const cn = (p: Partial<CreditNote>): CreditNote => ({ id: "cn1", branchId: "b1", studentId: "a", invoiceId: "i1", number: "CN-1", mode: "refund", items: [], reasons: ["ลาออก / เลิกเรียน"], remark: "", status: "pending_approval", createdBy: "adm", createdAt: "", ...p })

  it("lists what can go back, each with its most; earlier notes are taken off", () => {
    expect(Refund.refundableItems(paid, totals, []).map((i) => [i.key, i.max])).toEqual([["line:l1", 4500], ["bus", 300], ["book", 350]])
    const earlier = cn({ items: [{ key: "book", label: "ค่าหนังสือ", amount: 350 }], status: "approved" })
    expect(Refund.refundableItems(paid, totals, [earlier]).map((i) => i.key)).toEqual(["line:l1", "bus"])
  })

  it("the course equipment fee is its own tickable item, apart from the tuition (owner 2026-11-17)", () => {
    const withFee = { ...monthPkg, courseFee: 400 }
    const t = invoiceTotals(paid, { branch, courses: [withFee], classes: [k], holidays: [] })
    const items = Refund.refundableItems(paid, t, [])
    expect(items.find((i) => i.key === "line:l1")!.max).toBe(4500)
    expect(items.find((i) => i.key === "courseFee:l1")).toMatchObject({ max: 400, courseId: "c1" })
  })

  it("suggests the unused share when the student stops mid-month", () => {
    // Oct 2026 Tuesdays: 6, 13, 20, 27 → stop from 20 Oct = 2 of 4 unused
    expect(Refund.unusedShare(totals.lines[0], "2026-10-20")).toEqual({ unused: 2, of: 4, amount: 2250 })
  })

  it("needs a reason, at least one item, no more than each item and than what was paid", () => {
    const max = Refund.refundableItems(paid, totals, [])
    const v = (p: Partial<CreditNote>) => Refund.validateCreditNote(cn(p), paid, max, [])
    expect(v({ items: [] })).toMatch(/อย่างน้อย/)
    expect(v({ items: [{ key: "bus", label: "ค่ารถ", amount: 400 }] })).toMatch(/ไม่เกิน 300/)
    expect(v({ items: [{ key: "bus", label: "ค่ารถ", amount: 300 }], reasons: [], remark: "" })).toMatch(/เหตุผล/)
    expect(v({ items: [{ key: "bus", label: "ค่ารถ", amount: 300 }] })).toBeNull()
    expect(Refund.validateCreditNote(cn({ items: [{ key: "bus", label: "ค่ารถ", amount: 300 }] }), { ...paid, status: "sent" }, max, [])).toMatch(/ชำระครบ/)
  })

  it("maker–checker like invoices", () => {
    expect(Refund.canApproveCreditNote(cn({}), admin).ok).toBe(false) // created by adm
    expect(Refund.canApproveCreditNote(cn({}), manager).ok).toBe(true)
    expect(Refund.canApproveCreditNote(cn({}), teacher).ok).toBe(false)
    expect(Refund.canForceApproveCreditNote(cn({}), admin, "อยู่คนเดียว").ok).toBe(true)
  })

  it("refund needs the account it left from (to match the statement)", () => {
    expect(Refund.validateRefundRecord(cn({ status: "approved" }), { fromAccount: "", date: "2026-10-20", reference: "x" })).toMatch(/บัญชี/)
    expect(Refund.validateRefundRecord(cn({ status: "approved" }), { fromAccount: "KBank 222", date: "2026-10-20", reference: "x" })).toBeNull()
    expect(Refund.validateRefundRecord(cn({ status: "approved", mode: "credit" }), { fromAccount: "KBank", date: "2026-10-20", reference: "x" })).toMatch(/เครดิต/)
  })

  it("credit belongs to student + course, is used once, and never more than that course's charge", () => {
    const credit = cn({ mode: "credit", status: "approved", items: [{ key: "line:l1", label: "Maths", courseId: "c1", amount: 5000 }] })
    expect(Refund.availableCredit("a", "c1", [credit], [])).toEqual([{ creditNoteId: "cn1", amount: 5000 }])
    expect(Refund.availableCredit("a", "c2", [credit], [])).toEqual([])
    expect(Refund.availableCredit("b", "c1", [credit], [])).toEqual([])
    const next: Invoice = { ...paid, id: "i2", status: "draft", payments: [], lines: [{ id: "l2", courseId: "c1", classIds: ["k1"], startDate: "2026-11-01", periods: 1 }], bus: [], bookFee: 0 }
    const use = Refund.autoCredits("a", invoiceTotals(next, ctx).lines, [credit], [])
    expect(use).toEqual([{ creditNoteId: "cn1", courseId: "c1", amount: 4500 }]) // capped at the course charge
    const withCredit = { ...next, creditsUsed: use }
    expect(invoiceTotals(withCredit, ctx).total).toBe(0)
    expect(Refund.availableCredit("a", "c1", [credit], [withCredit])).toEqual([{ creditNoteId: "cn1", amount: 500 }])
    expect(Refund.availableCredit("a", "c1", [credit], [{ ...withCredit, status: "void" }])[0].amount).toBe(5000)
  })
})

describe("paper invoice / receipt (owner template INV + REC, 2026-09-30)", () => {
  const k = klass({ id: "k1", weekday: 2 })
  const b: Branch = { ...branch, fees: [{ id: "bs", kind: "bus", name: "Standard", price: 150 }], promotions: [] }
  const pkg: Course = { ...monthPkg, courseFee: 300 }
  const inv: Invoice = {
    id: "i", branchId: "b1", studentId: "a", number: "690930-01-002-0001", lines: [{ id: "l", courseId: "c1", classIds: ["k1"], startDate: "2026-10-20", periods: 2 }],
    bus: [{ date: "2026-10-20", pickup: true, dropoff: true }], busFeeId: "bs", busExtras: [{ addOnId: "x", date: "2026-10-01", pickup: true, dropoff: false, amount: 150 }],
    bookFee: 350, advance: [{ feeId: "en", name: "ค่าแรกเข้า", amount: 1500 }], concession: { amount: 200, remark: "ลูกค้าเก่า" }, creditsUsed: [{ creditNoteId: "cn", courseId: "c1", amount: 100 }],
    noteToParent: "", status: "approved", pdf: "ready", createdBy: "adm", createdAt: "2026-09-30T03:00:00Z", payments: [],
  }
  const totals = invoiceTotals(inv, { branch: b, courses: [pkg], classes: [k], holidays: [] })

  it("the printed lines always add up to the invoice total — a month per row, discounts as negative rows", () => {
    const items = Doc.invoiceItems(inv, totals, b)
    expect(items.reduce((a, i) => a + i.amount, 0)).toBe(totals.total)
    expect(items.filter((i) => i.description.startsWith("ค่าคอร์ส")).length).toBe(2) // Oct (pro-rated) + Nov
    expect(items.find((i) => i.description.startsWith("ค่ารถรับส่ง"))).toMatchObject({ qty: 2, unitPrice: 150, amount: 300 })
    expect(items.find((i) => i.description.startsWith("ส่วนลดพิเศษ"))?.amount).toBe(-200)
  })

  it("customer = student's full name unless the family gave tax details; due at month end; file named like the template", () => {
    expect(Doc.customerOf({ name: "ด.ช.ภูมิ ใจดี" })).toEqual({ name: "ด.ช.ภูมิ ใจดี", address: "", taxId: "" })
    expect(Doc.customerOf({ name: "ด.ช.ภูมิ" }, { taxInfo: { customerName: "บจก. ใจดี", taxId: "0105", address: "กทม." } }).name).toBe("บจก. ใจดี")
    expect(Doc.invoiceDates(inv)).toEqual({ date: "2026-09-30", dueBy: "2026-09-30" })
    expect(Doc.documentFileName("690930-01-002-0001", "ด.ช.ภูมิ/ใจดี")).toBe("690930-01-002-0001 ด.ช.ภูมิใจดี")
    expect(Doc.receiptDate({ payments: [{ id: "p", amount: 1, method: "cash", reference: "", recordedBy: "a", recordedAt: "2026-10-02T09:00:00Z", confirmedBy: "m" }] })).toBe("2026-10-02")
  })
})

describe("Liclass invoice feedback (Pin, 6 Oct)", () => {
  const k = klass({ id: "k1", weekday: 2, name: "Eng Active+Math" })
  const li: Branch = { ...branch, brand: "liclass", fees: [{ id: "bs", kind: "bus", name: "Standard", price: 150 }], promotions: [] }
  const mirai: Course = { ...monthPkg, name: "Mirai", courseFee: 180 }
  const inv: Invoice = {
    id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "c1", classIds: ["k1"], startDate: "2026-10-20", periods: 1 }],
    bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "2026-09-30T03:00:00Z", payments: [],
  }
  const ctx = { branch: li, courses: [mirai], classes: [k], holidays: [] }

  it("the course's fixed charge (Course fee) is added to the invoice by itself", () => {
    const t = invoiceTotals(inv, ctx)
    expect(t.courseFee).toBe(180)
    expect(t.total).toBe(roundUpTo(t.course + 180, 10))
  })

  it("the Liclass paper names the course, not the class, and the round-up row keeps the lines adding up", () => {
    const t = invoiceTotals(inv, ctx)
    const items = Doc.invoiceItems(inv, t, li)
    expect(items.some((i) => i.description.includes("Eng Active+Math"))).toBe(false)
    expect(items.some((i) => i.description.includes("Mirai"))).toBe(true)
    expect(items.reduce((a, i) => a + i.amount, 0)).toBe(t.total)
    // NockAcademy keeps the class names
    const na = Doc.invoiceItems(inv, invoiceTotals(inv, { ...ctx, branch: { ...li, brand: "nockacademy" } }), { ...li, brand: "nockacademy" })
    expect(na.some((i) => i.description.includes("Eng Active+Math"))).toBe(true)
  })

  it("a student who does not ride the bus at all: untick every leg, no bus fee", () => {
    const legs = defaultBusLegs(["2026-10-20", "2026-10-27"], true)
    expect(usesNoBus(legs)).toBe(false)
    const none = setAllBusLegs(legs, false)
    expect(usesNoBus(none)).toBe(true)
    expect(busTotal(none, 150)).toBe(0)
    const t = invoiceTotals({ ...inv, bus: none, busFeeId: "bs" }, ctx)
    expect(t.bus).toBe(0)
    expect(Doc.invoiceItems({ ...inv, bus: none }, t, li).some((i) => i.description.startsWith("送迎バス代"))).toBe(false)
  })
})

describe("sheet rows 56 + 60 (retroactive invoice, course summary after payment)", () => {
  const k = klass({ id: "k1", weekday: 2 })
  const b: Branch = { ...branch, promotions: [] }
  const inv: Invoice = {
    id: "i", branchId: "b1", studentId: "a", number: "N1", lines: [{ id: "l", courseId: "c1", classIds: ["k1"], startDate: "2026-10-20", periods: 1 }],
    bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "2026-11-05T03:00:00Z", payments: [],
  }
  const ctx = { branch: b, courses: [monthPkg], classes: [k], holidays: [] }

  it("row 56: a start date before today is allowed but needs a reason", () => {
    expect(isBackdated("2026-10-20", "2026-11-05")).toBe(true)
    expect(isBackdated("2026-11-05", "2026-11-05")).toBe(false)
    const t = invoiceTotals(inv, ctx)
    expect(validateInvoiceDraft(inv, t, { today: "2026-11-05" }).some((e) => e.includes("ย้อนหลัง"))).toBe(true)
    const ok = { ...inv, lines: [{ ...inv.lines[0], backdateRemark: "ลูกค้าจ่ายแล้ว ออกใบตามหลัง" }] }
    expect(validateInvoiceDraft(ok, invoiceTotals(ok, ctx), { today: "2026-11-05" }).some((e) => e.includes("ย้อนหลัง"))).toBe(false)
  })

  it("row 60: the receipt message carries the course summary (hours, days, start–end, leaves)", () => {
    const t = invoiceTotals(inv, ctx)
    const text = receiptMessage({ ...inv, receiptNumber: "RC-1" }, t.total, { student: { nickname: "เดีย", name: "เดีย ก" } as Student, totals: t, branch: b })
    expect(text).toContain("ชั่วโมง")
    expect(text).toContain("เริ่มเรียน")
    expect(text).toContain("ลาได้")
    expect(text).toContain("จบคอร์ส")
  })
})

describe("parent message language (owner 2026-11-19): Liclass = Japanese, NockAcademy = Thai", () => {
  const k = klass({ id: "k1", weekday: 2 })
  const inv: Invoice = {
    id: "i", branchId: "b1", studentId: "a", number: "INV-1", lines: [{ id: "l", courseId: "c1", classIds: ["k1"], startDate: "2026-10-20", periods: 1 }],
    bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "approved", pdf: "ready", createdBy: "adm", createdAt: "2026-10-01T03:00:00Z", payments: [],
  }
  const stu = { id: "a", familyId: null, branchId: "b1", name: "ด.ช. ภูมิ", nickname: "ภูมิ", grade: "ป.5", usesBus: false, createdAt: "", createdBranchId: "b1" } as Student
  const thai = /[\u0E00-\u0E3E\u0E40-\u0E7F]/ // Thai letters — not ฿ (U+0E3F), the currency sign
  const lang = (brand: "liclass" | "nockacademy") => {
    const b: Branch = { ...branch, brand, promotions: [] }
    const t = invoiceTotals(inv, { branch: b, courses: [{ ...monthPkg, name: "Mirai" }], classes: [{ ...k, name: "Eng" }], holidays: [] })
    return { b, t }
  }
  it("an invoice goes out in ONE language: Liclass = Japanese only, NockAcademy = Thai only (owner 2026-11-19)", () => {
    const li = lang("liclass"), na = lang("nockacademy")
    const ja = invoiceMessage(inv, li.t, { student: { ...stu, name: "Pum", nickname: "Pum" }, branch: li.b })
    expect(ja).toMatch(/[\u3040-\u30FF]/); expect(ja).not.toMatch(thai); expect(ja).not.toContain("Amount due"); expect(ja).not.toContain("———")
    const th = invoiceMessage(inv, na.t, { student: stu, branch: na.b })
    expect(th).toMatch(thai); expect(th).not.toMatch(/[\u3040-\u30FF]/); expect(th).not.toContain("Amount due"); expect(th).not.toContain("———")
  })
  it("Liclass: no Thai letter anywhere in the invoice, receipt, void or family receipt", () => {
    const { b, t } = lang("liclass")
    const bank = { ...b, bankAccount: { ...b.bankAccount, bank: "KBank", name: "Liclass Co" } }
    for (const text of [
      invoiceMessage(inv, t, { student: { ...stu, name: "Pum", nickname: "Pum" }, branch: bank }),
      receiptMessage({ ...inv, receiptNumber: "RC-1" }, t.total, { student: { ...stu, name: "Pum", nickname: "Pum" }, totals: t, branch: bank }),
      voidMessage(inv, { student: { ...stu, name: "Pum", nickname: "Pum" }, brand: "liclass" }),
      familyReceiptMessage("RC-1", [{ number: "INV-1", total: 100, student: { nickname: "Pum" } }], "liclass"),
    ]) { expect(text).not.toMatch(thai); expect(text).toMatch(/[\u3040-\u30FF]/); expect(text).not.toContain("———") } // every parent message is Japanese only now (owner 2026-11-19: LI = JP, NA = TH)
  })
  it("NockAcademy: Thai only, no Japanese", () => {
    const { b, t } = lang("nockacademy")
    const text = invoiceMessage(inv, t, { student: stu, branch: b })
    expect(text).toMatch(thai); expect(text).not.toMatch(/[\u3040-\u30FF]/) // Thai only now — see the one-language test above
  })
  it("the staff's own note goes out once, as written", () => {
    const { b, t } = lang("nockacademy")
    const text = invoiceMessage({ ...inv, noteToParent: "ขอบคุณที่ต่อคอร์ส" }, t, { student: stu, branch: b })
    expect(text.split("ขอบคุณที่ต่อคอร์ส").length - 1).toBe(1)
  })
})

describe("flexible class time: 1 of 2 hours (owner 2026-09-30)", () => {
  const k120 = klass({ id: "k2h", minutes: 120, start: "16:00" })
  const sess = (id: string, date: string, p: Partial<Session> = {}): Session => ({ id, branchId: "b1", classId: "k2h", subject: "Maths", date, start: "16:00", minutes: 120, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["a"], trial: false, customized: false, cancelled: false, ...p })

  it("seat = this session → standing class seat → whole class; options are the whole class then each hour", () => {
    const withSeat = { ...k120, seats: { a: { offset: 0, minutes: 60 } } }
    expect(Seats.seatOf(sess("s1", "2026-10-06"), "a", withSeat)).toEqual({ offset: 0, minutes: 60 })
    expect(Seats.seatOf(sess("s1", "2026-10-06", { seats: { a: { offset: 60, minutes: 60 } } }), "a", withSeat)).toEqual({ offset: 60, minutes: 60 })
    expect(Seats.seatOf(sess("s1", "2026-10-06"), "b", withSeat)).toEqual({ offset: 0, minutes: 120 })
    expect(Seats.seatOptions(120).map((o) => Seats.seatLabel(o, 120))).toEqual(["เต็มคลาส (2 ชม.)", "ชม.แรก (1 ชม.)", "ชม.หลัง (1 ชม.)"])
    expect(Seats.seatTime("16:00", { offset: 60, minutes: 60 })).toBe("17:00–18:00")
  })

  it("an hour pack on the first hour only gives twice the sessions at the same price", () => {
    const pkg: Course = { ...monthPkg, id: "h24", unit: "hour", duration: 24, price: 6000 }
    const inv = (seats?: Record<string, { offset: number; minutes: number }>): Invoice => ({ id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h24", classIds: ["k2h"], startDate: "2026-10-06", periods: 1, seats }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] })
    const ctx = { branch, courses: [pkg], classes: [k120], holidays: [] }
    expect(invoiceTotals(inv(), ctx).lines[0].quote?.slots.length).toBe(12)
    const half = invoiceTotals(inv({ k2h: { offset: 0, minutes: 60 } }), ctx)
    expect(half.lines[0].quote?.slots.length).toBe(24)
    expect(half.total).toBe(6000)
  })

  it("hour packs are used up by minutes really attended; leftover minutes stay in the balance", () => {
    const e: Entitlement = { id: "e", studentId: "a", courseId: "h", subjects: ["Maths"], classIds: ["k2h"], invoiceId: "i", kind: "sessions", from: "2026-10-01", to: "2026-12-31", sessionsTotal: 12, minutesTotal: 24 * 60 }
    const sessions = [sess("s1", "2026-10-06"), sess("s2", "2026-10-13"), sess("s3", "2026-10-20")]
    const att: Attendance[] = [
      { sessionId: "s1", studentId: "a", status: "present", markedBy: "t1", markedAt: "" },
      { sessionId: "s2", studentId: "a", status: "present", minutes: 60, markedBy: "t1", markedAt: "" }, // came for 1 of 2 hours
      { sessionId: "s3", studentId: "a", status: "leave", markedBy: "t1", markedAt: "" },
    ]
    const b = balance(e, sessions, att, [k120])
    expect(b.remainingMinutes).toBe(24 * 60 - 180)
    expect(b.remaining).toBe(10) // 1260 min ÷ 120 = 10 full sessions, 60 min still there
    expect(Seats.minutesCharged({ status: "absent" }, { offset: 0, minutes: 60 })).toBe(60)
    expect(Seats.attendedChoices({ offset: 0, minutes: 120 })).toEqual([120, 90, 60, 30])
  })
})

describe("lesson summary: Book / Topic / Lesson Detail / Feedback (owner 2026-09-30)", () => {
  const books = [{ id: "b1", branchId: "br", name: "Hello English 1", createdBy: "t", createdAt: "1" }, { id: "b2", branchId: "br", name: "Maths Challenge", createdBy: "t", createdAt: "2" }]

  it("same name in any case/spacing is the same book; near misses are asked about", () => {
    expect(Les.findSame(books, "  hello   ENGLISH 1 ")?.id).toBe("b1")
    expect(Les.findSame(books, "Hello English 2")).toBeUndefined()
    expect(Les.findSimilar(books, "Helo English 1").map((b) => b.id)).toEqual(["b1"])
    expect(Les.findSimilar(books, "Science")).toEqual([])
    expect(Les.cleanName("  Unit  3 ")).toBe("Unit 3")
    expect(Les.validateCatalogName("   ")).toMatch(/พิมพ์/)
  })

  it("teachers of the branch use and tidy the catalog", () => {
    expect(Les.canUseCatalog(teacher, "b1")).toBe(true)
    expect(Les.canUseCatalog(teacher, "other-branch")).toBe(false)
  })

  it("a new summary starts where the student left off: same book, next topic", () => {
    const topics = [
      { id: "t1", bookId: "b1", name: "Unit 1", createdBy: "t", createdAt: "1" },
      { id: "t2", bookId: "b1", name: "Unit 2", createdBy: "t", createdAt: "2" },
    ]
    const sum = (id: string, sessionId: string, topicId: string): LessonSummary => ({ id, sessionId, studentId: "a", text: "", bookId: "b1", topicId, status: "sent", authorId: "t", lastEditorId: "t", history: [] })
    const dates = new Map([["s1", "2026-09-01"], ["s2", "2026-09-08"]])
    expect(Les.suggestLesson("a", [sum("x", "s1", "t1")], dates, topics)).toEqual({ bookId: "b1", topicId: "t2" })
    expect(Les.suggestLesson("a", [sum("x", "s1", "t1"), sum("y", "s2", "t2")], dates, topics)).toEqual({ bookId: "b1", topicId: "t2" }) // last topic: stay
    expect(Les.suggestLesson("b", [sum("x", "s1", "t1")], dates, topics)).toEqual({})
  })

  it("parents get Book, Topic, Lesson Detail and the feedback", () => {
    const text = summaryMessage({ id: "s", sessionId: "x", studentId: "a", text: "ตั้งใจเรียนดีมาก", detail: "หน้า 12–15", status: "approved", authorId: "t", lastEditorId: "t", history: [] },
      { student: { id: "a", familyId: null, branchId: "b1", name: "ด.ช. โจ้", nickname: "โจ้", grade: "ป.3", usesBus: false, createdAt: "", createdBranchId: "b1" }, session: { subject: "อังกฤษ", date: "2026-10-01", start: "16:00" }, book: "Hello English 1", topic: "Unit 2" })
    expect(text).toContain("หนังสือ / Book: Hello English 1")
    expect(text).toContain("บทเรียน / Topic: Unit 2")
    expect(text).toContain("รายละเอียด / Details: หน้า 12–15")
    expect(text).toContain("ตั้งใจเรียนดีมาก")
  })
})

describe("Sales Tax Report (owner file, 2026-09-30)", () => {
  const pay = (at: string) => [{ id: "p", amount: 1000, method: "transfer" as const, reference: "", recordedBy: "a", recordedAt: `${at}T09:00:00Z`, confirmedBy: "m" }]
  const inv = (id: string, number: string, status: Invoice["status"], paidOn: string | null, branchId = "b1"): Invoice => ({ id, branchId, studentId: "s1", number, lines: [], bus: [], bookFee: 1000, advance: [], concession: null, noteToParent: "", status, pdf: "ready", createdBy: "adm", createdAt: "2026-09-01T00:00:00Z", payments: paidOn ? pay(paidOn) : [] })
  const ctx = (invoices: Invoice[], creditNotes: CreditNote[] = []) => ({
    invoices, creditNotes, students: [{ id: "s1", name: "ด.ช. ภูมิ ใจดี", familyId: null }], families: [],
    branches: [{ id: "b1", brand: "nockacademy" as const }, { id: "b2", brand: "liclass" as const }], totalOf: (i: Invoice) => i.bookFee,
  })

  it("paid invoices on the day the money came in, statement order; unpaid ones are left out", () => {
    const rows = Doc.salesTaxRows("2026-10", ctx([
      inv("a", "691001-01-001-0002", "paid", "2026-10-05"), inv("b", "690930-02-001-0001", "paid", "2026-10-02", "b2"),
      inv("c", "690930-01-001-0001", "paid", "2026-09-30"), inv("d", "691001-01-001-0003", "sent", null),
    ]))
    expect(rows.map((r) => [r.date, r.number, r.business])).toEqual([["2026-10-02", "690930-02-001-0001", "liclass"], ["2026-10-05", "691001-01-001-0002", "nockacademy"]])
    expect(rows[0].customer).toBe("ด.ช. ภูมิ ใจดี")
  })

  it("approved credit notes are negative rows in the month issued, pointing at the invoice; totals per business", () => {
    const cn: CreditNote = { id: "cn", branchId: "b1", studentId: "s1", invoiceId: "a", number: "CN-691010-01-001-0001", mode: "refund", items: [{ key: "book", label: "ค่าหนังสือ", amount: 400 }], reasons: [], remark: "x", status: "approved", createdBy: "adm", createdAt: "2026-10-10T00:00:00Z" }
    const rows = Doc.salesTaxRows("2026-10", ctx([inv("a", "691001-01-001-0002", "paid", "2026-10-05"), inv("b", "690930-02-001-0001", "paid", "2026-10-02", "b2")], [cn, { ...cn, id: "x", status: "pending_approval" }]))
    expect(rows.find((r) => r.number.startsWith("CN"))).toMatchObject({ amount: -400, ref: "691001-01-001-0002" })
    expect(rows).toHaveLength(3)
    expect(Doc.salesTaxTotals(rows)).toEqual({ total: 1600, byBusiness: [{ business: "liclass", amount: 1000 }, { business: "nockacademy", amount: 600 }] })
  })
})

describe("leave with / without quota, teacher leave (owner 2026-09-30)", () => {
  const k = klass({ id: "k1", weekday: 2 })
  const sess = (id: string, date: string, p: Partial<Session> = {}): Session => ({ id, branchId: "b1", classId: "k1", subject: "Maths", date, start: "10:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["a"], trial: false, customized: false, cancelled: false, ...p })
  const sessions = [sess("s1", "2026-10-06"), sess("s2", "2026-10-13"), sess("s3", "2026-10-20"), sess("s4", "2026-10-27")]
  const e: Entitlement = { id: "e", studentId: "a", courseId: "c1", subjects: ["Maths"], classIds: ["k1"], invoiceId: "i", kind: "subscription", from: "2026-10-01", to: "2026-10-31", sessionsTotal: 4 } // quota 1
  const ctx = (attendance: Attendance[], ss = sessions) => ({ sessions: ss, attendance, classes: [k], holidays: [] })
  const leave = (sessionId: string, noQuota?: boolean): Attendance => ({ sessionId, studentId: "a", status: "leave", markedBy: "t1", markedAt: "", noQuota })

  it("leave without quota never uses the quota but still extends the package", () => {
    const att = [leave("s1", true), leave("s2")]
    expect(leavesUsed(e, sessions, att)).toBe(1)
    expect(leaveLedger(e, ctx(att)).map((l) => [l.sessionId, l.quota, !!l.noQuota])).toEqual([["s1", false, true], ["s2", true, false]])
    // both extend: 31 Oct → two more Tuesdays
    expect(resolveEntitlements([e], [], ctx(att))[0].to).toBe("2026-11-10")
    // a second quota leave after the quota is gone adds nothing
    expect(resolveEntitlements([e], [], ctx([leave("s1"), leave("s2")]))[0].to).toBe("2026-11-03")
  })

  it("a leave for N sessions takes this one and the next ones of the package's classes, skipping cancelled", () => {
    const k2 = klass({ id: "k2", weekday: 4 })
    const ss = [...sessions, sess("t1", "2026-10-08", { classId: "k2" }), sess("t2", "2026-10-15", { classId: "k2", cancelled: true }), sess("x", "2026-10-09", { classId: "other" })]
    expect(leaveRunSessions("a", ss[0], ss, ["k1", "k2"], 3).map((x) => x.id)).toEqual(["s1", "t1", "s2"])
    expect(leaveRunSessions("a", ss[0], ss, ["k1"], 10).map((x) => x.id)).toEqual(["s1", "s2", "s3", "s4"])
    expect(leaveRunSessions("a", ss[0], ss, ["k1"], 0)).toEqual([])
    void k2
  })

  it("a session cancelled because the teacher was on leave (no substitute) extends every student's package", () => {
    const withLeave = sessions.map((x) => (x.id === "s2" ? { ...x, cancelled: true, teacherLeave: { teacherId: "t1", reason: "ป่วย", substituteId: null, by: "adm", at: "" } } : x))
    expect(teacherLeaveCancels(e, withLeave).map((x) => x.id)).toEqual(["s2"])
    expect(resolveEntitlements([e], [], ctx([], withLeave))[0].to).toBe("2026-11-03")
    // with a substitute nothing changes
    const sub = sessions.map((x) => (x.id === "s2" ? { ...x, teacherLeave: { teacherId: "t1", reason: "ป่วย", substituteId: "t2", by: "adm", at: "" } } : x))
    expect(teacherLeaveCancels(e, sub)).toEqual([])
  })
})

describe("Class blocks per branch / weekday / date (owner 2026-10-01)", () => {
  const b2 = (s: string, e: string) => ({ start: s, end: e })
  const wkday = [b2("13:00", "15:00"), b2("15:00", "17:00")]
  const wkend = [b2("09:00", "11:00")]
  const base = {
    specialPeriods: [] as Branch["specialPeriods"],
    blockDays: {} as NonNullable<Branch["blockDays"]>,
    blockPlans: [{ from: "2020-01-01", byDay: { 1: wkday, 2: wkday, 3: wkday, 4: wkday, 5: wkday, 6: wkend, 0: wkend } }],
  }
  // 2026-10-05 = Monday, 2026-10-10 = Saturday
  it("uses the weekday plan, a one-off day wins over it", () => {
    expect(Sch.blocksOn(base, "2026-10-05")).toEqual(wkday)
    expect(Sch.blocksOn(base, "2026-10-10")).toEqual(wkend)
    const r = Sch.applyBlocks(base, "2026-10-05", [b2("14:00", "16:00")], "day", "same")
    const nb = { ...base, ...r }
    expect(Sch.blocksOn(nb, "2026-10-05")).toEqual([b2("14:00", "16:00")])
    expect(Sch.blocksOn(nb, "2026-10-12")).toEqual(wkday)
  })
  it("'following' with Mon–Fri starts a new plan from that date; earlier dates keep the old blocks", () => {
    const nb = { ...base, ...Sch.applyBlocks(base, "2026-10-05", [b2("16:00", "18:00")], "following", "weekdays") }
    expect(Sch.blocksOn(nb, "2026-10-01")).toEqual(wkday)
    expect(Sch.blocksOn(nb, "2026-10-08")).toEqual([b2("16:00", "18:00")])
    expect(Sch.blocksOn(nb, "2026-10-10")).toEqual(wkend)
    const reach = Sch.blockChangeReaches(base, "2026-10-05", "following", "weekdays")
    expect([reach("2026-10-04"), reach("2026-10-09"), reach("2026-10-10")]).toEqual([false, true, false])
  })
  it("inside a special period the change stays in the period; higher priority period's blocks win", () => {
    const sp = (id: string, priority: "high" | "low", blocks?: Record<number, { start: string; end: string }[]>) =>
      ({ id, name: id, from: "2026-10-01", to: "2026-10-31", hours: {}, active: true, priority, blocks }) as unknown as Branch["specialPeriods"][number]
    const withP = { ...base, specialPeriods: [sp("low", "low", { 1: [b2("08:00", "10:00")] }), sp("high", "high")] }
    // the high one has no own blocks for Monday → the next period's blocks
    expect(Sch.blocksOn(withP, "2026-10-05")).toEqual([b2("08:00", "10:00")])
    const r = Sch.applyBlocks(withP, "2026-10-05", [b2("10:00", "12:00")], "following", "same")
    expect(r.periodName).toBe("high")
    const nb = { ...withP, ...r }
    expect(Sch.blocksOn(nb, "2026-10-12")).toEqual([b2("10:00", "12:00")])
    expect(Sch.blocksOn(nb, "2026-11-02")).toEqual(wkday)
    expect(Sch.blocksOn({ ...nb, specialPeriods: nb.specialPeriods.map((p) => ({ ...p, active: false })) }, "2026-10-12")).toEqual(wkday)
  })
  it("validates overlaps and end-before-start; maps moved blocks by position", () => {
    expect(Sch.validateBlocks([b2("13:00", "15:00"), b2("14:00", "16:00")])).toMatch(/ทับ/)
    expect(Sch.validateBlocks([b2("15:00", "13:00")])).toMatch(/หลังเวลาเริ่ม/)
    expect(Sch.validateBlocks(wkday)).toBeNull()
    expect(Sch.blockShifts(wkday, [b2("13:00", "15:00"), b2("15:30", "17:30")])).toEqual([{ from: b2("15:00", "17:00"), to: b2("15:30", "17:30") }])
    expect(Sch.blockFor(wkday, "14:30")).toEqual(b2("13:00", "15:00"))
    const moved = [b2("13:00", "15:00"), b2("15:30", "17:30")]
    expect(Sch.shiftInBlock("15:00", 120, wkday, moved)).toEqual({ start: "15:30", minutes: 120 })
    expect(Sch.shiftInBlock("16:00", 60, wkday, moved)).toEqual({ start: "16:30", minutes: 60 })
    expect(Sch.shiftInBlock("15:00", 120, wkday, [b2("13:00", "15:00"), b2("15:00", "16:30")])).toEqual({ start: "15:00", minutes: 90 })
    expect(Sch.shiftInBlock("13:30", 60, wkday, moved)).toBeNull()
    expect(Sch.blockFor(wkday, "17:00")).toBeNull()
  })
})

describe("Special-period classes (owner 2026-10-01)", () => {
  const period = { id: "sp1", name: "Summer", from: "2026-10-05", to: "2026-10-25", hours: {}, active: true, priority: "high" } as unknown as Branch["specialPeriods"][number]
  const branch = { id: "b1", specialPeriods: [period] } as unknown as Branch
  const special = { id: "k1", branchId: "b1", periodId: "sp1", weekday: 1, startDate: "2026-10-05", kind: "learning", start: "09:00", minutes: 120, studentIds: ["s1"], coTeacherIds: [], active: true } as unknown as Klass
  const regular = { ...special, id: "k2", periodId: undefined } as Klass
  it("a special class runs only inside its period", () => {
    const made = generateSessions(special, [], () => Math.random().toString(), 8, period.to)
    expect(made.map((x) => x.date)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19"])
  })
  it("pauses special sessions when the period is off; regular ones always stop inside an active period; both come back", () => {
    const ses = [
      { ...generateSessions(special, [], () => "a", 1)[0], id: "a", date: "2026-10-12" },
      { ...generateSessions(regular, [], () => "b", 1)[0], id: "b", date: "2026-10-12" },
    ]
    const off = { ...branch, specialPeriods: [{ ...period, active: false }] } as Branch
    let r = Sch.syncPeriodSessions(ses, [special, regular], off, "2026-10-01")
    expect(r.sessions.map((x) => x.cancelled)).toEqual([true, false])
    expect(r.sessions[0].pausedBy).toBe("sp1")
    r = Sch.syncPeriodSessions(r.sessions, [special, regular], { ...branch, specialPeriods: [{ ...period, pauseRegular: true }] } as Branch, "2026-10-01")
    expect(r.sessions.map((x) => x.cancelled)).toEqual([false, true])
    expect(r.restored).toBe(1)
    r = Sch.syncPeriodSessions(r.sessions, [special, regular], branch, "2026-10-01")
    // owner 2026-11-23: an active period always replaces the normal calendar — regular classes sit out
    expect(r.sessions.map((x) => x.cancelled)).toEqual([false, true])
    r = Sch.syncPeriodSessions(r.sessions, [special, regular], off, "2026-10-01")
    expect(r.sessions.map((x) => x.cancelled)).toEqual([true, false])
    // past sessions are never touched
    expect(Sch.syncPeriodSessions(ses, [special, regular], off, "2026-10-20").paused).toBe(0)
  })
  it("lists special classes with students before switching a period off", () => {
    expect(Sch.periodClassesWithStudents("sp1", [special, regular]).map((k) => k.id)).toEqual(["k1"])
  })
  it("owner 2026-10-09: a longer period adds the missing sessions, a shorter one lists the booked sessions it cancels", () => {
    let n = 0
    const have = generateSessions(special, [], () => `x${n++}`, 8, period.to)
    const longer = { ...branch, specialPeriods: [{ ...period, to: "2026-11-08" }] } as Branch
    expect(Sch.fillPeriodClasses(have, [special], longer, [], "2026-10-01", () => "new").map((x) => x.date)).toEqual(["2026-10-26", "2026-11-02"])
    expect(Sch.fillPeriodClasses(have, [special], branch, [], "2026-10-01", () => "new")).toEqual([])
    const cut = Sch.periodShrinkImpact(period, { ...period, to: "2026-10-12" }, [special], have, "2026-10-01")
    expect(cut.map((x) => x.date)).toEqual(["2026-10-19"])
  })
  it("owner 2026-10-09: regular classes stopped by the school extend packages — another cause does not", () => {
    const ses = [{ ...generateSessions(regular, [], () => "b", 1)[0], id: "b", date: "2026-10-12" }]
    const school = Sch.syncPeriodSessions(ses, [special, regular], { ...branch, specialPeriods: [{ ...period, pauseRegular: true }] } as Branch, "2026-10-01").sessions
    expect(school[0].pausedSchool).toBe(true)
    const other = Sch.syncPeriodSessions(school, [special, regular], { ...branch, specialPeriods: [{ ...period, pauseRegular: true, pauseCause: "other" }] } as Branch, "2026-10-01").sessions
    expect(other[0].pausedSchool).toBeUndefined()
    const e = { studentId: "s1", classIds: ["k2"], subjects: [], from: "2026-10-01", to: "2026-10-31" } as unknown as Entitlement
    expect(schoolPauseCancels(e, school).length).toBe(1)
    expect(schoolPauseCancels(e, other).length).toBe(0)
  })
})

describe("Reports definitions (owner 2026-10-01)", () => {
  it("periods and what they compare with — YTD against the same dates last year", () => {
    expect(Rep.periodRange("ytd", "2026-10-01")).toEqual({ from: "2026-01-01", to: "2026-10-01" })
    expect(Rep.compareRange("ytd", { from: "2026-01-01", to: "2026-10-01" })).toEqual({ from: "2025-01-01", to: "2025-10-01" })
    expect(Rep.periodRange("week", "2026-10-01")).toEqual({ from: "2026-09-25", to: "2026-10-01" })
    expect(Rep.compareRange("week", { from: "2026-09-25", to: "2026-10-01" })).toEqual({ from: "2026-09-18", to: "2026-09-24" })
  })
  it("no % change when there is no data to compare with", () => {
    expect(Rep.change(150, 100)).toBe(50)
    expect(Rep.change(150, 0)).toBeNull()
    expect(Rep.change(150, 10, { from: "2025-01-01", to: "2025-10-01" }, "2025-07-01")).toBeNull()
    expect(Rep.change(150, 100, { from: "2025-08-01", to: "2025-10-01" }, "2025-07-01")).toBe(50)
  })
  const row = (studentId: string, date: string, amount: number, subjects = ["คณิต"], packageKey = "1m"): Rep.RevenueRow =>
    ({ date, branchId: "b1", studentId, invoiceId: `i-${studentId}-${date}`, tuition: amount, bus: 0, advance: 0, book: 0, total: amount, lines: [{ courseId: "c", subjects, amount, packageKey, grade: "ป.5", units: 1 }] })
  it("new = first paid invoice ever (never imported students); lost 30 days after the last package; back = returning", () => {
    const students = [{ id: "a", branchId: "b1" }, { id: "b", branchId: "b1", imported: { at: "2025-01-01", source: "ระบบเดิม" } }]
    const ents = [
      { studentId: "a", from: "2026-01-01", to: "2026-01-31" }, { studentId: "a", from: "2026-02-01", to: "2026-02-28" },
      { studentId: "a", from: "2026-05-01", to: "2026-05-31" }, { studentId: "b", from: "2026-01-01", to: "2026-01-31" },
    ]
    const ev = Rep.studentEvents({ students, entitlements: ents, rows: [row("a", "2026-01-01", 4000), row("b", "2026-01-02", 4000)], today: "2026-10-01" })
    const of = (sid: string) => ev.filter((e) => e.studentId === sid).map((e) => `${e.kind}@${e.date}`)
    expect(of("a")).toEqual(["new@2026-01-01", "renewed@2026-02-01", "lost@2026-03-30", "returning@2026-05-01", "lost@2026-06-30"])
    expect(of("b")).toEqual(["lost@2026-03-02"])
    expect(Rep.renewalRate(ev, { from: "2026-01-01", to: "2026-12-31" })).toBeCloseTo(1 / 4)
  })
  it("multi-subject courses split evenly; packages show volume and value", () => {
    const r = { from: "2026-01-01", to: "2026-12-31" }
    const rows = [row("a", "2026-03-01", 6000, ["คณิต", "อังกฤษ"]), row("b", "2026-03-02", 3000, ["คณิต"], "12h")]
    expect(Rep.revenueBySubject(rows, r)).toEqual([{ subject: "คณิต", amount: 6000, share: 6000 / 9000 }, { subject: "อังกฤษ", amount: 3000, share: 3000 / 9000 }])
    expect(Rep.packageMix(rows, r).map((x) => [x.key, x.units, x.amount])).toEqual([["12h", 1, 3000], ["1m", 1, 6000]])
  })
  it("attendance rate = present ÷ (present + leave), cancelled sessions left out", () => {
    const sessions = [{ id: "s1", date: "2026-09-01", cancelled: false }, { id: "s2", date: "2026-09-02", cancelled: true }]
    const att = [{ sessionId: "s1", status: "present" as const }, { sessionId: "s1", status: "leave" as const }, { sessionId: "s2", status: "present" as const }]
    expect(Rep.attendanceRate(sessions, att, { from: "2026-09-01", to: "2026-09-30" }).rate).toBe(0.5)
  })
  it("owner 2026-10-06: needsAttention flags students with no family, and that family's missing address/LINE — archived students aren't chased", () => {
    const base = {
      today: "2026-10-06", now: new Date("2026-10-06T10:00:00"), rows: [], range: { from: "2026-10-06", to: "2026-10-06" }, prevRange: { from: "2026-10-05", to: "2026-10-05" },
      invoices: [], entitlements: [], attendance: [], sessions: [], classes: [], leads: [],
      activeNow: 0, activeBefore: 0, pendingSummaries: 0, conflicts: 0,
    }
    const students = [
      { id: "s1", familyId: null, archived: undefined },
      { id: "s2", familyId: "f1", archived: undefined },
      { id: "s3", familyId: "f2", archived: { at: "2026-01-01", by: "u1", reason: "ออกแล้ว" } },
    ]
    const families = [{ id: "f1", parents: [{ name: "a", phone: "0812345678", lineLinked: false, primary: true }], address: undefined, postcode: undefined, lineUserId: undefined }]
    const out = Rep.needsAttention({ ...base, students, families })
    const by = (key: string) => out.find((x) => x.key === key)
    expect(by("no_family")?.count).toBe(1) // s1 only — s3 is archived, no need to chase
    expect(by("no_address")?.count).toBe(1)
    expect(by("no_line")?.count).toBe(1)
  })
})

describe("Reports R2 — attendance + operations (owner 2026-10-01)", () => {
  const r = { from: "2026-09-01", to: "2026-09-30" }
  const ses = (id: string, extra: Partial<Session> = {}) => ({ id, branchId: "b1", classId: null, subject: "คณิต", date: "2026-09-10", start: "10:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["a", "b"], trial: false, customized: false, cancelled: false, ...extra }) as Session
  it("attendance by key and frequent leavers", () => {
    const sessions = [ses("s1"), ses("s2", { subject: "อังกฤษ" }), ses("s3", { cancelled: true })]
    const att = [
      { sessionId: "s1", studentId: "a", status: "present" as const }, { sessionId: "s1", studentId: "b", status: "leave" as const, noQuota: true },
      { sessionId: "s2", studentId: "a", status: "present" as const }, { sessionId: "s2", studentId: "b", status: "leave" as const },
      { sessionId: "s3", studentId: "b", status: "leave" as const },
    ]
    const by = Rep.attendanceBy(sessions, att, r, (s) => s.subject)
    expect(by.find((x) => x.key === "คณิต")).toMatchObject({ present: 1, leave: 1, noQuota: 1, rate: 0.5 })
    expect(Rep.frequentLeavers(sessions, att, r).map((x) => [x.studentId, x.leave])).toEqual([["b", 2]])
  })
  it("teacher stats count only taught sessions; summary on time vs deadline", () => {
    const sessions = [ses("s1"), ses("s2", { date: "2026-09-20", teacherLeave: { teacherId: "t2", substituteId: "t1", reason: "ป่วย" } } as Partial<Session>), ses("s9", { date: "2026-09-29" })]
    const summaries = [
      { sessionId: "s1", status: "sent", history: [{ at: "2026-09-10T12:00:00", action: "submit" }] },
      { sessionId: "s2", status: "sent", history: [{ at: "2026-09-23T12:00:00", action: "submit" }] },
    ]
    const st = Rep.teacherStats({ sessions, attendance: [], summaries, range: r, now: new Date("2026-09-25T00:00:00"), deadlineHours: 24 })
    const t1 = st.find((x) => x.teacherId === "t1")!
    expect([t1.sessions, t1.minutes, t1.coverFor, t1.unmarked, t1.summariesOnTime]).toEqual([2, 120, 1, 2, 0.5])
    expect(st.find((x) => x.teacherId === "t2")!.awaySessions).toBe(1)
  })
  it("room use = booked ÷ open minutes from go-live; class fill vs suggested size", () => {
    const branch = { id: "b1", rooms: [{ id: "r1", name: "ห้อง 1" }] } as unknown as Branch
    const u = Rep.roomUtilization(branch, [ses("s1", { minutes: 120 })], r, { since: "2026-09-10", closed: (d) => d === "2026-09-11", hoursOn: (d) => (d <= "2026-09-12" ? { open: "09:00", close: "19:00" } : null) })
    expect(u[0]).toMatchObject({ booked: 120, open: 1200, rate: 0.1 })
    const fill = Rep.classFill([{ id: "k", name: "k", branchId: "b1", active: true, kind: "learning", type: "single", studentIds: ["a", "b", "c", "d"], teacherId: null, weekday: 1, start: "09:00", minutes: 120 }], { single: 3, group: 6 })
    expect(fill[0].fill).toBeCloseTo(4 / 3)
    expect(fill[0]).toMatchObject({ weekday: 1, start: "09:00" })
  })
})

describe("Reports filters — year · period · compare (owner 2026-11-18)", () => {
  const today = "2026-11-18"
  const f = (x: Partial<Rep.ReportFilter> = {}): Rep.ReportFilter => ({ year: 2026, span: "ytd", month: 0, custom: { from: "2026-11-01", to: "2026-11-10" }, compare: 2025, ...x })
  const R = (x: Partial<Rep.ReportFilter>) => Rep.resolveFilter(f(x), today)
  it("YTD: 1 Jan to today, against the same dates of the year before (YoY)", () => {
    const r = R({})
    expect(r.range).toEqual({ from: "2026-01-01", to: today })
    expect(r.prev).toEqual({ from: "2025-01-01", to: "2025-11-18" })
    expect(r).toMatchObject({ compareYear: 2025, isCurrentYear: true, year: 2026 })
    expect(R({ compare: "prev" }).prev).toEqual({ from: "2025-01-01", to: "2025-11-18" }) // the stretch before a year IS the year before
  })
  it("MTD: against the same days of last month (MoM), or of the same month last year (YoY)", () => {
    expect(R({ span: "mtd" }).range).toEqual({ from: "2026-11-01", to: today })
    expect(R({ span: "mtd", compare: "prev" }).prev).toEqual({ from: "2026-10-01", to: "2026-10-18" })
    expect(R({ span: "mtd" }).prev).toEqual({ from: "2025-11-01", to: "2025-11-18" })
    // a short last month clamps the day (31 Mar → 28 Feb)
    expect(Rep.resolveFilter(f({ span: "mtd", compare: "prev" }), "2026-03-31").prev).toEqual({ from: "2026-02-01", to: "2026-02-28" })
  })
  it("QTD: against the same days of the quarter before (QoQ), or of the same quarter last year (YoY)", () => {
    expect(R({ span: "qtd" }).range).toEqual({ from: "2026-10-01", to: today })
    expect(R({ span: "qtd", compare: "prev" }).prev).toEqual({ from: "2026-07-01", to: "2026-08-18" })
    expect(R({ span: "qtd" }).prev).toEqual({ from: "2025-10-01", to: "2025-11-18" })
  })
  it("a complete quarter: QoQ = the calendar quarter before (Q1 → last year's Q4); YoY = the same quarter of the other year", () => {
    const q3 = R({ span: "q3", compare: "prev" })
    expect(q3.range).toEqual({ from: "2026-07-01", to: "2026-09-30" })
    expect(q3.prev).toEqual({ from: "2026-04-01", to: "2026-06-30" }) // exactly Q2 — not "92 days before"
    expect(R({ span: "q1", compare: "prev" }).prev).toEqual({ from: "2025-10-01", to: "2025-12-31" })
    expect(R({ span: "q2" }).prev).toEqual({ from: "2025-04-01", to: "2025-06-30" })
  })
  it("a complete month: MoM = the calendar month before, with its real length; YoY = the same month of the other year", () => {
    expect(R({ span: "month", month: 2, compare: "prev" })).toMatchObject({ range: { from: "2026-03-01", to: "2026-03-31" }, prev: { from: "2026-02-01", to: "2026-02-28" } })
    expect(R({ span: "month", month: 0, compare: "prev" }).prev).toEqual({ from: "2025-12-01", to: "2025-12-31" })
    expect(R({ span: "month", month: 1 }).prev).toEqual({ from: "2025-02-01", to: "2025-02-28" })
    expect(Rep.resolveFilter(f({ span: "month", month: 1, year: 2024, compare: 2023 }), today).range.to).toBe("2024-02-29")
  })
  it("a past year is complete: the whole year against the whole year before", () => {
    const r = R({ year: 2025, span: "year", compare: 2024 })
    expect(r.range).toEqual({ from: "2025-01-01", to: "2025-12-31" })
    expect(r.prev).toEqual({ from: "2024-01-01", to: "2024-12-31" })
    expect(r.isCurrentYear).toBe(false)
    expect(R({ year: 2025, span: "year", compare: "prev" }).prev).toEqual({ from: "2024-01-01", to: "2024-12-31" })
  })
  it("no comparison = no previous range; a custom range steps back by its own length, or by whole years", () => {
    expect(R({ compare: "none" }).prev).toBeNull()
    const c = R({ span: "custom", custom: { from: "2026-11-01", to: "2026-11-10" }, compare: "prev" })
    expect(c.prev).toEqual({ from: "2026-10-22", to: "2026-10-31" })
    expect(Rep.daysIn(c.prev!)).toBe(Rep.daysIn(c.range))
    const y = R({ span: "custom", custom: { from: "2026-11-01", to: "2026-12-31" } })
    expect(y.range).toEqual({ from: "2026-11-01", to: today }) // never past today
    expect(y.prev).toEqual({ from: "2025-11-01", to: "2025-11-18" })
  })
})

describe("Reports R3 — CRM, cohort, forecast (owner 2026-10-01)", () => {
  it("new-student forecast: nothing for past months, the days left of this month, then the full average", () => {
    const f = Rep.newStudentForecast(30_000, "2026-11-18")
    expect(f.slice(0, 10).every((x) => x === null)).toBe(true)
    expect(f[10]).toBe(Math.round((30_000 * 12) / 30)) // Nov: 30 days, 18 gone, 12 left
    expect(f[11]).toBe(30_000)
  })
  const lead = (stage: Lead["stage"], extra: Partial<Lead> = {}) => ({ stage, createdAt: "2026-09-05T10:00:00.000Z", source: "line", convertedStudentId: null, ...extra }) as Lead
  it("funnel counts every step a lead reached; archived ones at the step they stopped", () => {
    const leads = [lead("new"), lead("tested"), lead("archived", { archivedFrom: "trialed" }), lead("enrolled", { convertedStudentId: "a" })]
    const f = Rep.leadFunnel(leads, { from: "2026-09-01", to: "2026-09-30" })
    // lead · contacted · booked a Test or Trial · came · payment · enrolled (no appointment records → read from the stage)
    expect(f.map((s) => s.count)).toEqual([4, 3, 3, 3, 1, 1])
    expect(Rep.lostLeads(leads, { from: "2026-09-01", to: "2026-09-30" }).find((x) => x.key === "trial")!.count).toBe(1)
  })
  it("cohort: % of the group still studying N months after joining; future months empty", () => {
    const rows = [{ date: "2026-06-10", branchId: "b1", studentId: "a", invoiceId: "i1", tuition: 1, bus: 0, advance: 0, book: 0, total: 1, lines: [] }, { date: "2026-06-12", branchId: "b1", studentId: "b", invoiceId: "i2", tuition: 1, bus: 0, advance: 0, book: 0, total: 1, lines: [] }] as Rep.RevenueRow[]
    const ents = [{ studentId: "a", from: "2026-06-10", to: "2026-09-30" }, { studentId: "b", from: "2026-06-12", to: "2026-07-11" }]
    const c = Rep.cohortRetention({ students: [{ id: "a", branchId: "b1" }, { id: "b", branchId: "b1" }], entitlements: ents, rows, today: "2026-10-01", groupOf: () => "g" })[0]
    expect(c.cells.slice(0, 5)).toEqual([1, 0.5, 0.5, 0.5, null])
  })
  it("forecast: renewals at the rate, compounding; open invoices in full", () => {
    const rows = [{ date: "2026-09-01", branchId: "b1", studentId: "a", invoiceId: "i1", tuition: 4000, bus: 0, advance: 0, book: 0, total: 4000, lines: [{ courseId: "c", subjects: [], amount: 4000, packageKey: "1m", grade: "", units: 1 }] }] as Rep.RevenueRow[]
    const f = Rep.forecastRevenue({ today: "2026-10-01", until: "2026-12-31", renewal: 0.5, entitlements: [{ studentId: "a", invoiceId: "i1", courseId: "c", from: "2026-09-01", to: "2026-09-30" }], rows, openInvoices: [{ studentId: "z", amount: 1000, date: "2026-10-02" }] })
    // a 30-day package: renews 1 Oct (×0.5) and again 31 Oct (×0.25), then 30 Nov (×0.125)
    expect(f.get("2026-10")).toEqual({ renewals: 3000, open: 1000 })
    expect(f.get("2026-11")!.renewals).toBe(500)
  })
})

describe("Lead follow-ups + close form (owner 2026-10-05)", () => {
  const base = { createdAt: "2026-09-01T09:00:00.000Z", notes: [] as Lead["notes"] }
  const up = (at: string, result: LeadFollowUpT["result"], channel: LeadFollowUpT["channel"] = "call") => ({ id: at, at, by: "u", channel, result })
  type LeadFollowUpT = NonNullable<Lead["followUps"]>[number]
  it("counts tries since they last answered; suggests closing after 3 misses or a wrong number", () => {
    const now = new Date("2026-09-20T09:00:00.000Z")
    const a = Loss.followUpState({ ...base, followUps: [up("2026-09-02T09:00:00.000Z", "talked"), up("2026-09-10T09:00:00.000Z", "no_answer"), up("2026-09-12T09:00:00.000Z", "no_reply", "line")] }, now)
    expect([a.tries, a.silentDays, a.suggestClose]).toEqual([2, 18, true])
    const b = Loss.followUpState({ ...base, followUps: [up("2026-09-19T09:00:00.000Z", "replied", "line")] }, now)
    expect([b.tries, b.suggestClose]).toEqual([0, false])
    expect(Loss.followUpState({ ...base, followUps: [up("2026-09-19T09:00:00.000Z", "wrong_number")] }, now).suggestClose).toBe(true)
  })
  it("reasons depend on the step; competitor / other need details", () => {
    expect(Loss.reasonsForLead("new", undefined)[0].contactOnly).toBe(true)
    // "couldn't reach" is there at every step (a lead can go silent after the test) — last when they did talk, first when quiet
    expect(Loss.reasonsForLead("trialed", undefined).at(-1)!.contactOnly).toBe(true)
    expect(Loss.reasonsForLead("trialed", undefined, true)[0].id).toBe("lr_unreachable")
    expect(Loss.reasonsForLead("trialed", undefined).some((r) => r.for === "student")).toBe(false)
    expect(Loss.validateLeadLost({ stage: "trialed", reasonId: "lr_competitor", otherReasonIds: [] }, undefined)).toMatch(/ไปเรียนที่ไหน/)
    expect(Loss.validateLeadLost({ stage: "trialed", reasonId: "lr_price", otherReasonIds: [] }, undefined)).toBeNull()
    expect(Loss.followUpDue([{ stage: "archived", lost: { stage: "new", reasonId: "x", otherReasonIds: [], at: "", by: "", followUpOn: "2026-09-30" } }], "2026-10-01")).toHaveLength(1)
  })
})

describe("Student exit form (owner 2026-10-05)", () => {
  const ans = (reasonId: string, nps: number | null, comeBack: "yes" | "maybe" | "no", teacher: number | null) =>
    ({ reasonId, otherReasonIds: ["lr_price"], scores: { teacher, content: null, admin: 4, value: 3 }, comeBack, nps, comment: nps === 10 ? "ดีมาก" : "", contactOk: true, lang: "th" as const })
  const closed = (answers: ReturnType<typeof ans> | undefined, at = "2026-09-10T10:00:00.000Z") =>
    ({ exit: { status: "closed" as const, lastDate: "2026-09-05", sentAt: at, sentBy: "u", reasonId: answers?.reasonId ?? "lr_moved", otherReasonIds: answers?.otherReasonIds ?? [], noReply: !answers, closedAt: at, answers } })
  it("sums reasons, scores, come-back and NPS from closed exits in the period", () => {
    const e = Rep.exitSummary([closed(ans("lr_schedule", 10, "yes", 5)), closed(ans("lr_schedule", 3, "no", 3)), closed(undefined), closed(ans("lr_price", 9, "maybe", null), "2026-08-01T00:00:00.000Z")], { from: "2026-09-01", to: "2026-09-30" })
    expect([e.total, e.answered, e.noReply]).toEqual([3, 2, 1])
    expect(e.reasons[0]).toEqual({ id: "lr_schedule", main: 2, other: 0 })
    expect(e.reasons.find((r) => r.id === "lr_price")).toEqual({ id: "lr_price", main: 0, other: 2 })
    expect(e.scores.teacher).toBe(4)
    expect(e.nps).toBe(0) // one promoter (10), one detractor (3)
    expect(e.comeBack).toEqual({ yes: 1, maybe: 0, no: 1 })
  })
  it("closing needs a reason and a last day; student reasons exclude lead-only ones", () => {
    expect(Loss.validateExitClose({ reasonId: "", otherReasonIds: [], money: "none", lastDate: "2026-09-05" }, undefined)).toMatch(/เหตุผล/)
    expect(Loss.validateExitClose({ reasonId: "lr_moved", otherReasonIds: [], money: "none", lastDate: "" }, undefined)).toMatch(/วันเรียนวันสุดท้าย/)
    expect(Loss.reasonsForStudent(undefined).some((r) => r.contactOnly || r.for === "lead")).toBe(false)
  })
})

describe("Enroll-now leads in the funnel (owner 2026-10-05)", () => {
  it("a direct lead skips the Test/Trial steps but counts as contacted / payment / enrolled", () => {
    const at = "2026-09-05T10:00:00.000Z"
    const f = Rep.leadFunnel([{ stage: "enrolled", createdAt: at, direct: true }, { stage: "enrolled", createdAt: at }] as Lead[], { from: "2026-09-01", to: "2026-09-30" })
    expect(f.map((s) => s.count)).toEqual([2, 2, 1, 1, 2, 2])
    expect(f.find((s) => s.key === "payment")!.direct).toBe(1)
  })
})

describe("Yearly parent survey (owner 2026-10-05 · questions of the real form 2026-10-21)", () => {
  const resp = (id: string, nps: number | null, cont: "yes" | "maybe" | "no", teacher: number | null, extra: Partial<SurveyResponseT> = {}): SurveyResponseT => ({
    id, token: id, campaignId: "sv", year: 2026, familyId: id, branchId: "b1", teachers: { [`k${id}`]: ["t1"] }, submittedAt: "2026-09-20T10:00:00.000Z",
    answers: { nps, reasons: cont === "no" ? ["value"] : ["teaching", "content"], reasonOther: "", scores: { teacher, content: 4, feedback: 2, value: 3, place: 5 },
      improve: cont === "no" ? "school" : "challenge", improveOther: "", wantCourses: "", message: "ขอบคุณค่ะ", lang: "th" },
    ...extra,
  })
  type SurveyResponseT = import("../types").SurveyResponse
  it("NPS, response rate, weakest topic first, reasons per group, the one thing to improve", () => {
    const rs = [resp("a", 10, "yes", 5), resp("b", 9, "yes", 4), resp("c", 3, "no", 2)]
    const s = Survey.summarize(rs, 6)
    expect([s.nps, s.rate, s.unhappy]).toEqual([33, 0.5, 1])
    expect(Survey.topicRanking(s)[0].key).toBe("feedback")
    expect(s.reasons.find((x) => x.key === "teaching")).toMatchObject({ promoter: 2, detractor: 0, total: 2 })
    expect(s.reasons.find((x) => x.key === "value")).toMatchObject({ promoter: 0, detractor: 1 })
    expect(s.improve[0]).toMatchObject({ key: "challenge", count: 2 })
    expect(s.levels.teacher).toEqual([0, 1, 0, 1, 1])
  })
  it("answers in the old shape are left out", () => {
    const old = { ...resp("z", 2, "no", 1), answers: { nps: 2 } } as unknown as SurveyResponseT
    expect(Survey.summarize([old, resp("a", 10, "yes", 5)], 2).responses).toBe(1)
  })
  it("filters by subject and grade on the same child; 'other' texts kept for the hover", () => {
    const r = resp("a", 10, "yes", 5, { kids: [{ grade: "ม.2", subjects: ["คณิต"] }, { grade: "ป.4", subjects: ["อังกฤษ"] }] })
    expect([Survey.kidMatch(r, { subject: "คณิต", grade: "ม.2" }), Survey.kidMatch(r, { subject: "คณิต", grade: "ป.4" }), Survey.kidMatch(r, {})]).toEqual([true, false, true])
    expect(Survey.kidOptions([r])).toEqual({ subjects: ["คณิต", "อังกฤษ"], grades: ["ป.4", "ม.2"] })
    const o = resp("b", 9, "yes", 4); o.answers = { ...o.answers, reasons: ["other"], reasonOther: " ใกล้บ้าน ", improve: "other", improveOther: "ที่จอดรถ" }
    expect([Survey.summarize([o], 1).reasonOther, Survey.summarize([o], 1).improveOther]).toEqual([["ใกล้บ้าน"], ["ที่จอดรถ"]])
  })
  it("unhappy families to call within 3 days; reminder once after 7 days to those who haven't answered", () => {
    const rs = [resp("c", 5, "yes", 3), resp("d", 8, "no", 4), resp("e", 2, "maybe", 1, { followUp: { at: "", by: "u", note: "โทรแล้ว" } })]
    const call = Survey.toCall(rs, "2026-09-24")
    // unhappy = wouldn't recommend (0–6); d scored 8 (the old "not coming back" question is gone)
    expect(call.map((x) => [x.r.id, x.overdue])).toEqual([["c", true]])
    const c = { id: "sv", year: 2026, from: "2026-09-15", to: "2026-10-15", sentAt: "2026-09-15T09:00:00.000Z", sentBy: "u", recipients: ["c", "x"].map((f) => ({ familyId: f, branchId: "b1", token: f, viaLine: true })) }
    expect(Survey.notAnswered(c, rs).map((x) => x.familyId)).toEqual(["x"])
    expect([Survey.canRemind(c, "2026-09-21"), Survey.canRemind(c, "2026-09-22"), Survey.canRemind({ ...c, remindedAt: "x" }, "2026-09-25")]).toEqual([false, true, false])
  })
})

// ---------------- Reports › สรุป (owner 2026-10-05) ----------------
import * as Ins from "./insights"

describe("summary insights", () => {
  const base: Ins.InsightInput = {
    periodLabel: "ตั้งแต่ต้นปี", vsLabel: "เทียบช่วงเดียวกันปีที่แล้ว", comparable: true, periodMonths: 9,
    revenue: { now: 900_000, prev: 1_080_000 },
    months: [
      { label: "ส.ค.", now: 120_000, last: 115_000, newNow: 10, newLast: 9, lostNow: 4, lostLast: 4 },
      { label: "ก.ย.", now: 60_000, last: 140_000, newNow: 2, newLast: 10, lostNow: 9, lostLast: 3 },
    ],
    flow: { newNow: 40, newPrev: 55, lostNow: 30, lostPrev: 20, returning: 3, renewal: 0.7, renewalPrev: 0.82, active: 150 },
    perStudentMonth: 1_340,
    exitReasons: [{ label: "ตารางเวลาไม่ลงตัว", count: 8 }, { label: "ราคา", count: 3 }],
    leadLostReasons: [{ label: "ติดต่อไม่ได้ / ไม่รับสาย", count: 20 }, { label: "ราคา", count: 5 }],
    leadLostStages: [{ label: "นัด Test / Trial", count: 12 }],
    wantedTimes: [{ label: "หลังเลิกเรียน 15:00–17:00", count: 14 }, { label: "เสาร์เช้า 9–11", count: 3 }],
    competitors: [{ label: "ไม่ทราบ", count: 9 }, { label: "ติวเตอร์ที่บ้าน", count: 4 }],
    sales: { leads: 100, enrolled: 20, conversion: 0.2, open: 15 },
    attendance: { rate: 0.85, prevRate: 0.86, frequentLeavers: 2 },
    teaching: { pendingWork: 3, lowFill: 1, overFill: 0 },
    branchLoad: [
      { label: "สีลม", byWeekday: [0, 9, 9, 9, 9, 9, 20] },
      { label: "บางนา", byWeekday: [0, 5, 5, 5, 1, 1, 20] },
      { label: "อารีย์", byWeekday: [0, 6, 6, 6, 2, 2, 20] },
    ],
  }

  it("explains a revenue drop with the worst month, its new students, churn and the wanted time", () => {
    const rev = Ins.buildInsights(base).insights.find((x) => x.area === "revenue")!
    expect(rev.tone).toBe("bad")
    expect(rev.title).toContain("ลดลง 17%")
    expect(rev.facts[0]).toContain("ก.ย.")
    expect(rev.causes.some((c) => c.includes("นักเรียนใหม่ 2 คน") && c.includes("80%"))).toBe(true)
    expect(rev.causes.some((c) => c.includes("Lost เพิ่มขึ้น 50%"))).toBe(true)
    expect(rev.causes.some((c) => c.includes("หลังเลิกเรียน 15:00–17:00"))).toBe(true)
  })

  it("suggests a pilot on the quietest weekdays at the quietest branches, sized in students", () => {
    const rev = Ins.buildInsights(base).insights.find((x) => x.area === "revenue")!
    expect(rev.actions[0]).toContain("พฤหัส และ ศุกร์")
    expect(rev.actions[0]).toContain("บางนา และ อารีย์")
    // (1.08M − 0.9M) / 9 months = 20K a month ÷ 1,340 per student ≈ 15 students
    expect(rev.actions.some((a) => a.includes("ประมาณ 15 คน"))).toBe(true)
  })

  it("uses the day a wanted time names", () => {
    expect(Ins.pilotPlan(base.branchLoad, "เสาร์เช้า 9–11").days).toEqual(["เสาร์"])
    expect(Ins.daysIn("หลังเลิกเรียน 17:30–19:00")).toEqual([])
  })

  it("does not claim a change when the earlier period has no data — falls back to months that have both years", () => {
    const byMonth = Ins.buildInsights({ ...base, comparable: false }).insights.find((x) => x.area === "revenue")!
    expect(byMonth.title).toContain("2 เดือนล่าสุดลดลง")
    const students = Ins.buildInsights({ ...base, comparable: false }).insights.find((x) => x.area === "students")!
    expect(students.facts.join(" ")).not.toContain("จากช่วงก่อน")
    const none = Ins.buildInsights({ ...base, comparable: false, months: base.months.map((m) => ({ ...m, last: null })) }).insights.find((x) => x.area === "revenue")!
    expect(none.title).toContain("ยังเทียบปีที่แล้วไม่ได้")
  })

  it("puts problems first and lists their first action as this week's to-do", () => {
    const r = Ins.buildInsights(base)
    expect(r.insights[0].tone).toBe("bad")
    expect(r.headline.length).toBeLessThanOrEqual(3)
    expect(r.insights.find((x) => x.area === "sales")!.actions[0]).toContain("ติดต่อไม่ได้")
  })
})

describe("report periods (owner 2026-10-05)", () => {
  const t = "2026-10-05"
  it("to-date windows start at the month / quarter", () => {
    expect(Rep.periodRange("mtd", t)).toEqual({ from: "2026-10-01", to: t })
    expect(Rep.compareRange("mtd", Rep.periodRange("mtd", t))).toEqual({ from: "2026-09-01", to: "2026-09-05" })
    expect(Rep.periodRange("qtd", "2026-08-20")).toEqual({ from: "2026-07-01", to: "2026-08-20" })
    expect(Rep.compareRange("qtd", { from: "2026-07-01", to: "2026-08-20" })).toEqual({ from: "2026-04-01", to: "2026-05-20" })
  })
  it("YoY / MoM / QoQ use the last complete month or quarter", () => {
    expect(Rep.periodRange("mom", t)).toEqual({ from: "2026-09-01", to: "2026-09-30" })
    expect(Rep.compareRange("mom", { from: "2026-09-01", to: "2026-09-30" })).toEqual({ from: "2026-08-01", to: "2026-08-31" })
    expect(Rep.compareRange("yoy", { from: "2026-09-01", to: "2026-09-30" })).toEqual({ from: "2025-09-01", to: "2025-09-30" })
    expect(Rep.compareRange("yoy", { from: "2026-02-01", to: "2026-02-28" })).toEqual({ from: "2025-02-01", to: "2025-02-28" })
    expect(Rep.periodRange("qoq", t)).toEqual({ from: "2026-07-01", to: "2026-09-30" })
    expect(Rep.compareRange("qoq", { from: "2026-07-01", to: "2026-09-30" })).toEqual({ from: "2026-04-01", to: "2026-06-30" })
  })
  it("a custom range never runs past today and compares with the same length before it", () => {
    expect(Rep.periodRange("custom", t, { from: "2026-09-20", to: "2026-12-31" })).toEqual({ from: "2026-09-20", to: t })
    expect(Rep.periodRange("custom", t, { from: "2026-09-10", to: "2026-09-01" })).toEqual({ from: "2026-09-01", to: "2026-09-10" })
    expect(Rep.compareRange("custom", { from: "2026-09-01", to: "2026-09-10" })).toEqual({ from: "2026-08-22", to: "2026-08-31" })
  })
})

// ---------------- names in Latin letters (owner 2026-10-07) ----------------
import { branchNameEn, romanizeName } from "./romanize"

describe("romanize names", () => {
  it("follows the owner's examples", () => {
    expect(romanizeName("ครอบครัว แสงใจ")).toBe("Sangjai Family")
    expect(romanizeName("ครอบครัวทองชัย")).toBe("Thongchai Family")
    expect(romanizeName("น้องต้น")).toBe("N'Ton")
    expect(romanizeName("ครูแอน")).toBe("T'Ann")
  })
  it("uses the standard spelling for places and branches, unless Settings has an English name", () => {
    expect(romanizeName("กรุงเทพ")).toBe("Bangkok")
    expect(romanizeName("ทองหล่อ")).toBe("Thonglor")
    expect(branchNameEn({ name: "ทองหล่อ" })).toBe("Thonglor")
    expect(branchNameEn({ name: "ทองหล่อ", nameEn: "Thong Lo" })).toBe("Thong Lo")
  })
  it("reads common Thai names", () => {
    expect(romanizeName("สมชาย")).toBe("Somchai")
    expect(romanizeName("กิตติพงษ์")).toBe("Kittiphong")
    expect(romanizeName("รุ่งเรือง")).toBe("Rungrueang")
    expect(romanizeName("แก้วใจ")).toBe("Kaewjai")
    expect(romanizeName("ศรีสุข")).toBe("Srisuk")
    expect(romanizeName("คุณแม่ จันทร์")).toBe("Mom Jan")
  })
  it("keeps subjects, grades and rooms readable inside names", () => {
    expect(romanizeName("คณิต ป.5")).toBe("Math P.5")
    expect(romanizeName("อังกฤษ ม.3")).toBe("English M.3")
    expect(romanizeName("ห้อง 3")).toBe("Room 3")
    expect(romanizeName("Summer English")).toBe("Summer English")
  })
})

// ---------- Reports scope: region / business (owner 2026-10-07) ----------
describe("report scope", () => {
  const list = [
    { id: "tl", brand: "liclass" as const, province: "BKK" }, { id: "bn", brand: "nockacademy" as const, province: "BKK" },
    { id: "sr_l", brand: "liclass" as const, province: "CBR" }, { id: "sr_n", brand: "nockacademy" as const, province: "CBR" }, { id: "pt", brand: "nockacademy" as const, province: "CBR" },
  ]
  it("reads by region, by business, by both, or one branch", () => {
    expect(Rep.scopeBranchIds("all", list)).toHaveLength(5)
    expect(Rep.scopeBranchIds("region:CBR", list)).toEqual(["sr_l", "sr_n", "pt"])
    expect(Rep.scopeBranchIds("biz:liclass", list)).toEqual(["tl", "sr_l"])
    expect(Rep.scopeBranchIds("region:CBR|biz:nockacademy", list)).toEqual(["sr_n", "pt"])
    expect(Rep.scopeBranchIds("bn", list)).toEqual(["bn"])
  })
  it("never shows branches outside what the person may see", () => {
    expect(Rep.scopeBranchIds("nope", list)).toHaveLength(5)
    expect(Rep.scopeBranchIds("region:CBR", list.slice(0, 2))).toEqual(["tl", "bn"])
  })
})

describe("compare regions / business types", () => {
  const f = (id: string, brand: "nockacademy" | "liclass", province: string, revenue: number, revenuePrev: number) => ({ id, brand, province, revenue, revenuePrev, active: 10, newCount: 2, returning: 1, lost: 1, pauses: 0, present: 8, leave: 2 })
  const rows = [f("tl", "liclass", "BKK", 300, 200), f("bn", "nockacademy", "BKK", 500, 500), f("sr", "nockacademy", "CBR", 200, 400)]
  it("adds branches up per region, business, or both, biggest first", () => {
    const r = Rep.groupFigures(rows, "region")
    expect(r.map((g) => [g.key, g.revenue, g.branches])).toEqual([["BKK", 800, 2], ["CBR", 200, 1]])
    expect(r[0].share).toBe(0.8)
    expect(r[1].growth).toBe(-0.5)
    expect(Rep.groupFigures(rows, "biz").map((g) => g.key)).toEqual(["NAS", "LIS"])
    expect(Rep.groupFigures(rows, "both").map((g) => g.key)).toEqual(["BKK · NAS", "BKK · LIS", "CBR · NAS"])
    expect(r[0].attendance).toBe(0.8)
    expect(r[0].net).toBe(4)
  })
})

import { attentionTopics, dailyBrief, focusHref, type Topic } from "./today"

describe("dashboard brief (owner 2026-10-07)", () => {
  const topic = (key: string, count: number, extra: Partial<Topic> = {}): Topic => ({ key, group: "today", title: key, detail: "", count, href: "/x", ...extra })

  it("orders work by what costs most to wait, urgent renewals split out", () => {
    const b = dailyBrief({
      topics: [topic("no_family", 4), topic("summary_approve", 2), topic("renewal", 5, { urgent: 2, href: "/students?status=renewal" }), topic("no_teacher", 3), topic("lead_new", 1)],
      trend: [], sessions: [], nowTime: "10:00",
    })
    expect(b.steps.map((s) => s.key)).toEqual(["no_teacher", "renewal_urgent", "lead_new", "summary_approve", "renewal"])
    expect(b.steps[1]).toMatchObject({ count: 2, href: "/students?status=renewal&focus=renewal", when: "today" })
    expect(b.more).toBe(1) // no_family left for the board
    expect(b.headline).toContain("งานวันนี้ 8 เรื่อง (ด่วน 5)") // renewal 3 (not urgent) + no_family 4 are not today
  })

  it("topics with nothing to do are not steps", () => {
    const b = dailyBrief({ topics: [topic("no_teacher", 0)], trend: [], sessions: [], nowTime: "10:00" })
    expect(b.steps).toEqual([])
    expect(b.headline).toContain("ไม่มีงานค้าง")
  })

  it("notes the free time before the next session, or that one is running", () => {
    const free = dailyBrief({ topics: [topic("no_teacher", 1)], trend: [], sessions: [{ start: "16:30", minutes: 90, state: "upcoming" }], nowTime: "14:00" })
    expect(free.notes[0].text).toContain("ว่างอีก 2 ชม. 30 นาที ก่อนคาบ 16:30")
    const live = dailyBrief({ topics: [], trend: [], sessions: [{ start: "14:00", minutes: 90, state: "live" }], nowTime: "14:30" })
    expect(live.notes[0].text).toContain("กำลังเรียน")
    const done = dailyBrief({ topics: [], trend: [], sessions: [{ start: "09:00", minutes: 60, state: "ended" }], nowTime: "18:00" })
    expect(done.notes[0].text).toContain("จบหมดแล้ว")
  })

  it("Need Attention items the dashboard already counts are not repeated; trend items stay out of the board", () => {
    const items = [
      { key: "summaries", group: "teaching" as const, title: "", detail: "", count: 3, href: "/summaries" },
      { key: "revenue_drop", group: "trend" as const, title: "", detail: "", count: 1, href: "/reports" },
      { key: "unpaid", group: "money" as const, title: "", detail: "", count: 0, href: "/billing" },
    ]
    expect(attentionTopics(items).map((t) => t.key)).toEqual(["unpaid"])
  })

  it("focus links keep existing filters", () => {
    expect(focusHref("/billing?filter=pending_approval", "invoice_approve")).toBe("/billing?filter=pending_approval&focus=invoice_approve")
    expect(focusHref("/students", "no_family")).toBe("/students?focus=no_family")
  })
})

import { schoolBreakdown } from "./reports"

describe("schools (owner 2026-10-07)", () => {
  it("counts students per school, most first, blanks apart", () => {
    const b = schoolBreakdown(
      [{ school: "A", branchId: "x" }, { school: "B ", branchId: "y" }, { school: "B", branchId: "z" }, { school: "B", branchId: "y" }, { branchId: "x" }, { school: "  ", branchId: "x" }],
      (id) => (id === "z" ? "CBR" : "BKK"),
    )
    expect(b.rows.map((r) => [r.label, r.value])).toEqual([["B", 3], ["A", 1]])
    expect(b.rows[0].branches).toEqual([{ id: "y", count: 2 }, { id: "z", count: 1 }])
    expect(b.rows[0].regions).toEqual(["BKK", "CBR"])
    expect(b).toMatchObject({ schools: 2, students: 6, unknown: 2 })
  })
})

import { normSchool, schoolKey, searchSchools } from "./schools"

describe("school list search (owner 2026-10-07)", () => {
  const list = [
    { id: "1", name: "โรงเรียนสาธิตจุฬาลงกรณ์มหาวิทยาลัย (ฝ่ายประถม)", p: "BKK", d: "ปทุมวัน", a: "อว." },
    { id: "2", name: "อัสสัมชัญศรีราชา", p: "CBR", d: "ศรีราชา", a: "เอกชน" },
    { id: "3", name: "อัสสัมชัญ", p: "BKK", d: "บางรัก", a: "เอกชน" },
    { id: "4", name: "บ้านอัสสัมชัญ", p: "CBR", d: "เมืองชลบุรี", a: "สพฐ." },
  ]
  it("ignores โรงเรียน / spaces / brackets", () => {
    expect(normSchool("โรงเรียนสาธิต จุฬาฯ")).toBe(normSchool("สาธิตจุฬาฯ"))
    expect(searchSchools(list, "สาธิต จุฬา").map((x) => x.id)).toEqual(["1"])
  })
  it("names starting with the text first, the branch's province before others", () => {
    expect(searchSchools(list, "อัสสัมชัญ", { province: "CBR" }).map((x) => x.id)).toEqual(["2", "3", "4"])
    expect(searchSchools(list, "อัสสัมชัญ", { province: "BKK" }).map((x) => x.id)).toEqual(["3", "2", "4"])
  })
  it("matches the district too", () => {
    expect(searchSchools(list, "ศรีราชา").map((x) => x.id)).toEqual(["2"])
  })
  it("groups by Ministry code, typed names by their normalised form", () => {
    expect(schoolKey({ school: "x", schoolId: "123" })).toBe("123")
    expect(schoolKey({ school: "โรงเรียน ABC " })).toBe(schoolKey({ school: "abc" }))
    expect(schoolKey({})).toBe("")
  })
})

import { schoolsByGroup } from "./reports"

describe("schools by branch / region (owner 2026-10-07)", () => {
  const b = schoolBreakdown(
    [{ school: "A", branchId: "x" }, { school: "A", branchId: "x" }, { school: "A", branchId: "z" }, { school: "B", branchId: "x" }, { school: "C", branchId: "z" }],
    (id) => (id === "z" ? "CBR" : "BKK"),
  )
  it("branch → schools", () => {
    const g = schoolsByGroup(b, (id) => id)
    expect(g.map((x) => [x.key, x.students])).toEqual([["x", 3], ["z", 2]])
    expect(g[0].rows.map((r) => [r.label, r.value])).toEqual([["A", 2], ["B", 1]])
    expect(g[0].top3).toBe(1)
  })
  it("region → schools adds the branches of a region together", () => {
    const g = schoolsByGroup(b, (id) => (id === "z" ? "CBR" : "BKK"))
    expect(g.find((x) => x.key === "CBR")!.rows.map((r) => [r.label, r.value])).toEqual([["A", 1], ["C", 1]])
  })
})

import { defaultLeaveQuota, leaveQuotaFor } from "./settings"
import { exitPending, leaveQuota, schoolPauseCancels } from "./attendance"

describe("C5 leave quota per package (owner 2026-10-09)", () => {
  it("default: 1 session = 2 hrs, 4 sessions = 1 leave", () => {
    expect(defaultLeaveQuota("hour", 12)).toBe(1)
    expect(defaultLeaveQuota("hour", 24)).toBe(3)
    expect(defaultLeaveQuota("week", 8)).toBeNull()
    expect(defaultLeaveQuota("month", 1, 8)).toBe(2)
  })
  it("the number set in Settings wins, × periods — 0 means no leave", () => {
    const b = { ...branch, leaveQuotas: { hour: { 12: 2 }, month: { 1: 0 } } }
    expect(leaveQuotaFor(b, "hour", 12, 2, 12)).toBe(4)
    expect(leaveQuotaFor(b, "month", 1, 1, 8)).toBe(0)
    expect(leaveQuotaFor(b, "week", 4, 1, 8)).toBe(2)
    expect(leaveQuotaFor(b, "hour", 24, 1, 12)).toBe(3)
  })
  it("a package keeps the quota it was bought with", () => {
    const e = { sessionsTotal: 8, leaveQuota: 0 } as Entitlement
    expect(leaveQuota(e)).toBe(0)
    expect(leaveQuota({ ...e, leaveQuota: undefined })).toBe(2)
  })
})

import { calendarSummary, groupSummaryRows } from "./calendar-summary"

describe("calendar Summary panel (owner 2026-10-09)", () => {
  const mk = (id: string, over: Partial<Session> = {}): Session => ({ id, branchId: "b1", classId: null, subject: "คณิต", date: "2026-10-12", start: "10:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["a"], trial: false, customized: false, cancelled: false, ...over })
  const now = new Date(2026, 9, 9, 9, 0)
  const ctx = { branch, classes: [], staff: [teacher], holidays: [], conflicts: [], attendance: [], summaries: [], now }
  it("counts what will happen and lists every problem", () => {
    const sum = calendarSummary([mk("s1"), mk("s2", { teacherId: null, subject: "อังกฤษ" }), mk("s3", { roomId: null }), mk("s4", { cancelled: true })], ctx)
    expect(sum.sessions).toBe(3)
    expect(sum.cancelled).toBe(1)
    expect(sum.issues.find((i) => i.kind === "no_teacher")).toMatchObject({ level: "red", sessionIds: ["s2"] })
    expect(sum.issues.find((i) => i.kind === "no_room")?.sessionIds).toEqual(["s3"])
  })
  it("groups classes by teacher or subject — no teacher goes last", () => {
    const sum = calendarSummary([mk("s1"), mk("s2", { teacherId: null, subject: "อังกฤษ" })], ctx)
    expect(groupSummaryRows(sum.rows, "teacher").map((g) => g.key)).toEqual(["t1", ""])
    expect(groupSummaryRows(sum.rows, "subject").map((g) => g.key).sort()).toEqual(["คณิต", "อังกฤษ"].sort())
  })
})

import { busDaysOf, parentView } from "./parent-view"

describe("parent app v1 (owner 2026-10-09)", () => {
  const now = new Date(2026, 9, 9, 9, 0)
  const ses = (id: string, date: string, over: Partial<Session> = {}): Session => ({ id, branchId: "b1", classId: null, subject: "คณิต", date, start: "10:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: null, studentIds: ["a"], trial: false, customized: false, cancelled: false, ...over })
  const fam = { id: "f1", name: "ครอบครัวสุขใจ", parents: [], lineUserId: "U1" } as unknown as Family
  const kid = { id: "a", familyId: "f1", branchId: "b1", name: "ด.ญ. ใบเตย", nickname: "ใบเตย", grade: "ป.5" } as unknown as Student
  const base = { students: [kid], branches: [branch], classes: [], staff: [teacher], entitlements: [], courses: [], invoices: [], busAddOns: [], now }
  it("shows the next 30 days, only summaries already sent, and attendance so far", () => {
    const sessions = [ses("past", "2026-10-05"), ses("soon", "2026-10-12"), ses("far", "2026-12-01")]
    const v = parentView(fam, { ...base, sessions,
      attendance: [{ sessionId: "past", studentId: "a", status: "present", markedBy: "t1", markedAt: "" }],
      summaries: [
        { id: "x1", sessionId: "past", studentId: "a", text: "ดีมาก", status: "sent", authorId: "t1", lastEditorId: "t1", history: [] },
        { id: "x2", sessionId: "past", studentId: "a", text: "ร่าง", status: "submitted", authorId: "t1", lastEditorId: "t1", history: [] },
      ] as LessonSummary[] })
    const c = v.children[0]
    expect(c.upcoming.map((x) => x.sessionId)).toEqual(["soon"])
    expect(c.summaries.map((x) => x.text)).toEqual(["ดีมาก"])
    expect(c.attendance).toHaveLength(1)
    expect(v.lineUserIds).toEqual(["U1"])
  })
  it("owner 2026-11-25: a session a Special Period stops stays in the list (faded, with the period's name) and the family sees the period", () => {
    const withPeriod = { ...branch, specialPeriods: [{ id: "p1", name: "Summer", from: "2026-10-12", to: "2026-10-25", active: true }, { id: "p2", name: "Later", from: "2027-03-01", to: "2027-03-20", active: true }] } as never
    const paused = ses("soon", "2026-10-12", { cancelled: true, pausedBy: "p1" } as never)
    const v = parentView(fam, { ...base, branches: [withPeriod], sessions: [paused], attendance: [], summaries: [] })
    expect(v.children[0].upcoming[0]).toMatchObject({ sessionId: "soon", cancelled: true, period: "Summer" })
    expect(v.periods.map((p) => p.name)).toEqual(["Summer"]) // "Later" is more than 60 days away
    expect(v.children[0].periods[0].paused).toBe(1)
  })
  it("a child who left stays (history only) so the family can look back and ask to return (owner 2026-10-14)", () => {
    const gone = { ...kid, archived: { at: "2026-10-01T00:00:00Z", by: "u", reason: "x" }, exit: { status: "closed", lastDate: "2026-09-30", sentAt: "", sentBy: "u" } } as unknown as Student
    const sessions = [ses("past", "2026-09-28"), ses("soon", "2026-10-12")]
    const v = parentView(fam, { ...base, students: [gone], sessions, attendance: [{ sessionId: "past", studentId: "a", status: "present", markedBy: "t1", markedAt: "" }], summaries: [] })
    const c = v.children[0]
    expect(c.left).toEqual({ since: "2026-09-30" })
    expect(c.upcoming).toEqual([])
    expect(c.attendance).toHaveLength(1)
  })
  // owner 2026-11-06: a family that never paid only sees the Catalog + อื่นๆ in the parent app
  it("paid = some child's invoice is paid (or has a confirmed payment); drafts / sent / void don't count", () => {
    const inv = (status: Invoice["status"], payments: unknown[] = []) => ({ studentId: "a", status, payments, bus: [] }) as unknown as Invoice
    const paidOf = (invoices: Invoice[]) => parentView(fam, { ...base, invoices, sessions: [], attendance: [], summaries: [] }).paid
    expect(paidOf([])).toBe(false)
    expect(paidOf([inv("draft"), inv("sent"), inv("void", [{ confirmedBy: "u" }])])).toBe(false)
    expect(paidOf([inv("paid")])).toBe(true)
    expect(paidOf([inv("sent", [{ confirmedBy: "u" }])])).toBe(true)
  })
  it("bus days come from paid / sent invoices and extra days — never drafts or void", () => {
    const inv = (status: Invoice["status"], date: string) => ({ studentId: "a", status, bus: [{ date, pickup: true, dropoff: false }] }) as unknown as Invoice
    const m = busDaysOf("a", [inv("paid", "2026-10-12"), inv("draft", "2026-10-13"), inv("void", "2026-10-14")], [{ studentId: "a", date: "2026-10-12", pickup: false, dropoff: true } as BusAddOn])
    expect([...m.entries()]).toEqual([["2026-10-12", { pickup: true, dropoff: true }]])
  })
})

import { rolesAt, staffAt, subjectsAt, withAssignments, worksOn } from "./permissions"

describe("staff roles per branch (owner 2026-10-09)", () => {
  const base = { id: "p", name: "พลอย", nickname: "พลอย", roles: [], branchIds: [], subjects: [], active: true, canLogin: true } as Staff
  const p = withAssignments(base, [
    { branchId: "bn", roles: ["teacher"], subjects: ["อังกฤษ", "คณิต"], weekdays: [1, 2, 3] },
    { branchId: "pp", roles: ["admin", "teacher"], subjects: ["วิทย์"], weekdays: [4, 5] },
  ])
  it("roles, subjects and days follow the branch", () => {
    expect(rolesAt(p, "bn")).toEqual(["teacher"])
    expect(rolesAt(p, "pp").sort()).toEqual(["admin", "teacher"])
    expect(subjectsAt(p, "pp")).toEqual(["วิทย์"])
    expect(worksOn(p, "bn", 1)).toBe(true)
    expect(worksOn(p, "bn", 4)).toBe(false)
    expect(can(staffAt(p, "pp"), "billing.manage")).toBe(true)
    expect(can(staffAt(p, "bn"), "billing.manage")).toBe(false)
  })
  it("flat fields stay the union so older code keeps working; company-wide roles stay everywhere", () => {
    expect(p.branchIds).toEqual(["bn", "pp"])
    expect([...p.subjects].sort()).toEqual(["คณิต", "วิทย์", "อังกฤษ"].sort())
    const am = withAssignments({ ...base, roles: ["area_manager"] }, [{ branchId: "bn", roles: [], subjects: [], weekdays: [] }])
    expect(rolesAt(am, "bn")).toEqual(["area_manager"])
  })
  it("a teacher booked on a day they don't work at that branch is an amber warning, not a block", () => {
    const t = withAssignments({ ...base, id: "t1", nickname: "ครูพลอย" }, [{ branchId: "b1", roles: ["teacher"], subjects: ["คณิต"], weekdays: [3] }])
    const issues = validateClass(klass({ teacherId: "t1" }), { branch, staff: [t], sessions: [], holidays: [] })
    expect(issues.find((i) => i.message.includes("ไม่ได้ทำงาน"))).toMatchObject({ level: "warn", tone: "amber" })
  })
})

import { inBranch, reportBranchIds } from "./permissions"

describe("Area Manager picks branches, Director / Super Admin see all (owner 2026-10-09)", () => {
  const base = { id: "x", name: "x", nickname: "x", branchIds: [], subjects: [], active: true, canLogin: true } as unknown as Staff
  it("area manager only in their branches", () => {
    const am = { ...base, roles: ["area_manager"], areaBranchIds: ["b1", "b2"] } as Staff
    expect(inBranch(am, "b2")).toBe(true)
    expect(inBranch(am, "b3")).toBe(false)
    expect(reportBranchIds(am, [{ id: "b1" }, { id: "b3" }])).toEqual(["b1"])
    expect(validateStaff({ ...am, areaBranchIds: [] }, [])).toContainEqual(expect.objectContaining({ field: "area" }))
  })
  it("director needs no branch", () => {
    const d = { ...base, roles: ["director"] } as Staff
    expect(inBranch(d, "anything")).toBe(true)
    expect(validateStaff(d, []).some((e) => e.field === "branchIds")).toBe(false)
  })
})

import { monthLoad, studentsOfTeacher, teacherWeek } from "./staff-overview"
import { calendarNotesFor, cleanNote, noteTarget } from "./calendar-notes"
import { leaveReasonText } from "./scheduling"
import { formLinkOf } from "./inbox"
import { enrollClassOffers, enrollClassValid, visitTeachersAt, visitOffers, repeatTrials, siblingVisit } from "./forms"
import { phoneIssue, validEmail } from "./people"

describe("staff overview — one teacher's week (owner 2026-10-09)", () => {
  const ses = (id: string, date: string, over: Partial<Session> = {}): Session => ({ id, branchId: "b1", classId: null, subject: "คณิต", date, start: "10:00", minutes: 90, teacherId: "t1", coTeacherIds: [], roomId: null, studentIds: ["a", "b"], trial: false, customized: false, cancelled: false, ...over })
  const now = new Date(2026, 9, 9, 12, 0) // Fri 9 Oct
  const sessions = [ses("mon", "2026-10-05"), ses("fri", "2026-10-09", { start: "15:00" }), ses("next", "2026-10-12"), ses("other", "2026-10-06", { teacherId: "t2" })]
  const att = [{ sessionId: "mon", studentId: "a", status: "present" as const, markedBy: "t1", markedAt: "" }, { sessionId: "mon", studentId: "b", status: "absent" as const, markedBy: "t1", markedAt: "" }]
  it("counts this week's sessions and summaries — marked students need one if present, unmarked ones are expected", () => {
    const w = teacherWeek("t1", "2026-10-09", { sessions, attendance: att, summaries: [{ sessionId: "mon", studentId: "a", status: "submitted" }], now })
    expect(w.rows.map((r) => r.session.id)).toEqual(["mon", "fri"])
    expect(w.sessions).toEqual({ total: 2, done: 1, left: 1 })
    expect(w.summaries).toEqual({ total: 3, written: 1, left: 2 })
  })
  it("students in hand = their classes + their sessions ahead", () => {
    expect(studentsOfTeacher("t1", { sessions, classes: [], today: "2026-10-09" }).sort()).toEqual(["a", "b"])
  })
})

describe("Area Manager never sees branches outside their area (owner 2026-10-09)", () => {
  it("no list yet = only the branches they are in, not every branch", () => {
    const am = { id: "a", name: "a", nickname: "a", roles: ["area_manager"], branchIds: ["b1"], subjects: [], active: true, canLogin: true } as Staff
    expect(inBranch(am, "b1")).toBe(true)
    expect(inBranch(am, "b9")).toBe(false)
  })
})

import { isCurrent, periodRange, shiftPeriod } from "./period"

describe("date period — วันนี้ / สัปดาห์นี้ / เดือนนี้ / กำหนดเอง (owner 2026-10-09)", () => {
  it("covers the right days", () => {
    expect(periodRange("day", "2026-10-09")).toEqual({ from: "2026-10-09", to: "2026-10-09" })
    expect(periodRange("week", "2026-10-09")).toEqual({ from: "2026-10-05", to: "2026-10-11" })
    expect(periodRange("month", "2026-10-09")).toEqual({ from: "2026-10-01", to: "2026-10-31" })
  })
  it("moves by one step; a custom range by its own length", () => {
    expect(shiftPeriod("week", "2026-10-09", 1).anchor).toBe("2026-10-16")
    expect(shiftPeriod("month", "2026-10-09", -1).anchor).toBe("2026-09-01")
    expect(shiftPeriod("custom", "2026-10-09", 1, { from: "2026-10-01", to: "2026-10-03" }).custom).toEqual({ from: "2026-10-04", to: "2026-10-06" })
    expect(isCurrent("week", "2026-10-05", "2026-10-09")).toBe(true)
    expect(isCurrent("week", "2026-10-12", "2026-10-09")).toBe(false)
  })
})

import { familyDisplay, familyShortName, matchesQuery } from "./people"
describe("family name in lists (owner 2026-10-09)", () => {
  it("drops the leading ครอบครัว so names sort by the family name", () => {
    expect(familyShortName("ครอบครัวแก้วงาม")).toBe("แก้วงาม")
    expect(familyShortName("ครอบครัว ใจดี")).toBe("ใจดี")
    expect(familyShortName("Somjai Family")).toBe("Somjai Family")
  })
  it("is always shown as [name] Family (owner 2026-11-24)", () => {
    expect(familyDisplay("ครอบครัวแก้วงาม")).toBe("แก้วงาม Family")
    expect(familyDisplay("แก้วงาม")).toBe("แก้วงาม Family")
    expect(familyDisplay("Somjai Family")).toBe("Somjai Family") // never "Family Family"
  })
})

describe("Course Summary for a Bundle (owner 2026-10-13)", () => {
  it("writes one line per subject, skipping subjects with no notes", () => {
    const d = Sum.draftBundleCourseSummary([
      { subject: "คณิต", texts: [{ text: "ทำโจทย์ได้คล่อง" }] },
      { subject: "อังกฤษ", texts: [{ text: "อ่านออกเสียงชัด" }, { text: "กล้าพูด" }] },
      { subject: "วิทย์", texts: [] },
    ])
    expect(d.overallProgress.split("\n")).toEqual(["คณิต: สรุปจาก 1 คาบ: ทำโจทย์ได้คล่อง", "อังกฤษ: สรุปจาก 2 คาบ: อ่านออกเสียงชัด · กล้าพูด"])
  })
})

describe("Special period Memo on invoice + receipt (owner 2026-10-13)", () => {
  const branch = { specialPeriods: [{ id: "sp1", name: "Summer", invoiceMemo: "Summer memo" }, { id: "sp2", name: "Winter", invoiceMemo: "" }] } as unknown as Branch
  const courses = [{ id: "c_sum", periodId: "sp1" }, { id: "c_reg" }, { id: "c_win", periodId: "sp2" }]
  const classes = [{ id: "k_reg" }, { id: "k_sum", periodId: "sp1" }]
  const memo = (lines: { courseId: string; classIds: string[] }[]) => Doc.invoiceMemo({ lines } as never, { brandMemo: "Brand memo", branch, courses, classes })
  it("a period course prints the period Memo instead of the brand Memo — whatever the invoice date", () => {
    expect(memo([{ courseId: "c_sum", classIds: [] }]).memo).toBe("Summer memo")
  })
  it("a regular course in a period class also counts", () => {
    expect(memo([{ courseId: "c_reg", classIds: ["k_sum"] }]).memo).toBe("Summer memo")
  })
  it("regular courses, or a period with no Memo, keep the brand Memo", () => {
    expect(memo([{ courseId: "c_reg", classIds: ["k_reg"] }]).memo).toBe("Brand memo")
    expect(memo([{ courseId: "c_win", classIds: [] }]).memo).toBe("Brand memo")
  })
})

describe("list-page search (owner 2026-10-13)", () => {
  it("matches every word across the given fields, ignoring case", () => {
    expect(matchesQuery("", ["x"])).toBe(true)
    expect(matchesQuery("ใบเตย คณิต", ["ใบเตย", "คณิต ป.5", undefined])).toBe(true)
    expect(matchesQuery("ใบเตย อังกฤษ", ["ใบเตย", "คณิต ป.5"])).toBe(false)
    expect(matchesQuery("MATH", ["Math 5"])).toBe(true)
  })
})

describe("course Max Student (owner 2026-10-13) — per course, not per class", () => {
  const ents = [
    { courseId: "c1", studentId: "a", to: "2026-11-01" },
    { courseId: "c1", studentId: "b", to: "2026-12-01" },
    { courseId: "c1", studentId: "c", to: "2026-09-01" }, // ended — frees the seat
    { courseId: "c2", studentId: "d", to: "2026-12-01" },
  ]
  it("counts students still holding the course; full at Max, a renewing holder is not blocked", () => {
    const s = courseSeats({ id: "c1", maxStudents: 2 }, ents, "2026-10-13", "z")
    expect([s.enrolled, s.max, s.left, s.full]).toEqual([2, 2, 0, true])
    expect(courseSeats({ id: "c1", maxStudents: 2 }, ents, "2026-10-13", "a").full).toBe(false)
    expect(courseSeats({ id: "c1" }, ents, "2026-10-13", "z")).toMatchObject({ max: null, full: false })
  })
})

describe("Nock helper (owner 2026-10-13)", () => {
  const ans = (id: string, text: string, up: string[] = [], down: string[] = [], audience: Role[] = [], at = "2026-10-01"): NockAnswer => ({ id, by: id, at, text, audience, votesUp: up, votesDown: down })
  const kn = (id: string, question: string, answers: NockAnswer[], locations: string[]): NockQuestion =>
    ({ id, at: "", askedBy: "u", roles: [], branchId: "b", locations, question, status: answers.length ? "answered" : "unanswered", answers })
  const kb = [
    kn("k1", "ผู้ปกครองขอเปลี่ยนวันเรียนถาวร ต้องทำยังไง", [ans("a1", "ย้ายนักเรียนไปคลาสวันใหม่")], ["classes"]),
    kn("k2", "คืนเงินผู้ปกครองยังไง", [ans("a2", "ออกใบลดหนี้", [], [], ["manager"])], ["billing"]),
    kn("q9", "ถามแล้วยังไม่มีคนตอบ", [], ["other"]),
  ]
  it("tells an Admin who may add a subject instead of the steps they can't do", () => {
    const a = NockR.localAnswer("อยากเพิ่มวิชาภาษาจีน", [], ["admin"], ["settings"])
    expect(a?.source).toBe("guide")
    expect(a?.text).toContain("ทำเองไม่ได้")
    expect(a?.text).toContain("Super Admin")
    expect(NockR.localAnswer("อยากเพิ่มวิชาภาษาจีน", [], ["super_admin"])?.text).toContain("Settings › ระบบ › วิชา")
  })
  it("a question with an answer is knowledge — used for the same question, before the handbook", () => {
    expect(NockR.knowledgeOf(kb).map((k) => k.id)).toEqual(["k1", "k2"])
    const a = NockR.localAnswer("ผู้ปกครองขอเปลี่ยนวันเรียนถาวรต้องทำยังไงคะ", kb, ["admin"], ["classes"])
    expect(a).toMatchObject({ source: "knowledge", knowledgeId: "k1", answerId: "a1" })
  })
  it("keeps role-limited answers from other roles, and says it doesn't know when nothing matches", () => {
    expect(NockR.matchKnowledge("คืนเงินผู้ปกครองยังไง", kb, ["teacher"]).some((x) => x.item.id === "k2")).toBe(false)
    expect(NockR.matchKnowledge("คืนเงินผู้ปกครองยังไง", kb, ["manager"])[0]?.item.id).toBe("k2")
    expect(NockR.localAnswer("สีโลโก้ของบริษัทคืออะไร", kb, ["admin"])).toBeNull()
  })
  it("several answers: thumbs pick the one Nock uses; a tie goes to the earlier answer", () => {
    const q = kn("k", "x", [ans("old", "A", ["u1"], [], [], "2026-10-01"), ans("new", "B", ["u1", "u2"], ["u3"], [], "2026-10-02")], [])
    expect(NockR.bestAnswer(q)?.id).toBe("old")
    const q2 = { ...q, answers: q.answers!.map((a) => (a.id === "new" ? NockR.applyVote(a, "u4", true) : a)) }
    expect(NockR.bestAnswer(q2)?.id).toBe("new")
  })
  it("one thumb per person on an answer", () => {
    let a = NockR.applyVote(ans("a", "t"), "x", true)
    a = NockR.applyVote(a, "y", false)
    a = NockR.applyVote(a, "x", false)
    expect([a.votesUp, a.votesDown]).toEqual([[], ["y", "x"]])
    expect(NockR.helpfulRate(NockR.applyVote(a, "x", null))).toBe(0)
    expect(NockR.helpfulRate(ans("b", "t"))).toBeNull()
  })
  it("only Manager and up answer the question bank", () => {
    expect(NockR.canAnswerNock({ roles: ["admin", "teacher"] })).toBe(false)
    expect(NockR.canAnswerNock({ roles: ["manager"] })).toBe(true)
  })
})

describe("เรื่องถึง Dev (owner 2026-10-13)", () => {
  const person = (id: string, roles: Role[]) => ({ id, roles, active: true } as unknown as Staff)
  const dev = person("d", ["developer"])
  const admin = person("a", ["admin"])
  const director = person("n", ["director"])
  const t = (id: string, by: string) => ({ id, number: "DEV-0001", by } as DevTicket)
  it("staff see only their own; Developers see every ticket", () => {
    const all = [t("1", "a"), t("2", "x")]
    expect(DevR.visibleTickets(all, admin).map((x) => x.id)).toEqual(["1"])
    expect(DevR.visibleTickets(all, director).map((x) => x.id)).toEqual([])
    expect(DevR.visibleTickets(all, dev).length).toBe(2)
  })
  it("numbers run DEV-0001, DEV-0002 …", () => {
    expect(DevR.nextTicketNumber([])).toBe("DEV-0001")
    expect(DevR.nextTicketNumber([{ number: "DEV-0009" }, { number: "DEV-0002" }])).toBe("DEV-0010")
  })
  it("needs a title, detail and a Location; only Developers change status, ไม่ทำ needs a reason", () => {
    expect(DevR.validateTicket({ title: "x", detail: "y", locations: [] }).ok).toBe(false)
    expect(DevR.validateTicket({ title: "x", detail: "y", locations: ["billing"] }).ok).toBe(true)
    expect(DevR.canSetTicketStatus(admin, "done", "").ok).toBe(false)
    expect(DevR.canSetTicketStatus(dev, "wont_do", "").ok).toBe(false)
    expect(DevR.canSetTicketStatus(dev, "wont_do", "นอกขอบเขต").ok).toBe(true)
    expect(DevR.canReplyTicket(admin, { by: "a" })).toBe(true)
    expect(DevR.canReplyTicket(admin, { by: "x" })).toBe(false)
  })
})

describe("Course Summary progress (owner 2026-10-14)", () => {
  it("a combined note is split per subject for a Bundle", () => {
    const note = "คณิต: ทำโจทย์เศษส่วนได้ดีขึ้น · อังกฤษ: อ่านออกเสียงชัด"
    expect(Sum.noteForSubject(note, "คณิต", ["คณิต", "อังกฤษ"])).toBe("ทำโจทย์เศษส่วนได้ดีขึ้น")
    expect(Sum.noteForSubject(note, "อังกฤษ", ["คณิต", "อังกฤษ"])).toBe("อ่านออกเสียงชัด")
    expect(Sum.noteForSubject("ตั้งใจเรียนดี", "คณิต", ["คณิต", "อังกฤษ"])).toBe("ตั้งใจเรียนดี")
    const d = Sum.draftBundleCourseSummary([{ subject: "คณิต", texts: [{ text: note }] }, { subject: "อังกฤษ", texts: [{ text: note }] }])
    expect(d.overallProgress.split("\n")).toEqual(["คณิต: สรุปจาก 1 คาบ: ทำโจทย์เศษส่วนได้ดีขึ้น", "อังกฤษ: สรุปจาก 1 คาบ: อ่านออกเสียงชัด"])
  })
  it("reads attendance and the 1–5 understanding trend", () => {
    const rows = [2, 2, 3, 3, 4, 4].map((level, i) => ({ date: `2026-10-0${i + 1}`, attended: "present" as const, level, text: "ตั้งใจดี" }))
    const p = Sum.courseProgress([...rows, { date: "2026-10-08", attended: "leave" as const }])
    expect([p.present, p.leave, p.first, p.last]).toEqual([6, 1, 2, 4])
    expect(p.insights.some((x) => x.tone === "good" && x.text.includes("ดีขึ้น"))).toBe(true)
  })
})

describe("Course Summary draft fits the field (owner 2026-10-14)", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ text: i % 2 ? "ตั้งใจเรียนดี ทำแบบฝึกหัดเสร็จ" : `คณิต: ยังสับสนการทดเลข ควรฝึกเพิ่ม ${i} · อังกฤษ: ฟังจับใจความเก่งขึ้น` }))
  it("single course: ≤ 250 per field, no repeated note", () => {
    const d = Sum.draftCourseSummary(many)
    for (const v of Object.values(d)) expect(v.length).toBeLessThanOrEqual(Sum.COURSE_SUMMARY_FIELD_MAX)
    expect(d.strengths.split("ตั้งใจเรียนดี").length - 1).toBe(1)
  })
  it("bundle: ≤ 250 per field with every subject on its own line", () => {
    const d = Sum.draftBundleCourseSummary([{ subject: "คณิต", texts: many }, { subject: "อังกฤษ", texts: many }])
    for (const v of Object.values(d)) expect(v.length).toBeLessThanOrEqual(Sum.COURSE_SUMMARY_FIELD_MAX)
    expect(d.overallProgress.split("\n").map((l) => l.split(":")[0])).toEqual(["คณิต", "อังกฤษ"])
  })
})

describe("Course End Summary in LINE (owner 2026-10-14)", () => {
  it("the message carries the parent-app link when there is one", () => {
    const cs = { overallProgress: "ดีขึ้น", strengths: "", toImprove: "" } as never
    const ctx = { student: { nickname: "พีช" } as never, course: { name: "คณิต" }, entitlement: { from: "2026-09-01", to: "2026-09-30" } }
    expect(courseSummaryMessage(cs, ctx, "https://liff.line.me/x?app=parent&cs=c1")).toContain("cs=c1")
    expect(courseSummaryMessage(cs, ctx)).not.toContain("liff")
  })
  it("one subject of a Bundle: its sessions, its note part, its own understanding", () => {
    const rows = [
      { date: "2026-09-01", attended: "present" as const, level: 3, text: "คณิต: ดี · อังกฤษ: ต้องฝึก", subjects: ["คณิต", "อังกฤษ"], subjectLevels: { คณิต: 4, อังกฤษ: 2 } },
      { date: "2026-09-08", attended: "present" as const, level: 5, text: "เก่ง", subjects: ["อังกฤษ"] },
    ]
    const m = Sum.progressForSubject(rows, "คณิต", ["คณิต", "อังกฤษ"])
    expect(m).toHaveLength(1)
    expect(m[0]).toMatchObject({ level: 4, text: "ดี" })
  })
})

describe("ย้ายคลาสถาวร + move log (owner 2026-10-14)", () => {
  const now = new Date("2026-09-28T08:00:00")
  const from = { id: "s1", classId: "k1", branchId: "b1", subject: "คณิต", date: "2026-09-29", start: "16:00", minutes: 60, cancelled: false, studentIds: ["a"] } as unknown as Session
  const k = (id: string, extra: object = {}) => ({ id, active: true, branchId: "b1", studentIds: [] as string[], subject: "คณิต", type: "group" as const, ...extra })
  it("any subject / grade — open class in the same branch, not the current one; another grade only warns", () => {
    expect(canMoveToClass(from, k("k2"), "a", now).ok).toBe(true)
    expect(canMoveToClass(from, k("k1"), "a", now).ok).toBe(false)
    expect(canMoveToClass(from, k("k3", { subject: "อังกฤษ" }), "a", now).ok).toBe(true)
    const g = canMoveToClass(from, k("k5", { grades: ["ป.4"] }), "a", now, "ป.5")
    expect(g.ok && g.warnings?.[0]).toContain("ป.4")
    expect(canMoveToClass(from, k("k4", { active: false }), "a", now).ok).toBe(false)
    expect(canMoveToClass({ ...from, classId: null }, k("k2"), "a", now).ok).toBe(false)
  })
  it("every move of a student is listed, newest first", () => {
    const logs = [
      { studentIds: ["a"], action: "ย้ายคาบ (Re-schedule)", at: "2026-09-01T10:00:00Z" },
      { studentIds: ["a"], action: "ย้ายคลาสถาวร", at: "2026-09-10T10:00:00Z" },
      { studentIds: ["a"], action: "แก้ข้อมูล", at: "2026-09-11T10:00:00Z" },
      { studentIds: ["b"], action: "ย้ายคาบ (Re-schedule)", at: "2026-09-12T10:00:00Z" },
    ]
    expect(movesOf(logs, "a").map((l) => l.action)).toEqual(["ย้ายคลาสถาวร", "ย้ายคาบ (Re-schedule)"])
  })
})

describe("แจ้งออก stays visible until closed (owner 2026-10-14)", () => {
  it("open notice → pending, past the last day → overdue, closed / archived → gone", () => {
    const ex = (status: "sent" | "answered" | "closed", lastDate: string) => ({ exit: { status, lastDate, sentAt: "", sentBy: "u" } })
    expect(exitPending(ex("sent", "2026-10-20"), "2026-10-14")).toEqual({ lastDate: "2026-10-20", overdue: false, answered: false })
    expect(exitPending(ex("answered", "2026-10-10"), "2026-10-14")).toMatchObject({ overdue: true, answered: true })
    expect(exitPending(ex("closed", "2026-10-10"), "2026-10-14")).toBeNull()
    expect(exitPending({ ...ex("sent", "2026-10-20"), archived: { at: "", by: "u", reason: "x" } }, "2026-10-14")).toBeNull()
    expect(exitPending({}, "2026-10-14")).toBeNull()
  })
})

describe("ย้อนกลับย้ายคลาสถาวร (owner 2026-10-14)", () => {
  it("only until the student is checked in at the new class, and only once", () => {
    const m = { studentId: "a", joinedSessionIds: ["n1", "n2"] }
    expect(canUndoClassMove(m, []).ok).toBe(true)
    expect(canUndoClassMove(m, [{ sessionId: "x", studentId: "a" }, { sessionId: "n1", studentId: "b" }]).ok).toBe(true)
    expect(canUndoClassMove(m, [{ sessionId: "n2", studentId: "a" }]).ok).toBe(false)
    expect(canUndoClassMove({ ...m, undoneAt: "2026-10-14T00:00:00Z" }, []).ok).toBe(false)
  })
})

describe("teacher workload per month (owner 2026-10-15)", () => {
  it("counts different classes and different students in the month — cancelled sessions don't count", () => {
    const se = (id: string, classId: string | null, studentIds: string[], date = "2026-10-05", cancelled = false) => ({ id, classId, studentIds, date, cancelled })
    expect(monthLoad([se("a", "cl_1", ["s1", "s2"]), se("b", "cl_1", ["s1"]), se("c", null, ["s3"]), se("d", "cl_2", ["s4"], "2026-10-06", true), se("e", "cl_3", ["s5"], "2026-11-01")], "2026-10"))
      .toEqual({ classes: 2, students: 3, sessions: 3 })
  })
})

describe("Note Calendar (owner 2026-10-15)", () => {
  const n = (id: string, kind: "permanent" | "temporary", where: { sessionId?: string; classId?: string }, at = "2026-10-15T09:00:00Z") =>
    ({ id, studentId: "stu_1", kind, ...where, text: id, by: "u_dai", at })
  const notes = [n("t1", "temporary", { sessionId: "se_1" }), n("p1", "permanent", { classId: "cl_1" }, "2026-10-01T00:00:00Z"), n("t2", "temporary", { sessionId: "se_2" })]
  it("ถาวร shows in every session of the class, ชั่วคราว only in its own — permanent first", () => {
    expect(calendarNotesFor({ id: "se_1", classId: "cl_1" }, "stu_1", notes).map((x) => x.id)).toEqual(["p1", "t1"])
    expect(calendarNotesFor({ id: "se_2", classId: "cl_1" }, "stu_1", notes).map((x) => x.id)).toEqual(["p1", "t2"])
    expect(calendarNotesFor({ id: "se_9", classId: null }, "stu_1", notes)).toEqual([])
    expect(calendarNotesFor({ id: "se_1", classId: "cl_1" }, "stu_2", notes)).toEqual([])
  })
  it("a permanent note needs a regular class; empty text is refused", () => {
    expect(noteTarget({ id: "se_9", classId: null }, "permanent").ok).toBe(false)
    expect(noteTarget({ id: "se_1", classId: "cl_1" }, "permanent")).toEqual({ ok: true, value: { classId: "cl_1", sessionId: undefined } })
    expect(cleanNote("   ").ok).toBe(false)
  })
})

describe("subject abbreviations (owner 2026-10-15)", () => {
  it("uses the owner's list, then initials / first two letters, and a code set in Settings wins", () => {
    expect(["อังกฤษ", "คณิต", "วิทย์", "ญี่ปุ่น"].map((s) => subjectAbbr(s))).toEqual(["En", "Ma", "Sc", "Jp"])
    expect(subjectAbbr("อังกฤษ Active", { "อังกฤษ Active": { en: "English Active" } })).toBe("EA")
    expect(subjectAbbr("อังกฤษ Grammar", { "อังกฤษ Grammar": { en: "English Grammar" } })).toBe("EG")
    expect(subjectAbbr("จีน")).toBe("Ch")
    expect(subjectAbbr("คณิต", { "คณิต": { abbr: "M" } })).toBe("M")
  })
})

describe("teacher leave reason chips (owner 2026-10-15)", () => {
  it("a chip is enough; อื่นๆ needs a note", () => {
    expect(leaveReasonText("ลาป่วย", "")).toBe("ลาป่วย")
    expect(leaveReasonText("อื่นๆ", "")).toBe("")
    expect(leaveReasonText("อื่นๆ", " ไปต่างจังหวัด ")).toBe("อื่นๆ: ไปต่างจังหวัด")
    expect(leaveReasonText("", "x")).toBe("")
  })
})

describe("Inbox — date separators instead of a time on every bubble (owner 2026-10-15)", () => {
  it("labels today / yesterday / older days, year only when it isn't this year", () => {
    expect(chatDayLabel("2026-10-15", "2026-10-15")).toBe("วันนี้")
    expect(chatDayLabel("2026-10-14", "2026-10-15")).toBe("เมื่อวาน")
    expect(chatDayLabel("2026-10-01", "2026-10-15")).not.toMatch(/ 69$/)
    expect(chatDayLabel("2025-12-31", "2026-01-02")).toMatch(/ 68$/)
  })
  it("groups a thread by the local day, keeping order", () => {
    const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`).toISOString()
    const g = groupByDay([{ at: at("2026-10-14", 9) }, { at: at("2026-10-14", 23) }, { at: at("2026-10-15", 0) }])
    expect(g.map((x) => [x.day, x.items.length])).toEqual([["2026-10-14", 2], ["2026-10-15", 1]])
  })
})

describe("Form and admin panel collect the same fields (owner 2026-10-15)", () => {
  it("names are first + surname", () => {
    expect(splitName("สุดา ใจดี")).toEqual({ first: "สุดา", last: "ใจดี" })
    expect(splitName("Mary Jane Watson")).toEqual({ first: "Mary Jane", last: "Watson" })
    expect(splitName("ภูมิ")).toEqual({ first: "ภูมิ", last: "" })
    expect(joinName({ first: " สุดา ", last: "ใจดี " })).toBe("สุดา ใจดี")
  })
  it("the family is named after the main parent's surname unless someone typed a name", () => {
    expect(familyNameFor("", "ใจดี")).toBe("ใจดี Family") // owner 2026-11-26: stored as "[name] Family"
    expect(familyNameFor("บ้านสวน", "ใจดี")).toBe("บ้านสวน Family")
    expect(familyNameFor("ครอบครัวใจดี", "x")).toBe("ใจดี Family") // a typed Thai word is normalised
    expect(familyNameFor("ใจดี Family", "x")).toBe("ใจดี Family")
    expect(familyNameFor(undefined, "")).toBe("")
    const parents = [{ name: "สมชาย มั่นคง", phone: "0811111111" }, { name: "สุดา ใจดี", phone: "0822222222", primary: true, nameEn: "Suda Jaidee" }]
    const f = familyFromSubmission("ภูมิ รักเรียน", parents, {}, undefined, "f1")
    expect(f.name).toBe("ใจดี Family") // the primary parent's surname, not the child's
    expect(f.parents[1].nameEn).toBe("Suda Jaidee")
    expect(familyFromSubmission("ภูมิ รักเรียน", parents, { name: "บ้านใจดี", nameEn: "Jaidee" }, undefined, "f1")).toMatchObject({ name: "บ้านใจดี Family", nameEn: "Jaidee" })
  })
  it("the optional extras (English names, gender, school code) reach the student on file", () => {
    const sub = { parents: [], studentName: "ภูมิ ใจดี", studentNameEn: "Phum Jaidee", studentNicknameEn: "Phum", studentGender: "male", studentSchool: "สาธิต", studentSchoolId: "1010", studentGrade: "ป.5" } as unknown as FormSubmission
    const stu = { id: "s", name: "ภูมิ ใจดี", nickname: "ภูมิ", grade: "ป.5" } as Student
    expect(mergeSubmission(undefined, stu, sub).student).toMatchObject({ nameEn: "Phum Jaidee", nicknameEn: "Phum", gender: "male", schoolId: "1010" })
    expect(submissionChanges(undefined, stu, sub).map((c) => c.key)).toEqual(expect.arrayContaining(["student.nameEn", "student.gender"]))
  })
})

describe("form links in the chat (owner 2026-10-15)", () => {
  it("recognises the exit / enroll / survey messages we send, nothing else", () => {
    const exit = formLinkOf({ author: "staff", text: "รบกวนผู้ปกครองช่วยตอบแบบฟอร์มสั้นๆ เรื่องการหยุดเรียนของdSค่ะ 🙏 (ประมาณ 2 นาที)\nhttps://liff.line.me/1-x?token=pf_abc" })
    expect(exit).toEqual({ form: "exit", token: "pf_abc", url: "https://liff.line.me/1-x?token=pf_abc", who: "dS" })
    expect(formLinkOf({ author: "staff", text: "กรอกใบสมัครเรียนได้ที่ลิงก์นี้เลยค่ะ\nhttps://a.b/liff/form?token=en_1" })?.form).toBe("enroll")
    expect(formLinkOf({ author: "staff", text: "ขอเวลา 3 นาทีช่วยตอบแบบสอบถาม\nhttps://a.b/liff/survey?token=sv_1" })?.form).toBe("survey")
    // owner 2026-10-22: by the token prefix — the enroll message ("กรอกข้อมูลสมัครเรียน…") was shown as a raw link
    expect(formLinkOf({ author: "staff", text: "กรอกข้อมูลสมัครเรียนได้ที่ลิงก์นี้เลยค่ะ 🙏\nhttps://liff.line.me/1-x?token=pe_mvj7" })?.form).toBe("enroll")
    expect(formLinkOf({ author: "staff", text: "รบกวนผู้ปกครองช่วยตอบแบบฟอร์ม “ค่ายภาษาอังกฤษ” ค่ะ 🙏\nhttps://a.b/liff/custom?token=pc_1" })).toMatchObject({ form: "custom", who: "ค่ายภาษาอังกฤษ" })
    expect(formLinkOf({ author: "parent", text: "https://a.b?token=x หยุดเรียน" })).toBeNull()
    expect(formLinkOf({ author: "staff", text: "สวัสดีครับ" })).toBeNull()
  })
})

describe("enroll form class offers (owner 2026-10-15)", () => {
  it("lists running learning classes of the branch with seats left, Monday first", () => {
    const k = (id: string, weekday: number, over: object = {}) => ({ id, name: id, branchId: "b1", subject: "คณิต", grades: ["ป.5"], kind: "learning", type: "group", courseId: null, teacherId: "t1", weekday, start: "16:00", minutes: 60, startDate: "2026-09-01", active: true, studentIds: ["s1", "s2"], ...over })
    const out = enrollClassOffers([k("sun", 0), k("mon", 1), k("off", 2, { active: false }), k("other", 3, { branchId: "b2" }), k("test", 4, { kind: "test" })] as never, "b1", () => "ครูได")
    expect(out.map((o) => o.id)).toEqual(["mon", "sun"])
    expect(out[0].teacher).toBe("ครูได")
    expect(out[0].seatsLeft).toBeGreaterThan(0)
    expect(enrollClassValid({ classIds: [], startDate: "2026-10-20" })).toBe(false)
    expect(enrollClassValid({ classIds: ["mon"], startDate: "2026-10-20" })).toBe(true)
  })
})

describe("Test / Trial for an existing family (owner 2026-10-19)", () => {
  it("the new child gets its own lead through the family's primary parent + LINE, and it passes lead validation", () => {
    const f = { id: "fa", name: "ครอบครัวสุขใจ", lineUserId: "U1", sources: ["referral"], parents: [{ name: "คุณพ่อ", phone: "0891112222", primary: false }, { name: "คุณแม่", phone: "0812345678", lineId: "mom", primary: true }] } as unknown as Family
    const l = siblingLead(f, { id: "ld9", branchId: "b", childGrade: "ป.3", subject: "คณิต", by: "u1", now: "2026-10-19T08:00:00Z" })
    expect(l).toMatchObject({ name: "คุณแม่", phone: "0812345678", lineId: "mom", lineUserId: "U1", source: "referral", stage: "contacting", childGrade: "ป.3", subject: "คณิต" })
    expect(validateLead(l)).toBeNull()
  })
})

// ---------------- Form builder (owner 2026-10-22) ----------------
import * as FB from "./form-builder"

describe("Form builder", () => {
  const f = (fields: import("../types").FormField[], name = "แบบสอบถาม") => ({ name, fields })
  it("a form needs a name, a question, labels and at least two different choices", () => {
    expect(FB.validateForm(f([], "")).map((e) => e.message)).toEqual(["ตั้งชื่อฟอร์ม", "เพิ่มคำถามอย่างน้อย 1 ข้อ"])
    const q = { ...FB.newField("single"), label: "", options: ["ก", "ก"] }
    expect(FB.validateForm(f([q])).map((e) => e.message)).toEqual(["ใส่คำถาม", "ตัวเลือกซ้ำกัน"])
    expect(FB.validateForm(f([{ ...q, label: "ข้อ", options: ["ก", " "] }])).map((e) => e.message)).toEqual(["ใส่ตัวเลือกอย่างน้อย 2 ข้อ"])
    expect(FB.validateForm(f([{ ...FB.newField("text"), label: "ชื่อ" }]))).toEqual([])
  })
  it("system fields: core can't be removed or hidden, optional can be hidden; hidden fields aren't asked", () => {
    const sys = FB.SYSTEM_FORMS.find((x) => x.systemKey === "test")!
    const coreF = sys.fields.find((x) => x.lock === "core" && x.type !== "section")!, optF = sys.fields.find((x) => x.lock === "optional")!
    expect([FB.canRemove(coreF), FB.canHide(coreF), FB.canRemove(optF), FB.canHide(optF)]).toEqual([false, false, false, true])
    expect(FB.visibleFields({ fields: [{ ...optF, hidden: true }, coreF] }).map((x) => x.id)).toEqual([coreF.id])
  })
  it("answers: required, email / phone / number checked, other needs its text", () => {
    const fields = [
      { id: "a", type: "text" as const, label: "ชื่อ", required: true },
      { id: "b", type: "email" as const, label: "อีเมล", required: false },
      { id: "c", type: "phone" as const, label: "เบอร์", required: false },
      { id: "d", type: "single" as const, label: "เลือก", required: false, options: ["x", "y"], allowOther: true },
      { id: "e", type: "consent" as const, label: "ยอมรับ", required: true },
    ]
    expect(FB.validateAnswers({ fields }, { b: "nope", c: "081", d: "อื่นๆ: " })).toEqual({ a: "กรุณาตอบข้อนี้", b: "รูปแบบอีเมลไม่ถูกต้อง", c: "เบอร์โทรไม่ครบ", d: "พิมพ์คำตอบ “อื่นๆ”", e: "กรุณาติ๊กยอมรับ" })
    expect(FB.validateAnswers({ fields }, { a: "นก", b: "a@b.co", c: "081-234-5678", d: "อื่นๆ: ใกล้บ้าน", e: true })).toEqual({})
  })
  it("summaries: choice counts (other grouped), score average + spread, texts", () => {
    const multi = { id: "m", type: "multi" as const, label: "", required: false, options: ["ก", "ข"], allowOther: true }
    const sc = { id: "s", type: "scale5" as const, label: "", required: false }
    const rs = [{ answers: { m: ["ก", "อื่นๆ: x"], s: 5 } }, { answers: { m: ["ก", "ข"], s: 3 } }, { answers: { m: [], s: null } }]
    expect(FB.summarizeField(multi, rs)).toEqual({ kind: "choice", answered: 2, rows: [{ label: "ก", count: 2 }, { label: "ข", count: 1 }, { label: "อื่นๆ", count: 1 }] })
    expect(FB.summarizeField(sc, rs)).toEqual({ kind: "score", answered: 2, avg: 4, dist: [0, 0, 1, 0, 1] })
    // "ไม่ใช่" is an answer (false), not a blank
    const yn = { id: "y", type: "yesno" as const, label: "", required: true }
    expect(FB.summarizeField(yn, [{ answers: { y: true } }, { answers: { y: false } }])).toMatchObject({ answered: 2, rows: [{ label: "ใช่", count: 1 }, { label: "ไม่ใช่", count: 1 }] })
    expect(FB.validateAnswers({ fields: [yn] }, { y: false })).toEqual({})
  })
})

describe("Form builder round 2 — steps, groups, tied data, system choices, conditions (owner 2026-10-22)", () => {
  type F = import("../types").FormField
  const q = (id: string, type: F["type"], extra: Partial<F> = {}): F => ({ id, type, label: id, required: false, ...extra })
  const form = { name: "สมัคร", fields: [
    q("p1", "text", { required: true, bind: "parent.name" }),
    q("tax", "yesno"), q("taxInfo", "textarea", { required: true, showIf: { field: "tax", value: "ใช่" } }),
    q("step2", "page"),
    q("kids", "section", { repeat: { add: "เพิ่มนักเรียน", max: 3 } }),
    q("kName", "text", { required: true, bind: "child.nickname" }), q("kGrade", "dropdown", { source: "grades", bind: "child.grade" }),
  ] }
  it("steps split at a page; a repeating heading gathers the questions under it", () => {
    const pages = FB.layout(form)
    expect(pages.map((p) => p.title)).toEqual(["สมัคร", "step2"])
    expect(pages[1].items).toMatchObject([{ kind: "group", section: { id: "kids" }, fields: [{ id: "kName" }, { id: "kGrade" }] }])
  })
  it("each step is checked alone; a condition hides its question; every group entry is checked", () => {
    expect(FB.validateAnswers(form, { tax: false }, 0)).toEqual({ p1: "กรุณาตอบข้อนี้" })
    expect(FB.validateAnswers(form, { p1: "นก", tax: true }, 0)).toEqual({ taxInfo: "กรุณาตอบข้อนี้" })
    expect(FB.validateAnswers(form, {}, 1)).toEqual({ kids: "เพิ่มอย่างน้อย 1 ชุด" })
    expect(FB.validateAnswers(form, { kids: [{ kName: "ภูมิ" }, {}] }, 1)).toEqual({ "kids.1.kName": "กรุณาตอบข้อนี้" })
  })
  it("tied questions start filled in (one entry per child) and send changes back; choices come from the branch", () => {
    const fam = { id: "f", name: "ครอบครัว", parents: [{ name: "นก", phone: "081", lineLinked: false, primary: true }] } as unknown as import("../types").Family
    const kids = [{ id: "s1", familyId: "f", nickname: "ภูมิ", grade: "ป.4" }, { id: "s2", familyId: "f", nickname: "ใบเตย", grade: "ป.2" }] as unknown as import("../types").Student[]
    expect(FB.prefillFor(form, fam, kids)).toEqual({ p1: "นก", kids: [{ _studentId: "s1", kName: "ภูมิ", kGrade: "ป.4" }, { _studentId: "s2", kName: "ใบเตย", kGrade: "ป.2" }] })
    const up = FB.bindUpdates(form, { p1: "นกน้อย", kids: [{ _studentId: "s1", kName: "ภูมิ", kGrade: "ป.5" }, { kName: "ใหม่" }] }, fam, kids)
    expect(up.family.parents?.[0].name).toBe("นกน้อย")
    expect(up.students).toEqual([{ id: "s1", patch: { grade: "ป.5" } }]) // the new child (no _studentId) is left for staff
    expect(FB.resolveSources(form, { subjects: [], grades: ["ป.1", "ป.2"] }).fields.find((x) => x.id === "kGrade")!.options).toEqual(["ป.1", "ป.2"])
  })
  it("a child's data must sit in a repeating group; a condition must point up; a group needs questions", () => {
    const bad = { name: "x", fields: [q("c", "text", { label: "ชื่อลูก", bind: "child.name" }), q("g", "section", { label: "ลูก", repeat: { add: "+", max: 2 } }), q("w", "text", { label: "เมื่อ", showIf: { field: "z", value: "ใช่" } })] }
    expect(FB.validateForm(bad).map((e) => e.message)).toEqual(["ข้อมูลของลูกต้องอยู่ในกลุ่มที่เพิ่มได้หลายชุด", "เงื่อนไขต้องอ้างคำถามที่อยู่ก่อนหน้า"])
    expect(FB.validateForm({ name: "x", fields: [q("t", "text"), q("g", "section", { repeat: { add: "+", max: 2 } })] }).map((e) => e.message)).toEqual(["กลุ่มที่เพิ่มได้หลายชุดต้องมีคำถามข้างใต้"])
  })
})

describe("Form builder — drag & drop", () => {
  it("a dragged field lands where the one it was dropped on is", () => {
    const f = (id: string) => ({ id, type: "text" as const, label: id, required: false })
    const ids = (xs: { id: string }[]) => xs.map((x) => x.id).join("")
    expect(ids(FB.moveFieldTo([f("a"), f("b"), f("c"), f("d")], "a", "c"))).toBe("bcad")
    expect(ids(FB.moveFieldTo([f("a"), f("b"), f("c"), f("d")], "d", "b"))).toBe("adbc")
  })
})

describe("possible duplicates — the system suggests, the admin decides (owner 2026-10-29)", () => {
  const fam = (id: string, phone: string, extra: Partial<Family> = {}): Family => ({ id, name: `ครอบครัว${id}`, parents: [{ name: "แม่", phone, lineLinked: false, primary: true }], ...extra })
  const stu = (id: string, name: string, nickname: string, familyId: string | null, extra: Partial<Student> = {}): Student =>
    ({ id, familyId, branchId: "b1", name, nickname, grade: "ป.5", usesBus: false, createdAt: "", createdBranchId: "b1", ...extra })
  const families = [fam("f1", "0811111111"), fam("f2", "0822222222")]
  const students = [stu("s1", "ภูมิ ใจดี", "ภูมิ", "f1", { birthDate: "2015-03-12" }), stu("s2", "ใบเตย สุขใจ", "เตย", "f2", { archived: { at: "", by: "", reason: "ย้าย" } })]

  it("same full name ignoring titles and spaces", () => {
    expect(findStudentDuplicates({ name: "ด.ช. ภูมิ  ใจดี", nickname: "ภูมิ", familyId: null }, students, families).map((h) => h.record.id)).toEqual(["s1"])
  })
  it("same nickname + birthday, or + a parent phone already on file — a returning (archived) student is found too", () => {
    expect(findStudentDuplicates({ name: "ภูมิใจ ดีมาก", nickname: "ภูมิ", birthDate: "2015-03-12", familyId: null }, students, families)[0].reasons).toContain("ชื่อเล่นและวันเกิดเหมือนกัน")
    const withPhone = [...families, fam("f9", "0822222222")]
    const hit = findStudentDuplicates({ name: "ใบเตย ใหม่", nickname: "เตย", familyId: "f9" }, students, withPhone)
    expect(hit.map((h) => h.record.id)).toEqual(["s2"])
  })
  it("a sibling (same family, different nickname) is not a duplicate; editing never matches itself", () => {
    expect(findStudentDuplicates({ name: "ภูผา ใจดี", nickname: "ภูผา", familyId: "f1" }, students, families)).toEqual([])
    expect(findStudentDuplicates({ id: "s1", name: "ภูมิ ใจดี", nickname: "ภูมิ", familyId: "f1" }, students, families)).toEqual([])
  })
  it("families: a parent phone in any format, the LINE account, or same name + address", () => {
    expect(findFamilyDuplicates({ name: "ใหม่", parents: [{ name: "x", phone: "081-111-1111", lineLinked: false, primary: true }] }, families)[0].reasons[0]).toContain("0811111111")
    expect(findFamilyDuplicates({ name: "ใหม่", parents: [], lineUserId: "U1" }, [fam("f3", "", { lineUserId: "U1" })])[0].reasons).toEqual(["LINE เดียวกัน"])
    expect(findFamilyDuplicates({ name: "ใหม่", parents: [{ name: "x", phone: "0899999999", lineLinked: false, primary: true }] }, families)).toEqual([])
  })
})

describe("lead with several test/trial subjects on different days", () => {
  const asm = (id: string, sessionId: string) => ({ id, type: "trial" as const, leadId: "ld1", studentId: "st1", sessionId, subject: "x", date: "2026-11-01", start: "10:00" })
  const all = [asm("a1", "se1"), asm("a2", "se2")]
  it("stays 'ทดลองเรียนนัดแล้ว' until the child came to every subject", () => {
    expect(allAssessmentsAttended("ld1", "trial", all, [{ sessionId: "se1", studentId: "st1", status: "present" }])).toBe(false)
    expect(allAssessmentsAttended("ld1", "trial", all, [{ sessionId: "se1", studentId: "st1", status: "present" }, { sessionId: "se2", studentId: "st1", status: "absent" }])).toBe(false)
    expect(allAssessmentsAttended("ld1", "trial", all, [{ sessionId: "se1", studentId: "st1", status: "present" }, { sessionId: "se2", studentId: "st1", status: "present" }])).toBe(true)
  })
})

describe("test/trial record follows its session when moved", () => {
  it("takes the new date/time; keeps the old one if the session is gone", () => {
    const a = { id: "a1", type: "test" as const, leadId: "ld1", studentId: "st1", sessionId: "se1", subject: "x", date: "2026-11-01", start: "10:00" }
    expect(assessmentsFollowSessions([a], [{ id: "se1", date: "2026-11-03", start: "13:00" }])[0]).toMatchObject({ date: "2026-11-03", start: "13:00" })
    expect(assessmentsFollowSessions([a], [])[0]).toBe(a)
  })
})

describe("one slip for several invoices of a family (owner 2026-10-29)", () => {
  const inv = (id: string, number: string, extra: Partial<Invoice> = {}) => ({ id, number, branchId: "b1", studentId: id, status: "sent", payments: [], ...extra }) as unknown as Invoice
  const a = inv("i1", "INV-001"), b = inv("i2", "INV-002")
  it("same family + branch, approved, and the slip equals what is owed", () => {
    expect(Pay.canRecordGroupPayment([{ inv: a, familyId: "f1", owed: 3000 }, { inv: b, familyId: "f1", owed: 2000 }], 5000).ok).toBe(true)
    expect(Pay.canRecordGroupPayment([{ inv: a, familyId: "f1", owed: 3000 }, { inv: b, familyId: "f1", owed: 2000 }], 4000).ok).toBe(false)
    expect(Pay.canRecordGroupPayment([{ inv: a, familyId: "f1", owed: 3000 }, { inv: b, familyId: "f2", owed: 2000 }], 5000).ok).toBe(false)
    expect(Pay.canRecordGroupPayment([{ inv: a, familyId: "f1", owed: 3000 }, { inv: { ...b, branchId: "b2" }, familyId: "f1", owed: 2000 }], 5000).ok).toBe(false)
    expect(Pay.canRecordGroupPayment([{ inv: a, familyId: "f1", owed: 3000 }, { inv: { ...b, status: "draft" }, familyId: "f1", owed: 2000 }], 5000).ok).toBe(false)
    expect(Pay.canRecordGroupPayment([{ inv: a, familyId: "f1", owed: 3000 }], 3000).ok).toBe(false)
  })
  it("receipts: combined ones take the first invoice's number, the rest keep their own", () => {
    const c = inv("i3", "INV-003")
    expect([...Pay.receiptNumbersFor([b, a, c], ["i1", "i2", "i3"]).values()]).toEqual(["RC-001", "RC-001", "RC-001"])
    expect(Object.fromEntries(Pay.receiptNumbersFor([a, b, c], ["i2", "i3"]))).toEqual({ i1: "RC-001", i2: "RC-002", i3: "RC-002" })
    expect([...Pay.receiptNumbersFor([a, b], ["i1"]).values()]).toEqual(["RC-001", "RC-002"])
    // "one receipt per student" = nobody combined
    expect([...Pay.receiptNumbersFor([a, b, c], []).values()]).toEqual(["RC-001", "RC-002", "RC-003"])
  })
  it("finds the invoices paid with the same slip", () => {
    const pay = (groupId?: string) => ({ id: "p", amount: 1, method: "transfer", reference: "", recordedBy: "u", recordedAt: "", groupId }) as Invoice["payments"][number]
    const g1 = inv("i1", "INV-001", { payments: [pay("g")] }), g2 = inv("i2", "INV-002", { payments: [pay("g")] }), lone = inv("i3", "INV-003", { payments: [pay()] })
    expect(Pay.paymentGroup(g2, [lone, g2, g1]).map((x) => x.id)).toEqual(["i1", "i2"])
    expect(Pay.paymentGroup(lone, [lone, g1]).map((x) => x.id)).toEqual(["i3"])
  })
})

describe("promotions: Family Promotion + bonus hours (owner 2026-11-05)", () => {
  const m = (...h: number[]) => h.map((hours, i) => ({ studentId: `s${i}`, hours }))
  it("family tiers are strictly over 72 h (10%) and 96 h (15%)", () => {
    expect(FAMILY_PROMO_TIERS).toEqual([{ overHours: 72, pct: 10 }, { overHours: 96, pct: 15 }])
    expect(familyPromotion(m(72))).toBeNull()
    expect(familyPromotion(m(36, 36))).toBeNull()
    expect(familyPromotion(m(73))?.pct).toBe(10)
    expect(familyPromotion(m(96))?.pct).toBe(10)
    expect(familyPromotion(m(97))?.pct).toBe(15)
  })
  it("family total OR one child reaches the tier, whichever first", () => {
    const together = familyPromotion(m(40, 40))
    expect(together).toMatchObject({ pct: 10, basis: "family", hours: 80 })
    expect(familyPromotion(m(80, 10))).toMatchObject({ pct: 10, basis: "single", hours: 80 })
  })
  it("tier above 96 h together gives 15%", () => {
    expect(familyPromotion(m(50, 50))?.pct).toBe(15)
  })
  it("the discount comes off the tuition only, for every sibling invoice", () => {
    const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000, courseFee: 500 }
    const k90 = klass({ id: "k90", minutes: 90 })
    const ctx = { branch, courses: [pkg], classes: [k90], holidays: [] }
    const mk = (studentId: string, familyPromoPct?: number): Invoice => ({ id: "i" + studentId, branchId: "b1", studentId, number: null, lines: [{ id: "l", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover: "drop" }], bus: [], bookFee: 300, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [], familyPromoPct })
    for (const sid of ["a", "b"]) {
      const t = invoiceTotals(mk(sid, 10), ctx)
      expect(t.promotion).toBe(600) // 10% of 6000 tuition, not of fee/book
      expect(t.total).toBe(6000 + 500 - 600 + 300)
      expect(t.lines[0].family).toBe(true)
    }
    expect(invoiceTotals(mk("a"), ctx).promotion).toBe(0)
  })
  it("a bigger branch promotion wins over the family one (no stacking)", () => {
    const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
    const b = { ...branch, promotions: [{ id: "p", name: "Big", type: "pct" as const, value: 20, unit: "hour" as const, minDuration: 10, active: true }] }
    const inv: Invoice = { id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover: "drop" }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [], familyPromoPct: 10 }
    const t = invoiceTotals(inv, { branch: b, courses: [pkg], classes: [klass({ id: "k90", minutes: 90 })], holidays: [] })
    expect(t.promotion).toBe(1200)
    expect(t.lines[0].family).toBeUndefined()
  })
  it("the admin can stack both, or use Family only (owner 2026-11-17); the system's pick stays 'best'", () => {
    const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
    const b = { ...branch, promotions: [{ id: "p", name: "Big", type: "pct" as const, value: 20, unit: "hour" as const, minDuration: 10, active: true }] }
    const inv: Invoice = { id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover: "drop" }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [], familyPromoPct: 10 }
    const ctx = { branch: b, courses: [pkg], classes: [klass({ id: "k90", minutes: 90 })], holidays: [] }
    expect(invoiceTotals({ ...inv, familyMode: "best" }, ctx).promotion).toBe(1200)
    const both = invoiceTotals({ ...inv, familyMode: "both" }, ctx)
    expect(both.promotion).toBe(1200 + 600) // 20% branch + 10% family
    expect(both.lines[0].promotionName).toMatch(/Big \+ Family/)
    const fam = invoiceTotals({ ...inv, familyMode: "family" }, ctx)
    expect(fam.promotion).toBe(600)
    expect(fam.lines[0].family).toBe(true)
  })
  it("stacked discounts never exceed the tuition", () => {
    const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
    const b = { ...branch, promotions: [{ id: "p", name: "Huge", type: "pct" as const, value: 95, unit: "hour" as const, minDuration: 10, active: true }] }
    const inv: Invoice = { id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover: "drop" }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [], familyPromoPct: 15, familyMode: "both" }
    const t = invoiceTotals(inv, { branch: b, courses: [pkg], classes: [klass({ id: "k90", minutes: 90 })], holidays: [] })
    expect(t.promotion).toBeLessThanOrEqual(t.course)
  })
  it("bonus hours add free time to the hour pack and no money off", () => {
    const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
    const k90 = klass({ id: "k90", minutes: 90 })
    const b = { ...branch, promotions: [{ id: "bx", name: "+3h", type: "bonus_hours" as const, value: 3, unit: "hour" as const, minDuration: 10, active: true }] }
    const inv: Invoice = { id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover: "drop" }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] }
    const plain = invoiceTotals(inv, { branch, courses: [pkg], classes: [k90], holidays: [] })
    const bonus = invoiceTotals(inv, { branch: b, courses: [pkg], classes: [k90], holidays: [] })
    expect(bonus.total).toBe(plain.total)
    expect(bonus.promotion).toBe(0)
    expect(bonus.lines[0].bonusMinutes).toBe(180)
    expect(bonus.lines[0].quote!.slots.length).toBe(plain.lines[0].quote!.slots.length + 2) // 180 min = 2 sessions of 90
    expect(bestBonusHours(b, { unit: "hour", amount: 5 }, "2026-09-29")).toBeNull()
    expect(bestBonusHours(b, { unit: "week", amount: 10 }, "2026-09-29")).toBeNull()
    expect(bestPromotion(b, { unit: "hour", amount: 10 }, 6000, "2026-09-29")).toBeNull()
  })
})

describe("refund by weeks — month / week packs (owner 2026-11-24)", () => {
  // classes every Monday of Dec 2026 (7, 14, 21, 28); open Mon–Sun → one week = one class
  const dates = ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]
  const open = [0, 1, 2, 3, 4, 5, 6] as Parameters<typeof Refund.refundByWeeks>[2]
  const month = (amount: number, promotion = 0) => ({
    amount, promotion, line: { periods: 1 }, course: { unit: "month", duration: 1, price: amount },
    quote: { from: dates[0], slots: dates.map((date) => ({ date, classId: "k", start: "16:00", minutes: 60 })), periods: [{ month: "2026-12", sessions: dates, factor: 1, amount }] },
  }) as unknown as Parameters<typeof Refund.refundByWeeks>[0]
  it("3+ weeks left = 100% · 2 = 60% · 1 = 30% · 0 = nothing (same tiers as the monthly price)", () => {
    expect(Refund.refundByWeeks(month(4000), "2026-12-01", open)!.amount).toBe(4000) // 4 weeks
    expect(Refund.refundByWeeks(month(4000), "2026-12-08", open)!.amount).toBe(4000) // 3 weeks (14, 21, 28)
  })
  it("counts the weeks still ahead of the stop date", () => {
    expect(Refund.refundByWeeks(month(4000), "2026-12-08", open)!.weeksLeft).toBe(3)
    expect(Refund.refundByWeeks(month(4000), "2026-12-15", open)!.weeksLeft).toBe(2)
    expect(Refund.refundByWeeks(month(4000), "2026-12-15", open)!.amount).toBe(2400)
    expect(Refund.refundByWeeks(month(4000), "2026-12-22", open)!.amount).toBe(1200)
    expect(Refund.refundByWeeks(month(4000), "2026-12-29", open)!.amount).toBe(0)
  })
  it("tuition is net of promotion", () => {
    expect(Refund.refundByWeeks(month(4000, 400), "2026-12-15", open)!.amount).toBe(2160) // 60% of 3600
  })
  it("a month billed part-way never gives back more than it was billed", () => {
    const l = month(4000)
    ;(l.quote!.periods[0] as { amount: number }).amount = 1200 // paid 30% (joined late)
    ;(l as { amount: number }).amount = 1200
    expect(Refund.refundByWeeks(l, "2026-12-22", open)!.amount).toBe(1200) // 1 week left = 30% of 4000 = 1200
  })
  it("hour packs are not handled here (÷ sessions instead)", () => {
    const l = month(4000)
    ;(l.course as { unit: string }).unit = "hour"
    expect(Refund.refundByWeeks(l, "2026-12-01", open)).toBeNull()
  })
  it("week pack: 4-week pack, 2 weeks left = 60%; whole pack left = 100%", () => {
    const wk = { amount: 3000, promotion: 0, line: { periods: 1 }, course: { unit: "week", duration: 4, price: 3000 },
      quote: { from: dates[0], slots: dates.map((date) => ({ date, classId: "k", start: "16:00", minutes: 60 })), periods: [] } } as unknown as Parameters<typeof Refund.refundByWeeks>[0]
    expect(Refund.refundByWeeks(wk, "2026-12-01", open)!.amount).toBe(3000)
    expect(Refund.refundByWeeks(wk, "2026-12-15", open)!.amount).toBe(1800)
  })
})

describe("refund by session (owner 2026-11-05)", () => {
  const line = (amount: number, promotion: number, n: number) => ({ amount, promotion, quote: { slots: Array.from({ length: n }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, "0")}`, classId: "k", start: "16:00", minutes: 60 })) } }) as unknown as Parameters<typeof Refund.refundBySession>[0]
  it("price per session = tuition ÷ all sessions; refund = price × (all − used)", () => {
    const r = Refund.refundBySession(line(5000, 0, 10), 3)!
    expect(r).toMatchObject({ total: 10, used: 3, remaining: 7, perSession: 500, amount: 3500 })
  })
  it("tuition is net of promotion and excludes fees (only amount − promotion)", () => {
    expect(Refund.refundBySession(line(6000, 600, 10), 4)!.amount).toBe(3240)
  })
  it("nothing used = all back; all used = 0; used beyond total is capped; no sessions = no suggestion", () => {
    expect(Refund.refundBySession(line(5000, 0, 10), 0)!.amount).toBe(5000)
    expect(Refund.refundBySession(line(5000, 0, 10), 10)!.amount).toBe(0)
    expect(Refund.refundBySession(line(5000, 0, 10), 12)!.remaining).toBe(0)
    expect(Refund.refundBySession(line(5000, 0, 0), 0)).toBeNull()
  })
  it("used = present + absent + leave over the quota; leave inside the quota does not count", () => {
    const e: Entitlement = { id: "e", studentId: "a", courseId: "c", subjects: ["Maths"], classIds: ["k"], invoiceId: "i", kind: "sessions", from: "2026-10-01", to: "2026-12-31", sessionsTotal: 8, leaveQuota: 1 }
    const se = (id: string, date: string): Session => ({ id, branchId: "b1", classId: "k", subject: "Maths", date, start: "16:00", minutes: 60, teacherId: "t1", coTeacherIds: [], roomId: "r1", studentIds: ["a"], trial: false, customized: false, cancelled: false })
    const ss = ["1", "2", "3", "4", "5"].map((n) => se("s" + n, `2026-10-0${n}`))
    const mk = (id: string, status: Attendance["status"]): Attendance => ({ sessionId: id, studentId: "a", status, markedBy: "t", markedAt: "" })
    const att = [mk("s1", "present"), mk("s2", "absent"), mk("s3", "leave"), mk("s4", "leave")]
    expect(Refund.consumedSessions(e, ss, att)).toBe(3) // 2 taken + 1 leave beyond the quota of 1
    expect(Refund.consumedSessions(e, ss, att.slice(0, 3))).toBe(2) // one leave = inside the quota
  })
})

describe("partial time with several windows (owner 2026-11-05, #54)", () => {
  it("hours 1 and 3 of a 3-hour class are two windows; neighbours merge into one", () => {
    expect(Seats.seatFromBlocks(180, [0, 2])).toEqual({ offset: 0, minutes: 60, more: [{ offset: 120, minutes: 60 }] })
    expect(Seats.seatFromBlocks(180, [1, 2])).toEqual({ offset: 60, minutes: 120 })
    expect(Seats.seatFromBlocks(180, [])).toBeNull()
    const s = Seats.seatFromBlocks(180, [0, 2])!
    expect(Seats.seatTotal(s)).toBe(120)
    expect(Seats.isPartial(s, 180)).toBe(true)
    expect(Seats.seatTime("16:00", s)).toBe("16:00–17:00 + 18:00–19:00")
    expect(Seats.blocksOf(s, 180)).toEqual([0, 2])
    expect(Seats.seatLabel(s, 180)).toBe("เรียน 2 ชม. (2 ช่วง)")
  })
  it("windows must stay inside the class and not overlap", () => {
    expect(Seats.validateSeat({ offset: 0, minutes: 60, more: [{ offset: 120, minutes: 60 }] }, 180)).toBeNull()
    expect(Seats.validateSeat({ offset: 0, minutes: 90, more: [{ offset: 60, minutes: 60 }] }, 180)).toMatch(/ซ้อน/)
    expect(Seats.validateSeat({ offset: 0, minutes: 60, more: [{ offset: 150, minutes: 60 }] }, 180)).toMatch(/ไม่อยู่ในคาบ/)
  })
  it("the invoice charges only the hours attended: a 3-hour class, 2 hours, gives 1.5× the sessions", () => {
    const pkg: Course = { ...monthPkg, id: "h24", unit: "hour", duration: 24, price: 6000 }
    const k3 = klass({ id: "k3", minutes: 180 })
    const inv = (seats?: Record<string, Seat>): Invoice => ({ id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "h24", classIds: ["k3"], startDate: "2026-10-06", periods: 1, seats }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] })
    const ctx = { branch, courses: [pkg], classes: [k3], holidays: [] }
    expect(invoiceTotals(inv(), ctx).lines[0].quote?.slots.length).toBe(8) // 24 h ÷ 3 h
    const two = invoiceTotals(inv({ k3: Seats.seatFromBlocks(180, [0, 2])! }), ctx)
    expect(two.lines[0].quote?.slots.length).toBe(12) // 24 h ÷ 2 h
    expect(two.lines[0].quote?.slots[0].minutes).toBe(120)
    expect(two.total).toBe(6000)
  })
  it("a multi-window seat is charged by its total on an hour pack", () => {
    const seat = Seats.seatFromBlocks(180, [0, 2])!
    expect(Seats.minutesCharged({ status: "absent" }, seat)).toBe(120)
    expect(Seats.minutesCharged({ status: "present" }, seat)).toBe(120)
    expect(Seats.minutesCharged({ status: "leave" }, seat)).toBe(0)
    expect(Seats.shiftSeat(seat, 60)).toEqual({ offset: 60, minutes: 60, more: [{ offset: 180, minutes: 60 }] })
  })
})

describe("message to the parent is remembered per student (owner 2026-11-05)", () => {
  const n = (id: string, studentId: string, noteToParent: string, createdAt: string, status: Invoice["status"] = "paid") => ({ id, studentId, noteToParent, createdAt, status })
  it("the next invoice starts from the student's latest earlier note", () => {
    const list = [n("a", "s1", "ชำระภายใน 5 ต.ค.", "2026-10-01"), n("b", "s1", "ชำระภายใน 5 พ.ย.", "2026-11-01"), n("c", "s2", "อื่น", "2026-11-02")]
    expect(lastNoteFor("s1", list)).toBe("ชำระภายใน 5 พ.ย.")
    expect(lastNoteFor("s1", list, "b")).toBe("ชำระภายใน 5 ต.ค.") // editing b itself: look before it
    expect(lastNoteFor("s3", list)).toBe("")
  })
  it("void invoices and empty notes are skipped", () => {
    expect(lastNoteFor("s1", [n("a", "s1", "ok", "2026-10-01"), n("b", "s1", "ยกเลิก", "2026-11-01", "void"), n("c", "s1", "  ", "2026-11-02")])).toBe("ok")
  })
})

describe("brand rules (owner 2026-11-05)", () => {
  it("every business type offers Monthly · Weekly · Hourly · Session (owner 2026-11-26); NockAcademy has no bus", () => {
    expect(brandPriceUnits("liclass")).toEqual(["month", "week", "hour", "session"])
    expect(brandPriceUnits("nockacademy")).toEqual(["month", "week", "hour", "session"])
    expect(brandUsesBus("liclass")).toBe(true)
    expect(brandUsesBus("nockacademy")).toBe(false)
  })
})

describe("duplicate / renewal draft (owner 2026-11-05)", () => {
  const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
  const k90 = klass({ id: "k90", minutes: 90 })
  const b = { ...branch, fees: [{ id: "fe", kind: "entry" as const, name: "แรกเข้า", price: 500 }, { id: "fm", kind: "mock" as const, name: "Mock", price: 800 }] }
  const ctx = { branch: b, courses: [pkg], classes: [k90], holidays: [] }
  const old: Invoice = { id: "i0", branchId: "b1", studentId: "a", number: "INV-1", lines: [{ id: "l0", courseId: "h10", classIds: ["k90"], startDate: "2026-09-29", periods: 1, leftover: "drop" }], bus: [{ date: "2026-09-29", pickup: true, dropoff: true }], busExtras: [], bookFee: 300,
    advance: [{ feeId: "fe", name: "แรกเข้า", amount: 500 }, { feeId: "fm", name: "Mock", amount: 800 }], concession: { amount: 100, remark: "x" }, familyPromoPct: 10, noteToParent: "ชำระภายใน 5 ธ.ค.",
    status: "paid", pdf: "ready", createdBy: "adm", createdAt: "2026-09-28T00:00:00Z", payments: [{ id: "p", amount: 1, method: "cash", reference: "", recordedBy: "adm", recordedAt: "" }], receiptNumber: "RC-1" }
  const make = (today: string) => renewalDraft(old, { id: "new", today, nowIso: "x", createdBy: "u", ctx, newId: () => "ln-new" })
  it("a new draft: same courses, classes, periods, note, book fee — nothing of the old moment", () => {
    const d = make("2026-10-01")
    expect(d).toMatchObject({ id: "new", number: null, status: "draft", pdf: "none", payments: [], bus: [], concession: null, duplicatedFrom: "i0", noteToParent: "ชำระภายใน 5 ธ.ค.", bookFee: 300, createdBy: "u" })
    expect(d.receiptNumber).toBeUndefined()
    expect(d.familyPromoPct).toBeUndefined()
    expect(d.lines[0]).toMatchObject({ id: "ln-new", courseId: "h10", classIds: ["k90"], periods: 1, leftover: "drop" })
  })
  it("the entry fee is not charged again; other advance items stay", () => {
    expect(make("2026-10-01").advance.map((a) => a.feeId)).toEqual(["fm"])
  })
  it("each course starts the day after the old one ended, never before today", () => {
    const end = invoiceTotals(old, ctx).lines[0].quote!.to
    expect(make("2026-10-01").lines[0].startDate > end).toBe(true)
    expect(make("2030-01-01").lines[0].startDate).toBe("2030-01-01")
  })
})

describe("renewal candidates (owner 2026-11-05)", () => {
  const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
  const ctx = { branch, courses: [pkg], classes: [klass({ id: "k90", minutes: 90 })], holidays: [] }
  const mk = (id: string, studentId: string, status: Invoice["status"], createdAt: string, startDate: string, lines = true): Invoice => ({ id, branchId: "b1", studentId, number: id, lines: lines ? [{ id: "l" + id, courseId: "h10", classIds: ["k90"], startDate, periods: 1, leftover: "drop" }] : [], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status, pdf: "none", createdBy: "u", createdAt, payments: [] })
  it("each student's latest paid invoice, soonest-ending first; a newer draft or void/other-fees invoice is handled", () => {
    const list = [
      mk("a1", "a", "paid", "2026-08-01T00:00:00Z", "2026-08-04"),
      mk("a2", "a", "paid", "2026-10-01T00:00:00Z", "2026-10-06"),   // a's latest
      mk("b1", "b", "paid", "2026-09-01T00:00:00Z", "2026-09-01"),
      mk("b2", "b", "draft", "2026-10-20T00:00:00Z", "2026-11-01"),  // b already has a draft waiting → not a candidate
      mk("c1", "c", "paid", "2026-09-01T00:00:00Z", "2026-09-01"),
      mk("c2", "c", "void", "2026-10-20T00:00:00Z", "2026-11-01"),   // void is ignored → c1 stays
      mk("d1", "d", "paid", "2026-10-01T00:00:00Z", "2026-10-06", false), // other fees only
    ]
    const r = renewalCandidates(list, () => ctx)
    expect(r.map((x) => x.inv.id)).toEqual(["c1", "a2"])
    expect(r[0].end < r[1].end).toBe(true)
  })
})

describe("siblings' invoices sent together (owner 2026-11-05)", () => {
  const pkg: Course = { ...monthPkg, id: "h10", unit: "hour", duration: 10, price: 6000 }
  const ctx = { branch: { ...branch, bankAccount: { bank: "KBank", branchName: "", name: "NockAcademy", number: "123-4" } }, courses: [pkg], classes: [klass({ id: "k90", minutes: 90 })], holidays: [] }
  const mk = (id: string, studentId: string, number: string): Invoice => ({ id, branchId: "b1", studentId, number, lines: [{ id: "l" + id, courseId: "h10", classIds: ["k90"], startDate: "2026-10-06", periods: 1, leftover: "drop" }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "approved", pdf: "ready", createdBy: "u", createdAt: "", payments: [] })
  const stu = (id: string, nickname: string) => ({ id, nickname, name: nickname, grade: "ป.5" }) as unknown as Student
  it("one message: each child's invoice + own message, the grand total, the bank once", () => {
    const a = { ...mk("i1", "a", "INV-1"), noteToParent: "ชำระภายใน 5 พ.ย." }, b = { ...mk("i2", "b", "INV-2"), noteToParent: "ขิมเรียนวันเสาร์" }
    const items = [{ inv: a, totals: invoiceTotals(a, ctx), student: stu("a", "ก้อง") }, { inv: b, totals: invoiceTotals(b, ctx), student: stu("b", "ขิม") }]
    const text = invoiceBundleMessage(items, { branch: ctx.branch })
    expect(text).toContain("INV-1")
    expect(text).toContain("INV-2")
    expect(text).toContain("ยอดชำระรวมทั้งหมด")
    expect(text).toContain("ชำระภายใน 5 พ.ย.") // each child's own message
    expect(text).toContain("ขิมเรียนวันเสาร์")
    expect(text.match(/โอนเข้า KBank/g)?.length).toBe(1)
  })
})

describe("renumber saved documents (owner 2026-11-05)", () => {
  const brs = [{ id: "b1", brand: "liclass" as const, code: "TL" }, { id: "b2", brand: "nockacademy" as const, code: "BN" }]
  const inv = (id: string, number: string | null, branchId: string, createdAt: string, receiptNumber?: string) => ({ id, number, branchId, createdAt, receiptNumber }) as unknown as Invoice
  it("old numbers become the new format, after the new ones of the same day; receipts follow as RC-", () => {
    const s = renumberDocuments({
      branches: brs,
      invoices: [
        inv("a", "691105-02-001-0001", "b1", "2026-11-05T01:00:00Z", "691105-02-001-0001"),
        inv("b", "691105-02-001-0002", "b1", "2026-11-05T02:00:00Z"),
        inv("n", "INV-LIS-TL-691105-001", "b1", "2026-11-05T03:00:00Z"), // already new — untouched
        inv("c", "691101-01-001-5967", "b2", "2026-11-01T01:00:00Z", "691101-01-001-5967"),
        inv("d", null, "b1", "2026-11-05T04:00:00Z"),
      ],
      creditNotes: [{ id: "cn", number: "CN-691101-01-001-0001", branchId: "b2", createdAt: "2026-11-01T05:00:00Z" }],
    })
    const num = Object.fromEntries(s.invoices.map((i) => [i.id, i.number]))
    expect(num).toEqual({ a: "INV-LIS-TL-691105-002", b: "INV-LIS-TL-691105-003", n: "INV-LIS-TL-691105-001", c: "INV-NAS-BN-691101-001", d: null })
    expect(s.invoices.find((i) => i.id === "a")!.receiptNumber).toBe("RC-LIS-TL-691105-002")
    expect(s.invoices.find((i) => i.id === "c")!.receiptNumber).toBe("RC-NAS-BN-691101-001")
    expect(s.creditNotes[0].number).toBe("CN-NAS-BN-691101-001")
    // running it again changes nothing
    expect(renumberDocuments(s).invoices.map((i) => i.number)).toEqual(s.invoices.map((i) => i.number))
  })
})

describe("PromptPay payment QR (owner 2026-11-05)", () => {
  it("CRC-16/CCITT-FALSE matches the standard check value", () => {
    expect(Doc.crc16("123456789")).toBe("29B1")
  })
  it("the ID kind: phone 10 digits · tax ID 13 · e-wallet 15 · else nothing", () => {
    expect(Doc.promptPayKind("081-234-5678")).toBe("phone")
    expect(Doc.promptPayKind("0205557003965")).toBe("tax")
    expect(Doc.promptPayKind("004999000000000")).toBe("wallet")
    expect(Doc.promptPayKind("12345")).toBeNull()
    expect(Doc.promptPayPayload("12345", 100)).toBeNull()
  })
  it("a phone payload with an amount: dynamic QR, 66 country form, amount, THB, valid checksum", () => {
    const p = Doc.promptPayPayload("0812345678", 1020)!
    expect(p.startsWith("000201010212")).toBe(true)
    expect(p).toContain("0016A000000677010111")
    expect(p).toContain("01130066812345678")
    expect(p).toContain("5802TH5303764")
    expect(p).toContain("54071020.00")
    expect(p.slice(-4)).toBe(Doc.crc16(p.slice(0, -4)))
    expect(Doc.promptPayPayload("0812345678", 0)!.startsWith("000201010211")).toBe(true) // no amount = static
  })
})

describe("signature name (owner 2026-11-05)", () => {
  const staff = [{ id: "a", name: "สมชาย ใจดี", nameEn: "Somchai Jaidee" }, { id: "b", name: "สมหญิง รักเรียน", nameEn: undefined }]
  it("always English: the English name, else the Thai name romanized", () => {
    expect(Doc.signatureName("a", staff)).toBe("Somchai Jaidee")
    expect(/[ก-๙]/.test(Doc.signatureName("b", staff))).toBe(false)
    expect(Doc.signatureName("b", staff).length).toBeGreaterThan(3)
    expect(Doc.signatureName("zzz", staff)).toBe("")
  })
})

describe("holidays per brand + years (owner 2026-11-09)", () => {
  // b1 = Liclass, b2 = NockAcademy
  const brands = () => setBranchBrands([{ id: "b1", brand: "liclass" }, { id: "b2", brand: "nockacademy" }])
  const liclassOnly: Holiday = { id: "h_l", branchId: null, date: "2026-11-16", name: "Liclass closed", category: "company", brand: "liclass" }
  const both: Holiday = { id: "h_b", branchId: null, date: "2026-12-31", name: "New Year's Eve", category: "traditional" }

  it("a brand's holiday closes only that brand's branches; with no brand it closes both", () => {
    brands()
    expect(closesBranch(liclassOnly, "b1")).toBe(true)
    expect(closesBranch(liclassOnly, "b2")).toBe(false)
    expect(closesBranch(both, "b1") && closesBranch(both, "b2")).toBe(true)
    expect(holidayForBrand(liclassOnly, "nockacademy")).toBe(false)
    setBranchBrands([])
  })

  it("its sessions are hit only at the brand's branches", () => {
    brands()
    const s = (branchId: string) => ({ id: branchId, branchId, date: "2026-11-16", cancelled: false }) as unknown as Session
    expect(holidayImpact("2026-11-16", null, [s("b1"), s("b2")], [], "liclass").map((x) => x.branchId)).toEqual(["b1"])
    setBranchBrands([])
  })

  it("INVOICE: a Liclass holiday on the start date moves a Liclass course's first class — a NockAcademy course still starts that day", () => {
    brands()
    const mon = (branchId: string) => quoteCourse({ course: monthPkg, klasses: [klass({ branchId, weekday: 1, startDate: "2026-11-09" })], startDate: "2026-11-16", periods: 1, holidays: [liclassOnly] })
    const lic = mon("b1"), noc = mon("b2")
    expect(lic.ok && noc.ok).toBe(true)
    if (!lic.ok || !noc.ok) return
    expect(lic.value.skipped).toContain("2026-11-16")
    expect(lic.value.sessions[0]).toBe("2026-11-23")
    expect(noc.value.sessions[0]).toBe("2026-11-16")
    setBranchBrands([])
  })

  it("an 'every year' default is the same day in the following years (29 Feb only when it exists)", () => {
    expect(sameDayInYears("2026-12-31", [2027, 2028])).toEqual(["2027-12-31", "2028-12-31"])
    expect(sameDayInYears("2028-02-29", [2029, 2030, 2032])).toEqual(["2032-02-29"])
  })

  it("a series is kept laid out to the horizon without doubling rows, and each year starts closed everywhere", () => {
    const rows: Holiday[] = [
      { id: "a", branchId: null, date: "2026-08-12", name: "Mother's Day", category: "traditional", seriesId: "s1", openBranchIds: ["b2"] },
      { id: "b", branchId: null, date: "2027-08-12", name: "Mother's Day", category: "traditional", seriesId: "s1" },
      { id: "c", branchId: null, date: "2026-11-16", name: "one-off", category: "company" },
    ]
    const add = missingSeriesRows(rows, 2029)
    expect(add.map((h) => h.date)).toEqual(["2028-08-12", "2029-08-12"])
    expect(add.every((h) => h.seriesId === "s1" && !h.openBranchIds)).toBe(true)
    expect(missingSeriesRows([...rows, ...add.map((h, i) => ({ ...h, id: `n${i}` }))], 2029)).toEqual([])
  })

  it("brand can only be set on a company-wide holiday", () => {
    expect(validateHoliday({ name: "x", date: "2026-11-16", branchId: "b1", category: "branch", brand: "liclass" })).toMatch(/แบรนด์/)
    expect(validateHoliday({ name: "x", date: "2026-11-16", branchId: null, category: "company", brand: "liclass" })).toBeNull()
  })

  it("the Thai mockup is 13 holidays a year (11 on a fixed date + 2 moving Buddhist days)", () => {
    expect(THAI_HOLIDAYS_FIXED).toHaveLength(11)
    expect(THAI_HOLIDAYS_MOVING.filter(([, d]) => d.startsWith("2026"))).toHaveLength(2)
    expect(THAI_HOLIDAYS_MOVING.filter(([, d]) => d.startsWith("2027"))).toHaveLength(2)
    expect(new Set(THAI_HOLIDAYS_FIXED.map(([, md]) => md)).size).toBe(11)
  })
})

describe("composeAddress (address parts → one line)", () => {
  it("joins the address line and the area", () => {
    expect(composeAddress({ line: "12/3 หมู่บ้านพฤกษา ซอย 2 ถนน พระราม 9", area: "แขวงบางกะปิ เขตห้วยขวาง" })).toBe("12/3 หมู่บ้านพฤกษา ซอย 2 ถนน พระราม 9 แขวงบางกะปิ เขตห้วยขวาง")
  })
  it("empty / missing parts give an empty line", () => {
    expect(composeAddress(undefined)).toBe("")
    expect(composeAddress({ line: "  ", area: "" })).toBe("")
  })
})

describe("Accounting outstanding (owner 2026-11-15)", () => {
  const pay = (at: string, confirmed: boolean) => [{ id: "p", amount: 1000, method: "transfer" as const, reference: "", recordedBy: "a", recordedAt: `${at}T09:00:00Z`, ...(confirmed ? { confirmedBy: "m" } : {}) }]
  const inv = (id: string, status: Invoice["status"], createdAt: string, payments: Invoice["payments"] = []): Invoice => ({ id, branchId: "b1", studentId: "s1", number: `N-${id}`, lines: [], bus: [], bookFee: 1000, advance: [], concession: null, noteToParent: "", status, pdf: "ready", createdBy: "adm", createdAt: `${createdAt}T08:00:00Z`, payments })
  it("lists unpaid invoices made in the range and money in but unconfirmed; paid + void are not outstanding", () => {
    const r = Doc.accountingOutstanding([
      inv("a", "sent", "2026-11-03"), inv("b", "draft", "2026-11-10"), inv("c", "paid", "2026-11-04", pay("2026-11-05", true)),
      inv("d", "void", "2026-11-06"), inv("e", "sent", "2026-10-20", pay("2026-11-07", false)), inv("f", "sent", "2026-10-20"),
    ], "2026-11-01", "2026-11-30")
    expect(r.map((x) => [x.inv.id, x.reason])).toEqual([["e", "unconfirmed"], ["a", "sent"], ["b", "draft"]])
  })
})

describe("agoLabel (Noti time, owner 2026-11-16)", () => {
  const now = new Date(2026, 10, 16, 18, 0, 0).getTime()
  const ago = (min: number) => agoLabel(now - min * 60_000, now)
  it("minutes under an hour, then the clock time up to 24 h", () => {
    expect(ago(0)).toMatchObject({ kind: "now" })
    expect(ago(12)).toMatchObject({ kind: "minutes", n: 12 })
    expect(ago(59)).toMatchObject({ kind: "minutes", n: 59 })
    expect(ago(60)).toMatchObject({ kind: "clock", clock: "17:00" })
    expect(ago(600)).toMatchObject({ kind: "clock", clock: "08:00" }) // the old "600 นาที"
    expect(ago(24 * 60 - 1)).toMatchObject({ kind: "clock" })
  })
  it("beyond 24 h: yesterday · N days · N months · N years", () => {
    expect(ago(24 * 60)).toMatchObject({ kind: "yesterday" })
    expect(ago(47 * 60)).toMatchObject({ kind: "yesterday" })
    expect(ago(3 * 24 * 60)).toMatchObject({ kind: "days", n: 3 })
    expect(ago(29 * 24 * 60)).toMatchObject({ kind: "days", n: 29 })
    expect(ago(30 * 24 * 60)).toMatchObject({ kind: "months", n: 1 })
    expect(ago(364 * 24 * 60)).toMatchObject({ kind: "months", n: 12 })
    expect(ago(365 * 24 * 60)).toMatchObject({ kind: "years", n: 1 })
  })
})

describe("start over as a new parent (owner 2026-11-18)", () => {
  const fam = (id: string, lineUserId?: string) => ({ id, name: id, lineUserId, parents: [] }) as unknown as Family
  const conv = (id: string) => ({ id, name: id, familyId: null, leadId: null }) as unknown as Conversation
  it("only the family carrying that LINE account loses it; its chat is dropped so the server hands it back as a Visitor", () => {
    const old = { families: [fam("a", "U1"), fam("b", "U2")], conversations: [conv("line_U1"), conv("line_U2")] }
    const r = withoutLineLink(old, "U1")
    expect(r.families.map((f) => f.lineUserId)).toEqual([undefined, "U2"])
    expect(r.conversations.map((c) => c.id)).toEqual(["line_U2"])
  })
  it("after the reseed the family is the sample one again and only the other link is kept", () => {
    const fresh = { families: [fam("a"), fam("b")], conversations: [] as Conversation[] }
    const out = keepLineLinks(withoutLineLink({ families: [fam("a", "U1"), fam("b", "U2")], conversations: [conv("line_U1"), conv("line_U2")] }, "U1"), fresh)
    expect(out.families.find((f) => f.id === "a")?.lineUserId).toBeUndefined()
    expect(out.families.find((f) => f.id === "b")?.lineUserId).toBe("U2")
  })
})

describe("Trial: several subjects the same day, never the same time (owner 2026-11-18)", () => {
  const slot = (date: string, start: string, minutes = 60) => ({ date, start, minutes })
  it("a slot clashes only with another subject's overlapping slot on the same date", () => {
    const chosen = { math: slot("2026-11-19", "10:00"), eng: slot("2026-11-19", "13:00") }
    expect(slotClashes(slot("2026-11-19", "10:00"), chosen, "sci")).toBe(true) // same time as math
    expect(slotClashes(slot("2026-11-19", "10:30"), chosen, "sci")).toBe(true) // overlaps math (10:00–11:00)
    expect(slotClashes(slot("2026-11-19", "11:00"), chosen, "sci")).toBe(false) // right after math: same day is fine
    expect(slotClashes(slot("2026-11-20", "10:00"), chosen, "sci")).toBe(false) // another day
    expect(slotClashes(slot("2026-11-19", "10:00"), chosen, "math")).toBe(false) // re-picking the same subject
  })
  it("picksClash finds any overlapping pair", () => {
    expect(picksClash({ a: slot("2026-11-19", "10:00"), b: slot("2026-11-19", "11:00") })).toBe(false)
    expect(picksClash({ a: slot("2026-11-19", "10:00"), b: slot("2026-11-19", "10:00") })).toBe(true)
  })
})

describe("address from the map pin (owner 2026-11-18)", () => {
  it("maps a Thai Nominatim answer onto the form's address fields", () => {
    expect(addressFromNominatim({ address: { house_number: "111/111", road: "ซอยทองหล่อ 10", suburb: "คลองตันเหนือ", city_district: "วัฒนา", state: "กรุงเทพมหานคร", postcode: "10110" } }))
      .toEqual({ province: "กรุงเทพมหานคร", postcode: "10110", line: "111/111 ซอยทองหล่อ 10", area: "คลองตันเหนือ วัฒนา", district: "วัฒนา", subdistrict: "คลองตันเหนือ" })
  })
  it("gives nothing when OSM knows nothing, and keeps what it does know", () => {
    expect(addressFromNominatim({})).toBeNull()
    expect(addressFromNominatim({ address: { state: "ชลบุรี", postcode: "20110" } })).toEqual({ province: "ชลบุรี", postcode: "20110", line: "", area: "", district: "", subdistrict: "" })
  })
})

describe("the grade the admin set reaches the parent's form (owner 2026-11-18)", () => {
  it("a lead with no student yet still hands its grade to the first child", () => {
    const lead = { name: "สมชาย", phone: "", lineId: "", childGrade: "ป.5", subject: "คณิต", source: "line" as const }
    expect(buildFormPrefill({ lead, students: [], assessments: [] }).childGrade).toBe("ป.5")
    expect(buildFormPrefill({ lead: { ...lead, childGrade: "" }, students: [], assessments: [] }).childGrade).toBeUndefined()
  })
})

describe("editing a Test with several subjects asks first (owner 2026-11-18)", () => {
  it("asks for a Test with 2+ subjects, never for one subject or a Trial", () => {
    expect(canEditTogether("test", [1, 2])).toBe(true)
    expect(canEditTogether("test", [1])).toBe(false)
    expect(canEditTogether("trial", [1, 2])).toBe(false) // Trial subjects can never share a time
  })
})

describe("a form comes back for a chat with no Lead (owner 2026-11-18)", () => {
  const sub = {
    primaryLeadId: "ld_new", branchId: "br1", studentGrade: "ป.5", lineUserId: "U1", acquisitions: ["walkin" as const],
    parents: [{ name: "คุณแม่", phone: "0811111111", primary: false }, { name: "จอร์จ จอจี้", phone: "0899999999", lineId: "george", primary: true }],
    picks: [{ chosenSubject: "คณิต", chosenSlot: { date: "2026-11-19", start: "09:00" } }, { chosenSubject: "อังกฤษ", chosenSlot: { date: "2026-11-19", start: "09:00" } }],
  } as unknown as Parameters<typeof leadFromSubmission>[0]
  it("the Lead is made from the answers and takes the form's own lead id", () => {
    const l = leadFromSubmission(sub, { nowIso: "2026-11-18T03:00:00Z", assigneeId: "u1" })
    expect(l).toMatchObject({ id: "ld_new", branchId: "br1", name: "จอร์จ จอจี้", phone: "0899999999", lineId: "george", lineUserId: "U1", childGrade: "ป.5", subject: "คณิต", subjects: ["คณิต", "อังกฤษ"], source: "walkin", stage: "new", assigneeId: "u1" })
  })
  it("falls back to the first parent, and to LINE as the source", () => {
    const l = leadFromSubmission({ ...sub, parents: [{ name: "คุณแม่", phone: "0811111111" }] as never, acquisitions: undefined }, { nowIso: "x", assigneeId: null })
    expect(l).toMatchObject({ name: "คุณแม่", source: "line", assigneeId: null })
  })
})

describe("test/trial session panel", () => {
  const a = (sessionId: string, studentId: string) => ({ sessionId, studentId }) as never
  it("is a test/trial session only when every student has an assessment", () => {
    expect(isAssessmentSession("s1", ["a"], [a("s1", "a")])).toBe(true)
    expect(isAssessmentSession("s1", ["a", "b"], [a("s1", "a")])).toBe(false)
    expect(isAssessmentSession("s1", ["a"], [a("s2", "a")])).toBe(false)
    expect(isAssessmentSession("s1", [], [])).toBe(false)
  })
})

describe("every parent notice is ONE language per brand (owner 2026-11-19)", () => {
  it("Liclass notices are Japanese only, NockAcademy notices Thai only — no second language, no divider", () => {
    const thai = /[฀-฾เ-๿]/
    const li = formLinkMessage("liclass", "trial", ["คณิต"], "https://x"), na = formLinkMessage("nockacademy", "trial", ["คณิต"], "https://x")
    expect(li).toMatch(/[぀-ヿ]/); expect(li).not.toMatch(thai); expect(li).not.toContain("———")
    expect(na).toMatch(thai); expect(na).not.toMatch(/[぀-ヿ]/); expect(na).not.toContain("———")
  })
})

describe("Referral (owner 2026-11-19)", () => {
  const fam = (id: string, name: string, parent: string): Family => ({ id, name, parents: [{ name: parent, phone: "0811111111", primary: true, lineLinked: false }] } as Family)
  const stuOf = (id: string, familyId: string, nick: string): Student => ({ id, familyId, branchId: "b1", name: nick, nickname: nick, grade: "ป.5", usesBus: false, createdAt: "", createdBranchId: "b1" } as Student)
  it("suggests the family from a half-remembered parent or student name, best first", () => {
    const fams = [fam("f1", "ครอบครัวสุขใจ", "สมชาย สุขใจ"), fam("f2", "ครอบครัวใจดี", "มานี ใจดี")]
    const stus = [stuOf("s1", "f1", "ภูมิ"), stuOf("s2", "f2", "ใบเตย")]
    expect(suggestReferrers("ใบเตย", fams, stus).map((x) => x.family.id)).toEqual(["f2"])
    expect(suggestReferrers("คุณสมชาย", fams, stus)[0].family.id).toBe("f1")
    expect(suggestReferrers("", fams, stus)).toEqual([])
    expect(suggestReferrers("ภูมิ", fams, stus, "f1")).toEqual([]) // never the family itself
  })
  it("1 point is shared equally by the referrer's teachers, each counted once, and paid only once per family", () => {
    const fams = [{ ...fam("f1", "A", "a"), }, { ...fam("f2", "B", "b"), referredByFamilyId: "f1" }]
    const stus = [stuOf("s1", "f1", "x"), stuOf("s3", "f1", "y")]
    const ks = [{ id: "k1", teacherId: "t1", coTeacherIds: ["t2"], studentIds: ["s1"] }, { id: "k2", teacherId: "t3", coTeacherIds: [], studentIds: ["s3"] }, { id: "k3", teacherId: "t1", coTeacherIds: [], studentIds: ["s3"] }] as unknown as Klass[]
    const a = awardFor("f2", fams, stus, ks, [], "ra1", "2026-11-19")!
    expect(a.teacherIds.sort()).toEqual(["t1", "t2", "t3"])
    expect(a.share).toBeCloseTo(1 / 3)
    expect(awardFor("f2", fams, stus, ks, [a], "ra2", "x")).toBeNull()
    expect(pointsByTeacher([a]).get("t1")).toBeCloseTo(1 / 3)
  })
})

describe("Attendance opens on มา (owner 2026-11-19)", () => {
  const se = { id: "s1", date: "2026-11-10", start: "10:00", minutes: 60, studentIds: ["a", "b", "c"], cancelled: false } as unknown as Session
  const now = new Date("2026-11-10T12:00:00")
  it("defaults to มา only for a student nobody has marked, who is not on a long leave", () => {
    const att = [{ sessionId: "s1", studentId: "b", status: "leave" }] as Attendance[]
    const leaves = [{ studentId: "c", from: "2026-11-01", to: "2026-11-30", reason: "x" }] as unknown as StudentLeave[]
    expect(isDefaultPresent(se, "a", att, leaves, now)).toBe(true)
    expect(isDefaultPresent(se, "b", att, leaves, now)).toBe(false) // already marked leave — untouched
    expect(isDefaultPresent(se, "c", att, leaves, now)).toBe(false) // long leave
    expect(isDefaultPresent({ ...se, cancelled: true }, "a", att, leaves, now)).toBe(false)
  })
})

describe("Manager / Area Manager work like an Admin and more (owner 2026-11-19)", () => {
  it("every permission an Admin has, a Manager and an Area Manager have — plus sending the accounting files; Admin still cannot", () => {
    for (const p of ROLE_PERMISSIONS.admin) { expect(ROLE_PERMISSIONS.manager).toContain(p); expect(ROLE_PERMISSIONS.area_manager).toContain(p) }
    expect(ROLE_PERMISSIONS.manager).toContain("billing.export"); expect(ROLE_PERMISSIONS.area_manager).toContain("billing.export")
    expect(ROLE_PERMISSIONS.admin).not.toContain("billing.export")
    expect(ROLE_PERMISSIONS.manager).not.toContain("settings.manage")
  })
})

describe("Transfer a teacher (owner 2026-11-19)", () => {
  const se = (id: string, teacherId: string, date: string, start: string) => ({ id, teacherId, coTeacherIds: [], date, start, minutes: 60, cancelled: false, studentIds: [] }) as unknown as Session
  it("a clash with the receiving teacher is reported (a warning, not a block); the past is never counted", () => {
    const ss = [se("a1", "A", "2026-11-20", "10:00"), se("a2", "A", "2026-11-21", "10:00"), se("a0", "A", "2026-11-01", "10:00"), se("b1", "B", "2026-11-20", "10:30"), se("b2", "B", "2026-11-21", "12:00")]
    expect(transferConflicts("A", "B", ss, "2026-11-10").map((x) => x.id)).toEqual(["a1"])
    expect(transferConflicts("A", "B", ss, "2026-11-21").map((x) => x.id)).toEqual([])
  })
})

describe("Yearly grade rollover (owner 2026-11-19)", () => {
  const st = (id: string, grade: string, extra: Partial<Student> = {}) => ({ id, branchId: "b1", name: id, nickname: id, grade, usesBus: false, createdAt: "", createdBranchId: "b1", ...extra }) as Student
  it("each grade moves up one; อ.3 → ป.1, ป.6 → ม.1, ม.6 graduates, unknown grades stay", () => {
    expect(nextGrade("ป.5")).toBe("ป.6"); expect(nextGrade("อ.3")).toBe("ป.1"); expect(nextGrade("ป.6")).toBe("ม.1")
    expect(nextGrade("ม.6")).toBe("graduated"); expect(nextGrade("พิเศษ")).toBeNull()
  })
  it("the reminder starts 7 days before and stays until this year's change is done", () => {
    expect(rolloverState("2026-03-24", undefined, "nockacademy", "b1", [])).toEqual({ kind: "none" })
    expect(rolloverState("2026-03-25", undefined, "nockacademy", "b1", [])).toMatchObject({ kind: "upcoming", daysLeft: 7 })
    expect(rolloverState("2026-04-01", undefined, "nockacademy", "b1", [])).toMatchObject({ kind: "due" })
    expect(rolloverState("2026-04-20", undefined, "nockacademy", "b1", [])).toMatchObject({ kind: "due" })
    expect(rolloverState("2026-04-20", undefined, "nockacademy", "b1", [{ id: "r", branchId: "b1", year: 2026, at: "", by: "x", moved: 1, graduated: 0 }])).toEqual({ kind: "none" })
    expect(rolloverState("2026-04-20", undefined, "nockacademy", "b2", [{ id: "r", branchId: "b1", year: 2026, at: "", by: "x", moved: 1, graduated: 0 }])).toMatchObject({ kind: "due" }) // another branch is not done
  })
  it("the Director's date per business type wins", () => {
    expect(rolloverDate({ liclass: { month: 5, day: 16 } }, "liclass", 2026)).toBe("2026-05-16")
    expect(rolloverDate({ liclass: { month: 5, day: 16 } }, "nockacademy", 2026)).toBe("2026-04-01")
  })
  it("applying moves everyone one grade, graduates ม.6, skips the excluded / archived / already graduated, and only this branch", () => {
    const ss = [st("a", "ป.5"), st("b", "ม.6"), st("c", "ป.2"), st("d", "ป.3", { graduatedAt: "2025-04-01" }), st("e", "ป.4", { branchId: "b2" })]
    const r = applyRollover(ss, "b1", "2026-04-01", new Set(["c"]))
    expect(r.students.map((x) => x.grade)).toEqual(["ป.6", "ม.6", "ป.2", "ป.3", "ป.4"])
    expect(r.students[1].graduatedAt).toBe("2026-04-01")
    expect(r.moved).toBe(1); expect(r.graduated).toBe(1)
  })
})

describe("Liclass names: surname first (owner 2026-11-19)", () => {
  it("a Liclass name is written and read surname-first; others stay given-name-first", () => {
    expect(splitName("Sato Taro", true)).toEqual({ last: "Sato", first: "Taro" })
    expect(joinName({ first: "Taro", last: "Sato", sf: true })).toBe("Sato Taro")
    expect(splitName("สมชาย ใจดี")).toEqual({ first: "สมชาย", last: "ใจดี" })
    expect(joinName({ first: "สมชาย", last: "ใจดี" })).toBe("สมชาย ใจดี")
    expect(splitName("Sato", true)).toEqual({ first: "Sato", last: "" })
  })
})

describe("Catalog interests on a Lead", () => {
  const lookup = { classes: [{ id: "k1", grades: ["ป.5"], courseId: "c1" }], courses: [{ id: "c1", name: "คณิต ป.5 รายเดือน", grades: ["ป.5"] }] }
  const msg = (id: string, at: string, meta: object) => ({ id, at, meta: { formKind: "catalog_request", subjects: ["คณิต"], ...meta } })
  it("keeps grade · subject · course, newest first; the same class tapped again is one line; Trial wins", () => {
    const r = catalogInterests([
      msg("m1", "2026-11-19T10:00:00Z", { action: "interest", classId: "k1", courseId: "c1", className: "คณิต ป.5 (ส.)", when: "ทุก ส. 13:00–14:00" }),
      msg("m2", "2026-11-19T11:00:00Z", { action: "trial", classId: "k1", courseId: "c1", className: "คณิต ป.5 (ส.)", when: "ทุก ส. 13:00–14:00" }),
      msg("m3", "2026-11-19T12:00:00Z", { action: "interest", classId: "", courseId: "c2", className: "วิทย์ ม.ต้น", subjects: ["วิทย์"], grades: ["ม.1"], when: "ยังไม่มีรอบเรียน" }),
      { id: "x", at: "2026-11-19T09:00:00Z" },
    ], lookup)
    // a class line is id'd "<message>:<class>" — one message can carry several classes (owner 2026-12-08)
    expect(r.map((x) => x.id)).toEqual(["m3", "m2:k1"])
    expect(r[1]).toMatchObject({ action: "trial", grades: ["ป.5"], course: "คณิต ป.5 รายเดือน", className: "คณิต ป.5 (ส.)" })
    expect(r[0]).toMatchObject({ grades: ["ม.1"], className: "", subjects: ["วิทย์"] })
  })
})

describe("form field problems are named (owner 2026-11-20)", () => {
  it("a phone says why it is not valid: empty · stray characters · too many / too few digits · not starting with 0", () => {
    expect(phoneIssue("")).toBe("empty")
    expect(phoneIssue("08x-123")).toBe("chars")
    expect(phoneIssue("08123456789")).toBe("long")       // 11 digits
    expect(phoneIssue("081234")).toBe("short")
    expect(phoneIssue("8123456789")).toBe("zero")         // 10 digits, no leading 0
    expect(phoneIssue("081-234-5678")).toBeNull()
    expect(phoneIssue("021234567")).toBeNull()            // landline, 9 digits
  })
  it("an email must look like one", () => {
    expect(validEmail("name@example.com")).toBe(true)
    expect(validEmail("name@example")).toBe(false)
    expect(validEmail("name example.com")).toBe(false)
  })
})

describe("invoice starts with the courses the family was interested in", () => {
  const base = { childGrade: "ป.5", subject: "", subjects: [] as string[], childGrades: undefined, childCount: undefined }
  const lead = { ...base, interestCourseIds: ["c1", "c2"], kids: [
    { id: "k1", name: "Dai", grade: "ป.5", subjects: [], courseIds: ["c1"], note: "" },
    { id: "k2", name: "Mint", grade: "ป.2", subjects: [], courseIds: ["c2"], note: "" },
  ] }
  it("picks the matching child's courses", () => { expect(interestCourseIdsFor(lead, { nickname: "mint" })).toEqual(["c2"]) })
  it("no match with several kids → all of them", () => { expect(interestCourseIdsFor(lead, { nickname: "Zed" })).toEqual(["c1", "c2"]) })
})

describe("course summary before the PDF", () => {
  const base = { id: "i", branchId: "b1", studentId: "a", number: null, lines: [{ id: "l", courseId: "c1", classIds: ["k1"], startDate: "2026-12-01", periods: 4 }], bus: [], bookFee: 0, advance: [], concession: null, noteToParent: "", status: "draft", pdf: "none", createdBy: "adm", createdAt: "", payments: [] } as unknown as Invoice
  const totals = { total: 4600 } as unknown as ReturnType<typeof invoiceTotals>
  it("never sent → none", () => { expect(Pay.agreementState(base, totals)).toBe("none") })
  it("sent, then confirmed", () => {
    const hash = Pay.agreementHash(base, totals)
    const sent = { ...base, agreement: { sentAt: "t", sentBy: "adm", hash } }
    expect(Pay.agreementState(sent, totals)).toBe("sent")
    expect(Pay.agreementState({ ...sent, agreement: { ...sent.agreement, confirmedAt: "t2", confirmedBy: "adm" } }, totals)).toBe("confirmed")
  })
  it("editing the draft after it was confirmed makes the summary stale", () => {
    const hash = Pay.agreementHash(base, totals)
    const confirmed = { ...base, agreement: { sentAt: "t", sentBy: "adm", hash, confirmedAt: "t2", confirmedBy: "adm" } }
    expect(Pay.agreementState({ ...confirmed, lines: [{ ...confirmed.lines[0], startDate: "2026-12-08" }] }, totals)).toBe("stale")
    expect(Pay.agreementState(confirmed, { total: 5000 } as unknown as typeof totals)).toBe("stale")
  })
  it("class order does not matter", () => {
    const a = { ...base, lines: [{ ...base.lines[0], classIds: ["k1", "k2"] }] }
    const b = { ...base, lines: [{ ...base.lines[0], classIds: ["k2", "k1"] }] }
    expect(Pay.agreementHash(a, totals)).toBe(Pay.agreementHash(b, totals))
  })
})

describe("leadToCustomer (owner 2026-11-20)", () => {
  const fam = { lineUserId: "U1", parents: [{ name: "แม่", phone: "080-555-0100", lineLinked: false, primary: true }] }
  const lead = (createdAt: string, extra: Partial<Lead> = {}) => ({ createdAt, lineUserId: undefined, phone: "", convertedStudentId: null, trialStudentId: null, ...extra })
  it("counts days from the earliest matching lead to the first paid money", () => {
    const r = People.leadToCustomer(fam, [{ id: "s1" }], [lead("2026-10-01T09:00:00Z", { phone: "0805550100" }), lead("2026-10-10T09:00:00Z", { lineUserId: "U1" })],
      [{ studentId: "s1", status: "paid", payments: [{ paidOn: "2026-10-15", recordedAt: "2026-10-16T00:00:00Z" }] }], [{ studentId: "s1", from: "2026-10-20" }])
    expect(r).toEqual({ leadSince: "2026-10-01", customerSince: "2026-10-15", days: 14 })
  })
  it("no matching lead or no money yet = no day count", () => {
    expect(People.leadToCustomer(fam, [{ id: "s1" }], [], [], []).days).toBeNull()
    expect(People.leadToCustomer(fam, [{ id: "s1" }], [lead("2026-10-01T00:00:00Z", { lineUserId: "U1" })], [], []).customerSince).toBeNull()
  })
})

describe("one family, several LINE accounts (owner 2026-11-20)", () => {
  const fam = { lineUserId: "U1", parents: [
    { name: "พ่อ", phone: "", lineLinked: true, primary: true },
    { name: "แม่", phone: "", lineLinked: true, primary: false, lineUserId: "U2" },
    { name: "ป้า", phone: "", lineLinked: false, primary: false },
  ] }
  it("lists every account once", () => expect(People.lineAccountsOf({ ...fam, parents: [...fam.parents, { name: "ลุง", phone: "", lineLinked: true, primary: false, lineUserId: "U1" }] })).toEqual(["U1", "U2"]))
  it("finds the guardian an account belongs to — the first-linked account is the main guardian", () => {
    expect(People.parentIndexOfAccount(fam, "U1")).toBe(0)
    expect(People.parentIndexOfAccount(fam, "U2")).toBe(1)
    expect(People.parentIndexOfAccount(fam, "U9")).toBe(-1)
  })
})

describe("main LINE contact (owner 2026-11-20)", () => {
  const P = (name: string, extra: object = {}) => ({ name, phone: "", lineLinked: true, primary: false, ...extra })
  it("is the primary guardian's own account", () => {
    expect(People.mainLineAccount({ lineUserId: "U3", parents: [P("พ่อ", { primary: true, lineUserId: "U1" }), P("แม่", { lineUserId: "U2" }), P("ป้า", { lineUserId: "U3" })] })).toBe("U1")
  })
  it("falls back to the account the family was linked through", () => {
    expect(People.mainLineAccount({ lineUserId: "U9", parents: [P("พ่อ", { primary: true, lineLinked: false }), P("แม่", { lineUserId: "U2" })] })).toBe("U9")
    expect(People.mainLineAccount({ parents: [P("พ่อ", { primary: true, lineLinked: false })] })).toBeUndefined()
  })
  it("the account the family was linked through is the main guardian's when no guardian carries it", () => {
    expect(People.mainLineAccount({ lineUserId: "U1", parents: [P("พ่อ", { primary: true }), P("แม่", { lineUserId: "U2" })] })).toBe("U1")
  })
})


describe("Summary recipients (owner 2026-11-20)", () => {
  const P = (name: string, extra: object = {}) => ({ name, phone: "", lineLinked: false, primary: false, ...extra })
  const fam = { lineUserId: "U1", parents: [P("พ่อ", { primary: true, lineLinked: true }), P("แม่", { lineLinked: true, lineUserId: "U2" }), P("ป้า")] }
  it("every guardian with a LINE account receives it by default", () => expect(People.summaryAccountsOf(fam)).toEqual(["U1", "U2"]))
  it("an un-ticked guardian is left out; one without LINE can never receive", () => {
    expect(People.summaryAccountsOf({ ...fam, parents: fam.parents.map((p) => (p.name === "แม่" ? { ...p, summaryViaLine: false } : p)) })).toEqual(["U1"])
    expect(People.parentHasLine(fam, 2)).toBe(false)
    expect(People.parentHasLine(fam, 1)).toBe(true)
  })
})

describe("familySnapshot (owner 2026-11-20)", () => {
  const today = "2026-11-20"
  const now = new Date("2026-11-20T08:00:00Z")
  const ent = (studentId: string, to: string): Entitlement => ({ id: `e_${studentId}`, studentId, courseId: "c", subjects: ["คณิต"], classIds: ["k1"], invoiceId: "inv", kind: "weeks", from: "2026-11-01", to, sessionsTotal: 8 }) as unknown as Entitlement
  const ses = (id: string, date: string, start: string, studentIds: string[]): Session => ({ id, classId: "k1", subject: "คณิต", subjects: ["คณิต"], date, start, minutes: 60, studentIds, cancelled: false, teacherIds: [] } as unknown as Session)
  const kids = [{ id: "a" }, { id: "b", exit: { status: "sent", lastDate: "2026-11-10", sentAt: "", sentBy: "" } }] as never
  it("finds the family's next session across the children, and flags renewal / exit", () => {
    const r = FamilyOv.familySnapshot({ kids, ents: [ent("a", "2026-12-30"), ent("b", "2026-11-26")], invoices: [], leaves: [],
      sessions: [ses("s2", "2026-11-27", "17:00", ["a"]), ses("s1", "2026-11-24", "16:00", ["b"])], attendance: [], classes: [{ id: "k1", minutes: 60, seats: [] }] as never, today, now, renewalDays: 7 })
    expect(r.next?.session.id).toBe("s1")
    expect(r.next?.studentId).toBe("b")
    expect(r.renewal).toEqual(["b"])
    expect(r.exiting).toEqual([{ studentId: "b", overdue: true }])
  })
  it("a family with nothing running has no next session and nothing left", () => {
    const r = FamilyOv.familySnapshot({ kids: [{ id: "a" }] as never, ents: [], invoices: [], leaves: [], sessions: [], attendance: [], classes: [], today, now, renewalDays: 7 })
    expect(r).toMatchObject({ next: null, sessionsLeft: 0, minutesLeft: 0, renewal: [], exiting: [], onLeave: [], creditCount: 0 })
  })
})

describe("mergeSameCourse (owner 2026-11-20)", () => {
  const e = (id: string, classId: string, extra: object = {}) => ({ id, studentId: "a", courseId: "co1", subjects: ["คณิต"], classIds: [classId], invoiceId: "i", kind: "subscription", from: "2026-11-02", to: "2026-12-07", sessionsTotal: 4, ...extra }) as unknown as Entitlement
  it("one course taken on two days is ONE package with both classes", () => {
    const r = FamilyOv.mergeSameCourse([e("e1", "cl_tue"), e("e2", "cl_fri")])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ id: "e1", classIds: ["cl_tue", "cl_fri"], sessionsTotal: 8 })
  })
  it("a different course or different dates stays separate", () => {
    expect(FamilyOv.mergeSameCourse([e("e1", "k1"), e("e2", "k2", { courseId: "co2" }), e("e3", "k3", { to: "2026-12-31" })])).toHaveLength(3)
  })
})


describe("Liclass brand switches (owner 2026-11-23, Shibasan)", () => {
  const ses = { id: "s1", branchId: "L", classId: "k", date: "2026-10-06", start: "09:00", minutes: 60, studentIds: ["a"], cancelled: false } as unknown as Session
  const att = [{ id: "x", sessionId: "s1", studentId: "a", status: "present" }] as unknown as Attendance[]
  it("a past session is done for every brand — summaries are optional (owner 2026-11-26)", () => {
    const now = new Date("2026-10-07T12:00:00")
    setBranchBrands([{ id: "L", brand: "liclass" }])
    expect(workState(ses, now, att, []).state).toBe("done")
    setBranchBrands([{ id: "L", brand: "nockacademy" }])
    expect(workState(ses, now, att, []).state).toBe("done")
    setBranchBrands([])
  })
  it("no leave quota: hour pack stretches for every leave, week / month pack never does", () => {
    const k = [{ id: "k", branchId: "L" }] as unknown as Klass[]
    const ent = { studentId: "a", classIds: ["k"], kind: "sessions", leaveQuota: 0, sessionsTotal: 8 } as unknown as Entitlement
    expect(Sch.brandHasLeaveQuota("liclass")).toBe(false)
    setBranchBrands([{ id: "L", brand: "liclass" }])
    expect(leaveUnlimited(ent, k)).toBe(true)
    setBranchBrands([{ id: "L", brand: "nockacademy" }])
    expect(leaveUnlimited(ent, k)).toBe(false)
    setBranchBrands([])
  })
})

describe("Receipt combine list (owner 2026-11-23)", () => {
  const items = (n: string) => [{ description: `${n} course`, qty: 1, unitPrice: 4500, amount: 4500 }, { description: `${n} bus`, qty: 6, unitPrice: 500, amount: 500 }, { description: `${n} book`, qty: 1, unitPrice: 300, amount: 300 }]
  it("merges chosen lines into one renamed line at the first line's place — the total is unchanged", () => {
    const parts = [{ invoiceId: "i1", items: items("A") }]
    const out = Doc.mergeReceiptItems(parts, [{ label: "Course + Bus", keys: ["i1#0", "i1#1"] }])
    expect(out.map((x) => [x.description, x.amount])).toEqual([["Course + Bus", 5000], ["A book", 300]])
    expect(out.reduce((a, x) => a + x.amount, 0)).toBe(5300)
  })
  it("a combined multi-month receipt can merge lines across invoices; a stale merge is ignored", () => {
    const parts = [{ invoiceId: "i1", items: items("A") }, { invoiceId: "i2", items: items("B") }]
    const out = Doc.mergeReceiptItems(parts, [{ label: "Both courses", keys: ["i1#0", "i2#0"] }, { label: "gone", keys: ["i9#0", "i9#1"] }])
    expect(out).toHaveLength(5)
    expect(out[0]).toMatchObject({ description: "Both courses", amount: 9000 })
    expect(out.reduce((a, x) => a + x.amount, 0)).toBe(10600)
  })
})

describe("Manager / Area Manager cover Admin (owner 2026-11-23, Shibasan)", () => {
  it("every permission an Admin has, a Manager and an Area Manager have too — they step in for the Admin", () => {
    for (const role of ["manager", "area_manager"] as const)
      expect(ROLE_PERMISSIONS.admin.filter((p) => !ROLE_PERMISSIONS[role].includes(p))).toEqual([])
  })
})

describe("School exam results (owner 2026-11-23, Shibasan)", () => {
  const res = (id: string, year: number, term: ExamTerm, scores: Record<string, { score: number; full: number }>) => ({ id, studentId: "s1", branchId: "b", year, term, scores, enteredBy: "u", updatedAt: "" }) as ExamResult
  it("default subjects: Thai for Nock Academy, Japanese for Liclass; a branch list overrides", () => {
    expect(ExamR.defaultExamSubjects("nockacademy")).toEqual(["คณิตพื้นฐาน", "คณิตเพิ่มเติม", "วิทย์พื้นฐาน", "วิทย์เพิ่มเติม", "อังกฤษพื้นฐาน", "อังกฤษเพิ่มเติม", "ภาษาไทย", "สังคม"])
    expect(ExamR.defaultExamSubjects("liclass")).toEqual(["คณิต", "อังกฤษ", "วิทย์", "สังคม", "ญี่ปุ่น"])
    expect(["คณิตเพิ่มเติม", "ภาษาไทย"].map(ExamR.isOptionalSubject)).toEqual([true, false])
    expect(ExamR.defaultExamSubjects("liclass").at(-1)).toBe("ญี่ปุ่น")
    expect(ExamR.examSubjectsOf({ brand: "liclass", examSubjects: ["คณิต", "ศิลปะ"] })).toEqual(["คณิต", "ศิลปะ"])
  })
  it("the Thai school year starts in May; a score is shown as a percentage", () => {
    expect(ExamR.academicYear("2026-11-23")).toBe(2026)
    expect(ExamR.academicYear("2027-02-10")).toBe(2026)
    expect(ExamR.academicYear("2026-05-01")).toBe(2026)
    expect(ExamR.pct({ score: 17, full: 20 })).toBe(85)
    expect(ExamR.validateScore({ score: 21, full: 20 })).toMatch(/ไม่เกิน/)
    expect(ExamR.validateScore({ score: 5, full: 0 })).toMatch(/มากกว่า 0/)
    expect(ExamR.validateScore({ score: 10, full: 20 })).toBeNull()
  })
  it("change vs the previous exam, per subject and overall — a student with fewer subjects still compares what both have", () => {
    const list = [
      res("a", 2026, "mid1", { คณิต: { score: 60, full: 100 }, อังกฤษ: { score: 70, full: 100 }, วิทย์: { score: 50, full: 100 } }),
      res("b", 2026, "final1", { คณิต: { score: 80, full: 100 }, อังกฤษ: { score: 70, full: 100 } }),
    ]
    expect(ExamR.examChange(list, "s1", "คณิต")).toBe(20)
    expect(ExamR.examChange(list, "s1", "อังกฤษ")).toBe(0)
    expect(ExamR.examChange(list, "s1", "วิทย์")).toBeNull() // newest exam has no science
    expect(ExamR.examChange(list, "s1")).toBe(10) // (80+70)/2 − (60+70)/2
    expect(ExamR.examChange([list[0]], "s1")).toBeNull()
    expect(ExamR.latestExam(list, "s1")?.id).toBe("b")
    expect(ExamR.examProgress(list, ["s1", "nobody"])).toMatchObject({ compared: 1, up: 1, avg: 10 })
  })
  it("a teacher records only for students in their own class; admin / manager for the whole branch", () => {
    const teacher = staff("t1", ["teacher"])
    const admin = staff("a1", ["admin"])
    const klass = [{ branchId: "b", studentIds: ["s1"], teacherId: "t1", coTeacherIds: [] }]
    expect(ExamR.canRecordExam(teacher, { id: "s1", branchId: "b" }, klass).ok).toBe(true)
    expect(ExamR.canRecordExam(teacher, { id: "s2", branchId: "b" }, klass).ok).toBe(false)
    expect(ExamR.canRecordExam(admin, { id: "s2", branchId: "b" }, klass).ok).toBe(true)
  })
})

describe("invoice: create → approve → issue Official number (owner 2026-11-24)", () => {
  const inv = (p: Partial<Invoice> = {}): Invoice => ({
    id: "i", branchId: "b1", studentId: "a", number: null, lines: [], bus: [], bookFee: 0, advance: [],
    concession: null, noteToParent: "x", status: "pending_approval", pdf: "none", createdBy: "adm", createdAt: "", payments: [], ...p,
  })
  it("a created invoice has no number and no PDF, yet can be approved by someone else", () => {
    expect(canApprove(inv({ createdBy: "t0" }), admin).ok).toBe(true)
    expect(canApprove(inv(), admin).ok).toBe(false) // creator: needs Force
    expect(canForceApprove(inv(), admin, "อยู่สาขาคนเดียว").ok).toBe(true)
  })
  it("the Official number is issued only after approval, once", () => {
    expect(Pay.canIssue(inv()).ok).toBe(false)
    expect(Pay.canIssue(inv({ status: "approved" })).ok).toBe(true)
    expect(Pay.canIssue(inv({ status: "approved", number: "INV-1" })).ok).toBe(false)
  })
  it("cannot be sent to the parent until it has a number", () => {
    expect(canSend(inv({ status: "approved" })).ok).toBe(false)
    expect(canSend(inv({ status: "approved", number: "INV-1" })).ok).toBe(true)
  })
})

describe("pay slip Ref ID (owner 2026-11-24)", () => {
  it("a transfer cannot be confirmed without the Ref ID from its slip; cash needs none", () => {
    const t = { recordedBy: "x", method: "transfer" as const, reference: "" }
    expect(Pay.paymentRefError(t)).toMatch(/Ref ID/)
    expect(Pay.paymentRefError({ ...t, reference: "  " })).toMatch(/Ref ID/)
    expect(Pay.paymentRefError({ ...t, reference: "014123456789" })).toBeNull()
    expect(Pay.paymentRefError({ ...t, method: "cash" })).toBeNull()
    expect(Pay.canConfirmPayment(t, director, "b1").ok).toBe(false)
    expect(Pay.canConfirmPayment({ ...t, reference: "014123456789" }, director, "b1").ok).toBe(true)
    // Force skips maker–checker, never the Ref ID
    expect(Pay.canForceConfirmPayment({ ...t, recordedBy: director.id }, director, "b1", "เหตุผล").ok).toBe(false)
  })
  it("one Ref ID belongs to one slip (same slip group excepted)", () => {
    const inv = (payments: { id: string; reference: string; groupId?: string }[], status: "paid" | "void" = "paid") => ({ status, payments: payments.map((p) => ({ method: "transfer" as const, ...p })) }) as never
    const list = [inv([{ id: "p1", reference: "AB 123", groupId: "g1" }]), inv([{ id: "p2", reference: "AB 123", groupId: "g1" }]), inv([{ id: "p3", reference: "ZZ9" }], "void")]
    expect(Pay.refInUse("ab123", list)).toBe(true) // spaces / case do not matter
    expect(Pay.refInUse("AB123", list, { groupId: "g1" })).toBe(false) // the same slip shared by siblings
    expect(Pay.refInUse("AB123", list, { paymentId: "p1" })).toBe(true) // p2 still holds it
    expect(Pay.refInUse("ZZ9", list)).toBe(false) // void invoices do not count
    expect(Pay.refInUse("", list)).toBe(false)
  })
})

describe("course summary — why it cannot be sent (owner 2026-11-24)", () => {
  const it0 = (o: { status?: string; lines?: number; klasses?: number; line?: boolean }) => ({
    inv: { status: o.status ?? "draft", lines: Array.from({ length: o.lines ?? 1 }) } as never,
    totals: { lines: Array.from({ length: o.lines ?? 1 }, () => ({ klasses: Array.from({ length: o.klasses ?? 1 }) })) } as never,
    student: { nickname: "ข้าวหอม" }, family: { parents: [{ lineLinked: o.line ?? true }] },
  })
  it("a ready draft with LINE can be sent; each missing piece gives its own reason", () => {
    expect(Pay.agreementBlockReason([it0({})])).toBeNull()
    expect(Pay.agreementBlockReason([it0({ status: "pending_approval" })])).toMatch(/ยังเป็นร่าง/)
    expect(Pay.agreementBlockReason([it0({ lines: 0 })])).toMatch(/ข้าวหอม ยังไม่มีคอร์ส/)
    expect(Pay.agreementBlockReason([it0({ klasses: 0 })])).toMatch(/ยังไม่เลือกคลาส/)
    expect(Pay.agreementBlockReason([it0({ line: false })])).toMatch(/ยังไม่เชื่อม LINE/)
    expect(Pay.agreementBlockReason([{ ...it0({}), family: null }])).toMatch(/ยังไม่ผูกครอบครัว/)
    // a set: one child without a course holds the whole set
    expect(Pay.agreementBlockReason([it0({}), it0({ lines: 0 })])).toMatch(/ยังไม่มีคอร์ส/)
  })
})

describe("delete and merge invoices without a running number (owner 2026-11-24)", () => {
  const inv = (status: string, number: string | null = null, payments: unknown[] = [], branchId = "b1") => ({ status, number, payments, branchId }) as never
  it("only an invoice with no running number can be deleted", () => {
    expect(Pay.canDeleteInvoice(inv("draft")).ok).toBe(true)
    expect(Pay.canDeleteInvoice(inv("pending_approval")).ok).toBe(true)
    expect(Pay.canDeleteInvoice(inv("approved")).ok).toBe(true) // approved, number not issued yet
    expect(Pay.canDeleteInvoice(inv("approved", "INV-1")).ok).toBe(false)
    expect(Pay.canDeleteInvoice(inv("sent", "INV-1")).ok).toBe(false)
    expect(Pay.canDeleteInvoice(inv("paid", "INV-1", [{}])).ok).toBe(false)
    expect(Pay.canDeleteInvoice(inv("void")).ok).toBe(false)
  })
  it("merge into a set: no running number anywhere, one family, one branch, at least two", () => {
    const fam = ["f1", "f1"]
    expect(Pay.canMergeInvoices([inv("draft"), inv("pending_approval")], [], fam).ok).toBe(true) // a draft and a created one can merge
    expect(Pay.canMergeInvoices([inv("draft")], [], ["f1"]).ok).toBe(false)
    expect(Pay.canMergeInvoices([inv("draft"), inv("approved", "INV-1")], [], fam).ok).toBe(false)
    expect(Pay.canMergeInvoices([inv("draft"), inv("draft")], [inv("sent", "INV-2")], fam).ok).toBe(false) // a numbered one already in the set blocks it
    expect(Pay.canMergeInvoices([inv("draft"), inv("draft")], [], ["f1", "f2"]).ok).toBe(false)
    expect(Pay.canMergeInvoices([inv("draft"), inv("draft", null, [], "b2")], [], fam).ok).toBe(false)
    expect(Pay.canMergeInvoices([inv("draft"), inv("draft")], [], ["f1", undefined]).ok).toBe(false) // a child with no family
  })
})

import { defaultExamPeriod } from "./exams"
describe("defaultExamPeriod (panels open on the newest exam)", () => {
  const r = (studentId: string, year: number, term: "mid1" | "final1" | "mid2" | "final2", scores: object = { คณิต: { score: 1, full: 2 } }) => ({ id: `${studentId}${year}${term}`, studentId, branchId: "b", year, term, scores, enteredBy: "u", enteredAt: "x" }) as never
  it("is the newest exam any of the students has", () => {
    expect(defaultExamPeriod([r("a", 2568, "mid1"), r("b", 2568, "final1"), r("a", 2567, "final2")], ["a", "b"], "2026-11-25")).toEqual({ year: 2568, term: "final1" })
  })
  it("ignores other students and exams with no scores", () => {
    expect(defaultExamPeriod([r("x", 2569, "mid1"), r("a", 2568, "mid2", {})], ["a"], "2026-11-25")).toEqual({ year: Exam_year("2026-11-25"), term: Exam_term("2026-11-25") })
  })
})
import { academicYear as Exam_year, currentTerm as Exam_term } from "./exams"

import { nextClassDates as nextClassDatesP, resolveEntitlements as resolveEntsP } from "./attendance"
describe("a package pushed out by a school pause never ends inside the special period", () => {
  // Summer: Wed 25 Nov – Sun 6 Dec 2026 · regular Wednesday class · the package ended Tue 1 Dec · one session (Wed 25 Nov) was stopped by the school
  const summer = { id: "p1", name: "Summer", from: "2026-11-25", to: "2026-12-06", active: true, priority: "mid", hours: {}, pauseCause: "school" }
  const branches = [{ id: "b1", specialPeriods: [summer] }] as never
  const klass = { id: "k1", weekday: 3 as const, branchId: "b1", periodId: undefined }
  it("nextClassDates skips the dates a predicate rules out", () => {
    expect(nextClassDatesP([klass], "2026-12-01", 1, [], () => false)).toEqual(["2026-12-02"])
    expect(nextClassDatesP([klass], "2026-12-01", 1, [], (d) => d <= "2026-12-06")).toEqual(["2026-12-09"])
  })
  it("resolveEntitlements ends the package after the period, not on Wed 2 Dec (a paused day)", () => {
    const e = { id: "e1", studentId: "s1", classIds: ["k1"], subjects: ["คณิต"], from: "2026-11-01", to: "2026-12-01" } as never
    const paused = { id: "se1", classId: "k1", date: "2026-11-25", subject: "คณิต", cancelled: true, pausedBy: "p1", pausedSchool: true, studentIds: ["s1"] } as never
    const [r] = resolveEntsP([e], [], { sessions: [paused], attendance: [], classes: [klass], holidays: [], branches })
    expect(r.to).toBe("2026-12-09")
    // without the branches (old behaviour) it would have landed on the paused Wed 2 Dec
    const [old] = resolveEntsP([e], [], { sessions: [paused], attendance: [], classes: [klass], holidays: [] })
    expect(old.to).toBe("2026-12-02")
  })
})

describe("Everyone is present unless set otherwise (owner 2026-11-26)", () => {
  const se = { id: "s1", date: "2026-11-10", start: "10:00", minutes: 60, studentIds: ["a", "b", "c", "d"], cancelled: false } as unknown as Session
  const att = [{ sessionId: "s1", studentId: "b", status: "leave" }] as Attendance[]
  const leaves = [{ studentId: "c", from: "2026-11-01", to: "2026-11-30", reason: "x" }] as unknown as StudentLeave[]
  it("present with no mark at all — even before the class starts", () => {
    expect(isEffectivelyPresent(se, "a", att, leaves)).toBe(true)
    expect(isEffectivelyPresent(se, "b", att, leaves)).toBe(false) // leave mark wins
    expect(isEffectivelyPresent(se, "c", att, leaves)).toBe(false) // long leave
    expect(isEffectivelyPresent({ ...se, cancelled: true }, "a", att, leaves)).toBe(false)
    expect(isEffectivelyPresent({ ...se, rescheduledOut: [{ studentId: "a", toSessionId: "s2" }] } as unknown as Session, "a", att, leaves)).toBe(false)
  })
  it("a Past session writes present only for the unmarked who are not on leave", () => {
    expect(unsettledPresent(se, att, leaves)).toEqual(["a", "d"])
  })
})

describe("Family names are stored as '[name] Family' (owner 2026-11-26)", () => {
  it("withFamilyNames renames old data in place and the linked chat follows", () => {
    const out = withFamilyNames({ families: [{ id: "a", name: "ครอบครัวสมใจ" }, { id: "b", name: "ทองดี Family" }], conversations: [{ familyId: "a", name: "ครอบครัวสมใจ" }, { familyId: null, name: "LINE คนอื่น" }] })
    expect(out.families.map((f) => f.name)).toEqual(["สมใจ Family", "ทองดี Family"])
    expect(out.conversations?.map((c) => c.name)).toEqual(["สมใจ Family", "LINE คนอื่น"])
    expect(withFamilyNames(out)).toEqual(out) // safe to run again
  })
  it("parent-facing Thai keeps the familiar word", () => {
    expect(familyThai("สมใจ Family")).toBe("ครอบครัวสมใจ")
    expect(familyThai("ครอบครัวสมใจ")).toBe("ครอบครัวสมใจ")
    expect(familyCore("สมใจ Family")).toBe("สมใจ")
  })
})
