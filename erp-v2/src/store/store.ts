"use client"

// Single app store. Every mutating action goes through a domain rule and returns a Result,
// so the UI can always show success or a human-readable error (no silent failures).

import { withRealisticDemo } from "@/data/realistic"
import { create } from "zustand"
import { persist } from "zustand/middleware"
import { buildSeed, uid, withNotSaidDemo, withSuggestDemo, type DB } from "@/data/seed"
import { assignThumb, withCourseThumbs, withKidPhotos, withStaffPhotos } from "@/data/photos"
import { leadSets } from "@/domain/rules/customer-state"
import { withDemoSlips } from "@/data/demo-slip"
import { buildExamDemo } from "@/data/exam-demo"
import { addDays, at, fmtDate, TH_DAYS_FULL, fmtMoney, nextWeekday, toDateStr, toMinutes, weekdayOf } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import * as Bill from "@/domain/rules/billing"
import * as Credit from "@/domain/rules/credit"
import * as Refund from "@/domain/rules/refunds"
import * as Seats from "@/domain/rules/seats"
import * as Les from "@/domain/rules/lessons"

export type SummaryLesson = { bookId?: ID; topicId?: ID; detail?: string; level?: number; subjectLevels?: Record<string, number> }
import * as CRM from "@/domain/rules/crm"
import * as Inbox from "@/domain/rules/inbox"
import type * as Sug from "@/domain/rules/suggestions"
import * as SCredit from "@/domain/rules/session-credit"
import * as PeriodImpact from "@/domain/rules/period-impact"
import { daysUntilPeriod, PERIOD_NOTICE_DAYS, shortNotice } from "@/domain/rules/period-impact"
import { can, canDeactivateStaff, canEditBlocks, canEditLead, inBranch, OFFICE_ROLES, require as requirePerm, staffAt } from "@/domain/rules/permissions"
import * as Sch from "@/domain/rules/scheduling"
import * as CN from "@/domain/rules/calendar-notes"
import * as BusR from "@/domain/rules/bus"
import { busDaysOf } from "@/domain/rules/parent-view"
import { withLinkedCourseSummary, withLinkedFamilyDemo } from "./linked-demo"
import { withTransportDemo } from "./transport-demo"
import { keepLineLinks, restoreLinks, withoutLineLink } from "./keep-line-links"
import { createIdbStorage } from "./idb-storage"
import * as Sum from "@/domain/rules/summaries"
import * as Ref from "@/domain/rules/referral"
import * as Rollover from "@/domain/rules/rollover"
import * as People from "@/domain/rules/people"
import { prefSummary } from "@/domain/rules/enroll-slots"
import { withFamilyNames } from "./family-names"
import * as Forms from "@/domain/rules/forms"
import * as CourseR from "@/domain/rules/course"
import * as Neg from "@/domain/rules/negative"
import * as Notif from "@/domain/rules/notifications"
import * as Exam from "@/domain/rules/exams"
import * as Cfg from "@/domain/rules/settings"
import * as Bank from "@/domain/rules/bank-accounts"
import * as Msg from "@/domain/rules/messages"
import * as Loss from "@/domain/rules/loss"
import * as Survey from "@/domain/rules/survey"
import * as FB from "@/domain/rules/form-builder"
import type { Attendance, BankAccountEntry, SystemLogEntry, HomePin, CustomFormResponse, FormCancel, FormSend, FormDef, GradeRolloverRecord, Brand, LinkWho } from "@/domain/types"
import * as Nock from "@/domain/rules/nock"
import * as Dev from "@/domain/rules/dev-tickets"
import { toast } from "@/lib/toast"
import type { ChatMessageMeta, CourseLine, CalendarNoteKind, ClassMove, ParentRequest, DevTicket, DevTicketStatus, NockAnswer, NockQuestion, Role, SurveyCampaign, SurveyResponse, EnrollSubmission, ContactChannel, ContactResult, LossReason, Assessment, AttendanceStatus, Entitlement, Branch, BusAddOn, ClassBlock, CourseSummary, CreditNote, CreditMode, CreditSettle, SessionCredit, SpecialPeriod, PeriodParentMsg, LessonBook, LessonTopic, Seat, ChatMessage, Conversation, Course, DateStr, Family, FormSubmission, Holiday, ID, Invoice, Klass, Lead, LeadStage, LessonSummary, LineDelivery, LogCategory, ReceiptMerge, ExamResult, ExamScore, ExamTerm, Result, Session, Staff, Student, SystemConfig, BusTrip, BusZone, TimeStr, BusLegKind } from "@/domain/types"

export interface UIState {
  userId: ID
  branchId: ID
  /** demo clock: ms added to the real time */
  clockOffset: number
}

/** a question Nock couldn't answer → the people who answer (owner 2026-10-13) */
function nockNotice(s: { now: () => Date; me: () => Staff; staff: Staff[] }, q: NockQuestion) {
  const who = s.staff.find((x) => x.id === q.askedBy)?.nickname ?? "?"
  return Notif.notify({ id: uid("no"), at: s.now(), kind: "nock", title: `คำถามถึง Nock รอคนตอบ — จาก ${who}`, body: q.question, fromId: q.askedBy, audience: { roles: Nock.NOCK_ANSWERERS } })
}

type Store = DB & UIState & {
  now: () => Date
  me: () => Staff
  setUser: (id: ID) => void
  setBranch: (id: ID) => void
  setClockOffset: (ms: number) => void
  resetData: () => void
  /** owner 2026-11-18: test a flow again from zero — the sample data comes back and this LINE account is a brand-new Visitor (other links stay) */
  restartAsVisitor: (lineUserId: string) => void

  createClass: (d: Sch.ClassDraft & { name: string; grades: string[] }) => Result<{ klass: Klass; sessions: number }>
  /** Create New Class (owner design): one form → one class per row of weekday + start–end time */
  createClasses: (base: Omit<Sch.ClassDraft, "weekday" | "start" | "minutes"> & { name: string; grades: string[] }, rows: { weekday: Klass["weekday"]; start: string; minutes: number }[]) => Result<{ classes: number; sessions: number }>
  updateClass: (id: ID, patch: Partial<Pick<Klass, "teacherId" | "coTeacherIds" | "roomId" | "start" | "minutes" | "weekday" | "name">>) => Result<{ changed: number; kept: number }>
  moveSession: (id: ID, target: Sch.MoveTarget, scope: Sch.MoveScope) => Result<{ moved: number; kept: number }>
  /** NEGATIVE-ACTIONS.md: archive a class (soft-cancel upcoming sessions, keep history). Restorable. */
  deactivateClass: (id: ID, reason: string) => Result<{ cancelled: number }>
  restoreClass: (id: ID) => Result
  addSession: (s: Omit<Session, "id" | "customized" | "cancelled">) => Result<Session>
  editSession: (id: ID, patch: Partial<Pick<Session, "date" | "start" | "minutes" | "teacherId" | "roomId">>) => Result
  cancelSession: (id: ID, reason: string) => Result<{ students: number }>
  /** owner 2026-12-21: a cancelled session can be taken back (e.g. the clash it was merged for is gone) */
  restoreSession: (id: ID) => Result
  updateSessionTeachers: (id: ID, teacherId: ID | null, coTeacherIds: ID[], scope: Sch.MoveScope) => Result<{ changed: number; kept: number }>
  addStudentToSession: (id: ID, studentId: ID, scope: Sch.MoveScope) => Result<{ changed: number }>

  /** branchId null = company holiday (System, Director) · branchId set = that branch's own holiday (Admin/Manager of the branch) */
  /** `repeatYears` > 0 = the "every year" default: the same day in each of the next N years too (one series) */
  addHoliday: (h: Omit<Holiday, "id">, cancelAffected: boolean, repeatYears?: number) => Result<{ affected: number; created: number }>
  /** `scope: "series"` applies name / category / brand to every year of the series (the date stays this row's) */
  updateHoliday: (id: ID, patch: Pick<Holiday, "name" | "date" | "category"> & { brand?: Holiday["brand"] }, scope?: "one" | "series") => Result
  removeHoliday: (id: ID, scope?: "one" | "series") => Result
  /** the Thai traditional-holiday mockup (≈13 a year) for both brands — skips days already set; returns how many rows were added */
  loadThaiHolidayMock: () => Result<{ added: number }>
  /** keep every "every year" series laid out until `throughYear` (called when the app opens) — adds nothing when already there */
  extendHolidaySeries: (throughYear: number) => number
  /** per-branch toggle on a company holiday: open = the branch works that day */
  setHolidayOpen: (holidayId: ID, branchId: ID, open: boolean, cancelAffected: boolean) => Result<{ affected: number }>
  saveFamily: (f: Family) => Result<Family>
  /** NEGATIVE-ACTIONS.md §2: a family with student history → archive (restorable); an empty one → hard delete (UI math gate). */
  archiveFamily: (id: ID, reason: string) => Result
  restoreFamily: (id: ID) => Result
  deleteFamily: (id: ID) => Result
  generateLineCode: (familyId: ID) => Result<{ code: string }>
  simulateLineLink: (familyId: ID, parentIndex: number) => Result
  saveStudent: (s: Student) => Result<Student>
  /** left the school for good (manual) — Active/Inactive is automatic */
  archiveStudent: (id: ID, reason: string) => Result
  restoreStudent: (id: ID) => Result
  /** sessionId = written from a class on the calendar board — shows there and in the student's Note tab */
  addStudentNote: (studentId: ID, text: string, sessionId?: ID) => Result
  /** Note Calendar (owner 2026-10-15): ถาวร = every session of the class · ชั่วคราว = this session; editable + deletable */
  addCalendarNote: (sessionId: ID, studentId: ID, text: string, kind: CalendarNoteKind) => Result
  editCalendarNote: (noteId: ID, sessionId: ID, text: string, kind: CalendarNoteKind) => Result
  deleteCalendarNote: (noteId: ID, sessionId: ID) => Result
  saveStaff: (s: Staff) => Result<Staff>
  deactivateStaff: (id: ID, replacementId: ID | null) => Result<{ reassigned: number }>
  reactivateStaff: (id: ID) => Result
  /** NEGATIVE-ACTIONS.md §4: standalone hand-over A→B (future sessions + classes), without closing A's account. */
  /** owner 2026-11-19: `from` = the effective date (default today) — sessions on/after it move; classes + open leads always move */
  transferStaffWork: (fromId: ID, toId: ID, from?: DateStr) => Result<{ reassigned: number; leads: number }>
  /** Staff panel › Note (owner 2026-10-09) */
  addStaffNote: (staffId: ID, text: string) => Result
  saveCourse: (c: Course) => Result<Course>
  duplicateCourse: (id: ID) => Result<Course>
  /** NEGATIVE-ACTIONS.md: course that was sold → archive (เก็บเข้าคลัง = the old "ปิดขาย", now needs a reason). Restorable. */
  archiveCourse: (id: ID, reason: string) => Result<Course>
  restoreCourse: (id: ID) => Result<Course>
  deleteCourse: (id: ID) => Result<Course>
  saveBranch: (b: Branch) => Result
  addBranch: (input: { name: string; code: string; brand: Branch["brand"]; province: string }) => Result<Branch>
  setBranchActive: (id: ID, active: boolean) => Result
  saveSystem: (sys: SystemConfig) => Result
  /** owner 2026-11-24: Save = Global — the account goes to every branch it targets at once (Director) */
  saveBankAccount: (entry: BankAccountEntry) => Result<{ branches: number }>
  deleteBankAccount: (id: ID) => Result
  /** renames a subject in the global catalog and every record that uses it (display name only changes) */
  renameSubject: (from: string, to: string) => Result
  /** marks as read for the current user only */
  markNotificationsRead: (ids?: ID[]) => void
  sendTeamMessage: (target: Notif.MessageTarget, title: string, body: string) => Result
  // ---- Nock (owner 2026-10-13): every question is kept; the team answers what Nock couldn't; an answered question IS knowledge
  /** a chat turn with Nock — private (not in the bank) */
  logNockQuestion: (q: Pick<NockQuestion, "locations" | "question" | "aiAnswer" | "aiSource" | "links" | "status" | "fromKnowledgeId" | "fromAnswerId">) => Result<NockQuestion>
  /** the asker chose "สร้าง": the question joins the bank (Part required) and the people who answer are told */
  promoteNockQuestion: (id: ID, locations: string[]) => Result
  /** the asker chose "ไม่สร้าง" */
  declineNockPromote: (id: ID) => Result
  /** the asker's 👍 / 👎 on Nock's reply — counts for the knowledge it used; 👎 sends the question to the team */
  rateNockAnswer: (id: ID, helpful: boolean) => Result
  sendNockToTeam: (id: ID) => Result
  /** thumbs up (true) / down (false) / take back (null) on one answer — the best-voted answer is the one Nock uses */
  voteNockAnswer: (questionId: ID, answerId: ID, vote: boolean | null) => Result
  /** thumbs on Nock's own reply — anyone who can see it */
  voteNockAi: (questionId: ID, vote: boolean | null) => Result
  /** add my answer (a question can have answers from several people) — the question becomes knowledge */
  answerNockQuestion: (id: ID, text: string, opts: { audience: Role[]; locations: string[]; images?: string[] }) => Result
  /** only the person who wrote an answer may change or remove it */
  editNockAnswer: (questionId: ID, answerId: ID, text: string, audience: Role[], images?: string[]) => Result
  deleteNockAnswer: (questionId: ID, answerId: ID) => Result
  /** write knowledge straight into the bank */
  createNockKnowledge: (k: { question: string; answer: string; audience: Role[]; locations: string[]; questionImages?: string[]; answerImages?: string[] }) => Result<NockQuestion>
  deleteNockQuestion: (id: ID) => Result
  // ---- เรื่องถึง Dev (owner 2026-10-13)
  sendDevTicket: (t: Pick<DevTicket, "kind" | "title" | "detail" | "locations" | "pageUrl" | "images">) => Result<DevTicket>
  replyDevTicket: (id: ID, text: string, images?: string[]) => Result
  /** Developers only — a note is required to close as "ไม่ทำ" */
  setDevTicketStatus: (id: ID, status: DevTicketStatus, note: string) => Result
  /** synced from GET /api/line/status, not a user edit — bypasses the Settings draft/save flow */
  setLineOaConnected: (branchId: ID, connected: boolean) => void

  /** leave: noQuota = "ลาไม่หักโควตา" (still extends the package) */
  mark: (sessionId: ID, studentId: ID, status: AttendanceStatus, opts?: { noQuota?: boolean }) => Result
  /** owner 2026-11-26: a session that has ended → everyone nobody marked is written as present (no "save attendance" step) */
  settleAttendance: () => void
  /** the teacher is on leave: a substitute takes the session, or (no substitute) it is cancelled and every student's
   *  package runs one class longer */
  teacherLeave: (sessionId: ID, input: { reason: string; substituteId: ID | null }) => Result<{ extended: number }>
  /** owner 2026-10-12: take a teacher leave back — the teacher teaches again (substitute removed / class un-cancelled) */
  undoTeacherLeave: (sessionId: ID) => Result
  /** leave for N sessions from this one (or the group this session belongs to) — count 0 clears the group.
   *  Editable any time: fewer = came back early, more = longer leave. Closed sessions keep their marks. */
  markLeave: (sessionId: ID, studentId: ID, input: { count: number; noQuota: boolean }) => Result<{ marked: number }>
  /** owner 2026-11-26: leave on sessions the teacher PICKS (not a run from one session) — e.g. 1, 4 and 12. `sessionId` is the session the
   *  dialog opened from (its leave group, if any, is replaced by exactly these sessions). Closed sessions are never touched. */
  markLeavePicked: (sessionId: ID, studentId: ID, pickedIds: ID[], noQuota?: boolean) => Result<{ marked: number }>
  clearMark: (sessionId: ID, studentId: ID) => Result
  /** present but only part of the time (came 1 of 2 hours) — null = their usual part */
  setAttendedMinutes: (sessionId: ID, studentId: ID, minutes: number | null) => Result
  /** which part of the class the student attends: this session only, or every time (class) — null = the whole class */
  setSeat: (scope: "session" | "class", id: ID, studentId: ID, seat: Seat | null, from?: DateStr) => Result
  /** free-form reminder for a student in this session ("Math Book Lesson 1 Page 2-6") — empty text removes it */
  setSessionNote: (sessionId: ID, studentId: ID, text: string) => Result
  /** teacher header menu (owner 2026-10-01): one substitute for every session of this teacher on that day */
  substituteTeacherForDay: (teacherId: ID, date: DateStr, substituteId: ID, reason: string) => Result<{ sessions: number }>
  /** emergency: cancel every session of this teacher on that day — each student's package runs one class longer */
  cancelTeacherDay: (teacherId: ID, date: DateStr, reason: string) => Result<{ sessions: number; students: number }>
  /** drag & drop on the teacher board (owner 2026-10-01): move a student to another session — just this one, the next
   *  N of the class, or for good (all following: changes class, the package follows). Undo with undoLastMove. */
  moveStudent: (fromSessionId: ID, studentId: ID, toSessionId: ID, scope: { kind: "one" } | { kind: "count"; n: number } | { kind: "following" }) => Result<{ moved: number }>
  undoLastMove: () => Result
  /** clash fix (owner 2026-10-01): the same teacher twice at the same time → one session; the other is cancelled */
  mergeSessions: (keepId: ID, dropId: ID) => Result<{ students: number }>
  /** class blocks from a date (owner 2026-10-01): "day" = only that date, "following" = that weekday (or group) from then
   *  on; inside a special period the change stays in the period. shift = move classes sitting in a changed block. */
  setDayBlocks: (input: { branchId: ID; date: DateStr; blocks: ClassBlock[]; scope: Sch.BlockScope; days: Sch.BlockDays; shift: boolean }) => Result<{ shifted: number; skipped: number; period: string | null }>
  /** the current user opened (and closed) this session — clears their red dot */
  markSessionSeen: (sessionId: ID) => void
  /** owner 2026-11-23: enter / change one student's school exam (all subjects of one term at once); no scores left = the exam is removed */
  saveExamResult: (input: { studentId: ID; year: number; term: ExamTerm; scores: Record<string, ExamScore> }) => Result
  /** owner 2026-11-23: the subjects the Exam Result page asks for at a branch (the default five + whatever the admin adds) */
  setExamSubjects: (branchId: ID, subjects: string[]) => Result
  saveStudentLeave: (input: { id?: ID; studentId: ID; from: DateStr; to: DateStr; reason: string }) => Result
  removeStudentFromClass: (classId: ID, studentId: ID) => Result<{ removedFrom: number }>
  /** added by mistake etc. — this session only, never one that already has a mark */
  removeStudentFromSession: (sessionId: ID, studentId: ID) => Result
  /** Re-schedule inside the same week (owner 2026-09-29) — Admin decides after talking to the parent */
  rescheduleStudent: (fromSessionId: ID, studentId: ID, toSessionId: ID) => Result
  /** owner 2026-10-14: ย้ายวันถาวร — from this session on, the student is in another class of the same subject.
   *  owner 2026-11-04: `count` moves only the next N upcoming sessions (leaving the rest in the old class, so the
   *  student attends both days); omit it to move every upcoming session (a full, permanent transfer). */
  moveStudentToClass: (fromSessionId: ID, studentId: ID, toClassId: ID, count?: number) => Result<{ added: number; removed: number }>
  /** every ย้ายคลาสถาวร, for taking one back */
  classMoves: ClassMove[]
  undoClassMove: (moveId: ID) => Result
  undoReschedule: (fromSessionId: ID, studentId: ID) => Result

  saveSummary: (sessionId: ID, studentId: ID, text: string, submit: boolean, lesson?: SummaryLesson) => Result
  /** "Summary Template": the same Book / Topic / Lesson Detail for every student present in the session (feedback stays per student) */
  /** `text` set = the Feedback Summary goes to everyone too (owner 2026-11-13: "use this summary for the whole class") */
  applyLessonToSession: (sessionId: ID, lesson: SummaryLesson, text?: string) => Result<{ count: number }>
  /** owner 2026-11-26: Lesson Summary — writes Book / Topic / Detail for `linkedIds` (always includes `studentId`) as one linked group.
   *  Editable at any time (never locked by approval / sending — it is the class's memory, not a message to parents). Anyone of the
   *  group's earlier members left out of `linkedIds` is unlinked and keeps a copy. */
  saveLesson: (sessionId: ID, studentId: ID, lesson: SummaryLesson, linkedIds: ID[]) => Result
  /** this student leaves the linked group but keeps the same content, to be edited on their own */
  unlinkLesson: (sessionId: ID, studentId: ID) => Result
  /** owner 2026-11-26: Student Summary text written once and LINKED to other students — saves this student's (and submits it when `submit`),
   *  the others get the same text as a draft; one already approved / sent is skipped. Returns how many were skipped. */
  saveSummaryShared: (sessionId: ID, studentId: ID, text: string, submit: boolean, linkedIds: ID[]) => Result<{ skipped: number }>
  unlinkStudentSummary: (sessionId: ID, studentId: ID) => Result
  /** Book / Topic catalog — typed once, picked by everyone in the branch; same name (any case/spacing) = the existing one */
  addLessonBook: (branchId: ID, name: string) => Result<LessonBook>
  addLessonTopic: (bookId: ID, name: string) => Result<LessonTopic>
  renameLessonItem: (kind: "book" | "topic", id: ID, name: string) => Result
  /** duplicates made before: move every summary to the kept one, then remove the other */
  mergeLessonItem: (kind: "book" | "topic", fromId: ID, intoId: ID) => Result<{ moved: number }>
  requestSummaryChanges: (id: ID, note: string) => Result
  /** forceRemark set = Force Approve (skip maker–checker) */
  approveSummary: (id: ID, forceRemark?: string) => Result
  sendSummary: (id: ID) => Result<{ delivered: boolean }>
  /** owner 2026-11-13: close an approved summary WITHOUT sending it to the parent (told in person) — kept as History */
  keepSummary: (id: ID) => Result

  /** Course Summary (owner 2026-10-06) — one per entitlement (purchase round), same lifecycle as a session summary */
  saveCourseSummary: (entitlementId: ID, studentId: ID, fields: { overallProgress: string; toImprove: string; strengths: string }, submit: boolean) => Result
  requestCourseSummaryChanges: (id: ID, note: string) => Result
  approveCourseSummary: (id: ID, forceRemark?: string) => Result
  sendCourseSummary: (id: ID) => Result<{ delivered: boolean }>

  /** opts.blank (owner 2026-11-20): an invoice with no course yet is allowed as a Draft — the family set is made first, the courses are filled in after; no number is issued until it has a line */
  /** opts.submit (owner 2026-11-24): "Confirm Create" — the invoice becomes real (pending approval) but takes NO running number; without it, it is saved as a Draft */
  saveInvoice: (inv: Invoice, opts?: { blank?: boolean; submit?: boolean }) => Result<Invoice>
  /** owner 2026-11-20: blank Drafts for these children (≥ 2, one family) linked as ONE set — new or old students alike; courses go in afterwards */
  createBlankFamilyBundle: (studentIds: ID[]) => Result<{ created: Invoice[] }>
  /** owner 2026-11-20: every child named on the Lead becomes a Student of one family (existing ones are matched, not duplicated) */
  ensureLeadKidStudents: (leadId: ID) => Result<{ studentIds: ID[] }>
  /** owner 2026-11-25: Lead and Customer are one record — the family file this Lead's information lives in; made the first time it is needed (never a blank family for every Lead) */
  ensureLeadFamilyFile: (leadId: ID) => Result<{ familyId: ID }>
  /** make sure every named child of an open Lead is a Student (Lead state) and the Lead mirrors the family / student records — safe to repeat */
  syncLeadRecords: (leadId: ID) => Result
  /** owner 2026-11-20: the course summary went to the parent (these invoices = one child or a whole set) */
  markAgreementSent: (ids: ID[]) => Result
  /** owner 2026-11-20: build the course summary from the Draft (or the whole family set) and send it to the parent's chat */
  sendAgreement: (invoiceId: ID) => Result<{ delivered: boolean; ids: ID[] }>
  /** the parent agreed to the summary (staff record it) — only for the summary as it was sent */
  confirmAgreement: (ids: ID[]) => Result
  /** Credit Course (owner 2026-11-19): add a course straight to a student — they study now, the invoice comes later */
  /** owner 2026-12-02 path 2: at Approve (before the official number) let the student study before paying — course lines turn into Credit Courses on this same invoice */
  startStudyBeforePay: (invoiceId: ID, note: string) => Result<{ count: number }>
  addCreditCourse: (input: { studentId: ID; lines: Omit<CourseLine, "id" | "creditId">[]; reason: string; mergeInvoiceId?: ID; /** the Draft's pay-by date (owner 2026-12-02: the Admin always picks it) */ dueDate?: DateStr; /** false = no Draft invoice now (CC stays "ยังไม่มีใบ") — the UI no longer offers it; kept for seed/tests */ makeDraft?: boolean }) => Result<{ entitlements: Entitlement[]; invoice: Invoice | null }>
  /** owner 2026-11-24: Draft → Create Invoice (pending approval, still no number) */
  createInvoice: (id: ID) => Result
  /** owner 2026-11-24: Admin turns an approved invoice into the Official Invoice — running number + PDF at once */
  issueInvoice: (id: ID) => Result<{ number: string }>
  approveInvoice: (id: ID, forceRemark?: string) => Result
  sendInvoice: (id: ID, note: string) => Result<{ delivered: boolean }>
  voidInvoice: (id: ID, reason: string) => Result
  /** owner 2026-11-24: delete an invoice that has NO running number yet (permanent). A set that is left with one invoice becomes a single invoice at once. */
  deleteInvoice: (id: ID) => Result<{ remaining: ID[] }>
  /** owner 2026-11-24: delete a WHOLE family set (every invoice of it has no running number) — id = any member */
  deleteInvoiceSet: (id: ID) => Result<{ deleted: number }>
  /** owner 2026-11-05: a finished (paid) invoice → a new Draft with the same courses, for the admin to edit */
  duplicateInvoice: (id: ID) => Result<Invoice>
  /** owner 2026-11-05: renewal drafts for many students at once, each from that student's last invoice */
  createRenewalDrafts: (ids: ID[]) => Result<{ created: Invoice[]; failed: { id: ID; error: string }[] }>
  /** owner 2026-11-05: link invoices of one family so they go to the parent in a single message; unlink to separate */
  linkInvoices: (ids: ID[]) => Result
  /** owner 2026-11-05: a family set — Drafts from each child's last invoice, linked as one set from the start */
  createFamilyBundle: (sourceIds: ID[]) => Result<{ created: Invoice[]; failed: { id: ID; error: string }[] }>
  unlinkInvoice: (id: ID) => Result
  /** owner 2026-11-26: bind / unbind an invoice (its whole family set) to the Enroll Form — nothing is sent by this */
  setInvoiceEnroll: (id: ID, on: boolean) => Result
  /** owner 2026-11-26: "make the Enroll Form first, then its invoice" — waiting until an invoice is approved + numbered */
  setEnrollWaiting: (familyId: ID, on: boolean) => Result
  /** owner 2026-11-26: the Enroll Form went out WITH these invoices — they count as sent, the binding is used up */
  markEnrollSent: (ids: ID[]) => Result
  /** the message to the parent can be edited any time before it is sent / the invoice is paid (owner 2026-11-05) */
  setInvoiceNote: (id: ID, note: string) => Result
  /** optional, manual: tell the parent on LINE that a voided invoice was cancelled (never automatic) */
  notifyVoid: (id: ID) => Result<{ delivered: boolean }>
  /** extra bus days after paying — the bus runs now, the charge waits for the next invoice */
  addBusAddOns: (studentId: ID, days: { date: DateStr; pickup: boolean; dropoff: boolean }[], busFeeId: ID | null, note: string) => Result<{ count: number; amount: number }>
  /** only while not billed yet */
  removeBusAddOn: (id: ID) => Result
  /** owner 2026-10-19: a parent rides along with the child on these legs — one seat each, never charged */
  addBusCompanions: (studentId: ID, days: { date: DateStr; pickup: boolean; dropoff: boolean }[], note: string) => Result<{ count: number }>
  /** owner 2026-10-19: rides a parent cancelled in LINE — unbilled extra rides are dropped, paid rides stop without a refund */
  cancelBusRides: (studentId: ID, days: { date: DateStr; pickup: boolean; dropoff: boolean }[], note: string) => Result<{ dropped: number; stopped: number }>
  /** Transport (owner 2026-10-19): the admin's decisions for one run on one day */
  setTripOrder: (roundId: ID, date: DateStr, order: ID[]) => Result
  moveRider: (date: DateStr, studentId: ID, toRoundId: ID) => Result
  setTripVehicle: (roundId: ID, date: DateStr, vehicleId: ID | null) => Result
  sendTrips: (trips: { roundId: ID; date: DateStr; key: string; driverId?: ID | null }[]) => Result<{ count: number }>
  /** owner 2026-10-19 ("สร้าง แก้ไข ลบ ปรับเปลี่ยน ยกเลิก"): one run on one day */
  cancelTrip: (roundId: ID, date: DateStr, reason: string) => Result
  restoreTrip: (roundId: ID, date: DateStr) => Result
  setTripTime: (roundId: ID, date: DateStr, time: TimeStr | null) => Result
  /** owner 2026-10-19: the van leaves at this time that day (null = worked out again) */
  setTripDepart: (roundId: ID, date: DateStr, time: TimeStr | null) => Result
  /** a child's stop time set by hand (null = worked out again) — the stops after it follow on */
  setStopTime: (roundId: ID, date: DateStr, stopKey: string, time: TimeStr | null) => Result
  /** a real time typed in by the admin: the van left / finished, or a child's check in / check out / no-show (null = clear) */
  setTripActual: (roundId: ID, date: DateStr, what: { field: "start" | "finish" } | { field: "in" | "out"; stopKey: string } | { field: "noshow"; stopKey: string; on: boolean }, time: TimeStr | null) => Result
  /** a one-off run for a day (new when roundId is unset) */
  saveExtraTrip: (date: DateStr, def: NonNullable<BusTrip["extra"]>, roundId?: ID, branchId?: ID) => Result<{ roundId: ID }>
  deleteExtraTrip: (roundId: ID, date: DateStr) => Result
  /** put a child on this run that day — an extra ride (charged on the next invoice unless free) when they weren't riding */
  addRiderToTrip: (roundId: ID, date: DateStr, studentId: ID, opts: { charge: boolean; adult: boolean; leg?: BusLegKind }) => Result<{ charged: number }>
  /** take a child off this run that day (their ride that way is cancelled — unbilled extras dropped, paid rides not refunded) */
  removeRiderFromTrip: (roundId: ID, date: DateStr, studentId: ID, leg?: BusLegKind) => Result
  /** another driver for this run that day (null = the van's usual driver) */
  setTripDriver: (roundId: ID, date: DateStr, driverId: ID | null) => Result
  /** a parent rides along that day (on every leg the child rides) — or not any more */
  setCompanion: (studentId: ID, date: DateStr, on: boolean) => Result
  /** bus zones of a branch (owner 2026-10-19) — replaced as a whole */
  saveBusZones: (branchId: ID, zones: BusZone[]) => Result
  /** put a home in a zone by hand (null = by direction again) */
  setFamilyZone: (familyId: ID, zoneId: ID | null) => Result
  /** the house pin for the bus (owner 2026-10-19) — from the parent (approved in the chat) or set by the admin */
  setFamilyHome: (familyId: ID, loc: { lat: number; lng: number }, addressNote?: string, addr?: Partial<Pick<HomePin, "address" | "addressParts" | "province" | "postcode">>) => Result
  /** refund / credit on a paid invoice — the invoice itself never changes */
  createCreditNote: (input: Pick<CreditNote, "invoiceId" | "mode" | "items" | "reasons" | "remark" | "stopFrom">) => Result<CreditNote>
  approveCreditNote: (id: ID, forceRemark?: string) => Result
  /** owner 2026-11-25: Admin records what the parent chose for open session credits (Refund / make-up / discount next payment) */
  settleSessionCredits: (ids: ID[], mode: CreditSettle, note?: string, otherCourse?: boolean) => Result
  /** owner 2026-11-25: Admin sends the Special Period message to ONE family (LINE) — one text per family, never automatic */
  /** owner 2026-12-02: Super Admin marks Sales Tax sheet rows as sent to Accounting (or takes the mark back) */
  markTaxSent: (invoiceIds: ID[], sent: boolean) => Result
  sendPeriodMessage: (periodId: ID, familyId: ID, text: string) => Result
  /** owner 2026-11-25: edit the period's parent-message set from the Impact Center (the period card edits the same field through its draft) */
  setPeriodMessages: (branchId: ID, periodId: ID, msg: PeriodParentMsg) => Result
  /** owner 2026-11-25: spend session credits on make-up sessions — 1 credit = 1 session; the student joins each picked session (the package pays for it) */
  bookMakeupSessions: (creditIds: ID[], sessionIds: ID[], otherCourse?: boolean) => Result<{ booked: number }>
  /** CC decisions (owner 2026-12-02): extend the Due date · pause studying · ask / approve a write-off — by Admin / MGR / RMGR, each with a note */
  extendCreditDue: (entId: ID, newDue: DateStr, note: string) => Result
  pauseCreditStudy: (entIds: ID[], scope: "course" | "all", note: string) => Result<{ removed: number }>
  resumeCreditStudy: (entId: ID, note?: string) => Result<{ restored: number; skipped: number }>
  requestCreditWriteOff: (entIds: ID[], note: string) => Result
  decideCreditWriteOff: (entIds: ID[], approve: boolean, note: string) => Result
  /** sends the "3 days past due — decide" Noti once per CC (called from the Dashboard) */
  notifyCreditOverdue: () => void
  /** owner 2026-11-25: pay back the PAID bus legs a Special Period stopped (Credit Note off the paid invoice: refund, or credit for the next invoice) */
  settleBusLegs: (periodId: ID, studentId: ID, mode: CreditMode, note?: string) => Result<{ notes: number; amount: number }>
  /** cancel open session credits by hand (e.g. the unpaid invoice was reduced instead) */
  revokeSessionCredits: (ids: ID[], reason: string) => Result
  voidCreditNote: (id: ID, reason: string) => Result
  recordRefund: (id: ID, r: { fromAccount: string; date: DateStr; reference: string; slip?: string; remark?: string }) => Result
  recordPayment: (id: ID, p: { amount: number; method: "transfer" | "cash"; reference: string; slip?: string; paidOn?: DateStr; remark?: string }) => Result
  confirmPayment: (invoiceId: ID, paymentId: ID, forceRemark?: string) => Result<{ paid: boolean }>
  /** owner 2026-11-24: type / fix the Ref ID of a pay slip that is not confirmed yet (the real system reads it with OCR) — a slip shared by siblings updates every invoice on it */
  setPaymentReference: (invoiceId: ID, paymentId: ID, reference: string) => Result
  /** owner 2026-11-24: fix a recorded payment that is not confirmed yet — method, date, amount, Ref ID, remark, or change / remove the slip image (a slip shared by siblings: only Ref ID / slip / date / remark, for all of them) */
  editPayment: (invoiceId: ID, paymentId: ID, patch: { method?: "transfer" | "cash"; amount?: number; reference?: string; paidOn?: DateStr; remark?: string; slip?: string | null }) => Result
  /** owner 2026-11-24: the approver rejects an unconfirmed payment (reason required) — it leaves the invoice and stays as history */
  rejectPayment: (invoiceId: ID, paymentId: ID, reason: string) => Result
  /** owner 2026-11-19: Referral points already paid out (1 point per referred family, shared by the referrer's teachers) */
  referralAwards: Ref.RefAward[]
  /** owner 2026-11-19: yearly grade changes already done, per branch */
  gradeRollovers: GradeRolloverRecord[]
  /** move every student of the branch up a grade (the ones in `skip` stay). Admin approves it; Auto mode calls it with by = "auto" */
  applyGradeRollover: (branchId: ID, skip?: ID[], by?: "auto") => Result<{ moved: number; graduated: number }>
  /** the Director sets the day for a business type — shared with every branch */
  setGradeRolloverDay: (brand: Brand, month: number, day: number) => Result
  /** the admin's match of what the parent typed in "who told you about us" — null clears it */
  setFamilyReferrer: (familyId: ID, referrerFamilyId: ID | null) => Result
  /** one slip for several invoices of the same family — confirming any of them confirms the whole slip */
  recordGroupPayment: (invoiceIds: ID[], p: { amount: number; method: "transfer" | "cash"; reference: string; slip?: string; paidOn?: DateStr; remark?: string; receiptMode?: "combined" | "separate" }) => Result
  /** which invoices paid with one slip share one receipt (the rest get their own) */
  setReceiptGrouping: (invoiceId: ID, combinedIds: ID[]) => Result
  /** owner 2026-11-05: confirming the slip enrols the student at once; the receipt(s) are issued LATER — together or one per student */
  issueReceipts: (invoiceIds: ID[], mode: "combined" | "separate") => Result
  /** owner 2026-11-24: pull more paid invoices of the family (any months, picked by the admin) onto a receipt that is already out */
  addInvoicesToReceipt: (receiptNumber: string, invoiceIds: ID[]) => Result
  /** receipt "combine list" (owner 2026-11-23): show some lines as one renamed line — applies to every invoice on the receipt */
  setReceiptMerges: (receiptNumber: string, merges: ReceiptMerge[]) => Result

  /** `quick` = added from a chat (name + the LINE account already known) — grade / subject / phone can wait */
  saveLead: (l: Lead, opts?: { quick?: boolean }) => Result<Lead>
  moveLeadStage: (id: ID, stage: LeadStage) => Result
  addLeadNote: (id: ID, text: string) => Result
  /** the short close-lead form (owner 2026-10-05): step, main + other reasons, where they went, follow-up day */
  archiveLead: (id: ID, input: Loss.LeadLostInput) => Result
  /** a call / LINE follow-up and what came of it — the first one moves a new lead to "กำลังติดต่อ" */
  addLeadFollowUp: (id: ID, input: { channel: ContactChannel; result: ContactResult; note?: string }) => Result
  /** a renewal check-in call/message (owner 2026-10-06) — `nextTryOn` snoozes this student off today's renewal list */
  addRenewalFollowUp: (studentId: ID, input: { channel: ContactChannel; result: ContactResult; note?: string; nextTryOn?: DateStr; nextTryAt?: string }) => Result
  /** leaving (owner 2026-10-05): the parent told the admin → the exit form went out (token from the server) */
  requestExit: (studentIds: ID[], input: { lastDate: DateStr; token?: string }) => Result
  /** แจ้งลา / แจ้งลาออก from parents (server) — the latest list, and which ones already raised a notification here */
  parentRequests: ParentRequest[]
  seenParentRequests: ID[]
  /** owner 2026-12-23: notifications page "to do" rows — which the person already opened (`userId|key` → the newest event time seen); newer activity makes it new again */
  openedAlerts: Record<string, number>
  openAlert: (key: string, at: number) => void
  /** owner 2026-10-14: keep the list; every request not seen before becomes a notification for the office team */
  syncParentRequests: (reqs: ParentRequest[]) => ParentRequest[]
  /** the parent said "stopping" on LINE → the student is แจ้งออก (no separate exit form — the parent already told us) */
  exitFromParent: (req: ParentRequest) => Result
  /** a notice recorded without the exit form (older data) — the form goes out now */
  attachExitForm: (studentIds: ID[], token: string) => Result
  /** the parent changed their mind */
  cancelExit: (studentId: ID) => Result
  /** close it: archive with a structured reason, out of classes after the last day; "may come back" → a win-back lead */
  closeExit: (studentId: ID, input: Loss.ExitCloseInput) => Result
  /** yearly parent survey (owner 2026-10-05): record a send-out (links minted on the form server) */
  recordSurveySent: (c: Omit<SurveyCampaign, "sentAt" | "sentBy">) => Result
  markSurveyReminded: (campaignId: ID) => Result
  /** answers pulled from the form server (only new ones are added) */
  syncSurveyResponses: (list: SurveyResponse[]) => Result<{ added: number }>
  /** a manager called an unhappy family */
  surveyFollowUp: (responseId: ID, note: string) => Result
  /** form builder (owner 2026-10-22): save a form (a system form keeps its core fields) */
  saveForm: (f: FormDef) => Result<FormDef>
  /** a custom form can be deleted (its answers stay readable in the family's history) */
  deleteForm: (id: ID) => Result
  duplicateForm: (id: ID) => Result<FormDef>
  /** custom-form answers pulled from the form server (only new ones are added) */
  syncFormResponses: (list: CustomFormResponse[]) => Result<{ added: number }>
  /** owner 2026-11-26: what the admin sent to families (Enroll / Custom) + the admin's "จบงาน" on a money matter */
  formSends: FormSend[]
  logFormSend: (rec: Omit<FormSend, "id" | "sentAt">) => void
  closeFormSend: (id: ID) => Result
  formCancels: FormCancel[]
  recordFormCancel: (c: Omit<FormCancel, "at" | "by">) => void
  saveSurveyWindow: (w: { from: string; to: string }) => Result
  /** enroll-now (owner 2026-10-05): the branch's Rich Menu link */
  setEnrollLink: (branchId: ID, link: Branch["enrollLink"]) => Result
  /** owner 2026-10-22: the branch's catalog link (Rich Menu + Inbox) */
  setCatalogLink: (branchId: ID, link: Branch["catalogLink"]) => Result
  /** enroll-now application → family + students + a "สมัครตรง" lead at รอชำระ + a draft invoice per child */
  /** owner 2026-10-16: without a course = family + student (+ lead) only — the admin picks course + classes on the invoice panel */
  /** opts.newFamily (owner 2026-10-29): the admin said the matching family on file is NOT this family → create a new one */
  approveEnrollment: (sub: EnrollSubmission, plan: { childIndex: number; courseId?: ID; classIds?: ID[]; startDate?: DateStr; periods?: number }[], opts?: { newFamily?: boolean }) => Result<{ studentIds: ID[]; invoiceIds: ID[] }>
  /** the reason list (Settings) — one list for lost leads and students who leave */
  saveLossReasons: (list: LossReason[]) => Result
  /** sends an archived lead back to the stage it was archived from — a deliberate action, so unlike
   *  `moveLeadStage` it doesn't run the drag-and-drop "archived leads can't move" guard */
  restoreLead: (id: ID) => Result
  /** creates the lead's student + family (if no test/trial did yet) so an invoice can be issued — the lead becomes
   *  "ลงทะเบียนแล้ว" by itself when that invoice's payment is confirmed */
  convertLeadToStudent: (id: ID) => Result<{ studentId: ID }>
  /** owner 2026-11-18: staff add the lead's child themselves (walk-in / phone — no form to send): student + family, linked as the lead's one child */
  addLeadChild: (leadId: ID, input: { name: string; nickname?: string; grade: string; birthDate?: string; school?: string; parentName: string; parentPhone: string }) => Result<{ studentId: ID }>
  /** teacher/office note on a test or trial — optional, always available (owner 2026-09-28) */
  saveAssessmentNote: (id: ID, patch: { result: string; note: string }) => Result
  /** books one child's approved Test/Trial submission as a real, conflict-checked Session (or joins an
   *  existing class's session); when that child picked 2+ generic subjects at the exact same date/time,
   *  its own `picks[]` already carries all of them, merged here into one shared 2-hour room block.
   *  Lazily creates that child's Lead first if this is an "Add another Student" child (`leadId: null`). */
  /** applyChanges: the parent edited details of a family/child we already have — staff confirmed updating them */
  /** opts.newFamily (owner 2026-10-29): the admin decided the family on file with the same phone / LINE is a different family */
  /** a form came back for a chat with no Lead → make the Lead from the answers (idempotent: an existing one is returned as it is) */
  createLeadFromSubmission: (sub: FormSubmission) => Result<Lead>
  approveTestTrialSubmission: (sub: FormSubmission, opts?: { applyChanges?: boolean; newFamily?: boolean; retrialReason?: string }) => Result<{ sessionId: ID; studentId: ID; leadId: ID }>

  openConversation: (id: ID) => void
  assignConversation: (id: ID, staffId: ID | null) => Result
  /** flag / un-flag a chat as "Follow-up" (owner 2026-11-20) */
  toggleFollowUp: (id: ID) => Result<{ on: boolean }>
  /** owner 2026-11-20: who looks after a Lead — set from the Lead panel; its chat follows so Inbox and CRM always agree */
  assignLead: (id: ID, staffId: ID | null) => Result
  sendChatMessage: (conversationId: ID, raw: string) => Result
  /** remember that a suggested message (chip) went out — see domain/rules/suggestions.ts */
  logSuggestedMessage: (entry: { conversationId: ID; key: string; kind: Sug.SuggestKind; text: string }) => void
  /** a photo staff attached (already saved server-side by /api/line/media) — mock chats; live ones sync from the server */
  sendChatImage: (conversationId: ID, mediaId: string) => Result
  startConversation: (input: { familyId?: ID; leadId?: ID; channel: Conversation["channel"]; text: string }) => Result<{ conversationId: ID }>
  /** prototype only: pretend the parent replied, so the unread badge + send-flow can be demoed end to end */
  simulateParentReply: (conversationId: ID, text?: string) => Result
  /** upserts conversations/messages polled from the real LINE webhook (server-side store) into local state */
  mergeLiveConversations: (conversations: Conversation[], messages: ChatMessage[]) => void
  /** attaches an unlinked (LINE-only) conversation to an existing Family, and records that family's real LINE identity */
  linkConversationToFamily: (conversationId: ID, familyId: ID, who?: LinkWho) => Result
  /** owner 2026-10-20: put back LINE ↔ family links the server kept (this browser lost them) — only families with no
   *  LINE yet, and only a LINE account no other family has; returns how many came back */
  restoreLineLinks: (links: { lineUserId: string; familyId: ID; familyName?: string }[]) => number
  linkConversationToLead: (conversationId: ID, leadId: ID) => Result
  /** a LINE group ↔ one family. Unlike linkConversationToFamily it never writes the group id into the family's LINE account */
  linkGroupToFamily: (conversationId: ID, familyId: ID) => Result
  /** says who a member of a LINE group is. `parentIndex` picks which guardian of the family (sets that guardian's own lineUserId);
   *  null clears the role. A follower is someone outside the ERP (relative) — never added to the family. */
  setGroupMember: (conversationId: ID, lineUserId: string, role: { kind: "parent"; parentIndex: number } | { kind: "student"; studentId: ID } | { kind: "follower" } | null) => Result
}

/** the branch a run belongs to (weekly runs on the branch; one-off runs on their own record) */
const branchOfRound = (s: { branches: Branch[]; busTrips: BusTrip[]; branchId: ID }, roundId: ID) =>
  s.branches.find((b) => (b.busRounds ?? []).some((r) => r.id === roundId))?.id ?? s.busTrips.find((t) => t.roundId === roundId)?.branchId ?? s.branchId

/** what a child rides each day (invoices + extra / cancelled rides) */
const busDaysOfStudent = (s: { invoices: Invoice[]; busAddOns: BusAddOn[] }, studentId: ID) => busDaysOf(studentId, s.invoices, s.busAddOns)

/** Transport (owner 2026-10-19): create / patch the admin's record for one run on one day */
function upsertTrip(trips: BusTrip[], branchId: ID, roundId: ID, date: DateStr, patch: Partial<BusTrip>): BusTrip[] {
  const id = `${roundId}|${date}`
  return trips.some((t) => t.id === id) ? trips.map((t) => (t.id === id ? { ...t, ...patch } : t)) : [...trips, { id, branchId, roundId, date, ...patch }]
}

const OK = { ok: true as const, value: undefined }
const fail = (error: string) => ({ ok: false as const, error })
/** Company holidays = Director (settings.manage); a branch's own holidays = Admin/Manager of that branch. */
const holidayPerm = (s: DB & { userId: ID; branchId: ID }, branchId: ID | null) => {
  const u = s.staff.find((x) => x.id === s.userId)
  const me = u && staffAt(u, branchId ?? s.branchId)
  if (branchId === null) return requirePerm(me, "settings.manage")
  const r = requirePerm(me, "holiday.manage")
  if (!r.ok) return r
  return inBranch(me, branchId) ? r : fail("จัดการวันหยุดได้เฉพาะสาขาของตัวเอง")
}

let meCache: { u: Staff; b: ID; v: Staff } | null = null
const meAt = (u: Staff, b: ID): Staff => {
  if (meCache && meCache.u === u && meCache.b === b) return meCache.v
  meCache = { u, b, v: staffAt(u, b) }
  return meCache.v
}

/** A10: a day turning into a holiday — optionally cancel its sessions, always tell the office. */
const closeDay = (s: DB & { userId: ID; now: () => Date }, affected: Session[], name: string, date: DateStr, cancel: boolean, branchId: ID | null) => {
  if (!affected.length) return {}
  const ids = new Set(affected.map((x) => x.id))
  return {
    sessions: cancel ? s.sessions.map((x) => (ids.has(x.id) ? { ...x, cancelled: true, cancelReason: `วันหยุด: ${name}` } : x)) : s.sessions,
    notifications: [
      Notif.notify({ id: uid("no"), at: s.now(), kind: "holiday_impact", title: `วันหยุด ${name} กระทบ ${affected.length} คาบ`, body: `${date} · ${cancel ? "ยกเลิกคาบแล้ว — แจ้งผู้ปกครอง / นัดชดเชย" : "คาบยังอยู่ — ต้องตัดสินใจย้ายหรือยกเลิก"}`, fromId: s.userId, audience: { roles: OFFICE_ROLES, branchId: branchId ?? undefined } }),
      ...s.notifications,
    ],
  }
}

/** Force Approve always tells the whole branch + every Director who skipped the check and why. */
/** owner 2026-11-24: a system-level audit entry — who changed which setting (the Log page comes later) */
const sysLog = (s: { userId: ID; now: () => Date }, category: SystemLogEntry["category"], action: string, detail: string): SystemLogEntry =>
  ({ id: uid("sl"), at: s.now().toISOString(), by: s.userId, category, action, detail })

/** owner 2026-11-24: a created invoice has no number yet — the approvers are told by student, not by number */
const approvalNeededNotice = (inv: Invoice, nickname: string) =>
  Notif.notify({ id: uid("no"), at: new Date(), kind: "approval_needed", href: `/billing?open=${inv.id}`, title: "ใบแจ้งหนี้รออนุมัติ", body: `ใบของ ${nickname || "นักเรียน"} รอคนอนุมัติ (ไม่ใช่คนสร้าง) — ยังไม่มีเลข Official`, fromId: inv.createdBy, audience: { roles: Bill.APPROVER_ROLES, branchId: inv.branchId } })

const forceNotice = (s: DB & { userId: ID; now: () => Date }, branchId: ID, what: string, detail: string, remark: string, href?: string) => {
  const actor = s.staff.find((x) => x.id === s.userId)
  return Notif.notify({
    id: uid("no"), at: s.now(), kind: "force_approved", fromId: s.userId, href,
    title: `Force Approve · ${what}`,
    body: `${actor?.nickname ?? "?"} อนุมัติงานของตัวเองโดยข้ามผู้ตรวจ — ${detail} · เหตุผล: ${remark.trim()}`,
    audience: Notif.forceAudience(branchId, s.staff),
  })
}
/** owner 2026-11-13: an invoice that did not reach the parent (no LINE linked / LINE failed) — the branch's office is told */
const undeliveredInvoiceNotice = (s: DB & { now: () => Date }, inv: Invoice, nickname: string, error?: string) =>
  Notif.notify({
    id: uid("no"), at: s.now(), kind: "info", href: `/billing?open=${inv.id}`,
    title: "ใบแจ้งหนี้ยังไม่ถึงผู้ปกครอง",
    body: error
      ? `${inv.number ?? ""} · ${nickname} — ส่ง LINE ไม่สำเร็จ (${error}) · ระบบเก็บใบนี้ไว้ในระบบแล้ว ต้องส่งให้ผู้ปกครองทางอื่นเอง`
      : `${inv.number ?? ""} · ${nickname} — ครอบครัวยังไม่ผูก LINE · ระบบเก็บใบนี้ไว้ในระบบแล้ว ต้องส่งให้ผู้ปกครองทางอื่นเอง`,
    audience: { roles: ["admin", "manager", "area_manager"], branchId: inv.branchId },
  })
const ctxOf = (s: DB, branchId: ID) => ({
  branch: s.branches.find((b) => b.id === branchId)!,
  courses: s.courses, classes: s.classes, holidays: s.holidays,
})

type PricedLine = ReturnType<typeof Bill.invoiceTotals>["lines"][number]
/** the package a priced course line buys — paid invoices and Credit Courses build it the same way */
const entitlementOf = (studentId: ID, invoiceId: ID | null, l: PricedLine, branch: Branch | undefined): Entitlement | null => {
  if (!l.course || !l.quote) return null
  const q = l.quote, co = l.course
  // hour and session packs are counted (a session pack: one off per session attended, no minutes); week and month packs are a window with any number of sessions
  // hour packs are used up by minutes really attended (owner 2026-09-30)
  return { id: uid("en"), studentId, courseId: co.id, subjects: co.subjects, classIds: l.line.classIds, invoiceId, kind: co.unit === "hour" || co.unit === "session" ? "sessions" : "subscription", from: q.from, to: q.to, sessionsTotal: q.slots.length, leaveQuota: branch ? Cfg.leaveQuotaFor(branch, co.unit, co.duration, l.line.periods, q.slots.length) : undefined, minutesTotal: co.unit === "hour" ? q.slots.reduce((m, x) => m + x.minutes, 0) : undefined, carryMinutes: q.carryOut || undefined }
}
/** the student joins the line's classes (with their part of it when they attend only part) and the paid/credited sessions */
const joinLine = (studentId: ID, l: PricedLine, classes: Klass[], sessions: Session[]) => {
  if (!l.quote) return { classes, sessions }
  const classIds = l.line.classIds
  const slot = new Set(l.quote.slots.map((x) => `${x.classId}|${x.date}`))
  return {
    classes: classes.map((c) => {
      if (!classIds.includes(c.id)) return c
      const seat = l.line.seats?.[c.id]
      const joined = c.studentIds.includes(studentId) ? c : { ...c, studentIds: [...c.studentIds, studentId] }
      return seat ? { ...joined, seats: { ...joined.seats, [studentId]: seat } } : joined
    }),
    sessions: sessions.map((x) => (x.classId && slot.has(`${x.classId}|${x.date}`) && !x.studentIds.includes(studentId) ? { ...x, studentIds: [...x.studentIds, studentId] } : x)),
  }
}

/** owner 2026-11-04: a Manager/Admin manages any session; a teacher may manage their OWN session, and when they do,
 *  the branch's office (Admin / Manager) is notified so nothing changes behind their back. */
const sessionManager = (s: DB & { userId: ID }, se: Session): { ok: true; viaTeacher: boolean } | { ok: false; error: string } => {
  const me = s.staff.find((x) => x.id === s.userId)!
  if (can(me, "session.manage")) return { ok: true, viaTeacher: false }
  if (se.teacherId === s.userId || se.coTeacherIds.includes(s.userId)) return { ok: true, viaTeacher: true }
  return { ok: false, error: "จัดการได้เฉพาะคาบที่คุณสอน" }
}
const teacherEditNotice = (s: DB & { userId: ID; now: () => Date }, se: Session, what: string) =>
  Notif.notify({
    id: uid("no"), at: s.now(), kind: "info", fromId: s.userId, href: `/calendar?sessionId=${se.id}`,
    title: `ครู${s.staff.find((x) => x.id === s.userId)?.nickname ?? ""} ${what}`,
    body: `${se.subject} ${fmtDate(se.date, { weekday: true })} ${se.start} · โดยครูผู้สอน`,
    audience: { roles: OFFICE_ROLES, branchId: se.branchId },
  })

const L = (s: { branches: Branch[] }, roomId: ID | null) => s.branches.flatMap((b) => b.rooms).find((r) => r.id === roomId)?.name ?? "ไม่ระบุห้อง"

/** what the last drag & drop move replaced — one-step undo from the toast (not persisted) */
let lastMove: { sessions: Session[]; classes: Klass[]; entitlements: Entitlement[] } | null = null

const isParentPage = () => typeof window !== "undefined" && window.location.pathname.startsWith("/liff")
// owner 2026-11-18: the data lives in IndexedDB, not localStorage (5.8 MB did not fit the ~5 MB localStorage gets, and a write that
// did not fit was skipped silently — new Leads vanished on the next reload). See store/idb-storage.ts. The parent app in LINE
// never reads or writes staff data.
const idb = createIdbStorage<Partial<Store>>({
  disabled: isParentPage,
  onSaveError: (e) => {
    console.error("NockERP: could not save to the browser", e)
    void import("@/lib/toast").then((m) => m.toast.error("บันทึกข้อมูลลงเครื่องไม่สำเร็จ — สิ่งที่ทำล่าสุดอาจหายถ้ารีโหลดหน้า"))
  },
})

/** owner 2026-12-25: there is no "absent" — a mark saved as absent counted like present, so it becomes present */
const withoutAbsent = <T extends Store>(st: T): T => ({ ...st, attendance: (st.attendance ?? []).map((a) => ((a.status as string) === "absent" ? { ...a, status: "present" as const } : a)) })

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      /** append to the audit trail — every change touching a student goes through here */
      const log = (category: LogCategory, studentIds: ID[], action: string, detail: string, system = false) =>
        set((st) => ({ logs: [{ id: uid("lg"), at: st.now().toISOString(), by: system ? null : st.userId, category, studentIds, action, detail }, ...st.logs] }))
      /** real LINE push to a family (E2E 2026-09-28). Families from the seed have no LINE user id — their
       *  "LINE แล้ว" is a demo flag, so they stay simulated. Returns immediately; `done` runs when LINE answers. */
      const pushLine = (familyId: ID | null | undefined, text: string, done: (ok: boolean, error?: string) => void, extra?: { meta?: ChatMessageMeta; /** owner 2026-11-20: a Summary goes to EVERY LINE account of the family; everything else to the main contact only */ everyone?: boolean }): LineDelivery => {
        const fam = get().families.find((f) => f.id === familyId)
        const accounts = fam ? (extra?.everyone ? People.summaryAccountsOf(fam) : [People.mainLineAccount(fam)].filter((x): x is string => !!x)) : []
        if (accounts.length) {
          const post = (account: string) => fetch("/api/line/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: `line_${account}`, text, ...(extra?.meta ? { meta: extra.meta } : {}) }) })
            .then((r) => r.json() as Promise<{ ok: boolean; error?: string }>)
            .catch(() => ({ ok: false, error: "เรียก LINE API ไม่ได้" }))
          void Promise.all(accounts.map(post)).then((rs) => done(rs.some((r) => r.ok), rs.find((r) => !r.ok)?.error))
          return "sending"
        }
        // a Summary nobody ticked to receive is "no LINE" (it waits on the web / History), not a fake delivery
        if (extra?.everyone && fam?.parents.some((p) => p.summaryViaLine === false)) return "no_line"
        return fam?.parents.some((p) => p.lineLinked) ? "delivered" : "no_line"
      }
      /** a student's packages with their real end date (long leave + one class per quota leave) */
      const resolvedFor = (studentId: ID) => {
        const st = get()
        return Att.resolveEntitlements(st.entitlements.filter((e) => e.studentId === studentId), st.leaves, { sessions: st.sessions, attendance: st.attendance, classes: st.classes, holidays: st.holidays, branches: st.branches })
      }
      /** after a leave mark changes: put the student into the extra class(es) the quota bought, or take them back out */
      const syncMakeUp = (studentId: ID, before: Entitlement[]) => {
        const after = resolvedFor(studentId)
        for (const e of after) {
          const prev = before.find((x) => x.id === e.id)
          if (!prev || prev.to === e.to || !e.classIds.length) continue
          const st = get()
          const now = st.now()
          const [lo, hi] = e.to > prev.to ? [prev.to, e.to] : [e.to, prev.to]
          const inRange = (x: Session) => !!x.classId && e.classIds.includes(x.classId) && !x.cancelled && x.date > lo && x.date <= hi && Sch.sessionState(x, now) === "upcoming"
          const marked = new Set(st.attendance.filter((a) => a.studentId === studentId).map((a) => a.sessionId))
          set({
            sessions: st.sessions.map((x) =>
              !inRange(x) ? x
              : e.to > prev.to ? (x.studentIds.includes(studentId) ? x : { ...x, studentIds: [...x.studentIds, studentId] })
              : marked.has(x.id) ? x : { ...x, studentIds: x.studentIds.filter((y) => y !== studentId) },
            ),
          })
          log("class", [studentId], e.to > prev.to ? "ยืดวันเรียนจบ (ลาใช้โควตา)" : "ย้อนวันเรียนจบ", `${fmtDate(prev.to, { year: true })} → ${fmtDate(e.to, { year: true })}`, true)
        }
      }

      /** lead whose child this student is (created at test/trial approval or for the first invoice) */
      const leadOfStudent = (studentId: ID) => get().leads.find((l) => l.trialStudentId === studentId || l.convertedStudentId === studentId)
      const advanceLead = (leadId: ID, stage: LeadStage, extra: Partial<Lead> = {}) =>
        set((cur) => ({ leads: cur.leads.map((l) => (l.id === leadId ? { ...l, ...extra, stage: CRM.advanceStage(l.stage, stage) } : l)) }))

      /** quiet = part of a one-slip group: the caller sends one Force notice and one combined receipt */
      const confirmOne = (invoiceId: ID, paymentId: ID, forceRemark: string | undefined, quiet: boolean): Result<{ paid: boolean }> => {
        const s = get()
        const inv = s.invoices.find((x) => x.id === invoiceId)!
        const pay = inv.payments.find((p) => p.id === paymentId)!
        const forced = forceRemark !== undefined
        const r = forced ? Bill.canForceConfirmPayment(pay, s.me(), inv.branchId, forceRemark) : Bill.canConfirmPayment(pay, s.me(), inv.branchId)
        if (!r.ok) return r
        const payments = inv.payments.map((p) =>
          p.id === paymentId ? { ...p, confirmedBy: s.userId, forced: forced ? { by: s.userId, at: s.now().toISOString(), remark: forceRemark.trim() } : undefined } : p,
        )
        if (forced && !quiet) set({ notifications: [forceNotice(s, inv.branchId, "ยืนยันยอดเงิน", `${inv.number ?? ""} · ${fmtMoney(pay.amount)}`, forceRemark, `/billing?open=${inv.id}`), ...s.notifications] })
        const ctx = ctxOf(s, inv.branchId)
        const totals = Bill.invoiceTotals(inv, ctx)
        const paid = payments.filter((p) => p.confirmedBy).reduce((a, p) => a + p.amount, 0) >= totals.total
        let next: Invoice = { ...inv, payments }
        let { entitlements, classes, sessions } = s
        if (paid) {
          // owner 2026-11-05: confirming the pay slip = paid + the student joins the class right away; the RECEIPT is issued later
          // (issueReceipts) — it does not have to happen at the same moment
          next = { ...next, status: "paid" }
          // auto-claim: entitlement covers exactly the paid window (BL-19) and the student joins the class sessions in it
          const invBranch = s.branches.find((b) => b.id === inv.branchId)
          for (const l of totals.lines) {
            if (!l.course || !l.quote) continue
            // a Credit Course already has its package and seat — paying just links it to this invoice (owner 2026-11-19)
            const credited = l.line.creditId ? entitlements.find((e) => e.id === l.line.creditId && !e.invoiceId) : undefined
            if (credited) { entitlements = entitlements.map((e) => (e.id === credited.id ? { ...e, invoiceId: inv.id } : e)); continue }
            const en = entitlementOf(inv.studentId, inv.id, l, invBranch)
            if (en) entitlements = [...entitlements, en]
            ;({ classes, sessions } = joinLine(inv.studentId, l, classes, sessions))
          }
        }
        set({ invoices: s.invoices.map((x) => (x.id === invoiceId ? next : x)), entitlements, classes, sessions })
        log("billing", [inv.studentId], forced ? "Force ยืนยันยอดเงิน" : "ยืนยันยอดเงิน", `${inv.number} · ${fmtMoney(pay.amount)}${forced ? ` · เหตุผล: ${forceRemark!.trim()}` : ""}`)
        // payment confirmed = the lead is a student now — nobody has to press "convert" (owner 2026-09-28).
        // owner 2026-11-25: the FIRST confirmed payment is enough (any amount, e.g. one of several slips) — money has arrived, so Lead → Customer
        const lead = leadOfStudent(inv.studentId)
        if (lead && lead.stage !== "enrolled") {
          const stu = get().students.find((x) => x.id === inv.studentId)!
          if (!stu.familyId) {
            const familyId = ensureLeadFamily(lead, { studentName: stu.name })
            set((cur) => ({ students: cur.students.map((x) => (x.id === stu.id ? { ...x, familyId } : x)) }))
          }
          set((cur) => ({ leads: cur.leads.map((l) => (l.id === lead.id ? { ...l, stage: "enrolled", convertedStudentId: inv.studentId } : l)) }))
          log("profile", [inv.studentId], "ลงทะเบียนเป็นนักเรียน", `อัตโนมัติจากการยืนยันยอด ${inv.number} · Lead ${lead.name}`, true)
        }
        if (paid) {
          log("billing", [inv.studentId], "ชำระครบ", `${inv.number}${inv.lines.length ? " · ระบบเพิ่มเข้าคลาสอัตโนมัติ" : ""} · ยังไม่ออกใบเสร็จ`, true)
          // owner 2026-11-19: the family just paid — if a referrer was matched, the referrer's teachers earn the point (once per family)
          {
            const st = get(), fid = st.students.find((x) => x.id === inv.studentId)?.familyId
            const aw = fid ? Ref.awardFor(fid, st.families, st.students, st.classes, st.referralAwards, uid("ra"), st.now().toISOString()) : null
            if (aw) { set((cur) => ({ referralAwards: [...cur.referralAwards, aw] })); log("billing", [inv.studentId], "คะแนน Referral", `${aw.teacherIds.length} ครู · คนละ ${aw.share.toFixed(2)} คะแนน`) }
          }
        }
        return { ok: true, value: { paid } }
      }

      /** the lead's family: reuse one already on the same LINE (siblings), else create it from the lead;
       *  the lead's chats become that family's chats so invoices/summaries reach the same LINE */
      const ensureLeadFamily = (lead: Lead, child: { studentName: string; parentName?: string; parentPhone?: string }): ID => {
        const st = get()
        const existing = lead.lineUserId ? st.families.find((f) => f.lineUserId === lead.lineUserId) : undefined
        const family = existing ?? People.familyFromLead(lead, child, uid("fam"))
        set((cur) => ({
          families: existing ? cur.families : [...cur.families, family],
          conversations: cur.conversations.map((c) => (c.leadId === lead.id || (lead.lineUserId && c.id === `line_${lead.lineUserId}`) ? { ...c, familyId: family.id } : c)),
        }))
        return family.id
      }

      /** owner 2026-11-25 — ONE place per fact. The parent lives on the family file, a child on the Student record; the Lead keeps only the sale
       *  (courses · wished days · start · notes). `pushLeadToRecords` = after a Lead-side edit; `pullLeadsFor` = after a family / student edit. */
      const leadIsOpen = (l: Lead) => l.stage !== "enrolled" && l.stage !== "archived" && !l.winBackOf
      const pushLeadToRecords = (leadId: ID) => {
        const s0 = get()
        const lead0 = s0.leads.find((x) => x.id === leadId)
        if (!lead0 || !leadIsOpen(lead0)) return
        const kids = CRM.leadKids(lead0).map((k) => ({ ...k }))
        const need = CRM.kidsNeedingStudent(kids, s0.students)
        let familyId: ID | null = lead0.familyId && s0.families.some((f) => f.id === lead0.familyId) ? lead0.familyId : null
        if (!familyId && need.length) {
          const known = [lead0.trialStudentId, lead0.convertedStudentId, ...kids.map((k) => k.studentId)].map((id) => s0.students.find((x) => x.id === id)?.familyId).find((x): x is ID => !!x) ?? s0.conversations.find((c) => c.leadId === lead0.id)?.familyId ?? null
          familyId = known ?? ensureLeadFamily(lead0, { studentName: need[0].name })
        }
        const norm = (x?: string) => (x ?? "").trim().toLowerCase()
        const made: Student[] = []
        for (const k of need) {
          const mine = [...get().students, ...made].filter((x) => x.familyId === familyId)
          const found = mine.find((x) => norm(x.nickname) === norm(k.name) || norm(x.name) === norm(k.name))
          if (found) { k.studentId = found.id; continue }
          const st: Student = { id: uid("stu"), familyId, branchId: lead0.branchId, name: k.name.trim(), nickname: People.nicknameFrom(k.name), grade: k.grade, usesBus: false, createdAt: get().now().toISOString(), createdBranchId: lead0.branchId, targetSchools: k.targetSchools }
          if (People.validateStudent(st, toDateStr(get().now())).length) continue // not valid yet (e.g. a grade the branch lacks) — stays on the Lead until it is
          made.push(st); k.studentId = st.id
        }
        set((cur) => {
          const students = [...cur.students, ...made].map((st) => {
            const k = kids.find((x) => x.studentId === st.id)
            if (!k) return st
            const p = CRM.studentPatchFromKid(k, st)
            return p.nickname === st.nickname && p.name === st.name && p.grade === st.grade && JSON.stringify(p.targetSchools ?? null) === JSON.stringify(st.targetSchools ?? null) ? st : { ...st, ...p }
          })
          // the guardian the Lead names is the family's main guardian (the Lead never keeps its own copy once there is a family file)
          const families = familyId ? cur.families.map((f) => {
            if (f.id !== familyId || !lead0.name.trim()) return f
            const i = Math.max(0, f.parents.findIndex((p) => p.primary))
            const p = f.parents[i]
            const phone = People.formatPhone(lead0.phone)
            const lineId = lead0.lineId.trim() ? lead0.lineId.trim() : p?.lineId
            if (!p || (p.name === lead0.name && p.phone === phone && p.lineId === lineId)) return f
            return { ...f, parents: f.parents.map((x, k) => (k === i ? { ...x, name: lead0.name, phone, lineId } : x)) }
          }) : cur.families
          const stuIds = kids.map((k) => k.studentId).filter((x): x is ID => !!x)
          const lead = cur.leads.find((x) => x.id === leadId)!
          const linked = { ...lead, ...CRM.flatFromKids(kids), familyId: familyId ?? lead.familyId, trialStudentId: lead.trialStudentId ?? stuIds[0] ?? lead.trialStudentId }
          const fam = families.find((f) => f.id === linked.familyId)
          return { students, families, leads: cur.leads.map((x) => (x.id === leadId ? CRM.pullFromRecords(linked, fam, students) : x)) }
        })
      }
      const pullLeadsFor = (q: { familyId?: ID; studentId?: ID }) => {
        const s = get()
        const out = s.leads.map((l) => {
          if (l.winBackOf) return l
          const fid = l.familyId ?? [l.trialStudentId, l.convertedStudentId, ...(l.kids ?? []).map((k) => k.studentId)].map((id) => s.students.find((x) => x.id === id)?.familyId).find((x): x is ID => !!x)
          const hit = (q.familyId && fid === q.familyId) || (q.studentId && (l.kids ?? []).some((k) => k.studentId === q.studentId))
          return hit ? CRM.pullFromRecords(l, s.families.find((f) => f.id === fid), s.students) : l
        })
        if (out.some((l, i) => l !== s.leads[i])) set({ leads: out })
      }
      return {
      // owner 2026-10-20 ("เที่ยวรถ หายไปไหนหมด"): a browser with nothing saved yet starts with the same demo as a reset /
      // an upgrade — before, only those added the vans, drivers and bus riders, so a fresh tab showed no trips at all
      ...withInvoiceMonthDemo(withInvoiceFollowDemo(withFamilyNames(withBirthdayDemo(withLinkedCourseSummary(withTransportDemo(withLinkedFamilyDemo(buildSeed()))) as unknown as Store)))),
      userId: "u_nock",
      branchId: "br_thl",
      clockOffset: 0,
      referralAwards: [],
      formSends: [],
      formCancels: [],
      gradeRollovers: [],

      now: () => new Date(Date.now() + get().clockOffset),
      // roles / subjects of the branch picked in the top bar (owner 2026-10-09) — cached so selectors stay stable
      me: () => meAt(get().staff.find((s) => s.id === get().userId)!, get().branchId),
      setUser: (userId) => {
        const u = get().staff.find((s) => s.id === userId)!
        // Director / Super Admin may have no branch of their own — keep the current one (owner 2026-10-09)
        const cur = get().branchId
        set({ userId, branchId: inBranch(u, cur) ? cur : u.branchIds[0] ?? get().branches.find((b) => b.active && inBranch(u, b.id))?.id ?? cur })
      },
      setBranch: (branchId) => set({ branchId }),
      setClockOffset: (clockOffset) => set({ clockOffset }),
      parentRequests: [],
      seenParentRequests: [],
      openedAlerts: {},
      openAlert: (key, at) => set((s) => ({ openedAlerts: { ...(s.openedAlerts ?? {}), [`${s.userId}|${key}`]: at } })),

      syncParentRequests: (reqs) => {
        const s = get()
        const seen = new Set(s.seenParentRequests ?? [])
        const fresh = reqs.filter((r) => r.status === "new" && !seen.has(r.id))
        // polled every 20 s — write only when something changed (a write re-saves the whole store, and would undo
        // what another open tab just did)
        const key = (xs: ParentRequest[]) => xs.map((r) => `${r.id}:${r.status}:${r.handledAt ?? ""}`).join("|")
        if (!fresh.length && key(reqs) === key(s.parentRequests ?? [])) return []
        const notes = fresh.map((r) => Notif.notify({
          id: uid("no"), at: new Date(r.createdAt), kind: "parent_request",
          title: r.kind === "leave" ? `ผู้ปกครองแจ้งลา · ${r.studentNickname} ${r.sessions?.length ?? 0} คาบ` : r.kind === "return" ? `ผู้ปกครองอยากกลับมาเรียน · ${r.studentNickname}`
            : r.kind === "bus" ? `ผู้ปกครองขอ / ยกเลิกรอบรถ · ${r.studentNickname}` : r.kind === "home" ? `ผู้ปกครองปักหมุดบ้านสำหรับรถรับส่ง · ${r.studentNickname}` : `ผู้ปกครองแจ้งลาออก · ${r.studentNickname}`,
          body: r.kind === "return" ? `${r.startDate ? `อยากเริ่มราว ${fmtDate(r.startDate, { weekday: true })}` : "ยังไม่ระบุวัน"}${r.note ? ` — "${r.note}"` : ""} · โทรคุยแล้วกู้คืนนักเรียน จัดคลาส ออกใบแจ้งหนี้`
            : r.kind === "leave" ? `${r.sessions?.map((x) => `${fmtDate(x.date, { weekday: true })} ${x.start}`).join(" · ")}${r.note ? ` — "${r.note}"` : ""} · บันทึกลาที่หน้าแจ้งเตือน`
            // owner 2026-10-19: rides to add / cancel — approved from the card in the family's chat
            : r.kind === "home" ? `${r.home?.addressNote ?? "ตำแหน่งบ้านใหม่"}${r.note ? ` — "${r.note}"` : ""} · ตรวจแล้วบันทึกในแชท Inbox`
            : r.kind === "bus" ? `${(r.bus ?? []).map((x) => `${fmtDate(x.date, { weekday: true })} ${[x.pickup && `${x.pickup === "add" ? "+" : "✕"}รับ`, x.dropoff && `${x.dropoff === "add" ? "+" : "✕"}ส่ง`, x.adult && "+ผู้ปกครอง"].filter(Boolean).join(" ")}`).join(" · ")}${r.note ? ` — "${r.note}"` : ""} · อนุมัติในแชท Inbox`
            : `เรียนวันสุดท้าย ${fmtDate(r.lastDate!, { weekday: true })}${r.note ? ` — "${r.note}"` : ""} · รับเรื่องที่หน้าแจ้งเตือน แล้วโทรคุย`,
          audience: { roles: OFFICE_ROLES, branchId: r.branchId ?? s.students.find((x) => x.id === r.studentId)?.branchId },
        }))
        set({ parentRequests: reqs, seenParentRequests: [...seen, ...reqs.map((r) => r.id)].filter((x, i, a) => a.indexOf(x) === i).slice(-500), ...(notes.length ? { notifications: [...notes, ...s.notifications] } : {}) })
        return fresh
      },

      exitFromParent: (req) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        const stu = s.students.find((x) => x.id === req.studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        if (stu.archived) return fail("นักเรียนคนนี้ Archive ไปแล้ว")
        if (!req.lastDate) return fail("ไม่มีวันเรียนวันสุดท้าย")
        const at = s.now().toISOString()
        set({ students: s.students.map((x) => (x.id === stu.id ? { ...x, exit: { status: "answered", lastDate: req.lastDate!, sentAt: req.createdAt, sentBy: s.userId, fromParentRequest: req.id, reasonId: req.reasonIds?.[0], otherReasonIds: req.reasonIds?.slice(1), note: req.note } } : x)) })
        log("profile", [stu.id], "แจ้งออก", `ผู้ปกครองแจ้งทาง LINE · เรียนวันสุดท้าย ${fmtDate(req.lastDate)}${req.note ? ` · "${req.note}"` : ""} · รับเรื่องโดย ${s.me().nickname} ${fmtDate(at.slice(0, 10))}`)
        return OK
      },

      resetData: () => set({ ...withInvoiceMonthDemo(withInvoiceFollowDemo(withFamilyNames(withBirthdayDemo(withLinkedCourseSummary(withTransportDemo(withLinkedFamilyDemo(keepLineLinks(get(), buildSeed())))) as unknown as Store)))), clockOffset: 0 }),
      restartAsVisitor: (lineUserId) => set({ ...withFamilyNames(withBirthdayDemo(withLinkedCourseSummary(withTransportDemo(withLinkedFamilyDemo(keepLineLinks(withoutLineLink(get(), lineUserId), buildSeed())))) as unknown as Store)), clockOffset: 0 }),

      // ---------------- classes & sessions ----------------
      createClass: (d) => {
        const s = get()
        const perm = requirePerm(s.me(), "class.manage")
        if (!perm.ok) return perm
        const branch = s.branches.find((b) => b.id === d.branchId)!
        const issues = Sch.validateClass(d, { branch, staff: s.staff, sessions: s.sessions, holidays: s.holidays, now: s.now() })
        if (!Sch.canSave(issues, d.overrideReason)) return fail(issues.find((i) => i.level !== "warn")?.message ?? "ตรวจสอบข้อมูลอีกครั้ง")
        const teacherName = s.staff.find((t) => t.id === d.teacherId)?.nickname
        const klass: Klass = {
          id: uid("cl"), branchId: d.branchId, layout: d.layout,
          name: d.name.trim() || (d.layout === "teacher" ? `ครู${teacherName ?? "?"} · ${["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."][d.weekday]} ${d.start}` : `${Sch.subjectsOf(d).join(" + ")} ${d.grades.join(", ")}`.trim()),
          subject: d.subject,
          subjects: d.subjects && d.subjects.length > 1 ? d.subjects : undefined, grades: d.grades, kind: d.kind, type: d.type, courseId: d.courseId ?? null, teacherId: d.teacherId, coTeacherIds: d.coTeacherIds ?? [], roomId: d.roomId, weekday: d.weekday,
          start: d.start, minutes: d.minutes, startDate: d.startDate, active: true, studentIds: d.studentIds,
        }
        // a special-period class: from the period's first day (or later) to its last day, nothing outside
        const period = d.periodId ? branch.specialPeriods.find((p) => p.id === d.periodId) : undefined
        if (d.periodId && !period) return fail("ไม่พบช่วงเวลาพิเศษนี้")
        if (period) {
          if (d.startDate > period.to) return fail(`วันเริ่มเลยช่วง ${period.name} (${fmtDate(period.from)}–${fmtDate(period.to)}) ไปแล้ว`)
          Object.assign(klass, { periodId: period.id, startDate: d.startDate < period.from ? period.from : d.startDate })
        }
        const made = Sch.generateSessions(klass, s.holidays, () => uid("se"), undefined, period?.to)
        if (period && !made.length) return fail(`ไม่มีวัน${["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์"][klass.weekday]}ในช่วง ${period.name} ที่เหลืออยู่`)
        // regular classes created over a "pause" period sit out there from the start
        const synced = Sch.syncPeriodSessions(made, [klass], branch, toDateStr(s.now())).sessions
        const sessions = synced.filter((x) => !x.pausedBy)
        set({ classes: [...s.classes, klass], sessions: [...s.sessions, ...synced] })
        if (klass.studentIds.length) log("class", klass.studentIds, "เข้าคลาส", `${klass.name} (สร้างคลาสใหม่)`)
        return { ok: true, value: { klass, sessions: sessions.length } }
      },

      createClasses: (base, rows) => {
        const s = get()
        const perm = requirePerm(s.me(), "class.manage")
        if (!perm.ok) return perm
        if (!rows.length) return fail("เพิ่มวันและเวลาอย่างน้อย 1 แถว")
        const clash = Sch.overlappingRows(rows)[0]
        if (clash) return fail(`แถว ${clash[0] + 1} กับแถว ${clash[1] + 1} เป็นวันเดียวกันและเวลาทับกัน`)
        const branch = s.branches.find((b) => b.id === base.branchId)!
        // validate every row first — nothing is created unless all rows pass (or carry an override reason)
        for (const [i, r] of rows.entries()) {
          const issues = Sch.validateClass({ ...base, ...r }, { branch, staff: s.staff, sessions: s.sessions, holidays: s.holidays, now: s.now() })
          if (!Sch.canSave(issues, base.overrideReason)) return fail(`แถว ${i + 1}: ${issues.find((x) => x.level !== "warn")?.message ?? "ตรวจสอบข้อมูลอีกครั้ง"}`)
        }
        let sessions = 0
        for (const r of rows) {
          const res = get().createClass({ ...base, ...r })
          if (!res.ok) return res
          sessions += res.value.sessions
        }
        return { ok: true, value: { classes: rows.length, sessions } }
      },

      updateClass: (id, patch) => {
        const s = get()
        const perm = requirePerm(s.me(), "class.manage")
        if (!perm.ok) return perm
        const k = s.classes.find((c) => c.id === id)
        if (!k) return fail("ไม่พบคลาส")
        const { name, ...schedule } = patch
        const merged = { ...k, ...schedule }
        const branch = s.branches.find((b) => b.id === k.branchId)!
        const issues = Sch.validateClass({ ...merged, startDate: toDateStr(s.now()) }, { branch, staff: s.staff, sessions: s.sessions, holidays: s.holidays, ignoreClassId: id })
          .filter((i) => i.level === "block")
        if (issues.length) return fail(issues[0].message)
        const r = Sch.applyClassEdit(k, schedule, s.sessions, s.now(), s.attendance)
        set({ classes: s.classes.map((c) => (c.id === id ? { ...r.klass, name: name ?? c.name } : c)), sessions: r.sessions })
        return { ok: true, value: { changed: r.changed, kept: r.kept } }
      },

      // A11: deactivating cancels future sessions and removes them from reschedule targets
      deactivateClass: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "class.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("กรอกเหตุผล")
        let cancelled = 0
        const now = s.now()
        // NEGATIVE-ACTIONS.md §3: archive, never hard-delete. Every upcoming session is SOFT-cancelled (kept with a
        // reason) — the old code silently removed unmarked ones, which broke Report/history. Past sessions stay as-is.
        const sessions = s.sessions.map((x) => {
          if (x.classId !== id || x.cancelled || Sch.sessionState(x, now) !== "upcoming") return x
          cancelled++
          return { ...x, cancelled: true, cancelReason: reason.trim() }
        })
        set({ classes: s.classes.map((c) => (c.id === id ? { ...c, active: false, archived: { at: now.toISOString(), by: s.userId, reason: reason.trim() } } : c)), sessions })
        const k = s.classes.find((c) => c.id === id)
        log("class", k?.studentIds ?? [], "เก็บคลาสเข้าคลัง", `${k?.name ?? ""} · ยกเลิก ${cancelled} คาบที่ยังไม่เริ่ม · ${reason.trim()}`)
        return { ok: true, value: { cancelled } }
      },

      // NEGATIVE-ACTIONS.md §5: bring an archived class back. Soft-cancelled sessions stay cancelled (history) — the
      // admin regenerates the schedule from the calendar afterwards.
      restoreClass: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "class.manage")
        if (!perm.ok) return perm
        const k = s.classes.find((c) => c.id === id)
        if (!k) return fail("ไม่พบคลาส")
        set({ classes: s.classes.map((c) => (c.id === id ? { ...c, active: true, archived: undefined } : c)) })
        log("class", k.studentIds, "เอาคลาสกลับจากคลัง", `${k.name} · ตั้งคาบใหม่ได้จากปฏิทิน`)
        return OK
      },

      addSession: (input) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const branch = s.branches.find((b) => b.id === input.branchId)!
        if (Sch.isHoliday(input.date, input.branchId, s.holidays)) return fail("วันนั้นเป็นวันหยุด")
        const issues = Sch.validateClass(
          { ...input, kind: "other", type: "group", weekday: weekdayOf(input.date), startDate: input.date, overrideReason: "session" },
          { branch, staff: s.staff, sessions: s.sessions, holidays: s.holidays, now: s.now() },
        ).filter((i) => i.level === "block")
        if (issues.length) return fail(issues[0].message)
        const session: Session = { ...input, id: uid("se"), customized: true, cancelled: false }
        set({ sessions: [...s.sessions, session] })
        return { ok: true, value: session }
      },

      editSession: (id, patch) => {
        const s = get()
        const cur = s.sessions.find((x) => x.id === id)
        if (!cur) return fail("ไม่พบคาบเรียน")
        const perm = sessionManager(s, cur)
        if (!perm.ok) return perm
        if (cur.cancelled) return fail("คาบนี้ยกเลิกแล้ว")
        if (Sum.sessionLocked(cur.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        const next = Sch.editSingleSession(cur, patch)
        const branch = s.branches.find((b) => b.id === cur.branchId)!
        const after = s.sessions.map((x) => (x.id === id ? next : x))
        const clash = Sch.introducedConflicts(s.sessions, after, [id], branch, s.staff).added[0]
        if (clash) return fail(clash.message)
        set({ sessions: after, assessments: Forms.assessmentsFollowSessions(s.assessments, after), ...(perm.viaTeacher ? { notifications: [teacherEditNotice(s, cur, "แก้คาบเรียน"), ...s.notifications] } : {}) })
        return OK
      },

      // drag & drop: validates the resulting schedule before saving
      moveSession: (id, target, scope) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const src = s.sessions.find((x) => x.id === id)
        if (!src) return fail("ไม่พบคาบเรียน")
        const now = s.now()
        if (src.cancelled) return fail("คาบนี้ยกเลิกแล้ว")
        if (Sum.sessionLocked(src.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        const branch = s.branches.find((b) => b.id === src.branchId)!
        const moved = { ...src, date: target.date, start: target.start }
        if (at(target.date, target.start) < now) return fail("ย้ายไปเวลาที่ผ่านมาแล้วไม่ได้")
        const hours = branch.hours[weekdayOf(target.date)]
        if (!hours) return fail("สาขาปิดวันนั้น")
        if (toMinutes(target.start) < toMinutes(hours.open) || toMinutes(target.start) + moved.minutes > toMinutes(hours.close)) return fail(`อยู่นอกเวลาเปิดสาขา (${hours.open}–${hours.close})`)
        if (Sch.isHoliday(target.date, branch.id, s.holidays)) return fail("วันนั้นเป็นวันหยุด")
        const r = Sch.moveSession(s.sessions, id, target, scope, now, s.attendance)
        const { added, remaining } = Sch.introducedConflicts(s.sessions, r.sessions, r.movedIds, branch, s.staff)
        if (added[0]) return fail(`ย้ายไม่ได้ — ${added[0].message}`)
        set({
          sessions: r.sessions,
          assessments: Forms.assessmentsFollowSessions(s.assessments, r.sessions),
          classes: r.classPatch && src.classId ? s.classes.map((c) => (c.id === src.classId ? { ...c, ...r.classPatch } : c)) : s.classes,
        })
        return { ok: true, value: { moved: r.movedIds.length, kept: r.kept }, warnings: [...new Set(remaining.map((c) => `ยังชนอยู่ (ปัญหาเดิม): ${c.message}`))] }
      },

      updateSessionTeachers: (id, teacherId, coTeacherIds, scope) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const src = s.sessions.find((x) => x.id === id)
        if (!src) return fail("ไม่พบคาบเรียน")
        const now = s.now()
        const allowed = Sch.canChangeTeachers(src, now)
        if (!allowed.ok) return allowed
        if (Sum.sessionLocked(src.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        if (!teacherId && coTeacherIds.length) return fail("เลือกครูหลักก่อน")
        const co = coTeacherIds.filter((t) => t !== teacherId)
        const inactive = [teacherId, ...co].map((t) => s.staff.find((x) => x.id === t)).find((t) => t && !t.active)
        if (inactive) return fail(`${inactive.nickname} ไม่ได้ทำงานแล้ว`)
        const r = Sch.applyToSessions(s.sessions, id, scope, (x) => ({ ...x, teacherId, coTeacherIds: co }), (x) => Sch.editableByClass(x, now, s.attendance))
        const branch = s.branches.find((b) => b.id === src.branchId)!
        const clash = Sch.introducedConflicts(s.sessions, r.sessions, r.changedIds, branch, s.staff, ["teacher"]).added[0]
        if (clash) return fail(`เปลี่ยนไม่ได้ — ${clash.message}`)
        set({
          sessions: r.sessions,
          classes: scope === "following" && src.classId ? s.classes.map((c) => (c.id === src.classId ? { ...c, teacherId, coTeacherIds: co } : c)) : s.classes,
        })
        return { ok: true, value: { changed: r.changedIds.length, kept: r.kept } }
      },

      addStudentToSession: (id, studentId, scope) => {
        const s = get()
        const src = s.sessions.find((x) => x.id === id)!
        const perm = sessionManager(s, src)
        if (!perm.ok) return perm
        const now = s.now()
        if (src.cancelled) return fail("คาบนี้ยกเลิกแล้ว")
        if (Sum.sessionLocked(src.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        if (src.studentIds.includes(studentId)) return fail("นักเรียนอยู่ในคาบนี้แล้ว")
        const klass = s.classes.find((c) => c.id === src.classId)
        const cap = klass ? Sch.CAPACITY[klass.type] : Sch.CAPACITY.group
        const stu = s.students.find((x) => x.id === studentId)!
        const r = Sch.applyToSessions(
          s.sessions, id, scope,
          (x) => ({ ...x, studentIds: [...x.studentIds, studentId] }),
          (x) => Sch.sessionState(x, now) === "upcoming" && !x.studentIds.includes(studentId),
        )
        const warnings: string[] = []
        // any student can join any class (owner 2026-09-30) — the admin is only told what doesn't fit
        if (src.studentIds.length + 1 > cap) warnings.push(`${klass?.type === "single" ? "คลาสเรียนเดี่ยว" : "คาบนี้"}มี ${src.studentIds.length + 1} คนแล้ว — แนะนำไม่เกิน ${cap} คน`)
        // F8 (owner 2026-10-09): no grade warning here — NA leaves it to the admin, Liclass runs mixed-grade classes
        if (!src.trial && !Att.coveringEntitlement(studentId, src, s.entitlements))
          warnings.push(`${stu.nickname} ยังไม่ได้จ่ายค่าเรียนสำหรับคาบนี้ — ออกใบแจ้งหนี้ที่หน้าการเงิน`)
        if (r.kept) warnings.push(`ข้าม ${r.kept} คาบที่เริ่มไปแล้ว`)
        set({
          sessions: r.sessions,
          classes: scope === "following" && klass ? s.classes.map((c) => (c.id === klass.id && !c.studentIds.includes(studentId) ? { ...c, studentIds: [...c.studentIds, studentId] } : c)) : s.classes,
          ...(perm.viaTeacher ? { notifications: [teacherEditNotice(s, src, `เพิ่ม ${stu.nickname} เข้าคาบ`), ...s.notifications] } : {}),
        })
        log("class", [studentId], scope === "following" && klass ? "เข้าคลาส" : "เข้าคาบ", `${klass?.name ?? src.subject} · ${fmtDate(src.date)} ${src.start}${r.changedIds.length > 1 ? ` · ${r.changedIds.length} คาบ` : ""}${src.trial ? " · ทดลองเรียน" : ""}`)
        return { ok: true, value: { changed: r.changedIds.length }, warnings }
      },

      // A10: adding a holiday shows affected sessions and can cancel them in one go
      addHoliday: (h, cancelAffected, repeatYears = 0) => {
        const s = get()
        const perm = holidayPerm(s, h.branchId)
        if (!perm.ok) return perm
        const err = Cfg.validateHoliday(h)
        if (err) return fail(err)
        // owner 2026-11-09: one day can be a holiday for each brand separately — only the same brand (or "both") clashes
        const clash = (date: DateStr) => s.holidays.some((x) => x.date === date && x.branchId === h.branchId && (x.brand === h.brand || !x.brand || !h.brand))
        if (clash(h.date)) return fail("มีวันหยุดวันนี้แล้ว")
        const years = Array.from({ length: Math.max(0, Math.min(10, Math.floor(repeatYears))) }, (_, i) => Number(h.date.slice(0, 4)) + i + 1)
        const dates = [h.date, ...Sch.sameDayInYears(h.date, years).filter((d) => !clash(d))]
        const seriesId = dates.length > 1 ? uid("hs") : undefined
        const rows: Holiday[] = dates.map((date) => ({ ...h, date, name: h.name.trim(), id: uid("hol"), ...(seriesId ? { seriesId } : {}) }))
        const affected = dates.flatMap((d) => Sch.holidayImpact(d, h.branchId, s.sessions, h.openBranchIds, h.brand))
        set({ holidays: [...s.holidays, ...rows], ...closeDay(s, affected, h.name, h.date, cancelAffected, h.branchId) })
        return { ok: true, value: { affected: affected.length, created: rows.length } }
      },

      updateHoliday: (id, patch, scope = "one") => {
        const s = get()
        const cur = s.holidays.find((h) => h.id === id)
        if (!cur) return fail("ไม่พบวันหยุด")
        const perm = holidayPerm(s, cur.branchId)
        if (!perm.ok) return perm
        const { brand, ...rest } = patch
        const next = { ...cur, ...rest, name: patch.name.trim(), brand: cur.branchId === null ? brand : undefined }
        const err = Cfg.validateHoliday(next)
        if (err) return fail(err)
        if (s.holidays.some((x) => x.id !== id && x.date === next.date && x.branchId === next.branchId && (x.brand === next.brand || !x.brand || !next.brand))) return fail("มีวันหยุดวันนี้แล้ว")
        const together = (x: Holiday) => scope === "series" && cur.seriesId && x.seriesId === cur.seriesId
        set({ holidays: s.holidays.map((h) => (h.id === id ? next : together(h) ? { ...h, name: next.name, category: next.category, brand: next.brand } : h)) })
        return OK
      },

      removeHoliday: (id, scope = "one") => {
        const s = get()
        const cur = s.holidays.find((h) => h.id === id)
        if (!cur) return fail("ไม่พบวันหยุด")
        const perm = holidayPerm(s, cur.branchId)
        if (!perm.ok) return perm
        // the whole series: this year's row and the ones after it — years already past stay as history
        const gone = (h: Holiday) => h.id === id || (scope === "series" && !!cur.seriesId && h.seriesId === cur.seriesId && h.date >= cur.date)
        set({ holidays: s.holidays.filter((h) => !gone(h)) })
        return OK
      },

      loadThaiHolidayMock: () => {
        const s = get()
        const perm = holidayPerm(s, null)
        if (!perm.ok) return perm
        const year = s.now().getFullYear()
        const rows: Holiday[] = []
        const taken = (date: DateStr) => s.holidays.some((x) => x.date === date && x.branchId === null) || rows.some((x) => x.date === date)
        for (const [name, md] of Cfg.THAI_HOLIDAYS_FIXED) {
          const seriesId = uid("hs")
          for (const date of Sch.sameDayInYears(`${year}-${md}`, Array.from({ length: 6 }, (_, i) => year + i))) {
            if (!taken(date)) rows.push({ id: uid("hol"), branchId: null, date, name, category: "traditional", seriesId })
          }
        }
        for (const [name, date] of Cfg.THAI_HOLIDAYS_MOVING) if (date.slice(0, 4) >= String(year) && !taken(date)) rows.push({ id: uid("hol"), branchId: null, date, name, category: "traditional" })
        if (rows.length) set({ holidays: [...s.holidays, ...rows] })
        return { ok: true, value: { added: rows.length } }
      },

      extendHolidaySeries: (throughYear) => {
        const s = get()
        const add = Sch.missingSeriesRows(s.holidays, throughYear).map((h) => ({ ...h, id: uid("hol") }))
        if (add.length) set({ holidays: [...s.holidays, ...add] })
        return add.length
      },

      setHolidayOpen: (holidayId, branchId, open, cancelAffected) => {
        const s = get()
        const perm = holidayPerm(s, branchId)
        if (!perm.ok) return perm
        const h = s.holidays.find((x) => x.id === holidayId)
        if (!h || h.branchId !== null) return fail("เปิด/ปิดได้เฉพาะวันหยุดของบริษัท — วันหยุดของสาขาให้ลบแทน")
        const openIds = open ? [...new Set([...(h.openBranchIds ?? []), branchId])] : (h.openBranchIds ?? []).filter((x) => x !== branchId)
        // closing again: the day's sessions at this branch are hit, same as adding a holiday
        const affected = open ? [] : Sch.holidayImpact(h.date, branchId, s.sessions)
        set({ holidays: s.holidays.map((x) => (x.id === holidayId ? { ...x, openBranchIds: openIds } : x)), ...closeDay(s, affected, h.name, h.date, cancelAffected, branchId) })
        return { ok: true, value: { affected: affected.length } }
      },

      saveFamily: (f) => {
        const s = get()
        const perm = requirePerm(s.me(), "family.manage")
        if (!perm.ok) return perm
        const errs = People.validateFamily(f)
        if (errs.length) return fail(errs[0].message)
        const clean = { ...f, parents: f.parents.map(People.cleanParent) }
        set({ families: s.families.some((x) => x.id === f.id) ? s.families.map((x) => (x.id === f.id ? clean : x)) : [...s.families, clean] })
        pullLeadsFor({ familyId: f.id })
        return { ok: true, value: clean }
      },

      // NEGATIVE-ACTIONS.md §2–3: Family had no negative action at all. A family with any student (archived counts) is
      // kept — archive it; a truly empty family can be hard-deleted (UI puts the math gate before this call).
      archiveFamily: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "family.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("กรอกเหตุผลที่เก็บครอบครัวนี้เข้าคลัง")
        const fam = s.families.find((x) => x.id === id)
        if (!fam) return fail("ไม่พบครอบครัว")
        set({ families: s.families.map((x) => (x.id === id ? { ...x, archived: { at: s.now().toISOString(), by: s.userId, reason: reason.trim() } } : x)) })
        log("profile", [], "เก็บครอบครัวเข้าคลัง", `${People.familyDisplay(fam.name)} · ${reason.trim()}`)
        return OK
      },

      restoreFamily: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "family.manage")
        if (!perm.ok) return perm
        set({ families: s.families.map((x) => (x.id === id ? { ...x, archived: undefined } : x)) })
        return OK
      },

      deleteFamily: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "family.manage")
        if (!perm.ok) return perm
        const fam = s.families.find((x) => x.id === id)
        if (!fam) return fail("ไม่พบครอบครัว")
        // no dead-ends: a family with any student (even archived) cannot be deleted — point to archive instead
        const blocked = Neg.canDeleteFamily(id, s.students)
        if (blocked) return fail(blocked)
        set({ families: s.families.filter((x) => x.id !== id) })
        log("profile", [], "ลบครอบครัว", People.familyDisplay(fam.name))
        return OK
      },

      generateLineCode: (familyId) => {
        const s = get()
        const perm = requirePerm(s.me(), "family.manage")
        if (!perm.ok) return perm
        const code = People.newLineCode(s.now())
        set({ families: s.families.map((f) => (f.id === familyId ? { ...f, lineCode: code } : f)) })
        return { ok: true, value: { code: code.code } }
      },

      // prototype only: pretend the parent sent the code to the LINE OA
      simulateLineLink: (familyId, parentIndex) => {
        const s = get()
        const f = s.families.find((x) => x.id === familyId)!
        const r = People.lineCodeValid(f, s.now())
        if (!r.ok) return r
        set({ families: s.families.map((x) => (x.id === familyId ? { ...x, lineCode: undefined, parents: x.parents.map((p, i) => (i === parentIndex ? { ...p, lineLinked: true } : p)) } : x)) })
        return OK
      },

      saveStudent: (input) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        const st = People.cleanStudent(input)
        const errs = People.validateStudent(st, toDateStr(s.now()))
        if (errs.length) return fail(errs[0].message)
        const prev = s.students.find((x) => x.id === st.id)
        // owner 2026-10-21: a new student added by hand says where they came from — and gets a lead if they have none
        const hasLead = s.leads.some((l) => l.convertedStudentId === st.id || l.trialStudentId === st.id)
        if (!prev && !st.source && !hasLead) return fail("เลือกว่ามาจากช่องทางไหน")
        set({ students: prev ? s.students.map((x) => (x.id === st.id ? st : x)) : [...s.students, st] })
        if (!prev && st.source && !hasLead) set((cur) => ({ leads: [...cur.leads, CRM.leadForNewStudent(st, st.source!, { id: uid("ld"), by: s.userId, iso: s.now().toISOString() })] }))
        if (!prev) log("profile", [st.id], "สร้างนักเรียน", `${st.nickname} · ${st.grade} · สาขา${s.branches.find((b) => b.id === st.createdBranchId)?.name ?? ""}`)
        else {
          const changes = People.studentChanges(prev, st, (id) => s.families.find((f) => f.id === id)?.name ?? "—")
          if (changes.length) log("profile", [st.id], "แก้ข้อมูล", changes.join(" · "))
        }
        pullLeadsFor({ studentId: st.id, familyId: st.familyId ?? undefined })
        return { ok: true, value: st }
      },

      archiveStudent: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("ใส่เหตุผลที่นักเรียนเลิกเรียน")
        const stu = s.students.find((x) => x.id === id)
        if (!stu) return fail("ไม่พบนักเรียน")
        const today = toDateStr(s.now())
        // leaving: out of every class and every session that hasn't started — history stays
        let { classes, sessions } = s
        classes.filter((k) => k.studentIds.includes(id)).forEach((k) => {
          const r = Att.removeFromClass(k, id, sessions, s.now())
          classes = classes.map((c) => (c.id === k.id ? r.klass : c))
          sessions = r.sessions
        })
        sessions = sessions.map((x) => (x.date >= today && x.studentIds.includes(id) && Sch.sessionState(x, s.now()) === "upcoming" ? { ...x, studentIds: x.studentIds.filter((y) => y !== id) } : x))
        set({ students: s.students.map((x) => (x.id === id ? { ...x, archived: { at: s.now().toISOString(), by: s.userId, reason: reason.trim() } } : x)), classes, sessions })
        log("profile", [id], "Archive (เลิกเรียน)", reason.trim())
        return OK
      },

      restoreStudent: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        // owner 2026-11-26: Restore the family alone (children stay archived — they come back one by one) OR start from a child: the moment one child is back, an archived family comes back by itself
        const famId = s.students.find((x) => x.id === id)?.familyId
        const famBack = !!famId && s.families.some((f) => f.id === famId && f.archived)
        set({
          students: s.students.map((x) => (x.id === id ? { ...x, archived: undefined } : x)),
          ...(famBack ? { families: s.families.map((f) => (f.id === famId ? { ...f, archived: undefined } : f)) } : {}),
        })
        if (famBack) log("profile", [id], "เอาครอบครัวกลับจากคลัง", "นักเรียนคนแรกกลับมาเรียน — ครอบครัวกลับมาเอง")
        log("profile", [id], "กลับมาเรียน", "ยกเลิก Archive — เพิ่มเข้าคลาสใหม่ได้จากปฏิทิน/ใบแจ้งหนี้")
        return OK
      },

      addCalendarNote: (sessionId, studentId, text, kind) => {
        const s = get()
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se) return fail("ไม่พบคาบเรียน")
        const me = s.me()
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("เขียน Note ได้เฉพาะคาบที่คุณสอน")
        const t = CN.cleanNote(text)
        if (!t.ok) return t
        const where = CN.noteTarget(se, kind)
        if (!where.ok) return where
        set({ calendarNotes: [...s.calendarNotes, { id: uid("cn"), studentId, kind, ...where.value, text: t.value, by: s.userId, at: s.now().toISOString() }] })
        log("note", [studentId], `เพิ่ม Note ${CN.NOTE_KIND_LABEL[kind]}`, `${se.subject} ${fmtDate(se.date)} ${se.start} · ${t.value.slice(0, 80)}`)
        return OK
      },

      editCalendarNote: (noteId, sessionId, text, kind) => {
        const s = get()
        const n = s.calendarNotes.find((x) => x.id === noteId)
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!n || !se) return fail("ไม่พบ Note")
        const me = s.me()
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id) && n.by !== me.id) return fail("แก้ Note ได้เฉพาะคาบที่คุณสอน")
        const t = CN.cleanNote(text)
        if (!t.ok) return t
        const where = kind === n.kind ? { ok: true as const, value: { sessionId: n.sessionId, classId: n.classId } } : CN.noteTarget(se, kind)
        if (!where.ok) return where
        set({ calendarNotes: s.calendarNotes.map((x) => (x.id === noteId ? { ...x, kind, ...where.value, text: t.value, editedBy: s.userId, editedAt: s.now().toISOString() } : x)) })
        log("note", [n.studentId], "แก้ Note", `${CN.NOTE_KIND_LABEL[kind]} · ${t.value.slice(0, 80)}`)
        return OK
      },

      deleteCalendarNote: (noteId, sessionId) => {
        const s = get()
        const n = s.calendarNotes.find((x) => x.id === noteId)
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!n || !se) return fail("ไม่พบ Note")
        const me = s.me()
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id) && n.by !== me.id) return fail("ลบ Note ได้เฉพาะคาบที่คุณสอน")
        set({ calendarNotes: s.calendarNotes.filter((x) => x.id !== noteId) })
        log("note", [n.studentId], "ลบ Note", `${CN.NOTE_KIND_LABEL[n.kind]} · ${n.text.slice(0, 80)}`)
        return OK
      },

      addStudentNote: (studentId, text, sessionId) => {
        const s = get()
        if (!can(s.me(), "student.view")) return fail("คุณไม่มีสิทธิ์")
        if (!text.trim()) return fail("พิมพ์โน้ตก่อน")
        const body = text.trim()
        // owner Row 12 (2026-10-28): a note written on a class session pings that session's teacher(s) — they teach
        // from it (e.g. "เรียนเลขด้วยชีตภาษาอังกฤษ"). The writer is never notified about their own note (fromId).
        const se = sessionId ? s.sessions.find((x) => x.id === sessionId) : undefined
        const teacherIds = Notif.noteRecipients(se, s.userId)
        const stu = s.students.find((x) => x.id === studentId)
        const notes = teacherIds.length
          ? [Notif.notify({ id: uid("no"), at: s.now(), kind: "student_note", href: se ? `/calendar?sessionId=${se.id}` : `/students?open=${studentId}`, title: `โน้ตถึงครู · ${stu?.nickname ?? "นักเรียน"}`, body: `${se ? `${se.subject} ${fmtDate(se.date)} · ` : ""}${body}`, fromId: s.userId, audience: { staffIds: teacherIds } })]
          : []
        set({ notes: [...s.notes, { id: uid("nt"), studentId, by: s.userId, at: s.now().toISOString(), text: body, sessionId }], ...(notes.length ? { notifications: [...notes, ...s.notifications] } : {}) })
        log("note", [studentId], "เพิ่มโน้ต", body.slice(0, 80))
        return OK
      },

      saveStaff: (st) => {
        const s = get()
        const perm = requirePerm(s.me(), "staff.manage")
        if (!perm.ok) return perm
        const errs = People.validateStaff(st, s.staff, st.id)
        if (errs.length) return fail(errs[0].message)
        const clean = st.canLogin ? st : { ...st, email: st.email || undefined }
        set({ staff: s.staff.some((x) => x.id === st.id) ? s.staff.map((x) => (x.id === st.id ? clean : x)) : [...s.staff, clean] })
        return { ok: true, value: clean }
      },

      addStaffNote: (staffId, text) => {
        const s = get()
        const perm = requirePerm(s.me(), "staff.manage")
        if (!perm.ok) return perm
        if (!text.trim()) return fail("พิมพ์โน้ตก่อน")
        const note = { id: uid("sn"), at: s.now().toISOString(), by: s.userId, text: text.trim() }
        set({ staff: s.staff.map((x) => (x.id === staffId ? { ...x, notes: [note, ...(x.notes ?? [])] } : x)) })
        return OK
      },

      // F2 + S6: hand over future sessions first, never lock the school out
      deactivateStaff: (id, replacementId) => {
        const s = get()
        const perm = requirePerm(s.me(), "staff.manage")
        if (!perm.ok) return perm
        const target = s.staff.find((x) => x.id === id)!
        const guard = canDeactivateStaff(target, s.me(), s.staff)
        if (!guard.ok) return guard
        const future = People.futureSessionsOf(id, s.sessions, toDateStr(s.now()))
        if (future.length && !replacementId) return fail(`ยังมี ${future.length} คาบในอนาคต — เลือกครูแทนก่อน`)
        const ids = new Set(future.map((x) => x.id))
        const swap = (x: { teacherId: ID | null; coTeacherIds: ID[] }) => ({
          teacherId: x.teacherId === id ? replacementId : x.teacherId,
          coTeacherIds: x.coTeacherIds.filter((c) => c !== id && c !== replacementId),
        })
        set({
          staff: s.staff.map((x) => (x.id === id ? { ...x, active: false, archived: { at: s.now().toISOString(), by: s.userId, reason: "ปิดบัญชีพนักงาน (ออกจากงาน)" } } : x)),
          sessions: s.sessions.map((x) => (ids.has(x.id) ? { ...x, ...swap(x) } : x)),
          classes: s.classes.map((c) => (c.teacherId === id || c.coTeacherIds.includes(id) ? { ...c, ...swap(c) } : c)),
        })
        return { ok: true, value: { reassigned: future.length } }
      },

      // NEGATIVE-ACTIONS.md §4: hand over A→B as its own action — reassign every future session + class, A stays active.
      transferStaffWork: (fromId, toId, fromDate) => {
        const s = get()
        const perm = requirePerm(s.me(), "staff.manage")
        if (!perm.ok) return perm
        if (fromId === toId) return fail("เลือกผู้รับงานคนอื่น")
        const from = s.staff.find((x) => x.id === fromId)
        const to = s.staff.find((x) => x.id === toId)
        if (!from || !to) return fail("ไม่พบพนักงาน")
        if (!to.active) return fail("ผู้รับงานต้องเป็นพนักงานที่ยังใช้งานอยู่")
        const today = toDateStr(s.now())
        const eff = fromDate && fromDate > today ? fromDate : today // never rewrites the past — those classes stay with A (pay + history)
        const future = People.futureSessionsOf(fromId, s.sessions, eff)
        const ids = new Set(future.map((x) => x.id))
        const swap = (x: { teacherId: ID | null; coTeacherIds: ID[] }) => ({
          teacherId: x.teacherId === fromId ? toId : x.teacherId,
          coTeacherIds: x.coTeacherIds.map((c) => (c === fromId ? toId : c)).filter((c, i, a) => a.indexOf(c) === i),
        })
        // open leads A was following (not yet enrolled / archived) go to B too
        const openLeads = s.leads.filter((l) => l.assigneeId === fromId && l.stage !== "enrolled" && l.stage !== "archived")
        const leadIds = new Set(openLeads.map((l) => l.id))
        set({
          sessions: s.sessions.map((x) => (ids.has(x.id) ? { ...x, ...swap(x) } : x)),
          classes: s.classes.map((c) => (c.teacherId === fromId || c.coTeacherIds.includes(fromId) ? { ...c, ...swap(c) } : c)),
          leads: s.leads.map((l) => (leadIds.has(l.id) ? { ...l, assigneeId: toId } : l)),
        })
        log("class", [], "โอนงานครู", `${from.nickname} → ${to.nickname} · ${future.length} คาบ (ตั้งแต่ ${eff}) · ${openLeads.length} Lead`)
        return { ok: true, value: { reassigned: future.length, leads: openLeads.length } }
      },

      reactivateStaff: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "staff.manage")
        if (!perm.ok) return perm
        set({ staff: s.staff.map((x) => (x.id === id ? { ...x, active: true, archived: undefined } : x)) })
        return OK
      },

      saveCourse: (input) => {
        const s = get()
        const perm = requirePerm(s.me(), "course.manage")
        if (!perm.ok) return perm
        const branch = s.branches.find((b) => b.id === input.branchId)!
        // blank name → "[Subject + Grade]" default, like staging
        const c: Course = { ...input, name: input.name.trim() || CourseR.defaultCourseName(input.subjects, input.grades), duration: input.unit === "month" ? 1 : input.duration }
        // owner 2026-12-03: a course always has a thumbnail — a new one gets a picture no other course of the branch uses
        if (!c.thumb) c.thumb = assignThumb(c.id, s.courses.filter((x) => x.branchId === c.branchId && x.id !== c.id).map((x) => x.thumb))
        if (!CourseR.needsPriceReason(branch, c)) delete c.priceReason
        const err = CourseR.validateCourse(branch, c)
        if (err) return fail(err)
        set({ courses: s.courses.some((x) => x.id === c.id) ? s.courses.map((x) => (x.id === c.id ? c : x)) : [...s.courses, c] })
        return { ok: true, value: c }
      },

      duplicateCourse: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "course.manage")
        if (!perm.ok) return perm
        const src = s.courses.find((c) => c.id === id)
        if (!src) return fail("ไม่พบคอร์ส")
        const newId = uid("co")
        const copy: Course = { ...src, id: newId, name: `${src.name} (สำเนา)`, thumb: assignThumb(newId, s.courses.filter((x) => x.branchId === src.branchId).map((x) => x.thumb)) ?? src.thumb }
        set({ courses: [...s.courses, copy] })
        return { ok: true, value: copy }
      },

      // NEGATIVE-ACTIONS.md: course that was sold → เก็บเข้าคลัง (the unified status; replaces the old active-only "ปิดขาย").
      archiveCourse: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "course.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("กรอกเหตุผลที่เก็บคอร์สเข้าคลัง")
        const course = s.courses.find((c) => c.id === id)
        if (!course) return fail("ไม่พบคอร์ส")
        const next: Course = { ...course, active: false, archived: { at: s.now().toISOString(), by: s.userId, reason: reason.trim() } }
        set({ courses: s.courses.map((c) => (c.id === id ? next : c)) })
        log("profile", [], "เก็บคอร์สเข้าคลัง", `${course.name} · ${reason.trim()}`)
        return { ok: true, value: next }
      },

      restoreCourse: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "course.manage")
        if (!perm.ok) return perm
        const course = s.courses.find((c) => c.id === id)
        if (!course) return fail("ไม่พบคอร์ส")
        const next: Course = { ...course, active: true, archived: undefined }
        set({ courses: s.courses.map((c) => (c.id === id ? next : c)) })
        return { ok: true, value: next }
      },

      // owner 2026-11-10 (sheet row 22): delete a course added by mistake — only when nothing has ever used it
      deleteCourse: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "course.manage")
        if (!perm.ok) return perm
        const course = s.courses.find((c) => c.id === id)
        if (!course) return fail("ไม่พบคอร์ส")
        const blocked = CourseR.canDeleteCourse(course, { entitlements: s.entitlements, invoices: s.invoices, classes: s.classes })
        if (blocked) return fail(blocked)
        set({ courses: s.courses.filter((c) => c.id !== id) })
        return { ok: true, value: course }
      },

      saveBranch: (b) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const err = Cfg.validateBranchInfo(b) ?? Cfg.validateHours(b.hours) ?? Cfg.validateSpecialPeriods(b.specialPeriods) ?? Cfg.validateDurations([...b.packageDurations.hour, ...b.packageDurations.week])
        if (err) return fail(err)
        if (s.branches.some((x) => x.id !== b.id && x.code === b.code)) return fail(`รหัสสาขา ${b.code} ถูกใช้แล้ว`)
        const removedRooms = s.branches.find((x) => x.id === b.id)!.rooms.filter((r) => !b.rooms.some((n) => n.id === r.id))
        const inUse = removedRooms.find((r) => s.sessions.some((x) => x.roomId === r.id && !x.cancelled && x.date >= toDateStr(s.now())))
        if (inUse) return fail(`ลบ${inUse.name}ไม่ได้ — ยังมีคาบที่ใช้ห้องนี้`)
        // special periods switched on/off, removed or set to pause regular classes → sessions follow (owner 2026-10-01)
        // a longer period gives its classes the sessions they are missing (owner 2026-10-09)
        const filled = Sch.fillPeriodClasses(s.sessions, s.classes, b, s.holidays, toDateStr(s.now()), () => uid("se"))
        const sync = Sch.syncPeriodSessions([...s.sessions, ...filled], s.classes, b, toDateStr(s.now()))
        set({ branches: s.branches.map((x) => (x.id === b.id ? b : x)), sessions: sync.sessions })
        // owner 2026-11-25: weekly / monthly students get a Credit for every session the school stops — made by itself, taken back by itself when the session returns
        const creditNow = s.now().toISOString()
        const periodIds = [...new Set([...b.specialPeriods.map((p) => p.id), ...(s.sessionCredits ?? []).filter((c) => c.branchId === b.id).map((c) => c.periodId)])]
        let ledger = s.sessionCredits ?? []
        let creditMade = 0
        const creditFlagged: SessionCredit[] = []
        for (const pid of periodIds) {
          const period = b.specialPeriods.find((p) => p.id === pid) ?? ({ id: pid, active: false, pauseCause: "school" } as SpecialPeriod)
          const r = SCredit.syncPeriodCredits(ledger, period, { sessions: sync.sessions, entitlements: s.entitlements, courses: s.courses, classes: s.classes }, () => uid("cr"), creditNow)
          ledger = r.credits; creditMade += r.created; creditFlagged.push(...r.flagged)
        }
        if (ledger !== (s.sessionCredits ?? [])) set({ sessionCredits: ledger })
        if (creditMade) toast.info(`สร้าง Credit Sessionให้นักเรียนรายสัปดาห์/เดือน ${creditMade} คาบ`)
        if (creditFlagged.length) set({ notifications: [Notif.notify({ id: uid("no"), at: s.now(), kind: "holiday_impact", title: "Credit ที่ใช้ไปแล้ว แต่คาบกลับมาเรียน", body: `${b.name} · ${creditFlagged.length} Credit ถูกเลือกวิธีใช้ไปแล้ว (Refund/ชดเชย/ส่วนลด) แต่คาบกลับมาเรียนตามปกติ — ตรวจและตัดสินใจเอง`, fromId: s.userId, audience: { roles: OFFICE_ROLES, branchId: b.id } }), ...get().notifications] })
        // owner 2026-11-25: whoever handles a period is Admin and up (anyone of them) — they hear about it, with how much notice there was (≥ 45 days so the next monthly
        // invoice round can adapt). Short notice is only a warning, never a block: "check the Impact Center and handle it quickly".
        const today = toDateStr(s.now())
        const before = s.branches.find((x) => x.id === b.id)!
        const opened = b.specialPeriods.filter((p) => p.active && p.to >= today && !before.specialPeriods.some((o) => o.id === p.id && o.active && o.from === p.from && o.to === p.to))
        if (sync.paused || sync.restored || filled.length || opened.length) {
          const what = [filled.length && `เพิ่มคาบคลาสพิเศษ ${filled.length} คาบ`, sync.paused && `หยุด ${sync.paused} คาบ`, sync.restored && `กลับมาเรียน ${sync.restored} คาบ`].filter(Boolean).join(" · ")
          const notice = opened.map((p) => (shortNotice(p, today)
            ? `⚠ ${p.name}: เหลือ ${daysUntilPeriod(p, today)} วันก่อนเริ่ม (น้อยกว่า ${PERIOD_NOTICE_DAYS} วัน) — อาจมีผลกระทบกับคาบเรียนของนักเรียน ตรวจสอบที่ ตั้งค่า › ช่วงเวลาพิเศษ › ผลกระทบ แล้วรีบจัดการให้เรียบร้อย`
            : `${p.name}: ประกาศล่วงหน้า ${daysUntilPeriod(p, today)} วัน — ตรวจผลกระทบที่ ตั้งค่า › ช่วงเวลาพิเศษ › ผลกระทบ เพื่อเตรียมก่อนออกใบแจ้งหนี้รอบถัดไป`)).join("\n")
          const urgent = opened.some((p) => shortNotice(p, today))
          set({ notifications: [Notif.notify({ id: uid("no"), at: s.now(), kind: urgent ? "holiday_impact" : "info", title: "ช่วงเวลาพิเศษเปลี่ยน", body: [`${b.name} · ${what || "เปิดช่วงใหม่"}`, notice].filter(Boolean).join("\n"), fromId: s.userId, audience: { roles: OFFICE_ROLES, branchId: b.id } }), ...get().notifications] })
          if (what) toast.info(`ช่วงเวลาพิเศษ: ${what}`)
          if (urgent) toast.warning("เปิดช่วงพิเศษกระชั้น — อาจกระทบคาบเรียนของนักเรียน ตรวจที่ศูนย์ผลกระทบ")
        }
        return OK
      },

      addBranch: (input) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const code = input.code.trim().toUpperCase()
        const base = s.branches.find((b) => b.id === s.branchId)!
        const b: Branch = {
          ...base, id: uid("br"), code, name: input.name.trim(), brand: input.brand, province: input.province, active: true,
          // next free branch number within the brand (document numbers: 690930-01-002-0001)
          branchNo: String(Math.max(0, ...s.branches.filter((x) => x.brand === input.brand).map((x) => Number(x.branchNo) || 0)) + 1).padStart(3, "0"),
          email: "", address: "", phones: [], socials: [], rooms: [{ id: uid("rm"), name: "ห้อง 1" }],
          specialPeriods: [], fees: [], promotions: [], priceChart: [], subjects: [], grades: [],
          bankAccount: { bank: "", branchName: "", name: "", number: "" }, lineOaConnected: false, lineOa: { channelId: "", botBasicId: "", addFriendUrl: "" },
        }
        // a new branch takes the account Global already has for its business type (none = it waits for one)
        const acct = Bank.bankAccountFor(b, s.system.bankAccounts ?? [])
        if (acct) b.bankAccount = { ...acct.account }
        const err = Cfg.validateBranchInfo(b)
        if (err) return fail(err)
        if (s.branches.some((x) => x.code === code)) return fail(`รหัสสาขา ${code} ถูกใช้แล้ว`)
        // the creator must be able to open the new branch from the switcher
        set({ branches: [...s.branches, b], staff: s.staff.map((x) => (x.id === s.userId ? { ...x, branchIds: [...x.branchIds, b.id] } : x)) })
        return { ok: true, value: b }
      },

      setBranchActive: (id, active) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        if (!active && s.branches.filter((b) => b.active).length <= 1) return fail("ต้องมีสาขาที่เปิดอยู่อย่างน้อย 1 สาขา")
        if (!active && s.sessions.some((x) => x.branchId === id && !x.cancelled && x.date >= toDateStr(s.now()))) return fail("ยังมีคาบในอนาคตที่สาขานี้ — ย้ายหรือยกเลิกก่อนปิดสาขา")
        const next = s.branches.map((b) => (b.id === id ? { ...b, active } : b))
        const fallback = next.find((b) => b.active && b.id !== id && inBranch(s.me(), b.id))
        set({ branches: next, branchId: !active && s.branchId === id && fallback ? fallback.id : s.branchId })
        return OK
      },

      saveSystem: (sys) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        if (sys.subjects.some((x) => !x.trim())) return fail("ชื่อวิชาว่างไม่ได้")
        if (new Set(sys.subjects).size !== sys.subjects.length) return fail("มีชื่อวิชาซ้ำ")
        const settings = sys.settings
        if (!(settings.lowSessionThreshold >= 0) || !(settings.renewalDaysBefore >= 0) || !(settings.summaryDeadlineHours > 0)) return fail("ตัวเลขการแจ้งเตือนไม่ถูกต้อง")
        set({ system: sys })
        return OK
      },

      saveBankAccount: (entry0) => {
        let entry = entry0
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const list = s.system.bankAccounts ?? []
        // the Nockacademy main account is locked to its saved QR
        if (entry.id === Bank.NA_MAIN_ID) entry = { ...entry, account: { ...entry.account, qrImage: Bank.NA_QR } }
        const err = Bank.validateBankEntry(entry, list, s.branches)
        if (err) return fail(err)
        const next = list.some((x) => x.id === entry.id) ? list.map((x) => (x.id === entry.id ? entry : x)) : [...list, entry]
        // a branch that used this account before and has none after (its target changed) is cleared — it waits for Global to send one
        const applied = Bank.applyBankAccounts(s.branches, next, list)
        set({ system: { ...s.system, bankAccounts: next }, branches: applied.branches, systemLogs: [sysLog(s, "bank_account", list.some((x) => x.id === entry.id) ? "แก้บัญชีธนาคาร" : "สร้างบัญชีธนาคาร", `${entry.label} → ${Bank.bankScopeLabel(entry, s.branches)} · ส่งไป ${applied.changed} สาขา`), ...(s.systemLogs ?? [])] })
        return { ok: true, value: { branches: applied.changed } }
      },

      deleteBankAccount: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const list = s.system.bankAccounts ?? []
        const gone = list.find((x) => x.id === id)
        if (!gone) return fail("ไม่พบบัญชีนี้")
        // owner 2026-11-24: a branch that used this account takes the next account that targets it, or is left with NONE — it cannot create / issue / send
        // invoices until Global sends one. Drafts follow the new account by themselves; invoices already with the parent keep their snapshot.
        const next = list.filter((x) => x.id !== id)
        const applied = Bank.applyBankAccounts(s.branches, next, list)
        set({ system: { ...s.system, bankAccounts: next }, branches: applied.branches, systemLogs: [sysLog(s, "bank_account", "ลบบัญชีธนาคาร", `${gone.label} · ${applied.cleared.length ? `สาขาที่ไม่มีบัญชี: ${applied.cleared.map((b) => b.name).join(", ")}` : "ทุกสาขามีบัญชีอื่นรองรับ"}`), ...(s.systemLogs ?? [])] })
        return OK
      },

      renameSubject: (from, to) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const name = to.trim()
        if (!name) return fail("ชื่อวิชาว่างไม่ได้")
        if (name !== from && s.system.subjects.includes(name)) return fail(`มีวิชา ${name} อยู่แล้ว`)
        const r = (x: string) => (x === from ? name : x)
        set({
          // the EN/JP names travel with the subject
          system: { ...s.system, subjects: s.system.subjects.map(r), subjectNames: s.system.subjectNames && Object.fromEntries(Object.entries(s.system.subjectNames).map(([k, v]) => [r(k), v])), subjectColors: s.system.subjectColors && Object.fromEntries(Object.entries(s.system.subjectColors).map(([k, v]) => [r(k), v])) },
          branches: s.branches.map((b) => ({ ...b, subjects: b.subjects.map(r), priceChart: b.priceChart.map((p) => ({ ...p, subject: r(p.subject) })) })),
          staff: s.staff.map((x) => ({ ...x, subjects: x.subjects.map(r) })),
          courses: s.courses.map((x) => ({ ...x, subjects: x.subjects.map(r) })),
          classes: s.classes.map((x) => ({ ...x, subject: r(x.subject) })),
          sessions: s.sessions.map((x) => ({ ...x, subject: r(x.subject) })),
          entitlements: s.entitlements.map((x) => ({ ...x, subjects: x.subjects.map(r) })),
          leads: s.leads.map((x) => ({ ...x, subject: r(x.subject) })),
        })
        return OK
      },

      markNotificationsRead: (ids) =>
        set((s) => ({ notifications: s.notifications.map((n) => ((!ids || ids.includes(n.id)) && !n.readBy.includes(s.userId) ? { ...n, readBy: [...n.readBy, s.userId] } : n)) })),

      logNockQuestion: (input) => {
        const s = get()
        const me = s.me()
        // owner 2026-10-14: a chat turn is private — no Part needed, nothing goes to the bank or the team yet
        const q: NockQuestion = { id: uid("nq"), at: s.now().toISOString(), askedBy: me.id, roles: me.roles, branchId: s.branchId, ...input, question: input.question.trim(), inBank: false }
        if (!q.question) return fail("พิมพ์คำถามก่อน")
        set({ nockQuestions: [q, ...s.nockQuestions] })
        return { ok: true, value: q }
      },
      promoteNockQuestion: (id, locations) => {
        const s = get()
        const q = s.nockQuestions.find((x) => x.id === id)
        if (!q) return fail("ไม่พบคำถาม")
        if (q.askedBy !== s.me().id) return fail("สร้างได้เฉพาะคำถามของคุณเอง")
        if (!locations.length) return fail("เลือก Part ของระบบที่เกี่ยวข้องอย่างน้อย 1")
        const next: NockQuestion = { ...q, inBank: true, bankDeclined: false, locations, status: q.answers?.length ? "answered" : "unanswered" }
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === id ? next : x)), notifications: [nockNotice(s, next), ...s.notifications] })
        return { ok: true, value: undefined }
      },
      declineNockPromote: (id) => {
        const s = get()
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === id ? { ...x, bankDeclined: true } : x)) })
        return { ok: true, value: undefined }
      },
      rateNockAnswer: (id, helpful) => {
        const s = get()
        const me = s.me()
        const q = s.nockQuestions.find((x) => x.id === id)
        if (!q) return fail("ไม่พบคำถาม")
        // owner 2026-10-14: a thumbs down no longer sends it anywhere — Nock asks whether to put it in the bank
        set({
          nockQuestions: s.nockQuestions.map((x) =>
            x.id === id ? (() => { const v = Nock.applyVote({ votesUp: x.aiVotesUp ?? [], votesDown: x.aiVotesDown ?? [] }, me.id, helpful); return { ...x, helpful, aiVotesUp: v.votesUp, aiVotesDown: v.votesDown } })()
              // the asker's verdict on a reply built from knowledge is a vote for the answer it used
              : x.id === q.fromKnowledgeId ? { ...x, answers: (x.answers ?? []).map((a) => (a.id === q.fromAnswerId ? Nock.applyVote(a, me.id, helpful) : a)) } : x),
        })
        return { ok: true, value: undefined }
      },
      sendNockToTeam: (id) => {
        const s = get()
        const q = s.nockQuestions.find((x) => x.id === id)
        if (!q) return fail("ไม่พบคำถาม")
        if (q.status === "answered") return fail("ทีมตอบคำถามนี้แล้ว")
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === id ? { ...x, status: "unanswered" } : x)), notifications: [nockNotice(s, q), ...s.notifications] })
        return { ok: true, value: undefined }
      },
      voteNockAi: (qid, vote) => {
        const s = get()
        const q = s.nockQuestions.find((x) => x.id === qid)
        if (!q?.aiAnswer) return fail("Nock ยังไม่ได้ตอบข้อนี้")
        const v = Nock.applyVote({ votesUp: q.aiVotesUp ?? [], votesDown: q.aiVotesDown ?? [] }, s.me().id, vote)
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === qid ? { ...x, aiVotesUp: v.votesUp, aiVotesDown: v.votesDown } : x)) })
        return { ok: true, value: undefined }
      },
      voteNockAnswer: (qid, aid, vote) => {
        const s = get()
        const q = s.nockQuestions.find((x) => x.id === qid)
        if (!q?.answers?.some((a) => a.id === aid)) return fail("ไม่พบคำตอบ")
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === qid ? { ...x, answers: x.answers!.map((a) => (a.id === aid ? Nock.applyVote(a, s.me().id, vote) : a)) } : x)) })
        return { ok: true, value: undefined }
      },
      answerNockQuestion: (id, text, opts) => {
        const s = get()
        const me = s.me()
        if (!Nock.canAnswerNock(me)) return fail("เฉพาะ Super Admin / Director / Area Manager / Manager ตอบคำถามได้")
        const q = s.nockQuestions.find((x) => x.id === id)
        if (!q) return fail("ไม่พบคำถาม")
        if (!text.trim()) return fail("เขียนคำตอบก่อน")
        if (!opts.locations.length) return fail("เลือก Part อย่างน้อย 1")
        if (q.answers?.some((a) => a.by === me.id)) return fail("คุณตอบข้อนี้แล้ว — แก้คำตอบเดิมของคุณแทน")
        const first = !q.answers?.length
        const a: NockAnswer = { id: uid("na"), by: me.id, at: s.now().toISOString(), text: text.trim(), audience: opts.audience, votesUp: [], votesDown: [], ...(opts.images?.length ? { images: opts.images } : {}) }
        set({
          nockQuestions: s.nockQuestions.map((x) => (x.id === id ? { ...x, status: "answered", locations: opts.locations, answers: [...(x.answers ?? []), a] } : x)),
          notifications: first && q.askedBy !== me.id
            ? [Notif.notify({ id: uid("no"), at: s.now(), kind: "nock", title: "ทีมตอบคำถามที่คุณถาม Nock แล้ว", body: `${q.question} → ${a.text}`, fromId: me.id, audience: { roles: [], staffIds: [q.askedBy] } }), ...s.notifications]
            : s.notifications,
        })
        return { ok: true, value: undefined }
      },
      editNockAnswer: (qid, aid, text, audience, images) => {
        const s = get()
        const a = s.nockQuestions.find((x) => x.id === qid)?.answers?.find((x) => x.id === aid)
        if (!a) return fail("ไม่พบคำตอบ")
        if (a.by !== s.me().id) return fail("แก้ได้เฉพาะคำตอบที่คุณเขียนเอง — เพิ่มคำตอบของคุณเองแทนได้")
        if (!text.trim()) return fail("เขียนคำตอบก่อน")
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === qid ? { ...x, answers: x.answers!.map((y) => (y.id === aid ? { ...y, text: text.trim(), audience, images: images ?? y.images } : y)) } : x)) })
        return { ok: true, value: undefined }
      },
      deleteNockAnswer: (qid, aid) => {
        const s = get()
        const q = s.nockQuestions.find((x) => x.id === qid)
        const a = q?.answers?.find((x) => x.id === aid)
        if (!q || !a) return fail("ไม่พบคำตอบ")
        if (a.by !== s.me().id) return fail("ลบได้เฉพาะคำตอบที่คุณเขียนเอง")
        const answers = q.answers!.filter((x) => x.id !== aid)
        set({ nockQuestions: s.nockQuestions.map((x) => (x.id === qid ? { ...x, answers, status: answers.length ? "answered" : "unanswered" } : x)) })
        return { ok: true, value: undefined }
      },
      createNockKnowledge: (k) => {
        const s = get()
        const me = s.me()
        if (!Nock.canAnswerNock(me)) return fail("เฉพาะ Super Admin / Director / Area Manager / Manager สร้างคลังความรู้ได้")
        if (!k.question.trim() || !k.answer.trim()) return fail("ใส่ทั้งคำถามและคำตอบ")
        if (!k.locations.length) return fail("เลือก Part อย่างน้อย 1")
        const at = s.now().toISOString()
        const q: NockQuestion = { id: uid("nq"), at, askedBy: me.id, roles: me.roles, branchId: s.branchId, locations: k.locations, question: k.question.trim(), status: "answered", manual: true, ...(k.questionImages?.length ? { images: k.questionImages } : {}),
          answers: [{ id: uid("na"), by: me.id, at, text: k.answer.trim(), audience: k.audience, votesUp: [], votesDown: [], ...(k.answerImages?.length ? { images: k.answerImages } : {}) }] }
        set({ nockQuestions: [q, ...s.nockQuestions] })
        return { ok: true, value: q }
      },
      sendDevTicket: (input) => {
        const s = get()
        const me = s.me()
        const v = Dev.validateTicket(input)
        if (!v.ok) return v
        const t: DevTicket = { id: uid("dv"), number: Dev.nextTicketNumber(s.devTickets), at: s.now().toISOString(), by: me.id, roles: me.roles, branchId: s.branchId, ...input, title: input.title.trim(), detail: input.detail.trim(), status: "new", thread: [] }
        const n = Notif.notify({ id: uid("no"), at: s.now(), kind: "nock", title: `เรื่องถึง Dev ${t.number} · ${Dev.DEV_KIND_LABEL[t.kind]} — จาก ${me.nickname}`, body: t.title, fromId: me.id, audience: { roles: ["developer"] } })
        set({ devTickets: [t, ...s.devTickets], notifications: [n, ...s.notifications] })
        return { ok: true, value: t }
      },
      replyDevTicket: (id, text, images) => {
        const s = get()
        const me = s.me()
        const t = s.devTickets.find((x) => x.id === id)
        if (!t) return fail("ไม่พบเรื่อง")
        if (!Dev.canReplyTicket(me, t)) return fail("ตอบได้เฉพาะคนแจ้งและ Developer")
        if (!text.trim() && !images?.length) return fail("พิมพ์ข้อความหรือแนบรูปก่อน")
        const fromDev = Dev.seesAllTickets(me) && t.by !== me.id
        const n = Notif.notify({ id: uid("no"), at: s.now(), kind: "nock", title: fromDev ? `Dev ตอบเรื่อง ${t.number}` : `${me.nickname} ตอบในเรื่อง ${t.number}`, body: text.trim(), fromId: me.id, audience: fromDev ? { roles: [], staffIds: [t.by] } : { roles: ["developer"] } })
        set({ devTickets: s.devTickets.map((x) => (x.id === id ? { ...x, thread: [...x.thread, { id: uid("dm"), by: me.id, at: s.now().toISOString(), text: text.trim(), ...(images?.length ? { images } : {}) }] } : x)), notifications: [n, ...s.notifications] })
        return { ok: true, value: undefined }
      },
      setDevTicketStatus: (id, status, note) => {
        const s = get()
        const me = s.me()
        const t = s.devTickets.find((x) => x.id === id)
        if (!t) return fail("ไม่พบเรื่อง")
        const v = Dev.canSetTicketStatus(me, status, note)
        if (!v.ok) return v
        const line = { id: uid("dm"), by: me.id, at: s.now().toISOString(), text: note.trim(), status }
        const n = Notif.notify({ id: uid("no"), at: s.now(), kind: "nock", title: `เรื่อง ${t.number}: ${Dev.DEV_STATUS_LABEL[status]}`, body: note.trim() || t.title, fromId: me.id, audience: { roles: [], staffIds: [t.by] } })
        set({ devTickets: s.devTickets.map((x) => (x.id === id ? { ...x, status, thread: [...x.thread, line] } : x)), notifications: [n, ...s.notifications] })
        return { ok: true, value: undefined }
      },
      deleteNockQuestion: (id) => {
        const s = get()
        if (!Nock.canAnswerNock(s.me())) return fail("ไม่มีสิทธิ์ลบ")
        set({ nockQuestions: s.nockQuestions.filter((x) => x.id !== id) })
        return { ok: true, value: undefined }
      },
      sendTeamMessage: (target, title, body) => {
        const s = get()
        const err = Notif.validateMessage(target, body)
        if (err) return fail(err)
        const me = s.me()
        const n = Notif.notify({ id: uid("no"), at: s.now(), kind: "message", title: title.trim() || `ข้อความจาก ${me.nickname}`, body: body.trim(), fromId: me.id, audience: Notif.messageAudience(target, s.branchId) })
        set({ notifications: [n, ...s.notifications] })
        return OK
      },
      setLineOaConnected: (branchId, connected) => set((s) => ({ branches: s.branches.map((b) => (b.id === branchId ? { ...b, lineOaConnected: connected } : b)) })),

      cancelSession: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("กรอกเหตุผลการยกเลิก")
        const cur = s.sessions.find((x) => x.id === id)!
        if (Sum.sessionLocked(cur.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        set({
          sessions: s.sessions.map((x) => (x.id === id ? { ...x, cancelled: true, cancelReason: reason } : x)),
          notifications: [
            Notif.notify({ id: uid("no"), at: s.now(), kind: "session_cancelled", title: "ยกเลิกคาบเรียน", body: `${cur.subject} ${cur.date} ${cur.start} · นักเรียน ${cur.studentIds.length} คน · ${reason}`, fromId: s.userId, audience: { roles: OFFICE_ROLES, branchId: cur.branchId, staffIds: Sch.teachersOf(cur) } }),
            ...s.notifications,
          ],
        })
        return { ok: true, value: { students: cur.studentIds.length } }
      },

      restoreSession: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const cur = s.sessions.find((x) => x.id === id)
        if (!cur || !cur.cancelled) return fail("คาบนี้ไม่ได้ถูกยกเลิก")
        if (Sum.sessionLocked(cur.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        set({ sessions: s.sessions.map((x) => (x.id === id ? { ...x, cancelled: false, cancelReason: undefined } : x)) })
        return OK
      },

      // ---------------- attendance ----------------
      setAttendedMinutes: (sessionId, studentId, minutes) => {
        const s = get()
        const me = s.me()
        const se = s.sessions.find((x) => x.id === sessionId)!
        if (!can(me, "attendance.mark")) return fail("คุณไม่มีสิทธิ์เช็คชื่อ")
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("เช็คชื่อได้เฉพาะคาบที่คุณสอน")
        const a = s.attendance.find((x) => x.sessionId === sessionId && x.studentId === studentId)
        if (a?.status !== "present") return fail("ติ๊ก \"มา\" ก่อน แล้วค่อยเลือกเวลาที่เรียนจริง")
        const open = Att.canMark(se, "present", s.now())
        if (!open.ok) return open
        if (Sum.sessionLocked(sessionId, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        const seat = Seats.seatOf(se, studentId, s.classes.find((k) => k.id === se.classId))
        if (minutes !== null && (!(minutes > 0) || minutes > se.minutes)) return fail("เวลาเรียนต้องมากกว่า 0 และไม่เกินความยาวคาบ")
        const value = minutes === null || minutes === Seats.seatTotal(seat) ? undefined : minutes
        set({ attendance: s.attendance.map((x) => (x === a ? { ...x, minutes: value } : x)) })
        log("attendance", [studentId], "แก้เวลาเรียนจริง", `${se.subject} ${fmtDate(se.date)} ${se.start} · มาเรียน ${Seats.fmtLen(value ?? Seats.seatTotal(seat))}`)
        return OK
      },

      substituteTeacherForDay: (teacherId, date, substituteId, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("กรอกเหตุผล")
        const now = s.now()
        const day = s.sessions.filter((x) => x.date === date && x.teacherId === teacherId && !x.cancelled && Sch.sessionState(x, now) !== "closed")
        if (!day.length) return fail("ไม่มีคาบที่ยังเปลี่ยนครูได้ในวันนั้น")
        // check every session first so nothing changes unless all of them can move to the substitute
        const sub = s.staff.find((t) => t.id === substituteId)
        if (!sub?.active) return fail("เลือกครูแทนที่ยังทำงานอยู่")
        const branch = s.branches.find((b) => b.id === day[0].branchId)!
        let trial = s.sessions
        for (const x of day) {
          const next = trial.map((y) => (y.id === x.id ? { ...y, teacherId: substituteId, coTeacherIds: y.coTeacherIds.filter((c) => c !== substituteId) } : y))
          const clash = Sch.introducedConflicts(trial, next, [x.id], branch, s.staff, ["teacher"]).added[0]
          if (clash) return fail(`${sub.nickname} สอนแทนคาบ ${x.subject} ${x.start} ไม่ได้ — ${clash.message}`)
          trial = next
        }
        for (const x of day) { const r = get().teacherLeave(x.id, { reason, substituteId }); if (!r.ok) return r }
        return { ok: true, value: { sessions: day.length } }
      },

      cancelTeacherDay: (teacherId, date, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("กรอกเหตุผลการยกเลิก")
        const now = s.now()
        const day = s.sessions.filter((x) => x.date === date && x.teacherId === teacherId && !x.cancelled && Sch.sessionState(x, now) !== "closed")
        if (!day.length) return fail("ไม่มีคาบที่ยังยกเลิกได้ในวันนั้น")
        let students = 0
        for (const x of day) { const r = get().teacherLeave(x.id, { reason, substituteId: null }); if (!r.ok) return r; students += r.value.extended }
        return { ok: true, value: { sessions: day.length, students } }
      },

      moveStudent: (fromSessionId, studentId, toSessionId, scope) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const now = s.now()
        const from = s.sessions.find((x) => x.id === fromSessionId)
        const to = s.sessions.find((x) => x.id === toSessionId)
        if (!from || !to) return fail("ไม่พบคาบเรียน")
        if (from.id === to.id) return fail("วางในคาบเดิม")
        if (!from.studentIds.includes(studentId)) return fail("นักเรียนไม่ได้อยู่ในคาบนี้")
        if (to.cancelled || Sch.sessionState(to, now) === "closed") return fail("คาบปลายทางปิดหรือยกเลิกแล้ว")
        if (Sch.sessionState(from, now) === "closed") return fail("คาบเดิมจบไปแล้ว ย้ายไม่ได้")
        const marked = new Set(s.attendance.filter((a) => a.studentId === studentId).map((a) => a.sessionId))
        if (marked.has(from.id)) return fail("เช็คชื่อคาบเดิมไปแล้ว — ล้างการเช็คชื่อก่อน")
        const upcoming = (classId: ID | null, fromKey: string) => s.sessions
          .filter((x) => !!classId && x.classId === classId && !x.cancelled && x.date + x.start >= fromKey && Sch.sessionState(x, now) !== "closed")
          .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
        // pairs of (old session → new session)
        let pairs: [Session, Session][] = [[from, to]]
        if (scope.kind === "count") {
          if (!Number.isInteger(scope.n) || scope.n < 1) return fail("จำนวนคาบต้องตั้งแต่ 1")
          const src = upcoming(from.classId, from.date + from.start).filter((x) => x.studentIds.includes(studentId) && !marked.has(x.id)).slice(0, scope.n)
          const dst = upcoming(to.classId, to.date + to.start).slice(0, scope.n)
          pairs = src.slice(0, Math.min(src.length, dst.length)).map((x, i) => [x, dst[i]])
          if (!pairs.length) pairs = [[from, to]]
        }
        lastMove = { sessions: s.sessions, classes: s.classes, entitlements: s.entitlements }
        if (scope.kind === "following") {
          if (!from.classId || !to.classId) return fail("ย้ายถาวรได้เฉพาะคาบที่เป็นของคลาส")
          if (from.classId === to.classId) return fail("เป็นคลาสเดียวกันอยู่แล้ว")
          const oldIds = new Set(upcoming(from.classId, from.date + from.start).filter((x) => !marked.has(x.id)).map((x) => x.id))
          const newIds = new Set(upcoming(to.classId, to.date + to.start).map((x) => x.id))
          const fromClass = from.classId, toClass = to.classId
          set({
            sessions: s.sessions.map((x) => oldIds.has(x.id) ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId) }
              : newIds.has(x.id) && !x.studentIds.includes(studentId) ? { ...x, studentIds: [...x.studentIds, studentId] } : x),
            classes: s.classes.map((k) => k.id === fromClass ? { ...k, studentIds: k.studentIds.filter((y) => y !== studentId), seats: Object.fromEntries(Object.entries(k.seats ?? {}).filter(([id]) => id !== studentId)) }
              : k.id === toClass && !k.studentIds.includes(studentId) ? { ...k, studentIds: [...k.studentIds, studentId] } : k),
            // the package now pays for the new class
            entitlements: s.entitlements.map((e) => (e.studentId === studentId && e.classIds.includes(fromClass) && e.to >= from.date ? { ...e, classIds: [...new Set(e.classIds.map((c) => (c === fromClass ? toClass : c)))] } : e)),
          })
          log("class", [studentId], "ย้ายคลาสถาวร", `${s.classes.find((k) => k.id === fromClass)?.name} → ${s.classes.find((k) => k.id === toClass)?.name} ตั้งแต่ ${fmtDate(to.date)}`)
          return { ok: true, value: { moved: newIds.size } }
        }
        const outIds = new Map(pairs.map(([a, b]) => [a.id, b.id]))
        const inIds = new Set(pairs.map(([, b]) => b.id))
        set({
          sessions: s.sessions.map((x) =>
            outIds.has(x.id) ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId), rescheduledOut: [...(x.rescheduledOut ?? []).filter((m) => m.studentId !== studentId), { studentId, toSessionId: outIds.get(x.id)! }] }
            : inIds.has(x.id) && !x.studentIds.includes(studentId) ? { ...x, studentIds: [...x.studentIds, studentId], rescheduledIn: [...(x.rescheduledIn ?? []), studentId] }
            : x),
        })
        log("class", [studentId], "ย้ายคาบ (ลากวาง)", pairs.map(([a, b]) => `${fmtDate(a.date)} ${a.start} → ${fmtDate(b.date)} ${b.start}`).join(", "))
        return { ok: true, value: { moved: pairs.length } }
      },

      mergeSessions: (keepId, dropId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const keep = s.sessions.find((x) => x.id === keepId), drop = s.sessions.find((x) => x.id === dropId)
        if (!keep || !drop || keep.id === drop.id) return fail("เลือกคาบที่จะรวม")
        const now = s.now()
        if (Sch.sessionState(keep, now) !== "upcoming" || Sch.sessionState(drop, now) !== "upcoming") return fail("รวมได้เฉพาะคาบที่ยังไม่เริ่ม")
        if (s.attendance.some((a) => a.sessionId === drop.id)) return fail("คาบที่จะรวมมีการเช็คชื่อแล้ว")
        const add = drop.studentIds.filter((x) => !keep.studentIds.includes(x))
        // each student keeps their own part of the class and note
        const seats = { ...keep.seats }, notes = { ...keep.notes }
        for (const sid of add) {
          const k = s.classes.find((c) => c.id === drop.classId)
          const seat = Seats.seatOf(drop, sid, k)
          if (Seats.isPartial(seat, keep.minutes) || keep.minutes !== drop.minutes) seats[sid] = Seats.shiftSeat(seat, toMinutes(drop.start) - toMinutes(keep.start))
          if (drop.notes?.[sid]) notes[sid] = drop.notes[sid]
        }
        set({
          sessions: s.sessions.map((x) => x.id === keep.id ? { ...x, studentIds: [...x.studentIds, ...add], seats, notes, subjects: [...new Set([...Sch.subjectsOf(x), ...Sch.subjectsOf(drop)])] }
            : x.id === drop.id ? { ...x, cancelled: true, cancelReason: `รวมเข้ากับคาบ ${keep.subject} ${keep.start} (แก้คาบชน)` } : x),
        })
        log("class", add, "รวมคาบ (แก้คาบชน)", `${drop.subject} ${fmtDate(drop.date)} ${drop.start} → ${keep.subject} ${keep.start} · ${L(s, keep.roomId)}`)
        return { ok: true, value: { students: add.length } }
      },

      undoLastMove: () => {
        if (!lastMove) return fail("ไม่มีการย้ายให้ย้อนกลับ")
        set({ sessions: lastMove.sessions, classes: lastMove.classes, entitlements: lastMove.entitlements })
        lastMove = null
        return OK
      },

      setDayBlocks: ({ branchId, date, blocks, scope, days, shift }) => {
        const s = get()
        if (!canEditBlocks(s.me(), branchId)) return fail("ตั้งช่วงเวลาได้เฉพาะ Admin / Manager ของสาขา")
        const err = Sch.validateBlocks(blocks)
        if (err) return fail(err)
        const branch = s.branches.find((b) => b.id === branchId)!
        const now = s.now()
        const patch = Sch.applyBlocks(branch, date, blocks, scope, days)
        const nextBranch = { ...branch, ...patch }
        const period = Sch.periodsOn(branch, date)[0]
        const affected = Sch.blockChangeReaches(branch, date, scope, days)
        let sessions = s.sessions, classes = s.classes, shifted = 0, skipped = 0
        const movedIds: ID[] = []
        if (shift) {
          const todo = s.sessions.filter((x) => x.branchId === branchId && !x.cancelled && affected(x.date) && Sch.sessionState(x, now) === "upcoming")
          // move them all together (a block's sessions move as one), then put back only those that now clash
          const plan = new Map(todo.flatMap((x) => { const to = Sch.shiftInBlock(x.start, x.minutes, Sch.blocksOn(branch, x.date), Sch.blocksOn(nextBranch, x.date)); return to ? [[x.id, to] as const] : [] }))
          const withPlan = () => s.sessions.map((y) => (plan.has(y.id) ? { ...y, ...plan.get(y.id)!, customized: true } : y))
          for (let guard = 0; guard < 50 && plan.size; guard++) {
            const added = Sch.introducedConflicts(s.sessions, withPlan(), [...plan.keys()], nextBranch, s.staff).added
            const bad = [...new Set(added.flatMap((c) => c.sessionIds))].filter((id) => plan.has(id))
            if (!bad.length) break
            for (const id of bad) { plan.delete(id); skipped++ }
          }
          sessions = withPlan()
          movedIds.push(...plan.keys())
          shifted = plan.size
          // classes whose weekly slot sat in a moved block follow it for future sessions (normal-day plans only)
          if (scope === "following" && !period) {
            classes = classes.map((k) => {
              if (k.branchId !== branchId || !k.active || !affected(nextWeekday(date, k.weekday))) return k
              const d = nextWeekday(date, k.weekday)
              const to = Sch.shiftInBlock(k.start, k.minutes, Sch.blocksOn(branch, d), Sch.blocksOn(nextBranch, d))
              return to ? { ...k, ...to } : k
            })
          }
        }
        const label = `${blocks.map((b) => `${b.start}–${b.end}`).join(", ") || "ไม่มีช่วง"}`
        const where = patch.periodName ? `ช่วง ${patch.periodName}` : scope === "day" ? `เฉพาะ ${fmtDate(date, { weekday: true })}` : `${days === "weekdays" ? "จ.–ศ." : days === "weekend" ? "ส.–อา." : days === "all" ? "ทุกวัน" : `ทุก${["วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัส", "วันศุกร์", "วันเสาร์"][weekdayOf(date)]}`} ตั้งแต่ ${fmtDate(date)}`
        set({
          branches: s.branches.map((b) => (b.id === branchId ? nextBranch : b)),
          sessions, classes,
          notifications: [Notif.notify({ id: uid("no"), at: now, kind: "info", title: "เปลี่ยนช่วงเวลาคลาส", body: `${branch.name} · ${where} · ${label}${shifted ? ` · เลื่อนคาบตาม ${shifted} คาบ` : ""}`, fromId: s.userId, audience: { roles: Notif.ALL_ROLES, branchId } }), ...s.notifications],
        })
        if (movedIds.length) touchSessions(movedIds, "เลื่อนเวลาตามช่วงคลาสใหม่")
        return { ok: true, value: { shifted, skipped, period: patch.periodName } }
      },

      markSessionSeen: (sessionId) => {
        const s = get()
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se?.changed) return
        set({ sessions: s.sessions.map((x) => (x.id === sessionId ? { ...x, seenBy: { ...x.seenBy, [s.userId]: s.now().toISOString() } } : x)) })
      },

      setSessionNote: (sessionId, studentId, text) => {
        const s = get()
        const me = s.me()
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se) return fail("ไม่พบคาบเรียน")
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("แก้โน้ตได้เฉพาะคาบที่คุณสอน")
        const clean = text.trim().slice(0, 200)
        const notes = { ...se.notes }
        if (clean) notes[studentId] = clean
        else delete notes[studentId]
        set({ sessions: s.sessions.map((x) => (x.id === sessionId ? { ...x, notes } : x)) })
        return OK
      },

      setSeat: (scope, id, studentId, seat, from) => {
        const s = get()
        if (!can(s.me(), "session.manage")) return fail("คุณไม่มีสิทธิ์จัดเวลาเรียนของนักเรียน")
        const len = scope === "class" ? s.classes.find((k) => k.id === id)?.minutes : s.sessions.find((x) => x.id === id)?.minutes
        if (!len) return fail("ไม่พบคลาส/คาบ")
        const bad = seat ? Seats.validateSeat(seat, len) : null
        if (bad) return fail(bad)
        const put = <T extends { seats?: Record<ID, Seat> }>(x: T): T => {
          const seats = { ...x.seats }
          if (seat && Seats.isPartial(seat, len)) seats[studentId] = seat
          else delete seats[studentId]
          return { ...x, seats }
        }
        if (scope === "class") {
          const klass = s.classes.find((k) => k.id === id)!
          // owner 2026-12-21: "from this date on" (can be back-dated) — sessions before the date keep the old seat (frozen as
          // a per-session seat), sessions on/after it follow the new class seat (own per-session seat dropped)
          const sessions = from ? s.sessions.map((x) => {
            if (x.classId !== id || !x.studentIds.includes(studentId)) return x
            if (x.date < from) {
              if (x.seats?.[studentId]) return x
              const old = klass.seats?.[studentId]
              return old ? { ...x, seats: { ...x.seats, [studentId]: old } } : x
            }
            if (!x.seats?.[studentId]) return x
            const seats = { ...x.seats }
            delete seats[studentId]
            return { ...x, seats }
          }) : s.sessions
          set({ classes: s.classes.map((k) => (k.id === id ? put(k) : k)), sessions })
        } else set({ sessions: s.sessions.map((x) => (x.id === id ? put(x) : x)) })
        log("class", [studentId], "ตั้งเวลาเรียนในคลาส", `${scope === "class" ? (from ? `ทุกคาบตั้งแต่ ${fmtDate(from, { year: true })}` : "ทุกคาบ") : "คาบนี้"} · ${seat ? Seats.seatLabel(seat, len) : "เต็มคลาส"}`)
        return OK
      },

      teacherLeave: (sessionId, { reason, substituteId }) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se) return fail("ไม่พบคาบเรียน")
        if (se.cancelled) return fail("คาบนี้ยกเลิกไปแล้ว")
        if (Sum.sessionLocked(se.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        if (!se.teacherId) return fail("คาบนี้ยังไม่มีครูหลัก")
        if (!reason.trim()) return fail("กรอกเหตุผลที่ครูลา")
        const record = { teacherId: se.teacherId, reason: reason.trim(), substituteId, by: s.userId, at: s.now().toISOString() }
        const who = s.staff.find((t) => t.id === se.teacherId)?.nickname ?? "ครู"
        if (substituteId) {
          const sub = s.staff.find((t) => t.id === substituteId)
          if (!sub?.active) return fail("เลือกครูสอนแทนที่ยังทำงานอยู่")
          const branch = s.branches.find((b) => b.id === se.branchId)!
          const next = { ...se, teacherId: substituteId, coTeacherIds: se.coTeacherIds.filter((x) => x !== substituteId), teacherLeave: record }
          const clash = Sch.introducedConflicts(s.sessions, s.sessions.map((x) => (x.id === sessionId ? next : x)), [sessionId], branch, s.staff, ["teacher"]).added[0]
          if (clash) return fail(`${sub.nickname} สอนแทนไม่ได้ — ${clash.message}`)
          set({ sessions: s.sessions.map((x) => (x.id === sessionId ? next : x)) })
          log("class", se.studentIds, "ครูลา · มีครูสอนแทน", `${se.subject} ${fmtDate(se.date)} ${se.start} · ${who} ลา (${reason.trim()}) · ${sub.nickname} สอนแทน`)
          return { ok: true, value: { extended: 0 } }
        }
        // no substitute: cancel — every student's package runs one class longer (resolveEntitlements)
        const before = new Map(se.studentIds.map((sid) => [sid, resolvedFor(sid)]))
        set({
          sessions: s.sessions.map((x) => (x.id === sessionId ? { ...x, cancelled: true, cancelReason: `ครู${who}ลา: ${reason.trim()}`, teacherLeave: record } : x)),
          notifications: [
            Notif.notify({ id: uid("no"), at: s.now(), kind: "session_cancelled", title: `ครู${who}ลา · ยกเลิกคาบ`, body: `${se.subject} ${fmtDate(se.date)} ${se.start} · นักเรียน ${se.studentIds.length} คน เลื่อนวันจบคอร์สออกไป 1 คาบ · ${reason.trim()}`, fromId: s.userId, audience: { roles: OFFICE_ROLES, branchId: se.branchId, staffIds: Sch.teachersOf(se) } }),
            ...s.notifications,
          ],
        })
        se.studentIds.forEach((sid) => syncMakeUp(sid, before.get(sid)!))
        log("class", se.studentIds, "ครูลา · ยกเลิกคาบ", `${se.subject} ${fmtDate(se.date)} ${se.start} · ${who} ลา (${reason.trim()}) · เลื่อนวันจบคอร์สให้นักเรียน ${se.studentIds.length} คน`, true)
        return { ok: true, value: { extended: se.studentIds.length } }
      },

      undoTeacherLeave: (sessionId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se?.teacherLeave) return fail("คาบนี้ไม่มีการลาของครู")
        if (Sch.sessionState(se, s.now()) === "closed") return fail("คาบนี้ปิดไปแล้ว — แก้กลับไม่ได้")
        const leave = se.teacherLeave
        const back = { ...se, teacherId: leave.teacherId, cancelled: leave.substituteId ? se.cancelled : false, cancelReason: leave.substituteId ? se.cancelReason : undefined, teacherLeave: undefined }
        const branch = s.branches.find((b) => b.id === se.branchId)!
        const clash = Sch.introducedConflicts(s.sessions, s.sessions.map((x) => (x.id === sessionId ? back : x)), [sessionId], branch, s.staff, ["teacher"]).added[0]
        const who = s.staff.find((t) => t.id === leave.teacherId)?.nickname ?? "ครู"
        if (clash) return fail(`${who} กลับมาสอนคาบนี้ไม่ได้ — ${clash.message}`)
        // a cancelled class comes back: the extra class given to each student is taken back too
        const before = new Map(se.studentIds.map((sid) => [sid, resolvedFor(sid)]))
        set({ sessions: s.sessions.map((x) => (x.id === sessionId ? back : x)) })
        if (!leave.substituteId) se.studentIds.forEach((sid) => syncMakeUp(sid, before.get(sid)!))
        log("class", se.studentIds, "ยกเลิกการลาของครู", `${se.subject} ${fmtDate(se.date)} ${se.start} · ${who} กลับมาสอน${leave.substituteId ? "" : " · คาบกลับมาเรียนตามเดิม"}`, true)
        return OK
      },

      markLeave: (sessionId, studentId, { count, noQuota }) => {
        const s = get()
        const me = s.me()
        if (!can(me, "attendance.mark")) return fail("คุณไม่มีสิทธิ์เช็คชื่อ")
        if (!Number.isInteger(count) || count < 0 || count > 60) return fail("จำนวนคาบลา 1–60")
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se) return fail("ไม่พบคาบเรียน")
        const now = s.now()
        const cur = s.attendance.find((a) => a.sessionId === sessionId && a.studentId === studentId)
        const groupId = cur?.leaveGroup ?? uid("lv")
        const inGroup = s.attendance.filter((a) => a.studentId === studentId && cur?.leaveGroup && a.leaveGroup === cur.leaveGroup)
        const byId = new Map(s.sessions.map((x) => [x.id, x]))
        // the group always starts at its first session, so editing from any day of it means the same leave
        const start = inGroup.map((a) => byId.get(a.sessionId)!).filter(Boolean).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0] ?? se
        const ent = Att.coveringEntitlement(studentId, start, s.entitlements)
        const classIds = ent?.classIds.length ? ent.classIds : start.classId ? [start.classId] : []
        const run = start.classId ? Att.leaveRunSessions(studentId, start, s.sessions, classIds, count) : count > 0 ? [start] : []
        const runIds = new Set(run.map((x) => x.id))
        const closed = (id: ID) => { const x = byId.get(id); return !x || x.cancelled || Sch.sessionState(x, now) === "closed" }
        const beforeEnds = resolvedFor(studentId)
        // keep: other students' marks, this student's marks outside the group, and group marks on closed sessions
        const keep = s.attendance.filter((a) => !(a.studentId === studentId && ((cur?.leaveGroup && a.leaveGroup === cur.leaveGroup && !closed(a.sessionId)) || (runIds.has(a.sessionId) && a.status === "leave"))))
        const taken = new Set(keep.filter((a) => a.studentId === studentId).map((a) => a.sessionId))
        const added = run.filter((x) => !taken.has(x.id) && !closed(x.id)).map((x) => ({ sessionId: x.id, studentId, status: "leave" as const, markedBy: me.id, markedAt: now.toISOString(), noQuota: noQuota || undefined, leaveGroup: groupId }))
        set({ attendance: [...keep, ...added] })
        syncMakeUp(studentId, beforeEnds)
        const last = run[run.length - 1]
        log("attendance", [studentId], count ? (inGroup.length ? "แก้การลา" : "ลา") : "ยกเลิกการลา",
          count ? `${added.length} คาบ ${fmtDate(start.date)}${last && last.id !== start.id ? `–${fmtDate(last.date)}` : ""} · ${noQuota ? "ไม่หักโควตา" : "หักโควตา"}` : `${start.subject} ตั้งแต่ ${fmtDate(start.date)}`)
        return { ok: true, value: { marked: added.length } }
      },

      markLeavePicked: (sessionId, studentId, pickedIds, noQuota = false) => {
        const s = get()
        const me = s.me()
        if (!can(me, "attendance.mark")) return fail("คุณไม่มีสิทธิ์เช็คชื่อ")
        if (pickedIds.length > 60) return fail("เลือกได้ไม่เกิน 60 คาบ")
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se) return fail("ไม่พบคาบเรียน")
        const now = s.now()
        const cur = s.attendance.find((a) => a.sessionId === sessionId && a.studentId === studentId)
        const groupId = cur?.leaveGroup ?? uid("lv")
        const byId = new Map(s.sessions.map((x) => [x.id, x]))
        const run = [...new Set(pickedIds)].map((id) => byId.get(id)).filter((x): x is Session => !!x && !x.cancelled && x.studentIds.includes(studentId))
          .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
        const runIds = new Set(run.map((x) => x.id))
        const closed = (id: ID) => { const x = byId.get(id); return !x || x.cancelled || Sch.sessionState(x, now) === "closed" }
        const beforeEnds = resolvedFor(studentId)
        const keep = s.attendance.filter((a) => !(a.studentId === studentId && ((cur?.leaveGroup && a.leaveGroup === cur.leaveGroup && !closed(a.sessionId)) || (runIds.has(a.sessionId) && a.status === "leave"))))
        const taken = new Set(keep.filter((a) => a.studentId === studentId).map((a) => a.sessionId))
        const added = run.filter((x) => !taken.has(x.id) && !closed(x.id)).map((x) => ({ sessionId: x.id, studentId, status: "leave" as const, markedBy: me.id, markedAt: now.toISOString(), noQuota: noQuota || undefined, leaveGroup: groupId }))
        set({ attendance: [...keep, ...added] })
        syncMakeUp(studentId, beforeEnds)
        log("attendance", [studentId], cur?.leaveGroup ? "แก้การลา" : "ลา", `เลือกเอง ${added.length} คาบ · ${noQuota ? "ไม่หักโควตา" : "หักโควตา"}`)
        return { ok: true, value: { marked: added.length } }
      },

      settleAttendance: () => {
        const st = get()
        const now = st.now()
        const add: Attendance[] = []
        for (const se of st.sessions) {
          if (se.cancelled || !Sch.hasEnded(se, now)) continue
          for (const sid of Att.unsettledPresent(se, st.attendance, st.leaves)) add.push({ sessionId: se.id, studentId: sid, status: "present", markedBy: "system", markedAt: now.toISOString() })
        }
        if (!add.length) return
        set({ attendance: [...st.attendance, ...add] })
        // the child of a test / trial moves the lead on, same as a hand-made "มา" mark did
        for (const a of add) {
          const asm = Forms.assessmentIn(a.sessionId, a.studentId, get().assessments)
          if (asm && Forms.allAssessmentsAttended(asm.leadId, asm.type, get().assessments, get().attendance)) advanceLead(asm.leadId, Forms.ATTENDED_STAGE[asm.type])
        }
      },
      mark: (sessionId, studentId, status, opts) => {
        const s = get()
        const me = s.me()
        if (!can(me, "attendance.mark")) return fail("คุณไม่มีสิทธิ์เช็คชื่อ")
        const se = s.sessions.find((x) => x.id === sessionId)!
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("เช็คชื่อได้เฉพาะคาบที่คุณสอน")
        const r = Att.canMark(se, status, s.now())
        if (!r.ok) return r
        if (Sum.sessionLocked(sessionId, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        const rest = s.attendance.filter((a) => !(a.sessionId === sessionId && a.studentId === studentId))
        const beforeEnds = resolvedFor(studentId)
        // C3: summaries only exist for present students; keep text as draft instead of deleting silently
        set({ attendance: [...rest, { sessionId, studentId, status, markedBy: me.id, markedAt: s.now().toISOString(), noQuota: status === "leave" && opts?.noQuota ? true : undefined }] })
        const before = s.attendance.find((a) => a.sessionId === sessionId && a.studentId === studentId)
        const L = { present: "มา", leave: "ลา" } as const
        log("attendance", [studentId], before ? "แก้การเช็คชื่อ" : "เช็คชื่อ", `${se.subject} ${fmtDate(se.date)} ${se.start} · ${before ? `${L[before.status]} → ` : ""}${L[status]}${status === "leave" ? (opts?.noQuota ? " (ไม่หักโควตา)" : " (หักโควตา)") : ""}`)
        // the child really came to the test/trial → lead moves on by itself
        const asm = Forms.assessmentIn(sessionId, studentId, s.assessments)
        // several subjects on different days → moves on only after the last one
        if (asm && status === "present" && Forms.allAssessmentsAttended(asm.leadId, asm.type, s.assessments, get().attendance))
          advanceLead(asm.leadId, Forms.ATTENDED_STAGE[asm.type])
        syncMakeUp(studentId, beforeEnds)
        // C5: leave beyond quota is allowed but flagged (quota rule awaiting owner confirmation)
        if (status === "leave" && !opts?.noQuota) {
          const ent = Att.coveringEntitlement(studentId, se, s.entitlements)
          if (ent && !Att.leaveUnlimited(ent, s.classes) && Att.leavesUsed(ent, s.sessions, s.attendance.filter((a) => !(a.sessionId === sessionId && a.studentId === studentId)), s.leaves) >= Att.leaveQuota(ent))
            return { ok: true, value: undefined, warnings: [`ลาเกินโควตาแล้ว (โควตา ${Att.leaveQuota(ent)} ครั้ง) — แจ้งผู้ปกครองเรื่องการชดเชย`] }
        }
        return OK
      },

      saveExamResult: (input) => {
        const s = get()
        const me = s.me()
        const stu = s.students.find((x) => x.id === input.studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        const can = Exam.canRecordExam(me, stu, s.classes)
        if (!can.ok) return can
        const clean: Record<string, ExamScore> = {}
        for (const [subject, sc] of Object.entries(input.scores)) {
          const bad = Exam.validateScore(sc)
          if (bad) return fail(`${subject}: ${bad}`)
          clean[subject] = sc
        }
        const old = Exam.examOf(s.examResults, input.studentId, input.year, input.term)
        const rest = s.examResults.filter((r) => r !== old)
        if (!Object.keys(clean).length) {
          set({ examResults: rest })
          if (old) log("profile", [input.studentId], "ลบผลสอบโรงเรียน", `${Exam.termLabel(input.term)} ปีการศึกษา ${input.year + 543}`)
          return OK
        }
        const rec: ExamResult = { id: old?.id ?? uid("ex"), studentId: input.studentId, branchId: stu.branchId, year: input.year, term: input.term, scores: clean, enteredBy: me.id, updatedAt: s.now().toISOString() }
        set({ examResults: [...rest, rec] })
        log("profile", [input.studentId], old ? "แก้ผลสอบโรงเรียน" : "บันทึกผลสอบโรงเรียน", `${Exam.termLabel(input.term)} ปีการศึกษา ${input.year + 543} · ${Object.entries(clean).map(([k, v]) => `${k} ${v.score}/${v.full}`).join(", ")}`)
        return OK
      },

      setExamSubjects: (branchId, subjects) => {
        const s = get()
        const perm = requirePerm(s.me(), "course.manage")
        if (!perm.ok) return perm
        const list = [...new Set(subjects.map((x) => x.trim()).filter(Boolean))]
        if (!list.length) return fail("ต้องมีอย่างน้อย 1 วิชา")
        set({ branches: s.branches.map((b) => (b.id === branchId ? { ...b, examSubjects: list } : b)) })
        return OK
      },

      saveStudentLeave: (input) => {
        const s = get()
        const me = s.me()
        const r = Att.canSaveLeave(me, input.from, input.to, input.reason)
        if (!r.ok) return r
        const stu = s.students.find((x) => x.id === input.studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        const now = s.now()
        const editing = input.id ? s.leaves.find((l) => l.id === input.id) : undefined
        const rec = editing
          ? { ...editing, from: input.from, to: input.to, reason: input.reason.trim(), updatedBy: me.id, updatedAt: now.toISOString() }
          : { id: uid("lv"), studentId: input.studentId, from: input.from, to: input.to, reason: input.reason.trim(), createdBy: me.id, createdAt: now.toISOString() }
        const teacherIds = People.teachersOfStudent(input.studentId, s.sessions, toDateStr(now))
        set({
          leaves: editing ? s.leaves.map((l) => (l.id === rec.id ? rec : l)) : [rec, ...s.leaves],
          notifications: [
            Notif.notify({
              id: uid("no"), at: now, kind: "student_leave", href: `/students?open=${stu.id}`,
              title: editing ? "แก้ไขการลาไม่หักโควตา" : "บันทึกการลาไม่หักโควตา",
              body: `${stu.nickname} ลา ${fmtDate(input.from)} – ${fmtDate(input.to)} · ${input.reason.trim()}`,
              fromId: me.id, audience: { roles: ["manager"], branchId: stu.branchId, staffIds: teacherIds },
            }),
            ...s.notifications,
          ],
        })
        log("attendance", [input.studentId], editing ? "แก้ลาพักยาว" : "บันทึกลาพักยาว", `${fmtDate(input.from)} – ${fmtDate(input.to, { year: true })} · ${input.reason.trim()}`)
        return OK
      },

      clearMark: (sessionId, studentId) => {
        const s = get()
        const me = s.me()
        const se = s.sessions.find((x) => x.id === sessionId)!
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("แก้การเช็คชื่อได้เฉพาะคาบที่คุณสอน")
        const r = Att.canClear(se, s.now())
        if (!r.ok) return r
        if (Sum.sessionLocked(sessionId, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        const beforeEnds = resolvedFor(studentId)
        set({ attendance: s.attendance.filter((a) => !(a.sessionId === sessionId && a.studentId === studentId)) })
        log("attendance", [studentId], "ล้างการเช็คชื่อ", `${se.subject} ${fmtDate(se.date)} ${se.start}`)
        syncMakeUp(studentId, beforeEnds)
        return OK
      },

      removeStudentFromSession: (sessionId, studentId) => {
        const s = get()
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se || !se.studentIds.includes(studentId)) return fail("นักเรียนไม่ได้อยู่ในคาบนี้")
        const perm = sessionManager(s, se)
        if (!perm.ok) return perm
        if (Sum.sessionLocked(se.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        if (s.attendance.some((a) => a.sessionId === sessionId && a.studentId === studentId)) return fail("เช็คชื่อไปแล้ว — ล้างการเช็คชื่อก่อนถึงจะเอาออกได้")
        set({ sessions: s.sessions.map((x) => (x.id === sessionId ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId), rescheduledIn: x.rescheduledIn?.filter((y) => y !== studentId) } : x)), ...(perm.viaTeacher ? { notifications: [teacherEditNotice(s, se, "เอานักเรียนออกจากคาบ"), ...s.notifications] } : {}) })
        log("class", [studentId], "เอาออกจากคาบ", `${se.subject} ${fmtDate(se.date, { weekday: true })} ${se.start}`)
        return OK
      },

      rescheduleStudent: (fromSessionId, studentId, toSessionId) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.move")
        if (!perm.ok) return perm
        const from = s.sessions.find((x) => x.id === fromSessionId)
        const to = s.sessions.find((x) => x.id === toSessionId)
        if (!from || !to) return fail("ไม่พบคาบเรียน")
        if (!can(s.me(), "session.manage") && !Sch.teachersOf(from).includes(s.userId)) return fail("ครูย้ายได้เฉพาะนักเรียนในคาบที่ตัวเองสอน")
        const klass = s.classes.find((k) => k.id === to.classId)
        const r = Sch.canRescheduleStudent(from, to, studentId, s.now(), klass ? Sch.CAPACITY[klass.type] : Sch.CAPACITY.group)
        if (!r.ok) return r
        if (Sum.sessionLocked(from.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        if (s.attendance.some((a) => a.sessionId === fromSessionId && a.studentId === studentId)) return fail("เช็คชื่อคาบเดิมไปแล้ว — ล้างการเช็คชื่อก่อน")
        set({
          sessions: s.sessions.map((x) =>
            x.id === fromSessionId ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId), rescheduledOut: [...(x.rescheduledOut ?? []).filter((m) => m.studentId !== studentId), { studentId, toSessionId }] }
            : x.id === toSessionId ? { ...x, studentIds: [...x.studentIds, studentId], rescheduledIn: [...(x.rescheduledIn ?? []), studentId] }
            : x,
          ),
        })
        log("class", [studentId], Sch.MOVE_ONCE_ACTION, `${from.subject} ${fmtDate(from.date, { weekday: true })} ${from.start} → ${fmtDate(to.date, { weekday: true })} ${to.start}${klass ? ` · ${klass.name}` : ""}`)
        return OK
      },

      undoReschedule: (fromSessionId, studentId) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.move")
        if (!perm.ok) return perm
        const from = s.sessions.find((x) => x.id === fromSessionId)
        const move = from?.rescheduledOut?.find((m) => m.studentId === studentId)
        const to = s.sessions.find((x) => x.id === move?.toSessionId)
        if (!from || !move) return fail("ไม่พบการย้ายคาบนี้")
        if (to && s.attendance.some((a) => a.sessionId === to.id && a.studentId === studentId)) return fail("เช็คชื่อในคาบที่ย้ายไปแล้ว — ยกเลิกการย้ายไม่ได้")
        if (Sch.sessionState(from, s.now()) === "closed") return fail("คาบเดิมปิดแล้ว")
        set({
          sessions: s.sessions.map((x) =>
            x.id === fromSessionId ? { ...x, studentIds: [...x.studentIds, studentId], rescheduledOut: x.rescheduledOut?.filter((m) => m.studentId !== studentId) }
            : to && x.id === to.id ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId), rescheduledIn: x.rescheduledIn?.filter((y) => y !== studentId) }
            : x,
          ),
        })
        log("class", [studentId], Sch.MOVE_UNDO_ACTION, `กลับมาเรียน ${fmtDate(from.date, { weekday: true })} ${from.start}`)
        return OK
      },

      moveStudentToClass: (fromSessionId, studentId, toClassId, count) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.move")
        if (!perm.ok) return perm
        const from = s.sessions.find((x) => x.id === fromSessionId)
        const to = s.classes.find((k) => k.id === toClassId)
        if (!from || !to) return fail("ไม่พบคาบหรือคลาส")
        if (!can(s.me(), "session.manage") && !Sch.teachersOf(from).includes(s.userId)) return fail("ครูย้ายได้เฉพาะนักเรียนในคาบที่ตัวเองสอน")
        const r = Sch.canMoveToClass(from, to, studentId, s.now(), s.students.find((x) => x.id === studentId)?.grade)
        if (!r.ok) return r
        if (Sum.sessionLocked(from.id, s.summaries)) return fail("คาบนี้ส่งสรุปให้ผู้ปกครองแล้ว แก้ไขไม่ได้")
        const oldClass = s.classes.find((k) => k.id === from.classId)!
        const now = s.now()
        const marked = (sid: ID) => s.attendance.some((a) => a.sessionId === sid && a.studentId === studentId)
        const byDate = (a: Session, b: Session) => (a.date + a.start).localeCompare(b.date + b.start)
        // from this session on: out of the old class's sessions (not checked in yet), into the new class's upcoming ones
        const leavingAll = s.sessions.filter((x) => x.classId === oldClass.id && x.date >= from.date && x.studentIds.includes(studentId) && Sch.sessionState(x, now) === "upcoming" && !marked(x.id)).sort(byDate)
        const joiningAll = s.sessions.filter((x) => x.classId === to.id && x.date >= from.date && !x.cancelled && !x.studentIds.includes(studentId) && Sch.sessionState(x, now) === "upcoming").sort(byDate)
        // owner 2026-11-04: `count` moves only the next N of each; omit = all. A partial move keeps the student in the
        // old class for the sessions that stay (so they attend both days); only a full move removes them from it.
        const n = count && count > 0 ? Math.min(count, leavingAll.length, joiningAll.length) : undefined
        if (count !== undefined && (!n || n < 1)) return fail("ไม่มีคาบว่างพอให้ย้าย — เลือกจำนวนน้อยลง หรือดูคาบของคลาสปลายทาง")
        const leaving = n === undefined ? leavingAll : leavingAll.slice(0, n)
        const joining = n === undefined ? joiningAll : joiningAll.slice(0, n)
        const fullMove = leaving.length >= leavingAll.length // no old-class session left → leave the class for good
        const leaveIds = new Set(leaving.map((x) => x.id)), joinIds = new Set(joining.map((x) => x.id))
        const widened = s.entitlements.filter((e) => e.studentId === studentId && e.to >= from.date && e.classIds.includes(oldClass.id) && !e.classIds.includes(to.id)).map((e) => e.id)
        const move: ClassMove = { id: uid("mv"), studentId, fromClassId: oldClass.id, toClassId: to.id, fromSessionId: from.id, at: now.toISOString(), by: s.userId, leftSessionIds: [...leaveIds], joinedSessionIds: [...joinIds], entitlementIds: widened }
        set({
          classMoves: [...(s.classMoves ?? []), move],
          // a partial move keeps the student on the old class roster; only a full move takes them off it
          classes: s.classes.map((k) => (k.id === oldClass.id && fullMove ? { ...k, studentIds: k.studentIds.filter((y) => y !== studentId) } : k.id === to.id && !k.studentIds.includes(studentId) ? { ...k, studentIds: [...k.studentIds, studentId] } : k)),
          sessions: s.sessions.map((x) => (leaveIds.has(x.id) ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId) } : joinIds.has(x.id) ? { ...x, studentIds: [...x.studentIds, studentId] } : x)),
          // the running package now pays for the new class too — its end date stays (owner 2026-10-14: no extension)
          entitlements: s.entitlements.map((e) => (e.studentId === studentId && e.to >= from.date && e.classIds.includes(oldClass.id) && !e.classIds.includes(to.id) ? { ...e, classIds: [...e.classIds, to.id] } : e)),
        })
        const when = (k: typeof to) => `ทุก${TH_DAYS_FULL[k.weekday]} ${k.start}`
        log("class", [studentId], Sch.MOVE_CLASS_ACTION, `${oldClass.name} (${when(oldClass)}) → ${to.name} (${when(to)})${fullMove ? "" : ` · ${leaving.length} คาบ (ย้ายบางส่วน · อยู่ทั้งสองคลาส)`} · มีผลตั้งแต่ ${fmtDate(from.date, { weekday: true, year: true })} · ออก ${leaving.length} คาบ · เข้า ${joining.length} คาบ`)
        return { ok: true, value: { added: joining.length, removed: leaving.length }, warnings: r.warnings }
      },

      classMoves: [],

      undoClassMove: (moveId) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.move")
        if (!perm.ok) return perm
        const m = (s.classMoves ?? []).find((x) => x.id === moveId)
        if (!m) return fail("ไม่พบการย้ายนี้")
        const r = Sch.canUndoClassMove(m, s.attendance)
        if (!r.ok) return r
        const now = s.now()
        const upcoming = (id: ID) => { const x = s.sessions.find((y) => y.id === id); return !!x && Sch.sessionState(x, now) === "upcoming" }
        const back = new Set(m.leftSessionIds.filter(upcoming)), out = new Set(m.joinedSessionIds.filter(upcoming))
        const oldClass = s.classes.find((k) => k.id === m.fromClassId), newClass = s.classes.find((k) => k.id === m.toClassId)
        set({
          classes: s.classes.map((k) => (k.id === m.toClassId ? { ...k, studentIds: k.studentIds.filter((y) => y !== m.studentId) } : k.id === m.fromClassId && !k.studentIds.includes(m.studentId) ? { ...k, studentIds: [...k.studentIds, m.studentId] } : k)),
          sessions: s.sessions.map((x) => (out.has(x.id) ? { ...x, studentIds: x.studentIds.filter((y) => y !== m.studentId) } : back.has(x.id) && !x.studentIds.includes(m.studentId) ? { ...x, studentIds: [...x.studentIds, m.studentId] } : x)),
          entitlements: s.entitlements.map((e) => (m.entitlementIds.includes(e.id) ? { ...e, classIds: e.classIds.filter((c) => c !== m.toClassId) } : e)),
          classMoves: s.classMoves.map((x) => (x.id === moveId ? { ...x, undoneAt: now.toISOString(), undoneBy: s.userId } : x)),
        })
        log("class", [m.studentId], Sch.MOVE_UNDO_ACTION, `ย้อนกลับย้ายคลาสถาวร: ${newClass?.name ?? "?"} → กลับ ${oldClass?.name ?? "?"} · คืน ${back.size} คาบ`)
        return OK
      },

      removeStudentFromClass: (classId, studentId) => {
        const s = get()
        const perm = requirePerm(s.me(), "class.manage")
        if (!perm.ok) return perm
        const k = s.classes.find((c) => c.id === classId)!
        const r = Att.removeFromClass(k, studentId, s.sessions, s.now())
        set({ classes: s.classes.map((c) => (c.id === classId ? r.klass : c)), sessions: r.sessions })
        log("class", [studentId], "ออกจากคลาส", `${k.name} · ${r.removedFrom} คาบที่ยังไม่เริ่ม`)
        return { ok: true, value: { removedFrom: r.removedFrom } }
      },

      // ---------------- summaries ----------------
      applyLessonToSession: (sessionId, lesson, text) => {
        const s = get()
        const me = s.me()
        const se = s.sessions.find((x) => x.id === sessionId)!
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("เขียนสรุปได้เฉพาะคาบที่คุณสอน")
        const present = s.attendance.filter((a) => a.sessionId === sessionId && a.status === "present").map((a) => a.studentId)
        const at = s.now().toISOString()
        const L = { bookId: lesson.bookId || undefined, topicId: lesson.topicId || undefined, detail: lesson.detail?.trim() || undefined }
        let count = 0
        let summaries = s.summaries
        for (const studentId of present) {
          const ex = summaries.find((x) => x.sessionId === sessionId && x.studentId === studentId)
          if (ex && ex.status !== "draft" && ex.status !== "changes_requested") continue // already submitted — leave it
          count++
          summaries = ex
            ? summaries.map((x) => (x === ex ? { ...x, ...L, ...(text?.trim() ? { text: text.trim() } : {}), lastEditorId: me.id, history: [...x.history, { at, by: me.id, action: "edit" as const }] } : x))
            : [...summaries, { id: uid("sm"), sessionId, studentId, ...L, text: text?.trim() ?? "", status: "draft" as const, authorId: me.id, lastEditorId: me.id, history: [{ at, by: me.id, action: "write" as const }] }]
        }
        set({ summaries })
        return { ok: true, value: { count } }
      },

      addLessonBook: (branchId, name) => {
        const s = get()
        if (!Les.canUseCatalog(s.me(), branchId)) return fail("เฉพาะครู/ผู้ตรวจสรุปของสาขานี้")
        const err = Les.validateCatalogName(name)
        if (err) return fail(err)
        const same = Les.findSame(Les.booksOf(branchId, s.lessonBooks), name)
        if (same) return { ok: true, value: same }
        const b: LessonBook = { id: uid("bk"), branchId, name: Les.cleanName(name), createdBy: s.userId, createdAt: s.now().toISOString() }
        set({ lessonBooks: [...s.lessonBooks, b] })
        return { ok: true, value: b }
      },

      addLessonTopic: (bookId, name) => {
        const s = get()
        const book = s.lessonBooks.find((b) => b.id === bookId)
        if (!book) return fail("เลือกหนังสือก่อน")
        if (!Les.canUseCatalog(s.me(), book.branchId)) return fail("เฉพาะครู/ผู้ตรวจสรุปของสาขานี้")
        const err = Les.validateCatalogName(name)
        if (err) return fail(err)
        const same = Les.findSame(Les.topicsOf(bookId, s.lessonTopics), name)
        if (same) return { ok: true, value: same }
        const t: LessonTopic = { id: uid("tp"), bookId, name: Les.cleanName(name), createdBy: s.userId, createdAt: s.now().toISOString() }
        set({ lessonTopics: [...s.lessonTopics, t] })
        return { ok: true, value: t }
      },

      renameLessonItem: (kind, id, name) => {
        const s = get()
        const err = Les.validateCatalogName(name)
        if (err) return fail(err)
        const book = kind === "book" ? s.lessonBooks.find((b) => b.id === id) : s.lessonBooks.find((b) => b.id === s.lessonTopics.find((t) => t.id === id)?.bookId)
        if (!book || !Les.canUseCatalog(s.me(), book.branchId)) return fail("เฉพาะครู/ผู้ตรวจสรุปของสาขานี้")
        const siblings = kind === "book" ? Les.booksOf(book.branchId, s.lessonBooks) : Les.topicsOf(book.id, s.lessonTopics)
        const same = Les.findSame(siblings.filter((x) => x.id !== id), name)
        if (same) return fail(`มี "${same.name}" อยู่แล้ว — ใช้ "รวมเข้ากับ" แทนการเปลี่ยนชื่อ`)
        if (kind === "book") set({ lessonBooks: s.lessonBooks.map((b) => (b.id === id ? { ...b, name: Les.cleanName(name) } : b)) })
        else set({ lessonTopics: s.lessonTopics.map((t) => (t.id === id ? { ...t, name: Les.cleanName(name) } : t)) })
        return OK
      },

      mergeLessonItem: (kind, fromId, intoId) => {
        const s = get()
        if (fromId === intoId) return fail("เลือกอีกรายการที่จะรวมเข้า")
        const bookOf = (id: ID) => (kind === "book" ? s.lessonBooks.find((b) => b.id === id) : s.lessonBooks.find((b) => b.id === s.lessonTopics.find((t) => t.id === id)?.bookId))
        const book = bookOf(intoId)
        if (!book || bookOf(fromId)?.branchId !== book.branchId || !Les.canUseCatalog(s.me(), book.branchId)) return fail("รวมได้เฉพาะรายการในสาขาเดียวกัน")
        let { summaries, lessonTopics } = s
        let moved = 0
        if (kind === "book") {
          // topics come along; a topic already in the kept book (same name) takes the summaries of its twin
          const keep = Les.topicsOf(intoId, lessonTopics)
          for (const t of Les.topicsOf(fromId, lessonTopics)) {
            const twin = Les.findSame(keep, t.name)
            if (twin) { summaries = summaries.map((x) => (x.topicId === t.id ? { ...x, topicId: twin.id } : x)); lessonTopics = lessonTopics.filter((x) => x.id !== t.id) }
            else lessonTopics = lessonTopics.map((x) => (x.id === t.id ? { ...x, bookId: intoId } : x))
          }
          summaries = summaries.map((x) => (x.bookId === fromId ? (moved++, { ...x, bookId: intoId }) : x))
          set({ summaries, lessonTopics, lessonBooks: s.lessonBooks.filter((b) => b.id !== fromId) })
        } else {
          summaries = summaries.map((x) => (x.topicId === fromId ? (moved++, { ...x, topicId: intoId }) : x))
          set({ summaries, lessonTopics: lessonTopics.filter((t) => t.id !== fromId) })
        }
        return { ok: true, value: { moved } }
      },

      saveLesson: (sessionId, studentId, lesson, linkedIds) => {
        const s = get()
        const me = s.me()
        if (!can(me, "summary.write") && !can(me, "summary.approve")) return fail("คุณไม่มีสิทธิ์เขียนสรุป")
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!se) return fail("ไม่พบคาบ")
        if (!can(me, "session.manage") && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("เขียนสรุปได้เฉพาะคาบที่คุณสอน")
        const at = s.now().toISOString()
        const L = { bookId: lesson.bookId || undefined, topicId: lesson.topicId || undefined, detail: lesson.detail?.trim() || undefined }
        const ids = [...new Set([studentId, ...linkedIds])]
        const cur = s.summaries.find((x) => x.sessionId === sessionId && x.studentId === studentId)
        const oldLink = cur?.lessonLink
        const link = ids.length > 1 ? (oldLink ?? uid("ll")) : undefined
        let summaries = s.summaries.map((x) => {
          if (x.sessionId !== sessionId) return x
          if (ids.includes(x.studentId)) return { ...x, ...L, lessonLink: link }
          if (oldLink && x.lessonLink === oldLink) return { ...x, lessonLink: undefined } // left out → keeps its copy
          return x
        })
        for (const sid of ids) {
          if (summaries.some((x) => x.sessionId === sessionId && x.studentId === sid)) continue
          summaries = [...summaries, { id: uid("sm"), sessionId, studentId: sid, ...L, lessonLink: link, text: "", status: "draft", authorId: me.id, lastEditorId: me.id, history: [{ at, by: me.id, action: "write" }] }]
        }
        // a group of one is no group
        const size = new Map<ID, number>()
        summaries.forEach((x) => x.sessionId === sessionId && x.lessonLink && size.set(x.lessonLink, (size.get(x.lessonLink) ?? 0) + 1))
        set({ summaries: summaries.map((x) => (x.sessionId === sessionId && x.lessonLink && (size.get(x.lessonLink) ?? 0) < 2 ? { ...x, lessonLink: undefined } : x)) })
        return OK
      },

      unlinkLesson: (sessionId, studentId) => {
        const s = get()
        const cur = s.summaries.find((x) => x.sessionId === sessionId && x.studentId === studentId)
        if (!cur?.lessonLink) return OK
        const link = cur.lessonLink
        const left = s.summaries.filter((x) => x.sessionId === sessionId && x.lessonLink === link && x.studentId !== studentId).length
        set({ summaries: s.summaries.map((x) => (x.sessionId === sessionId && (x.studentId === studentId || (left < 2 && x.lessonLink === link)) && x.lessonLink === link ? { ...x, lessonLink: undefined } : x)) })
        return OK
      },

      saveSummaryShared: (sessionId, studentId, text, submit, linkedIds) => {
        const first = get().saveSummary(sessionId, studentId, text, submit)
        if (!first.ok) return first
        const ids = [...new Set([studentId, ...linkedIds])]
        let skipped = 0
        for (const sid of ids) {
          if (sid === studentId) continue
          const r = get().saveSummary(sessionId, sid, text, false)
          if (!r.ok) skipped++
        }
        const s = get()
        const cur = s.summaries.find((x) => x.sessionId === sessionId && x.studentId === studentId)
        const oldLink = cur?.studentLink
        const done = new Set(ids.filter((sid) => { const x = s.summaries.find((y) => y.sessionId === sessionId && y.studentId === sid); return sid === studentId || x?.text === text }))
        const link = done.size > 1 ? (oldLink ?? uid("sl")) : undefined
        let summaries = s.summaries.map((x) => {
          if (x.sessionId !== sessionId) return x
          if (done.has(x.studentId)) return { ...x, studentLink: link }
          if (oldLink && x.studentLink === oldLink) return { ...x, studentLink: undefined }
          return x
        })
        const size = new Map<ID, number>()
        summaries.forEach((x) => x.sessionId === sessionId && x.studentLink && size.set(x.studentLink, (size.get(x.studentLink) ?? 0) + 1))
        summaries = summaries.map((x) => (x.sessionId === sessionId && x.studentLink && (size.get(x.studentLink) ?? 0) < 2 ? { ...x, studentLink: undefined } : x))
        set({ summaries })
        return { ok: true, value: { skipped } }
      },

      unlinkStudentSummary: (sessionId, studentId) => {
        const s = get()
        const cur = s.summaries.find((x) => x.sessionId === sessionId && x.studentId === studentId)
        if (!cur?.studentLink) return OK
        const link = cur.studentLink
        const left = s.summaries.filter((x) => x.sessionId === sessionId && x.studentLink === link && x.studentId !== studentId).length
        set({ summaries: s.summaries.map((x) => (x.sessionId === sessionId && x.studentLink === link && (x.studentId === studentId || left < 2) ? { ...x, studentLink: undefined } : x)) })
        return OK
      },

      saveSummary: (sessionId, studentId, text, submit, lesson) => {
        const s = get()
        const me = s.me()
        if (!text.trim() && submit) return fail("เขียนสรุปก่อนส่ง")
        const existing = s.summaries.find((x) => x.sessionId === sessionId && x.studentId === studentId)
        if (existing) {
          const r = Sum.canEdit(existing, me)
          if (!r.ok) return r
        } else if (!can(me, "summary.write") && !can(me, "summary.approve")) return fail("คุณไม่มีสิทธิ์เขียนสรุป")
        const se = s.sessions.find((x) => x.id === sessionId)
        if (!can(me, "session.manage") && se && se.teacherId !== me.id && !se.coTeacherIds.includes(me.id)) return fail("เขียนสรุปได้เฉพาะคาบที่คุณสอน")
        // owner 2026-11-02: draft any time, but a summary can only be submitted once the session has ended; a session
        // whose summary already reached parents is locked.
        // owner 2026-11-26: Student Summaries are independent — only the one already approved / sent is locked (canEdit above)
        if (submit && se && !Sch.hasEnded(se, s.now())) return fail("ส่งสรุปได้หลังคาบเรียนจบแล้ว — ระหว่างนี้บันทึกร่างไว้ก่อนได้")
        const at = s.now().toISOString()
        const L = lesson ? { bookId: lesson.bookId || undefined, topicId: lesson.topicId || undefined, detail: lesson.detail?.trim() || undefined, level: lesson.level && lesson.level >= 1 && lesson.level <= 5 ? Math.round(lesson.level) : undefined,
          subjectLevels: lesson.subjectLevels && Object.keys(lesson.subjectLevels).length ? Object.fromEntries(Object.entries(lesson.subjectLevels).filter(([, v]) => v >= 1 && v <= 5).map(([k, v]) => [k, Math.round(v)])) : undefined } : {}
        const next: LessonSummary = existing
          ? { ...existing, ...L, text, lastEditorId: me.id, status: submit ? "submitted" : existing.status === "changes_requested" ? "changes_requested" : "draft", history: [...existing.history, { at, by: me.id, action: submit ? "submit" : "edit" }] }
          : { id: uid("sm"), sessionId, studentId, ...L, text, status: submit ? "submitted" : "draft", authorId: me.id, lastEditorId: me.id, history: [{ at, by: me.id, action: submit ? "submit" : "write" }] }
        set({ summaries: existing ? s.summaries.map((x) => (x.id === existing.id ? next : x)) : [...s.summaries, next] })
        return OK
      },

      requestSummaryChanges: (id, note) => {
        const s = get()
        const me = s.me()
        if (!note.trim()) return fail("บอกครูว่าต้องแก้อะไร")
        const cur = s.summaries.find((x) => x.id === id)!
        const ok = Sum.canRequestChanges(cur, me)
        if (!ok.ok) return ok
        set({ summaries: s.summaries.map((x) => (x.id === id ? { ...x, status: "changes_requested", history: [...x.history, { at: s.now().toISOString(), by: me.id, action: "request_changes", note }] } : x)) })
        return OK
      },

      approveSummary: (id, forceRemark) => {
        const s = get()
        const cur = s.summaries.find((x) => x.id === id)!
        const forced = forceRemark !== undefined
        const r = forced ? Sum.canForceApprove(cur, s.me(), forceRemark) : Sum.canApprove(cur, s.me())
        if (!r.ok) return r
        const event = { at: s.now().toISOString(), by: s.userId, action: forced ? ("force_approve" as const) : ("approve" as const), note: forced ? forceRemark.trim() : undefined }
        const se = s.sessions.find((x) => x.id === cur.sessionId)
        const stu = s.students.find((x) => x.id === cur.studentId)
        set({
          summaries: s.summaries.map((x) => (x.id === id ? { ...x, status: "approved", history: [...x.history, event] } : x)),
          notifications: forced && se
            ? [forceNotice(s, se.branchId, "สรุปการเรียน", `${stu?.nickname ?? ""} · ${se.subject} ${fmtDate(se.date)}`, forceRemark, `/calendar?sessionId=${se.id}`), ...s.notifications]
            : s.notifications,
        })
        return OK
      },

      sendSummary: (id) => {
        const s = get()
        const cur = s.summaries.find((x) => x.id === id)!
        const stu = s.students.find((x) => x.id === cur.studentId)!
        const parents = s.families.find((f) => f.id === stu.familyId)?.parents ?? []
        const r = Sum.canSend(cur, parents)
        if (!r.ok) return r
        const se = s.sessions.find((x) => x.id === cur.sessionId)!
        const delivery = pushLine(stu.familyId, Msg.summaryMessage(cur, { student: stu, session: se, book: s.lessonBooks.find((b) => b.id === cur.bookId)?.name, topic: s.lessonTopics.find((t) => t.id === cur.topicId)?.name, brand: s.branches.find((b) => b.id === stu.branchId)?.brand }), (ok, error) => {
          if (ok) return log("attendance", [cur.studentId], "ส่งสรุปการเรียน", "ถึงผู้ปกครองทาง LINE แล้ว")
          // not delivered → back to "approved" so it can be sent again
          set((st) => ({ summaries: st.summaries.map((x) => (x.id === id ? { ...x, status: "approved", history: x.history.slice(0, -1) } : x)) }))
          toast.error(`ส่งสรุปของ ${stu.nickname} ทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
        }, { everyone: true })
        set({ summaries: s.summaries.map((x) => (x.id === id ? { ...x, status: "sent", history: [...x.history, { at: s.now().toISOString(), by: s.userId, action: "send" }] } : x)) })
        // owner 2026-11-20: no LINE is not a failure — the summary is "sent": it waits on the web (parent app) and stays in History
        if (delivery === "no_line") log("attendance", [cur.studentId], "ส่งสรุปการเรียน", "ผู้ปกครองยังไม่ได้ผูก LINE — เก็บไว้ในแอปผู้ปกครอง + History")
        if (delivery === "delivered") log("attendance", [cur.studentId], "ส่งสรุปการเรียน", "ส่งถึงผู้ปกครองทาง LINE")
        return { ok: true, value: { delivered: delivery !== "no_line" } }
      },

      keepSummary: (id) => {
        const s = get()
        const cur = s.summaries.find((x) => x.id === id)
        if (!cur) return fail("ไม่พบสรุป")
        if (!can(s.me(), "summary.approve")) return fail("เฉพาะผู้อนุมัติสรุปเท่านั้น")
        const r = Sum.canKeep(cur)
        if (!r.ok) return r
        // closed like a sent one (locks the session, counts as done) — but nothing goes to LINE, and it stays as History
        set({ summaries: s.summaries.map((x) => (x.id === id ? { ...x, status: "sent", toParent: false, history: [...x.history, { at: s.now().toISOString(), by: s.userId, action: "keep" as const }] } : x)) })
        log("attendance", [cur.studentId], "เก็บสรุปการเรียนเป็น History", "ไม่ได้ส่งผู้ปกครอง (เก็บไว้ใช้สร้าง Course Summary)")
        return OK
      },

      saveCourseSummary: (entitlementId, studentId, fields, submit) => {
        const s = get()
        const me = s.me()
        if (!fields.overallProgress.trim() && submit) return fail("เขียน Overall Progress ก่อนส่ง")
        const existing = s.courseSummaries.find((x) => x.entitlementId === entitlementId)
        if (existing) {
          const r = Sum.canEdit(existing, me)
          if (!r.ok) return r
        } else if (!can(me, "summary.write") && !can(me, "summary.approve")) return fail("คุณไม่มีสิทธิ์เขียนสรุป")
        const at = s.now().toISOString()
        const next: CourseSummary = existing
          ? { ...existing, ...fields, lastEditorId: me.id, status: submit ? "submitted" : existing.status === "changes_requested" ? "changes_requested" : "draft", history: [...existing.history, { at, by: me.id, action: submit ? "submit" : "edit" }] }
          : { id: uid("cs"), entitlementId, studentId, ...fields, status: submit ? "submitted" : "draft", authorId: me.id, lastEditorId: me.id, history: [{ at, by: me.id, action: submit ? "submit" : "write" }] }
        set({ courseSummaries: existing ? s.courseSummaries.map((x) => (x.id === existing.id ? next : x)) : [...s.courseSummaries, next] })
        return OK
      },

      requestCourseSummaryChanges: (id, note) => {
        const s = get()
        const me = s.me()
        if (!note.trim()) return fail("บอกครูว่าต้องแก้อะไร")
        const cur = s.courseSummaries.find((x) => x.id === id)!
        const ok = Sum.canRequestChanges(cur, me)
        if (!ok.ok) return ok
        set({ courseSummaries: s.courseSummaries.map((x) => (x.id === id ? { ...x, status: "changes_requested", history: [...x.history, { at: s.now().toISOString(), by: me.id, action: "request_changes", note }] } : x)) })
        return OK
      },

      approveCourseSummary: (id, forceRemark) => {
        const s = get()
        const cur = s.courseSummaries.find((x) => x.id === id)!
        const forced = forceRemark !== undefined
        const r = forced ? Sum.canForceApprove(cur, s.me(), forceRemark) : Sum.canApprove(cur, s.me())
        if (!r.ok) return r
        const event = { at: s.now().toISOString(), by: s.userId, action: forced ? ("force_approve" as const) : ("approve" as const), note: forced ? forceRemark.trim() : undefined }
        const stu = s.students.find((x) => x.id === cur.studentId)
        set({
          courseSummaries: s.courseSummaries.map((x) => (x.id === id ? { ...x, status: "approved", history: [...x.history, event] } : x)),
          notifications: forced && stu
            ? [forceNotice(s, stu.branchId, "สรุปจบคอร์ส", stu.nickname, forceRemark, `/students?open=${stu.id}`), ...s.notifications]
            : s.notifications,
        })
        return OK
      },

      sendCourseSummary: (id) => {
        const s = get()
        const cur = s.courseSummaries.find((x) => x.id === id)!
        const stu = s.students.find((x) => x.id === cur.studentId)!
        const parents = s.families.find((f) => f.id === stu.familyId)?.parents ?? []
        const r = Sum.canSend(cur, parents)
        if (!r.ok) return r
        const ent = s.entitlements.find((x) => x.id === cur.entitlementId)!
        const course = s.courses.find((x) => x.id === ent.courseId)
        const delivery = pushLine(stu.familyId, Msg.courseSummaryMessage(cur, { student: stu, course: { name: course?.name ?? "Course" }, entitlement: ent, brand: s.branches.find((b) => b.id === stu.branchId)?.brand },
          process.env.NEXT_PUBLIC_LIFF_ID ? `https://liff.line.me/${process.env.NEXT_PUBLIC_LIFF_ID}?app=parent&cs=${cur.id}` : undefined), (ok, error) => {
          if (ok) return log("attendance", [cur.studentId], "ส่งสรุปจบคอร์ส", "ถึงผู้ปกครองทาง LINE แล้ว")
          set((st) => ({ courseSummaries: st.courseSummaries.map((x) => (x.id === id ? { ...x, status: "approved", history: x.history.slice(0, -1) } : x)) }))
          toast.error(`ส่งสรุปจบคอร์สของ ${stu.nickname} ทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
        }, { everyone: true })
        if (delivery === "no_line") return fail("ผู้ปกครองยังไม่ได้ผูก LINE — ยังไม่ได้ส่ง (สรุปยังอยู่สถานะอนุมัติแล้ว)")
        set({ courseSummaries: s.courseSummaries.map((x) => (x.id === id ? { ...x, status: "sent", history: [...x.history, { at: s.now().toISOString(), by: s.userId, action: "send" }] } : x)) })
        if (delivery === "delivered") log("attendance", [cur.studentId], "ส่งสรุปจบคอร์ส", "ส่งถึงผู้ปกครองทาง LINE")
        return { ok: true, value: { delivered: true } }
      },

      // ---------------- billing ----------------
      saveInvoice: (inv, opts) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const blank = !!opts?.blank && inv.lines.length === 0
        const existing = s.invoices.find((x) => x.id === inv.id)
        if (existing && existing.status !== "draft" && existing.status !== "pending_approval" && !(existing.status === "approved" && !existing.number)) return fail("แก้ได้เฉพาะใบที่ยังไม่ออกเลข Official")
        const submit = !!opts?.submit
        // owner 2026-11-24: creating (not drafting) an invoice needs a bank account at the branch
        if (submit && (!existing || existing.status === "draft")) { const blockedBy = Bank.billingBlockReason(s.branches.find((b) => b.id === inv.branchId)!)
        if (blockedBy) return fail(blockedBy)
        }
        // owner 2026-11-26: creating an invoice needs a pay-by date (14 days · 30 days · own date) — chosen every time
        if (submit && !inv.dueDate) return fail("เลือกกำหนดชำระ (14 วัน / 30 วัน / กำหนดเอง) ก่อนสร้างใบแจ้งหนี้")
        if (submit && (blank || (!inv.lines.length && !inv.advance.length && !inv.bookFee))) return fail("ใบนี้ยังไม่มีรายการ — เติมคอร์สก่อนสร้างใบแจ้งหนี้")
        const totals = Bill.invoiceTotals(inv, ctxOf(s, inv.branchId))
        const errs = blank ? [] : Bill.validateInvoiceDraft(inv, totals, { lastAssessment: Forms.lastAssessmentDate(inv.studentId, s.assessments) })
        if (errs.length) return fail(errs[0])
        // an extra bus day is charged once: it must still be pending (not on another live invoice)
        const open = new Set(Bill.pendingBusAddOns(inv.studentId, s.busAddOns, s.invoices, inv.id).map((x) => x.id))
        if ((inv.busExtras ?? []).some((x) => !open.has(x.addOnId))) return fail("ค่ารถเพิ่มบางวันถูกเรียกเก็บในใบอื่นแล้ว — เปิดใบใหม่อีกครั้ง")
        // a Credit Course goes on one live invoice at a time
        for (const l of inv.lines) {
          if (!l.creditId) continue
          const en = s.entitlements.find((e) => e.id === l.creditId)
          const on = en ? Credit.invoiceOfCredit(en, s.invoices) : undefined
          if (!en?.credit || en.invoiceId || (on && on.id !== inv.id)) return fail("Credit Course บางรายการถูกใช้ในใบอื่นแล้ว หรือชำระแล้ว — เปิดใบใหม่อีกครั้ง")
        }
        // credit can't be used twice or on another course
        for (const u of inv.creditsUsed ?? []) {
          const left = Refund.availableCredit(inv.studentId, u.courseId, s.creditNotes, s.invoices, inv.id).find((c) => c.creditNoteId === u.creditNoteId)?.amount ?? 0
          if (u.amount > left) return fail("เครดิตคอร์สถูกใช้ไปแล้วบางส่วน — เปิดใบใหม่อีกครั้ง")
        }
        // owner 2026-11-24: NO number at creation — the running number is issued by the Admin after approval (issueInvoice).
        // Draft = not created yet · Create Invoice = real data, pending approval · editing an approved (un-numbered) invoice sends it back for approval
        const number = existing?.number ?? inv.number ?? null
        const created = submit || (!!existing && existing.status !== "draft")
        const next: Invoice = { ...inv, number, status: created ? "pending_approval" : "draft" }
        const stu = s.students.find((x) => x.id === inv.studentId)
        const becamePending = created && existing?.status !== "pending_approval"
        set({
          invoices: existing ? s.invoices.map((x) => (x.id === inv.id ? next : x)) : [next, ...s.invoices],
          notifications: becamePending ? [approvalNeededNotice(next, stu?.nickname ?? ""), ...s.notifications] : s.notifications,
        })
        log("billing", [inv.studentId], existing ? "แก้ใบแจ้งหนี้" : created ? "สร้างใบแจ้งหนี้" : "บันทึกร่างใบแจ้งหนี้", `${number ?? (created ? "รออนุมัติ (ยังไม่มีเลข)" : "ร่าง")} · ${fmtMoney(totals.total)}`)
        return { ok: true, value: next }
      },

      startStudyBeforePay: (invoiceId, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!Credit.creditCourseOn(s.system.settings)) return fail("ระบบยังไม่เปิดใช้ Credit Course — เปิดที่ ตั้งค่า › System › การเงิน")
        if (!note.trim()) return fail("ใส่โน้ตนัดจ่าย")
        const inv = s.invoices.find((x) => x.id === invoiceId)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        if (inv.number || inv.status !== "approved") return fail("ทำได้เฉพาะใบที่อนุมัติแล้วและยังไม่ออกเลข Official")
        const stu = s.students.find((x) => x.id === inv.studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        const ctx = ctxOf(s, inv.branchId)
        const at = s.now().toISOString()
        let { entitlements, classes, sessions } = s
        const made: Entitlement[] = []
        const lines = inv.lines.map((line) => {
          if (line.creditId) return line
          const priced = Bill.quoteLine(line, ctx)
          if (!priced.quote || !priced.quote.sessions.length) return line
          const en = entitlementOf(inv.studentId, null, priced, ctx.branch)
          if (!en) return line
          const owed = Math.max(0, priced.amount + priced.courseFee - priced.promotion)
          const credited: Entitlement = { ...en, credit: { amount: owed, reason: note.trim(), by: s.userId, at, startDate: line.startDate, periods: line.periods, leftover: line.leftover, seats: line.seats } }
          entitlements = [...entitlements, credited]
          ;({ classes, sessions } = joinLine(inv.studentId, priced, classes, sessions))
          made.push(credited)
          return { ...line, creditId: credited.id }
        })
        if (!made.length) return fail("ใบนี้ไม่มีคอร์สที่เริ่มเรียนก่อนชำระได้")
        set({ entitlements, classes, sessions, invoices: s.invoices.map((x) => (x.id === inv.id ? { ...x, lines } : x)) })
        const names = made.map((e) => s.courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส").join(", ")
        log("billing", [inv.studentId], "ให้เข้าเรียนก่อนชำระ (CC)", `${names} · โน้ตนัดจ่าย: ${note.trim()}`)
        notifyCc(set, get, made[0], "CC: ให้เข้าเรียนก่อนชำระ", `${stu.nickname} · ${names} · ${note.trim()}`)
        return { ok: true, value: { count: made.length } }
      },

      addCreditCourse: ({ studentId, lines, reason, mergeInvoiceId, dueDate, makeDraft }) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!Credit.creditCourseOn(s.system.settings)) return fail("ระบบยังไม่เปิดใช้ Credit Course — เปิดที่ ตั้งค่า › System › การเงิน")
        const stu = s.students.find((x) => x.id === studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        if (!lines.length) return fail("เลือกคอร์สอย่างน้อย 1 คอร์ส")
        // owner 2026-12-02: several Credit Courses can share ONE invoice while it has no official number yet (nothing to void)
        const target = mergeInvoiceId ? s.invoices.find((x) => x.id === mergeInvoiceId) : undefined
        if (mergeInvoiceId && (!target || target.studentId !== studentId || target.number || !["draft", "pending_approval", "approved"].includes(target.status))) return fail("ใบที่เลือกรวมไม่ได้แล้ว (ออกเลขหรือยกเลิกไปแล้ว) — เลือกใหม่")
        const ctx = ctxOf(s, stu.branchId)
        const today = toDateStr(s.now())
        const at = s.now().toISOString()
        let { entitlements, classes, sessions } = s
        const made: Entitlement[] = []
        const invLines: CourseLine[] = []
        let owedTotal = 0
        for (const line of lines) {
          const v = Credit.validateCreditCourse({ courseId: line.courseId, classIds: line.classIds, periods: line.periods, reason })
          if (!v.ok) return v
          const priced = Bill.quoteLine({ ...line, id: uid("ln") }, ctx)
          if (!priced.quote || !priced.quote.sessions.length) return fail("ช่วงที่เลือกไม่มีคาบเรียน — เลื่อนวันเริ่มหรือเพิ่มจำนวนงวด")
          const en = entitlementOf(studentId, null, priced, ctx.branch)
          if (!en) return fail("สร้างแพ็กเกจไม่ได้")
          const owed = Math.max(0, priced.amount + priced.courseFee - priced.promotion)
          owedTotal += owed
          const credited: Entitlement = { ...en, credit: { amount: owed, reason: reason.trim(), by: s.userId, at, startDate: line.startDate, periods: line.periods, leftover: line.leftover, seats: line.seats } }
          entitlements = [...entitlements, credited]
          ;({ classes, sessions } = joinLine(studentId, priced, classes, sessions))
          made.push(credited)
          // the draft invoice carries the credit course as it is (class, dates and periods are fixed — they were already studied)
          invLines.push({ id: uid("ln"), courseId: line.courseId, classIds: line.classIds, startDate: line.startDate, periods: line.periods, leftover: line.leftover, seats: line.seats, creditId: credited.id, backdateRemark: Bill.isBackdated(line.startDate, today) ? "Credit Course — เรียนก่อนจ่าย" : undefined })
        }
        set({ entitlements, classes, sessions })
        // owner 2026-11-19: adding a Credit Course drops a Draft invoice for it right away (one draft for everything added together)
        // owner 2026-12-02: the Admin may say "not now" — the CC then stays "ยังไม่มีใบ" and the Dashboard / lists remind
        let invoice: Invoice | null = null
        if (makeDraft !== false) {
          const draft: Invoice = target ? { ...target, lines: [...target.lines, ...invLines], dueDate: [target.dueDate, dueDate].filter((d): d is DateStr => !!d).sort().pop() } : {
            id: uid("inv"), branchId: stu.branchId, studentId, number: null, lines: invLines, bus: [], busFeeId: null, busExtras: [], bookFee: 0, advance: [], concession: null,
            noteToParent: Bill.lastNoteFor(studentId, s.invoices), status: "draft", pdf: "none", createdBy: s.userId, createdAt: at, payments: [], dueDate,
          }
          const saved = get().saveInvoice(draft)
          if (!saved.ok) { set({ entitlements: s.entitlements, classes: s.classes, sessions: s.sessions }); return saved }
          invoice = saved.value
        }
        const names = made.map((e) => s.courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส").join(", ")
        log("billing", [studentId], "เพิ่ม Credit Course", `${names} · ${fmtMoney(owedTotal)} · เรียนก่อนจ่าย · โน้ตนัดจ่าย: ${reason.trim()} · ${invoice ? (target ? `รวมเข้าใบเดิม (Due date เดิม ${target.dueDate ?? "-"} · ใหม่ ${dueDate ?? "-"} → ใช้วันที่ไกลสุด)` : "สร้างใบร่าง") : "ยังไม่ออกใบ"}`)
        set((st) => ({ notifications: [Notif.notify({ id: uid("no"), at: st.now(), kind: "info", title: "เพิ่ม Credit Course", body: `${stu.nickname} · ${names} · ${fmtMoney(owedTotal)} — เรียนก่อนจ่าย · ${invoice ? "ใบร่างรอตรวจและส่ง" : "ยังไม่ได้ออกใบแจ้งหนี้"} · นัดจ่าย: ${reason.trim()}`, fromId: st.userId, audience: { roles: ["admin", "manager", "area_manager"], branchId: stu.branchId } }), ...st.notifications] }))
        // owner 2026-12-02: the family's CC total reaching ฿20,000 → MGR / RMGR / Director are told once (the add that crosses the line)
        const kidIds = new Set(s.students.filter((k) => stu.familyId ? k.familyId === stu.familyId : k.id === stu.id).map((k) => k.id))
        const familyOwed = Credit.creditOwedTotal(get().entitlements.filter((e) => kidIds.has(e.studentId) && e.credit && !e.invoiceId))
        if (familyOwed >= Credit.CC_ALERT_TOTAL && familyOwed - owedTotal < Credit.CC_ALERT_TOTAL) {
          const fam = s.families.find((f) => f.id === stu.familyId)
          set((st) => ({ notifications: [Notif.notify({ id: uid("no"), at: st.now(), kind: "info", title: "Credit Course ค้างเกิน " + fmtMoney(Credit.CC_ALERT_TOTAL), body: `${fam?.name ?? stu.nickname} · ค้างรวม ${fmtMoney(familyOwed)} (เรียนก่อนจ่าย)`, fromId: st.userId, audience: { roles: ["manager", "area_manager", "director"], branchId: stu.branchId } }), ...st.notifications] }))
        }
        return { ok: true, value: { entitlements: made, invoice } }
      },

      // ---- CC decisions (owner 2026-12-02) ----
      extendCreditDue: (entId, newDue, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!note.trim()) return fail("ใส่โน้ต — เหตุผลที่ขยายกำหนดชำระ")
        const en = s.entitlements.find((e) => e.id === entId)
        if (!en?.credit || en.invoiceId) return fail("ไม่พบ Credit Course ที่ค้าง")
        const on = Credit.invoiceOfCredit(en, s.invoices)
        if (!on) return fail("ยังไม่มีใบแจ้งหนี้ของ CC นี้ — ออกใบก่อน แล้วค่อยขยายกำหนดชำระ")
        if (newDue <= toDateStr(s.now())) return fail("กำหนดชำระใหม่ต้องเป็นวันหลังจากวันนี้")
        const at = s.now().toISOString()
        const onSame = new Set(s.entitlements.filter((e) => e.credit && !e.invoiceId && Credit.invoiceOfCredit(e, s.invoices)?.id === on.id).map((e) => e.id))
        set({
          invoices: s.invoices.map((i) => (i.id === on.id ? { ...i, dueDate: newDue } : i)),
          entitlements: s.entitlements.map((e) => (onSame.has(e.id) && e.credit ? { ...e, credit: { ...e.credit, decideNotifiedAt: undefined, events: [...(e.credit.events ?? []), { at, by: s.userId, action: "extend" as const, note: note.trim(), detail: `${on.dueDate ?? "—"} → ${newDue}` }] } } : e)),
        })
        log("billing", [en.studentId], "CC: ขยายกำหนดชำระ", `${on.number ?? "ใบ"} · ${on.dueDate ?? "—"} → ${newDue} · ${note.trim()}`)
        notifyCc(set, get, en, "CC: เรียนต่อ + ขยายกำหนดชำระ", `ขยายเป็น ${fmtDate(newDue)} · ${note.trim()}`)
        return { ok: true, value: undefined }
      },
      pauseCreditStudy: (entIds, scope, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!note.trim()) return fail("ใส่โน้ต — เหตุผลที่พักเรียน")
        const ents = s.entitlements.filter((e) => entIds.includes(e.id) && e.credit && !e.invoiceId)
        if (!ents.length || new Set(ents.map((e) => e.studentId)).size !== 1) return fail("เลือก CC ของนักเรียนคนเดียวกัน")
        const r = removeFromUpcoming(s, ents[0].studentId, scope === "all" ? null : new Set(ents.flatMap((e) => e.classIds)))
        const at = s.now().toISOString()
        set({
          sessions: r.sessions,
          entitlements: s.entitlements.map((e) => (entIds.includes(e.id) && e.credit ? { ...e, credit: { ...e.credit, state: "paused" as const, pausedSessionIds: e.id === ents[0].id ? r.removed : [], events: [...(e.credit.events ?? []), { at, by: s.userId, action: "pause" as const, note: note.trim(), detail: scope === "all" ? "ทุกคอร์ส" : "เฉพาะคอร์สนี้" }] } } : e)),
        })
        log("billing", [ents[0].studentId], "CC: พักเรียน", `${scope === "all" ? "ทุกคอร์ส" : "เฉพาะคอร์สที่ค้าง"} · ออกจาก ${r.removed.length} คาบ · ${note.trim()}`)
        notifyCc(set, get, ents[0], "CC: พักเรียน", `${scope === "all" ? "พักทุกคอร์ส" : "พักเฉพาะคอร์สที่ค้าง"} · ออกจาก ${r.removed.length} คาบ · ${note.trim()}`)
        return { ok: true, value: { removed: r.removed.length } }
      },
      resumeCreditStudy: (entId, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const en = s.entitlements.find((e) => e.id === entId)
        if (en?.credit?.state !== "paused") return fail("CC นี้ไม่ได้พักเรียนอยู่")
        const ids = new Set(en.credit.pausedSessionIds ?? [])
        const now = s.now()
        let restored = 0
        let skipped = 0
        const sessions = s.sessions.map((x) => {
          if (ids.has(x.id) && (x.cancelled || Sch.sessionState(x, now) !== "upcoming")) skipped++
          if (!ids.has(x.id) || x.cancelled || Sch.sessionState(x, now) !== "upcoming" || x.studentIds.includes(en.studentId)) return x
          restored++
          return { ...x, studentIds: [...x.studentIds, en.studentId] }
        })
        const at = now.toISOString()
        set({ sessions, entitlements: s.entitlements.map((e) => (e.credit?.state === "paused" && e.studentId === en.studentId ? { ...e, credit: { ...e.credit!, state: undefined, pausedSessionIds: undefined, events: [...(e.credit!.events ?? []), { at, by: s.userId, action: "resume" as const, note: note?.trim() || "คืนสิทธิ์เข้าเรียน" }] } } : e)) })
        log("billing", [en.studentId], "CC: คืนสิทธิ์เข้าเรียน", `กลับเข้า ${restored} คาบ${skipped ? ` · ข้าม ${skipped} คาบที่ยกเลิก/ผ่านไปแล้ว` : ""}${note?.trim() ? ` · ${note.trim()}` : ""}`)
        notifyCc(set, get, en, "CC: คืนสิทธิ์เข้าเรียน", `กลับเข้า ${restored} คาบ`)
        return { ok: true, value: { restored, skipped } }
      },
      requestCreditWriteOff: (entIds, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!note.trim()) return fail("ใส่โน้ต — เหตุผลที่ขอตัดหนี้เสีย")
        const ents = s.entitlements.filter((e) => entIds.includes(e.id) && e.credit && !e.invoiceId && e.credit.state !== "written_off" && e.credit.state !== "writeoff_pending")
        if (!ents.length) return fail("ไม่มี CC ที่ขอตัดหนี้เสียได้")
        const at = s.now().toISOString()
        set({ entitlements: s.entitlements.map((e) => (ents.some((x) => x.id === e.id) && e.credit ? { ...e, credit: { ...e.credit, state: "writeoff_pending" as const, events: [...(e.credit.events ?? []), { at, by: s.userId, action: "writeoff_request" as const, note: note.trim() }] } } : e)) })
        const total = ents.reduce((a, e) => a + (e.credit?.amount ?? 0), 0)
        log("billing", [ents[0].studentId], "CC: ขอตัดหนี้เสีย", `${fmtMoney(total)} · รออนุมัติ MGR / RMGR · ${note.trim()}`)
        notifyCc(set, get, ents[0], "CC: ขอตัดหนี้เสีย — รออนุมัติ", `${fmtMoney(total)} · ${note.trim()}`)
        return { ok: true, value: undefined }
      },
      decideCreditWriteOff: (entIds, approve, note) => {
        const s = get()
        const me = s.me()
        const perm = requirePerm(me, "billing.manage")
        if (!perm.ok) return perm
        const ents = s.entitlements.filter((e) => entIds.includes(e.id) && e.credit?.state === "writeoff_pending" && !e.invoiceId)
        if (!ents.length) return fail("ไม่มีรายการที่รออนุมัติหนี้เสีย")
        if (ents.some((e) => !Credit.canApproveWriteOff(me, Credit.writeOffRequester(e)))) return fail("อนุมัติหนี้เสียได้เฉพาะ MGR / RMGR (หรือสูงกว่า) และต้องไม่ใช่คนที่ขอ")
        if (!approve && !note.trim()) return fail("ใส่โน้ต — เหตุผลที่ไม่อนุมัติ")
        const at = s.now().toISOString()
        let sessions = s.sessions
        if (approve) {
          // bad debt = the student stops studying the course (owner 2026-12-02)
          const r = removeFromUpcoming({ ...s, sessions }, ents[0].studentId, new Set(ents.flatMap((e) => e.classIds)))
          sessions = r.sessions
        }
        set({
          sessions,
          entitlements: s.entitlements.map((e) => (ents.some((x) => x.id === e.id) && e.credit ? { ...e, credit: { ...e.credit, state: approve ? ("written_off" as const) : undefined, events: [...(e.credit.events ?? []), { at, by: s.userId, action: approve ? ("writeoff_approve" as const) : ("writeoff_reject" as const), note: note.trim() || "อนุมัติ" }] } } : e)),
        })
        const total = ents.reduce((a, e) => a + (e.credit?.amount ?? 0), 0)
        log("billing", [ents[0].studentId], approve ? "CC: อนุมัติตัดหนี้เสีย" : "CC: ไม่อนุมัติตัดหนี้เสีย", `${fmtMoney(total)}${note.trim() ? ` · ${note.trim()}` : ""}`)
        notifyCc(set, get, ents[0], approve ? "CC: อนุมัติตัดหนี้เสีย" : "CC: ไม่อนุมัติตัดหนี้เสีย", `${fmtMoney(total)}${note.trim() ? ` · ${note.trim()}` : ""}`)
        return { ok: true, value: undefined }
      },
      notifyCreditOverdue: () => {
        const s = get()
        const today = toDateStr(s.now())
        const due = Credit.creditsToDecide(s.entitlements.filter((e) => e.credit && !e.invoiceId), s.invoices, today).filter((e) => !e.credit?.decideNotifiedAt)
        if (!due.length) return
        const at = s.now().toISOString()
        set({
          entitlements: s.entitlements.map((e) => (due.some((x) => x.id === e.id) && e.credit ? { ...e, credit: { ...e.credit, decideNotifiedAt: at } } : e)),
          notifications: [...due.map((e) => {
            const stu = s.students.find((x) => x.id === e.studentId)
            return Notif.notify({ id: uid("no"), at: s.now(), kind: "info", title: `CC เลยกำหนด ${Credit.CC_DECIDE_DAYS} วัน — ต้องตัดสิน`, body: `${stu?.nickname ?? "นักเรียน"} · ${s.courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส"} · ${fmtMoney(e.credit!.amount)} — Admin / MGR / RMGR คุยกันว่าจะเรียนต่อ พักเรียน หรือหนี้เสีย`, fromId: undefined, audience: { roles: ["admin", "manager", "area_manager"], branchId: stu?.branchId } })
          }), ...s.notifications],
        })
      },

      createInvoice: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)!
        if (inv.status !== "draft") return fail("สร้างใบแจ้งหนี้ได้จากใบร่างเท่านั้น")
        const blockedBy = Bank.billingBlockReason(s.branches.find((b) => b.id === inv.branchId)!)
        if (blockedBy) return fail(blockedBy)

        if (!inv.dueDate) return fail("ใบนี้ยังไม่ได้เลือกกำหนดชำระ — กด “แก้ไข” แล้วเลือก 14 วัน / 30 วัน / กำหนดเอง")
        if (!inv.lines.length && !inv.advance.length && !inv.bookFee) return fail("ใบนี้ยังไม่มีรายการ — เติมคอร์สก่อนสร้างใบแจ้งหนี้")
        const next: Invoice = { ...inv, status: "pending_approval" }
        set({ invoices: s.invoices.map((x) => (x.id === id ? next : x)), notifications: [approvalNeededNotice(next, s.students.find((x) => x.id === inv.studentId)?.nickname ?? ""), ...s.notifications] })
        log("billing", [inv.studentId], "สร้างใบแจ้งหนี้", "รออนุมัติ (ยังไม่มีเลข)")
        return OK
      },

      issueInvoice: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)!
        const r = Bill.canIssue(inv)
        if (!r.ok) return r
        const blockedBy = Bank.billingBlockReason(s.branches.find((b) => b.id === inv.branchId)!)
        if (blockedBy) return fail(blockedBy)
        const branch = s.branches.find((b) => b.id === inv.branchId)!
        const number = Bill.nextInvoiceNumber("INV", branch, toDateStr(s.now()), s.invoices.map((x) => x.number))
        set({ invoices: s.invoices.map((x) => (x.id === id ? { ...x, number, pdf: "ready" } : x)) })
        log("billing", [inv.studentId], "ออกเลข Official Invoice", number)
        return { ok: true, value: { number } }
      },

      approveInvoice: (id, forceRemark) => {
        const s = get()
        const inv = s.invoices.find((x) => x.id === id)!
        const forced = forceRemark !== undefined
        const r = forced ? Bill.canForceApprove(inv, s.me(), forceRemark) : Bill.canApprove(inv, s.me())
        if (!r.ok) return r
        set({
          invoices: s.invoices.map((x) => (x.id === id ? { ...x, status: "approved", approvedBy: s.userId, approvedAt: s.now().toISOString(), forced: forced ? { by: s.userId, at: s.now().toISOString(), remark: forceRemark.trim() } : undefined } : x)),
          notifications: [
            ...(forced ? [forceNotice(s, inv.branchId, "ใบแจ้งหนี้", inv.number ?? "", forceRemark, `/billing?open=${inv.id}`)] : []),
            ...(!inv.number ? [Notif.notify({ id: uid("no"), at: s.now(), kind: "approval_needed" as const, href: `/billing?open=${inv.id}`, title: "ใบแจ้งหนี้อนุมัติแล้ว — รอออกเลข Official", body: `ใบของ ${s.students.find((x) => x.id === inv.studentId)?.nickname ?? "นักเรียน"} อนุมัติแล้ว Admin ออกเลขได้ทันที`, fromId: s.userId, audience: { roles: ["admin"], branchId: inv.branchId } })] : []),
            ...s.notifications,
          ],
        })
        log("billing", [inv.studentId], forced ? "Force Approve ใบแจ้งหนี้" : "อนุมัติใบแจ้งหนี้", `${inv.number ?? "ยังไม่มีเลข"}${forced ? ` · เหตุผล: ${forceRemark!.trim()}` : ""}`)
        return OK
      },

      sendInvoice: (id, note) => {
        const s = get()
        const inv = { ...s.invoices.find((x) => x.id === id)!, noteToParent: note }
        // a family set: each child keeps their own message — at least one of them must have one
        const setMates = inv.bundleId ? s.invoices.filter((x) => x.id !== id && x.bundleId === inv.bundleId && x.status !== "void" && x.status !== "paid") : []
        const anyNote = !!note.trim() || setMates.some((x) => x.noteToParent.trim())
        const r = Bill.canSend(setMates.length ? { ...inv, noteToParent: anyNote ? "x" : "" } : inv)
        if (!r.ok) return r
        const stu = s.students.find((x) => x.id === inv.studentId)!
        const ctx = ctxOf(s, inv.branchId)
        // linked siblings' invoices go together in ONE message (owner 2026-11-05)
        const mates = inv.bundleId ? s.invoices.filter((x) => x.id !== id && x.bundleId === inv.bundleId && x.status !== "void" && x.status !== "paid") : []
        const notReady = mates.find((x) => (x.status !== "approved" && x.status !== "sent") || !x.number)
        if (notReady) return fail(`ใบ ${notReady.number ?? "ร่าง"} ที่เชื่อมไว้ยังไม่อนุมัติ — อนุมัติก่อน หรือยกเลิกการเชื่อมต่อ`)
        const sentIds = new Set([id, ...mates.map((x) => x.id)])
        // owner 2026-11-24: an invoice carries the account it had when it first leaves the office; before that it follows the branch's account (none = cannot be sent)
        const acctOf = (x: Invoice) => x.bankSnapshot ?? s.branches.find((b) => b.id === x.branchId)!.bankAccount
        const noAcct = [inv, ...mates].find((x) => !acctOf(x).number.trim())
        if (noAcct) return fail(Bank.billingBlockReason(s.branches.find((b) => b.id === noAcct.branchId)!)!)
        const text = mates.length
          ? Msg.invoiceBundleMessage([inv, ...mates].map((x) => ({ inv: x, totals: Bill.invoiceTotals(x, ctxOf(s, x.branchId)), student: s.students.find((y) => y.id === x.studentId)! })), { branch: { ...ctx.branch, bankAccount: acctOf(inv) } })
          : Msg.invoiceMessage(inv, Bill.invoiceTotals(inv, ctx), { student: stu, branch: { ...ctx.branch, bankAccount: acctOf(inv) } })
        const delivery = pushLine(stu.familyId, text, (ok, error) => {
          set((st) => ({ invoices: st.invoices.map((x) => (sentIds.has(x.id) ? { ...x, delivery: ok ? "delivered" : "failed", deliveryError: ok ? undefined : error } : x)) }))
          log("billing", [inv.studentId], "ส่งใบแจ้งหนี้", `${inv.number} · ${ok ? "ถึงผู้ปกครองทาง LINE แล้ว" : `ส่ง LINE ไม่สำเร็จ: ${error ?? ""}`}`)
          if (!ok) {
            toast.error(`ส่งใบแจ้งหนี้ ${inv.number} ทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
            set((st) => ({ notifications: [undeliveredInvoiceNotice(st, inv, stu.nickname, error), ...st.notifications] }))
          }
        }, { meta: { formKind: "invoice_doc", invoiceIds: [...sentIds] } })
        set({ invoices: s.invoices.map((x) => (x.id === id ? { ...inv, bankSnapshot: { ...acctOf(inv) }, status: "sent", sentAt: s.now().toISOString(), delivery, deliveryError: undefined } : sentIds.has(x.id) ? { ...x, status: "sent", sentAt: s.now().toISOString(), delivery, deliveryError: undefined } : x)) })
        if (delivery !== "sending") log("billing", [inv.studentId], "ส่งใบแจ้งหนี้", `${inv.number} · ${delivery === "delivered" ? "ส่งทาง LINE แล้ว" : "ยังไม่ถึงผู้ปกครอง (ไม่มี LINE)"}`)
        // owner 2026-11-13: sent to a family with no LINE → it did NOT reach the parent: tell the branch's Admin / Manager.
        // The invoice itself stays in the system (status "sent", delivery "no_line") for them to hand over another way.
        // owner 2026-12-01: no LINE = the admin confirmed she sends it herself (the dialog) — nobody is warned about it
        // lead's child got an invoice → the lead is waiting for payment
        const lead = leadOfStudent(inv.studentId)
        if (lead) advanceLead(lead.id, "payment_pending")
        return { ok: true, value: { delivered: delivery !== "no_line" } }
      },

      addBusAddOns: (studentId, days, busFeeId, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!days.length) return fail("เพิ่มวันใช้รถอย่างน้อย 1 วัน")
        for (const d of days) { const err = Bill.validateBusAddOn(d); if (err) return fail(err) }
        const dup = Bill.duplicateBusDay(studentId, days, s.busAddOns)
        if (dup) return fail(`${fmtDate(dup)} มีรอบรถนี้อยู่แล้ว`)
        // owner 2026-11-25: an extra ride is asked for from a REAL session of the child — never any date
        for (const d of days) {
          if (!s.sessions.some((x) => !x.cancelled && x.date === d.date && x.studentIds.includes(studentId))) return fail(`${fmtDate(d.date)} นักเรียนไม่มีคาบเรียนวันนี้ — เพิ่มรอบรถได้เฉพาะวันที่มีคาบจริง`)
        }
        const stu = s.students.find((x) => x.id === studentId)!
        const branch = s.branches.find((b) => b.id === stu.branchId)!
        const rate = Cfg.busRate(branch, busFeeId)
        const at = s.now().toISOString()
        const added: BusAddOn[] = days.map((d) => ({ id: uid("ba"), branchId: branch.id, studentId, ...d, busFeeId, amount: Bill.busAddOnAmount(d, rate), note: note.trim() || undefined, createdBy: s.userId, createdAt: at }))
        const amount = added.reduce((a, x) => a + x.amount, 0)
        set({ busAddOns: [...s.busAddOns, ...added] })
        log("billing", [studentId], "เพิ่มรอบรถ", `${added.map((a) => `${fmtDate(a.date)} ${[a.pickup && "รับ", a.dropoff && "ส่ง"].filter(Boolean).join("+")}`).join(", ")} · ${fmtMoney(amount)} รอเรียกเก็บในใบถัดไป${note.trim() ? ` · ${note.trim()}` : ""}`)
        return { ok: true, value: { count: added.length, amount } }
      },

      addBusCompanions: (studentId, days, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const stu = s.students.find((x) => x.id === studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        const legs = days.filter((d) => d.pickup || d.dropoff)
        if (!legs.length) return fail("ไม่มีรอบที่ผู้ปกครองจะไปด้วย")
        const at = s.now().toISOString()
        // one record per day; a day already carrying the parent isn't added twice
        const fresh = legs.filter((d) => !s.busAddOns.some((a) => a.companion && a.studentId === studentId && a.date === d.date))
        set({ busAddOns: [...s.busAddOns, ...fresh.map((d): BusAddOn => ({ id: uid("ba"), branchId: stu.branchId, studentId, ...d, busFeeId: null, amount: 0, companion: true, note: note.trim() || undefined, createdBy: s.userId, createdAt: at }))] })
        log("billing", [studentId], "ผู้ปกครองนั่งรถไปด้วย", `${fresh.map((d) => `${fmtDate(d.date)} ${[d.pickup && "รับ", d.dropoff && "ส่ง"].filter(Boolean).join("+")}`).join(", ")} · ไม่คิดเงิน`)
        return { ok: true, value: { count: fresh.length } }
      },

      setTripOrder: (roundId, date, order) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        // an empty order = back to the suggested one (farthest first, in to the branch)
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { order: order.length ? order : undefined }) })
        return OK
      },
      moveRider: (date, studentId, toRoundId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const branch = s.branches.find((b) => (b.busRounds ?? []).some((r) => r.id === toRoundId))
        const to = branch?.busRounds?.find((r) => r.id === toRoundId)
        if (!branch || !to) return fail("ไม่พบรอบรถ")
        // off every other run of the same kind that day, onto this one
        const sameKind = new Set((branch.busRounds ?? []).filter((r) => r.kind === to.kind).map((r) => r.id))
        const trips = s.busTrips.map((t) => (t.date === date && sameKind.has(t.roundId) && t.pinned?.includes(studentId) ? { ...t, pinned: t.pinned.filter((x) => x !== studentId) } : t))
        const cur = trips.find((t) => t.roundId === toRoundId && t.date === date)
        set({ busTrips: upsertTrip(trips, branch.id, toRoundId, date, { pinned: [...(cur?.pinned ?? []), studentId] }) })
        log("billing", [studentId], "ย้ายรอบรถ", `${fmtDate(date)} → ${to.kind === "pickup" ? "รับ" : "ส่ง"} ${to.time}${to.name ? ` · ${to.name}` : ""}`)
        return OK
      },
      setTripVehicle: (roundId, date, vehicleId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { vehicleId }) })
        return OK
      },
      cancelTrip: (roundId, date, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("ใส่เหตุผลที่ยกเลิกเที่ยวนี้")
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { cancelled: { reason: reason.trim(), by: s.userId, at: s.now().toISOString() } }) })
        log("billing", [], "ยกเลิกเที่ยวรถ", `${fmtDate(date)} · ${reason.trim()}`)
        return OK
      },
      restoreTrip: (roundId, date) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        set({ busTrips: s.busTrips.map((t) => (t.roundId === roundId && t.date === date ? { ...t, cancelled: undefined } : t)) })
        return OK
      },
      setTripTime: (roundId, date, time) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (time && !/^\d{2}:\d{2}$/.test(time)) return fail("ใส่เวลาให้ถูก")
        const trip = s.busTrips.find((t) => t.roundId === roundId && t.date === date)
        // a one-off run keeps its time in its own definition
        if (trip?.extra) { if (!time) return fail("เที่ยวพิเศษต้องมีเวลา"); set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { extra: { ...trip.extra, time } }) }); return OK }
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { time: time ?? undefined }) })
        return OK
      },
      setTripDepart: (roundId, date, time) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (time && !/^\d{2}:\d{2}$/.test(time)) return fail("ใส่เวลาให้ถูก")
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { departAt: time ?? undefined }) })
        return OK
      },
      setStopTime: (roundId, date, key, time) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (time && !/^\d{2}:\d{2}$/.test(time)) return fail("ใส่เวลาให้ถูก")
        const cur = s.busTrips.find((t) => t.roundId === roundId && t.date === date)?.stopTimes ?? {}
        const next = { ...cur }
        if (time) next[key] = time
        else delete next[key]
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { stopTimes: Object.keys(next).length ? next : undefined }) })
        return OK
      },
      setTripActual: (roundId, date, what, time) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (time && !/^\d{2}:\d{2}$/.test(time)) return fail("ใส่เวลาให้ถูก")
        const cur = s.busTrips.find((t) => t.roundId === roundId && t.date === date)?.actuals ?? {}
        const a = { ...cur, stops: { ...(cur.stops ?? {}) } }
        if (!("stopKey" in what)) a[what.field] = time ?? undefined
        else {
          const st = { ...(a.stops[what.stopKey] ?? {}) }
          if (what.field === "noshow") { st.noshow = what.on || undefined; if (what.on) st.out = time ?? st.out }
          else st[what.field] = time ?? undefined
          if (st.in || st.out || st.noshow) a.stops[what.stopKey] = st
          else delete a.stops[what.stopKey]
        }
        const clean = { start: a.start, finish: a.finish, stops: Object.keys(a.stops).length ? a.stops : undefined }
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { actuals: clean.start || clean.finish || clean.stops ? clean : undefined }) })
        return OK
      },
      saveExtraTrip: (date, def, roundId, branchId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!/^\d{2}:\d{2}$/.test(def.time)) return fail("ใส่เวลาของเที่ยวพิเศษ")
        if (!(def.seats > 0)) return fail("ที่นั่งต้องมากกว่า 0")
        const id = roundId ?? uid("xtr")
        set({ busTrips: upsertTrip(s.busTrips, branchId ?? (roundId ? branchOfRound(s, roundId) : s.branchId), id, date, { extra: { ...def, name: def.name?.trim() || undefined } }) })
        return { ok: true, value: { roundId: id } }
      },
      deleteExtraTrip: (roundId, date) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        set({ busTrips: s.busTrips.filter((t) => !(t.roundId === roundId && t.date === date && t.extra)) })
        return OK
      },
      addRiderToTrip: (roundId, date, studentId, opts) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const stu = s.students.find((x) => x.id === studentId)
        const branch = s.branches.find((b) => b.id === stu?.branchId)
        if (!stu || !branch) return fail("ไม่พบนักเรียน")
        const trip = s.busTrips.find((t) => t.roundId === roundId && t.date === date)
        const round = branch.busRounds?.find((r) => r.id === roundId) ?? (trip?.extra ? { id: roundId, ...trip.extra } : undefined)
        if (!round) return fail("ไม่พบเที่ยวรถ")
        // a Both trip: the admin says which way (default: drop-off when their class ends before it leaves)
        const legKind: BusLegKind = round.kind === "both" ? opts.leg ?? "pickup" : round.kind
        const leg = { date, pickup: legKind === "pickup", dropoff: legKind === "dropoff" }
        let addOns = s.busAddOns, charged = 0
        const now = busDaysOfStudent(s, studentId).get(date)
        if (!now?.[legKind]) {
          // a ride they had and cancelled comes back; otherwise an extra ride
          const undo = addOns.find((a) => a.cancel && a.studentId === studentId && a.date === date && a[legKind])
          if (undo) addOns = addOns.map((a) => (a.id === undo.id ? { ...a, [legKind]: false } : a)).filter((a) => !a.cancel || a.pickup || a.dropoff)
          else {
            const rate = opts.charge ? Cfg.busRate(branch, null) : 0
            charged = rate
            addOns = [...addOns, { id: uid("ba"), branchId: branch.id, studentId, ...leg, busFeeId: null, amount: rate, note: opts.charge ? "แอดมินเพิ่มในหน้ารถรับส่ง" : "แอดมินเพิ่ม · ไม่คิดเงิน", createdBy: s.userId, createdAt: s.now().toISOString() }]
          }
        }
        if (opts.adult && !addOns.some((a) => a.companion && a.studentId === studentId && a.date === date))
          addOns = [...addOns, { id: uid("ba"), branchId: branch.id, studentId, ...leg, busFeeId: null, amount: 0, companion: true, note: "ผู้ปกครองไปด้วย", createdBy: s.userId, createdAt: s.now().toISOString() }]
        // on this run (off any other run of the same kind that day)
        const sameKind = new Set([...(branch.busRounds ?? []).filter((r) => r.kind === legKind || r.kind === "both").map((r) => r.id), ...s.busTrips.filter((t) => t.date === date && (t.extra?.kind === legKind || t.extra?.kind === "both")).map((t) => t.roundId)])
        const trips = s.busTrips.map((t) => (t.date === date && sameKind.has(t.roundId) && t.pinned?.includes(studentId) ? { ...t, pinned: t.pinned.filter((x) => x !== studentId) } : t))
        const cur = trips.find((t) => t.roundId === roundId && t.date === date)
        set({ busAddOns: addOns, busTrips: upsertTrip(trips, branch.id, roundId, date, { pinned: [...(cur?.pinned ?? []), studentId] }) })
        log("billing", [studentId], "เพิ่มเข้าเที่ยวรถ", `${fmtDate(date)} ${legKind === "pickup" ? "รับ" : "ส่ง"} ${round.time}${charged ? ` · ${fmtMoney(charged)} รอเรียกเก็บในใบถัดไป` : ""}${opts.adult ? " · ผู้ปกครองไปด้วย" : ""}`)
        return { ok: true, value: { charged } }
      },
      removeRiderFromTrip: (roundId, date, studentId, legArg) => {
        const s = get()
        const trip = s.busTrips.find((t) => t.roundId === roundId && t.date === date)
        const branch = s.branches.find((b) => b.id === s.students.find((x) => x.id === studentId)?.branchId)
        const runKind = branch?.busRounds?.find((r) => r.id === roundId)?.kind ?? trip?.extra?.kind
        if (!runKind) return fail("ไม่พบเที่ยวรถ")
        const kind: BusLegKind = runKind === "both" ? legArg ?? "pickup" : runKind
        const r = get().cancelBusRides(studentId, [{ date, pickup: kind === "pickup", dropoff: kind === "dropoff" }], "แอดมินเอาออกในหน้ารถรับส่ง")
        if (!r.ok) return r
        const after = get()
        set({ busTrips: after.busTrips.map((t) => (t.date === date && t.pinned?.includes(studentId) ? { ...t, pinned: t.pinned.filter((x) => x !== studentId) } : t)) })
        return OK
      },
      setTripDriver: (roundId, date, driverId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        set({ busTrips: upsertTrip(s.busTrips, branchOfRound(s, roundId), roundId, date, { driverId }) })
        return OK
      },
      setCompanion: (studentId, date, on) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!on) { set({ busAddOns: s.busAddOns.filter((a) => !(a.companion && a.studentId === studentId && a.date === date)) }); return OK }
        const legs = busDaysOfStudent(s, studentId).get(date)
        if (!legs || (!legs.pickup && !legs.dropoff)) return fail("วันนี้เด็กไม่ได้นั่งรถ — ผู้ปกครองไปคนเดียวไม่ได้")
        return get().addBusCompanions(studentId, [{ date, pickup: legs.pickup, dropoff: legs.dropoff }], "แอดมินเพิ่มในหน้ารถรับส่ง").ok ? OK : fail("เพิ่มไม่สำเร็จ")
      },
      saveBusZones: (branchId, zones) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (zones.some((z) => !z.name.trim())) return fail("ทุกโซนต้องมีชื่อ")
        const ids = new Set(zones.map((z) => z.id))
        set({
          branches: s.branches.map((b) => (b.id === branchId ? { ...b, busZones: zones } : b)),
          // a home set by hand to a zone that's gone goes back to "by direction"
          families: s.families.map((f) => (f.busZoneId && !ids.has(f.busZoneId) && s.branches.find((b) => b.id === branchId)?.busZones?.some((z) => z.id === f.busZoneId) ? { ...f, busZoneId: undefined } : f)),
        })
        return OK
      },
      setFamilyHome: (familyId, loc, addressNote, addr) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) return fail("ปักหมุดบ้านบนแผนที่ก่อน")
        set({ families: s.families.map((f) => (f.id === familyId ? { ...f, location: { lat: loc.lat, lng: loc.lng }, addressNote: addressNote?.trim() || f.addressNote, address: addr?.address ?? f.address, addressParts: addr?.addressParts ?? f.addressParts, province: addr?.province ?? f.province, postcode: addr?.postcode ?? f.postcode } : f)) })
        return OK
      },
      setFamilyZone: (familyId, zoneId) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        set({ families: s.families.map((f) => (f.id === familyId ? { ...f, busZoneId: zoneId ?? undefined } : f)) })
        return OK
      },
      sendTrips: (list) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        if (!list.length) return fail("ไม่มีเที่ยวที่จะส่ง")
        const at = s.now().toISOString()
        let trips = s.busTrips
        for (const t of list) trips = upsertTrip(trips, branchOfRound(s, t.roundId), t.roundId, t.date, { sentAt: at, sentBy: s.userId, sentKey: t.key })
        // each driver gets the secret for their app link the first time a trip is sent to them
        const need = new Set(list.map((t) => t.driverId).filter((d): d is ID => !!d && !s.staff.find((x) => x.id === d)?.driverToken))
        set({ busTrips: trips, ...(need.size ? { staff: s.staff.map((x) => (need.has(x.id) ? { ...x, driverToken: `drv_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}` } : x)) } : {}) })
        return { ok: true, value: { count: list.length } }
      },

      cancelBusRides: (studentId, days, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!days.length) return fail("ไม่มีรอบที่จะยกเลิก")
        const stu = s.students.find((x) => x.id === studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        const at = s.now().toISOString()
        const r = BusR.cancelBusRides(studentId, days, s.busAddOns, s.invoices, (d) => ({ id: uid("ba"), branchId: stu.branchId, studentId, ...d, busFeeId: null, amount: 0, cancel: true, note: note.trim() || undefined, createdBy: s.userId, createdAt: at }))
        set({ busAddOns: r.addOns })
        log("billing", [studentId], "ยกเลิกรอบรถ", `${days.map((d) => `${fmtDate(d.date)} ${[d.pickup && "รับ", d.dropoff && "ส่ง"].filter(Boolean).join("+")}`).join(", ")}${r.stopped ? ` · ${r.stopped} เที่ยวที่จ่ายแล้วไม่คืนเงิน` : ""}${note.trim() ? ` · ${note.trim()}` : ""}`)
        return { ok: true, value: { dropped: r.dropped, stopped: r.stopped } }
      },

      removeBusAddOn: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const a = s.busAddOns.find((x) => x.id === id)
        if (!a) return fail("ไม่พบรายการ")
        const inv = Bill.billedOn(id, s.invoices)
        if (inv) return fail(`เรียกเก็บในใบ ${inv.number ?? "ร่าง"} แล้ว — เอาออกจากใบนั้นก่อน`)
        set({ busAddOns: s.busAddOns.filter((x) => x.id !== id) })
        log("billing", [a.studentId], "ลบรอบรถเพิ่ม", `${fmtDate(a.date)} · ${fmtMoney(a.amount)}`)
        return { ok: true, value: undefined }
      },

      createCreditNote: (input) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === input.invoiceId)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        const ctx = ctxOf(s, inv.branchId)
        const items = input.items.filter((i) => i.amount > 0)
        const err = Refund.validateCreditNote({ ...input, items }, inv, Refund.refundableItems(inv, Bill.invoiceTotals(inv, ctx), s.creditNotes), s.creditNotes)
        if (err) return fail(err)
        const number = Bill.nextInvoiceNumber("CN", ctx.branch, toDateStr(s.now()), s.creditNotes.map((x) => x.number))
        const cn: CreditNote = { id: uid("cn"), branchId: inv.branchId, studentId: inv.studentId, number, ...input, items, remark: input.remark.trim(), status: "pending_approval", createdBy: s.userId, createdAt: s.now().toISOString() }
        set({ creditNotes: [cn, ...s.creditNotes] })
        log("billing", [inv.studentId], "สร้างใบลดหนี้", `${number} · ${Refund.CREDIT_MODE_LABEL[cn.mode]} ${fmtMoney(Refund.creditNoteTotal(cn))} · อ้างถึง ${inv.number} · ${[...cn.reasons, cn.remark].filter(Boolean).join(", ")}`)
        return { ok: true, value: cn }
      },

      settleSessionCredits: (ids, mode, note, otherCourse) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const hit = s.sessionCredits.filter((c) => ids.includes(c.id) && c.status === "open")
        if (!hit.length) return fail("ไม่มี Credit ที่ยังไม่ได้เลือกวิธีใช้")
        const at = s.now().toISOString()
        const noteTxt = note?.trim() || undefined
        // owner 2026-11-25: Refund / discount carry real money — a Credit Note off the paid invoice (approval + transfer-back follow the normal Billing flow)
        const noteOf = new Map<ID, ID>()
        if (mode === "refund" || mode === "discount") {
          const plan = SCredit.planCreditNotes(hit, s.entitlements, s.invoices, (id) => s.courses.find((c) => c.id === id)?.name ?? "คอร์ส")
          if (!plan.ok) return fail(plan.error)
          // check every note first so a failure leaves nothing half-done
          for (const p of plan.plans) {
            const inv = s.invoices.find((x) => x.id === p.invoiceId)!
            const ctx = ctxOf(s, inv.branchId)
            const items = [{ key: `line:${p.lineId}`, label: p.label, courseId: p.courseId, amount: p.amount }]
            const err = Refund.validateCreditNote({ invoiceId: inv.id, mode: mode === "refund" ? "refund" : "credit", items, reasons: ["โรงเรียนหยุดคาบ (ช่วงเวลาพิเศษ) — Credit Session"], remark: noteTxt ?? "" }, inv, Refund.refundableItems(inv, Bill.invoiceTotals(inv, ctx), s.creditNotes), s.creditNotes)
            if (err) return fail(`${p.label}: ${err}`)
          }
          for (const p of plan.plans) {
            const r = get().createCreditNote({ invoiceId: p.invoiceId, mode: mode === "refund" ? "refund" : "credit", items: [{ key: `line:${p.lineId}`, label: p.label, courseId: p.courseId, amount: p.amount }], reasons: ["โรงเรียนหยุดคาบ (ช่วงเวลาพิเศษ) — Credit Session"], remark: noteTxt ?? "" })
            if (!r.ok) return r
            p.creditIds.forEach((cid) => noteOf.set(cid, r.value.id))
          }
        }
        set({ sessionCredits: get().sessionCredits.map((c) => (hit.some((h) => h.id === c.id) ? { ...c, status: "settled", settle: { mode, at, by: s.userId, note: noteTxt, creditNoteId: noteOf.get(c.id), otherCourse: mode === "makeup" && otherCourse ? true : undefined } } : c)) })
        return OK
      },
      markTaxSent: (invoiceIds, sent) => {
        const s = get()
        const me = s.me()
        if (!me?.roles.includes("super_admin")) return fail("เฉพาะ Super Admin เท่านั้นที่ทำเครื่องหมายส่งบัญชีได้")
        const next = { ...(s.taxSent ?? {}) }
        const at = s.now().toISOString()
        for (const id of invoiceIds) { if (sent) next[id] = { at, by: s.userId }; else delete next[id] }
        set({ taxSent: next })
        log("billing", [], sent ? "Sales Tax: ส่งบัญชีแล้ว" : "Sales Tax: ยกเลิกเครื่องหมายส่งบัญชี", `${invoiceIds.length} รายการ`)
        return { ok: true, value: undefined }
      },
      sendPeriodMessage: (periodId, familyId, text) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        if (!text.trim()) return fail("ข้อความว่าง")
        const delivery = pushLine(familyId, text.trim(), (ok, error) => {
          if (!ok) toast.error(`ส่งข้อความช่วงพิเศษทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
        })
        if (delivery === "no_line") return fail("ครอบครัวนี้ยังไม่ผูก LINE — แจ้งทางอื่นแทน")
        set({ periodSent: { ...(s.periodSent ?? {}), [`${periodId}|${familyId}`]: s.now().toISOString() } })
        return OK
      },
      setPeriodMessages: (branchId, periodId, msg) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        set({ branches: s.branches.map((b) => (b.id === branchId ? { ...b, specialPeriods: b.specialPeriods.map((p) => (p.id === periodId ? { ...p, parentMsg: msg } : p)) } : b)) })
        return OK
      },
      bookMakeupSessions: (creditIds, sessionIds, otherCourse) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const hit = (s.sessionCredits ?? []).filter((c) => creditIds.includes(c.id) && SCredit.makeupReady(c))
        if (!hit.length) return fail("ไม่มี Credit ที่จองคาบชดเชยได้")
        if (new Set(hit.map((c) => c.studentId)).size > 1) return fail("จองชดเชยได้ทีละนักเรียน")
        if (!sessionIds.length) return fail("เลือกคาบชดเชยอย่างน้อย 1 คาบ")
        if (sessionIds.length > hit.length) return fail(`มี Credit ${hit.length} คาบ — เลือกคาบชดเชยได้ไม่เกิน ${hit.length} คาบ`)
        const studentId = hit[0].studentId
        const pairs = SCredit.pairMakeups(hit, sessionIds)
        // every pick must still be a valid make-up (a free seat, the right course unless the Admin allowed any) — checked against the live data
        for (const p of pairs) {
          const course = s.courses.find((c) => c.id === p.credit.courseId)
          const ok = SCredit.makeupCandidates({ credit: p.credit, sessions: s.sessions, classes: s.classes, course, now: s.now(), today: toDateStr(s.now()), otherCourse }).some((x) => x.id === p.sessionId)
          if (!ok) return fail("คาบที่เลือกใช้ชดเชยไม่ได้แล้ว (เต็ม / ผ่านไปแล้ว / คนละคอร์ส) — เลือกใหม่")
        }
        const at = s.now().toISOString()
        const into = new Set(sessionIds)
        set({
          sessions: s.sessions.map((x) => (into.has(x.id) ? { ...x, studentIds: [...x.studentIds, studentId], rescheduledIn: [...(x.rescheduledIn ?? []), studentId] } : x)),
          sessionCredits: s.sessionCredits.map((c) => {
            const p = pairs.find((y) => y.credit.id === c.id)
            return p ? { ...c, status: "settled" as const, settle: { mode: "makeup" as const, at, by: s.userId, makeupSessionId: p.sessionId, otherCourse: otherCourse || undefined, note: c.settle?.note } } : c
          }),
        })
        const stu = s.students.find((x) => x.id === studentId)
        log("class", [studentId], "ชดเชยคาบจาก Credit", `${stu?.nickname ?? ""} · ${pairs.length} คาบ`)
        return { ok: true, value: { booked: pairs.length } }
      },
      settleBusLegs: (periodId, studentId, mode, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const stu = s.students.find((x) => x.id === studentId)
        const branch = stu && s.branches.find((b) => b.id === stu.branchId)
        const period = branch?.specialPeriods.find((p) => p.id === periodId)
        if (!stu || !branch || !period) return fail("ไม่พบช่วงพิเศษหรือนักเรียน")
        if (s.creditNotes.some((n) => n.periodId === periodId && n.studentId === studentId && n.status !== "void")) return fail("ทำใบลดหนี้ค่ารถของช่วงนี้ให้นักเรียนคนนี้ไปแล้ว")
        const legs = PeriodImpact.periodBusImpact(period, { students: s.students, classes: s.classes, invoices: s.invoices, busAddOns: s.busAddOns }, branch.id, toDateStr(s.now())).find((x) => x.studentId === studentId)
        if (!legs) return fail("ไม่มีเที่ยวรถที่เสียไปในช่วงนี้")
        const plans = PeriodImpact.planBusMoney(studentId, new Set(legs.legs.map((l) => l.date)), s.invoices, (id) => Cfg.busRate(branch, s.invoices.find((i) => i.id === id)?.busFeeId ?? null))
        if (!plans.length) return fail("ไม่มีค่ารถที่จ่ายแล้วให้คืน — เที่ยวที่ยังไม่จ่ายแก้ที่ใบแจ้งหนี้")
        const reasons = ["โรงเรียนหยุดคาบ (ช่วงเวลาพิเศษ) — ค่ารถรับส่ง"]
        const itemsOf = (p: PeriodImpact.BusMoneyPlan) => p.items.map((i) => ({ key: i.key, label: i.label, courseId: s.invoices.find((x) => x.id === p.invoiceId)?.lines[0]?.courseId, amount: i.amount }))
        // check every note first so nothing is half-made
        for (const p of plans) {
          const inv = s.invoices.find((x) => x.id === p.invoiceId)!
          const err = Refund.validateCreditNote({ invoiceId: inv.id, mode, items: itemsOf(p), reasons, remark: note ?? "" }, inv, Refund.refundableItems(inv, Bill.invoiceTotals(inv, ctxOf(s, inv.branchId)), s.creditNotes), s.creditNotes)
          if (err) return fail(err)
        }
        let made = 0
        for (const p of plans) {
          const r = get().createCreditNote({ invoiceId: p.invoiceId, mode, items: itemsOf(p), reasons, remark: note?.trim() ?? "" })
          if (!r.ok) return r
          set({ creditNotes: get().creditNotes.map((n) => (n.id === r.value.id ? { ...n, periodId } : n)) })
          made++
        }
        return { ok: true, value: { notes: made, amount: plans.reduce((a, p) => a + p.amount, 0) } }
      },
      revokeSessionCredits: (ids, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        if (!reason.trim()) return fail("ใส่เหตุผลที่ยกเลิก Credit")
        const hit = s.sessionCredits.filter((c) => ids.includes(c.id) && c.status === "open")
        if (!hit.length) return fail("ไม่มี Credit ที่ยังเปิดอยู่")
        set({ sessionCredits: s.sessionCredits.map((c) => (hit.some((h) => h.id === c.id) ? { ...c, status: "revoked", revokedReason: reason.trim() } : c)) })
        return OK
      },
      approveCreditNote: (id, forceRemark) => {
        const s = get()
        const cn = s.creditNotes.find((x) => x.id === id)!
        const forced = forceRemark !== undefined
        const r = forced ? Refund.canForceApproveCreditNote(cn, s.me(), forceRemark) : Refund.canApproveCreditNote(cn, s.me())
        if (!r.ok) return r
        const inv = s.invoices.find((x) => x.id === cn.invoiceId)!
        let { entitlements, sessions, classes } = s
        // the student stops the refunded courses: packages end the day before, later unmarked sessions let go
        if (cn.stopFrom) {
          const stop = cn.stopFrom
          const totals = Bill.invoiceTotals(inv, ctxOf(s, inv.branchId))
          const marked = new Set(s.attendance.filter((a) => a.studentId === cn.studentId).map((a) => a.sessionId))
          for (const item of cn.items.filter((i) => i.key.startsWith("line:"))) {
            const l = totals.lines.find((x) => `line:${x.line.id}` === item.key)
            if (!l) continue
            const kept = (l.quote?.slots ?? []).filter((x) => x.date < stop).length
            entitlements = entitlements.map((e) => (e.invoiceId === inv.id && e.courseId === l.line.courseId && e.to >= stop ? { ...e, to: addDays(stop, -1), sessionsTotal: e.kind === "sessions" ? kept : e.sessionsTotal } : e))
            sessions = sessions.map((x) => (x.classId && l.line.classIds.includes(x.classId) && x.date >= stop && !marked.has(x.id) && x.studentIds.includes(cn.studentId) ? { ...x, studentIds: x.studentIds.filter((y) => y !== cn.studentId) } : x))
            // off the class roster unless another package still pays for this class after the stop day
            classes = classes.map((k) => (l.line.classIds.includes(k.id) && !entitlements.some((e) => e.studentId === cn.studentId && e.classIds.includes(k.id) && e.to >= stop) ? { ...k, studentIds: k.studentIds.filter((y) => y !== cn.studentId) } : k))
          }
        }
        set({
          creditNotes: s.creditNotes.map((x) => (x.id === id ? { ...x, status: "approved", approvedBy: s.userId, forced: forced ? { by: s.userId, at: s.now().toISOString(), remark: forceRemark.trim() } : undefined } : x)),
          entitlements, sessions, classes,
          notifications: forced ? [forceNotice(s, cn.branchId, "ใบลดหนี้", cn.number, forceRemark), ...s.notifications] : s.notifications,
        })
        log("billing", [cn.studentId], forced ? "Force Approve ใบลดหนี้" : "อนุมัติใบลดหนี้", `${cn.number} · ${Refund.CREDIT_MODE_LABEL[cn.mode]} ${fmtMoney(Refund.creditNoteTotal(cn))}${cn.stopFrom ? ` · หยุดเรียนตั้งแต่ ${fmtDate(cn.stopFrom)}` : ""}${cn.mode === "credit" ? " · หักในใบถัดไปของคอร์สเดียวกัน" : " · รอโอนคืน"}`, true)
        return OK
      },

      voidCreditNote: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const cn = s.creditNotes.find((x) => x.id === id)!
        if (cn.status !== "pending_approval") return fail("ยกเลิกได้เฉพาะใบลดหนี้ที่ยังไม่อนุมัติ")
        if (!reason.trim()) return fail("กรอกเหตุผลการยกเลิก")
        set({ creditNotes: s.creditNotes.map((x) => (x.id === id ? { ...x, status: "void", voidReason: reason.trim() } : x)),
          // a Credit Note made from session credits goes back to waiting for a choice
          sessionCredits: (s.sessionCredits ?? []).map((c) => (c.settle?.creditNoteId === id ? { ...c, status: "open" as const, settle: undefined } : c)) })
        log("billing", [cn.studentId], "ยกเลิกใบลดหนี้", `${cn.number} · ${reason.trim()}`)
        return OK
      },

      recordRefund: (id, rec) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const cn = s.creditNotes.find((x) => x.id === id)!
        const err = Refund.validateRefundRecord(cn, rec)
        if (err) return fail(err)
        set({ creditNotes: s.creditNotes.map((x) => (x.id === id ? { ...x, refund: { fromAccount: rec.fromAccount.trim(), date: rec.date, reference: rec.reference.trim(), slip: rec.slip, remark: rec.remark?.trim() || undefined, recordedBy: s.userId, recordedAt: s.now().toISOString() } } : x)) })
        log("billing", [cn.studentId], "โอนคืนเงิน", `${cn.number} · ${fmtMoney(Refund.creditNoteTotal(cn))} · จาก ${rec.fromAccount.trim()} · ${fmtDate(rec.date)} · ${rec.reference.trim()}`)
        return OK
      },

      deleteInvoice: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        const r = Bill.canDeleteInvoice(inv)
        if (!r.ok) return r
        // the rest of its set: fewer than two left = no set — they are single invoices from this moment
        const left = inv.bundleId ? s.invoices.filter((x) => x.bundleId === inv.bundleId && x.id !== id && x.status !== "void") : []
        const loose = inv.bundleId && left.length < 2
        set({ invoices: s.invoices.filter((x) => x.id !== id).map((x) => (loose && x.bundleId === inv.bundleId ? { ...x, bundleId: undefined } : x)) })
        log("billing", [inv.studentId], "ลบใบแจ้งหนี้", `${inv.status === "draft" ? "ร่าง" : "ยังไม่มีเลขรัน"}${inv.bundleId ? ` · ออกจากชุด${loose ? " (ชุดนี้เหลือใบเดียว → ใบเดี่ยว)" : ""}` : ""}`)
        return { ok: true, value: { remaining: (inv.bundleId ? left : []).map((x) => x.id) } }
      },

      deleteInvoiceSet: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        const members = inv.bundleId ? s.invoices.filter((x) => x.bundleId === inv.bundleId && x.status !== "void") : [inv]
        for (const m of members) { const r = Bill.canDeleteInvoice(m); if (!r.ok) return r }
        const ids = new Set(members.map((m) => m.id))
        set({ invoices: s.invoices.filter((x) => !ids.has(x.id)) })
        log("billing", members.map((m) => m.studentId), "ลบใบแจ้งหนี้ทั้งชุด", `${members.length} ใบ · ยังไม่มีเลขรัน`)
        return { ok: true, value: { deleted: members.length } }
      },

      voidInvoice: (id, reason) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)!
        const r = Bill.canVoid(inv, reason)
        if (!r.ok) return r
        set({ invoices: s.invoices.map((x) => (x.id === id ? { ...x, status: "void", voidReason: reason } : x)) })
        log("billing", [inv.studentId], "ยกเลิกใบแจ้งหนี้", `${inv.number ?? "ร่าง"} · ${reason}`)
        return OK
      },

      duplicateInvoice: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        if (inv.status !== "paid") return fail("ทำซ้ำได้หลังจบกระบวนการ (ชำระครบแล้ว) เท่านั้น")
        const draft = Bill.renewalDraft(inv, { id: uid("inv"), today: toDateStr(s.now()), nowIso: s.now().toISOString(), createdBy: s.userId, ctx: ctxOf(s, inv.branchId), newId: () => uid("ln") })
        return get().saveInvoice(draft)
      },

      createRenewalDrafts: (ids) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const created: Invoice[] = [], failed: { id: ID; error: string }[] = []
        for (const id of ids) {
          const r = get().duplicateInvoice(id)
          if (r.ok) created.push(r.value)
          else failed.push({ id, error: r.error })
        }
        return { ok: true, value: { created, failed } }
      },

      createFamilyBundle: (sourceIds) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const r = get().createRenewalDrafts(sourceIds)
        if (!r.ok) return r
        if (r.value.created.length >= 2) {
          const l = get().linkInvoices(r.value.created.map((x) => x.id))
          if (!l.ok) return l
        }
        return r
      },

      createBlankFamilyBundle: (studentIds) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const kids = [...new Set(studentIds)].map((id) => s.students.find((x) => x.id === id)).filter((x): x is Student => !!x)
        if (kids.length < 2) return fail("ชุดครอบครัวต้องมีลูกอย่างน้อย 2 คน")
        if (new Set(kids.map((k) => k.familyId ?? `solo-${k.id}`)).size > 1 || !kids[0].familyId) return fail("ต้องเป็นลูกในครอบครัวเดียวกัน")
        if (new Set(kids.map((k) => k.branchId)).size > 1) return fail("ต้องเป็นนักเรียนของสาขาเดียวกัน")
        const at = s.now().toISOString()
        const made: Invoice[] = []
        for (const k of kids) {
          // a blank Draft the child already has is reused — pressing the button twice never piles up empty invoices
          const had = get().invoices.find((x) => x.studentId === k.id && x.status === "draft" && x.lines.length === 0 && !x.advance.length && !x.bookFee)
          if (had) { made.push(had); continue }
          const draft: Invoice = { id: uid("inv"), branchId: k.branchId, studentId: k.id, number: null, lines: [], bus: [], busFeeId: null, busExtras: [], bookFee: 0, advance: [], concession: null,
            noteToParent: Bill.lastNoteFor(k.id, get().invoices), status: "draft", pdf: "none", createdBy: s.userId, createdAt: at, payments: [] }
          const saved = get().saveInvoice(draft, { blank: true })
          if (!saved.ok) return saved
          made.push(saved.value)
        }
        const l = get().linkInvoices(made.map((x) => x.id))
        if (!l.ok) return l
        log("billing", kids.map((k) => k.id), "สร้างชุดครอบครัว (ใบเปล่า)", kids.map((k) => k.nickname).join(", "))
        return { ok: true, value: { created: get().invoices.filter((x) => made.some((m) => m.id === x.id)) } }
      },

      ensureLeadKidStudents: (leadId) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === leadId)
        if (!lead) return fail("ไม่พบ Lead นี้")
        const kids = CRM.leadKids(lead).map((k) => ({ ...k }))
        if (kids.some((k) => !k.name.trim())) return fail("ใส่ชื่อลูกให้ครบทุกคนในการ์ด “ติดต่อ” ก่อน")
        const norm = (x?: string) => (x ?? "").trim().toLowerCase()
        const trial = lead.trialStudentId ? s.students.find((x) => x.id === lead.trialStudentId) : undefined
        let familyId: ID | null = trial?.familyId ?? s.conversations.find((c) => c.leadId === lead.id)?.familyId ?? null
        const studentIds: ID[] = []
        const taken = new Set<ID>()
        for (const [i, k] of kids.entries()) {
          const inFamily = (st: Student) => !taken.has(st.id) && (!familyId || st.familyId === familyId)
          const found = (k.studentId ? s.students.find((x) => x.id === k.studentId && !taken.has(x.id)) : undefined)
            ?? get().students.find((x) => inFamily(x) && (norm(x.nickname) === norm(k.name) || norm(x.name) === norm(k.name)))
            ?? (i === 0 && trial && !taken.has(trial.id) ? trial : undefined)
          if (found) { taken.add(found.id); studentIds.push(found.id); k.studentId = found.id; familyId = familyId ?? found.familyId; continue }
          const student: Student = { id: uid("stu"), familyId: null, branchId: lead.branchId, name: k.name.trim(), nickname: People.nicknameFrom(k.name), grade: k.grade, usesBus: false, createdAt: s.now().toISOString(), createdBranchId: lead.branchId }
          const errs = People.validateStudent(student, toDateStr(s.now()))
          if (errs.length) return fail(`${k.name}: ${errs[0].message}`)
          familyId = familyId ?? ensureLeadFamily(lead, { studentName: k.name })
          student.familyId = familyId
          set((cur) => ({ students: [...cur.students, student] }))
          log("profile", [student.id], "สร้างนักเรียนจาก Lead", `${lead.name} · ${student.name} · ${student.grade}`)
          taken.add(student.id); studentIds.push(student.id); k.studentId = student.id
        }
        set((cur) => ({ leads: cur.leads.map((x) => (x.id === leadId ? { ...x, ...CRM.flatFromKids(kids), trialStudentId: x.trialStudentId ?? studentIds[0] } : x)) }))
        return { ok: true, value: { studentIds } }
      },

      syncLeadRecords: (leadId) => {
        const lead = get().leads.find((x) => x.id === leadId)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (!canEditLead(get().me(), lead)) return fail("คุณไม่มีสิทธิ์ทำรายการนี้")
        pushLeadToRecords(leadId)
        return OK
      },

      ensureLeadFamilyFile: (leadId) => {
        const s = get()
        const lead = s.leads.find((x) => x.id === leadId)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (!canEditLead(s.me(), lead)) return fail("คุณไม่มีสิทธิ์ทำรายการนี้")
        if (lead.familyId && s.families.some((f) => f.id === lead.familyId)) return { ok: true, value: { familyId: lead.familyId } }
        // already has one through a child / the chat → just link it
        const kidIds = [lead.trialStudentId, lead.convertedStudentId, ...(lead.kids ?? []).map((k) => k.studentId)].filter((x): x is ID => !!x)
        const known = kidIds.map((id) => s.students.find((x) => x.id === id)?.familyId).find((x): x is ID => !!x) ?? s.conversations.find((c) => c.leadId === lead.id)?.familyId ?? null
        const familyId = known ?? ensureLeadFamily(lead, { studentName: CRM.leadKids(lead)[0]?.name?.trim() || lead.name })
        set((cur) => ({ leads: cur.leads.map((x) => (x.id === leadId ? { ...x, familyId } : x)) }))
        return { ok: true, value: { familyId } }
      },

      markAgreementSent: (ids) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const at = s.now().toISOString()
        set({ invoices: s.invoices.map((x) => {
          if (!ids.includes(x.id)) return x
          const b = s.branches.find((y) => y.id === x.branchId)
          return b ? { ...x, agreement: { sentAt: at, sentBy: s.userId, hash: Bill.agreementHash(x, Bill.invoiceTotals(x, ctxOf(s, x.branchId))) } } : x
        }) })
        log("billing", ids.map((id) => s.invoices.find((x) => x.id === id)?.studentId ?? ""), "ส่งสรุปคอร์สให้ผู้ปกครอง", `${ids.length} ใบ`)
        return OK
      },

      sendAgreement: (invoiceId) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === invoiceId)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        const set0 = inv.bundleId ? s.invoices.filter((x) => x.bundleId === inv.bundleId && x.status !== "void") : [inv]
        if (set0.some((x) => x.status !== "draft")) return fail("ส่งสรุปได้ตอนยังเป็น Draft — ใบที่สร้าง PDF แล้วให้ดำเนินการต่อที่ใบ")
        const empty = set0.find((x) => !x.lines.length)
        if (empty) return fail(`${s.students.find((y) => y.id === empty.studentId)?.nickname ?? "ลูก"} ยังไม่มีคอร์ส — เติมคอร์สให้ครบก่อนส่งสรุป`)
        const ctx = ctxOf(s, inv.branchId)
        const items = set0.map((x) => ({ totals: Bill.invoiceTotals(x, ctxOf(s, x.branchId)), student: s.students.find((y) => y.id === x.studentId)! }))
        const noClass = items.find((x) => x.totals.lines.some((l) => !l.klasses.length))
        if (noClass) return fail(`${noClass.student.nickname} มีคอร์สที่ยังไม่เลือกคลาส — เลือกคลาสก่อนส่งสรุป`)
        const text = Msg.courseAgreementMessage(items, { branch: ctx.branch, teacherName: (id) => s.staff.find((x) => x.id === id)?.nickname ?? "" })
        const ids = set0.map((x) => x.id)
        const delivery = pushLine(items[0].student.familyId, text, (ok, error) => {
          if (ok) return
          toast.error(`ส่งสรุปคอร์สทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
          set((st) => ({ invoices: st.invoices.map((x) => (ids.includes(x.id) ? { ...x, agreement: undefined } : x)) }))
        })
        if (delivery === "no_line") return fail("ครอบครัวนี้ยังไม่ได้เชื่อม LINE — ส่งสรุปไม่ได้ (แจ้งผู้ปกครองทางอื่นแล้วกด “ข้ามและสร้าง PDF” ได้)")
        const r = get().markAgreementSent(ids)
        if (!r.ok) return r
        return { ok: true, value: { delivered: true, ids } }
      },

      confirmAgreement: (ids) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const list = ids.map((id) => s.invoices.find((x) => x.id === id)).filter((x): x is Invoice => !!x)
        if (list.some((x) => Bill.agreementState(x, Bill.invoiceTotals(x, ctxOf(s, x.branchId))) !== "sent")) return fail("ส่งสรุปล่าสุดให้ผู้ปกครองก่อน แล้วค่อยบันทึกว่ายืนยัน")
        const at = s.now().toISOString()
        set({ invoices: s.invoices.map((x) => (ids.includes(x.id) && x.agreement ? { ...x, agreement: { ...x.agreement, confirmedAt: at, confirmedBy: s.userId } } : x)) })
        log("billing", list.map((x) => x.studentId), "ผู้ปกครองยืนยันสรุปคอร์ส", `${ids.length} ใบ`)
        return OK
      },

      linkInvoices: (ids) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const list = ids.map((id) => s.invoices.find((x) => x.id === id)).filter((x): x is Invoice => !!x)
        if (list.length < 2) return fail("เลือกใบแจ้งหนี้อย่างน้อย 2 ใบ")
        // owner 2026-11-24: merging into a set is allowed while NO invoice involved has a running number (draft, created, approved) — same family, same branch
        const touched = s.invoices.filter((x) => x.bundleId && list.some((l) => l.bundleId === x.bundleId))
        const okMerge = Bill.canMergeInvoices(list, touched, list.map((x) => s.students.find((y) => y.id === x.studentId)?.familyId))
        if (!okMerge.ok) return okMerge
        // joining one that is already in a bundle pulls its whole bundle along
        const bundleIds = new Set(list.map((x) => x.bundleId).filter(Boolean))
        const bundleId = [...bundleIds][0] ?? uid("bd")
        set({ invoices: s.invoices.map((x) => (list.some((l) => l.id === x.id) || (x.bundleId && bundleIds.has(x.bundleId)) ? { ...x, bundleId } : x)) })
        log("billing", list.map((x) => x.studentId), "เชื่อมใบแจ้งหนี้พี่น้อง", `${list.map((x) => x.number ?? "ร่าง").join(" + ")} · ส่งผู้ปกครองทีเดียว`)
        return OK
      },

      unlinkInvoice: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv?.bundleId) return fail("ใบนี้ไม่ได้เชื่อมกับใบอื่น")
        if (s.invoices.filter((x) => x.bundleId === inv.bundleId).some((x) => !Bill.hasNoRunNo(x))) return fail("รวมเป็นชุด / ถอดออกจากชุดได้เฉพาะใบที่ยังไม่มีเลขรัน (Run no.)")
        const left = s.invoices.filter((x) => x.bundleId === inv.bundleId && x.id !== id)
        // a bundle of one is no bundle
        set({ invoices: s.invoices.map((x) => (x.id === id || (left.length < 2 && x.bundleId === inv.bundleId) ? { ...x, bundleId: undefined } : x)) })
        return OK
      },

      setInvoiceEnroll: (id, on) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        const ids = new Set(inv.bundleId ? s.invoices.filter((x) => x.bundleId === inv.bundleId).map((x) => x.id) : [id])
        set({ invoices: s.invoices.map((x) => (ids.has(x.id) ? { ...x, withEnroll: on || undefined } : x)) })
        return OK
      },

      setEnrollWaiting: (familyId, on) => {
        const s = get()
        if (!s.families.some((f) => f.id === familyId)) return fail("ไม่พบครอบครัว")
        set({ families: s.families.map((f) => (f.id === familyId ? { ...f, enrollWaiting: on || undefined } : f)) })
        return OK
      },

      markEnrollSent: (ids) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const mine = s.invoices.filter((x) => ids.includes(x.id))
        if (!mine.length) return fail("ไม่พบใบแจ้งหนี้")
        const famIds = new Set(mine.map((x) => s.students.find((y) => y.id === x.studentId)?.familyId).filter(Boolean) as ID[])
        const now = s.now().toISOString()
        set({
          invoices: s.invoices.map((x) => (ids.includes(x.id) && x.number && x.status !== "paid" && x.status !== "void"
            ? { ...x, withEnroll: undefined, status: "sent", sentAt: now, delivery: "delivered", deliveryError: undefined, bankSnapshot: x.bankSnapshot ?? s.branches.find((b) => b.id === x.branchId)?.bankAccount }
            : x)),
          families: s.families.map((f) => (famIds.has(f.id) ? { ...f, enrollWaiting: undefined } : f)),
        })
        for (const x of mine) { const lead = leadOfStudent(x.studentId); if (lead) advanceLead(lead.id, "payment_pending") }
        return OK
      },

      setInvoiceNote: (id, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        if (inv.status === "paid" || inv.status === "void") return fail("ใบที่ชำระแล้ว / ยกเลิกแล้ว แก้ข้อความไม่ได้")
        set({ invoices: s.invoices.map((x) => (x.id === id ? { ...x, noteToParent: note.trim() } : x)) })
        return OK
      },

      notifyVoid: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)
        if (!inv || inv.status !== "void") return fail("แจ้งได้เฉพาะใบที่ยกเลิกแล้ว")
        if (inv.voidNotifiedAt) return fail("แจ้งผู้ปกครองเรื่องใบนี้ไปแล้ว")
        const stu = s.students.find((x) => x.id === inv.studentId)!
        const delivery = pushLine(stu.familyId, Msg.voidMessage(inv, { student: stu, brand: s.branches.find((b) => b.id === inv.branchId)?.brand }), (ok, error) => {
          log("billing", [inv.studentId], "แจ้งผู้ปกครองว่ายกเลิกใบ", `${inv.number ?? "ร่าง"} · ${ok ? "ถึงผู้ปกครองทาง LINE แล้ว" : `ส่ง LINE ไม่สำเร็จ: ${error ?? ""}`}`)
          if (!ok) toast.error(`แจ้งยกเลิกใบ ${inv.number} ทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
        })
        if (delivery === "no_line") return fail("ครอบครัวนี้ยังไม่ผูก LINE — แจ้งทางอื่นแทน")
        set({ invoices: s.invoices.map((x) => (x.id === id ? { ...x, voidNotifiedAt: s.now().toISOString() } : x)) })
        return { ok: true, value: { delivered: true } }
      },

      recordPayment: (id, p) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === id)!
        const total = Bill.invoiceTotals(inv, ctxOf(s, inv.branchId)).total
        const r = Bill.canRecordPayment(inv, p.amount, total)
        if (!r.ok) return r
        // owner 2026-11-24: a transfer always carries its slip's Ref ID — and one Ref ID belongs to one slip
        const refErr = Bill.paymentRefError(p)
        if (refErr) return fail(refErr)
        if (p.method === "transfer" && Bill.refInUse(p.reference, s.invoices)) return fail("เลขอ้างอิงนี้ถูกใช้กับสลิปอื่นแล้ว — ตรวจเลขจากสลิปอีกครั้ง")
        const pay = { id: uid("pay"), ...p, reference: p.reference.trim(), recordedBy: s.userId, recordedAt: s.now().toISOString() }
        const live = s.branches.find((b) => b.id === inv.branchId)!.bankAccount
        set({ invoices: s.invoices.map((x) => (x.id === id ? { ...x, bankSnapshot: x.bankSnapshot ?? (live.number.trim() ? { ...live } : undefined), payments: [...x.payments, pay] } : x)) })
        return OK
      },

      setPaymentReference: (invoiceId, paymentId, reference) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const pay = s.invoices.find((x) => x.id === invoiceId)?.payments.find((p) => p.id === paymentId)
        if (!pay) return fail("ไม่พบรายการรับเงิน")
        if (pay.confirmedBy) return fail("ยืนยันยอดแล้ว — แก้เลขอ้างอิงไม่ได้")
        const ref = reference.trim()
        if (!ref) return fail(Bill.PAYMENT_REF_MISSING)
        if (Bill.refInUse(ref, s.invoices, { paymentId, groupId: pay.groupId })) return fail("เลขอ้างอิงนี้ถูกใช้กับสลิปอื่นแล้ว — ตรวจเลขจากสลิปอีกครั้ง")
        // a slip shared by siblings is one slip — every unconfirmed payment on it takes the same Ref ID
        set({ invoices: s.invoices.map((i) => ({ ...i, payments: i.payments.map((p) => ((p.id === paymentId || (pay.groupId && p.groupId === pay.groupId && !p.confirmedBy)) ? { ...p, reference: ref } : p)) })) })
        return OK
      },

      editPayment: (invoiceId, paymentId, patch) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === invoiceId)
        const pay = inv?.payments.find((p) => p.id === paymentId)
        if (!inv || !pay) return fail("ไม่พบรายการรับเงิน")
        if (pay.confirmedBy) return fail("ยืนยันยอดแล้ว — แก้ไม่ได้")
        if (pay.groupId && (patch.method !== undefined && patch.method !== pay.method || patch.amount !== undefined && patch.amount !== pay.amount)) return fail("สลิปเดียวหลายใบ — เปลี่ยนวิธีชำระ/ยอดไม่ได้ ให้ปฏิเสธรายการแล้วบันทึกใหม่")
        const next = { ...pay, ...(patch.method ? { method: patch.method } : {}), ...(patch.amount !== undefined ? { amount: patch.amount } : {}), ...(patch.reference !== undefined ? { reference: patch.reference.trim() } : {}), ...(patch.paidOn ? { paidOn: patch.paidOn } : {}), ...(patch.remark !== undefined ? { remark: patch.remark.trim() || undefined } : {}), ...(patch.slip !== undefined ? { slip: patch.slip ?? undefined } : {}) }
        if (!pay.groupId) {
          const total = Bill.invoiceTotals(inv, ctxOf(s, inv.branchId)).total
          const r = Bill.canRecordPayment({ ...inv, payments: inv.payments.filter((p) => p.id !== paymentId) }, next.amount, total)
          if (!r.ok) return r
        }
        const refErr = Bill.paymentRefError(next)
        if (refErr) return fail(refErr)
        if (next.method === "transfer" && Bill.refInUse(next.reference, s.invoices, { paymentId, groupId: pay.groupId })) return fail("เลขอ้างอิงนี้ถูกใช้กับสลิปอื่นแล้ว — ตรวจเลขจากสลิปอีกครั้ง")
        // a shared slip is one slip: Ref ID / image / date / remark go to every unconfirmed payment on it
        const shared = { reference: next.reference, slip: next.slip, paidOn: next.paidOn, remark: next.remark }
        set({ invoices: s.invoices.map((i) => ({ ...i, payments: i.payments.map((p) => (p.id === paymentId ? next : pay.groupId && p.groupId === pay.groupId && !p.confirmedBy ? { ...p, ...shared } : p)) })) })
        return OK
      },

      rejectPayment: (invoiceId, paymentId, reason) => {
        const s = get()
        const inv = s.invoices.find((x) => x.id === invoiceId)
        const pay = inv?.payments.find((p) => p.id === paymentId)
        if (!inv || !pay) return fail("ไม่พบรายการรับเงิน")
        const members = pay.groupId ? s.invoices.flatMap((i) => i.payments.filter((p) => p.groupId === pay.groupId).map((p) => ({ i, p }))) : [{ i: inv, p: pay }]
        for (const { i, p } of members) { const r = Bill.canRejectPayment(p, s.me(), i.branchId, reason); if (!r.ok) return r }
        const at = s.now().toISOString()
        const ids = new Set(members.map((m) => m.p.id))
        set({ invoices: s.invoices.map((i) => (members.some((m) => m.i.id === i.id)
          ? { ...i, payments: i.payments.filter((p) => !ids.has(p.id)), rejectedPayments: [...(i.rejectedPayments ?? []), ...i.payments.filter((p) => ids.has(p.id)).map((p) => ({ ...p, rejectedBy: s.userId, rejectedAt: at, reason: reason.trim() }))] }
          : i)) })
        return OK
      },

      confirmPayment: (invoiceId, paymentId, forceRemark) => {
        const s = get()
        const pay = s.invoices.find((x) => x.id === invoiceId)?.payments.find((p) => p.id === paymentId)
        if (!pay) return fail("ไม่พบรายการรับเงิน")
        if (!pay.groupId) return confirmOne(invoiceId, paymentId, forceRemark, false)
        // one slip → every invoice on it is confirmed together (checked first: all or nothing)
        const forced = forceRemark !== undefined
        const members = s.invoices.flatMap((i) => i.payments.filter((p) => p.groupId === pay.groupId && !p.confirmedBy).map((p) => ({ i, p })))
        for (const { i, p } of members) {
          const r = forced ? Bill.canForceConfirmPayment(p, s.me(), i.branchId, forceRemark) : Bill.canConfirmPayment(p, s.me(), i.branchId)
          if (!r.ok) return r
        }
        for (const { i, p } of members) confirmOne(i.id, p.id, forceRemark, true)
        const total = members.reduce((a, x) => a + x.p.amount, 0)
        const numbers = members.map((x) => x.i.number).join(", ")
        if (forced) set((cur) => ({ notifications: [forceNotice(s, members[0].i.branchId, "ยืนยันยอดเงิน", `${numbers} · ${fmtMoney(total)}`, forceRemark), ...cur.notifications] }))
        const st = get()
        const group = Bill.paymentGroup(st.invoices.find((x) => x.id === invoiceId)!, st.invoices)
        const paid = group.every((x) => x.status === "paid")
        return { ok: true, value: { paid } }
      },

      applyGradeRollover: (branchId, skip = [], by) => {
        const s = get()
        if (!by) { const perm = requirePerm(s.me(), "student.manage"); if (!perm.ok) return perm }
        const branch = s.branches.find((b) => b.id === branchId)
        if (!branch) return fail("ไม่พบสาขา")
        const today = toDateStr(s.now())
        const state = Rollover.rolloverState(today, s.system.gradeRollover, branch.brand, branchId, s.gradeRollovers)
        if (state.kind !== "due") return fail(state.kind === "upcoming" ? `ยังไม่ถึงวันเลื่อนชั้น (${fmtDate(state.date, { year: true })})` : "เลื่อนชั้นปีนี้ของสาขานี้ทำไปแล้ว")
        const r = Rollover.applyRollover(s.students, branchId, today, new Set(skip))
        const rec = { id: uid("gr"), branchId, year: state.year, at: s.now().toISOString(), by: by ?? s.userId, moved: r.moved, graduated: r.graduated }
        set({ students: r.students, gradeRollovers: [...s.gradeRollovers, rec] })
        log("profile", [], "เลื่อนชั้นประจำปี", `${branch.name} · เลื่อน ${r.moved} คน · จบการศึกษา ${r.graduated} คน${skip.length ? ` · ยกเว้น ${skip.length}` : ""}${by ? " · อัตโนมัติ" : ""}`)
        return { ok: true, value: { moved: r.moved, graduated: r.graduated } }
      },

      setGradeRolloverDay: (brand, month, day) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 28 + (month === 2 ? 0 : month === 4 || month === 6 || month === 9 || month === 11 ? 2 : 3)) return fail("วันที่ไม่ถูกต้อง")
        set({ system: { ...s.system, gradeRollover: { ...s.system.gradeRollover, [brand]: { month, day } } } })
        return OK
      },

      setFamilyReferrer: (familyId, referrerFamilyId) => {
        const s = get()
        if (!s.families.some((f) => f.id === familyId)) return fail("ไม่พบครอบครัว")
        if (referrerFamilyId === familyId) return fail("ครอบครัวเดียวกันแนะนำตัวเองไม่ได้")
        if (referrerFamilyId && !s.families.some((f) => f.id === referrerFamilyId)) return fail("ไม่พบครอบครัวที่แนะนำ")
        set({ families: s.families.map((f) => (f.id === familyId ? { ...f, referredByFamilyId: referrerFamilyId ?? undefined } : f)) })
        return { ok: true, value: undefined }
      },

      recordGroupPayment: (invoiceIds, p) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const invs = invoiceIds.map((id) => s.invoices.find((x) => x.id === id)).filter((x): x is Invoice => !!x)
        const rows = invs.map((inv) => ({ inv, familyId: s.students.find((x) => x.id === inv.studentId)?.familyId, owed: Bill.owedOn(inv, Bill.invoiceTotals(inv, ctxOf(s, inv.branchId)).total) }))
        const r = Bill.canRecordGroupPayment(rows, p.amount)
        if (!r.ok) return r
        const refErr = Bill.paymentRefError(p)
        if (refErr) return fail(refErr)
        if (p.method === "transfer" && Bill.refInUse(p.reference, s.invoices)) return fail("เลขอ้างอิงนี้ถูกใช้กับสลิปอื่นแล้ว — ตรวจเลขจากสลิปอีกครั้ง")
        const groupId = uid("pg")
        const at = s.now().toISOString()
        const share = new Map(rows.map((x) => [x.inv.id, x.owed]))
        set({ invoices: s.invoices.map((x) => (share.has(x.id) ? { ...x, bankSnapshot: x.bankSnapshot ?? (() => { const live = s.branches.find((b) => b.id === x.branchId)!.bankAccount; return live.number.trim() ? { ...live } : undefined })(), payments: [...x.payments, { id: uid("pay"), ...p, reference: p.reference.trim(), amount: share.get(x.id)!, groupId, recordedBy: s.userId, recordedAt: at }] } : x)) })
        log("billing", invs.map((x) => x.studentId), "บันทึกรับเงิน (สลิปเดียว)", `${invs.map((x) => x.number).join(" + ")} · ${fmtMoney(p.amount)}`)
        return OK
      },

      issueReceipts: (invoiceIds, mode) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const list = invoiceIds.map((id) => s.invoices.find((x) => x.id === id)).filter((x): x is Invoice => !!x)
        if (!list.length) return fail("เลือกใบที่จะออกใบเสร็จ")
        if (list.some((x) => x.status !== "paid")) return fail("ออกใบเสร็จได้เฉพาะใบที่ยืนยันยอดเงินครบแล้ว")
        if (list.some((x) => x.receiptNumber)) return fail("ใบนี้ออกใบเสร็จไปแล้ว — เปลี่ยนรวม/แยกได้ที่หัวข้อใบเสร็จ")
        if (new Set(list.map((x) => x.branchId)).size > 1) return fail("ออกใบเสร็จรวมได้เฉพาะใบของสาขาเดียวกัน")
        const together = mode === "combined" && list.length > 1
        if (together && new Set(list.map((x) => s.students.find((y) => y.id === x.studentId)?.familyId ?? `solo-${x.id}`)).size > 1) return fail("ใบเสร็จรวมได้เฉพาะใบของครอบครัวเดียวกัน")
        const nums = Bill.receiptNumbersFor(list, together ? list.map((x) => x.id) : [])
        const ids = new Set(list.map((x) => x.id))
        set({ invoices: s.invoices.map((x) => (ids.has(x.id) ? { ...x, receiptNumber: nums.get(x.id) } : x)) })
        const st = get()
        log("billing", list.map((x) => x.studentId), together ? "ออกใบเสร็จรวม" : "ออกใบเสร็จ", `${[...new Set(nums.values())].join(", ")} · ${list.map((x) => x.number).join(" + ")}`, true)
        const deliver = (group: Invoice[], number: string) => {
          const gids = new Set(group.map((x) => x.id))
          const rows = group.map((x) => ({ number: x.number ?? "", total: Bill.invoiceTotals(x, ctxOf(st, x.branchId)).total, student: st.students.find((y) => y.id === x.studentId)! }))
          const text = group.length > 1
            ? Msg.familyReceiptMessage(number, rows, ctxOf(st, group[0].branchId).branch.brand)
            : (() => {
              const x = group[0]
              const totals = Bill.invoiceTotals(x, ctxOf(st, x.branchId))
              const first = totals.lines.flatMap((l) => (l.quote?.slots[0] ? st.sessions.filter((y) => y.classId === l.quote!.slots[0].classId && y.date === l.quote!.slots[0].date) : [])).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
              return Msg.receiptMessage({ ...x, receiptNumber: number }, totals.total, { student: rows[0].student, firstSession: first, totals, branch: ctxOf(st, x.branchId).branch })
            })()
          const receiptDelivery = pushLine(rows[0].student.familyId, text, (ok, error) => {
            set((cur) => ({ invoices: cur.invoices.map((x) => (gids.has(x.id) ? { ...x, receiptDelivery: ok ? "delivered" : "failed" } : x)) }))
            if (!ok) toast.error(`ส่งใบเสร็จ ${number} ทาง LINE ไม่สำเร็จ — ${error ?? ""}`)
          })
          set((cur) => ({ invoices: cur.invoices.map((x) => (gids.has(x.id) ? { ...x, receiptDelivery } : x)) }))
        }
        for (const number of new Set(nums.values())) deliver(list.filter((x) => nums.get(x.id) === number), number)
        return OK
      },

      addInvoicesToReceipt: (receiptNumber, invoiceIds) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const on = Bill.invoicesOnReceipt(receiptNumber, s.invoices)
        if (!on.length) return fail("ไม่พบใบเสร็จนี้")
        const add = invoiceIds.map((id) => s.invoices.find((x) => x.id === id)).filter((x): x is Invoice => !!x)
        if (!add.length) return fail("เลือกใบที่จะเพิ่มเข้าใบเสร็จ")
        if (add.some((x) => x.status !== "paid")) return fail("เพิ่มได้เฉพาะใบที่ยืนยันยอดเงินครบแล้ว")
        if (add.some((x) => x.receiptNumber)) return fail("มีใบที่ออกใบเสร็จของตัวเองไปแล้ว — เพิ่มเข้าใบเสร็จอื่นไม่ได้")
        if (add.some((x) => x.branchId !== on[0].branchId)) return fail("เพิ่มได้เฉพาะใบของสาขาเดียวกัน")
        const family = (inv: Invoice) => s.students.find((y) => y.id === inv.studentId)?.familyId ?? `solo-${inv.id}`
        if (add.some((x) => family(x) !== family(on[0]))) return fail("ใบเสร็จรวมได้เฉพาะใบของครอบครัวเดียวกัน")
        const ids = new Set(add.map((x) => x.id))
        // the renamed-line list applies to every invoice on the receipt, so the new ones take it too
        set({ invoices: s.invoices.map((x) => (ids.has(x.id) ? { ...x, receiptNumber, receiptMerges: on[0].receiptMerges, receiptDelivery: on[0].receiptDelivery } : x)) })
        log("billing", add.map((x) => x.studentId), "เพิ่มใบเข้าใบเสร็จ", `${receiptNumber} + ${add.map((x) => x.number).join(", ")}`)
        return OK
      },

      setReceiptMerges: (receiptNumber, merges) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const on = Bill.invoicesOnReceipt(receiptNumber, s.invoices)
        if (!on.length) return fail("ไม่พบใบเสร็จนี้")
        if (merges.some((m) => !m.label.trim())) return fail("ตั้งชื่อรายการที่รวมทุกรายการ")
        if (merges.some((m) => m.keys.length < 2)) return fail("รายการที่รวมต้องมีอย่างน้อย 2 บรรทัด")
        const ids = new Set(on.map((x) => x.id))
        set({ invoices: s.invoices.map((x) => (ids.has(x.id) ? { ...x, receiptMerges: merges.length ? merges : undefined } : x)) })
        log("billing", on.map((x) => x.studentId), "จัดรายการใบเสร็จ", `${receiptNumber} · ${merges.map((m) => m.label).join(", ") || "ยกเลิกการรวม"}`)
        return OK
      },

      setReceiptGrouping: (invoiceId, combinedIds) => {
        const s = get()
        const perm = requirePerm(s.me(), "billing.manage")
        if (!perm.ok) return perm
        const inv = s.invoices.find((x) => x.id === invoiceId)
        if (!inv) return fail("ไม่พบใบแจ้งหนี้")
        const group = Bill.paymentGroup(inv, s.invoices)
        if (group.length < 2) return fail("ใบนี้ไม่ได้จ่ายรวมกับใบอื่น")
        if (group.some((x) => x.status !== "paid")) return fail("ต้องยืนยันยอดเงินครบทุกใบก่อน")
        if (!group.some((x) => x.receiptNumber)) return fail("ยังไม่ได้ออกใบเสร็จ — ออกใบเสร็จก่อน")
        const nums = Bill.receiptNumbersFor(group, combinedIds.filter((id) => group.some((x) => x.id === id)))
        set({ invoices: s.invoices.map((x) => (nums.has(x.id) ? { ...x, receiptNumber: nums.get(x.id) } : x)) })
        log("billing", group.map((x) => x.studentId), "จัดใบเสร็จ", [...new Set(nums.values())].join(" · "))
        return OK
      },

      // ---------------- CRM ----------------
      saveLead: (input, opts) => {
        const s = get()
        const perm = canEditLead(s.me(), s.leads.find((x) => x.id === input.id)) ? ({ ok: true } as const) : requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const err = CRM.validateLead(input, opts)
        if (err) return fail(err)
        const l = { ...input, name: People.splitParentTitle(input.name).name, phone: People.formatPhone(input.phone) }
        set({ leads: s.leads.some((x) => x.id === l.id) ? s.leads.map((x) => (x.id === l.id ? l : x)) : [l, ...s.leads] })
        pushLeadToRecords(l.id)
        return { ok: true, value: get().leads.find((x) => x.id === l.id) ?? l }
      },

      moveLeadStage: (id, stage) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === id)
        if (!lead) return fail("ไม่พบ Lead นี้")
        const guard = CRM.canSetStage(lead.stage, stage)
        if (!guard.ok) return guard
        set({ leads: s.leads.map((x) => (x.id === id ? { ...x, stage } : x)) })
        return OK
      },

      addLeadNote: (id, text) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        if (!text.trim()) return fail("เขียนโน้ตก่อนบันทึก")
        set({ leads: s.leads.map((x) => (x.id === id ? { ...x, notes: [...x.notes, { at: s.now().toISOString(), by: s.userId, text }] } : x)) })
        return OK
      },

      archiveLead: (id, input) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === id)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (lead.stage === "archived") return fail("เก็บเข้าคลังไปแล้ว")
        const err = Loss.validateLeadLost(input, s.system.lossReasons)
        if (err) return fail(err)
        const competitor = input.competitor?.trim()
        const lost = { ...input, competitor: competitor || undefined, note: input.note?.trim() || undefined, at: s.now().toISOString(), by: s.userId }
        const label = Loss.reasonLabel(input.reasonId, s.system.lossReasons)
        const known = s.system.competitors ?? []
        set({
          leads: s.leads.map((x) => (x.id === id ? { ...x, stage: "archived", archivedFrom: x.stage, archiveReason: label + (lost.note ? ` · ${lost.note}` : ""), lost, archived: { at: lost.at, by: lost.by, reason: label + (lost.note ? ` · ${lost.note}` : ""), kind: "lead_lost" as const } } : x)),
          system: competitor && competitor !== "ไม่ทราบ" && !known.some((c) => c.toLowerCase() === competitor.toLowerCase()) ? { ...s.system, competitors: [...known, competitor] } : s.system,
        })
        return OK
      },

      addLeadFollowUp: (id, input) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === id)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (lead.stage === "archived" || lead.stage === "enrolled") return fail("Lead นี้ปิดแล้ว")
        const up = { id: uid("fu"), at: s.now().toISOString(), by: s.userId, channel: input.channel, result: input.result, note: input.note?.trim() || undefined }
        set({ leads: s.leads.map((x) => (x.id === id ? { ...x, stage: x.stage === "new" ? "contacting" : x.stage, followUps: [...(x.followUps ?? []), up] } : x)) })
        return OK
      },

      addRenewalFollowUp: (studentId, input) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        const stu = s.students.find((x) => x.id === studentId)
        if (!stu) return fail("ไม่พบนักเรียนนี้")
        const up = { id: uid("rfu"), at: s.now().toISOString(), by: s.userId, channel: input.channel, result: input.result, note: input.note?.trim() || undefined, nextTryOn: input.nextTryOn || undefined, nextTryAt: input.nextTryOn && input.nextTryAt ? input.nextTryAt : undefined }
        set({ students: s.students.map((x) => (x.id === studentId ? { ...x, renewalFollowUps: [...(x.renewalFollowUps ?? []), up] } : x)) })
        return OK
      },

      requestExit: (studentIds, input) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        if (!studentIds.length) return fail("เลือกนักเรียน")
        if (!input.lastDate) return fail("ใส่วันเรียนวันสุดท้าย")
        // owner 2026-10-14 ("แจ้งออกโดยไม่ได้ส่งฟอร์มได้ยังไง"): a notice always goes out with the exit form
        if (!input.token) return fail("ส่งฟอร์มแจ้งออกให้ผู้ปกครองก่อน")
        const at = s.now().toISOString()
        const who = s.students.filter((x) => studentIds.includes(x.id))
        // owner 2026-10-14: everyone who should talk to the family hears about it — the office team + the student's teachers
        const teachers = [...new Set(s.classes.filter((k) => k.active && who.some((w) => k.studentIds.includes(w.id))).flatMap((k) => [k.teacherId, ...k.coTeacherIds]).filter((x): x is ID => !!x))]
        set({
          students: s.students.map((x) => (studentIds.includes(x.id) ? { ...x, exit: { status: "sent", lastDate: input.lastDate, token: input.token, sentAt: at, sentBy: s.userId } } : x)),
          notifications: [Notif.notify({ id: uid("no"), at: s.now(), kind: "student_exit", href: who[0] ? `/students?open=${who[0].id}` : undefined, title: `นักเรียนแจ้งออก · ${who.map((w) => w.nickname).join(", ")}`,
            body: `เรียนวันสุดท้าย ${fmtDate(input.lastDate, { weekday: true })} — คุยกับผู้ปกครองก่อน แล้วปิดเรื่อง (Archive) ที่หน้านักเรียน`, fromId: s.userId,
            audience: { roles: OFFICE_ROLES, branchId: who[0]?.branchId, staffIds: teachers } }), ...s.notifications],
        })
        log("profile", studentIds, "แจ้งออก", `เรียนวันสุดท้าย ${fmtDate(input.lastDate)}${input.token ? " · ส่งฟอร์มให้ผู้ปกครองแล้ว" : ""}`)
        return OK
      },

      attachExitForm: (studentIds, token) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        const at = s.now().toISOString()
        set({ students: s.students.map((x) => (studentIds.includes(x.id) && x.exit && x.exit.status !== "closed" ? { ...x, exit: { ...x.exit, token, sentAt: at, sentBy: s.userId } } : x)) })
        log("profile", studentIds, "ส่งฟอร์มแจ้งออก", "ส่งฟอร์มให้ผู้ปกครองตอบ")
        return OK
      },

      cancelExit: (studentId) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        set({ students: s.students.map((x) => (x.id === studentId ? { ...x, exit: undefined } : x)) })
        log("profile", [studentId], "ยกเลิกแจ้งออก", "ผู้ปกครองเปลี่ยนใจ — เรียนต่อ")
        return OK
      },

      closeExit: (studentId, input) => {
        const s = get()
        const perm = requirePerm(s.me(), "student.manage")
        if (!perm.ok) return perm
        const stu = s.students.find((x) => x.id === studentId)
        if (!stu) return fail("ไม่พบนักเรียน")
        if (stu.archived) return fail("นักเรียนคนนี้ Archive ไปแล้ว")
        const err = Loss.validateExitClose(input, s.system.lossReasons)
        if (err) return fail(err)
        const now = s.now()
        const label = Loss.reasonLabel(input.reasonId, s.system.lossReasons)
        // out of every class roster; sessions after the last day (that haven't started) drop the student — history stays
        const classes = s.classes.map((k) => (k.studentIds.includes(studentId) ? { ...k, studentIds: k.studentIds.filter((y) => y !== studentId) } : k))
        const sessions = s.sessions.map((x) => (x.date > input.lastDate && x.studentIds.includes(studentId) && Sch.sessionState(x, now) === "upcoming" ? { ...x, studentIds: x.studentIds.filter((y) => y !== studentId) } : x))
        const exit = {
          ...(stu.exit ?? { sentAt: now.toISOString(), sentBy: s.userId }), status: "closed" as const, lastDate: input.lastDate, answers: input.answers,
          reasonId: input.reasonId, otherReasonIds: input.otherReasonIds, noReply: !input.answers, money: input.money, note: input.note?.trim() || undefined, closedAt: now.toISOString(), closedBy: s.userId,
        }
        let leads = s.leads
        const a = input.answers
        if (a && a.comeBack !== "no" && a.contactOk) {
          // they may come back: a closed lead with a call-again date (Need Attention brings it back then)
          const fam = s.families.find((f) => f.id === stu.familyId)
          const parent = fam?.parents.find((p) => p.primary) ?? fam?.parents[0]
          const due = a.comeBackMonth ? `${a.comeBackMonth}-01` : addDays(toDateStr(now), 90)
          leads = [...leads, {
            id: uid("ld"), branchId: stu.branchId, name: parent?.name ?? fam?.name ?? stu.nickname, childGrade: stu.grade, subject: "", source: "other", stage: "archived", archivedFrom: "new",
            archiveReason: `นักเรียนเก่า (${stu.nickname}) · ${label}`, assigneeId: null, phone: parent?.phone ?? "", lineId: "", createdAt: now.toISOString(), notes: [], convertedStudentId: studentId, winBackOf: studentId,
            lost: { stage: "new", reasonId: input.reasonId, otherReasonIds: input.otherReasonIds, followUpOn: due, note: `นักเรียนเก่า ${stu.nickname} — ${a.comeBack === "yes" ? "บอกว่าจะกลับมา" : "อาจกลับมา"}${a.comeBackMonth ? ` ราว ${fmtDate(due, { year: true })}` : ""}`, at: now.toISOString(), by: s.userId },
          }]
        }
        set({
          students: s.students.map((x) => (x.id === studentId ? { ...x, exit, archived: { at: now.toISOString(), by: s.userId, reason: label + (exit.note ? ` · ${exit.note}` : "") } } : x)),
          classes, sessions, leads,
          notifications: [Notif.notify({ id: uid("no"), at: now, kind: "info", title: "นักเรียนออก", body: `${stu.nickname} · เรียนวันสุดท้าย ${fmtDate(input.lastDate)} · ${label}${exit.noReply ? " (ผู้ปกครองไม่ได้ตอบฟอร์ม)" : ""}`, fromId: s.userId, audience: { roles: OFFICE_ROLES, branchId: stu.branchId } }), ...s.notifications],
        })
        log("profile", [studentId], "ออก (Archive)", `${label} · เรียนวันสุดท้าย ${fmtDate(input.lastDate)}${input.money !== "none" ? ` · ${input.money === "refund" ? "คืนเงิน" : "เก็บเป็นเครดิต"}` : ""}`)
        return OK
      },

      recordSurveySent: (c) => {
        const s = get()
        const perm = requirePerm(s.me(), "reports.view")
        if (!perm.ok) return perm
        if (s.surveyCampaigns.some((x) => x.year === c.year)) return fail(`ส่งแบบสอบถามปี ${c.year + 543} ไปแล้ว`)
        set({ surveyCampaigns: [...s.surveyCampaigns, { ...c, sentAt: s.now().toISOString(), sentBy: s.userId }] })
        return OK
      },

      markSurveyReminded: (campaignId) => {
        const s = get()
        set({ surveyCampaigns: s.surveyCampaigns.map((x) => (x.id === campaignId ? { ...x, remindedAt: s.now().toISOString() } : x)) })
        return OK
      },

      syncSurveyResponses: (list) => {
        const s = get()
        const known = new Set(s.surveyResponses.map((r) => r.id))
        const fresh = list.filter((r) => !known.has(r.id) && Survey.isCurrent(r)) // older-shape test answers are skipped
        if (fresh.length) {
          const now = s.now()
          const unhappy = fresh.filter((r) => Survey.isUnhappy(r.answers))
          set({
            surveyResponses: [...s.surveyResponses, ...fresh],
            // unhappy families → the branch's managers, to call within 3 days
            notifications: [...unhappy.map((r) => Notif.notify({ id: uid("no"), at: now, kind: "form_submitted", title: "ผู้ปกครองไม่พอใจ (แบบสอบถามประจำปี)", body: `${s.families.find((f) => f.id === r.familyId)?.name ?? "ครอบครัว"} · แนะนำเพื่อน ${r.answers.nps ?? "—"}/10`, fromId: undefined, audience: { roles: ["manager", "area_manager", "director"], branchId: r.branchId } })), ...s.notifications],
          })
        }
        return { ok: true, value: { added: fresh.length } }
      },

      saveForm: (f) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const errs = FB.validateForm(f)
        if (errs.length) return fail(errs[0].message)
        const prev = s.formDefs.find((x) => x.id === f.id)
        if (prev?.kind === "system") {
          // a system form's core fields are the ERP's own — they stay, unchanged
          const coreIds = prev.fields.filter((x) => x.lock === "core").map((x) => x.id)
          if (coreIds.some((id) => !f.fields.some((x) => x.id === id && !x.hidden))) return fail("ช่องหลักของระบบลบหรือซ่อนไม่ได้")
        }
        const saved: FormDef = { ...f, name: f.name.trim(), updatedAt: s.now().toISOString(), updatedBy: s.userId }
        set({ formDefs: prev ? s.formDefs.map((x) => (x.id === f.id ? saved : x)) : [...s.formDefs, saved] })
        return { ok: true, value: saved }
      },

      deleteForm: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const f = s.formDefs.find((x) => x.id === id)
        if (!f) return fail("ไม่พบฟอร์ม")
        if (f.kind === "system") return fail("ฟอร์มของระบบลบไม่ได้ — ซ่อนช่องเสริมได้แทน")
        set({ formDefs: s.formDefs.filter((x) => x.id !== id) })
        return OK
      },

      duplicateForm: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        const f = s.formDefs.find((x) => x.id === id)
        if (!f) return fail("ไม่พบฟอร์ม")
        // a copy is always the company's own form: system locks dropped, hidden fields left out; new ids, and the
        // "แสดงเมื่อ" links follow them
        const kept = f.fields.filter((x) => !x.hidden)
        const ids = new Map(kept.map((x) => [x.id, FB.fieldId()]))
        const copy: FormDef = { ...f, id: uid("fm"), kind: "custom", systemKey: undefined, name: `${f.name} (สำเนา)`, active: true, updatedAt: s.now().toISOString(), updatedBy: s.userId,
          fields: kept.map((x) => ({ ...x, lock: undefined, hidden: undefined, id: ids.get(x.id)!, showIf: x.showIf && ids.has(x.showIf.field) ? { ...x.showIf, field: ids.get(x.showIf.field)! } : undefined,
            options: x.source ? [] : x.options?.length ? x.options : FB.hasOptions(x.type) ? ["ตัวเลือก 1", "ตัวเลือก 2"] : undefined })) }
        set({ formDefs: [...s.formDefs, copy] })
        return { ok: true, value: copy }
      },

      logFormSend: (rec) => set((st) => ({ formSends: [...(st.formSends ?? []), { ...rec, id: uid("fs"), sentAt: st.now().toISOString() }] })),
      recordFormCancel: (c) => set((st) => ({ formCancels: [...(st.formCancels ?? []).filter((x) => x.token !== c.token), { ...c, at: st.now().toISOString(), by: st.userId }] })),
      closeFormSend: (id) => {
        const s = get()
        if (!(s.formSends ?? []).some((x) => x.id === id)) return fail("ไม่พบฟอร์มนี้")
        set({ formSends: s.formSends.map((x) => (x.id === id ? { ...x, closedAt: s.now().toISOString(), closedBy: s.userId } : x)) })
        return OK
      },
      syncFormResponses: (list) => {
        const s = get()
        const known = new Set(s.formResponses.map((r) => r.id))
        const fresh = list.filter((r) => !known.has(r.id))
        if (fresh.length) {
          const now = s.now()
          // round 2 (owner 2026-10-22): answers to questions tied to the family's data update the family / its children
          let families = s.families, students = s.students
          for (const r of fresh) {
            const form = s.formDefs.find((f) => f.id === r.formId), fam = families.find((f) => f.id === r.familyId)
            if (!form || !fam) continue
            const up = FB.bindUpdates(form, r.answers, fam, students.filter((x) => x.familyId === fam.id))
            if (Object.keys(up.family).length) families = families.map((f) => (f.id === fam.id ? { ...f, ...up.family } : f))
            for (const u of up.students) students = students.map((x) => (x.id === u.id ? { ...x, ...u.patch } : x))
          }
          set({
            families, students,
            formResponses: [...s.formResponses, ...fresh],
            notifications: [...fresh.map((r) => Notif.notify({ id: uid("no"), at: now, kind: "form_submitted", title: `ตอบฟอร์ม: ${s.formDefs.find((f) => f.id === r.formId)?.name ?? "ฟอร์ม"}`, body: s.families.find((f) => f.id === r.familyId)?.name ?? "ครอบครัว", fromId: undefined, audience: { roles: ["admin", "manager", "area_manager", "director"], branchId: r.branchId } })), ...s.notifications],
          })
        }
        return { ok: true, value: { added: fresh.length } }
      },

      surveyFollowUp: (responseId, note) => {
        const s = get()
        const perm = requirePerm(s.me(), "reports.view")
        if (!perm.ok) return perm
        if (!note.trim()) return fail("บันทึกสั้นๆ ว่าคุยแล้วได้อะไร")
        set({ surveyResponses: s.surveyResponses.map((r) => (r.id === responseId ? { ...r, followUp: { at: s.now().toISOString(), by: s.userId, note: note.trim() } } : r)) })
        return OK
      },

      saveSurveyWindow: (w) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        if (!/^\d\d-\d\d$/.test(w.from) || !/^\d\d-\d\d$/.test(w.to) || w.from >= w.to) return fail("ช่วงวันที่ไม่ถูกต้อง")
        set({ system: { ...s.system, survey: w } })
        return OK
      },

      setCatalogLink: (branchId, link) => {
        const s = get()
        set({ branches: s.branches.map((b) => (b.id === branchId ? { ...b, catalogLink: link } : b)) })
        return OK
      },

      setEnrollLink: (branchId, link) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        set({ branches: s.branches.map((b) => (b.id === branchId ? { ...b, enrollLink: link } : b)) })
        return OK
      },

      approveEnrollment: (sub, plan, opts) => {
        const s = get()
        for (const p of ["student.manage", "billing.manage", "lead.manage"] as const) { const perm = requirePerm(s.me(), p); if (!perm.ok) return perm }
        if (!plan.length) return fail("เลือกคอร์สอย่างน้อย 1 คน")
        const branch = s.branches.find((b) => b.id === sub.branchId)
        if (!branch) return fail("ไม่พบสาขา")
        const now = s.now()
        // same family when the LINE account or any parent phone is already on file (siblings, returning families)
        // owner 2026-10-29: the system suggests the match, the admin decides (opts.newFamily = keep them apart)
        const matched = opts?.newFamily ? null : People.matchExistingFamily(s.families, { lineUserId: sub.lineUserId, phones: sub.parents.map((p) => p.phone) })
        const family = matched ?? People.familyFromSubmission(sub.children[0].name, sub.parents, { name: sub.familyName, nameEn: sub.familyNameEn, address: sub.familyAddress, addressParts: sub.familyAddressParts, postcode: sub.familyPostcode, province: sub.familyProvince, location: sub.familyLocation, addressNote: sub.familyAddressNote, sources: sub.acquisitions, taxInfo: sub.taxInfo, referralText: sub.referral, pdpa: sub.pdpa, sourceLabels: sub.acquisitionLabels }, sub.lineUserId, uid("fam"))
        const parent = sub.parents.find((p) => p.primary) ?? sub.parents[0]
        const students: Student[] = [], leads: Lead[] = [], invoices: Invoice[] = [], stuIds: ID[] = []
        const retargeted = new Map<ID, NonNullable<Student["targetSchools"]>>()
        let leadsNow = s.leads
        for (const p of plan) {
          const child = sub.children[p.childIndex]
          if (!child) return fail("ข้อมูลนักเรียนไม่ครบ")
          const course = p.courseId ? s.courses.find((c) => c.id === p.courseId && c.branchId === branch.id) : undefined
          if (p.courseId && !course) return fail(`เลือกคอร์สให้ ${child.nickname || child.name}`)
          if (course && !p.classIds?.length) return fail(`เลือกคลาสให้ ${child.nickname || child.name}`)
          const known = s.students.find((x) => x.familyId === family.id && x.name.trim() === child.name.trim())
          const note = [child.note, child.placement ? "ผู้ปกครองขอให้ครูประเมินระดับในคาบแรก (ไม่ได้สอบวัดระดับ)" : ""].filter(Boolean).join(" · ")
          const stu: Student = known ?? { id: uid("stu"), familyId: family.id, branchId: branch.id, name: child.name, nickname: child.nickname || People.nicknameFrom(child.name), grade: child.grade, usesBus: child.bus, busLeg: child.bus ? child.busLeg ?? "both" : undefined,
            nameEn: child.nameEn?.trim() || undefined, nicknameEn: child.nicknameEn?.trim() || undefined, gender: child.gender, schoolId: child.schoolId, targetSchools: child.targetSchools?.length ? child.targetSchools : undefined,
            birthDate: child.birthDate, school: child.school, note: note || undefined, createdAt: now.toISOString(), createdBranchId: branch.id }
          if (!known) {
            const errs = People.validateStudent(stu, toDateStr(now))
            if (errs.length) return fail(`${child.nickname || child.name}: ${errs[0].message}`)
            students.push(stu)
          } else if (child.targetSchools?.length) {
            // owner 2026-11-24: a returning child filled the form again → the target schools they gave now replace what is on file
            retargeted.set(known.id, child.targetSchools)
          }
          stuIds.push(stu.id)
          // the lead: the one the link was sent to (first child), otherwise a new "สมัครตรง" one — already at รอชำระ
          const own = p === plan[0] && sub.leadId ? leadsNow.find((l) => l.id === sub.leadId) : undefined
          if (own) leadsNow = leadsNow.map((l) => (l.id === own.id ? { ...l, stage: "payment_pending", direct: true, trialStudentId: stu.id } : l))
          else leads.push({ id: uid("ld"), branchId: branch.id, name: parent?.name ?? family.name, childGrade: child.grade, subject: course?.subjects[0] ?? child.subjects[0] ?? "", source: sub.acquisitions?.[0] ?? "line", stage: "payment_pending", direct: true,
            assigneeId: s.userId, phone: parent?.phone ?? "", lineId: parent?.lineId ?? "", lineUserId: sub.lineUserId, createdAt: sub.submittedAt, notes: [{ at: now.toISOString(), by: s.userId, text: `สมัครเรียนจากฟอร์ม${child.startDate ? ` · อยากเริ่ม ${fmtDate(child.startDate)}` : ""}${child.subjects?.length ? ` · สนใจ ${child.subjects.join(", ")}` : ""}${child.days || child.slots ? ` · ${prefSummary(child)}` : ""}` }], convertedStudentId: null, trialStudentId: stu.id })
          // entry fee unless this child already paid one / came from the old system — same rule as the invoice editor
          if (!course) continue
          const entry = branch.fees.find((f) => f.kind === "entry")
          const waived = Bill.entryFeeWaiver(stu, s.invoices, branch.fees)
          invoices.push({
            id: uid("inv"), branchId: branch.id, studentId: stu.id, number: null,
            // hour packs: leftover minutes carry to the next pack by default (admin can change on the invoice)
            lines: [{ id: uid("ln"), courseId: course.id, classIds: p.classIds ?? [], startDate: p.startDate ?? child.startDate, periods: Math.max(1, p.periods ?? 1), leftover: course.unit === "hour" ? "carry" : undefined }],
            bus: [], bookFee: 0, advance: entry && !waived ? [{ feeId: entry.id, name: entry.name, amount: entry.price }] : [], concession: null,
            noteToParent: "", status: "draft", pdf: "none", createdBy: s.userId, createdAt: now.toISOString(), payments: [],
          })
        }
        set({ families: matched ? s.families : [...s.families, family], students: [...s.students.map((x) => (retargeted.has(x.id) ? { ...x, targetSchools: retargeted.get(x.id) } : x)), ...students], leads: [...leadsNow, ...leads] })
        // drafts go through the normal invoice rule (number, validation) — one per child
        const made: ID[] = []
        for (const inv of invoices) {
          const r = get().saveInvoice(inv)
          if (!r.ok) return fail(`สร้างนักเรียนแล้ว แต่ร่างใบแจ้งหนี้ไม่ผ่าน: ${r.error} — เปิดหน้า Billing สร้างเองได้`)
          made.push(r.value.id)
        }
        if (students.length) log("profile", students.map((x) => x.id), "สมัครทันที", `จากฟอร์มสมัครเรียน · ${People.familyDisplay(family.name)}`)
        return { ok: true, value: { studentIds: stuIds, invoiceIds: made } }
      },

      saveLossReasons: (list) => {
        const s = get()
        const perm = requirePerm(s.me(), "settings.manage")
        if (!perm.ok) return perm
        if (list.some((r) => !r.label.trim())) return fail("ทุกเหตุผลต้องมีชื่อภาษาไทย")
        if (!list.some((r) => r.active && r.for !== "student") || !list.some((r) => r.active && r.for !== "lead")) return fail("ต้องมีเหตุผลที่เปิดใช้ทั้งฝั่ง Lead และฝั่งนักเรียน")
        set({ system: { ...s.system, lossReasons: list.map((r) => ({ ...r, label: r.label.trim() })) } })
        return OK
      },

      restoreLead: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === id)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (lead.stage !== "archived") return fail("Lead นี้ไม่ได้อยู่ในคลัง")
        set({ leads: s.leads.map((x) => (x.id === id ? { ...x, stage: CRM.restoreStage(x), archived: undefined } : x)) })
        return OK
      },

      addLeadChild: (leadId, input) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === leadId)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (lead.trialStudentId || lead.convertedStudentId) return fail("Lead นี้มีลูกแล้ว")
        const student: Student = {
          id: uid("stu"), familyId: null, branchId: lead.branchId, name: input.name.trim(),
          nickname: input.nickname?.trim() || People.nicknameFrom(input.name), grade: input.grade, usesBus: false,
          birthDate: input.birthDate || undefined, school: input.school?.trim() || undefined,
          createdAt: s.now().toISOString(), createdBranchId: lead.branchId,
        }
        const errs = People.validateStudent(student, toDateStr(s.now()))
        if (errs.length) return fail(errs[0].message)
        if (!input.parentName.trim()) return fail("ใส่ชื่อผู้ปกครอง")
        const parents = [{ name: input.parentName, phone: input.parentPhone, lineId: lead.lineId || undefined, primary: true }]
        // same conflict-safe family match as an approved form: reuse the family on file (LINE identity, then phone)
        const matched = People.matchExistingFamily(s.families, { lineUserId: lead.lineUserId, phones: input.parentPhone ? [input.parentPhone] : [] })
        const family = matched ?? People.familyFromSubmission(student.name, parents, {}, lead.lineUserId, uid("fam"))
        student.familyId = family.id
        set((cur) => ({
          families: matched ? cur.families : [...cur.families, family],
          students: [...cur.students, student],
          leads: cur.leads.map((x) => (x.id === leadId ? { ...x, trialStudentId: student.id, childGrade: input.grade } : x)),
          conversations: cur.conversations.map((c) => (c.leadId === leadId || (lead.lineUserId && c.id === `line_${lead.lineUserId}`) ? { ...c, familyId: family.id } : c)),
        }))
        log("profile", [student.id], "เพิ่มลูกจาก Lead", `${lead.name} · ${student.name} · ${student.grade}`)
        return { ok: true, value: { studentId: student.id } }
      },

      convertLeadToStudent: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const lead = s.leads.find((x) => x.id === id)
        if (!lead) return fail("ไม่พบ Lead นี้")
        if (lead.stage === "enrolled") return fail("เป็นนักเรียนแล้ว")
        const trial = lead.trialStudentId ? s.students.find((x) => x.id === lead.trialStudentId) : undefined
        let studentId: ID
        if (trial) {
          // reuse the Student created at test/trial approval time instead of creating a duplicate
          studentId = trial.id
          if (!trial.familyId) {
            const familyId = ensureLeadFamily(lead, { studentName: trial.name })
            set((cur) => ({ students: cur.students.map((x) => (x.id === trial.id ? { ...x, familyId } : x)) }))
          }
        } else {
          const student: Student = { id: uid("stu"), familyId: null, branchId: lead.branchId, name: lead.name, nickname: People.nicknameFrom(lead.name), grade: lead.childGrade, usesBus: false, createdAt: s.now().toISOString(), createdBranchId: lead.branchId }
          const errs = People.validateStudent(student, toDateStr(s.now()))
          if (errs.length) return fail(errs[0].message)
          student.familyId = ensureLeadFamily(lead, { studentName: lead.name })
          studentId = student.id
          set((cur) => ({ students: [...cur.students, student] }))
        }
        set((cur) => ({ leads: cur.leads.map((x) => (x.id === id ? { ...x, trialStudentId: studentId } : x)) }))
        if (!trial) log("profile", [studentId], "สร้างนักเรียนจาก Lead", `${lead.name} · ${lead.phone}`)
        return { ok: true, value: { studentId } }
      },

      saveAssessmentNote: (id, patch) => {
        const s = get()
        const a = s.assessments.find((x) => x.id === id)
        if (!a) return fail("ไม่พบข้อมูลสอบ/ทดลองเรียน")
        const se = s.sessions.find((x) => x.id === a.sessionId)
        const me = s.me()
        if (!can(me, "session.manage") && se?.teacherId !== me.id && !se?.coTeacherIds.includes(me.id)) return fail("บันทึกได้เฉพาะครูของคาบนี้หรือทีมสาขา")
        set({ assessments: s.assessments.map((x) => (x.id === id ? { ...x, result: patch.result.trim() || undefined, note: patch.note.trim() || undefined, notedBy: s.userId, notedAt: s.now().toISOString() } : x)) })
        log("attendance", [a.studentId], `บันทึกผล${Forms.FORM_TYPE_LABEL[a.type]}`, [patch.result.trim(), patch.note.trim()].filter(Boolean).join(" · ") || "ล้างบันทึก")
        return OK
      },

      createLeadFromSubmission: (sub) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        const existing = s.leads.find((x) => x.id === sub.primaryLeadId)
        if (existing) return { ok: true, value: existing }
        const conv = s.conversations.find((c) => c.id === sub.conversationId)
        const lead = CRM.leadFromSubmission(sub, { nowIso: s.now().toISOString(), assigneeId: conv?.assigneeId ?? s.userId })
        if (!lead.name.trim()) return fail("ฟอร์มนี้ไม่มีชื่อผู้ปกครอง — สร้าง Lead ไม่ได้")
        set({
          leads: [lead, ...s.leads],
          // the chat that sent the form now has its Lead (only when it has neither a Lead nor a family yet)
          conversations: s.conversations.map((c) => (c.id === sub.conversationId && !c.leadId && !c.familyId ? { ...c, leadId: lead.id, assigneeId: c.assigneeId ?? lead.assigneeId } : c)),
        })
        return { ok: true, value: lead }
      },

      approveTestTrialSubmission: (sub, opts) => {
        const s = get()
        const perm = requirePerm(s.me(), "session.manage")
        if (!perm.ok) return perm
        const primaryLead = s.leads.find((x) => x.id === sub.primaryLeadId)
        if (!primaryLead) return fail("ไม่พบ Lead นี้")

        // grill #2 (owner 2026-10-27): idempotent approval. A transient network error could leave the
        // submission "pending" on the form server after the ERP already booked it (approveSubmission books
        // first, then POSTs the review) — the admin would then re-approve and get a duplicate student/
        // session/assessment. Assessments carry their submissionId, so a prior approval is self-evident:
        // return the existing result instead of booking again (the caller re-POSTs the review to reconcile).
        const already = Forms.priorApproval(sub.id, s.assessments)
        if (already) return { ok: true, value: already, warnings: ["ฟอร์มนี้อนุมัติไปแล้ว — ใช้ผลเดิม"] }

        const existingLead = sub.leadId ? s.leads.find((x) => x.id === sub.leadId) : undefined
        const planBranch = s.branches.find((b) => b.id === (existingLead?.branchId ?? sub.branchId))
        if (!planBranch) return fail("ไม่พบสาขานี้")

        // grill #1 (owner 2026-10-27): prove EVERY pick can be booked BEFORE creating any lead/student/
        // session — approval is all-or-nothing. A half-booked approval used to leave an orphan Session.
        // owner 2026-11-20: one Trial per SUBJECT — a repeat is allowed but the admin must give a reason (the card warns first)
        const repeats = sub.type === "trial"
          ? Forms.repeatTrials(s.assessments, s.sessions, { leadId: existingLead?.id ?? sub.leadId, studentId: existingLead?.trialStudentId }, sub.picks.map((p) => p.chosenSubject), sub.id)
          : []
        const retrialReason = opts?.retrialReason?.trim()
        if (repeats.length && !retrialReason) return fail(`เคย Trial วิชา ${repeats.map((r) => r.subject).join(", ")} ไปแล้ว — ต้องใส่เหตุผลที่ให้ Trial ซ้ำก่อนอนุมัติ`)
        const plan = Forms.planApproval({ picks: sub.picks, type: sub.type, branch: planBranch, staff: s.staff, sessions: s.sessions, holidays: s.holidays, now: s.now(), returningStudentId: existingLead?.trialStudentId })
        if (!plan.ok) return plan

        // resolve/create THIS child's own Lead — the first/primary child already has one; an "Add
        // another Student" child (leadId: null) gets a new sibling Lead here, copying source/assignee/
        // branch/LINE identity from the primary lead so it behaves exactly like a hand-created one
        let lead = existingLead
        if (!lead) {
          const created: Lead = {
            id: uid("ld"), branchId: sub.branchId, name: sub.parents[0]?.name || primaryLead.name,
            childGrade: sub.studentGrade, subject: sub.picks[0]?.chosenSubject ?? primaryLead.subject,
            source: primaryLead.source, stage: "new", assigneeId: primaryLead.assigneeId,
            phone: sub.parents[0]?.phone || primaryLead.phone, lineId: primaryLead.lineId,
            createdAt: s.now().toISOString(), notes: [], convertedStudentId: null, lineUserId: primaryLead.lineUserId,
          }
          set((cur) => ({ leads: [created, ...cur.leads] }))
          log("profile", [], "สร้าง Lead พี่น้อง", `จากฟอร์ม${Forms.FORM_TYPE_LABEL[sub.type]} · ${created.name} · ${created.childGrade}`)
          lead = created
        }
        const leadId = lead.id

        // reuse the one Student per lead, created lazily on first approval — persisted immediately
        // so the addStudentToSession/addSession calls below see it via their own get()
        let studentId = lead.trialStudentId
        const returningStudentId = studentId
        if (!studentId) {
          const student: Student = {
            id: uid("stu"), familyId: null, branchId: lead.branchId,
            name: sub.studentName, nickname: sub.studentNickname?.trim() || People.nicknameFrom(sub.studentName),
            nameEn: sub.studentNameEn?.trim() || undefined, nicknameEn: sub.studentNicknameEn?.trim() || undefined, gender: sub.studentGender, schoolId: sub.studentSchoolId, targetSchools: sub.studentTargetSchools?.length ? sub.studentTargetSchools : undefined,
            grade: sub.studentGrade, usesBus: !!sub.familyBusLeg, busLeg: sub.familyBusLeg, birthDate: sub.studentBirthDate, school: sub.studentSchool?.trim() || undefined, note: sub.studentNote,
            createdAt: s.now().toISOString(), createdBranchId: lead.branchId,
          }
          const errs = People.validateStudent(student, toDateStr(s.now()))
          if (errs.length) return fail(errs[0].message)

          // conflict-safe: reuse an existing family (matched by LINE identity, then by any parent phone
          // already on file) instead of creating a duplicate for a returning family or a sibling — never
          // overwrites what's on file, staff review any differences before this point (SubmissionReviewCard)
          // owner 2026-10-29: the system suggests the match, the admin decides (opts.newFamily = keep them apart)
          const matched = opts?.newFamily ? null : People.matchExistingFamily(s.families, { lineUserId: lead.lineUserId, phones: sub.parents.map((p) => p.phone) })
          const family = matched ?? People.familyFromSubmission(sub.studentName, sub.parents, { name: sub.familyName, nameEn: sub.familyNameEn, address: sub.familyAddress, addressParts: sub.familyAddressParts, postcode: sub.familyPostcode, province: sub.familyProvince, location: sub.familyLocation, addressNote: sub.familyAddressNote, sources: sub.acquisitions, taxInfo: sub.taxInfo, referralText: sub.referral, pdpa: sub.pdpa, sourceLabels: sub.acquisitionLabels }, lead.lineUserId, uid("fam"))
          set((cur) => ({
            families: matched ? cur.families : [...cur.families, family],
            conversations: cur.conversations.map((c) => (c.leadId === leadId || (lead!.lineUserId && c.id === `line_${lead!.lineUserId}`) ? { ...c, familyId: family.id } : c)),
          }))
          student.familyId = family.id

          studentId = student.id
          set((cur) => ({ students: [...cur.students, student] }))
          log("profile", [student.id], "สร้างนักเรียน", `จากฟอร์ม${Forms.FORM_TYPE_LABEL[sub.type]} · Lead ${lead!.name} · ${student.grade}`)
        }

        // returning family/child edited their details in the form → update what's on file (staff confirmed)
        if (opts?.applyChanges) {
          const st = get()
          const stu = returningStudentId ? st.students.find((x) => x.id === returningStudentId) : undefined
          const famId = (stu ?? st.students.find((x) => x.id === studentId))?.familyId
          const fam = s.families.find((f) => f.id === famId) ? st.families.find((f) => f.id === famId) : undefined // only a family that existed before this approval
          const changes = People.submissionChanges(fam, stu, sub)
          if (changes.length) {
            const m = People.mergeSubmission(fam, stu, sub)
            set((cur) => ({
              families: m.family ? cur.families.map((f) => (f.id === m.family!.id ? m.family! : f)) : cur.families,
              students: m.student ? cur.students.map((x) => (x.id === m.student!.id ? m.student! : x)) : cur.students,
            }))
            log("profile", [studentId], "อัปเดตข้อมูลจากฟอร์ม", changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join(" · "))
          }
        }

        // commit the plan proved feasible above (owner 2026-10-22: picks at one shared time = one visit /
        // one 2-hour room block; different times = each subject booked on its own). Booking must not partially
        // succeed — if a commit unexpectedly fails, roll the sessions back to before this approval (grill #1).
        const sessionsBefore = get().sessions
        const bookNew = (draft: Omit<Session, "id" | "customized" | "cancelled">): Result<ID> => {
          const r = get().addSession({ ...draft, studentIds: [studentId!] })
          return r.ok ? { ok: true, value: r.value.id } : r
        }
        const bookedPicks: { subject: string; sessionId: ID }[] = []
        if (plan.value.oneVisit) {
          const r = plan.value.joinSessionId ? ((): Result<ID> => { const j = get().addStudentToSession(plan.value.joinSessionId!, studentId!, "one"); return j.ok ? { ok: true, value: plan.value.joinSessionId! } : j })() : bookNew(plan.value.combinedDraft!)
          if (!r.ok) { set({ sessions: sessionsBefore }); return r }
          for (const p of sub.picks) bookedPicks.push({ subject: p.chosenSubject, sessionId: r.value })
        } else {
          for (const b of plan.value.bookings) {
            const r = b.kind === "join" ? get().addStudentToSession(b.sessionId, studentId!, "one") : bookNew(b.draft)
            if (!r.ok) { set({ sessions: sessionsBefore }); return r }
            bookedPicks.push({ subject: b.subject, sessionId: b.kind === "join" ? b.sessionId : (r.value as ID) })
          }
        }
        const sessionsOf = bookedPicks.map((x) => ({ ...x, session: get().sessions.find((y) => y.id === x.sessionId)! })).sort((x, y) => (x.session.date + x.session.start).localeCompare(y.session.date + y.session.start))
        const sessionId = sessionsOf[0].sessionId, booked = sessionsOf[0].session
        const assessments: Assessment[] = sessionsOf.map((x) => ({ id: uid("as"), type: sub.type, leadId, studentId: studentId!, sessionId: x.sessionId, subject: x.subject, date: x.session.date, start: x.session.start, submissionId: sub.id }))
        const repeated = new Set(repeats.map((r) => r.subject))
        const withReason = assessments.map((a) => (repeated.has(a.subject) && retrialReason ? { ...a, retrialReason } : a))
        set((cur) => ({ assessments: [...cur.assessments, ...withReason] }))
        if (repeated.size && retrialReason) log("class", [studentId], "อนุมัติ Trial ซ้ำ", `${[...repeated].join(", ")} · เหตุผล: ${retrialReason}`)
        advanceLead(leadId, Forms.APPROVE_STAGE[sub.type], { trialStudentId: studentId, scheduledAt: at(booked.date, booked.start).toISOString() })
        log("class", [studentId], `นัด${Forms.FORM_TYPE_LABEL[sub.type]}`, sessionsOf.map((x) => `${x.subject} · ${fmtDate(x.session.date, { weekday: true })} ${x.session.start}`).join(" · "))
        return { ok: true, value: { sessionId, studentId, leadId } }
      },

      // ---------------- Inbox ----------------
      openConversation: (id) => set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, unread: false } : c)) })),

      assignConversation: (id, staffId) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        set({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, assigneeId: staffId } : c)) })
        return OK
      },

      toggleFollowUp: (id) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        const conv = s.conversations.find((c) => c.id === id)
        if (!conv) return { ok: false, error: "ไม่พบบทสนทนา" }
        const on = !conv.followUp
        set({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, followUp: on ? { at: s.now().toISOString(), by: s.userId } : undefined } : c)) })
        return { ok: true, value: { on } }
      },

      assignLead: (id, staffId) => {
        const s = get()
        const perm = requirePerm(s.me(), "lead.manage")
        if (!perm.ok) return perm
        if (!s.leads.some((l) => l.id === id)) return { ok: false, error: "ไม่พบ Lead" }
        set({
          leads: s.leads.map((l) => (l.id === id ? { ...l, assigneeId: staffId } : l)),
          conversations: s.conversations.map((c) => (c.leadId === id ? { ...c, assigneeId: staffId } : c)),
        })
        return OK
      },

      sendChatMessage: (conversationId, raw) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        const { isNote, text } = Inbox.parseComposerInput(raw)
        if (!text) return fail("พิมพ์ข้อความก่อน")
        const conv = s.conversations.find((c) => c.id === conversationId)
        if (!conv) return fail("ไม่พบบทสนทนานี้")
        const at = s.now().toISOString()
        const author: "internal" | "staff" = isNote ? "internal" : "staff"
        const message = { id: uid("msg"), conversationId, author, senderId: s.userId, text, at }
        set({
          messages: [...s.messages, message],
          conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, lastMessageAt: at } : c)),
        })
        return OK
      },

      logSuggestedMessage: (entry) => {
        const s = get()
        set({ messageLog: [...(s.messageLog ?? []), { ...entry, id: uid("mlg"), at: s.now().toISOString(), by: s.userId }] })
      },

      sendChatImage: (conversationId, mediaId) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        if (!s.conversations.some((c) => c.id === conversationId)) return fail("ไม่พบบทสนทนานี้")
        const at = s.now().toISOString()
        const message: ChatMessage = { id: uid("msg"), conversationId, author: "staff", senderId: s.userId, text: "[รูปภาพ]", at, kind: "image", meta: { formKind: "image", mediaId } }
        set({ messages: [...s.messages, message], conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, lastMessageAt: at } : c)) })
        return OK
      },

      startConversation: (input) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        if (!input.text.trim()) return fail("พิมพ์ข้อความก่อน")
        if (!input.familyId && !input.leadId) return fail("เลือกครอบครัวหรือ Lead ก่อน")
        const existing = s.conversations.find((c) => (input.familyId && c.familyId === input.familyId) || (input.leadId && c.leadId === input.leadId))
        const at = s.now().toISOString()
        const family = input.familyId ? s.families.find((f) => f.id === input.familyId) : undefined
        const lead = input.leadId ? s.leads.find((l) => l.id === input.leadId) : undefined
        const branchId = family ? s.students.find((st) => st.familyId === family.id)?.branchId ?? s.branchId : (lead?.branchId ?? s.branchId)
        const conv: Conversation = existing ?? {
          id: uid("cv"), branchId, name: family?.name ?? lead?.name ?? "บทสนทนาใหม่",
          familyId: input.familyId ?? null, leadId: input.leadId ?? null, channel: input.channel, assigneeId: s.userId, lastMessageAt: at, unread: false,
        }
        const message = { id: uid("msg"), conversationId: conv.id, author: "staff" as const, senderId: s.userId, text: input.text, at }
        set({
          conversations: existing ? s.conversations.map((c) => (c.id === conv.id ? { ...c, lastMessageAt: at } : c)) : [conv, ...s.conversations],
          messages: [...s.messages, message],
        })
        return { ok: true, value: { conversationId: conv.id } }
      },

      simulateParentReply: (conversationId, text) => {
        const s = get()
        const conv = s.conversations.find((c) => c.id === conversationId)
        if (!conv) return fail("ไม่พบบทสนทนานี้")
        const at = s.now().toISOString()
        const message = { id: uid("msg"), conversationId, author: "parent" as const, senderId: null, text: text?.trim() || "ขอบคุณค่ะ/ครับ", at }
        set({
          messages: [...s.messages, message],
          conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, lastMessageAt: at, unread: true } : c)),
        })
        return OK
      },

      mergeLiveConversations: (conversations, messages) => {
        const s = get()
        const convMap = new Map(s.conversations.map((c) => [c.id, c] as const))
        let changed = false
        conversations.forEach((server) => {
          const local = convMap.get(server.id)
          if (local) {
            // the server only knows raw LINE state (unread/lastMessageAt) — familyId/leadId/assigneeId/name
            // are business data linked locally (see linkConversationToFamily) and must survive every poll
            const lineName = server.id.startsWith("line_") && !server.group ? server.name : local.lineName
            if (local.unread !== server.unread || local.lastMessageAt !== server.lastMessageAt || local.lineName !== lineName) {
              convMap.set(server.id, { ...local, unread: server.unread, lastMessageAt: server.lastMessageAt, lineName })
              changed = true
            }
          } else {
            // owner 2026-10-20: a chat from a LINE account a family already has (linked earlier) joins that family
            const fam = server.id.startsWith("line_") ? s.families.find((f) => f.lineUserId === server.id.slice(5)) : undefined
            convMap.set(server.id, fam ? { ...server, branchId: s.branchId, familyId: fam.id, leadId: null, name: fam.name, lineName: server.name } : { ...server, branchId: s.branchId, lineName: server.id.startsWith("line_") && !server.group ? server.name : undefined })
            changed = true
          }
        })
        // one message = one id: a repeat (the server sending the same id twice, or one already saved twice in this browser) is dropped, so the chat
        // never holds two children with the same key; the first copy stays and existing messages are never patched
        const seen = new Set<string>()
        const merged = [...s.messages, ...messages].filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
        const messagesChanged = merged.length !== s.messages.length
        const allMessages = messagesChanged ? merged : s.messages
        // a LINE group whose writers the ERP already knows links itself to their family (owner 2026-11-12) — checked on every poll,
        // because staff may have linked a family's LINE account after the group's first message
        const auto = Inbox.autoGroupLinks(Array.from(convMap.values()), allMessages, s.families)
        if (!messagesChanged && !changed && !auto.changed) return
        set({ conversations: auto.conversations, families: auto.families, messages: allMessages })
      },

      restoreLineLinks: (links) => {
        const s = get()
        const r = restoreLinks({ families: s.families, conversations: s.conversations }, links)
        if (r.restored) set({ families: r.families, conversations: r.conversations })
        return r.restored
      },

      linkConversationToFamily: (conversationId, familyId, who) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        const conv = s.conversations.find((c) => c.id === conversationId)
        if (!conv) return fail("ไม่พบบทสนทนานี้")
        const family = s.families.find((f) => f.id === familyId)
        if (!family) return fail("ไม่พบครอบครัวนี้")
        const lineUserId = conversationId.startsWith("line_") ? conversationId.slice(5) : undefined
        let parents = family.parents
        if (lineUserId) {
          // owner 2026-11-20: ONE family holds several LINE accounts (dad · mum · an aunt) — each chat belongs to ONE guardian, never overwrites another's
          const mainAt = Math.max(0, parents.findIndex((p) => p.primary))
          const hasAccount = (p: (typeof parents)[number], i: number) => !!p.lineUserId || (i === mainAt && !!family.lineUserId)
          const free = parents.findIndex((p, i) => !hasAccount(p, i))
          const target: { at: number } | { add: { name: string; relationship?: string } } =
            who && "parentIndex" in who ? { at: who.parentIndex }
            : who && "newParent" in who ? { add: who.newParent }
            : !family.lineUserId && !parents.some((p) => p.lineUserId) ? { at: mainAt }
            : free >= 0 ? { at: free } : { add: { name: conv.lineName ?? conv.name, relationship: "ญาติ" } }
          if ("at" in target && !parents[target.at]) return fail("ไม่พบผู้ปกครองคนนี้")
          // the same LINE account is one person: take it off any other guardian first
          parents = parents.map((p) => (p.lineUserId === lineUserId ? { ...p, lineUserId: undefined, lineLinked: false } : p))
          parents = "at" in target
            ? parents.map((p, i) => (i === target.at ? { ...p, lineUserId, lineLinked: true } : p))
            : [...parents, { name: target.add.name.trim() || conv.name, phone: "", lineLinked: true, primary: false, relationship: target.add.relationship, lineUserId }]
        }
        set({
          conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, familyId, leadId: null, name: family.name, lineName: c.lineName ?? (lineUserId ? c.name : undefined) } : c)),
          families: lineUserId ? s.families.map((f) => (f.id === familyId ? { ...f, lineUserId: f.lineUserId ?? lineUserId, parents } : f)) : s.families,
        })
        return OK
      },

      linkGroupToFamily: (conversationId, familyId) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        const conv = s.conversations.find((c) => c.id === conversationId)
        if (!conv?.group) return fail("ไม่ใช่แชทกลุ่ม")
        if (!s.families.some((f) => f.id === familyId)) return fail("ไม่พบครอบครัวนี้")
        // a different family → the roles chosen for the old one no longer mean anything
        set({ conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, familyId, leadId: null, members: c.familyId === familyId ? c.members : undefined } : c)) })
        return OK
      },

      setGroupMember: (conversationId, lineUserId, role) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        const conv = s.conversations.find((c) => c.id === conversationId)
        if (!conv?.group) return fail("ไม่ใช่แชทกลุ่ม")
        if (role && role.kind !== "follower" && !conv.familyId) return fail("ผูกกลุ่มกับครอบครัวก่อน")
        const members = { ...(conv.members ?? {}) }
        if (role) members[lineUserId] = role.kind === "parent" ? { kind: "parent" } : role
        else delete members[lineUserId]
        let families = s.families
        // a guardian's LINE account lives on the guardian, so their own 1:1 chat can find the family later too — one account = one guardian
        families = families.map((f) => f.id !== conv.familyId ? f : { ...f, parents: f.parents.map((p, i) => (role?.kind === "parent" && i === role.parentIndex ? { ...p, lineUserId, lineLinked: true } : p.lineUserId === lineUserId ? { ...p, lineUserId: undefined } : p)) })
        set({ families, conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, members } : c)) })
        return OK
      },

      linkConversationToLead: (conversationId, leadId) => {
        const s = get()
        const perm = requirePerm(s.me(), "inbox.manage")
        if (!perm.ok) return perm
        const conv = s.conversations.find((c) => c.id === conversationId)
        if (!conv) return fail("ไม่พบบทสนทนานี้")
        const lead = s.leads.find((l) => l.id === leadId)
        if (!lead) return fail("ไม่พบ Lead นี้")
        const lineUserId = conversationId.startsWith("line_") ? conversationId.slice(5) : undefined
        set({
          // one owner for the chat and the lead: whichever side already has one fills the other
          conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, leadId, familyId: null, name: lead.name, assigneeId: c.assigneeId ?? lead.assigneeId } : c)),
          leads: s.leads.map((l) => (l.id === leadId ? { ...l, lineUserId: lineUserId ?? l.lineUserId, assigneeId: l.assigneeId ?? conv.assigneeId } : l)),
        })
        return OK
      },
    }
    },
    {
      name: "nockerp-v2",
      // owner 2026-10-14: the demo data outgrew a phone's browser storage (LINE's in-app browser ≈ 5 MB) and the
      // QuotaExceeded error took the whole page down — a write that doesn't fit is skipped, the app keeps running.
      // The parent app in LINE never writes staff data at all.
      storage: idb.storage,
      // read the saved data first (hydrate() below, and the gate that holds the screen until it is done) — then, and only then, changes are saved
      skipHydration: true,
      onRehydrateStorage: () => () => idb.enableWrites(),
      // bump when the data model changes; older saved data is replaced by fresh sample data
      version: 158, // 158: demo sessions are possible in real life — no teacher / room / student in two places, teachers only teach their subjects (withRealisticDemo, saved data kept) · 157: no "absent" any more — saved marks become "present" (both use the quota) · 156: every Inbox suggestion-chip case in the สุขใจ chat (withSuggestDemo, saved data kept) · 155: Inbox suggestion chip demo · 154: more คณิต ป.5 packages + days for the catalog (withCatalogMoreDemo, saved data kept) · 153: (152 again — picked by family) · 152: three Thonglor students have no gender said (withNotSaidDemo, saved data kept) · 151: course thumbnails = the 30 owner-picked pictures (old pool dropped, withCourseThumbs re-gives them) · 150: every course gets a thumbnail picture from public/thumbs (withCourseThumbs) · 149: demo pictures — staff portraits, student cartoon avatars (withPhotosDemo) · 148: demo Bundle courses of 2–5 subjects (co_bd_*) · 147: more demo Special Periods with icons + a course each (withPeriodsDemo) ·  // 146: demo NPS history for the ใจสู้ Family (withNpsDemo) · 145: demo CS (Credit Session) credits · taxSent (Sales Tax sheet) · 144: demo CC decisions (paused · write-off pending · bad debt) · // 143: demo Credit Courses (withCreditDemo — every CC state, switch on) · // 142: demo — one month invoice was sent by hand (no LINE) · // 141: demo invoice numbers use the real running rule (nextInvoiceNumber, oldest first — no more INV-DEMO-n) · // 140: demo invoices of the current month, one of every kind (withInvoiceMonthDemo) · // 139: (138 again — demo invoices in the branch being viewed) · // 138: (137 again — demo invoices on customer families only) · // 137: (136 again — demo invoices on every second customer family) · // 136: (135 again — the demo invoices go to families the list really shows) · // 135: the demo invoices follow the first families of the list · // 134: demo — a few sent-and-unpaid invoices with pay-by dates (Invoice column on Student / Family) · // 133: families are stored as "[name] Family" (withFamilyNames, saved data renamed in place) · // 132: Special Period parent messages (periodSent) · 131: session credits (sessionCredits) · // 130: system audit log (systemLogs) · 129: invoices keep the bank account they had when sent / paid (bankSnapshot) · 128: demo pay slips on every transfer (kept data, `slip` added) · 127: the Nockacademy main account carries its saved QR image · 126: central Bank Accounts in Settings › System › การเงิน (saved data kept) · 125: Nock Academy exam subjects (8, basic / additional) in the exam demo ·  124: exam demo with school-style full marks (30 / 40 / 60) ·  123: school exam results demo (kept data, results added) ·  122: a few Thonglor families have a birthday today (the cake beside the name) ·  // 121: demo Course Summary + session-note texts follow the course's subject (refreshed in place) · 120: the demo Course Summary texts are longer, under headings (refreshed in place) · 119: a LINE-linked family gets a sent, long Course Summary (saved data kept) · 118: every branch gets the sample PromptPay ID (payment QR on every branch's invoice) · 117: Thonglor gets a sample PromptPay ID for the invoice payment QR (kept data, one field added) · 116: document numbers in the new format — saved data is KEPT and renumbered (renumberDocuments), not reseeded · 115: 115: form builder round 2 — system forms in steps / groups / tied data, the camp form in 3 steps · 114: (113 again — system forms show their real choices) · 113: form builder — system forms + 2 company forms with answers · 112: every survey child has a teacher (demo teacher scores) · 111: some survey answers pick "อื่นๆ" (with text) · 110: parent survey answers in the shape of the school's real form · 109: Test / Trial appointment records for the history leads (funnel by way) · 106–108: (105 again — more second courses, repeated course breaks, their check-ins summarised) · 105: second courses (kept / dropped / bought again) + course check-ins with a long break — Reports' course trend · 104: (103 again — finished) · 103: sample leads spread over each branch's admins / managers / teachers (Members Conversion rate) · 102: fresh browsers start with the transport demo too (were missing vans / drivers / riders) · 101: Thonglor bus homes in two bunches + 1 family without a home pin (location analysis) · 100: (99 again — Both run named รับ-ส่ง) · 99: Thonglor — 2 vans + 2 zones + Saturday Both trip (owner) · 98: (97 again — both Saturday vans run Both) · 97: Bus Route rebuild — drivers as staff (one outsource), Saturday Both run at Sriracha · 96: (95 again — finished demo) · 95: Sriracha — 2 vans, zones North / South · 94: transport demo — each rider on their own paid bus invoice · 93: Transport — a van, a dozen children riding at Thonglor, busTrips · 92: demo child rides the bus on Math days only (English days open to ask for a ride) · 91: demo child with classes for LINE-linked families (parent app) · 90: Liclass bus — branch pin, fee distance bands, bus runs · 89: Note Calendar (ถาวร / ชั่วคราว) replaces the free-text session notes · 88: demo exit notices all "sent" · 87: 3 open exit notices · 86: course history capped at 8 sessions (storage size) · 85: course-history check per course · 84: + running rounds · 83: finished courses with a Course Summary get their session history · 82: per-subject levels in Bundle sessions · 80–81: Bundle demo students sit in the combo class for 3 months (charts) · 79: 1–5 understanding on session summaries + Bundle notes per subject · 78: Dev statuses กำลังทำ / เสร็จแล้ว / ไม่ทำ / เก็บไว้ก่อน · 77: images on Nock + Dev tickets · 76: คำถามถึง Dev examples · 75: Developer role + เรื่องถึง Dev · 74: Nock answers per person + thumbs per answer · 73: Nock locations + knowledge = answered questions + votes · 72: Nock question bank + knowledge · 71: Summer Memo + Summer course + paid Summer invoice · 68–70: session summaries in every stage this week + sample Course Summaries (Single + Bundle) · 65–67: names without titles, parent relationship, phones without dashes, subject colours · 61: real branches (owner 2026-10-07) · 62: CB = ตึกน้ำ · 63: sample schools · 64: schools from the Ministry list
      migrate: (old, from) => withRealisticDemo(withoutAbsent(withSuggestDemo(withCatalogMoreDemo(withNotSaidDemo(withPhotosDemo(withPeriodsDemo(withInvoiceMonthDemo(withInvoiceFollowDemo(withFamilyNames(withPeriodSent(withSessionCredits(withSystemLogs(Bank.withBankSnapshots(withDemoSlips(withBankAccounts(withExamDemo(withBirthdayDemo((from >= 115 && old ? withLinkedCourseSummary(withSamplePromptPay(from === 115 ? Bill.renumberDocuments(old as unknown as Store) : (old as unknown as Store))) : ({ ...withLinkedCourseSummary(withTransportDemo(withLinkedFamilyDemo(keepLineLinks(old as Partial<Store> | undefined, buildSeed())))), userId: "u_nock", branchId: "br_thl", clockOffset: 0 }) as unknown as Store))))))))))))))))))),
      // persist data + UI state only, never the action functions
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== "function")) as Partial<Store>,
    },
  ),
)

// read the saved data now (client only) — every screen waits for it (components/app/store-ready.tsx)
if (typeof window !== "undefined") void useStore.persist.rehydrate()

// the holiday rules need to know each branch's brand (Liclass / NockAcademy keep different calendars) — keep that in step with the branches
Sch.setBranchBrands(useStore.getState().branches)
useStore.subscribe((s, prev) => { if (s.branches !== prev.branches) Sch.setBranchBrands(s.branches) })
// owner 2026-11-25: a make-up session cancelled / deleted / emptied of the student gives its session Credit back (open again)
useStore.subscribe((s, prev) => {
  if (s.sessions === prev.sessions) return
  const next = SCredit.releaseMakeups(s.sessionCredits ?? [], s.sessions)
  if (next !== (s.sessionCredits ?? [])) useStore.setState({ sessionCredits: next })
})

/**
 * Demo: a few Thonglor families have someone whose birthday is TODAY (a guardian or a child), so the little cake beside the family's name shows up
 * (owner 2026-11-20). Only fills birthdays that are empty — nothing typed by hand is touched.
 */
function withBirthdayDemo(s: Store, now = new Date()): Store {
  const md = toDateStr(now).slice(5)
  const year = now.getFullYear()
  const already = s.families.some((f) => f.parents.some((p) => p.birthDate?.slice(5) === md) || s.students.some((k) => k.familyId === f.id && k.birthDate?.slice(5) === md))
  if (already) return s
  const picked = s.families
    .filter((f) => !f.archived && s.students.some((k) => k.familyId === f.id && k.branchId === "br_thl"))
    .sort((a, b) => a.name.localeCompare(b.name, "th"))
    .slice(0, 4)
  const plan: ("parent" | "kid")[] = ["parent", "kid", "kid", "parent"]
  const parentFix = new Map<ID, number>()
  const kidFix = new Map<ID, number>()
  picked.forEach((f, i) => {
    const kids = s.students.filter((k) => k.familyId === f.id && !k.birthDate)
    if (plan[i] === "kid" && kids.length) kidFix.set(kids[kids.length - 1].id, year - 9 + (i % 3))
    else if (f.parents.length && !f.parents[0].birthDate) parentFix.set(f.id, year - 36 - i)
  })
  return {
    ...s,
    families: s.families.map((f) => (parentFix.has(f.id) ? { ...f, parents: f.parents.map((p, j) => (j === 0 ? { ...p, birthDate: `${parentFix.get(f.id)}-${md}` } : p)) } : f)),
    students: s.students.map((k) => (kidFix.has(k.id) ? { ...k, birthDate: `${kidFix.get(k.id)}-${md}` } : k)),
  }
}

/** saved data from before the Exam Result page (owner 2026-11-23): nothing changes except sample results are added when there are none */
function withExamDemo(s: Store): Store {
  // the first demo (ids ex_stu…, every full mark 100) is replaced by the one with school-style totals (exd_…); results typed by staff are kept
  const mine = (s.examResults ?? []).filter((r) => !/^ex_stu|^exd_/.test(r.id))
  if (mine.some((r) => r.id.startsWith("exe_"))) return s
  return { ...s, examResults: [...mine, ...buildExamDemo({ branches: s.branches, students: s.students }).filter((d) => !mine.some((r) => r.studentId === d.studentId && r.year === d.year && r.term === d.term))] }
}

/** saved data from before the payment QR: every branch gets the sample PromptPay ID (the company tax ID — replace it in Settings › Bank); nothing else changes */
/** owner 2026-11-24: saved data from before the central Bank Accounts — one account per business type is made from the branches as they are
 *  (the QR stays on the Nockacademy account only) and sent back to the branches */
/**
 * owner 2026-11-26: demo for the Invoice column of the Student / Family lists — a few invoices that were SENT and are not paid yet, with pay-by dates that
 * show the three colours (overdue / 2 days = red · 5 days = yellow · 12–25 days = grey; one family has two). Cloned from a paid invoice of the same child;
 * saved data is kept, nothing existing changes. Skipped once any `inv_follow_` invoice exists.
 */
/** takes the student out of their UPCOMING sessions (of these classes, or all) — what "พักเรียน" / bad debt does; past sessions stay */
function removeFromUpcoming(s: Pick<Store, "sessions" | "now">, studentId: ID, classIds: Set<ID> | null) {
  const now = s.now()
  const removed: ID[] = []
  const sessions = s.sessions.map((x) => {
    if (!x.studentIds.includes(studentId) || x.cancelled || Sch.sessionState(x, now) !== "upcoming") return x
    if (classIds && !(x.classId && classIds.has(x.classId))) return x
    removed.push(x.id)
    return { ...x, studentIds: x.studentIds.filter((i) => i !== studentId) }
  })
  return { sessions, removed }
}

/** Noti for a CC decision — the people who decide (Admin · MGR · RMGR) and the ones above who must know about every money matter (Director · Super Admin) */
function notifyCc(set: (p: Partial<Store> | ((st: Store) => Partial<Store>)) => void, get: () => Store, en: Entitlement, title: string, body: string) {
  const st = get().students.find((x) => x.id === en.studentId)
  set((s) => ({ notifications: [Notif.notify({ id: uid("no"), at: s.now(), kind: "info", title, body: `${st?.nickname ?? "นักเรียน"} · ${s.courses.find((c) => c.id === en.courseId)?.name ?? "คอร์ส"} — ${body}`, fromId: s.userId, audience: { roles: ["admin", "manager", "area_manager", "director", "super_admin"], branchId: st?.branchId } }), ...s.notifications] }))
}

function withInvoiceFollowDemo(s: Store): Store {
  const now = new Date(Date.now() + (s.clockOffset ?? 0))
  const day = (n: number) => addDays(toDateStr(now), n)
  const keep = (s.invoices ?? []).filter((i) => !i.id.startsWith("inv_follow_"))
  const paid = keep.filter((i) => i.status === "paid" && !i.bundleId)
  // the first families of the list (the order the Families page opens in) — each one's child, with that child's own paid invoice as the model, or any paid invoice of the branch
  const leadSet = leadSets({ students: s.students, leads: s.leads, invoices: keep, entitlements: s.entitlements })
  const fams = [...s.families].filter((f) => !f.archived && !leadSet.familyIds.has(f.id) && s.students.some((k) => k.familyId === f.id && !k.archived && k.branchId === (s.branchId ?? "br_thl")))
    .sort((a, b) => People.familyShortName(a.name).localeCompare(People.familyShortName(b.name), "th"))
  // every second customer family, so the first page of the list shows all three colours (and one family with two invoices)
  const dues = [-2, 2, 5, 12, 1, 8, 4, 18, 3, 6]
  const specs = [...dues.map((due, k) => ({ fam: k * 2, due })), { fam: 6, due: 25 }]
  const made = specs.flatMap((sp, n) => {
    const f = fams[sp.fam]
    const kids = f ? s.students.filter((k) => k.familyId === f.id && !k.archived && k.branchId === (s.branchId ?? "br_thl")) : []
    const kid = kids[n === specs.length - 1 && kids[1] ? 1 : 0]
    if (!kid) return []
    const t = paid.find((i) => i.studentId === kid.id) ?? paid.find((i) => i.branchId === kid.branchId) ?? paid[0]
    if (!t) return []
    return [{
      ...t, id: `inv_follow_${n}`, studentId: kid.id, branchId: kid.branchId, number: "#", status: "sent" as const, payments: [], rejectedPayments: undefined, receiptNumber: undefined, receiptDelivery: undefined, receiptMerges: undefined,
      bundleId: undefined, withEnroll: undefined, agreement: undefined, creditsUsed: undefined, busExtras: undefined, duplicatedFrom: undefined, forced: undefined,
      noteToParent: "ค่าเรียนเดือนนี้ — โอนภายในกำหนดนะคะ", createdAt: `${day(-3)}T09:00:00.000Z`, sentAt: `${day(-2)}T10:00:00.000Z`, delivery: "delivered" as const, deliveryError: undefined, dueDate: day(sp.due),
    } as Invoice]
  })
  return made.length ? { ...s, invoices: [...keep, ...numberInOrder(s, keep, made)] } : s
}

/**
 * owner 2026-12-01: demo invoices of THIS month, one of every kind — single · set · draft / pending (no number) · approved / sent (numbered) · due soon / overdue / no due date ·
 * paid · void (with and without a number) · every icon (Special Period · bus · exam · discount · concession). Modelled on a paid invoice of the branch, dated relative to today.
 */
function withInvoiceMonthDemo(s: Store): Store { return withNpsDemo(withCreditDemo(withInvoiceMonthDemoBase(s))) }

/** demo (owner 2026-12-03): the "ใจสู้ Family" has answered several NPS rounds (6 → 8 → 9) and this year's round is sent but unanswered — saved data is KEPT, only the survey rows are added / replaced; runs once */
/** owner 2026-12-03: demo pictures — a portrait for every staff, a cartoon avatar for ~60 % of the students (files in /public, see data/photos.ts); a photo set by hand is kept */
/** owner 2026-12-08: the catalog needs more คณิต ป.5 packages + days — add the new demo courses / classes (+ their sessions) to saved data, nothing else touched */
function withCatalogMoreDemo(s: Store): Store {
  const seed = buildSeed()
  const isNewCourse = (id: string) => /^co_math[45]_h\d+$/.test(id) || id === "co_math5_w8"
  const isNewClass = (id: string) => /^cl_math5_(mon|wed|thu|sat2|sun)$/.test(id)
  const haveCourse = new Set(s.courses.map((c) => c.id)), haveClass = new Set(s.classes.map((c) => c.id))
  const courses = seed.courses.filter((c) => isNewCourse(c.id) && !haveCourse.has(c.id))
  const classes = seed.classes.filter((c) => isNewClass(c.id) && !haveClass.has(c.id))
  if (!courses.length && !classes.length) return s
  const ids = new Set(classes.map((c) => c.id))
  return { ...s, courses: [...s.courses, ...withCourseThumbs(courses)], classes: [...s.classes, ...classes], sessions: [...s.sessions, ...seed.sessions.filter((x) => x.classId && ids.has(x.classId))] }
}
function withPhotosDemo(s: Store): Store { return { ...s, staff: withStaffPhotos(s.staff), students: withKidPhotos(s.students), courses: withCourseThumbs(s.courses) } }
/** owner 2026-12-03: the extra demo Special Periods (Winter, Rainy, Snowy …) + one course each, copied from a fresh seed; the Summer period gets its sun icon. Safe to re-run. */
function withPeriodsDemo(s: Store): Store {
  const seed = buildSeed()
  const seedBranch = seed.branches.find((b) => b.id === "br_thl")
  const have = s.branches.find((b) => b.id === "br_thl")
  if (!seedBranch || !have) return s
  const known = new Set(have.specialPeriods.map((p) => p.id))
  const fresh = seedBranch.specialPeriods.filter((p) => !known.has(p.id))
  const courseIds = new Set(s.courses.map((c) => c.id))
  const freshCourses = seed.courses.filter((c) => !courseIds.has(c.id) && (c.id.startsWith("co_bd_") || (c.periodId && seedBranch.specialPeriods.some((p) => p.id === c.periodId))))
  const rename = new Map(seed.courses.filter((c) => c.periodId && c.periodId !== "sp_summer").map((c) => [c.id, c.name]))
  const renamed = s.courses.some((c) => rename.has(c.id) && rename.get(c.id) !== c.name)
  if (!fresh.length && !freshCourses.length && !renamed && have.specialPeriods.every((p) => p.icon || p.id !== "sp_summer")) return s
  return { ...s, courses: [...s.courses.map((c) => (rename.has(c.id) ? { ...c, name: rename.get(c.id)! } : c)), ...freshCourses], branches: s.branches.map((b) => (b.id !== "br_thl" ? b : { ...b, specialPeriods: [...b.specialPeriods.map((p) => (p.id === "sp_summer" && !p.icon ? { ...p, icon: "sun" } : p)), ...fresh] })) }
}
function withNpsDemo(s: Store): Store {
  const seed = buildSeed()
  const year = Math.max(...seed.surveyCampaigns.map((c) => c.year))
  if (s.surveyResponses.some((r) => r.familyId === "fa_g0" && r.year === year - 3)) return s
  const known = new Set(s.surveyCampaigns.map((c) => c.id))
  const fresh = seed.surveyCampaigns.filter((c) => !known.has(c.id))
  const campaigns = [...s.surveyCampaigns.map((c) => { const mine = seed.surveyCampaigns.find((x) => x.id === c.id)?.recipients.find((r) => r.familyId === "fa_g0"); return mine && !c.recipients.some((r) => r.familyId === "fa_g0") ? { ...c, recipients: [...c.recipients, mine] } : c }), ...fresh]
  const freshIds = new Set(fresh.map((c) => c.id))
  const responses = [...s.surveyResponses.filter((r) => r.familyId !== "fa_g0"), ...seed.surveyResponses.filter((r) => r.familyId === "fa_g0" || freshIds.has(r.campaignId))]
  return { ...s, surveyCampaigns: campaigns, surveyResponses: responses }
}
/**
 * owner 2026-12-02: demo Credit Courses (CC) in every state, so every screen has something to show — due soon (yellow) · past due 1 day (red) ·
 * past due 4 days (red, the three of them must decide) · no invoice yet · draft invoice (no pay-by date) · two CC on ONE invoice (merged).
 * Turns the system switch on. Modelled on a paid invoice of the branch; dated relative to today; safe to re-run.
 */
function withCreditDemo(s: Store): Store {
  const now = new Date(Date.now() + (s.clockOffset ?? 0))
  const day = (n: number) => addDays(toDateStr(now), n)
  const branchId = s.branchId ?? "br_thl"
  const entsKeep = (s.entitlements ?? []).filter((e) => !e.id.startsWith("ent_cc_"))
  const invKeep = (s.invoices ?? []).filter((i) => !i.id.startsWith("inv_cc_"))
  const t = invKeep.find((i) => i.status === "paid" && !i.bundleId && i.lines.length > 0 && i.branchId === branchId)
  const kids = s.students.filter((k) => !k.archived && k.branchId === branchId && entsKeep.some((e) => e.studentId === k.id && !e.credit)).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }))
    // owner 2026-12-09: ใบเตย + ภูผา are the clean parent-app demo (2 / 1 course) — a credit copy of their package would double the course's numbers
    .sort((a, b) => Number(a.id === "stu_1" || a.id === "stu_2") - Number(b.id === "stu_1" || b.id === "stu_2"))
  if (!t || kids.length < 9) return s
  const mk = (n: number, kidIdx: number, studyDays: number, amount: number, reason: string): Entitlement | null => {
    const kid = kids[kidIdx]
    const m = entsKeep.find((e) => e.studentId === kid.id && !e.credit)
    if (!m) return null
    return { ...m, id: `ent_cc_${n}`, invoiceId: null, from: day(-studyDays), to: day(25 - studyDays), credit: { amount, reason, by: "u_nock", at: `${day(-studyDays)}T09:00:00.000Z`, startDate: day(-studyDays), periods: 1 } }
  }
  const e = [
    mk(0, 0, 9, 4000, "ผู้ปกครองสะดวกจ่ายกลางเดือน"), mk(1, 1, 12, 5200, "รอเงินเดือนออก — บอกว่าจะโอนต้นเดือนหน้า"), mk(2, 2, 6, 3600, "ขอจ่ายพร้อมใบใหม่"),
    mk(7, 6, 20, 4800, "บอกว่าจะจ่ายแต่ยังไม่ได้โอน — พักเรียนแล้ว"), mk(8, 7, 16, 3200, "ติดต่อไม่ได้ 3 ครั้ง"), mk(9, 8, 40, 5500, "ผู้ปกครองย้ายที่ทำงาน ติดต่อไม่ได้"),
    mk(3, 3, 3, 4500, "ผู้ปกครองจะโอนสิ้นสัปดาห์นี้"), mk(4, 4, 8, 3000, "จ่ายพร้อมวิชาที่สอง กลางเดือน"), mk(5, 4, 5, 3800, "จ่ายพร้อมวิชาที่สอง กลางเดือน"), mk(6, 5, 4, 4200, "โอนวันศุกร์"),
  ]
  if (e.some((x) => !x)) return s
  const ents0 = e as Entitlement[]
  const byId = (n: number) => ents0.find((x) => x.id === `ent_cc_${n}`)!
  // owner 2026-12-02: a few already-decided cases — paused · write-off asked (by another Admin, so the viewer can approve) · bad debt
  const asker = s.staff.find((x) => x.roles.includes("admin") && x.id !== "u_nock")?.id ?? "u_nock"
  const withState = (n: number, state: "paused" | "writeoff_pending" | "written_off", action: "pause" | "writeoff_request" | "writeoff_approve", note: string): Entitlement => {
    const x = byId(n)
    return { ...x, credit: { ...x.credit!, state, decideNotifiedAt: `${day(-1)}T09:00:00.000Z`, events: [{ at: `${day(-1)}T10:00:00.000Z`, by: asker, action, note }] } }
  }
  const ents = ents0.map((x) => (x.id === "ent_cc_7" ? withState(7, "paused", "pause", "เลยกำหนด 10 วัน ยังไม่ติดต่อกลับ") : x.id === "ent_cc_8" ? withState(8, "writeoff_pending", "writeoff_request", "ติดต่อไม่ได้ 3 ครั้ง ขอตัดหนี้เสีย") : x.id === "ent_cc_9" ? withState(9, "written_off", "writeoff_approve", "อนุมัติแล้ว") : x))
  const E = (n: number) => ents.find((x) => x.id === `ent_cc_${n}`)!
  const inv = (n: number, kidIdx: number, ec: Entitlement[], status: "sent" | "draft", due?: number): Invoice => ({
    ...t, id: `inv_cc_${n}`, studentId: kids[kidIdx].id, branchId, number: status === "sent" ? "#" : null, status, payments: [], rejectedPayments: undefined, receiptNumber: undefined, receiptDelivery: undefined, receiptMerges: undefined,
    bundleId: undefined, withEnroll: undefined, agreement: undefined, creditsUsed: undefined, busExtras: undefined, duplicatedFrom: undefined, forced: undefined, deliveryError: undefined,
    lines: ec.map((x, k) => ({ ...t.lines[0], id: `ln_cc_${n}_${k}`, courseId: x.courseId, classIds: x.classIds, startDate: x.credit!.startDate, periods: 1, creditId: x.id, backdateRemark: "Credit Course — เรียนก่อนจ่าย" })),
    noteToParent: "ค่าเรียน — เรียนก่อนจ่ายตามที่ตกลงไว้ค่ะ", createdAt: `${day(-3)}T09:00:00.000Z`,
    sentAt: status === "sent" ? `${day(-2)}T10:00:00.000Z` : undefined, delivery: status === "sent" ? ("delivered" as const) : undefined, dueDate: due === undefined ? undefined : day(due),
  }) as Invoice
  const made = [inv(0, 0, [E(0)], "sent", 5), inv(1, 1, [E(1)], "sent", -4), inv(3, 3, [E(3)], "draft"), inv(4, 4, [E(4), E(5)], "sent", 9), inv(6, 5, [E(6)], "sent", -1), inv(7, 6, [E(7)], "sent", -10), inv(8, 7, [E(8)], "sent", -6), inv(9, 8, [E(9)], "sent", -20)]
  // demo CS (Credit Session, violet icon): a few open session credits from a pretend Special Period — different kids, 1–3 sessions each
  const csKeep = (s.sessionCredits ?? []).filter((c) => !c.id.startsWith("cr_demo_"))
  const csMade: SessionCredit[] = []
  ;[[0, 1], [3, 2], [5, 3]].forEach(([kidIdx, n]) => {
    const kid = kids[kidIdx]
    const en = entsKeep.find((e) => e.studentId === kid.id && !e.credit && e.classIds.length > 0)
    const se = en ? s.sessions.find((x) => x.classId && en.classIds.includes(x.classId)) : undefined
    if (!en || !se) return
    for (let i = 0; i < n; i++) csMade.push({ id: `cr_demo_${kidIdx}_${i}`, branchId, studentId: kid.id, entitlementId: en.id, courseId: en.courseId, sessionId: se.id, periodId: "per_demo", date: day(-3 - i * 7), value: 500, status: "open", createdAt: now.toISOString() })
  })
  return { ...s, sessionCredits: [...csKeep, ...csMade], entitlements: [...entsKeep, ...ents], invoices: [...invKeep, ...numberInOrder(s, invKeep, made)], system: { ...s.system, settings: { ...s.system.settings, creditCourse: true } } }
}

function withInvoiceMonthDemoBase(s: Store): Store {
  const now = new Date(Date.now() + (s.clockOffset ?? 0))
  const today = toDateStr(now)
  const day = (n: number) => addDays(today, n)
  const monthStart = `${today.slice(0, 8)}01`
  const created = (k: number) => { const d = day(-k); return d < monthStart ? monthStart : d }
  const keep = (s.invoices ?? []).filter((i) => !i.id.startsWith("inv_month_"))
  const paid = keep.filter((i) => i.status === "paid" && !i.bundleId && i.lines.length > 0)
  const branchId = s.branchId ?? "br_thl"
  const t = paid.find((i) => i.branchId === branchId) ?? paid[0]
  if (!t) return s
  const leadSet = leadSets({ students: s.students, leads: s.leads, invoices: keep, entitlements: s.entitlements })
  const fams = [...s.families].filter((f) => !f.archived && !leadSet.familyIds.has(f.id)).sort((a, b) => People.familyShortName(a.name).localeCompare(People.familyShortName(b.name), "th"))
  const kidsOf = (fid: ID) => s.students.filter((k) => k.familyId === fid && !k.archived && k.branchId === branchId)
  const singles = fams.filter((f) => kidsOf(f.id).length > 0).filter((_, i) => i % 2 === 1).map((f) => kidsOf(f.id)[0])
  const siblings = fams.filter((f) => kidsOf(f.id).length >= 2).map((f) => kidsOf(f.id))
  const summer = (s.branches.find((b) => b.id === branchId)?.specialPeriods ?? []).find((p) => p.id === "sp_summer")
  const periodLine = summer ? [{ ...t.lines[0], id: "ln_month_period", courseId: "co_summer_eng", classIds: ["cl_summer_eng"], creditId: undefined, startDate: summer.from, periods: 1 }] : t.lines
  const bus = [{ date: day(2), pickup: true, dropoff: true }, { date: day(4), pickup: true, dropoff: true }]
  const exam = [{ feeId: "fee_mock", name: "Mock test", amount: 800 }]
  const at = (d: DateStr, h: string) => `${d}T${h}:00.000Z`
  type Over = Partial<Invoice>
  const base = (n: number, kid: { id: ID; branchId: ID }, k: number, over: Over): Invoice => ({
    ...t, id: `inv_month_${n}`, studentId: kid.id, branchId: kid.branchId, number: null, status: "draft", payments: [], rejectedPayments: undefined, receiptNumber: undefined,
    receiptDelivery: undefined, receiptMerges: undefined, bundleId: undefined, withEnroll: undefined, agreement: undefined, creditsUsed: undefined, busExtras: undefined,
    duplicatedFrom: undefined, forced: undefined, approvedBy: undefined, approvedAt: undefined, sentAt: undefined, delivery: undefined, deliveryError: undefined,
    voidReason: undefined, voidNotifiedAt: undefined, bankSnapshot: undefined, bus: [], advance: [], promotionId: null, familyPromoPct: undefined, concession: null, pdf: "none",
    noteToParent: "ค่าเรียนเดือนนี้ — โอนภายในกำหนดนะคะ", createdAt: at(created(k), "09:00"), dueDate: day(14), ...over,
  } as Invoice)
  const numbered = (n: number, k: number): Over => ({ number: "#", // numbered at the end, in the real running order
     approvedBy: t.approvedBy ?? t.createdBy, approvedAt: at(created(k), "11:00") })
  const sentOver = (n: number, k: number): Over => ({ ...numbered(n, k), status: "sent", sentAt: at(created(k), "12:00"), delivery: "delivered", pdf: "ready" })
  const one = (i: number) => singles[i % Math.max(1, singles.length)]
  const made: Invoice[] = []
  const add = (inv: Invoice | undefined) => { if (inv) made.push(inv) }
  const single = (n: number, i: number, k: number, over: Over) => { const kid = one(i); if (kid) add(base(n, kid, k, over)) }
  single(0, 0, 0, { status: "draft", bus })                                                        // draft · no number · bus icon
  single(1, 1, 0, { status: "pending_approval", advance: exam })                                     // waiting for approval · no number · exam icon
  single(2, 2, 1, { ...numbered(2, 1), status: "approved", lines: periodLine, dueDate: day(10) })    // approved, not sent · Special Period icon
  single(3, 3, 1, { ...sentOver(3, 1), familyPromoPct: 10, dueDate: day(12) })                       // sent · due far (grey) · discount
  single(4, 4, 2, { ...sentOver(4, 2), concession: { amount: 500, remark: "ส่วนลดพิเศษผู้บริหาร" }, dueDate: day(5) }) // due in 5 days (yellow) · concession
  single(5, 5, 2, { ...sentOver(5, 2), bus, advance: exam, dueDate: day(1) })                        // due tomorrow (red) · bus + exam
  single(6, 6, 3, { ...sentOver(6, 3), dueDate: day(-4) })                                           // OVERDUE
  single(7, 7, 3, { ...sentOver(7, 3), lines: periodLine, bus, advance: exam, familyPromoPct: 10, dueDate: day(20) }) // every icon
  single(8, 8, 4, { ...sentOver(8, 4), dueDate: undefined, delivery: "no_line" })                        // an old invoice — no due date · family has no LINE (sent by hand)
  const paidKid = one(9)
  if (paidKid) add(base(9, paidKid, 4, { ...sentOver(9, 4), status: "paid", payments: t.payments.map((p) => ({ ...p, recordedAt: at(day(-1), "14:00"), paidOn: day(-1) })) as Invoice["payments"], receiptNumber: "#", receiptDelivery: "delivered" }))
  single(10, 10, 5, { ...numbered(10, 5), status: "void", voidReason: "ออกผิดคอร์ส — ออกใบใหม่แทน" })   // void WITH a number
  single(11, 11, 5, { status: "void", voidReason: "ผู้ปกครองยกเลิกก่อนอนุมัติ" })                        // void WITHOUT a number
  const [setA, setB] = siblings
  if (setA) setA.slice(0, 2).forEach((kid, j) => add(base(12 + j, kid, 2, { ...sentOver(12 + j, 2), bundleId: "bun_month_1", dueDate: day(6), ...(j === 0 ? { bus } : { advance: exam }) })))   // a SET, sent
  if (setB) setB.slice(0, 2).forEach((kid, j) => add(base(14 + j, kid, 1, { status: "draft", bundleId: "bun_month_2", familyPromoPct: 10 })))                                              // a SET, still a draft
  return made.length ? { ...s, invoices: [...keep, ...numberInOrder(s, keep, made)] } : s
}

/** the real running number (rule `nextInvoiceNumber`: per business + branch + day, 3 digits), oldest first — a "#" number is filled in; a receipt takes its invoice's number as RC-… */
function numberInOrder(s: Store, existing: Invoice[], made: Invoice[]): Invoice[] {
  const taken = existing.map((i) => i.number)
  const out = [...made].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id, "en", { numeric: true })).map((inv) => {
    if (inv.number !== "#") return inv
    const branch = s.branches.find((b) => b.id === inv.branchId)
    if (!branch) return inv
    const number = Bill.nextInvoiceNumber("INV", branch, inv.createdAt.slice(0, 10), taken)
    taken.push(number)
    return { ...inv, number, receiptNumber: inv.receiptNumber === "#" ? number.replace(/^INV/, "RC") : inv.receiptNumber }
  })
  return made.map((m) => out.find((o) => o.id === m.id) ?? m)
}

function withPeriodSent(s: Store): Store {
  return s.periodSent ? s : { ...s, periodSent: {} }
}

function withSessionCredits(s: Store): Store {
  return s.sessionCredits ? s : { ...s, sessionCredits: [] }
}

function withSystemLogs(s: Store): Store {
  return { ...(s.systemLogs ? s : { ...s, systemLogs: [] }), messageLog: s.messageLog ?? [] }
}

function withBankAccounts(s: Store): Store {
  // owner 2026-11-24: the Nockacademy main account always carries its saved QR (public/brand/na-bank-qr.png)
  const entries = Bank.withNaQr(s.system.bankAccounts ?? Bank.defaultBankAccounts(s.branches))
  return { ...s, system: { ...s.system, bankAccounts: entries }, branches: Bank.applyBankAccounts(s.branches, entries).branches }
}

function withSamplePromptPay(s: Store): Store {
  return { ...s, branches: s.branches.map((b) => (!b.bankAccount.promptPayId ? { ...b, bankAccount: { ...b.bankAccount, promptPayId: "0205557003965" } } : b)) }
}

/**
 * A real LINE account linked to a family (Inbox › ผูกครอบครัว) is the owner's live test setup, not demo data — a reseed
 * (new data version / รีเซ็ตข้อมูล) keeps it: the same-named family gets the LINE user back, and so does its chat.
 * (owner 2026-10-14: the rich-menu parent app stopped opening after a reseed dropped the link)
 */

// ---------- change tracking (owner 2026-10-01) ----------
// Any change made to a session marks it "changed" (its teachers see a red dot on the teacher board until they open it)
// and notifies those teachers in the app — never the person who made the change. Wrapping the actions keeps every
// screen consistent without each action remembering to do it.
type Tracker = (...args: never[]) => { ids: ID[]; what: string }
const TRACKED: Partial<Record<keyof Store, Tracker>> = {
  editSession: ((id: ID) => ({ ids: [id], what: "แก้วัน/เวลา/ห้องของคาบ" })) as Tracker,
  moveSession: ((id: ID) => ({ ids: [id], what: "ย้ายคาบ" })) as Tracker,
  updateSessionTeachers: ((id: ID) => ({ ids: [id], what: "เปลี่ยนครู" })) as Tracker,
  addStudentToSession: ((id: ID) => ({ ids: [id], what: "เพิ่มนักเรียน" })) as Tracker,
  cancelSession: ((id: ID) => ({ ids: [id], what: "ยกเลิกคาบ" })) as Tracker,
  restoreSession: ((id: ID) => ({ ids: [id], what: "กู้คืนคาบที่ยกเลิก" })) as Tracker,
  setSessionNote: ((id: ID) => ({ ids: [id], what: "แก้โน้ตนักเรียน" })) as Tracker,
  setSeat: ((scope: "session" | "class", id: ID) => ({ ids: scope === "session" ? [id] : [`class:${id}`], what: "เปลี่ยนเวลาเรียนของนักเรียน" })) as Tracker,
  teacherLeave: ((id: ID) => ({ ids: [id], what: "ครูลา" })) as Tracker,
  undoTeacherLeave: ((id: ID) => ({ ids: [id], what: "ครูกลับมาสอน" })) as Tracker,
  markLeave: ((id: ID) => ({ ids: [id], what: "บันทึกการลา" })) as Tracker,
  mark: ((id: ID) => ({ ids: [id], what: "เช็คชื่อ" })) as Tracker,
  clearMark: ((id: ID) => ({ ids: [id], what: "ล้างการเช็คชื่อ" })) as Tracker,
  removeStudentFromSession: ((id: ID) => ({ ids: [id], what: "เอานักเรียนออก" })) as Tracker,
  rescheduleStudent: ((from: ID, _sid: ID, to: ID) => ({ ids: [from, to], what: "ย้ายวันเรียนของนักเรียน" })) as Tracker,
  undoReschedule: ((from: ID) => ({ ids: [from], what: "ยกเลิกการย้ายวัน" })) as Tracker,
  moveStudent: ((from: ID, _sid: ID, to: ID) => ({ ids: [from, to], what: "ย้ายนักเรียน" })) as Tracker,
  mergeSessions: ((keep: ID, drop: ID) => ({ ids: [keep, drop], what: "รวมคาบ (แก้คาบชน)" })) as Tracker,
}

function touchSessions(refs: ID[], what: string) {
  const s = useStore.getState()
  const at = s.now()
  const today = toDateStr(at)
  const ids = new Set(refs.flatMap((r) => {
    if (!r.startsWith("class:")) return [r]
    const classId = r.slice(6) // a standing change on a class shows on its next session
    const next = s.sessions.filter((x) => x.classId === classId && !x.cancelled && x.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
    return next ? [next.id] : []
  }))
  if (!ids.size) return
  const me = s.staff.find((x) => x.id === s.userId)
  const notes = s.sessions.filter((x) => ids.has(x.id)).flatMap((x) => {
    const to = Sch.teachersOf(x).filter((t) => t !== s.userId)
    return to.length ? [Notif.notify({ id: uid("no"), at, kind: "info", title: `มีการเปลี่ยนแปลงในคาบ ${x.subject} ${fmtDate(x.date)} ${x.start}`, body: `${what} · โดย ${me?.nickname ?? "?"}`, fromId: s.userId, audience: { staffIds: to } })] : []
  })
  useStore.setState({
    sessions: s.sessions.map((x) => (ids.has(x.id) ? { ...x, changed: { at: at.toISOString(), by: s.userId, what } } : x)),
    notifications: [...notes, ...s.notifications],
  })
}

{
  const st = useStore.getState()
  const wrapped: Partial<Store> = {}
  for (const [name, track] of Object.entries(TRACKED) as [keyof Store, Tracker][]) {
    const original = st[name] as unknown as (...a: unknown[]) => Result<unknown>
    ;(wrapped as Record<string, unknown>)[name] = (...args: unknown[]) => {
      const r = original(...args)
      if (r.ok) { const t = (track as (...a: unknown[]) => { ids: ID[]; what: string })(...args); touchSessions(t.ids, t.what) }
      return r
    }
  }
  useStore.setState(wrapped)
}

/** Did someone else change this session since this teacher last opened it? (only its own teachers see the dot) */
export function unseenChange(s: Session, userId: ID): boolean {
  if (!s.changed || s.changed.by === userId || !Sch.teachersOf(s).includes(userId)) return false
  const seen = s.seenBy?.[userId]
  return !seen || seen < s.changed.at
}

/** Convenience: current user */
export const useMe = () => useStore((s) => s.me())
