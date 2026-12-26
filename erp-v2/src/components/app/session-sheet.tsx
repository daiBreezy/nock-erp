"use client"

import { personThumb } from "@/components/app/photo-cell"
import { ChoiceMark, OptionCard } from "@/components/app/option-card"
import { PanelHeader } from "@/components/app/form-shell"
import { ResponsiveSheetContent } from "@/components/ui/bottom-sheet"
import { tx, nm, sj } from "@/lib/i18n"
import { SeatHours } from "@/components/app/seat-hours"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { staffAt, subjectsAt } from "@/domain/rules/permissions"
import { useRouter } from "next/navigation"
import { IssueLine } from "@/components/app/class-dialog"
import { familyDisplay } from "@/domain/rules/people"
import { ForceApprove } from "./force-approve"
import { Tabs, Segmented, RangeStepper } from "./page-layout"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangleIcon, BanIcon, CalendarClockIcon, CheckIcon, ClockFadingIcon, EllipsisVerticalIcon, FlameIcon,
  GraduationCapIcon, LogOutIcon, PencilIcon, SendIcon, StarIcon, Trash2Icon, UserMinusIcon, UserPlusIcon, UsersRoundIcon, XIcon,
  RotateCcwIcon, CheckCircle2Icon,
  CalendarDaysIcon, Clock3Icon, DoorOpenIcon, UserIcon, UsersIcon, HistoryIcon, BusIcon, ChevronDownIcon, LinkIcon, UnlinkIcon, NotebookPenIcon, BookOpenIcon } from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Sheet } from "@/components/ui/sheet"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CountStepper, LongLeaveFields, SessionPickList, type LeaveRun } from "@/components/app/leave-dialog"
import { BusAddOns } from "@/components/billing/bus-addons"
import { branchHasBus } from "@/domain/rules/settings"
import { addDays, endTime, fmtDate, fmtDateTime, TH_DAYS_FULL, toDateStr } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import { isEffectivelyPresent } from "@/domain/rules/attendance"
import * as Seats from "@/domain/rules/seats"
import { CalendarNotes } from "@/components/calendar/calendar-notes-ui"
import { LeaveReasonPicker } from "@/components/app/leave-reason"
import { shortCourse } from "@/domain/rules/course"
import * as Les from "@/domain/rules/lessons"
import type { SummaryLesson } from "@/store/store"
import { CatalogCombo, CatalogManager } from "./lesson-picker"
import { assessmentIn, FORM_TYPE_LABEL, isAssessmentSession } from "@/domain/rules/forms"
import { can } from "@/domain/rules/permissions"
import { canChangeTeachers, canMoveToClass, canUndoClassMove, canRescheduleStudent, findConflicts, hasEnded, mondayOf, movesOf, MOVE_UNDO_ACTION, RESCHEDULE_WEEKS, sessionState, subjectsOf, classCapacity, workState, WORK_LABEL, branchUsesSummary, branchLocksRescheduleWeek, closesBranch, introducedConflicts, isHoliday, slotProblem, studentClashes } from "@/domain/rules/scheduling"
import * as Sum from "@/domain/rules/summaries"
import { SUMMARY_STATUS_LABEL } from "@/domain/rules/summaries"
import type { DateStr, ID, LessonSummary, Seat, Session, Student } from "@/domain/types"
import { creditCourseOn, creditDue } from "@/domain/rules/credit"
import { CreditTag } from "@/components/app/credit-tag"
import { CreditCourseDialog } from "@/components/billing/credit-course-dialog"
import { report } from "@/lib/feedback"
import { useBranch, useEntitlements, useLookup, useNow, useToday } from "@/lib/hooks"
import { StartDatePicker } from "@/components/app/start-date-picker"
import { useSidePanel } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import { WORK_ICON, WORK_ICON_TONE, workDetail } from "@/components/app/work-state"
import { KIND_ICON, kindOf, KindChip } from "@/components/calendar/session-meta"
import { subjectColor } from "@/components/app/subject-color"
import { useStore } from "@/store/store"
import { AssessmentNote } from "./assessment-note"
import { GradeChips } from "./grade-chips"
import { Pill, SessionStateBadge } from "./badges"
import { ClassSheet } from "./class-sheet"
import { NativeSelect } from "./native-select"
import { StudentSearch } from "./student-search"
import { ConflictResolver } from "./conflict-resolver"
import { useConflictFix } from "@/store/conflict-fix"
import { StudentPanelContent } from "./student-sheet"
import { avatarTone, gradeTone, initial } from "./subject-color"
import { TeacherPicker } from "./teacher-picker"
import { type MoveScope } from "@/domain/rules/scheduling"
import { InfoTip, TipFacts } from "./info-tip"
import { Empty } from "@/components/app/empty"
import { PeriodNote } from "@/components/app/period-note"

/** 1–5 understanding (owner 2026-10-14) */
const LEVEL_LABEL = Sum.LEVEL_LABEL

type SessionAction = "add" | "class" | "edit" | "leave" | "cancel" | "delete"
/** the class actions — the panel's ⋮ and the right-click menu on a class card show the same list */
function SessionMenuItems({ s, hasClass, locked, canManage, on }: { s: Session; hasClass: boolean; locked: boolean; canManage: boolean; on: (a: SessionAction) => void }) {
  return (
    <>
    <DropdownMenuItem disabled={locked} onClick={() => on("add")}><UserPlusIcon /> เพิ่มนักเรียน</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem disabled={locked} onClick={() => on(hasClass && canManage ? "class" : "edit")}><PencilIcon /> {hasClass && canManage ? "แก้คลาส" : "แก้คาบนี้"}</DropdownMenuItem>
    {canManage && <DropdownMenuItem disabled={locked || s.cancelled} onClick={() => on("edit")}><LogOutIcon /> เลื่อนคาบ (Postpone)</DropdownMenuItem>}
    {canManage && (
      <DropdownMenuItem disabled={locked || !s.teacherId} onClick={() => on("leave")}>
        <UserMinusIcon /><span className="flex flex-col"><span>ครูลา</span><span className="text-xs text-muted-foreground">มีครูสอนแทน หรือยกเลิกคาบ</span></span>
      </DropdownMenuItem>
    )}
    {canManage && <><DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" disabled={locked} onClick={() => on("cancel")}>
        <BanIcon /><span className="flex flex-col"><span>ยกเลิกคาบนี้ (Cancel class)</span><span className="text-xs text-muted-foreground">นักเรียนไม่มา / ติดต่อไม่ได้</span></span>
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onClick={() => on("delete")}><Trash2Icon /> ลบ</DropdownMenuItem></>}
    </>
  )
}

/** right-click on a class card: the panel's menu where the pointer is, without opening the panel */
export function SessionContextMenu({ id, x, y, onClose }: { id: ID; x: number; y: number; onClose: () => void }) {
  const s = useStore((st) => st.sessions.find((v) => v.id === id))
  const klass = useStore((st) => st.classes.find((c) => c.id === s?.classId))
  const summaries = useStore((st) => st.summaries)
  const me = useStore((st) => st.me())
  const [action, setAction] = useState<SessionAction | null>(null)
  const chosen = useRef(false)
  if (!s) return null
  const locked = Sum.sessionLocked(s.id, summaries)
  return (
    <>
      {!action && (
        <DropdownMenu open onOpenChange={(o) => { if (!o && !chosen.current) onClose() }}>
          <DropdownMenuTrigger render={<span aria-hidden className="pointer-events-none fixed size-px" style={{ left: x, top: y }} />} nativeButton={false} />
          <DropdownMenuContent align="start" className="w-60">
            <SessionMenuItems s={s} hasClass={!!klass} locked={locked} canManage={can(me, "session.manage")} on={(a) => { chosen.current = true; setAction(a) }} />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {action === "add" && <AddStudentDialog id={s.id} onClose={onClose} />}
      {action === "edit" && <EditSessionDialog id={s.id} onClose={onClose} />}
      {action === "leave" && <TeacherLeaveDialog s={s} onClose={onClose} />}
      {action === "cancel" && <CancelSessionDialog s={s} onClose={onClose} onDone={onClose} />}
      {action === "delete" && <DeleteDialog s={s} canCancel={!locked} onClose={onClose} onDone={onClose} />}
      {action === "class" && klass && <ClassSheet startEditing id={klass.id} onClose={onClose} />}
    </>
  )
}

/** Session dialog (owner design 2026-09-29): student list with ✓/✗, per-student ⋮ (Re-schedule · Leave · Remove),
 *  summary right under each present student, multi-select to submit/approve, class ⋮ (Edit · Postpone · Delete). */
export function SessionSheet({ sessionId, onClose }: { sessionId: ID | null; onClose: () => void }) {
  // phones: slide up from the bottom, near full-height — thumb-reachable, keeps the list behind (owner 2026-11-02).
  // desktop: the usual right-hand panel.
  const sidePanel = useSidePanel()
  // owner 2026-11-20: a student opens IN this same panel (Back returns to the session) — no second sheet on top. The session's own body stays mounted
  // (just hidden) while the student shows, so a half-written summary is never lost.
  // (remembered WITH its session, so closing the session forgets it — no effect needed)
  const [view, setView] = useState<{ sessionId: ID | null; studentId: ID } | null>(null)
  const studentView = view && view.sessionId === sessionId ? view.studentId : null
  const setStudentView = (studentId: ID | null) => setView(studentId ? { sessionId, studentId } : null)
  return (
    <Sheet open={!!sessionId} onOpenChange={(o) => !o && onClose()}>
      <ResponsiveSheetContent sidePanel={sidePanel} bottomHeight="92dvh" rightClassName="data-[side=right]:sm:max-w-2xl">
        {sessionId && (
          <>
            <div className={studentView ? "hidden" : "contents"}><Body id={sessionId} onClose={onClose} onOpenStudent={setStudentView} /></div>
            {studentView && <StudentPanelContent studentId={studentView} onClose={() => setStudentView(null)} back={{ label: "คาบเรียน", onBack: () => setStudentView(null) }} />}
          </>
        )}
      </ResponsiveSheetContent>
    </Sheet>
  )
}

function Body({ id, onClose, onOpenStudent }: { id: ID; onClose: () => void; onOpenStudent: (id: ID) => void }) {
  // opening (then closing) the session clears this person's red dot on the teacher board
  const markSeen = useStore((st) => st.markSessionSeen)
  useEffect(() => () => markSeen(id), [id, markSeen])
  const s = useStore((st) => st.sessions.find((x) => x.id === id))
  const klass = useStore((st) => st.classes.find((c) => c.id === s?.classId))
  const allSessions = useStore((st) => st.sessions)
  const staff = useStore((st) => st.staff)
  const attendance = useStore((st) => st.attendance)
  const leaves = useStore((st) => st.leaves)
  const summaries = useStore((st) => st.summaries)
  const me = useStore((st) => st.me())
  const save = useStore((st) => st.saveSummary)
  const approve = useStore((st) => st.approveSummary)
  const sendSummary = useStore((st) => st.sendSummary)
  const now = useNow(10_000)
  const branch = useBranch()
  const L = useLookup()
  const [tab, setTab] = useState<"students" | "info">("students")
  const [resolving, setResolving] = useState(false)
  // owner 2026-12-21: desktop + calendar page → the fixer floats over the calendar instead of a dialog
  const docked = useConflictFix((st) => st.docked)
  const wide = useSidePanel()
  const dockFix = docked && wide
  const openFix = useConflictFix((st) => st.open)
  const [adding, setAdding] = useState(false)
  const [teachersOpen, setTeachersOpen] = useState(false)
  const [postponing, setPostponing] = useState(false)
  const [teacherLeave, setTeacherLeave] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const assessments = useStore((st) => st.assessments)
  const [editingClass, setEditingClass] = useState(false)
  const [drafts, setDrafts] = useState<Record<ID, string>>({})
  const [picked, setPicked] = useState<Set<ID>>(new Set())
  const [capHidden, setCapHidden] = useState(false)
  const undoTeacherLeave = useStore((st) => st.undoTeacherLeave)
  const restoreSession = useStore((st) => st.restoreSession)

  const conflicts = useMemo(() => (s ? findConflicts(allSessions.filter((x) => x.date === s.date), branch, staff).filter((c) => c.sessionIds.includes(s.id)) : []), [allSessions, s, branch, staff])
  if (!s) return null
  const state = sessionState(s, now)
  // owner 2026-11-02: no time lock — the session locks only once a summary has reached parents
  const locked = Sum.sessionLocked(s.id, summaries)
  const teacher = L.teacher(s.teacherId)
  const canManage = can(me, "session.manage")
  const mine = s.teacherId === me.id || s.coTeacherIds.includes(me.id)
  // teachers can open every session (owner 2026-09-26) but only work on their own
  const viewOnly = !canManage && !mine
  const cap = classCapacity(klass)

  // summaries: text lives here so several students can be submitted in one go
  const present = s.studentIds.filter((sid) => isEffectivelyPresent(s, sid, attendance, leaves))
  const summaryOf = (sid: ID) => summaries.find((x) => x.sessionId === s.id && x.studentId === sid)
  const textOf = (sid: ID) => drafts[sid] ?? summaryOf(sid)?.text ?? ""
  const submittable = present.filter((sid) => { const st = summaryOf(sid)?.status; return !viewOnly && hasEnded(s, now) && (!st || st === "draft" || st === "changes_requested") && textOf(sid).trim() })
  const approvable = present.filter((sid) => { const x = summaryOf(sid); return x?.status === "submitted" && Sum.canApprove(x, me).ok })
  // owner 2026-11-13: every present student whose summary is not closed yet can be ticked (a dash only for those who can't:
  // absent / on leave / already sent). The two bulk buttons count — and enable on — the ones that can act right now.
  // Test/Trial session: no lesson summary → no bulk-summary bar
  const assessmentOnly = isAssessmentSession(s.id, s.studentIds, assessments)
  const selectable = present.filter((sid) => !viewOnly && !assessmentOnly && branchUsesSummary(s.branchId) && summaryOf(sid)?.status !== "sent")
  const sel = [...picked].filter((x) => selectable.includes(x))
  const toggle = (sid: ID) => setPicked((p) => { const n = new Set(p); if (n.has(sid)) n.delete(sid); else n.add(sid); return n })
  // owner 2026-11-13: nothing ticked = the button works on everyone it can (a written summary shouldn't need a tick first);
  // anyone ticked = only those. The count on the button says exactly how many.
  const targets = (can: ID[]) => (sel.length ? sel : selectable).filter((x) => can.includes(x))
  const toSubmit = targets(submittable)
  const toApprove = targets(approvable)
  // owner 2026-11-20: once approved, several students can go to the parents — or be kept as History only — in one go, like submit / approve
  const sendable = can(me, "summary.approve") ? present.filter((sid) => summaryOf(sid)?.status === "approved") : []
  const toSend = targets(sendable)
  const sendMany = () => {
    const ids = toSend
    const results = ids.map((sid) => sendSummary(summaryOf(sid)!.id))
    const fails = results.filter((r) => !r.ok)
    const noLine = results.filter((r) => r.ok && !r.value.delivered).length
    report(fails.length ? fails[0] : { ok: true, value: undefined }, noLine ? tx("ส่งสรุป {0} คนแล้ว — {1} คนยังไม่ผูก LINE เก็บไว้ในแอปผู้ปกครองและ History", [ids.length, noLine]) : tx("ส่งสรุปถึงผู้ปกครอง {0} คนแล้ว", [ids.length - fails.length]))
    setPicked(new Set())
  }
  const submitMany = () => {
    const ids = toSubmit
    const fails = ids.map((sid) => save(s.id, sid, textOf(sid), true)).filter((r) => !r.ok)
    report(fails.length ? fails[0] : { ok: true, value: undefined }, `ส่งอนุมัติสรุป ${ids.length} คนแล้ว`)
    setPicked(new Set())
  }
  const approveMany = () => {
    const ids = toApprove
    const fails = ids.map((sid) => approve(summaryOf(sid)!.id)).filter((r) => !r.ok)
    report(fails.length ? fails[0] : { ok: true, value: undefined }, `อนุมัติสรุป ${ids.length} คนแล้ว`)
    setPicked(new Set())
  }

  return (
    <>
      <PanelHeader leading={<GraduationCapIcon className="hidden size-5 shrink-0 sm:block" />}
        title={nm(klass?.name ?? `${subjectsOf(s).join(" + ")} (คาบเดี่ยว)`)} description={<>{s.start}–{endTime(s.start, s.minutes)} · {fmtDate(s.date, { weekday: true, year: true })}</>}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"><DoorOpenIcon className="size-3" />{L.room(s.roomId)}</span>
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", teacher.missing ? "bg-warning-soft text-warning-ink" : "bg-muted text-muted-foreground")}><StarIcon className="size-3" />{teacher.label}</span>
              {s.coTeacherIds.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">ผู้ช่วย {s.coTeacherIds.map((t) => L.teacher(t).label).join(", ")}</span>}
              <GradeChips max={8} grades={s.studentIds.map((sid) => L.student(sid)?.grade ?? "")} planned={klass?.grades} />
              <SessionStateBadge state={state} />
              <KindChip s={s} klass={klass} />
              {/* owner 2026-11-04: a full / over-capacity class shows it right in the header (detail is in the body note) */}
              {s.studentIds.length >= cap && <Pill tone={s.studentIds.length > cap ? "red" : "amber"}>เต็ม</Pill>}
              {s.customized && s.classId && <Pill>แก้เฉพาะคาบนี้</Pill>}
            </div>
        {s.cancelled && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-danger">
            <span>ยกเลิกแล้ว: {s.cancelReason}</span>
            {/* owner 2026-12-21: a cancelled session can be taken back */}
            {canManage && !s.teacherLeave && !locked && (
              <Button variant="outline" onClick={() => report(restoreSession(s.id), "กู้คืนคาบแล้ว")}><RotateCcwIcon /> กู้คืนคาบ</Button>
            )}
          </p>
        )}
        {s.teacherLeave && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-warning-ink">
            <span>{L.teacher(s.teacherLeave.teacherId).label}ลา ({s.teacherLeave.reason}){s.teacherLeave.substituteId ? ` · ${L.teacher(s.teacherLeave.substituteId).label} สอนแทน` : " · เลื่อนวันจบคอร์สให้นักเรียนแล้ว"}</span>
            {/* owner 2026-10-12: a teacher leave can be taken back while the class hasn't closed */}
            {canManage && state !== "closed" && (
              <Button variant="outline" onClick={() => report(undoTeacherLeave(s.id), `${L.teacher(s.teacherLeave!.teacherId).label} กลับมาสอนแล้ว`)}><RotateCcwIcon /> ยกเลิกการลา</Button>
            )}
          </p>
        )}
        {/* real tabs — an underline bar hugging its labels (owner 2026-11-04: no full-width stretch) */}
        <div className="-mb-3 mt-2 flex gap-1">
          {([["students", `รายชื่อนักเรียน (${s.studentIds.length})`], ["info", "ข้อมูลคาบ"]] as const).map(([k, label]) => (
            <Button variant="ghost" size="inline" key={k} type="button" onClick={() => setTab(k)}
              className={cn("rounded-none border-x-0 border-t-0 border-b-2 px-3 pb-2.5 pt-1 text-sm transition hover:bg-transparent", tab === k ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</Button>
          ))}
        </div>
      </PanelHeader>

      {/* owner 2026-11-13: padding lives on this INNER wrapper, not the scrolling box itself — a sticky child's `top`
          offset is measured against the scroll container's own padding edge, so keeping that box padding-free is what
          lets `top-0` land flush against the real viewport edge, no matter what (conflict alerts, locked notices, …)
          happens to render before it. No more margin/top-offset tricks to cancel a padding that isn't there. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="space-y-3 px-4 py-4 sm:px-5">
        {/* a clash is the first thing you see when you open the session (owner 2026-10-01) — past ones aren't shown */}
        {conflicts.length > 0 && state === "upcoming" && (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>คาบนี้ชนกับคาบอื่น</AlertTitle>
            <AlertDescription className="space-y-2">
              <div>{[...new Set(conflicts.map((c) => c.message))].join(" · ")}</div>
              {canManage && <Button variant="destructive" onClick={() => (dockFix ? (openFix([s.id]), onClose()) : setResolving(true))}>แก้ปัญหา</Button>}
            </AlertDescription>
          </Alert>
        )}
        {resolving && <ConflictResolver sessionIds={[s.id]} onClose={() => setResolving(false)} />}
        {tab === "students" ? (
          <>
            {s.studentIds.length > cap && !capHidden && (
              <div className="flex items-center gap-2 rounded-2xl bg-warning-soft/60 px-3 py-2.5 text-sm text-warning-ink">
                <AlertTriangleIcon className="size-4 shrink-0" /> ไม่ควรเกิน {cap} คน/คลาส (ตอนนี้ {s.studentIds.length} คน)
                <Button variant="ghost" size="icon-xs" type="button" className="ml-auto" aria-label="ปิด" onClick={() => setCapHidden(true)}><XIcon /></Button>
              </div>
            )}
            {viewOnly && <p className="text-xs text-muted-foreground">ดูอย่างเดียว — ไม่ใช่คาบที่คุณสอน</p>}
            {locked && <p className="text-xs text-warning">ส่งสรุปถึงผู้ปกครองแล้ว — คาบนี้ถูกล็อก แก้ไขไม่ได้</p>}
            {/* owner 2026-11-20: ONE sticky bar (there were three stacked: a hint line, "select many", "save the default มา") — the left says what is
                going on, the right holds the one thing to do: ticked → send / approve those summaries · else unsaved default มา → save the check-in.
                The "not time yet" hint became the ⓘ. */}
            {selectable.length > 0 && (
              <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-2 border-b bg-background px-4 py-3 text-sm sm:-mx-5 sm:px-5">
                <Checkbox checked={sel.length === selectable.length} onCheckedChange={(v) => setPicked(v ? new Set(selectable) : new Set())} />
                <span className="text-muted-foreground">{sel.length ? `เลือก ${sel.length} คน` : "เลือกสรุปหลายคนพร้อมกัน"}</span>
                {state === "upcoming" && <InfoTip text="ยังไม่ถึงเวลาเรียน — เช็คชื่อ เขียนสรุป ลา หรือย้ายคาบ เตรียมไว้ล่วงหน้าได้เลย" />}
                <span className="ml-auto flex gap-1.5">
                  <Button variant="outline" disabled={toSubmit.length === 0} onClick={submitMany}><SendIcon /> ส่งอนุมัติ ({toSubmit.length})</Button>
                  <Button variant="outline" disabled={toApprove.length === 0} onClick={approveMany}><CheckIcon /> อนุมัติ ({toApprove.length})</Button>
                  {/* shown only when some summary is already approved — "ส่งผู้ปกครอง" is the one filled button, as on each student's own card */}
                  {sendable.length > 0 && <Button disabled={toSend.length === 0} onClick={sendMany}><SendIcon /> ส่งผู้ปกครอง ({toSend.length})</Button>}
                </span>
              </div>
            )}
            {s.studentIds.length === 0 && !s.rescheduledOut?.length && <Empty>ยังไม่มีนักเรียนในคาบนี้</Empty>}
            <ul className="divide-y *:py-4">
              {s.studentIds.map((sid) => (
                <StudentRow key={sid} s={s} sid={sid} viewOnly={viewOnly} canManage={canManage} mine={mine} onOpenStudent={onOpenStudent}
                  text={textOf(sid)} setText={(t) => setDrafts((d) => ({ ...d, [sid]: t }))}
                  selectable={selectable.includes(sid)} showCheck={selectable.length > 0} picked={picked.has(sid)} onPick={() => toggle(sid)} />
              ))}
              {s.rescheduledOut?.map((m) => (
                <StudentRow key={m.studentId} s={s} sid={m.studentId} viewOnly={viewOnly} canManage={canManage} mine={mine} onOpenStudent={onOpenStudent} movedTo={m.toSessionId}
                  text="" setText={() => {}} selectable={false} showCheck={selectable.length > 0} picked={false} onPick={() => {}} />
              ))}
            </ul>
          </>
        ) : (
          <div className="space-y-4">
            <section className="rounded-2xl border p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">ครูผู้สอน</h3>
                {canManage && canChangeTeachers(s, now).ok && (
                  <Button variant={s.teacherId ? "outline" : "default"} onClick={() => setTeachersOpen(true)}><UsersRoundIcon /> {s.teacherId ? "เปลี่ยน / เพิ่มครู" : "ตั้งครู"}</Button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {s.teacherId && <Pill tone="blue"><StarIcon className="size-3 fill-current" /> {L.teacher(s.teacherId).label} · ครูหลัก</Pill>}
                {s.coTeacherIds.map((t) => <Pill key={t}>{L.teacher(t).label} · ผู้ช่วย</Pill>)}
              </div>
            </section>
            {/* owner 2026-10-15: each line with the icon the calendar card uses for it — learn the icons here */}
            {(() => {
              const w = workState(s, now, attendance, summaries)
              const WIcon = WORK_ICON[w.state]
              const kind = kindOf(s, klass)
              const K = kind ? KIND_ICON[kind] : null
              const Row = ({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) => (
                <><dt className="flex items-center gap-2 text-muted-foreground"><span className="grid size-5 shrink-0 place-items-center">{icon}</span>{label}</dt><dd className="min-w-0">{children}</dd></>
              )
              return (
                <dl className="grid grid-cols-[8.5rem_1fr] items-center gap-y-2 rounded-2xl border p-3 text-sm">
                  <Row icon={<WIcon className={cn("size-4", WORK_ICON_TONE[w.state])} />} label="สถานะ">{WORK_LABEL[w.state]}{workDetail(w, s.studentIds.length) && <span className="text-muted-foreground"> · {workDetail(w, s.studentIds.length)}</span>}</Row>
                  {K && <Row icon={<span className={cn("grid size-5 place-items-center rounded-full", K.tone)}><K.icon className="size-3" /></span>} label="ประเภท">{K.label}</Row>}
                  <Row icon={<CalendarDaysIcon className="size-4" />} label="วันที่">{fmtDate(s.date, { weekday: true, year: true })}</Row>
                  <Row icon={<Clock3Icon className="size-4" />} label="เวลา">{s.start}–{endTime(s.start, s.minutes)} ({s.minutes} นาที)</Row>
                  <Row icon={<DoorOpenIcon className="size-4" />} label="ห้อง">{L.room(s.roomId)}</Row>
                  <Row icon={<span className={cn("size-2.5 rounded-full", subjectColor(s.subject).bar)} />} label="วิชา">{subjectsOf(s).join(" + ")}</Row>
                  {klass && <Row icon={klass.type === "single" ? <UserIcon className="size-4" /> : <UsersIcon className="size-4" />} label="คลาส">{nm(klass.name)} · {klass.type === "single" ? "เดี่ยว" : "กลุ่ม"} · {klass.grades.join(", ")}</Row>}
                  <Row icon={<UsersRoundIcon className="size-4" />} label="นักเรียน">{s.studentIds.length}/{cap} คน</Row>
                </dl>
              )
            })()}
            <p className="text-2xs text-muted-foreground">รหัสคาบ {s.id}</p>
          </div>
        )}
      </div>
      </div>

      <div className="flex items-center gap-2 border-t px-5 py-3">
        {/* owner 2026-11-04: a teacher can manage their own session (edit / add / remove) — the admin is notified */}
        {(canManage || mine) && !s.cancelled && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon-s" variant="outline" aria-label="จัดการคลาส" />}><EllipsisVerticalIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <SessionMenuItems s={s} hasClass={!!klass} locked={locked} canManage={canManage} on={(x) => (x === "add" ? setAdding : x === "class" ? setEditingClass : x === "edit" ? setPostponing : x === "leave" ? setTeacherLeave : x === "cancel" ? setCancelling : setDeleting)(true)} />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <span className="ml-auto" />
      </div>

      {postponing && <EditSessionDialog id={s.id} onClose={() => setPostponing(false)} />}
      {teacherLeave && <TeacherLeaveDialog s={s} onClose={() => setTeacherLeave(false)} />}
      {teachersOpen && <TeachersDialog id={s.id} onClose={() => setTeachersOpen(false)} />}
      {adding && <AddStudentDialog id={s.id} onClose={() => setAdding(false)} />}
      {cancelling && <CancelSessionDialog s={s} onClose={() => setCancelling(false)} onDone={onClose} />}
      {deleting && <DeleteDialog s={s} canCancel={!locked} onClose={() => setDeleting(false)} onDone={onClose} />}
      <ClassSheet key={editingClass ? "edit" : "closed"} startEditing id={editingClass && klass ? klass.id : null} onClose={() => setEditingClass(false)} />
    </>
  )
}

/** One student: avatar · name/family · New · grade · package progress · ✓ ✗ · ⋮ — and the summary right under when "มา" */
function StudentRow({ s, sid, viewOnly, canManage, mine, onOpenStudent, text, setText, selectable, showCheck, picked, onPick, movedTo }: {
  s: Session; sid: ID; viewOnly: boolean; canManage: boolean; mine: boolean; onOpenStudent: (id: ID) => void
  text: string; setText: (t: string) => void; selectable: boolean
  /** the list has a bulk bar: rows that can't be picked (on leave, nothing to submit) still show a disabled box, so the columns line up */
  showCheck: boolean; picked: boolean; onPick: () => void
  /** owner 2026-11-13: this student moved to another session — same row as everyone, rail greyed out, a framed note below */
  movedTo?: ID
}) {
  const allSessions = useStore((st) => st.sessions)
  const attendance = useStore((st) => st.attendance)
  const summaries = useStore((st) => st.summaries)
  const [invoice, setInvoice] = useState<"new" | null>(null)
  // owner 2026-10-14: everyone may move a student (a teacher in their own sessions) — every move is logged
  const canMove = useStore((st) => can(st.me(), "student.move")) && !viewOnly && (canManage || mine)
  // a permanent move into this class (owner 2026-10-14) — can be taken back until the new class has been taught
  const classMove = useStore((st) => (st.classMoves ?? []).findLast((m) => m.studentId === sid && !m.undoneAt && m.toClassId === s.classId && m.joinedSessionIds.includes(s.id)))
  const undoClassMove = useStore((st) => st.undoClassMove)
  const rawEnts = useStore((st) => st.entitlements)
  const leaves = useStore((st) => st.leaves)
  const classes = useStore((st) => st.classes)
  const holidays = useStore((st) => st.holidays)
  const courses = useStore((st) => st.courses)
  const assessments = useStore((st) => st.assessments)
  const me = useStore((st) => st.me())
  const entitlements = useEntitlements()
  const now = useNow(10_000)
  const L = useLookup()
  const [open, setOpen] = useState<"reschedule" | "remove" | "seat" | "leave" | null>(null)
  const [otherSession, setOtherSession] = useState<ID | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const sidePanel = useSidePanel()

  const stu = L.student(sid)
  // owner Row 48 (2026-10-28): every past lesson summary for this student, so the teacher can follow what was taught
  const today = toDateStr(now)
  const pastSummaries = summaries
    .filter((x) => x.studentId === sid && x.sessionId !== s.id && x.text?.trim())
    .map((x) => ({ x, se: allSessions.find((y) => y.id === x.sessionId) }))
    .filter((r): r is { x: LessonSummary; se: Session } => !!r.se && r.se.date <= today)
    .sort((a, b) => (b.se.date + b.se.start).localeCompare(a.se.date + a.se.start))
  const a = attendance.find((x) => x.sessionId === s.id && x.studentId === sid)
  const ent = Att.coveringEntitlement(sid, s, entitlements)
  const asm = assessmentIn(s.id, sid, assessments)
  // Test/Trial: only มา (no leave), ⋮ = profile + re-schedule + remove, no lesson summary
  const isTest = !!asm
  const onLongLeave = Att.activeLeave(sid, s.date, leaves)
  // owner 2026-11-02: the whole session locks once any summary has been sent to parents
  const locked = Sum.sessionLocked(s.id, summaries)
  const canMarkHere = can(me, "attendance.mark") && (canManage || mine) && !locked
  const byId = new Map(allSessions.map((x) => [x.id, x]))
  // first class ever for this student → "ใหม่"
  const isNew = !attendance.some((x) => x.studentId === sid && (byId.get(x.sessionId)?.date ?? "") < s.date)
  const movedFrom = s.rescheduledIn?.includes(sid) ? allSessions.find((x) => x.rescheduledOut?.some((m) => m.studentId === sid && m.toSessionId === s.id)) : undefined

  // package progress: sessions = used/bought · month/week = this class's place in the paid window
  const progress = (() => {
    if (!ent) return null
    if (ent.kind === "sessions") { const b = Att.balance(ent, allSessions, attendance, classes); return { n: b.used, of: b.total } }
    const inPkg = allSessions.filter((x) => !x.cancelled && x.studentIds.includes(sid) && Att.packageCovers(ent, x))
    return { n: inPkg.filter((x) => x.date <= s.date).length, of: inPkg.length }
  })()

  // leave: quota used? which day does the package end now?
  const raw = rawEnts.find((e) => e.id === ent?.id)
  const ctx = { sessions: allSessions, attendance, classes, holidays }
  const ledger = raw ? Att.leaveLedger({ ...raw, to: Att.effectiveTo(raw, leaves) }, ctx, leaves) : []
  const quota = raw ? Att.leaveQuota(raw) : 0
  const unlimitedLeave = raw ? Att.leaveUnlimited(raw, classes) : false
  const thisLeave = ledger.find((l) => l.sessionId === s.id)
  const usedQuota = ledger.filter((l) => l.quota).length

  // owner 2026-12-02: a student studying before paying (CC) carries the badge + days to / past the invoice Due date, so the teacher and Admin see who to chase
  const ccEnts = useStore((st) => st.entitlements).filter((e) => e.studentId === sid && e.credit && !e.invoiceId)
  const ccInvoices = useStore((st) => st.invoices)
  const ccToday = toDateStr(useNow(60_000))
  const csCount = useStore((st) => st.sessionCredits ?? []).filter((c) => c.studentId === sid && c.status === "open").length
  const ccWorst = ccEnts.length ? ccEnts.map((e) => creditDue(e, ccInvoices, ccToday)).sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999))[0] : null
  // the part of the class this student attends (1 of 2 hours) — this session, or every time
  const klass = classes.find((k) => k.id === s.classId)
  const seat = Seats.seatOf(s, sid, klass)
  const partial = Seats.isPartial(seat, s.minutes)
  // sub-content lines up under the name on desktop; on phones it runs full-width (no indent)
  const indent = showCheck ? "sm:pl-[5.25rem]" : "sm:pl-14"
  // owner 2026-11-26: everyone is มา unless set otherwise — no save step. Going back from ลา/ขาด changes the quota and the
  // package end, so it asks first (ลา → the same leave dialog, which shows the effect and has "ยกเลิกการลา")
  const here = !movedTo && Att.isEffectivelyPresent(s, sid, attendance, leaves)

  return (
    <li className={cn("space-y-3", onLongLeave && "opacity-60")}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        {/* mt-3.5 centres the box on the 44px avatar */}
        {showCheck && <Checkbox className="mt-3.5" checked={selectable && picked} indeterminate={!selectable} disabled={!selectable} onCheckedChange={onPick} aria-label={`เลือก ${nm(stu?.nickname)}`} />}
        <span className="relative shrink-0">
          <span className={cn("grid size-11 place-items-center rounded-full bg-muted text-base font-semibold text-muted-foreground")}>{initial(stu?.nickname ?? "?")}</span>
          {movedFrom && <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-muted text-muted-foreground ring-2 ring-background" title="ย้ายมาจากคาบอื่น"><CalendarClockIcon className="size-3" /></span>}
        </span>
        <div className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <Button variant="link" size="inline" type="button" onClick={() => onOpenStudent(sid)} className="truncate text-left text-base font-semibold text-foreground hover:text-foreground">{nm(stu?.nickname)}</Button>
            {/* grade sits next to the name so the right side carries only the ⋮ (owner 2026-11-02) */}
            {stu?.grade && <span className={cn("shrink-0 rounded-full bg-muted px-1.5 py-px text-2xs font-semibold text-muted-foreground")}>{stu.grade}</span>}
            {csCount > 0 && <span className="inline-flex shrink-0 items-center gap-1"><CreditTag kind="cs" /><span className="text-xs tabular-nums text-muted-foreground">×{csCount}</span></span>}
            {ccWorst && <CreditTag className="shrink-0" hint={ccWorst.text} />}
            {isNew && <Pill className="shrink-0" title="เด็กใหม่ — คาบนี้เป็นคาบแรกที่มาเรียนกับเรา (ยังไม่เคยมีการเช็คชื่อมาก่อน) · ครูควรทำความรู้จัก/ประเมินระดับ"><FlameIcon className="size-3" /> ใหม่</Pill>}
            {onLongLeave && <Pill className="shrink-0" title={`${fmtDate(onLongLeave.from)} – ${fmtDate(onLongLeave.to, { year: true })} · ${onLongLeave.reason}`}>ลาพักยาว</Pill>}
            {/* tap to change which hours this student attends — works before attendance (parent called ahead) */}
            {/* default = the whole class (owner 2026-09-30); tap to set a part of it */}
            {(partial || (canManage && !locked && !s.cancelled)) && (
              <Button variant="ghost" size="inline" type="button" disabled={!canManage || locked || s.cancelled} onClick={() => setOpen("seat")}
                title={partial ? `เรียนเฉพาะ ${Seats.seatTime(s.start, seat)}${s.seats?.[sid] ? " (คาบนี้)" : " (ทุกคาบ)"} · กดเพื่อเปลี่ยน` : "กดเพื่อตั้งให้เรียนแค่บางชั่วโมง"}
                className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", partial ? "bg-muted text-foreground" : "border border-dashed text-muted-foreground hover:bg-muted")}>
                {Seats.seatLabel(seat, s.minutes)}
              </Button>
            )}
          </span>
          <p className="truncate text-xs text-muted-foreground">
            {asm ? `${FORM_TYPE_LABEL[asm.type]} (ไม่ใช้แพ็กเกจ)`
              : s.trial ? "ทดลองเรียน (ไม่ใช้แพ็กเกจ)"
              : !ent ? <span className="text-warning">ยังไม่ได้จ่ายค่าเรียน{can(me, "billing.manage") && <Button variant="link" size="inline" type="button" onClick={() => setInvoice("new")} className="ml-1">ออกใบแจ้งหนี้</Button>}{invoice && <InvoiceSheet id={invoice} defaultStudentId={sid} onClose={() => setInvoice(null)} />}</span>
              : (() => {
                const course = courses.find((c) => c.id === ent.courseId)
                return <span title={`${nm(course?.name ?? "")} · ถึง ${fmtDate(ent.to, { year: true })}${progress?.of ? ` · คาบที่ ${progress.n} จาก ${progress.of}` : ""}`}>
                  {course ? shortCourse(course) : "คอร์ส"} · ถึง {fmtDate(ent.to)}{progress && progress.of > 0 ? ` · คาบ ${progress.n}/${progress.of}` : ""}
                </span>
              })()}
          </p>
        </div>
        {/* owner 2026-11-26: no มา/ลา pill — everyone is มา by default; the status chip shows only who is NOT coming (tap = open the leave).
            ลา lives in ⋯ with the other actions. Summary opens its own panel. */}
        {a?.status === "leave" && !movedTo && (
          <Button variant="ghost" size="inline" type="button" disabled={!canMarkHere} onClick={() => setOpen("leave")} title="ลา — กดเพื่อแก้การลา / ยกเลิกการลา" className="shrink-0 self-start sm:mt-2.5">
            <Pill tone="amber">{a.noQuota ? "ลา*" : "ลา"}</Pill>
          </Button>
        )}
        {/* per-student ⋮ — teachers get it too (profile / re-schedule); managers also get seat + remove.
            44px trigger on phones so it's easy to tap (owner 2026-11-02) */}
        {!movedTo && (canManage || mine) && !locked && !s.cancelled ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon-s" variant="ghost" className="self-start" aria-label={`จัดการ ${nm(stu?.nickname)}`} />}><EllipsisVerticalIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {/* owner 2026-11-26: grouped — what happens to this class (ลา · ย้ายคาบ · เวลาเรียน) / who (โปรไฟล์ · ประวัติสรุป) / remove */}
              {/* owner 2026-11-20: ย้ายวัน and ย้ายคาบ were the same action — it lives only here, in ⋮ (also for a Test / Trial) */}
              {!isTest && canMarkHere && (
                <DropdownMenuItem onClick={() => setOpen("leave")}>
                  <BanIcon /><span className="flex flex-col"><span>{a?.status === "leave" ? "แก้การลา / ยกเลิกการลา" : "ลา"}</span><span className="text-xs text-muted-foreground">หักโควตา หรือ ลาพักยาว ไม่หักโควตา</span></span>
                </DropdownMenuItem>
              )}
              {canMove && (
                <DropdownMenuItem disabled={locked || !!a} onClick={() => setOpen("reschedule")}>
                  <CalendarClockIcon /><span className="flex flex-col"><span>ย้ายคาบ (Re-schedule)</span><span className="text-xs text-muted-foreground">ครั้งเดียว (สัปดาห์นี้ / หน้า) หรือถาวร</span></span>
                </DropdownMenuItem>
              )}
              {canManage && !isTest && (
                <DropdownMenuItem onClick={() => setOpen("seat")}>
                  <ClockFadingIcon /><span className="flex flex-col"><span>เวลาเรียน</span><span className="text-xs text-muted-foreground">{Seats.seatLabel(seat, s.minutes)}</span></span>
                </DropdownMenuItem>
              )}
              {((!isTest && canMarkHere) || canMove || (canManage && !isTest)) && <DropdownMenuSeparator />}
              <DropdownMenuItem onClick={() => onOpenStudent(sid)}><UserIcon /> เปิดโปรไฟล์นักเรียน</DropdownMenuItem>
              {!isTest && pastSummaries.length > 0 && <DropdownMenuItem onClick={() => setHistoryOpen(true)}><HistoryIcon /> {`ประวัติสรุป ${pastSummaries.length} ครั้ง`}</DropdownMenuItem>}
              {(canManage || mine) && <><DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setOpen("remove")}><UserMinusIcon /> {canManage ? "เอาออกจากคลาส" : "เอาออกจากคาบนี้"}</DropdownMenuItem></>}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : <span className="size-9 shrink-0 sm:size-8" />}
      </div>

      {movedTo ? (
        <MovedToBox s={s} studentId={sid} toSessionId={movedTo} canManage={canManage} className={indent} />
      ) : (
        <>
      {/* Note on its own full-width line under the student — extra top gap so a tap can't land on the attendance bar above (owner 2026-11-02) */}
      <div className={cn(indent, "pt-1")}>
        <CalendarNotes s={s} studentId={sid} canEdit={canManage || mine} hideAdd={summaryOpen}
          before={!summaryOpen && here && !isTest && branchUsesSummary(s.branchId) ? (() => { const sm = summaries.find((x) => x.sessionId === s.id && x.studentId === sid); return sm ? <SummaryPreview summary={sm} /> : null })() : null}
          extra={here && !isTest && !summaryOpen && branchUsesSummary(s.branchId) && (() => {
            const sm = summaries.find((x) => x.sessionId === s.id && x.studentId === sid)
            // owner 2026-11-26: Summary is a button like "+ Note" — opening it hides "+ Note" (and writing a Note hides this);
            // the status is its own chip beside it, not inside it
            return (
              <span className="inline-flex items-center gap-2">
                <Button variant="outline" type="button" aria-expanded={summaryOpen} onClick={() => setSummaryOpen((o) => !o)} title="Lesson Summary / Student Summary"
                  className={cn("gap-1.5", summaryOpen && "bg-muted")}>
                  <NotebookPenIcon />Summary
                </Button>
                {sm?.text.trim() && <Pill tone={sm.status === "sent" && !Sum.keptOnly(sm) ? "blue" : sm.status === "approved" ? "green" : sm.status === "submitted" ? "amber" : sm.status === "changes_requested" ? "red" : "gray"}>{Sum.summaryLabel(sm)}</Pill>}
              </span>
            )
          })()} />
      </div>
      {summaryOpen && here && !isTest && (
        <div className={cn(showCheck ? "sm:ml-[4.5rem]" : "sm:ml-[2.75rem]", "space-y-4 rounded-2xl bg-muted/30 p-3")}>
          {/* owner 2026-11-26: a header — "Summary" on the left, a close icon on the right (closing drops what was not saved) */}
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Summary</span>
            <Button variant="ghost" size="icon-s" type="button" aria-label="ปิด Summary" title="ปิด (ไม่บันทึกที่ยังไม่ได้ Save)" className="-mr-1 text-muted-foreground"
              onClick={() => { setText(summaries.find((x) => x.sessionId === s.id && x.studentId === sid)?.text ?? ""); setSummaryOpen(false) }}><XIcon /></Button>
          </div>
          <LessonPart key={`${s.id}|${sid}|${summaries.find((x) => x.sessionId === s.id && x.studentId === sid)?.lessonLink ?? ""}`} session={s} studentId={sid} canEdit={canManage || mine} />
          <div className="border-t pt-3">
            <SummaryInline key={summaries.find((x) => x.sessionId === s.id && x.studentId === sid)?.id ?? "new"} session={s} sessionId={s.id} studentId={sid} summary={summaries.find((x) => x.sessionId === s.id && x.studentId === sid)} viewOnly={viewOnly} text={text} setText={setText} historyCount={pastSummaries.length} onHistory={() => setHistoryOpen(true)} />
          </div>
        </div>
      )}

      {classMove && (
        <p className={cn(indent, "flex flex-wrap items-center gap-x-2 text-xs text-info")}>
          ย้ายคลาสถาวรมาจาก {nm(classes.find((k) => k.id === classMove.fromClassId)?.name ?? "คลาสเดิม")} · {fmtDateTime(classMove.at)}
          {canMove && canUndoClassMove(classMove, attendance).ok && <Button variant="link" size="inline" type="button" onClick={() => report(undoClassMove(classMove.id), "ย้อนกลับแล้ว — กลับไปคลาสเดิม")}>ย้อนกลับ</Button>}
        </p>
      )}
      {movedFrom && (
        <p className={cn(indent, "text-xs text-info")}>
          ย้ายมาจาก <Button variant="link" size="inline" type="button" onClick={() => setOtherSession(movedFrom.id)}>{fmtDate(movedFrom.date, { weekday: true })} {movedFrom.start}–{endTime(movedFrom.start, movedFrom.minutes)}{classes.find((k) => k.id === movedFrom.classId) ? ` · ${nm(classes.find((k) => k.id === movedFrom.classId)!.name)}` : ""}</Button>
        </p>
      )}
      {a?.status === "leave" && raw && (
        <p className={cn(indent, "text-xs", "text-muted-foreground")}>
          {a.leaveGroup && (() => { const n = attendance.filter((x) => x.studentId === sid && x.leaveGroup === a.leaveGroup).length; return n > 1 ? `ลาชุด ${n} คาบ · ` : "" })()}
          {thisLeave?.noQuota ? `ลาไม่หักโควตา · ยืดให้อีก 1 คาบ → เรียนจบ ${fmtDate(ent?.to ?? raw.to, { weekday: true, year: true })}` : unlimitedLeave ? (thisLeave?.quota ? `ลาไม่จำกัด · ยืดให้อีก 1 คาบ → เรียนจบ ${fmtDate(ent?.to ?? raw.to, { weekday: true, year: true })}` : `ลาไม่จำกัด · ไม่ยืดแพ็กเกจ · เรียนจบ ${fmtDate(ent?.to ?? raw.to, { weekday: true, year: true })} เหมือนเดิม`) : thisLeave?.quota ? `ใช้โควตาลา ${usedQuota}/${quota} · ยืดให้อีก 1 คาบ → เรียนจบ ${fmtDate(ent?.to ?? raw.to, { weekday: true, year: true })}` : `โควตาลาหมดแล้ว (${quota}/${quota}) — ไม่ชดเชยคาบนี้ · เรียนจบ ${fmtDate(ent?.to ?? raw.to, { weekday: true, year: true })} เหมือนเดิม`}
        </p>
      )}
      {asm && <div className={indent}><AssessmentNote a={asm} editable={canManage || mine} compact /></div>}
        </>
      )}

      {open === "reschedule" && <RescheduleDialog from={s} studentId={sid} onClose={() => setOpen(null)} />}
      {open === "remove" && <RemoveDialog s={s} studentId={sid} onClose={() => setOpen(null)} />}
      {open === "seat" && <SeatDialog s={s} studentId={sid} onClose={() => setOpen(null)} />}
      {open === "leave" && <LeaveDialog s={s} studentId={sid} onClose={() => setOpen(null)} />}
      {/* phones: a bottom sheet (consistent with the session panel); desktop: the right-hand panel */}
      <Sheet open={historyOpen} onOpenChange={(o) => !o && setHistoryOpen(false)}>
        <ResponsiveSheetContent sidePanel={sidePanel} bottomHeight="85dvh" rightClassName="data-[side=right]:sm:max-w-lg">
          <PanelHeader title={`ประวัติสรุปของ ${nm(stu?.nickname ?? "")}`} description={`สรุปการเรียนที่ผ่านมาทั้งหมด ${pastSummaries.length} ครั้ง`} />
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4 sm:px-5">
            {pastSummaries.map(({ x, se }) => (
              <div key={x.id} className="rounded-xl border p-3 text-sm">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  {fmtDate(se.date, { weekday: true, year: true })} · {sj(se.subject)}
                  {x.level ? <Pill tone="blue">{`ความเข้าใจ ${x.level}/5`}</Pill> : null}
                  <span className="ml-auto text-xs font-normal text-muted-foreground">{SUMMARY_STATUS_LABEL[x.status]}</span>
                </p>
                {x.detail && <p className="mt-1 text-xs text-muted-foreground">{x.detail}</p>}
                <p className="mt-1 whitespace-pre-line">{x.text}</p>
              </div>
            ))}
          </div>
        </ResponsiveSheetContent>
      </Sheet>
      <SessionSheet sessionId={otherSession} onClose={() => setOtherSession(null)} />
    </li>
  )
}

/**
 * The student's own actions on one session, from anywhere (owner 2026-10-29 — e.g. the student panel's session list):
 * ย้ายคาบ (Re-schedule, once or permanently) · ลา · เวลาเรียน · เปิดคาบ · เอาออกจากคลาส. Same rules as the session sheet.
 */
/** the bus of one student on one day — ask for an extra ride, change or stop it; the same form the Billing tab used to carry */
function BusDialog({ studentId, date, onClose }: { studentId: ID; date: string; onClose: () => void }) {
  const stu = useStore((st) => st.students.find((x) => x.id === studentId))
  if (!stu) return null
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><BusIcon className="size-5" /> รถรับส่ง · {nm(stu.nickname)}</DialogTitle>
          <DialogDescription>{fmtDate(date, { weekday: true, year: true })}</DialogDescription>
        </DialogHeader>
        <BusAddOns stu={stu} initialDate={date} autoStart />
      </DialogContent>
    </Dialog>
  )
}

export function StudentSessionMenu({ s, studentId }: { s: Session; studentId: ID }) {
  const me = useStore((st) => st.me())
  const attendance = useStore((st) => st.attendance)
  const summaries = useStore((st) => st.summaries)
  const now = useNow(30_000)
  const [open, setOpen] = useState<"reschedule" | "remove" | "seat" | "leave" | "session" | "bus" | null>(null)
  const branches = useStore((st) => st.branches)
  const stuBranch = useStore((st) => st.students.find((x) => x.id === studentId)?.branchId)
  const hasBus = branchHasBus(branches.find((b) => b.id === stuBranch))
  const canManage = can(me, "session.manage")
  const mine = s.teacherId === me.id || s.coTeacherIds.includes(me.id)
  const canMove = can(me, "student.move") && (canManage || mine)
  const a = attendance.find((x) => x.sessionId === s.id && x.studentId === studentId)
  const locked = Sum.sessionLocked(s.id, summaries)
  const canLeave = can(me, "attendance.mark") && (canManage || mine) && Att.canMark(s, "leave", now).ok
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="icon-s" variant="ghost" aria-label="จัดการคาบนี้" onClick={(e) => e.stopPropagation()} />}><EllipsisVerticalIcon /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem disabled={!canMove || locked || !!a || s.cancelled} onClick={() => setOpen("reschedule")}>
            <CalendarClockIcon /><span className="flex flex-col"><span>ย้ายคาบ (Re-schedule)</span><span className="text-xs text-muted-foreground">ครั้งเดียว (สัปดาห์นี้ / หน้า) หรือถาวร</span></span>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canLeave || s.cancelled} onClick={() => setOpen("leave")}><LogOutIcon /> ลา</DropdownMenuItem>
          {canManage && <DropdownMenuItem disabled={locked || s.cancelled} onClick={() => setOpen("seat")}><ClockFadingIcon /> เวลาเรียน</DropdownMenuItem>}
          {/* owner 2026-11-20: the bus lives here — ask for an extra ride or change this day's, in a popup (it left the Billing tab) */}
          {hasBus && can(me, "billing.manage") && <DropdownMenuItem disabled={s.cancelled} onClick={() => setOpen("bus")}><BusIcon /><span className="flex flex-col"><span>รถรับส่ง</span><span className="text-xs text-muted-foreground">ขอรถเพิ่ม / จัดการรถของวันนี้</span></span></DropdownMenuItem>}
          <DropdownMenuItem onClick={() => setOpen("session")}><CalendarDaysIcon /> เปิดคาบนี้</DropdownMenuItem>
          {canManage && !locked && !s.cancelled && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setOpen("remove")}><UserMinusIcon /> เอาออกจากคลาส</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {open === "reschedule" && <RescheduleDialog from={s} studentId={studentId} onClose={() => setOpen(null)} />}
      {open === "remove" && <RemoveDialog s={s} studentId={studentId} onClose={() => setOpen(null)} />}
      {open === "seat" && <SeatDialog s={s} studentId={studentId} onClose={() => setOpen(null)} />}
      {open === "leave" && <LeaveDialog s={s} studentId={studentId} onClose={() => setOpen(null)} />}
      {open === "bus" && <BusDialog studentId={studentId} date={s.date} onClose={() => setOpen(null)} />}
      <SessionSheet sessionId={open === "session" ? s.id : null} onClose={() => setOpen(null)} />
    </>
  )
}

// re-read Book / Topic / Detail when "Summary Template" (or anyone) changes them on the saved summary

/**
 * Leave (owner 2026-09-30): no-show = leave, the admin decides the kind — uses the quota, or not (still extends the
 * package) — and for how many sessions. Editable any time: fewer sessions = back early, more = longer leave.
 */
/** owner 2026-11-26: who the leave is for + how much of their leave quota is already used — the same card under the switch of both leave tabs */
function LeaveStudentInfo({ studentId, used, total, unlimited, hasPackage }: { studentId: ID; used: number; total: number; unlimited: boolean; hasPackage: boolean }) {
  const stu = useStore((st) => st.students.find((x) => x.id === studentId))
  const family = useStore((st) => st.families.find((f) => f.id === stu?.familyId))
  if (!stu) return null
  // owner 2026-11-24: a family is ALWAYS shown as "[name] Family"; owner 2026-11-26: only the nickname + grade and the family — no full name, no school
  const more = family ? familyDisplay(family.name) : ""
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-3">
        {stu.photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={stu.photo} alt="" className="size-11 shrink-0 rounded-full object-cover" />
          : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-base font-semibold text-muted-foreground">{initial(stu.nickname)}</span>}
        <div className="min-w-0 space-y-0.5">
          <p className="flex min-w-0 items-center gap-2 text-sm"><span className="truncate font-semibold">{nm(stu.nickname)}</span>{stu.grade && <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-2xs font-semibold text-muted-foreground">{stu.grade}</span>}</p>
          {more && <p className="truncate text-xs text-muted-foreground">{more}</p>}
        </div>
      </div>
      {/* owner 2026-11-26: just the number (used / total) — what it means is behind the ⓘ */}
      <p className="flex shrink-0 items-center gap-1 text-base font-semibold">
        {unlimited ? tx("ไม่จำกัด") : hasPackage ? `${used}/${total}` : "—"}
        <InfoTip text={<TipFacts title={tx("โควตาลา")} value={`${used}/${total}`} rows={[{ label: tx("ใช้ไปแล้ว"), value: used }, { label: tx("โควตาทั้งหมด"), value: total }]} measure={tx("แพ็กเกจที่ใช้คาบนี้ · นับเฉพาะลาแบบหักโควตา ไม่รวมลาพักยาว")} />} />
      </p>
    </div>
  )
}

function LeaveDialog({ s, studentId, onClose }: { s: Session; studentId: ID; onClose: () => void }) {
  const attendance = useStore((st) => st.attendance)
  const sessions = useStore((st) => st.sessions)
  const rawEnts = useStore((st) => st.entitlements)
  const allClassesForLeave = useStore((st) => st.classes)
  const storeLeaves = useStore((st) => st.leaves)
  const storeHolidays = useStore((st) => st.holidays)
  const storeBranches = useStore((st) => st.branches)
  const storeCourses = useStore((st) => st.courses)
  const markLeave = useStore((st) => st.markLeave)
  const markLeavePicked = useStore((st) => st.markLeavePicked)
  const now = useNow(60_000)
  const saveLongLeave = useStore((st) => st.saveStudentLeave)
  const me = useStore((st) => st.me())
  const L = useLookup()
  const [reason, setReason] = useState("")
  const [longFrom, setLongFrom] = useState(s.date)
  const [longTo, setLongTo] = useState(s.date)
  const [longRuns, setLongRuns] = useState<LeaveRun[] | null>(null)
  const cur = attendance.find((a) => a.sessionId === s.id && a.studentId === studentId)
  const group = cur?.leaveGroup ? attendance.filter((a) => a.studentId === studentId && a.leaveGroup === cur.leaveGroup) : cur?.status === "leave" ? [cur] : []
  const byId = new Map(sessions.map((x) => [x.id, x]))
  const start = group.map((a) => byId.get(a.sessionId)!).filter(Boolean).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0] ?? s
  const [noQuota, setNoQuota] = useState(cur?.status === "leave" ? !!cur.noQuota : false)
  const [countText, setCountText] = useState(String(group.length || 1))
  const count = Number(countText)
  // owner 2026-11-26: a quota leave is either a RUN ("ลาต่อเนื่อง": n sessions in a row) or sessions the teacher PICKS ("เลือกคาบเอง": 1, 4, 12 …)
  const groupSorted = group.map((a) => byId.get(a.sessionId)!).filter(Boolean).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const [pickMode, setPickMode] = useState(() => {
    if (group.length < 2 || !groupSorted[0]?.classId) return false
    const ids = Att.leaveRunSessions(studentId, groupSorted[0], sessions, rawEnts.find((e) => e.studentId === studentId)?.classIds ?? [groupSorted[0].classId], group.length).map((x) => x.id)
    return ids.join() !== groupSorted.map((x) => x.id).join()
  })
  const [picked, setPicked] = useState<Set<ID>>(() => new Set(group.length ? group.map((a) => a.sessionId) : [s.id]))
  const ok = Number.isInteger(count) && count >= 1 && count <= 60
  const ent = Att.coveringEntitlement(studentId, start, rawEnts)
  const classIds = ent?.classIds.length ? ent.classIds : start.classId ? [start.classId] : []
  const run = ok ? (start.classId ? Att.leaveRunSessions(studentId, start, sessions, classIds, count) : [start]) : []
  // every session still to come (or running) that this student attends in the package's classes — the list to pick from
  const pickable = sessions
    .filter((x) => !x.cancelled && x.studentIds.includes(studentId) && !!x.classId && classIds.includes(x.classId) && sessionState(x, now) !== "closed")
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  // quota left, not counting this leave's own sessions
  const unlimited = ent ? Att.leaveUnlimited(ent, allClassesForLeave) : false
  const quota = ent ? Att.leaveQuota(ent) : 0
  const groupIds = new Set(group.map((a) => a.sessionId))
  const usedElsewhere = ent ? attendance.filter((a) => a.studentId === studentId && a.status === "leave" && !a.noQuota && !groupIds.has(a.sessionId) && byId.get(a.sessionId) && Att.packageCovers(ent, byId.get(a.sessionId)!)).length : 0
  // Liclass: no quota — an hour pack stretches for every leave, a week / month pack never does
  const left = unlimited ? (ent?.kind === "sessions" ? Infinity : 0) : Math.max(0, quota - usedElsewhere)
  // owner 2026-11-26: a quota leave can only use the quota THIS student still has (no package = no quota; nothing is capped when leave is unlimited)
  const capped = !unlimited
  const maxCount = capped ? Math.min(60, left) : 60
  const pickedCount = [...picked].filter((id) => pickable.some((x) => x.id === id)).length
  // the summary: the sessions this leave covers and what it does to the package (the engine itself works out the last day, before → after)
  const chosenSessions = pickMode ? pickable.filter((x) => picked.has(x.id)) : run
  const nSel = chosenSessions.length
  const extendN = unlimited ? (ent?.kind === "sessions" ? nSel : 0) : Math.min(nSel, left)
  const endCtx = { sessions, classes: allClassesForLeave, holidays: storeHolidays, branches: storeBranches }
  const baseAtt = attendance.filter((a) => !(a.studentId === studentId && groupIds.has(a.sessionId)))
  const endBefore = ent ? Att.resolveEntitlements([ent], storeLeaves, { ...endCtx, attendance: baseAtt })[0].to : ""
  const endAfter = ent ? Att.resolveEntitlements([ent], storeLeaves, { ...endCtx, attendance: [...baseAtt, ...chosenSessions.map((x) => ({ sessionId: x.id, studentId, status: "leave" as const, markedBy: me.id, markedAt: "" }))] })[0].to : ""
  const okSave = pickMode ? pickedCount >= 1 && (!capped || pickedCount <= left) : ok && count <= maxCount && !(capped && left < 1)
  // owner 2026-10-12: "ลาไม่หักโควตา" IS ลาพักยาว — one record on the student (date range, from this session to the last
  // one picked), the same as ⋯ › ลาพักยาว: shows on the student's card, status Inactive meanwhile, every package extended
  const longOk = Att.canSaveLeave(me, longFrom, longTo, reason)
  const save = (n: number) => {
    if (n && noQuota) {
      // "เลือกคาบเอง": one leave per run of neighbouring sessions
      const list = longRuns ?? [{ from: longFrom, to: longTo }]
      if (list.length === 0) return
      if (!list.map((x) => report(saveLongLeave({ studentId, from: x.from, to: x.to, reason }), "บันทึกการลาแล้ว")).every(Boolean)) return
      // an older per-session "ไม่หักโควตา" leave on these sessions is replaced by the ลาพักยาว record
      if (group.length) markLeave(s.id, studentId, { count: 0, noQuota: false })
      onClose()
      return
    }
    if (n && pickMode) {
      if (report(markLeavePicked(s.id, studentId, [...picked].filter((id) => pickable.some((x) => x.id === id)), false), (v) => `บันทึกการลาแล้ว · ${v.marked} คาบ`)) onClose()
      return
    }
    if (report(markLeave(s.id, studentId, { count: n, noQuota: false }), n ? (v) => `บันทึกการลาแล้ว · ${v.marked} คาบ` : "ยกเลิกการลาแล้ว")) onClose()
  }
  // quota already deducted for this package (this student's own leave group counts too) vs the quota in total
  const usedNow = usedElsewhere + group.filter((a) => !a.noQuota).length
  const studentInfo = <LeaveStudentInfo studentId={studentId} used={usedNow} total={quota} unlimited={unlimited} hasPackage={!!ent} />
  const modeHint = noQuota
    ? "ทุกวิชาในช่วงนี้ · ยืดวันจบทุกคอร์ส · ดูได้ที่หน้านักเรียน"
    : ent ? (unlimited ? (ent.kind === "sessions" ? "ลาได้ไม่จำกัด · ยืดวันจบให้ทุกครั้ง" : "ลาได้ไม่จำกัด · แพ็กเกจรายสัปดาห์/เดือนไม่ยืดวันจบ") : `เหลือโควตา ${left}/${quota} · ยืดวันจบตามโควตา`) : "ไม่มีแพ็กเกจที่ใช้คาบนี้"
  const blocked = capped && left < 1
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* owner 2026-11-26: the DS dialog — Header · Body · Bottom (CTA), each its own band */}
      <DialogContent showCloseButton={false} className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 lg:max-w-lg">
        {/* owner 2026-11-26: Header = the activity ("ลา"), Sub header = at most 2 lines with the key point — the rest sits behind ⓘ;
            the close button is centred between the header's top and bottom */}
        <DialogHeader className="flex-row items-center gap-3 px-6 py-4">
          <div className="min-w-0 flex-1 space-y-1">
            <DialogTitle>{group.length ? "แก้การลา" : "ลา"}</DialogTitle>
            <DialogDescription className="line-clamp-2">
              {group.length ? tx("ตอนนี้ลา {0} คาบ", [group.length]) : tx("เลือกประเภทการลาที่ต้องการ")}
              <InfoTip className="ml-1 align-middle" text={`${nm(L.student(studentId)?.nickname ?? "")} · ${tx("เริ่ม")} ${fmtDate(start.date, { weekday: true })} ${start.start} · ${group.length ? tx("ลดจำนวน = กลับมาเรียนก่อน, เพิ่ม = ลาต่อ") : tx("ไม่มา = ลา เลือกแบบตามดุลพินิจ")}`} />
            </DialogDescription>
          </div>
          <DialogClose render={<Button variant="ghost" size="icon-s" className="shrink-0 bg-secondary" aria-label="ปิด" />}><XIcon /></DialogClose>
        </DialogHeader>
        {/* owner 2026-11-26: the type of leave is a Tab menu (the DS underline tabs), not a segmented switch */}
        <Tabs<"quota" | "long"> value={noQuota ? "long" : "quota"} onChange={(v) => setNoQuota(v === "long")} className="px-6"
          options={[{ value: "quota", label: "ลา · หักโควตา", title: modeHint }, { value: "long", label: "ลาพักยาว · ไม่หักโควตา", title: modeHint }]} />
        {/* a FIXED body height — both tabs are the same size, the dialog never jumps when switching */}
        <div className="h-[40rem] max-h-[78vh] space-y-4 overflow-y-auto px-6 py-4">
          {/* owner 2026-10-12: ลาพักยาว here = the same form as the student's ⋯ › ลาพักยาว (LongLeaveFields) */}
          {noQuota ? (
            <LongLeaveFields studentId={studentId} from={longFrom} to={longTo} reason={reason} afterSwitch={studentInfo} onRuns={setLongRuns}
              onChange={(v) => { if (v.from !== undefined) setLongFrom(v.from); if (v.to !== undefined) setLongTo(v.to); if (v.reason !== undefined) setReason(v.reason) }} />
          ) : (
            <>
              {/* owner 2026-11-26: two ways to take a quota leave — in a row, or sessions picked by hand */}
              <Segmented<"count" | "pick"> value={pickMode ? "pick" : "count"} onChange={(v) => setPickMode(v === "pick")} label="วิธีเลือกคาบที่ลา"
                options={[{ value: "count", label: "ลาต่อเนื่อง", title: "ลาติดกันตั้งแต่คาบนี้ — ระบุจำนวนคาบ" }, { value: "pick", label: "เลือกคาบเอง", title: "ติ๊กเลือกคาบที่จะลา ข้ามคาบได้ เช่น คาบ 1, 4, 12" }]} />
              {studentInfo}
              {/* the quota facts on the left, the field (or the count picked) on the right */}
              <div className={cn("flex items-center justify-between gap-4 rounded-xl px-3 py-2.5", blocked ? "bg-warning-soft/50 text-warning-ink" : "bg-muted/40")}>
                <div className="min-w-0 space-y-0.5 text-xs">
                  {unlimited ? <p className="font-medium">{tx("ลาได้ไม่จำกัด")}</p>
                    : !ent ? <><p className="font-medium">{tx("ยังไม่มีแพ็กเกจที่ใช้คาบนี้")}</p><p>{tx("ไม่มีโควตาให้หัก — เลือก “ลาพักยาว · ไม่หักโควตา” แทน")}</p></>
                    : <><p className="font-medium">{tx("โควตาลา {0} คาบ", [quota])}</p><p className={blocked ? "" : "text-muted-foreground"}>{tx("ใช้ไปแล้ว {0} · เหลือใช้ได้ {1}", [usedElsewhere, left])}{blocked && <> — {tx("หมดแล้ว เลือก “ลาพักยาว · ไม่หักโควตา” แทน")}</>}</p></>}
                </div>
                {pickMode ? (
                  <p className="shrink-0 text-sm font-medium">{tx("เลือก {0} คาบ", [pickedCount])}</p>
                ) : (
                  <div className="flex shrink-0 items-center gap-2 text-sm">
                    <CountStepper value={countText} max={maxCount} disabled={blocked} invalid={!ok} onChange={setCountText} />
                    <span>{tx("คาบ")}</span>
                  </div>
                )}
              </div>
              {/* a FIXED height — the list used to grow / shrink with the count and made the dialog jump on every change */}
              {pickMode ? (
                <SessionPickList sessions={pickable} picked={picked}
                  locked={new Set(pickable.filter((x) => !groupIds.has(x.id) && attendance.some((a) => a.studentId === studentId && a.sessionId === x.id && a.status === "leave")).map((x) => x.id))}
                  isFull={(_id, on) => blocked || (capped && !on && pickedCount >= left)}
                  onToggle={(id, on) => setPicked((cur) => { const n = new Set(cur); if (on) n.add(id); else n.delete(id); return n })}
                  tag={(on, lock) => (lock ? tx("ลาแล้ว") : on ? (unlimited ? "ยืดวันจบ" : "ใช้โควตา · ยืดวันจบ") : "")} />
              ) : (
                <ul className="h-48 space-y-1 overflow-y-auto rounded-xl bg-muted/40 p-2 text-xs">
                  {run.length === 0 && <li className="text-muted-foreground">{ok ? "ไม่มีคาบให้ลา" : "ใส่จำนวนคาบ 1–60"}</li>}
                  {run.map((x, i) => (
                    <li key={x.id} className="flex justify-between">
                      <span>{fmtDate(x.date, { weekday: true })} {x.start} · {sj(x.subject)}</span>
                      <span className={i < left ? "text-success" : "text-muted-foreground"}>{i < left ? (unlimited ? "ยืดวันจบ" : "ใช้โควตา · ยืดวันจบ") : unlimited ? "ไม่ยืดแพ็กเกจ" : "เกินโควตา · ไม่ชดเชย"}</span>
                    </li>
                  ))}
                  {ok && run.length < count && <li className="text-muted-foreground">มีคาบให้ลาแค่ {run.length} คาบในตาราง</li>}
                </ul>
              )}
              {/* summary: from → to, how many sessions, and what it does to the package */}
              <div className="space-y-1.5 rounded-xl bg-muted/40 px-3 py-2.5 text-xs">
                {nSel === 0 ? <p className="text-muted-foreground">{pickMode ? "ยังไม่ได้เลือกคาบ" : "ใส่จำนวนคาบ 1–60"}</p> : (
                  <>
                    <p className="font-medium">ลา {fmtDate(chosenSessions[0].date, { weekday: true })} → {fmtDate(chosenSessions[nSel - 1].date, { weekday: true, year: true })} · รวม {nSel} คาบ</p>
                    {!ent ? <p className="text-muted-foreground">ไม่มีแพ็กเกจที่ใช้คาบนี้ — ไม่มีโควตาและไม่มีวันจบให้ยืด</p> : (
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="min-w-0 truncate">{nm(storeCourses.find((c) => c.id === ent.courseId)?.name ?? "")}{!unlimited && ` · ใช้โควตา ${usedElsewhere + Math.min(nSel, left)}/${quota}`}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {endAfter !== endBefore
                            ? <>ชดเชย {extendN} คาบ · จบ {fmtDate(endBefore, { year: true })} → <b className="text-success">{fmtDate(endAfter, { year: true })}</b></>
                            : unlimited && ent.kind !== "sessions" ? "แพ็กเกจรายสัปดาห์/เดือนไม่ยืดวันจบ" : `ไม่ยืดวันจบ · จบ ${fmtDate(endAfter, { year: true })}`}
                        </span>
                      </p>
                    )}
                    {!unlimited && nSel > left && <p className="text-warning-ink">เกินโควตา {nSel - left} คาบ — ไม่ชดเชย</p>}
                  </>
                )}
              </div>
            </>
          )}
        </div>
        <DialogFooter className="items-center border-t px-6 py-4">
          {group.length > 0 && <Button variant="ghost" className="mr-auto text-danger" onClick={() => save(0)}>ยกเลิกการลา (มาเรียน)</Button>}
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button disabled={noQuota ? !longOk.ok || (!!longRuns && longRuns.length === 0) : !okSave} title={noQuota && !longOk.ok ? longOk.error : undefined} onClick={() => save(noQuota ? 1 : count)}>บันทึก</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Which part of a long class the student attends (owner 2026-09-30): only this session, or every session of the class. */
function SeatDialog({ s, studentId, onClose }: { s: Session; studentId: ID; onClose: () => void }) {
  const klass = useStore((st) => st.classes.find((k) => k.id === s.classId))
  const setSeat = useStore((st) => st.setSeat)
  const L = useLookup()
  const current = Seats.seatOf(s, studentId, klass)
  const [pick, setPick] = useState<Seat>(current)
  const [error, setError] = useState<string | null>(null)
  const chosen = pick
  const [scope, setScope] = useState<"session" | "class">(s.seats?.[studentId] || !klass ? "session" : "class")
  // owner 2026-12-21: "every session of this class" can start from any day — back-dated too
  const today = useToday()
  const [from, setFrom] = useState<DateStr>(s.date)
  const holidays = useStore((st) => st.holidays)
  const branchId = s.branchId
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>เวลาเรียนของ{nm(L.student(studentId)?.nickname)}</DialogTitle>
          <DialogDescription>คาบ {s.start}–{endTime(s.start, s.minutes)} · แพ็กชั่วโมงหักตามเวลาที่เรียนจริง ราคารายเดือนเท่าเดิม</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <OptionCard on={!Seats.isPartial(pick, s.minutes)} onClick={() => setPick(Seats.fullSeat(s.minutes))} trailing={<span className="text-xs text-muted-foreground tabular-nums">{Seats.seatTime(s.start, Seats.fullSeat(s.minutes))}</span>}>
            {Seats.seatLabel(Seats.fullSeat(s.minutes), s.minutes)}
          </OptionCard>
          <div className="space-y-1.5 rounded-xl border px-3 py-2 text-sm">
            <p className="font-medium">เลือกตามชั่วโมง หรือกำหนดเอง (หลายช่วงได้)</p>
            <SeatHours classMinutes={s.minutes} start={s.start} value={Seats.isPartial(pick, s.minutes) ? pick : undefined} onChange={(v) => setPick(v ?? Seats.fullSeat(s.minutes))} onError={setError} />
          </div>
        </div>
        {klass && (
          <div className="flex gap-1.5">
            {([["session", "เฉพาะคาบนี้"], ["class", "ทุกคาบของคลาสนี้"]] as const).map(([k, label]) => (
              <Button variant="toggle" size="xs" key={k} type="button" aria-pressed={scope === k} onClick={() => setScope(k)}
                className="flex-1">{label}</Button>
            ))}
          </div>
        )}
        {klass && scope === "class" && (
          <div className="space-y-1.5">
            <Label className="text-xs">เริ่มตั้งแต่วันที่</Label>
            <StartDatePicker value={from} onChange={setFrom} today={today} closed={holidays.filter((h) => closesBranch(h, branchId))} />
            {from < today && <p className="text-xs text-warning-ink">ย้อนหลัง — คาบก่อนวันนี้ที่ยังไม่เคยตั้งเวลาเอง จะนับตามเวลาใหม่ตั้งแต่วันที่เลือก</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button disabled={!!error} onClick={() => report(setSeat(scope, scope === "class" ? klass!.id : s.id, studentId, chosen, scope === "class" ? from : undefined), "บันทึกเวลาเรียนแล้ว") && onClose()}>บันทึก</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Student moved out of this session — says where to, click opens that session, ⋮ undo */
function MovedToBox({ s, studentId, toSessionId, canManage, className }: { s: Session; studentId: ID; toSessionId: ID; canManage: boolean; className?: string }) {
  const to = useStore((st) => st.sessions.find((x) => x.id === toSessionId))
  const toClass = useStore((st) => st.classes.find((k) => k.id === to?.classId))
  const undo = useStore((st) => st.undoReschedule)
  const L = useLookup()
  const [open, setOpen] = useState(false)
  const stu = L.student(studentId)
  return (
    <div className={className}>
      {/* a thin frame, the text in orange (owner 2026-11-13) */}
      <div className="flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-warning">
        <CalendarClockIcon className="size-4 shrink-0" />
        {to ? (
          <Button variant="link" size="inline" type="button" onClick={() => setOpen(true)} className="min-w-0 flex-1 justify-start text-left text-xs font-medium text-warning" title="เปิดคาบที่ย้ายไป">
            <span className="truncate">ย้ายไป {fmtDate(to.date, { weekday: true })} · {to.start}–{endTime(to.start, to.minutes)}{toClass ? ` · ${nm(toClass.name)}` : ""}</span>
          </Button>
        ) : <span className="flex-1 text-xs font-medium">ย้ายไปคาบอื่น</span>}
        {canManage && (
          <Button size="xs" variant="outline" type="button" className="shrink-0 text-foreground" onClick={() => report(undo(s.id, studentId), `${stu?.nickname} กลับมาเรียนคาบนี้แล้ว`)}>ยกเลิก</Button>
        )}
      </div>
      <SessionSheet sessionId={open ? toSessionId : null} onClose={() => setOpen(false)} />
    </div>
  )
}

/** "Select date for Reschedule" (owner design): same subject, any day of THIS week, sessions grouped by teacher.
 *  `initialMode` lets the student-panel open it straight on the "from now on" (ย้ายวัน/คาบ) tab. */
export function RescheduleDialog({ from, studentId, onClose, initialMode = "once" }: { from: Session; studentId: ID; onClose: () => void; initialMode?: "once" | "always" }) {
  const sessions = useStore((st) => st.sessions)
  const classes = useStore((st) => st.classes)
  const move = useStore((st) => st.rescheduleStudent)
  const addSession = useStore((st) => st.addSession)
  const staff = useStore((st) => st.staff)
  const branch = useBranch()
  const now = useNow(30_000)
  const L = useLookup()
  const monday = mondayOf(from.date)
  const lastDay = addDays(monday, 7 * RESCHEDULE_WEEKS - 1)
  // owner 2026-11-23: Liclass has no week-lock — any upcoming day will do
  const weekLock = branchLocksRescheduleWeek(from.branchId)
  // owner 2026-10-14: ย้ายวัน has two kinds — this session only, or from now on (another class)
  const [mode, setMode] = useState<"once" | "always">(initialMode)
  const [toClass, setToClass] = useState<ID | null>(null)
  // owner 2026-11-04: how many upcoming sessions the "from now on" move covers — all (full transfer) or a chosen number
  const [moveAll, setMoveAll] = useState(true)
  const [moveN, setMoveN] = useState(1)
  const moveToClass = useStore((st) => st.moveStudentToClass)
  const logs = useStore((st) => st.logs)
  const entitlements = useStore((st) => st.entitlements)
  const history = movesOf(logs, studentId)
  // "" = every subject (owner 2026-10-14: move to any class, any subject)
  const [subject, setSubject] = useState("")
  const [day, setDay] = useState(from.date)
  const [pick, setPick] = useState<ID | null>(null)
  // no suitable session that day → open a new one (Admin agreed it with teacher + parent first)
  const [creating, setCreating] = useState(false)
  const [nStart, setNStart] = useState(from.start)
  const [nMinutes, setNMinutes] = useState(from.minutes)
  const [nTeacher, setNTeacher] = useState(from.teacherId ?? "")
  const [nRoom, setNRoom] = useState(from.roomId ?? "")
  const [agreed, setAgreed] = useState(false)
  const teachers = staff.map((t) => staffAt(t, branch.id)).filter((t) => t.active && t.roles.includes("teacher") && t.branchIds.includes(branch.id))
  const createAndMove = () => {
    const r = addSession({ branchId: from.branchId, classId: null, subject: from.subject, subjects: from.subjects, date: day, start: nStart, minutes: nMinutes, teacherId: nTeacher || null, coTeacherIds: [], roomId: nRoom || null, studentIds: [], trial: false })
    if (!r.ok) return report(r, "")
    if (report(move(from.id, studentId, r.value.id), `สร้างคาบใหม่ ${fmtDate(day, { weekday: true })} ${nStart} และย้ายแล้ว`)) onClose()
  }
  const options = sessions
    .filter((x) => x.branchId === from.branchId && x.date === day && x.id !== from.id && !x.cancelled && (!subject || subjectsOf(x).includes(subject)))
    .sort((a, b) => a.start.localeCompare(b.start))
  const byTeacher = [...new Set(options.map((x) => x.teacherId ?? ""))]
  // owner 2026-11-04: upcoming sessions still in the old class — the most you could move "from now on"
  const oldRemaining = from.classId ? sessions.filter((x) => x.classId === from.classId && x.date >= from.date && x.studentIds.includes(studentId) && sessionState(x, now) === "upcoming").length : 0
  const moveCount = moveAll ? undefined : Math.min(moveN, oldRemaining - 1)
  const moveStaying = oldRemaining - (moveCount ?? 0)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* owner 2026-11-04: fixed height · Header (title + tabs) / Body (scrolls) / Bottom (count + CTA) — never bounces */}
      <DialogContent className="flex h-[88dvh] flex-col lg:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarClockIcon className="size-5" /> ย้ายวัน · {nm(L.student(studentId)?.nickname)}</DialogTitle>
          <DialogDescription className="sr-only">ย้ายคาบนี้ครั้งเดียว หรือย้ายคลาสถาวร</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          {(["once", "always"] as const).map((m) => (
            <Button variant="ghost" size="s" key={m} type="button" disabled={m === "always" && !from.classId} onClick={() => { setMode(m); setPick(null); setToClass(null); setCreating(false) }}
              className={cn("text-sm ring-1 ring-foreground/10 disabled:opacity-40", mode === m ? "bg-primary-soft font-medium text-primary ring-primary/40" : "hover:bg-muted")}>
              {m === "once" ? "ครั้งนี้ครั้งเดียว" : "ตั้งแต่ครั้งนี้เป็นต้นไป"}
            </Button>
          ))}
          <InfoTip text={mode === "once" ? (!weekLock ? `ย้ายเฉพาะคาบ ${fmtDate(from.date, { weekday: true })} ไปคาบอื่นได้ทุกวันที่ยังไม่เริ่ม (ไม่ล็อกสัปดาห์)` : `ย้ายเฉพาะคาบ ${fmtDate(from.date, { weekday: true })} ไปคาบอื่นวิชาเดียวกัน ภายในสัปดาห์นี้และสัปดาห์หน้า (${fmtDate(monday)} – ${fmtDate(lastDay, { year: true })}) · ไกลกว่านั้นให้บันทึกเป็นการลา`) : "ย้ายไปอยู่อีกคลาสถาวร ตั้งแต่คาบนี้ · แพ็กเกจจบวันเดิม คลาสใหม่ได้เท่าที่มีคาบก่อนวันจบ"} />
          {history.length > 0 && (
            <details className="ml-auto text-xs">
              <summary className={cn("cursor-pointer rounded-full px-2.5 py-1 font-medium", history.length >= 3 ? "bg-warning-soft text-warning-ink" : "bg-muted text-muted-foreground")}>ย้ายมาแล้ว {history.filter((h) => h.action !== MOVE_UNDO_ACTION).length} ครั้ง</summary>
              <ul className="absolute right-6 z-10 mt-1 max-h-60 w-[min(26rem,80vw)] space-y-1 overflow-y-auto rounded-2xl bg-popover p-2 shadow-lg ring-1 ring-foreground/10">
                {history.map((h) => <li key={h.id} className="rounded-xl px-2 py-1 hover:bg-muted/50"><span className="font-medium">{h.action}</span> · {fmtDateTime(h.at)} · {L.teacher(h.by).label}<span className="block text-muted-foreground">{h.detail}</span></li>)}
              </ul>
            </details>
          )}
        </div>
        {mode === "always" ? <>
        <ClassMovePicker from={from} studentId={studentId} value={toClass} onChange={setToClass} entitlementTo={entitlements.find((e) => e.studentId === studentId && e.to >= from.date && from.classId && e.classIds.includes(from.classId))?.to} />
        {/* owner 2026-11-04: choose how many of the remaining sessions to move — all, or just the next N (student then attends both days) */}
        {toClass && oldRemaining > 1 && (
          <div className="shrink-0 space-y-2 rounded-2xl bg-muted/50 p-3">
            <p className="text-sm font-medium">ย้ายกี่คาบ?</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="toggle" size="s" type="button" aria-pressed={moveAll} onClick={() => setMoveAll(true)} className="text-sm">{`ทุกคาบที่เหลือ (${oldRemaining})`}</Button>
              <Button variant="toggle" size="s" type="button" aria-pressed={!moveAll} onClick={() => setMoveAll(false)} className="text-sm">เลือกจำนวน</Button>
              {!moveAll && <Input type="number" min={1} max={oldRemaining - 1} value={moveN} onChange={(e) => setMoveN(Math.max(1, Math.min(oldRemaining - 1, Number(e.target.value) || 1)))} className="w-20 text-center" aria-label="จำนวนคาบที่จะย้าย" />}
              {!moveAll && <span className="text-sm text-muted-foreground">/ {oldRemaining} คาบ</span>}
            </div>
            {!moveAll && <p className="text-xs text-muted-foreground">{`ย้าย ${moveCount} คาบถัดไป · อีก ${moveStaying} คาบยังอยู่คลาสเดิม — นักเรียนเรียนทั้งสองวัน`}</p>}
          </div>
        )}
        </> : <>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect className="w-32" value={subject} onChange={(e) => { setSubject(e.target.value); setPick(null) }} placeholder="ทุกวิชา" options={branch.subjects.map((x) => ({ value: x, label: x }))} />
          <div className="ml-auto max-sm:w-full">
            <RangeStepper soft label={<>{fmtDate(day, { weekday: true })}{day === from.date && <span className="block text-2xs font-normal text-muted-foreground">วันเดิม</span>}</>}
              prevDisabled={weekLock ? day <= monday : day <= toDateStr(now)} nextDisabled={weekLock && day >= lastDay}
              onPrev={() => { setDay(addDays(day, -1)); setPick(null) }} onNext={() => { setDay(addDays(day, 1)); setPick(null) }} />
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-0.5 py-1">
          {options.length === 0 && <Empty>วันนี้ไม่มีคาบ{subject && `วิชา${subject}`} — ลองวันอื่น หรือสร้างคาบใหม่ด้านล่าง</Empty>}
          {byTeacher.map((tid) => (
            <section key={tid || "none"} className="space-y-1.5">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className={cn("grid size-7 place-items-center rounded-full text-xs font-semibold", avatarTone(tid || "none"))}>{initial(L.teacher(tid || null).label)}</span>
                {L.teacher(tid || null).label} <span className="text-xs font-normal text-muted-foreground">· {options.filter((x) => (x.teacherId ?? "") === tid).length} คาบ</span>
              </p>
              {options.filter((x) => (x.teacherId ?? "") === tid).map((x) => {
                const k = classes.find((c) => c.id === x.classId)
                const cap = classCapacity(k)
                const check = canRescheduleStudent(from, x, studentId, now, cap)
                return (
                  <OptionCard on={pick === x.id} key={x.id} disabled={!check.ok} onClick={() => setPick(x.id)} title={check.ok ? undefined : check.error}
                    className={cn("items-center [&>span:first-child]:mt-0", !check.ok && "cursor-not-allowed opacity-50")}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{nm(k?.name ?? subjectsOf(x).join(" + "))}</span>
                      <span className="block text-xs text-muted-foreground">{x.start}–{endTime(x.start, x.minutes)} · {L.room(x.roomId)} · {x.studentIds.length}/{cap} คน{!check.ok ? ` · ${check.error}` : ""}</span>
                    </span>
                    <Pill tone={k?.type === "single" ? "gray" : "blue"}>{k?.type === "single" ? "เดี่ยว" : "กลุ่ม"}</Pill>
                    {k?.grades.slice(0, 2).map((g) => <span key={g} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", gradeTone(g))}>{g}</span>)}
                  </OptionCard>
                )
              })}
            </section>
          ))}
          <section className={cn("rounded-2xl border border-dashed p-3", creating && "border-primary bg-primary-soft")}>
            <Button variant="row" size="inline" type="button" role="radio" aria-checked={creating} onClick={() => { setCreating(!creating); setPick(null) }} className="flex w-full items-center gap-2 text-left text-sm font-medium">
              <ChoiceMark on={creating} />
              สร้างคาบใหม่ {fmtDate(day, { weekday: true })} (วัน/เวลาที่ยังไม่มีคาบ)
            </Button>
            {creating && (
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label className="text-xs">เวลาเริ่ม</Label><Input type="time" step={300} value={nStart} onChange={(e) => setNStart(e.target.value)} /></div>
                  <div className="space-y-1"><Label className="text-xs">ความยาว (นาที)</Label><Input type="number" min={5} step={5} value={nMinutes} onChange={(e) => setNMinutes(Number(e.target.value))} /></div>
                  <div className="space-y-1"><Label className="text-xs">ครู</Label><NativeSelect value={nTeacher} onChange={(e) => setNTeacher(e.target.value)} placeholder="เลือกครู" options={teachers.map((t) => ({ value: t.id, thumb: personThumb(t), label: nm(t.nickname) }))} /></div>
                  <div className="space-y-1"><Label className="text-xs">ห้อง</Label><NativeSelect value={nRoom} onChange={(e) => setNRoom(e.target.value)} placeholder="ยังไม่ระบุ" options={branch.rooms.map((r) => ({ value: r.id, label: nm(r.name) }))} /></div>
                </div>
                <label className="flex items-start gap-2 text-xs"><Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(!!v)} className="mt-0.5" /> ตกลงวัน/เวลากับครูและผู้ปกครองแล้ว <InfoTip text="ระบบตรวจครู/ห้องชน และวันหยุดให้ · คาบใหม่เป็นคาบเดี่ยว ใช้แพ็กเกจเดิมของนักเรียน" className="-mt-0.5" /></label>
              </div>
            )}
          </section>
        </div>
        </>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          {mode === "always"
            ? <Button disabled={!toClass} onClick={() => toClass && report(moveToClass(from.id, studentId, toClass, moveCount), (v) => `ย้ายแล้ว · ออก ${v.removed} คาบ · เข้า ${v.added} คาบ`) && onClose()}><CheckIcon /> {moveAll ? "ย้ายคลาสถาวร" : `ย้าย ${moveCount} คาบ`}</Button>
            : creating
            ? <Button disabled={!agreed || nMinutes < 5 || !nTeacher} onClick={createAndMove}><CheckIcon /> สร้างคาบและย้าย</Button>
            : <Button disabled={!pick} onClick={() => pick && report(move(from.id, studentId, pick), "ย้ายคาบแล้ว") && onClose()}><CheckIcon /> ยืนยัน</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** ตั้งแต่ครั้งนี้เป็นต้นไป — classes of the same subject in this branch, with what the move means for the package */
function ClassMovePicker({ from, studentId, value, onChange, entitlementTo }: { from: Session; studentId: ID; value: ID | null; onChange: (id: ID) => void; entitlementTo?: string }) {
  const classes = useStore((st) => st.classes)
  const sessions = useStore((st) => st.sessions)
  const now = useNow(30_000)
  const L = useLookup()
  const current = classes.find((k) => k.id === from.classId)
  // every open class of the branch — subject / grade / day / time are free (owner 2026-10-14); same subject first
  const same = (k: (typeof classes)[number]) => subjectsOf(from).some((x) => (k.subjects?.length ? k.subjects : [k.subject]).includes(x))
  const [q, setQ] = useState("")
  // owner 2026-11-04: filter the class list by day · subject · teacher
  const [dayF, setDayF] = useState("")
  const [subjF, setSubjF] = useState("")
  const [teacherF, setTeacherF] = useState("")
  const inBranch = classes.filter((k) => k.active && k.branchId === from.branchId && k.id !== from.classId)
  const classSubjects = (k: (typeof classes)[number]) => (k.subjects?.length ? k.subjects : [k.subject])
  const subjOptions = [...new Set(inBranch.flatMap(classSubjects))]
  const teacherOptions = [...new Set(inBranch.map((k) => k.teacherId).filter((x): x is ID => !!x))]
  const dayOptions = [...new Set(inBranch.map((k) => k.weekday))].sort((a, b) => (a + 6) % 7 - (b + 6) % 7)
  const options = inBranch
    .filter((k) => dayF === "" || k.weekday === Number(dayF))
    .filter((k) => !subjF || classSubjects(k).includes(subjF))
    .filter((k) => !teacherF || k.teacherId === teacherF)
    .filter((k) => !q.trim() || `${k.name} ${k.subject} ${k.grades.join(" ")} ${L.teacher(k.teacherId).label}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(same(b)) - Number(same(a)) || (a.weekday + 6) % 7 - (b.weekday + 6) % 7 || a.start.localeCompare(b.start))
  const picked = classes.find((k) => k.id === value)
  const ahead = (classId: ID) => sessions.filter((x) => x.classId === classId && x.date >= from.date && !x.cancelled && (!entitlementTo || x.date <= entitlementTo)).length
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* fixed filter bar — stays put while the class list below scrolls */}
      <div className="shrink-0 space-y-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาคลาส / วิชา / ชั้น / ครู" />
        <div className="grid grid-cols-3 gap-2">
          <NativeSelect value={dayF} onChange={(e) => setDayF(e.target.value)} placeholder="ทุกวัน" options={dayOptions.map((d) => ({ value: String(d), label: TH_DAYS_FULL[d] }))} />
          <NativeSelect value={subjF} onChange={(e) => setSubjF(e.target.value)} placeholder="ทุกวิชา" options={subjOptions.map((x) => ({ value: x, label: x }))} />
          <NativeSelect value={teacherF} onChange={(e) => setTeacherF(e.target.value)} placeholder="ครูทุกคน" options={teacherOptions.map((t) => ({ value: t, thumb: personThumb(useStore.getState().staff.find((x) => x.id === t)), label: L.teacher(t).label }))} />
        </div>
        {current && <p className="text-xs text-muted-foreground">คลาสเดิม: <b className="text-foreground">{nm(current.name)}</b> · ทุก{TH_DAYS_FULL[current.weekday]} {current.start}–{endTime(current.start, current.minutes)}</p>}
      </div>
      {/* px/py so a selected card's ring-2 isn't clipped by the scroll container */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-0.5 py-1">
      {options.length === 0 && <Empty>ไม่พบคลาส — ลองปรับตัวกรอง หรือสร้างคลาสใหม่ที่หน้า คลาส</Empty>}
      {options.map((k) => {
        const check = canMoveToClass(from, k, studentId, now, L.student(studentId)?.grade)
        const cap = classCapacity(k)
        return (
          <OptionCard on={value === k.id} key={k.id} disabled={!check.ok} onClick={() => onChange(k.id)} title={check.ok ? undefined : check.error}
            className={cn("items-center [&>span:first-child]:mt-0", !check.ok && "cursor-not-allowed opacity-50")}>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{nm(k.name)}</span>
              <span className="block text-xs text-muted-foreground">ทุก{TH_DAYS_FULL[k.weekday]} {k.start}–{endTime(k.start, k.minutes)} · {L.teacher(k.teacherId).label} · {k.studentIds.length}/{cap} คน{!check.ok ? ` · ${check.error}` : check.warnings?.length ? ` · ${check.warnings[0]}` : ""}</span>
            </span>
            {k.grades.slice(0, 2).map((g) => <span key={g} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", gradeTone(g))}>{g}</span>)}
          </OptionCard>
        )
      })}
      {picked && (
        <p className="rounded-2xl bg-info-soft/60 p-3 text-sm text-info-ink">
          มีผลตั้งแต่ <b>{fmtDate(from.date, { weekday: true })}</b> — ออกจากคาบที่ยังไม่เริ่มของคลาสเดิม แล้วเข้าทุกคาบของ <b>{nm(picked.name)}</b>
          {entitlementTo ? <> · แพ็กเกจจบ <b>{fmtDate(entitlementTo, { year: true })}</b> เหมือนเดิม — คลาสใหม่มี <b>{ahead(picked.id)} คาบ</b> ก่อนวันจบ</> : null}
          <span className="mt-1 block text-xs opacity-80">บันทึกลง Log ทุกครั้ง: ใครย้าย · เมื่อไร · จากไหน ไปไหน</span>
        </p>
      )}
      </div>
    </div>
  )
}

function RemoveDialog({ s, studentId, onClose }: { s: Session; studentId: ID; onClose: () => void }) {
  const removeOne = useStore((st) => st.removeStudentFromSession)
  const removeClass = useStore((st) => st.removeStudentFromClass)
  // only a manager can take a student out of the whole class; a teacher removes them from this session only
  const canManage = useStore((st) => can(st.me(), "session.manage"))
  const L = useLookup()
  const [scope, setScope] = useState<MoveScope>("one")
  const name = L.student(studentId)?.nickname
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>เอา {name} ออกจากคลาส?</DialogTitle>
          <DialogDescription>เช่น เพิ่มมาผิดคน · ประวัติการเรียนและการเงินยังอยู่ครบ</DialogDescription>
        </DialogHeader>
        <ScopePick value={scope} onChange={setScope} hasClass={!!s.classId && canManage} one="เฉพาะคาบนี้" following="ออกจากคลาสนี้ (คาบนี้และคาบถัดไปทั้งหมด)" />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ไม่เอาออก</Button>
          <Button variant="destructive" onClick={() =>
            (scope === "following" && s.classId
              ? report(removeClass(s.classId, studentId), (v) => `เอา ${name} ออกจากคลาสแล้ว · ${v.removedFrom} คาบ`)
              : report(removeOne(s.id, studentId), `เอา ${name} ออกจากคาบนี้แล้ว`)) && onClose()}>
            <UserMinusIcon /> เอาออก
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Cancel just this session with a required remark (owner 2026-11-18: student no-show / unreachable) — soft cancel, kept as history */
function CancelSessionDialog({ s, onClose, onDone }: { s: Session; onClose: () => void; onDone: () => void }) {
  const cancel = useStore((st) => st.cancelSession)
  const [reason, setReason] = useState("")
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>ยกเลิกคาบนี้ (Cancel class)</DialogTitle>
          <DialogDescription>{fmtDate(s.date, { weekday: true })} {s.start}<br />คาบยังอยู่เป็นประวัติ (สถานะยกเลิก) และแจ้งทีมงาน</DialogDescription>
        </DialogHeader>
        <div className="space-y-1"><Label>Remark · เหตุผล *</Label><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น นักเรียนไม่มาเรียน ติดต่อผู้ปกครองไม่ได้" /></div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ไม่ยกเลิก</Button>
          <Button variant="destructive" disabled={!reason.trim()}
            onClick={() => report(cancel(s.id, reason.trim()), (v) => `ยกเลิกคาบแล้ว · นักเรียน ${v.students} คน`) && (onClose(), onDone())}>
            <BanIcon /> ยืนยันยกเลิกคาบ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Delete: this session (cancel with reason, team notified) or the whole class (every session not started yet) */
function DeleteDialog({ s, canCancel, onClose, onDone }: { s: Session; canCancel: boolean; onClose: () => void; onDone: () => void }) {
  const cancel = useStore((st) => st.cancelSession)
  const deactivate = useStore((st) => st.deactivateClass)
  const klass = useStore((st) => st.classes.find((c) => c.id === s.classId))
  const [what, setWhat] = useState<"session" | "class">(canCancel ? "session" : "class")
  const [reason, setReason] = useState("")
  const [q] = useState(() => [2 + Math.floor(Math.random() * 7), 2 + Math.floor(Math.random() * 7)])
  const [answer, setAnswer] = useState("")
  const mathOk = Number(answer) === q[0] + q[1]
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>ลบ</DialogTitle>
          <DialogDescription>ระบบแจ้งทีมงานให้ติดต่อผู้ปกครอง · ประวัติที่เรียนไปแล้วยังอยู่</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <OptionCard on={what === "session"} disabled={!canCancel} onClick={() => setWhat("session")}>
            <b>ยกเลิกคาบนี้</b> · {fmtDate(s.date, { weekday: true })} {s.start} · นักเรียน {s.studentIds.length} คน{!canCancel && " (คาบเริ่มไปแล้ว)"}
          </OptionCard>
          {klass?.active && (
            <OptionCard on={what === "class"} onClick={() => setWhat("class")} className="aria-checked:border-danger aria-checked:bg-danger-soft/40 aria-checked:hover:bg-danger-soft/40">
              <b>ลบทั้งคลาส {nm(klass.name)}</b> · ยกเลิกทุกคาบที่ยังไม่เริ่ม
            </OptionCard>
          )}
        </div>
        <div className="space-y-1"><Label>เหตุผล *</Label><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ครูป่วย / ปิดคลาสเพราะนักเรียนไม่พอ" /></div>
        {what === "class" && (
          <div className="space-y-1"><Label>ยืนยัน: {q[0]} + {q[1]} = ?</Label><Input inputMode="numeric" value={answer} onChange={(e) => setAnswer(e.target.value)} /></div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ไม่ลบ</Button>
          <Button variant="destructive" disabled={!reason.trim() || (what === "class" && !mathOk)}
            onClick={() => (what === "session"
              ? report(cancel(s.id, reason), (v) => `ยกเลิกคาบแล้ว · นักเรียน ${v.students} คน`)
              : report(deactivate(klass!.id, reason), (v) => `ลบคลาสแล้ว · ยกเลิก ${v.cancelled} คาบ`)) && (onClose(), onDone())}>
            <BanIcon /> ยืนยันลบ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Summary right under a present student (owner 2026-09-29) — text is owned by the dialog for multi-select submit */
/**
 * owner 2026-11-26: what the row shows once the Summary card is closed — the same quiet style as a Note: the lesson (book · topic ·
 * detail) and the Student Summary text, at most 3 lines with "อ่านเพิ่มเติม" / "ย่อ".
 */
function SummaryPreview({ summary }: { summary: LessonSummary }) {
  const books = useStore((st) => st.lessonBooks)
  const topics = useStore((st) => st.lessonTopics)
  const [expanded, setExpanded] = useState(false)
  const [overflow, setOverflow] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  const text = summary.text.trim()
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !expanded) setOverflow(el.scrollHeight > el.clientHeight + 1)
  }, [text, expanded])
  const lesson = [books.find((b) => b.id === summary.bookId)?.name, topics.find((t) => t.id === summary.topicId)?.name].filter(Boolean).join(" · ")
  if (!lesson && !summary.detail?.trim() && !text) return null
  // owner 2026-11-26: one soft block, each part stacked as Header over Body (no side-by-side); always starts collapsed (3 lines)
  return (
    <div className="space-y-2.5 rounded-xl bg-muted/40 px-3 py-2.5 text-xs leading-relaxed">
      {(lesson || summary.detail?.trim()) && (
        <div className="space-y-0.5">
          <p className="font-medium text-muted-foreground">Lesson</p>
          <p className="min-w-0 text-foreground/90">{lesson}{lesson && summary.detail?.trim() ? " · " : ""}{summary.detail?.trim()}</p>
        </div>
      )}
      {text && (
        <div className="space-y-0.5">
          <p className="font-medium text-muted-foreground">Student</p>
          <p ref={ref} className={cn("min-w-0 whitespace-pre-wrap text-foreground/90", !expanded && "line-clamp-3")}>{text}</p>
          {(overflow || expanded) && (
            <Button variant="link" size="inline" type="button" className="text-xs text-muted-foreground" onClick={() => setExpanded((v) => !v)}>{expanded ? "ย่อ" : "อ่านเพิ่มเติม"}</Button>
          )}
        </div>
      )}
    </div>
  )
}

/** owner 2026-11-26: "ใช้กับ N คน" — a popup list (tick one, several, or all) for sharing a Lesson / Student Summary with the other students */
function LinkPicker({ studentId, candidates, linked, setLinked, disabled, noteOf, blocked }: {
  studentId: ID; candidates: ID[]; linked: Set<ID>; setLinked: (s: Set<ID>) => void; disabled?: boolean
  /** a small remark behind a name (e.g. "มีบันทึกอยู่แล้ว") */
  noteOf?: (sid: ID) => string | undefined
  /** can't be ticked (e.g. its summary is already approved / sent) */
  blocked?: (sid: ID) => string | undefined
}) {
  const L = useLookup()
  const open = candidates.filter((sid) => !blocked?.(sid))
  const allOn = open.length > 0 && open.every((sid) => linked.has(sid))
  const toggle = (sid: ID) => { const n = new Set(linked); if (n.has(sid)) n.delete(sid); else n.add(sid); n.add(studentId); setLinked(n) }
  if (candidates.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" type="button" disabled={disabled} className="gap-1.5" />}>
        <UsersRoundIcon /> {tx("ใช้กับ {0} คน", [linked.size])} <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuCheckboxItem checked={allOn} onCheckedChange={(v) => setLinked(new Set(v ? [studentId, ...open] : [studentId]))}>{tx("ทั้งหมด ({0})", [open.length + 1])}</DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked disabled>{nm(L.student(studentId)?.nickname)} · {tx("คนนี้")}</DropdownMenuCheckboxItem>
        {candidates.map((sid) => {
          const why = blocked?.(sid)
          const note = noteOf?.(sid)
          return (
            <DropdownMenuCheckboxItem key={sid} checked={linked.has(sid)} disabled={!!why} onCheckedChange={() => toggle(sid)}>
              <span className="flex flex-col"><span>{nm(L.student(sid)?.nickname)}</span>{(why || note) && <span className={cn("text-2xs font-normal", why ? "text-muted-foreground" : "text-warning")}>{why ?? note}</span>}</span>
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * owner 2026-11-26 — Lesson Summary: what was taught (Book / Topic / Detail). It is the class's memory, so it is editable at any
 * time (never locked by approval) and needs no approval. Written once for one student, it can be LINKED to other students of the
 * session; editing it changes everyone linked. Unlink = that student keeps a copy and edits it on their own.
 */
function LessonPart({ session, studentId, canEdit }: { session: Session; studentId: ID; canEdit: boolean }) {
  const books = useStore((st) => st.lessonBooks)
  const topics = useStore((st) => st.lessonTopics)
  const summaries = useStore((st) => st.summaries)
  const sessions = useStore((st) => st.sessions)
  const attendance = useStore((st) => st.attendance)
  const leaves = useStore((st) => st.leaves)
  const addBook = useStore((st) => st.addLessonBook)
  const addTopic = useStore((st) => st.addLessonTopic)
  const saveLesson = useStore((st) => st.saveLesson)
  const unlinkLesson = useStore((st) => st.unlinkLesson)
  const mine = summaries.find((x) => x.sessionId === session.id && x.studentId === studentId)
  const group = mine?.lessonLink ? summaries.filter((x) => x.sessionId === session.id && x.lessonLink === mine.lessonLink).map((x) => x.studentId) : [studentId]
  const [lesson, setLesson] = useState<SummaryLesson>(() => mine?.bookId || mine?.topicId || mine?.detail
    ? { bookId: mine.bookId, topicId: mine.topicId, detail: mine.detail ?? "" }
    : { ...Les.suggestLesson(studentId, summaries, new Map(sessions.map((x) => [x.id, x.date])), topics), detail: "" })
  const [linked, setLinked] = useState<Set<ID>>(() => new Set(group))
  // owner 2026-11-26: once saved it shows as a Preview (what was taught) — "แก้ไข" reopens the form; nothing saved yet opens straight into the form
  const hasSaved = !!(mine?.bookId || mine?.topicId || mine?.detail?.trim())
  const [editing, setEditing] = useState(!hasSaved)
  const [managing, setManaging] = useState<"book" | "topic" | null>(null)
  const candidates = session.studentIds.filter((sid) => sid !== studentId && Att.isEffectivelyPresent(session, sid, attendance, leaves))
  const hasContent = (sid: ID) => { const x = summaries.find((y) => y.sessionId === session.id && y.studentId === sid); return !!(x && (x.bookId || x.topicId || x.detail?.trim())) }
  const overwrites = [...linked].filter((sid) => sid !== studentId && !group.includes(sid) && hasContent(sid)).length
  const branchBooks = Les.booksOf(session.branchId, books)
  const bookTopics = lesson.bookId ? Les.topicsOf(lesson.bookId, topics) : []
  const save = () => { if (report(saveLesson(session.id, studentId, lesson, [...linked, studentId]), `บันทึก Lesson Summary แล้ว${linked.size > 1 ? ` · ใช้ร่วมกัน ${linked.size} คน` : ""}`)) setEditing(false) }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium">Lesson Summary</span>
        <Pill tone="gray" title="บันทึกว่าสอนอะไร — ไม่ต้องอนุมัติ แก้ได้ทุกเวลา">แก้ได้เสมอ</Pill>
        {group.length > 1 && <Pill tone="blue"><LinkIcon className="size-3" /> ใช้ร่วมกับ {group.length - 1} คน</Pill>}
      </div>
      {!editing ? (
        // owner 2026-11-26: แก้ไข sits on the same line as the content, at the end
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5 text-sm">
            {(mine?.bookId || mine?.topicId) && <p className="flex items-center gap-1.5"><BookOpenIcon className="size-3.5 shrink-0 text-muted-foreground" />{nm(books.find((b) => b.id === mine.bookId)?.name ?? "—")}{mine.topicId && ` · ${nm(topics.find((t) => t.id === mine.topicId)?.name ?? "")}`}</p>}
            {mine?.detail && <p className="text-muted-foreground">{mine.detail}</p>}
          </div>
          {canEdit && <Button size="xs" variant="outline" type="button" className="shrink-0" onClick={() => setEditing(true)}><PencilIcon /> แก้ไข</Button>}
        </div>
      ) : (
        <>
      <div className="grid gap-2 sm:grid-cols-2">
        <CatalogCombo label="Book · หนังสือ" items={branchBooks} value={lesson.bookId} placeholder="Book · เลือก/พิมพ์ชื่อหนังสือ" disabled={!canEdit}
          onChange={(bookId) => setLesson((l) => ({ ...l, bookId, topicId: undefined }))}
          onCreate={(name) => addBook(session.branchId, name)} onManage={() => setManaging("book")} />
        <CatalogCombo label="Lesson Topic · บทเรียน" items={bookTopics} value={lesson.topicId} disabled={!canEdit || !lesson.bookId} placeholder={lesson.bookId ? "Lesson Topic · เลือก/พิมพ์บทเรียน" : "Lesson Topic · เลือกหนังสือก่อน"}
          onChange={(topicId) => setLesson((l) => ({ ...l, topicId }))}
          onCreate={(name) => addTopic(lesson.bookId!, name)} onManage={() => setManaging("topic")} />
      </div>
      <Input style={{ fontSize: "0.875rem" }} className="border-transparent bg-input/50" disabled={!canEdit} value={lesson.detail ?? ""} onChange={(e) => setLesson((l) => ({ ...l, detail: e.target.value }))} placeholder="Lesson Detail · เช่น หน้า 12–15 แบบฝึกหัด 2.1" aria-label="Lesson Detail" />
      <div className="flex flex-wrap items-center gap-2">
        <LinkPicker studentId={studentId} candidates={candidates} linked={linked} setLinked={setLinked} disabled={!canEdit} noteOf={(sid) => (!group.includes(sid) && hasContent(sid) ? "มีบันทึกอยู่แล้ว" : undefined)} />
        {group.length > 1 && canEdit && (
          <Button variant="ghost" type="button" title="แยกคนนี้ออกจากกลุ่ม — เก็บเนื้อหาไว้เป็นของตัวเอง แล้วแก้แยกได้"
            onClick={() => { if (report(unlinkLesson(session.id, studentId), "แยกออกจากกลุ่มแล้ว — แก้แยกได้")) setLinked(new Set([studentId])) }}>
            <UnlinkIcon /> แยกออกจากกลุ่ม
          </Button>
        )}
        <span className="ml-auto flex gap-1.5">
          {hasSaved && <Button variant="outline" type="button" onClick={() => { setEditing(false); setLesson({ bookId: mine?.bookId, topicId: mine?.topicId, detail: mine?.detail ?? "" }); setLinked(new Set(group)) }}>ยกเลิก</Button>}
          <Button disabled={!canEdit} onClick={save}>Save</Button>
        </span>
      </div>
        </>
      )}
      {overwrites > 0 && <p className="text-2xs text-warning">จะเขียนทับหนังสือ / บทเรียนที่ {overwrites} คนบันทึกไว้แล้ว</p>}
      {managing && <CatalogManager kind={managing} items={managing === "book" ? branchBooks : bookTopics} onClose={() => setManaging(null)} />}
    </div>
  )
}

function SummaryInline({ session, sessionId, studentId, summary, viewOnly, text, setText, historyCount = 0, onHistory }: { session: Session; sessionId: ID; studentId: ID; summary?: LessonSummary; viewOnly: boolean; text: string; setText: (t: string) => void; historyCount?: number; onHistory?: () => void }) {
  const now = useNow(60_000)
  const me = useStore((s) => s.me())
  const staff = useStore((s) => s.staff)
  const approve = useStore((s) => s.approveSummary)
  const requestChanges = useStore((s) => s.requestSummaryChanges)
  const send = useStore((s) => s.sendSummary)
  const [note, setNote] = useState("")
  const [asking, setAsking] = useState(false)
  // owner 2026-11-26: the Student Summary can be shared with other students too (same link / unlink idea as the Lesson Summary)
  const allSummaries = useStore((st) => st.summaries)
  const attendance = useStore((st) => st.attendance)
  const leaves = useStore((st) => st.leaves)
  const saveShared = useStore((st) => st.saveSummaryShared)
  const unlinkStudent = useStore((st) => st.unlinkStudentSummary)
  const smOf = (sid: ID) => allSummaries.find((x) => x.sessionId === sessionId && x.studentId === sid)
  const group = summary?.studentLink ? allSummaries.filter((x) => x.sessionId === sessionId && x.studentLink === summary.studentLink).map((x) => x.studentId) : [studentId]
  const [linked, setLinked] = useState<Set<ID>>(() => new Set(group))
  const candidates = session.studentIds.filter((sid) => sid !== studentId && Att.isEffectivelyPresent(session, sid, attendance, leaves))
  const lockedWhy = (sid: ID) => { const st = smOf(sid)?.status; return st === "submitted" ? "รออนุมัติ — ใช้ร่วมไม่ได้" : st === "approved" || st === "sent" ? "อนุมัติ/ส่งแล้ว — ใช้ร่วมไม่ได้" : undefined }
  const saveText = (submit: boolean) => {
    const r = saveShared(sessionId, studentId, text, submit, [...linked].filter((sid) => sid === studentId || !lockedWhy(sid)))
    if (!r.ok) return report(r, "")
    report(r, (v) => `${submit ? "ส่งให้ผู้อนุมัติแล้ว" : "บันทึกร่างแล้ว"}${linked.size > 1 ? ` · ใช้ร่วมกัน ${linked.size - v.skipped} คน` : ""}`)
    return true
  }
  // owner 2026-11-26: a record that only carries the Lesson Summary (no feedback written yet) is not a Student Summary yet
  const written = summary && (summary.text.trim() || summary.status !== "draft") ? summary : undefined
  const status = summary?.status
  const editable = !viewOnly && (!status || status === "draft" || status === "changes_requested")
  // owner 2026-11-13: once there's something saved, the form collapses to a one-glance Preview (saves space in a long
  // list) — "แก้ไข" reopens it. A brand-new summary (nothing saved yet) has nothing to preview, so it opens straight
  // into the form. Re-collapses itself after the next Save Draft.
  const hasSaved = !!summary?.text.trim()
  const [forceOpen, setForceOpen] = useState(false)
  const showForm = editable && (forceOpen || !hasSaved)
  const lastChange = summary?.history.findLast((h) => h.action === "request_changes")
  const who = (id: ID) => staff.find((x) => x.id === id)?.nickname ?? "?"
  const tone = status === "approved" ? "green" : status === "submitted" ? "amber" : status === "changes_requested" ? "red" : status === "sent" && !Sum.keptOnly(summary!) ? "blue" : "gray"

  return (
    // owner 2026-11-02: no card frame, no divider line — full-width, clean
    <div className="space-y-2 pt-1">
      {/* narrow: title+status over the due/editor line · wide (room enough): one row, info left and right */}
      <div className="space-y-0.5 sm:flex sm:items-center sm:justify-between sm:gap-3 sm:space-y-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium">Student Summary</span>
          <Pill tone={tone}>{Sum.summaryLabel(written)}</Pill>
        </div>
        {/* owner 2026-11-04: editor stamp first, the send-deadline LAST — so the deadline's colour/width never shifts the stamp out of line */}
        <div className="flex flex-wrap items-center gap-x-2 text-2xs text-muted-foreground">
          {written && <span>{who(written.lastEditorId)} · {fmtDateTime(written.history[written.history.length - 1]?.at ?? new Date().toISOString())}</span>}
        </div>
      </div>
      {status === "changes_requested" && lastChange?.note && <p className="mb-1.5 rounded-md bg-danger-soft/60 p-2 text-xs text-danger-ink">ขอแก้: {lastChange.note}</p>}
      {showForm ? (
        <div className="space-y-2 pt-1">
          <Textarea style={{ fontSize: "0.875rem" }} className="rounded-2xl border-transparent bg-input/50" value={text} onChange={(e) => setText(e.target.value)} placeholder="Feedback Summary · พัฒนาการ / สิ่งที่ทำได้ดี / สิ่งที่ต้องฝึกเพิ่ม" rows={3} aria-label="Feedback Summary" />
          {/* owner 2026-11-02: the 1–5 "understanding" picker removed from the quick inline summary */}
          {!hasEnded(session, now) && <p className="text-2xs text-muted-foreground">ส่งอนุมัติได้หลังคาบเรียนจบ — ระหว่างนี้บันทึกร่างไว้ก่อนได้</p>}
        </div>
      ) : (
        <div className="space-y-0.5 text-sm">
          {summary?.subjectLevels && Object.keys(summary.subjectLevels).length > 0
            ? <p className="text-xs text-muted-foreground">ความเข้าใจ {Object.entries(summary.subjectLevels).map(([k, v]) => `${k} ${v}/5`).join(" · ")}</p>
            : summary?.level && <p className="text-xs text-muted-foreground">ความเข้าใจ {summary.level}/5 · {LEVEL_LABEL[summary.level]}</p>}
          <p className="whitespace-pre-wrap">{summary?.text || "ยังไม่มีสรุป"}</p>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
        {showForm ? (
          <>
            <LinkPicker studentId={studentId} candidates={candidates} linked={linked} setLinked={setLinked} blocked={lockedWhy}
              noteOf={(sid) => (!group.includes(sid) && smOf(sid)?.text.trim() && smOf(sid)?.text !== text ? "มีสรุปอยู่แล้ว (จะเขียนทับ)" : undefined)} />
            {group.length > 1 && (
              <Button variant="ghost" type="button" title="แยกคนนี้ออกจากกลุ่ม — เก็บข้อความไว้เป็นของตัวเอง แล้วแก้แยกได้"
                onClick={() => { if (report(unlinkStudent(sessionId, studentId), "แยกออกจากกลุ่มแล้ว — แก้แยกได้")) setLinked(new Set([studentId])) }}><UnlinkIcon /> แยกออกจากกลุ่ม</Button>
            )}
            {/* history hugs the left gutter · Save only as wide as it needs · Send fills to the right gutter */}
            {historyCount > 0 && onHistory && (
              <Button variant="ghost" size="icon-s" aria-label={`ประวัติสรุป ${historyCount} ครั้ง`} title={`ประวัติสรุป ${historyCount} ครั้ง`}
                className="mr-auto text-muted-foreground" onClick={onHistory}>
                <HistoryIcon />
              </Button>
            )}
            <Button variant="outline" className="ml-auto shrink-0" onClick={() => { if (saveText(false)) setForceOpen(false) }}>Save Draft</Button>
            {/* owner 2026-11-02: can only submit once the class has ended — draft before that */}
            <Button disabled={!text.trim() || !hasEnded(session, now)} title={!hasEnded(session, now) ? "ส่งได้หลังคาบเรียนจบแล้ว" : undefined} onClick={() => saveText(true)}><SendIcon /> {status === "changes_requested" ? "ส่งอีกครั้ง" : "ส่งอนุมัติ"}</Button>
          </>
        ) : editable && (
          // owner 2026-11-13: collapsed Preview — เขียน/บันทึกไว้แล้ว, "แก้ไข" reopens the form
          <>
            {historyCount > 0 && onHistory && (
              <Button variant="ghost" size="icon-s" aria-label={`ประวัติสรุป ${historyCount} ครั้ง`} title={`ประวัติสรุป ${historyCount} ครั้ง`}
                className="mr-auto text-muted-foreground" onClick={onHistory}>
                <HistoryIcon />
              </Button>
            )}
            {/* owner 2026-11-26: แก้ไข on the same line as the history icon */}
            <Button variant="outline" onClick={() => setForceOpen(true)}><PencilIcon /> แก้ไข</Button>
            </>
        )}
        {status === "submitted" && can(me, "summary.approve") && summary && !Sum.canApprove(summary, me).ok && (
          <>
            <span className="mr-auto self-center text-xs text-muted-foreground">คุณเป็นคนเขียน/แก้ล่าสุด — ต้องให้คนอื่นอนุมัติ</span>
            {Sum.canForceApprove(summary, me, "x").ok && <ForceApprove onForce={(remark) => approve(summary.id, remark)} success="Force Approve แล้ว — แจ้งทั้งสาขา + Director" />}
          </>
        )}
        {status === "submitted" && summary && Sum.canApprove(summary, me).ok && (
          <>
            <Button variant="outline" onClick={() => setAsking(true)}><XIcon /> ขอแก้ไข</Button>
            {/* owner 2026-11-13: outline, same weight as the list chip's version — "ส่งผู้ปกครอง" below is the only filled
                button in this flow, the one step that actually leaves the building */}
            <Button variant="tonal" onClick={() => report(approve(summary.id), "อนุมัติแล้ว — ยังไม่ได้ส่งผู้ปกครอง")}><CheckIcon /> อนุมัติ</Button>
          </>
        )}
        {status === "approved" && can(me, "summary.approve") && summary && (
          <>
            <Button onClick={() => report(send(summary.id), (v) => (v.delivered ? "ส่งผู้ปกครองทาง LINE แล้ว" : "ส่งแล้ว — ผู้ปกครองยังไม่ได้ผูก LINE · เก็บไว้ในแอปผู้ปกครองและ History"))}><SendIcon /> ส่งผู้ปกครอง</Button>
          </>
        )}
      </div>
      {asking && summary && (
        <div className="mt-1.5 space-y-1.5">
          <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="บอกครูว่าต้องแก้อะไร (จำเป็น)" rows={2} className="bg-background" />
          <div className="flex justify-end gap-1.5">
            <Button variant="ghost" onClick={() => setAsking(false)}>ยกเลิก</Button>
            <Button disabled={!note.trim()} onClick={() => report(requestChanges(summary.id, note), "ส่งกลับให้ครูแก้แล้ว") && setAsking(false)}>ส่งกลับ</Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Teacher on leave (owner 2026-09-30): a substitute teaches this session, or it is cancelled and every student's
 *  package end moves out by one class. */
function TeacherLeaveDialog({ s, onClose }: { s: Session; onClose: () => void }) {
  const staff = useStore((st) => st.staff)
  const act = useStore((st) => st.teacherLeave)
  const L = useLookup()
  const [reason, setReason] = useState("")
  const [mode, setMode] = useState<"sub" | "cancel">("sub")
  const [subId, setSubId] = useState("")
  // regular teachers first, then part-time ones (owner 2026-09-30: a part-time teacher can cover)
  const teachers = staff.map((t) => staffAt(t, s.branchId)).filter((t) => t.active && t.roles.includes("teacher") && t.branchIds.includes(s.branchId) && t.id !== s.teacherId)
    .sort((a, b) => Number(!!a.partTime) - Number(!!b.partTime))
  const teaches = (t: (typeof teachers)[number]) => subjectsOf(s).every((x) => t.subjects.includes(x))
  const submit = () => report(act(s.id, { reason, substituteId: mode === "sub" ? subId || null : null }),
    (v) => (mode === "sub" ? `${L.teacher(subId).label} สอนแทนแล้ว` : `ยกเลิกคาบแล้ว · เลื่อนวันจบคอร์สให้นักเรียน ${v.extended} คน`)) && onClose()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>{L.teacher(s.teacherId).label} ลา</DialogTitle>
          <DialogDescription>{sj(s.subject)} · {fmtDate(s.date, { weekday: true })} {s.start}–{endTime(s.start, s.minutes)} · นักเรียน {s.studentIds.length} คน</DialogDescription>
        </DialogHeader>
        <LeaveReasonPicker onChange={setReason} />
        <div className="grid gap-2">
          {([["sub", "มีครูสอนแทน", "นักเรียนเรียนตามปกติ"], ["cancel", "ไม่มีครูสอนแทน — ยกเลิกคาบ", "วันเรียนจบของนักเรียนทุกคนเลื่อนออกไป 1 คาบ"]] as const).map(([k, label, hint]) => (
            <OptionCard on={mode === k} key={k} onClick={() => setMode(k)}
              className={cn(k === "cancel" && "aria-checked:border-danger aria-checked:bg-danger-soft/40 aria-checked:hover:bg-danger-soft/40")}>
              <p className="flex items-center gap-1 text-sm font-medium">{label}<InfoTip text={hint} /></p>
            </OptionCard>
          ))}
        </div>
        {mode === "sub" && (
          <NativeSelect value={subId} onChange={(e) => setSubId(e.target.value)} placeholder="เลือกครูสอนแทน"
            options={[...teachers.filter(teaches), ...teachers.filter((t) => !teaches(t))].map((t) => ({ value: t.id, label: `${nm(t.nickname)}${t.partTime ? " · Part-time" : ""}${teaches(t) ? "" : ` (ไม่ได้สอน${sj(s.subject)})`}` }))} />
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button variant={mode === "cancel" ? "destructive" : "default"} disabled={!reason.trim() || (mode === "sub" && !subId)} onClick={submit}>
            {mode === "sub" ? "ให้ครูสอนแทน" : "ยกเลิกคาบ + เลื่อนวันจบ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EditSessionDialog({ id, onClose }: { id: ID; onClose: () => void }) {
  const s = useStore((st) => st.sessions.find((x) => x.id === id)!)
  const staff = useStore((st) => st.staff)
  const edit = useStore((st) => st.editSession)
  const branch = useBranch()
  const [date, setDate] = useState(s.date)
  const [start, setStart] = useState(s.start)
  const [teacherId, setTeacherId] = useState(s.teacherId ?? "")
  const [roomId, setRoomId] = useState(s.roomId ?? "")
  // owner 2026-12-21: say what the change runs into BEFORE saving (teacher / room clash, closed day, students double-booked)
  const allSessions = useStore((st) => st.sessions)
  const holidays = useStore((st) => st.holidays)
  const L = useLookup()
  const router = useRouter()
  const dirty = date !== s.date || start !== s.start || (teacherId || null) !== s.teacherId || (roomId || null) !== s.roomId
  const next = { ...s, date, start, teacherId: teacherId || null, roomId: roomId || null }
  const after = allSessions.map((x) => (x.id === id ? next : x))
  const sbranch = useStore((st) => st.branches.find((b) => b.id === s.branchId)) ?? branch
  const found: { text: string; level: "block" | "warn" | "override" }[] = []
  if (dirty) {
    for (const c of introducedConflicts(allSessions, after, [id], sbranch, staff, ["teacher", "room", "rooms_full"]).added) found.push({ text: c.message, level: "block" })
    if (isHoliday(date, s.branchId, holidays)) found.push({ text: "วันนี้เป็นวันหยุดของสาขา", level: "override" })
    else { const p = slotProblem(sbranch, date, start, s.minutes); if (p) found.push({ text: `${p} — ${fmtDate(date, { weekday: true })} ${start}`, level: "override" }) }
    if (teacherId && teacherId !== s.teacherId) {
      const t = staff.find((x) => x.id === teacherId)
      if (t && !subjectsAt(t, s.branchId).includes(s.subject)) found.push({ text: `${t.nickname} ไม่ได้สอนวิชา ${s.subject}`, level: "override" })
    }
    for (const c of studentClashes(after, [id])) found.push({ text: `${nm(L.student(c.studentId)?.nickname)} เรียน ${c.withSubject} เวลาเดียวกัน`, level: "override" })
    if (s.studentIds.length > 0 && (date !== s.date || start !== s.start)) found.push({ text: `เวลาเรียนเปลี่ยนสำหรับนักเรียน ${s.studentIds.length} คน — อย่าลืมแจ้งผู้ปกครอง`, level: "warn" })
  }
  if (!teacherId) found.push({ text: "ต้องเลือกครู — คาบที่ไม่มีครูสอนไม่ได้", level: "block" })
  const blocked = found.some((x) => x.level === "block")
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>แก้เฉพาะคาบนี้</DialogTitle>
          <DialogDescription>คาบอื่นของคลาสไม่เปลี่ยน · คาบนี้จะไม่ถูกทับเมื่อแก้ทั้งคลาส</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label>วันที่</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /><PeriodNote date={date} /></div>
          <div className="space-y-1"><Label>เวลาเริ่ม</Label><Input type="time" step={300} value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div className="space-y-1">
            <Label>ครู</Label>
            <NativeSelect value={teacherId} onChange={(e) => setTeacherId(e.target.value)} placeholder="เลือกครู"
              options={staff.map((t) => staffAt(t, branch.id)).filter((t) => t.active && t.roles.includes("teacher") && t.branchIds.includes(branch.id)).map((t) => ({ value: t.id, thumb: personThumb(t), label: nm(t.nickname) }))} />
          </div>
          <div className="space-y-1">
            <Label>ห้อง</Label>
            <NativeSelect value={roomId} onChange={(e) => setRoomId(e.target.value)} placeholder="ยังไม่ระบุ" options={branch.rooms.map((r) => ({ value: r.id, label: nm(r.name) }))} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">เดิม: {fmtDate(s.date, { weekday: true })} {s.start} → ใหม่: {fmtDate(date, { weekday: true })} {start}</p>
        {dirty && (
          <ul className="space-y-1.5 rounded-2xl border p-3 text-sm">
            {found.length === 0
              ? <li className="flex items-center gap-2 text-success"><CheckCircle2Icon className="size-4" /> ไม่พบคาบชน ไม่มีผลกระทบที่ต้องระวัง</li>
              : found.map((x, i) => <IssueLine key={i} issue={{ field: "", message: x.text, level: x.level }} />)}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" className="mr-auto" onClick={() => { onClose(); router.push(`/calendar?sessionId=${id}`) }}><CalendarDaysIcon /> ดูในปฏิทิน</Button>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button disabled={!dirty || blocked} onClick={() => report(edit(id, { date, start, teacherId: teacherId || null, roomId: roomId || null }), "แก้คาบนี้แล้ว") && onClose()}>บันทึก</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ScopePick({ value, onChange, hasClass, one, following }: { value: MoveScope; onChange: (v: MoveScope) => void; hasClass: boolean; one: string; following: string }) {
  if (!hasClass) return null
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {([["one", one], ["following", following]] as const).map(([k, label]) => (
        <OptionCard on={value === k} key={k} onClick={() => onChange(k)}>
          {label}
        </OptionCard>
      ))}
    </div>
  )
}

/** Change the primary teacher and/or add co-teachers — this session or this + following */
function TeachersDialog({ id, onClose }: { id: ID; onClose: () => void }) {
  const s = useStore((st) => st.sessions.find((x) => x.id === id)!)
  const staff = useStore((st) => st.staff)
  const update = useStore((st) => st.updateSessionTeachers)
  const branch = useBranch()
  const [sel, setSel] = useState({ ids: [s.teacherId, ...s.coTeacherIds].filter(Boolean) as string[], primaryId: s.teacherId ?? "" })
  const [scope, setScope] = useState<MoveScope>("one")
  const teachers = staff.map((t) => staffAt(t, branch.id)).filter((t) => t.active && t.roles.includes("teacher") && t.branchIds.includes(branch.id))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-lg">
        <DialogHeader>
          <DialogTitle>เปลี่ยน / เพิ่มครู</DialogTitle>
          <DialogDescription>เลือกได้หลายคน · กด ★ เพื่อเลือกครูหลัก · ระบบตรวจเวลาชนของครูทุกคน</DialogDescription>
        </DialogHeader>
        <TeacherPicker teachers={teachers} subject={s.subject} value={sel} onChange={setSel} />
        <ScopePick value={scope} onChange={setScope} hasClass={!!s.classId} one="เฉพาะคาบนี้" following="คาบนี้และคาบถัดไปทั้งหมด (อัปเดตคลาสด้วย)" />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button
            onClick={() =>
              report(update(id, sel.primaryId || null, sel.ids.filter((x) => x !== sel.primaryId), scope), (v) => `อัปเดตครูแล้ว ${v.changed} คาบ${v.kept ? ` (คงเดิม ${v.kept} คาบที่แก้แยก/เช็คชื่อแล้ว)` : ""}`) && onClose()
            }
          >
            บันทึก
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Add a student to this session (trial / make-up) or to the class from now on */
function AddStudentDialog({ id, onClose }: { id: ID; onClose: () => void }) {
  const s = useStore((st) => st.sessions.find((x) => x.id === id)!)
  const klass = useStore((st) => st.classes.find((c) => c.id === s.classId))
  const students = useStore((st) => st.students)
  const entitlements = useEntitlements()
  const add = useStore((st) => st.addStudentToSession)
  const branch = useBranch()
  const [scope, setScope] = useState<MoveScope>(s.classId ? "following" : "one")
  const ccOn = useStore((st) => creditCourseOn(st.system.settings))
  const [ask, setAsk] = useState<Student | null>(null)
  const [cc, setCc] = useState<Student | null>(null)
  const cap = classCapacity(klass)
  if (ask && klass?.courseId) {
    return (
      <>
        <Dialog open onOpenChange={(o) => !o && setAsk(null)}>
          <DialogContent className="lg:max-w-md">
            <DialogHeader>
              <DialogTitle>{nm(ask.nickname)} ยังไม่ได้จ่ายค่าเรียนคลาสนี้</DialogTitle>
              <DialogDescription>เพิ่มเข้าคลาสให้เรียนก่อนแล้วเก็บเงินทีหลังได้ — นักเรียนจะติดป้าย CC (Credit Course) ตามเก็บจาก Due date ของใบ</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:flex-col sm:items-stretch">
              <Button onClick={() => { setCc(ask); setAsk(null) }}>เรียนก่อนจ่าย (CC) — ใส่โน้ตนัดจ่าย</Button>
              <Button variant="outline" onClick={() => { if (report(add(id, ask.id, scope), (v) => `เพิ่ม ${ask.nickname} แล้ว ${v.changed} คาบ`)) onClose() }}>เพิ่มเข้าคลาสเฉยๆ (ไม่ติด CC)</Button>
              <Button variant="ghost" onClick={() => setAsk(null)}>ยกเลิก</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    )
  }
  if (cc && klass?.courseId) return <CreditCourseDialog studentId={cc.id} preset={{ classId: klass.id, startDate: s.date, courseId: klass.courseId }} onClose={onClose} />
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-lg">
        <DialogHeader>
          <DialogTitle>เพิ่มนักเรียน</DialogTitle>
          <DialogDescription>ตอนนี้ {s.studentIds.length}/{cap} คน{klass ? ` · คลาส ${nm(klass.name)} (${klass.grades.join(", ")})` : ""}</DialogDescription>
        </DialogHeader>
        <ScopePick value={scope} onChange={setScope} hasClass={!!s.classId} one="เฉพาะคาบนี้ (ทดลอง / ชดเชย)" following="เข้าคลาสถาวร (คาบนี้และถัดไป)" />
        <StudentSearch
          autoFocus
          students={students.filter((x) => x.branchId === branch.id)}
          exclude={s.studentIds}
          preferGrades={klass?.grades}
          onPick={(x) => {
            if (s.studentIds.length >= cap) return
            // owner 2026-12-02: a permanent join of a student who has not paid for this class = study first, pay later (CC) — ask, then the CC dialog opens ready-filled
            if (ccOn && scope === "following" && !s.trial && klass?.courseId && !Att.coveringEntitlement(x.id, s, entitlements)) { setAsk(x); return }
            if (report(add(id, x.id, scope), (v) => `เพิ่ม ${x.nickname} แล้ว ${v.changed} คาบ`)) onClose()
          }}
          renderMeta={(x) => (
            <span className="shrink-0 text-2xs text-warning">
              {!s.trial && !Att.coveringEntitlement(x.id, s, entitlements) ? "ยังไม่จ่ายค่าเรียน" : ""}
            </span>
          )}
        />
        {s.studentIds.length >= cap && <p className="text-xs text-danger">คาบนี้เต็มแล้ว ({cap} คน)</p>}
      </DialogContent>
    </Dialog>
  )
}

/** 1–5 "ความเข้าใจ" chips (owner 2026-10-14) — tap again to clear */
