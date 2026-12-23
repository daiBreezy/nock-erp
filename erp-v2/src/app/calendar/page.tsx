"use client"

import { inBranch, staffAt } from "@/domain/rules/permissions"
import { scopeOptions } from "@/components/app/branch-scope"
import { MenuSheet, SheetAction } from "@/components/app/menu-sheet"
import { NativeSelect } from "@/components/app/native-select"
import { RangeStepper, Page, PageHeader, Segmented } from "@/components/app/page-layout"
import { flushSync } from "react-dom"
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { MoreHorizontalIcon, AlertTriangleIcon, CalendarDaysIcon, ChevronDownIcon, ClipboardListIcon, PalmtreeIcon, FoldVerticalIcon, CircleHelpIcon, MousePointer2Icon, PlusIcon, Settings2Icon, UnfoldVerticalIcon, UserIcon, UsersIcon, SunIcon } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { BlocksDialog } from "@/components/calendar/blocks-dialog"
import { canEditBlocks } from "@/domain/rules/permissions"
import { SummaryPanel } from "@/components/calendar/summary-panel"
import { Pill } from "@/components/app/badges"
import { ClassDialog, type ClassPrefill } from "@/components/app/class-dialog"
import { TodayIcon } from "@/components/app/today-icon"
import { FilterBody, FilterMenu, filterCount, type FilterField } from "@/components/app/filter-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SessionSheet } from "@/components/app/session-sheet"
import { subjectColor } from "@/components/app/subject-color"
import { WORK_ORDER, WorkIcon } from "@/components/app/work-state"
import { KIND_ICON, kindOf, classTypeOf, RoomMeta, StudentsMeta } from "@/components/calendar/session-meta"
import { SessionListTable } from "@/components/calendar/session-list-table"
import { MoveDialog } from "@/components/calendar/move-dialog"
import { WeekTeacherBoard } from "@/components/calendar/week-teacher-board"
import type { CardData } from "@/components/calendar/class-card"
import { Button } from "@/components/ui/button"
import { addDays, dayShort, daysBetween, endTime, fmtDate, fmtMonth, fromMinutes, parseDate, toDateStr, toMinutes, weekdayOf } from "@/domain/dates"
import { can } from "@/domain/rules/permissions"
import { HUE } from "@/components/app/tags"
import { tx, nm } from "@/lib/i18n"
import { dayRange, emptyRuns, timeAxis, usedRange, findConflicts, isHoliday, periodsOn, sessionState, showsDay, WORK_LABEL, workState, type MoveTarget, type WorkState } from "@/domain/rules/scheduling"
import type { DateStr, Session } from "@/domain/types"
import { useBranch, useLookup, useNow, useQueryState } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { useConflictFix } from "@/store/conflict-fix"
import { useIsPhone, useSidePanel } from "@/hooks/use-mobile"
import { ConflictResolver } from "@/components/app/conflict-resolver"
import { sessionKindLabel } from "@/domain/rules/forms"
import { GradeChips } from "@/components/app/grade-chips"
import { removedWithClass, subjectsOf } from "@/domain/rules/scheduling"
import { CountdownPills, usePeriodCountdown } from "@/components/app/period-countdown"

/** "board" = "วัน" (default): two ways to look at days, switchable — the teacher × block table for the whole week, or
 *  the original single-day board (lanes by teacher/room, drag & drop) — owner 2026-09-30 */
type View = "week" | "board" | "month" | "list"
const HOUR_PX = 56
/** owner 2026-12-21: the week calendar's zoom steps */
const CAL_ZOOM = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]
/** owner 2026-10-15: the week grid stretches its hours to fill the screen — no empty space under the calendar */
const HourPx = createContext(HOUR_PX)
/** the height left between this element's top and the bottom of the window (minus the page's bottom padding) */
function useFillHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [h, setH] = useState<number | null>(null)
  useLayoutEffect(() => {
    // owner 2026-12-21: on a phone the table runs to the bottom edge (no 24px gap) and re-fits whenever what is above it changes height (the Nav / toolbar mount after this first measure)
    const fit = () => { if (ref.current) setH(Math.max(0, window.innerHeight - (ref.current.getBoundingClientRect().top + window.scrollY) - (window.innerWidth < 640 ? 0 : 24))) }
    fit()
    const ro = new ResizeObserver(fit)
    if (ref.current?.parentElement) ro.observe(ref.current.parentElement)
    window.addEventListener("resize", fit)
    return () => { ro.disconnect(); window.removeEventListener("resize", fit) }
  }, [])
  return [ref, h] as const
}
// owner 2026-12-21: the time axis is the brand's usual class hours (Liclass 16–19 · Nockacademy 10–20), widened to fit any class in view — WeekView provides it
const DayRange = createContext<{ start: number; end: number; runs: { start: number; end: number }[] }>({ start: 8 * 60, end: 22 * 60, runs: [] })
/** a folded stretch of empty hours keeps this much height (px) */
const FOLD_GAP = 18
/** the thin vertical line on the right edge of a crowded group (= more classes hidden; no text) — its width (px) */
const MORE_W = 6
/** the sticky hour gutter of the week / day grid (px, = w-12) — it never scales with zoom */
const GUTTER_W = 48
function useAxis() {
  const hourPx = useContext(HourPx)
  const { start, end, runs } = useContext(DayRange)
  return useMemo(() => ({ start, end, hourPx, ...timeAxis({ start, end }, runs, hourPx, FOLD_GAP) }), [start, end, runs, hourPx])
}

const mondayOf = (d: DateStr) => addDays(d, -((weekdayOf(d) + 6) % 7))

/** where the waiting neighbour page sits while the finger drags by `x`: one page-width to the side, minus the fixed time column (it stays put, so the days must meet right at its edge) */
function peekAt(dir: number, x: number, box: HTMLElement | null) {
  const g = box?.querySelector<HTMLElement>("[data-swipe-fixed]")?.offsetWidth ?? 0
  return `translateX(calc(${dir * 100}% - ${dir * g}px + ${x}px))`
}

function CalendarView() {
  const countdown = usePeriodCountdown({ includeRunning: true })
  const now = useNow()
  const today = toDateStr(now)
  const branch = useBranch()
  const me = useStore((s) => s.me())
  const storeSessions = useStore((s) => s.sessions)
  // owner 2026-12-21: hovering a clash fix previews its result on the calendar (patched copies, never saved)
  const fixPreview = useConflictFix((s) => s.preview)
  const allSessions = useMemo(() => (fixPreview ? storeSessions.map((x) => (fixPreview[x.id] ? { ...x, ...fixPreview[x.id] } : x)) : storeSessions), [storeSessions, fixPreview])
  const fixIds = useConflictFix((s) => s.ids)
  const closeFix = useConflictFix((s) => s.close)
  const staff = useStore((s) => s.staff)
  const holidays = useStore((s) => s.holidays)
  const classes = useStore((s) => s.classes)
  const attendance = useStore((s) => s.attendance)
  const summaries = useStore((s) => s.summaries)
  const leaves = useStore((s) => s.leaves)

  // deep link from elsewhere (e.g. "ดูในปฏิทิน" on an approved Test/Trial submission) — jump
  // straight to that session's day and open it, read once at mount via lazy initializers
  const linkedSession = useSearchParams().get("sessionId")

  // owner 2026-10-06: filters sync to the URL (?view=&day=&teacher=&subject=&status=) so a reload or shared link keeps them
  const [view, setView] = useQueryState<View>("view", "week") // owner 2026-12-23: the calendar look is the default (teachers table = the other choice)
  const [dayMode, setDayMode] = useQueryState<"table" | "single">("day", "table")
  const single = view === "board" && dayMode === "single"
  // owner 2026-12-21: the Day view has the same two looks as Week — hourly calendar grid, or the teachers' time-block table
  const [dayLayout, setDayLayout] = useQueryState<"calendar" | "teachers">("dayLayout", "calendar")
  // owner 2026-11-13: the UI has one period switch — Day = the one-day board · Week = calendar week OR the teachers' week table
  const periodView: "day" | "week" | "month" | "list" = single ? "day" : view === "board" || view === "week" ? "week" : view
  const weekTable: "calendar" | "teachers" = single ? dayLayout : view === "week" ? "calendar" : "teachers"
  // owner 2026-12-21: the look (calendar grid / teachers table) is ONE choice shared by Day and Week — switching Day ↔ Week keeps it.
  // dayLayout remembers it while the person is on Month / List too.
  const keepLayout = () => { if (periodView === "week" || periodView === "day") setDayLayout(weekTable) }
  const setPeriodView = (p: "day" | "week" | "month" | "list") => {
    if (p === "day") { keepLayout(); setView("board"); setDayMode("single") }
    else if (p === "week") { if (periodView !== "week") { setView(dayLayout === "calendar" ? "week" : "board"); setDayMode("table") } }
    else { keepLayout(); setView(p) }
  }
  const setWeekTable = (m: "calendar" | "teachers") => { setDayLayout(m); if (single) return; if (m === "teachers") { setView("board"); setDayMode("table") } else setView("week") }
  const [onlyBusy, setOnlyBusy] = useState(false)
  const [conflictsOpen, setConflictsOpen] = useState(false)
  const [calZoom, setCalZoom] = useState(1)
  const [calMin, setCalMin] = useState(0.5)
  const [helpOpen, setHelpOpen] = useState(false)
  const calView = periodView === "week" ? weekTable === "calendar" : periodView === "day" && dayLayout === "calendar"
  const canZoom = calView // owner 2026-12-21: Day still zooms (wheel / keys) — only the zoom buttons are left off it
  // owner 2026-12-21: keyboard zoom for a mouse-only PC — + / − step the zoom, 0 = fit; ignored while typing or with a popup open
  useEffect(() => {
    if (!canZoom) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return
      if (e.key === "+" || e.key === "=") setCalZoom((z) => CAL_ZOOM.find((x) => x > Math.max(z, calMin) + 0.001) ?? z)
      else if (e.key === "-" || e.key === "_") setCalZoom((z) => { const c = Math.max(z, calMin); return [...CAL_ZOOM].reverse().find((x) => x < c - 0.001 && x > calMin + 0.001) ?? calMin })
      else if (e.key === "0") setCalZoom(1)
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [canZoom, calMin])
  const [hideEmpty, setHideEmpty] = useQueryState<string>("hideEmpty", "")
  const [blocksDate, setBlocksDate] = useState<DateStr | null>(null)
  const canBlocks = canEditBlocks(staff.find((x) => x.id === me.id), branch.id)
  const [anchor, setAnchor] = useState(() => (linkedSession && allSessions.find((x) => x.id === linkedSession)?.date) || today)
  // everyone sees every session by default; teachers get a one-tap "only mine" filter
  const [teacher, setTeacher] = useQueryState<string>("teacher", "all")
  const [subject, setSubject] = useQueryState<string>("subject", "all")
  // owner 2026-11-20: filter by class type (Learning / Test / Interview / Others) — a trial is a learning session
  const [kindFilter, setKindFilter] = useQueryState<string>("kind", "all")
  // owner 2026-11-13: EVERY time the week table is (re)opened — first visit, coming back from another view or page — it
  // jumps to today's section, wherever it was scrolled before. Today's week is restored first.
  useEffect(() => {
    if (view !== "board" || single || linkedSession) return
    setAnchor(today) // eslint-disable-line react-hooks/set-state-in-effect
    // the day sections mount after the first paint and the board keeps growing for a moment (avatars, rows), so aim twice —
    // the second pass only runs if the person has not scrolled since the first
    let target = -1
    const go = (first: boolean) => {
      const el = document.getElementById(`day-${today}`)
      if (!el) return
      if (!first && Math.abs(window.scrollY - target) > 4) return
      // where the strip will sit once stuck: at the very top (no app bar since 2026-12-15) + its own height (not where it is before the first scroll)
      const pinned = (document.getElementById("calendar-pinned")?.offsetHeight ?? 160)
      target = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - pinned - 8))
      window.scrollTo({ top: target })
    }
    const t1 = setTimeout(() => go(true), 400)
    const t2 = setTimeout(() => go(false), 1400)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [view, single, today, linkedSession])

  const [openId, setOpenId] = useState<string | null>(null)
  // owner 2026-11-18 ("ดูในปฏิทิน" must show WHERE the class is): jump to that class's card in whichever view is open, centre it and
  // flash it (the same flash the Dashboard shortcuts use) — the side panel stays closed so it does not cover the spot
  useEffect(() => {
    if (!linkedSession) return
    let tries = 0
    const t = setInterval(() => {
      const el = document.querySelector<HTMLElement>(`[data-session-id="${linkedSession}"]`)
      if (el) { clearInterval(t); el.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); el.classList.add("focus-hit"); setTimeout(() => el.classList.remove("focus-hit"), 6500) }
      else if (++tries > 20) clearInterval(t)
    }, 150)
    return () => clearInterval(t)
  }, [linkedSession])
  const [prefill, setPrefill] = useState<ClassPrefill | null>(null)
  const [moving, setMoving] = useState<{ id: string; target: MoveTarget } | null>(null)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [workFilterParam, setWorkFilterParam] = useQueryState<WorkState | "all">("status", "all")
  const workFilter = workFilterParam === "all" ? null : workFilterParam
  const setWorkFilter = (w: WorkState | null) => setWorkFilterParam(w ?? "all")
  // per-viewer preference: show every slot, or only real classes
  const rangeAt = (anchor: DateStr) => {
    if (single) return { from: anchor, to: anchor, title: fmtDate(anchor, { weekday: true, year: true }) }
    if (view === "week" || view === "board") {
      const m = mondayOf(anchor)
      return { from: m, to: addDays(m, 6), title: `${fmtDate(m)} – ${fmtDate(addDays(m, 6), { year: true })}` } // E6: label = date range
    }
    if (view === "month") {
      const first = anchor.slice(0, 8) + "01"
      const from = mondayOf(first) // E7: weeks start Monday everywhere
      return { from, to: addDays(from, 41), title: fmtMonth(first) }
    }
    return { from: anchor, to: addDays(anchor, 13), title: `${fmtDate(anchor)} – ${fmtDate(addDays(anchor, 13), { year: true })}` }
  }
  const range = useMemo(() => rangeAt(anchor), [view, anchor, single]) // eslint-disable-line react-hooks/exhaustive-deps
  // owner 2026-12-21 (phone): the board switches + the collapse switch + the filters are ONE button (a bottom sheet) right after the view switch
  const phone = useIsPhone()
  // owner 2026-12-21 (phone): the system's branch switch sits on the left of the header buttons (the sidebar is folded away on a phone)
  const allBranches = useStore((s) => s.branches)
  const setBranch = useStore((s) => s.setBranch)
  const myBranches = allBranches.filter((b) => inBranch(me, b.id) && (b.active || b.id === branch.id))
  const branchOptions = scopeOptions(myBranches, false).filter((o) => myBranches.some((b) => b.id === o.value))
  const showFold = (view === "week" || view === "board" || view === "month" || single) && !(single && dayLayout === "teachers")
  const foldWeekish = view === "week" || view === "month" || (view === "board" && !single) || single
  const foldOn = foldWeekish ? !!hideEmpty : onlyBusy
  // the calendar grid (Week / Day) folds empty days AND empty hours together; the teachers table and Month fold days only
  const foldsHours = view === "week" || (single && dayLayout === "calendar")
  const foldName = foldWeekish ? (foldsHours ? (foldOn ? "แสดงทุกวัน/เวลา" : "ซ่อนวัน/เวลาที่ไม่มีคลาส") : (foldOn ? "แสดงทุกวัน" : "ซ่อนวันที่ไม่มีคลาส")) : (foldOn ? "แสดงทุกชั่วโมง" : "แสดงเฉพาะเวลาที่มีคลาส")
  const toggleFold = () => (foldWeekish ? setHideEmpty(foldOn ? "" : "1") : setOnlyBusy(!foldOn))

  const branchSessions = useMemo(() => allSessions.filter((s) => s.branchId === branch.id && !removedWithClass(s, classes)), [allSessions, branch.id, classes])
  // the sessions of a date range under the current filters — for the page on screen and (while swiping) for the neighbour page waiting beside it
  const pickVisible = (r: { from: DateStr; to: DateStr }) =>
      branchSessions.filter(
        (s) =>
          s.date >= r.from && s.date <= r.to &&
          (teacher === "all" || s.teacherId === teacher || s.coTeacherIds.includes(teacher)) &&
          (subject === "all" || s.subject === subject) &&
          (kindFilter === "all" || classTypeOf(s, classes.find((k) => k.id === s.classId)) === kindFilter),
      )
  const visible = useMemo(() => pickVisible(range), [branchSessions, range, teacher, subject, kindFilter, classes]) // eslint-disable-line react-hooks/exhaustive-deps
  // conflicts are computed on ALL branch sessions, not only the filtered ones
  // only clashes still ahead are worth a warning — past ones can't be fixed (owner 2026-10-01)
  // owner 2026-12-21: only the days the brand really teaches (Liclass Mon–Fri · Nockacademy Wed–Sun) + Special Period days
  const showDay = (d: DateStr) => showsDay(branch, d)
  const conflicts = useMemo(() => findConflicts(branchSessions.filter((s) => s.date >= range.from && s.date <= range.to), branch, staff)
    .filter((c) => c.sessionIds.every((id) => { const x = branchSessions.find((y) => y.id === id); return !!x && sessionState(x, now) === "upcoming" })), [branchSessions, range, branch, staff, now])
  const clashBtn = conflicts.length > 0 ? (
            <HoverCard>
              <HoverCardTrigger render={<Button variant="ghost" size="icon-s" type="button" aria-label={`ชนกัน ${conflicts.length} จุด`} onClick={() => setConflictsOpen(true)} className="relative rounded-full text-danger-ink" />}>
                <AlertTriangleIcon />
                <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-2xs font-semibold leading-4 text-white tabular-nums">{conflicts.length}</span>
              </HoverCardTrigger>
              <HoverCardContent>ชนกัน {conflicts.length} จุด — กดเพื่อดู</HoverCardContent>
            </HoverCard>
  ) : null
  const conflictIds = useMemo(() => new Set(conflicts.flatMap((c) => c.sessionIds)), [conflicts])
  const holidayDays = useMemo(() => {
    const out: DateStr[] = []
    for (let d = range.from; d <= range.to; d = addDays(d, 1)) if (isHoliday(d, branch.id, holidays)) out.push(d)
    return out
  }, [range, branch.id, holidays])

  const stepFrom = (a: DateStr, dir: number): DateStr => (single ? addDays(a, dir) : view === "week" || view === "board" ? addDays(a, 7 * dir) : view === "month" ? toDateStr(new Date(parseDate(a).getFullYear(), parseDate(a).getMonth() + dir, 1)) : addDays(a, 14 * dir))
  const step = (dir: number) => setAnchor((a) => stepFrom(a, dir))
  // from week/month: open that day on the board (same week) and scroll to it
  // owner 2026-12-21: tapping a day (month cell, week header, clash list) opens that day in the Day view
  const openDay = (d: DateStr) => { setAnchor(d); setView("board"); setDayMode("single") }
  useEffect(() => {
    const st = useConflictFix
    st.getState().setDocked(true)
    // when a fix panel opens, show the week of the clash (calendar layout) so a moved class can be seen on its new day
    const off = st.subscribe((n, prev) => {
      if (n.ids && n.ids !== prev.ids) {
        const first = useStore.getState().sessions.find((x) => x.id === n.ids![0])
        if (first) { setAnchor(first.date); setDayLayout("calendar"); setView("week") }
      }
    })
    return () => { off(); st.getState().setDocked(false); st.getState().close() }
  }, [setView, setDayLayout])
  const canCreate = can(me, "class.manage")
  const teacherOptions = [
    { value: "all", label: "ครูทุกคน" },
    ...(me.roles.includes("teacher") ? [{ value: me.id, label: "เฉพาะคาบของฉัน" }] : []),
    ...staff.map((t) => staffAt(t, branch.id)).filter((t) => t.roles.includes("teacher") && t.branchIds.includes(branch.id) && t.id !== me.id).map((t) => ({ value: t.id, label: t.active ? t.nickname : `${nm(t.nickname)} (ออกแล้ว)` })),
  ]

  const cardProps = { conflictIds, now, onOpen: setOpenId, classes, onMove: (id: string, target: MoveTarget) => setMoving({ id, target }), canMove: (s: Session) => canCreate && sessionState(s, now) === "upcoming", fixFor: canCreate ? (id: string) => { const c = conflicts.find((x) => x.sessionIds.includes(id)); return c ? { message: c.message, ids: c.sessionIds } : undefined } : undefined }
  // one short line per conflict kind on each card
  const conflictMsg = new Map<string, string[]>()
  const grouped = new Map<string, { teacher: Set<string>; room: Set<string>; full: number }>()
  conflicts.forEach((c) =>
    c.sessionIds.forEach((id) => {
      const g = grouped.get(id) ?? { teacher: new Set<string>(), room: new Set<string>(), full: 0 }
      if (c.kind === "teacher") g.teacher.add(c.label)
      if (c.kind === "room") g.room.add(c.label)
      if (c.kind === "rooms_full") g.full = Math.max(g.full, Number(c.label))
      grouped.set(id, g)
    }),
  )
  grouped.forEach((g, id) =>
    conflictMsg.set(id, [
      ...(g.teacher.size ? [`ครูชน: ${[...g.teacher].join(", ")}`] : []),
      ...(g.room.size ? [`ห้องซ้ำ: ${[...g.room].join(", ")}`] : []),
      ...(g.full ? [`ห้องไม่พอ: ${g.full} คาบ/${branch.rooms.length} ห้อง`] : []),
    ]),
  )
  const workCounts: Partial<Record<WorkState, number>> = {}
  visible.forEach((s) => {
    const w = workState(s, now, attendance, summaries).state
    workCounts[w] = (workCounts[w] ?? 0) + 1
  })
  const cardData: CardData = {
    now, attendance, summaries, classes, staff, leaves, conflictMsg,
    dim: (s) => !!workFilter && workState(s, now, attendance, summaries).state !== workFilter,
    draggable: cardProps.canMove,
    onOpen: setOpenId,
  }

  const filterFields: FilterField[] = [
        { id: "teacher", label: "ครู", value: teacher === "all" ? "" : teacher, onChange: (v) => setTeacher(v || "all"), placeholder: "ครูทุกคน", options: teacherOptions.filter((o) => o.value !== "all") },
        { id: "subject", label: "วิชา", value: subject === "all" ? "" : subject, onChange: (v) => setSubject(v || "all"), placeholder: "ทุกวิชา", options: branch.subjects.map((x) => ({ value: x, label: x })) },
        { id: "kind", label: "ประเภทคาบ", value: kindFilter === "all" ? "" : kindFilter, onChange: (v) => setKindFilter(v || "all"), placeholder: "ทุกประเภท", options: [{ value: "learning", label: "เรียน (Learning)" }, { value: "test", label: "สอบ (Test)" }, { value: "interview", label: "คุยผู้ปกครอง (Interview)" }, { value: "other", label: "อื่นๆ (Others)" }] },
        { id: "work", label: "สถานะ", value: workFilter ?? "", onChange: (v) => setWorkFilter((v || null) as WorkState | null), placeholder: `ทุกสถานะ (${visible.filter((x) => !x.cancelled).length})`,
          options: WORK_ORDER.map((w) => ({ value: w, label: `${WORK_LABEL[w]} (${workCounts[w] ?? 0})` })) },
      ]
  const filterEl = <FilterMenu fields={filterFields} />
  // owner 2026-12-21 (phone): swipe left / right steps to the next / previous day (Day) or week / month. A view that scrolls sideways (Week,
  // teacher boards) first scrolls to its edge — only a swipe that STARTS with the view already at that edge (and goes further) turns the page.
  const swipeOn = phone && view !== "list"
  const stepRef = useRef(step)
  useEffect(() => { stepRef.current = step })
  const swipeBox = useRef<HTMLDivElement>(null)
  const swipeX = useRef(0)
  const swipeBoxRef = useRef<HTMLElement | null>(null)
  const [peek, setPeek] = useState<{ dir: 1 | -1 } | null>(null)
  useEffect(() => {
    const box = swipeBox.current
    if (!swipeOn || !box) return
    let x0 = 0, y0 = 0, t0 = 0, ok = false, atL = true, atR = true, mode: "" | "h" | "v" = "", peekDir = 0, busy = false, pointers = 0, dragged = false
    const W = () => box.parentElement?.clientWidth || window.innerWidth
    // how far a page travels: the width of the days area — a fixed time column stays put, so the new page lands exactly where the old one started (no jump at the swap)
    const T = () => W() - (box.querySelector<HTMLElement>("[data-swipe-fixed]")?.offsetWidth ?? 0)
    const put = (x: number, ms: number) => {
      swipeX.current = x
      swipeBoxRef.current = box
      // remember where each board is scrolled before anything slides: sliding days must never drag the scroll position along (snap / overflow), or the pages stop lining up
      const scrollers = [...box.querySelectorAll<HTMLElement>(".overflow-auto, .overflow-x-auto")]
      scrollers.forEach((sc) => { if (x && sc.dataset.swipeScroll === undefined) sc.dataset.swipeScroll = String(sc.scrollLeft) })
      const tr = ms ? `transform ${ms}ms cubic-bezier(.2,.8,.2,1)` : "none"
      // a board with a fixed time column: only the days slide (the time column stays put, never clipped); any other view slides whole
      const parts = box.querySelector("[data-swipe-fixed]") ? [...box.querySelectorAll<HTMLElement>("[data-swipe-move]")] : [box]
      // some parts already carry their own transform (the teacher board's sticky bands: translateY(var(--stick))) — keep it, add the slide in front
      parts.forEach((el) => { const base = (el.dataset.swipeBase ??= el.style.transform); el.style.transition = tr; el.style.transform = x ? `translateX(${x}px) ${base}` : base })
      // the day bands (teacher board) stay still: the next / previous day's text slides in behind the finger and its colour fades in with it
      {
        const w = T()
        box.querySelectorAll<HTMLElement>("[data-swipe-g]").forEach((g) => {
          const d = Number(g.dataset.swipeG), on = x !== 0 && (d === 1 ? x < 0 : x > 0)
          const bg = g.querySelector<HTMLElement>("[data-gbg]"), tx = g.querySelector<HTMLElement>("[data-gtxt]")
          if (bg) { bg.style.transition = ms ? `opacity ${ms}ms linear` : "none"; bg.style.opacity = on ? String(Math.min(1, Math.abs(x) / w)) : "0" }
          if (tx) { tx.style.transition = tr; tx.style.transform = `translateX(${on ? x * (W() / w) + d * W() : d * W()}px)` }
        })
      }
      // the waiting neighbour page rides along, one page-width away
      const pk = box.parentElement?.querySelector<HTMLElement>("[data-peek]")
      if (pk) { // the waiting page fades IN as it is pulled (0 → 1) and OUT when it is let go — it never pops
        const d = Number(pk.dataset.peekDir ?? 0) || (x < 0 ? 1 : -1)
        pk.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.2,1), opacity ${Math.max(ms, 160)}ms linear`
        pk.style.transform = peekAt(d, x, box)
        const fx = pk.querySelector<HTMLElement>("[data-swipe-fixed]") // the waiting page's own (hidden) time column must not paint over this page's last 48px — cut it off
        if (fx) pk.style.clipPath = `inset(0 0 0 ${Math.round(fx.getBoundingClientRect().right - pk.getBoundingClientRect().left)}px)`
        pk.style.opacity = String(Math.min(1, (Math.abs(x) / T()) * 1.6))
      }
      // the slid days overflow the board for a moment — no sideways scrollbar flashing while they do
      if (parts[0] !== box) box.querySelectorAll<HTMLElement>(".overflow-auto, .overflow-x-auto").forEach((sc) => {
        sc.style.overflowX = x ? "hidden" : ""; sc.style.scrollSnapType = x ? "none" : ""
        if (x) sc.scrollLeft = Number(sc.dataset.swipeScroll ?? sc.scrollLeft)
        else delete sc.dataset.swipeScroll
      }) // snapping would re-align the board to the slid days and scroll it under them
    }
    // owner 2026-12-22: teacher board — while a page is dragged every teacher column fills the screen (so the two days meet column to column, no half columns piled
    // on each other); when the drag ends the columns relax back to their normal width with a soft animation
    const wrap = box.parentElement as HTMLElement
    let tRaf = 0, tcol0 = 0
    const boardSections = () => [...box.querySelectorAll<HTMLElement>("section")]
    const pinEdge = (secs: HTMLElement[], toEnd: boolean) => secs.forEach((sc) => { sc.scrollLeft = toEnd ? sc.scrollWidth : 0 })
    const widen = (dir: number) => {
      if (!box.querySelector("[data-teacher-head]") || !boardSections().some((sc) => sc.scrollWidth > sc.clientWidth + 2)) return // all columns already fit: nothing is cut in half
      cancelAnimationFrame(tRaf)
      tcol0 ||= box.querySelector<HTMLElement>("[data-teacher-head]")!.offsetWidth
      wrap.style.setProperty("--tcol", `${T()}px`)
      pinEdge(boardSections(), dir > 0) // next page: we are at the right edge — keep showing the LAST column, now full width
    }
    const relax = (toEnd: boolean) => {
      if (!tcol0 || !wrap.style.getPropertyValue("--tcol")) return
      cancelAnimationFrame(tRaf)
      const from = parseFloat(wrap.style.getPropertyValue("--tcol")), to = tcol0, t0 = performance.now(), ms = 320
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3)
        wrap.style.setProperty("--tcol", `${from + (to - from) * e}px`)
        pinEdge(boardSections(), toEnd)
        if (k < 1) tRaf = requestAnimationFrame(tick)
        else { wrap.style.removeProperty("--tcol"); tcol0 = 0 }
      }
      tRaf = requestAnimationFrame(tick)
    }
    const alignPeek = () => wrap.querySelectorAll<HTMLElement>("[data-peek] section").forEach((sc) => {
      sc.style.overflowX = "hidden"; sc.style.scrollSnapType = "none"
      sc.scrollLeft = 0 // owner 2026-12-22: a new page always opens on its LEFTMOST column — the waiting page already shows it, so nothing jumps at the swap
    })
    // pointer events (not touch events): a finger AND a mouse drag both work, so it can be tried in the browser's phone-size view
    const down = (e: PointerEvent) => {
      pointers++
      if (pointers > 1 || (e.pointerType === "mouse" && e.button !== 0)) { ok = false; if (mode === "h") put(0, 180); mode = ""; return }
      if (busy) { ok = false; return }
      x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp; mode = ""; dragged = false
      const target = e.target as Element | null
      ok = !target?.closest?.("[role=dialog],[data-no-swipe],input,textarea,select")
      atL = atR = true
      for (let n: Element | null = target ?? null; n && n !== document.body; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) {
          atL = n.scrollLeft <= 2; atR = n.scrollLeft + n.clientWidth >= n.scrollWidth - 2
          break
        }
      }
    }
    const move = (e: PointerEvent) => {
      if (!ok || pointers !== 1) return
      const dx = e.clientX - x0, dy = e.clientY - y0
      if (!mode) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return
        mode = Math.abs(dx) > Math.abs(dy) * 1.2 && (dx < 0 ? atR : atL) ? "h" : "v"
        if (mode === "h") { dragged = true; document.body.style.userSelect = "none" }
      }
      if (mode === "h") {
        const d = dx < 0 ? 1 : -1
        if (peekDir !== d) { peekDir = d; widen(d); flushSync(() => setPeek({ dir: d })); alignPeek() } // the neighbour page is mounted right next to this one, ready to slide in
        put(dx * 0.9, 0) // follows the finger (a touch of drag, so it feels pulled)
      }
    }
    const up = (e: PointerEvent) => {
      pointers = Math.max(0, pointers - 1)
      document.body.style.userSelect = ""
      if (!ok || mode !== "h") { ok = false; return }
      ok = false
      const dx = e.clientX - x0, w = T()
      const fast = Math.abs(dx) / Math.max(e.timeStamp - t0, 1) > 0.5 && Math.abs(dx) > 40
      if (e.type === "pointercancel" || (Math.abs(dx) < Math.min(w * 0.3, 120) && !fast)) { const toEnd = peekDir > 0; put(0, 220); window.setTimeout(() => { setPeek(null); peekDir = 0; relax(toEnd) }, 230); return } // not far enough: slide back
      const dir = dx < 0 ? 1 : -1; busy = true
      put(-dir * w, 180)
      window.setTimeout(() => {
        // the neighbour page is already sitting where this one is going: swap the data and drop the copy in ONE render, then reset — nothing blinks
        flushSync(() => { stepRef.current(dir); setPeek(null) })
        put(0, 0); peekDir = 0; busy = false
        box.querySelectorAll<HTMLElement>(".overflow-auto, .overflow-x-auto").forEach((sc) => sc.scrollTo({ left: 0 })) // owner 2026-12-22: a page reached by swiping always opens on its LEFTMOST column (Mon) — week view kept the old scroll (Thu–Fri)
        pinEdge(boardSections(), false) // the new page opens on its leftmost column, the one the waiting page was showing
        relax(false)
      }, 185)
    }
    const click = (e: MouseEvent) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false } } // a drag never counts as a click on the card under it
    window.addEventListener("pointerdown", down, { passive: true }); window.addEventListener("pointermove", move, { passive: true })
    window.addEventListener("pointerup", up, { passive: true }); window.addEventListener("pointercancel", up, { passive: true })
    window.addEventListener("click", click, true)
    // real fingers: a board that scrolls sideways lets the browser claim the pan (→ pointercancel after a few px, the swipe never starts). Once we have decided this
    // gesture is a page swipe, forbid the browser's own pan for it (touchmove must be non-passive for that)
    const noPan = (e: TouchEvent) => { if (mode === "h" && e.cancelable) e.preventDefault() }
    window.addEventListener("touchmove", noPan, { passive: false })
    return () => { window.removeEventListener("touchmove", noPan); window.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); window.removeEventListener("click", click, true); document.body.style.userSelect = "" }
  }, [swipeOn])
  // owner 2026-12-21 (phone): the whole control strip is ONE Nav row — ☰ · range ▾ (view / date / layout) · วันนี้ · ⚠ · filter · ⋯ (branch / create / report)
  const [moreOpen, setMoreOpen] = useState(false)
  const isCurrent = range.from <= today && today <= range.to
  const atToday = single ? anchor === today : view === "month" ? anchor.slice(0, 7) === today.slice(0, 7) : isCurrent
  // owner 2026-12-22: the Nav title is the MONTH on every page (Day / Week / Month …) — the day itself is already in the grid header; a range that crosses a month shows both ("ธ.ค. – ม.ค. 70")
  const navTitle = (() => {
    if (view === "month") return range.title
    const f = single ? anchor : range.from, t = single ? anchor : range.to
    if (f.slice(0, 7) === t.slice(0, 7)) return fmtMonth(f)
    const a = fmtMonth(f), b = fmtMonth(t), pa = a.split(" "), pb = b.split(" ")
    return pa.length === 2 && pb.length === 2 && pa[1] === pb[1] ? `${pa[0]} – ${b}` : `${a} – ${b}`
  })()
  const seg4 = "h-11 w-full max-sm:my-1 max-sm:h-10 max-sm:overflow-visible max-sm:[&>button]:h-[38px] max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center max-sm:[&>button]:px-2"
  const phoneNav = phone ? (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <MenuSheet title="มุมมองและวันที่" align="start"
        trigger={(T) => (
          <T render={<Button variant="ghost" type="button" aria-label="มุมมองและวันที่" className="h-12 min-w-0 flex-1 justify-start gap-1 px-2 text-base font-semibold" />}>
            <span className="truncate text-foreground/80">{navTitle}</span><ChevronDownIcon className="size-4 shrink-0" />
          </T>
        )}>
        <div className="grid w-full gap-3">
          <Segmented label="ช่วงเวลา" value={periodView} onChange={setPeriodView} className={seg4}
            options={[{ value: "day", label: "วัน" }, { value: "week", label: "สัปดาห์" }, { value: "month", label: "เดือน" }, { value: "list", label: "รายการ" }]} />
          <RangeStepper soft label={range.title} current={isCurrent} onPrev={() => step(-1)} onNext={() => step(1)} onToday={() => setAnchor(today)} />
          {(periodView === "week" || periodView === "day") && (
            <div className="grid gap-1">
              <span className="text-sm text-muted-foreground">{periodView === "day" ? "แบบตารางวัน" : "แบบตารางสัปดาห์"}</span>
              <Segmented label={periodView === "day" ? "แบบตารางวัน" : "แบบตารางสัปดาห์"} value={weekTable} onChange={setWeekTable} className={seg4}
                options={[{ value: "calendar", label: "ปฏิทิน", icon: CalendarDaysIcon }, { value: "teachers", label: "ตารางครู", icon: UsersIcon }]} />
            </div>
          )}
          {showFold && (
            <Button variant="outline" type="button" aria-pressed={foldOn} onClick={toggleFold}
              className={cn("h-11 w-full justify-start gap-2 rounded-full border-transparent bg-muted/60 px-4 text-base hover:bg-muted dark:border-transparent dark:bg-muted/60 dark:hover:bg-muted", foldOn && "border-primary bg-primary/10 font-medium text-primary hover:bg-primary/15")}>
              {foldOn ? <UnfoldVerticalIcon /> : <FoldVerticalIcon />}
              {foldName}
            </Button>
          )}
        </div>
      </MenuSheet>
      {clashBtn}
      {/* owner 2026-12-22: "back to today" = a calendar icon with today's date inside; Day → today · Week → this week · Month → this month. Always there (never moves), the normal grey outline button; faded only when already on it */}
      <Button variant="ghost" size="icon-s" type="button" onClick={() => setAnchor(today)} disabled={atToday}
        aria-label={single ? "วันนี้" : view === "month" ? "เดือนนี้" : "สัปดาห์นี้"} title={single ? "กลับมาวันนี้" : view === "month" ? "กลับมาเดือนนี้" : "กลับมาสัปดาห์นี้"} className="shrink-0 rounded-full">
        <TodayIcon day={parseDate(today).getDate()} />
      </Button>
      {/* owner 2026-12-22: ONE button — filters and the other actions share the same sheet (the badge counts the filters that are on) */}
      <MenuSheet title="ตัวกรองและเพิ่มเติม" open={moreOpen} onOpenChange={setMoreOpen}
        trigger={(T) => <T render={<Button variant="ghost" size="icon-s" type="button" aria-label="ตัวกรองและเพิ่มเติม" className={cn("relative rounded-full", filterCount({ fields: filterFields }) > 0 && "text-primary")} />}><MoreHorizontalIcon />{filterCount({ fields: filterFields }) > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground">{filterCount({ fields: filterFields })}</span>}</T>}>
        <div className="grid gap-3 pb-3"><FilterBody fields={filterFields} /></div>
        {myBranches.length > 1 && (
          <div className="grid gap-1 pb-3">
            <span className="text-sm text-muted-foreground">สาขา</span>
            <NativeSelect className="w-full" value={branch.id} onChange={(e) => { setBranch(e.target.value); setMoreOpen(false) }} options={branchOptions} aria-label="สาขา" />
          </div>
        )}
        {canCreate && <SheetAction icon={PlusIcon} onClick={() => setPrefill({ date: anchor })}>สร้างคลาส</SheetAction>}
        <SheetAction icon={ClipboardListIcon} onClick={() => setSummaryOpen(true)}>Summary</SheetAction>
        {view === "board" && canBlocks && <SheetAction icon={Settings2Icon} onClick={() => setBlocksDate(anchor < today ? today : anchor)}>ตั้งช่วงเวลา</SheetAction>}
      </MenuSheet>
    </div>
  ) : null
  // the pages of the current view for one anchor date — rendered for the page on screen AND (while swiping) for its neighbour
  const views = (a: DateStr, r: { from: DateStr; to: DateStr }, visible: Session[]) => (
    <>
      {(view === "week" || (single && dayLayout === "calendar")) && <WeekView dayCount={single ? 1 : 7} zoom={calZoom} zMin={setCalMin} onZoom={setCalZoom} showDay={showDay} hideEmpty={!!hideEmpty} from={single ? a : r.from} sessions={visible} onDay={openDay} onSlot={canCreate ? (d, start) => setPrefill({ date: d, start: start as ClassPrefill["start"] }) : undefined} today={today} {...cardProps} dim={cardData.dim} />}
      {/* รายวัน = the teacher board for one day (students in the cells), plain hours down the side (owner 2026-10-12) */}
      {single && dayLayout === "teachers" && <WeekTeacherBoard from={a} dayCount={1} blockRows sessions={workFilter ? visible.filter((x) => workState(x, now, attendance, summaries).state === workFilter) : visible} onOpen={setOpenId} onSlot={setPrefill} canCreate={canCreate} />}
      {view === "board" && !single && <WeekTeacherBoard hideEmpty={!!hideEmpty} showDay={showDay} from={r.from} sessions={workFilter ? visible.filter((x) => workState(x, now, attendance, summaries).state === workFilter) : visible} onOpen={setOpenId} onSlot={setPrefill} canCreate={canCreate} />}
      {view === "month" && <MonthView hideEmpty={!!hideEmpty} from={r.from} month={a.slice(0, 7)} sessions={visible} onDay={openDay} today={today} conflictIds={conflictIds} />}
      {view === "list" && <SessionListTable sessions={visible.filter((x) => x.date >= r.from && x.date <= r.to)} conflictIds={conflictIds} now={now} onOpen={setOpenId} classes={classes} />}
    </>
  )
  return (
    <Page className={cn("max-w-none [&_[data-page-pin]]:text-foreground/90", fixIds && "lg:mr-[26rem]")}>
      {/* owner 2026-11-13: only the calendar content scrolls — header + controls stay pinned at the top of the screen.
          The negative margins / padding stretch the pinned strip over the page padding so nothing shows through. */}
      <div id="calendar-pinned" data-sticky-top="" className="z-[15] -mx-4 -mt-4 space-y-4 bg-background px-4 pt-4 pb-1 max-sm:sticky max-sm:top-0 max-sm:z-30 max-sm:mb-3 max-sm:pb-0 sm:sticky sm:top-0 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
      {/* owner 2026-10-09: same structure as every page — header (name · what's in view · CTA), then one toolbar */}
      <PageHeader title="ปฏิทิน" phoneNav={phoneNav}
        description={<span className="flex flex-wrap items-center gap-1.5">
          {/* owner 2026-11-13: say what day today is, like the Dashboard header */}
          <span className="font-medium text-foreground">{fmtDate(today, { weekday: true, year: true })}</span> · {visible.filter((s) => !s.cancelled).length} คาบในช่วงนี้
          <span className="max-sm:flex max-sm:w-full max-sm:flex-nowrap max-sm:gap-1.5 sm:contents">
          {holidayDays.length > 0 && <Pill tone="amber"><PalmtreeIcon className="size-3" /> วันหยุด {holidayDays.length} วัน</Pill>}
          {/* owner 2026-11-25: Special Period countdown — gray 60–45 days, orange under 45 (not switched on), red under 30 */}
          <CountdownPills items={countdown.items} branchId={countdown.branchId} />
          </span>
        </span>}
        actions={<span className="flex items-center gap-2 max-sm:w-full">
          <span className="flex items-center gap-2 max-sm:ml-auto">
          {/* owner 2026-12-21: problems (clashes) are an icon button in front of the CTA — opens a list of what is wrong */}
          {clashBtn && <span className="max-sm:hidden">{clashBtn}</span>}
          {/* owner 2026-12-21: how-to icon sits in the header next to the clash icon, in front of the CTA */}
          {calView && (
            <HoverCard>
              <HoverCardTrigger render={<Button variant="outline" size="icon-s" type="button" aria-label="วิธีใช้ปฏิทิน" className="rounded-full max-sm:hidden" onClick={() => setHelpOpen(true)} />}>
                <CircleHelpIcon />
              </HoverCardTrigger>
              <HoverCardContent>วิธีใช้ปฏิทิน</HoverCardContent>
            </HoverCard>
          )}
          {/* owner 2026-11-13: the header buttons folded into one dropdown, like Billing */}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button />}><PlusIcon /> สร้าง / รายงาน <ChevronDownIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-52">
              {canCreate && <DropdownMenuItem onClick={() => setPrefill({ date: anchor })}><PlusIcon /> สร้างคลาส</DropdownMenuItem>}
              {/* the whole picture of the range + everything to handle */}
              <DropdownMenuItem onClick={() => setSummaryOpen(true)}><ClipboardListIcon /> Summary</DropdownMenuItem>
              {view === "board" && canBlocks && <DropdownMenuItem onClick={() => setBlocksDate(anchor < today ? today : anchor)}><Settings2Icon /> ตั้งช่วงเวลา</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          </span>
        </span>} />

      {/* owner 2026-12-21: ONE row — period switch · date stepper on the left; on the right (always flush right) the board's own
          switches · the table view · the filter */}
      <div className="flex flex-wrap items-center gap-2 max-sm:hidden">
          <Segmented label="ช่วงเวลา" className="max-sm:[&>button]:px-3" value={periodView} onChange={setPeriodView}
            options={[{ value: "day", label: "วัน" }, { value: "week", label: "สัปดาห์" }, { value: "month", label: "เดือน" }, { value: "list", label: "รายการ" }]} />
          <div className="max-sm:order-2 max-sm:w-full">
            <RangeStepper label={range.title} current={range.from <= today && today <= range.to} onPrev={() => step(-1)} onNext={() => step(1)} onToday={() => setAnchor(today)} />
          </div>
          <span className="ml-auto flex flex-wrap items-center justify-end gap-2" role="group" aria-label="ตัวกรองปฏิทิน">
            {/* owner 2026-11-13: a view option, not a filter — an icon toggle (collapse / expand) in front of "ตัวกรอง", name on hover */}
            {showFold && !phone && (
              <HoverCard>
                <HoverCardTrigger render={<Button variant="outline" size="icon-s" type="button" aria-pressed={foldOn} aria-label={foldName}
                  className={cn("rounded-full", foldOn && "border-primary bg-primary/10 text-primary hover:bg-primary/15")}
                  onClick={toggleFold} />}>
                  {foldOn ? <UnfoldVerticalIcon /> : <FoldVerticalIcon />}
                </HoverCardTrigger>
                <HoverCardContent>{foldName}</HoverCardContent>
              </HoverCard>
            )}
            {(periodView === "week" || periodView === "day") && !phone && (
              <Segmented iconOnly label={periodView === "day" ? "แบบตารางวัน" : "แบบตารางสัปดาห์"} value={weekTable} onChange={setWeekTable}
                options={[{ value: "calendar", label: "ตารางปฏิทิน", icon: CalendarDaysIcon }, { value: "teachers", label: periodView === "day" ? "ตารางครูรายวัน" : "ตารางครูรายสัปดาห์", icon: UsersIcon }]} />
            )}
            {filterEl}
          </span>
      </div>
      </div>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="lg:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><MousePointer2Icon className="size-5" /> วิธีใช้ปฏิทิน</DialogTitle>
            <DialogDescription>ซูม และเลื่อนดูปฏิทิน — ใช้ได้ทั้งเมาส์ล้วน แทร็กแพด และจอสัมผัส</DialogDescription>
          </DialogHeader>
          <div className="divide-y text-sm">
            {([
              ...(canZoom ? [
                ["ซูมเข้า/ออก", ["Ctrl + ลูกกลิ้ง", "(Mac: ⌘ + ลูกกลิ้ง / ถ่างสองนิ้ว)"]],
                ["ซูมด้วยคีย์บอร์ด", ["+  เข้า · −  ออก · 0  กลับ 100%"]],
              ] : []),
              ["เลื่อนขึ้น-ลง", ["ลูกกลิ้ง", "(แทร็กแพด: ปัดสองนิ้ว)"]],
              ["เลื่อนซ้าย-ขวา", ["Shift + ลูกกลิ้ง", "(แทร็กแพด: ปัดสองนิ้วไปข้าง)"]],
              ["ลากเลื่อนทุกทิศ", ["กดเมาส์ซ้ายค้างบนพื้นที่ว่างแล้วลาก"]],
              ...(canCreate ? [["สร้างคลาส", ["คลิกช่องว่างในปฏิทิน (ตรงเวลาที่ต้องการ)"]]] : []),
              ["ย้ายคาบ", ["ลากที่ตัวการ์ดคาบไปวางช่องใหม่"]],
            ] as [string, string[]][]).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5">
                <span className="font-medium">{k}</span>
                <span className="space-y-0.5">{v.map((l, i) => <span key={i} className={cn("block", i > 0 && "text-xs text-muted-foreground")}>{l}</span>)}</span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* owner 2026-12-21: the clash list lives in a popup opened from the header icon */}
      <Dialog open={conflictsOpen && conflicts.length > 0} onOpenChange={setConflictsOpen}>
        <DialogContent className="lg:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><AlertTriangleIcon className="size-5 text-danger" /> ชนกัน {conflicts.length} จุด</DialogTitle>
            <DialogDescription>กดวันที่เพื่อไปดูในปฏิทิน</DialogDescription>
          </DialogHeader>
          <ul className="max-h-[60dvh] space-y-2 overflow-y-auto text-sm">
            {conflicts.map((c, i) => {
              const s = branchSessions.find((x) => x.id === c.sessionIds[0])!
              return (
                <li key={i} className="rounded-2xl border px-3 py-2">
                  <Button variant="link" size="inline" className="font-medium underline" onClick={() => { setConflictsOpen(false); openDay(s.date) }}>{fmtDate(s.date, { weekday: true })} · {s.start}</Button>
                  <p className="text-muted-foreground">{c.message}</p>
                </li>
              )
            })}
          </ul>
        </DialogContent>
      </Dialog>

      {/* owner 2026-12-22 (phone): the page follows the finger; past the threshold it slides to the next / previous page, short of it it slides back */}
      <div className="relative overflow-x-clip max-sm:-mx-4 max-sm:px-4"><div ref={swipeBox} style={{ touchAction: "pan-y" }}>
      {views(anchor, range, visible)}
      {blocksDate && <BlocksDialog branch={branch} date={blocksDate} onClose={() => setBlocksDate(null)} />}
      </div>
      {/* the neighbouring page waits right next to this one and slides in with the finger — no blank, no flash when it takes over */}
      {peek && (
        <div ref={(el) => { if (el) { el.style.transform = peekAt(peek.dir, swipeX.current, swipeBoxRef.current); if (!el.style.opacity) el.style.opacity = "0" } }} data-peek data-peek-dir={peek.dir} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 max-sm:px-4 [&_[data-band]]:opacity-0 [&_[data-swipe-fixed]]:invisible">
          {(() => { const pa = stepFrom(anchor, peek.dir), pr = rangeAt(pa); return views(pa, pr, pickVisible(pr)) })()}
        </div>
      )}
      </div>

      <SessionSheet sessionId={openId} onClose={() => setOpenId(null)} />
      {/* owner 2026-12-21: desktop — the clash fixer floats over the calendar (no overlay); hovering a fix previews it */}
      {fixIds && <ConflictResolver variant="panel" sessionIds={fixIds} onClose={closeFix} onOpen={setOpenId} />}
      <SummaryPanel open={summaryOpen} onClose={() => setSummaryOpen(false)} title={range.title} sessions={visible} conflicts={conflicts} now={now}
        onOpenSession={(id) => { setSummaryOpen(false); setOpenId(id) }} />
      {prefill && <ClassDialog prefill={prefill} onClose={() => setPrefill(null)} />}
      {moving && <MoveDialog sessionId={moving.id} target={moving.target} onClose={() => setMoving(null)} />}
    </Page>
  )
}

export default function CalendarPage() {
  return (
    <Suspense fallback={null}>
      <CalendarView />
    </Suspense>
  )
}

interface CardCtx {
  conflictIds: Set<string>
  now: Date
  onOpen: (id: string) => void
  classes: { id: string; name: string; grades?: string[] }[]
  onMove: (id: string, target: MoveTarget) => void
  canMove: (s: Session) => boolean
  dim?: (s: Session) => boolean
  /** clash info for a class the user can fix (desktop floating fixer) */
  fixFor?: (id: string) => { message: string; ids: string[] } | undefined
}

function SessionCard({ s, conflictIds, now, onOpen, classes, compact, boxH, canMove, dim, fixFor }: CardCtx & { s: Session; compact?: boolean; boxH?: number }) {
  const L = useLookup()
  const attendance = useStore((st) => st.attendance)
  const summaries = useStore((st) => st.summaries)
  const t = L.teacher(s.teacherId)
  const name = classes.find((c) => c.id === s.classId)?.name ?? `${s.subject}${sessionKindLabel(s) ? ` · ${sessionKindLabel(s)}` : ""}`
  const conflict = conflictIds.has(s.id)
  const previewing = useConflictFix((st) => !!st.preview?.[s.id])
  const docked = useConflictFix((st) => st.docked)
  const wide = useSidePanel()
  const fixable = docked && wide
  const openFix = useConflictFix((st) => st.open)
  const w = workState(s, now, attendance, summaries)
  const c = subjectColor(s.subject)
  const live = w.state === "live"
  const filled = w.state !== "done"
  const kind = kindOf(s, useStore.getState().classes.find((k) => k.id === s.classId))
  const fix = conflict && fixable ? fixFor?.(s.id) : undefined
  const kindBadge = kind ? (() => { const K = KIND_ICON[kind]; return <span className={cn("absolute right-0 bottom-0 grid size-5 place-items-center rounded-tl-md rounded-br-md", K.tone)} title={K.label}><K.icon className="size-3" /></span> })() : null
  // owner 2026-12-21: a section the card has no room for is hidden whole (never half-cut) — name · time · grades · icons, dropped from the bottom up (the kind badge sits on the name line, so it is always seen)
  const room = boxH === undefined ? Infinity : boxH - 10
  const showTime = room >= 32, showGrades = room >= 50, showMeta = room >= 66
  const card = (
    <Button variant="ghost" size="inline" data-session-id={s.id}
      draggable={canMove(s)}
      onDragStart={(e) => { e.dataTransfer.setData("text/session", s.id); e.dataTransfer.effectAllowed = "move" }}
      onClick={(e) => { e.stopPropagation(); onOpen(s.id) }}
      className={cn(
        "relative h-full w-full flex-col items-stretch justify-start gap-0 overflow-hidden [&>*]:shrink-0 rounded-md border px-1.5 py-1 pl-2.5 text-left text-xs shadow-sm transition hover:shadow-md",
        compact && "px-0.5 pl-1.5", // owner 2026-12-21: a narrow card gives its text the room (thin bar, small margins)
        filled ? c.strong : c.soft, // owner 2026-12-22: coming up / playing now = dark filled · already over = the light colour
        live && "ring-2 ring-foreground/60 ring-offset-1",
        w.state === "done" && "opacity-75 saturate-75", // owner 2026-12-22: a class that is over fades back — in dark mode too
        s.cancelled && "line-through opacity-50 grayscale",
        conflict && "outline outline-red-600 outline-dashed dark:outline-red-400",
        previewing && "outline-2 outline-primary outline-offset-1",
        dim?.(s) && "opacity-25",
      )}
      title={`${name} · ${s.start}–${endTime(s.start, s.minutes)} · ${t.label} · ${L.room(s.roomId)}`}
    >
            {!filled && <span className={cn("absolute inset-y-0 left-0 w-0.5", c.bar)} />}
      <div className={cn("flex items-center gap-1 font-semibold", filled ? "text-white/90" : c.text)}>
        {conflict && <AlertTriangleIcon className={cn("size-3 shrink-0", filled ? "text-white" : "text-danger")} />}
        <span className="truncate">{name}</span>
        {/* owner 2026-10-15: the same icons as the teacher board — state top-right, room / students as icons */}
        {w.state !== "scheduled" && !compact && <WorkIcon w={w} students={s.studentIds.length} className={cn("ml-auto", filled && "[&_svg]:text-white/90")} />}
      </div>
      {showTime && <div className={cn("truncate text-2xs tabular-nums", filled ? "text-white/75" : cn(c.text, "opacity-65"))}>{s.start}–{endTime(s.start, s.minutes)}</div>}
      {showGrades && <GradeChips plain className={cn(filled ? "text-white/75" : cn(c.text, "opacity-65"))} size="xs" max={compact ? 2 : 4} grades={s.studentIds.map((sid) => L.student(sid)?.grade ?? "")} planned={classes.find((c) => c.id === s.classId)?.grades} />}
      {/* owner 2026-12-21: every icon on ONE line — teacher (icon + name) · students · room · the special kind (Test / Trial …) */}
      {showMeta && <div className={cn("flex min-w-0 items-center gap-2 text-2xs [&_svg]:size-3", filled ? "text-white/75 [&_svg]:text-white/60" : cn(c.text, "opacity-65 [&_svg]:text-current"))}>
        {!compact && (
          <span className={cn("inline-flex min-w-0 items-center gap-1", t.missing && (filled ? "font-semibold underline decoration-dotted" : "font-medium text-warning"))} title={t.label}>
            <UserIcon className="size-3.5 shrink-0" /><span className="truncate">{t.label}</span>
          </span>
        )}
        <StudentsMeta n={s.studentIds.length} />
        <RoomMeta roomId={s.roomId} />
      </div>}
      {/* owner 2026-12-22: the kind badge (Test / Trial …) is a corner tab flush with the card's bottom-right edge — out of the name, time and icon lines */}
      {kindBadge}
    </Button>
  )
  // owner 2026-12-21: hovering a clashing class → a small card with the problem and a "แก้ปัญหา" button (opens the floating fixer)
  if (!fix) return card
  return (
    <HoverCard>
      <HoverCardTrigger render={card} />
      <HoverCardContent side="right" align="start" className="space-y-2 p-3">
        <p className="flex items-center gap-1.5 text-sm font-medium text-danger"><AlertTriangleIcon className="size-4 shrink-0" /> คาบนี้ชนกับคาบอื่น</p>
        <p className="text-xs text-muted-foreground">{fix.message}</p>
        <Button size="s" variant="destructive" type="button" onClick={(e) => { e.stopPropagation(); openFix(fix.ids) }}>แก้ปัญหา</Button>
      </HoverCardContent>
    </HoverCard>
  )
}

/** Assign overlapping sessions to side-by-side columns. */
function layout(list: Session[]) {
  const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start))
  const cols: Session[][] = []
  const pos = new Map<string, { col: number; cols: number; gid: string; gEnd: number; gStart: number }>()
  let group: Session[] = [], groupEnd = -1
  const flush = () => {
    const n = Math.max(1, ...group.map((s) => pos.get(s.id)!.col + 1))
    group.forEach((s) => { const q = pos.get(s.id)!; q.cols = n; q.gid = group[0].id; q.gEnd = groupEnd; q.gStart = Math.min(...group.map((x) => toMinutes(x.start))) })
    group = []
    cols.length = 0
  }
  for (const s of sorted) {
    const st = toMinutes(s.start)
    if (st >= groupEnd && group.length) flush()
    let c = cols.findIndex((col) => toMinutes(col[col.length - 1].start) + col[col.length - 1].minutes <= st)
    if (c === -1) { cols.push([s]); c = cols.length - 1 } else cols[c].push(s)
    pos.set(s.id, { col: c, cols: 1, gid: s.id, gEnd: st + s.minutes, gStart: st })
    group.push(s)
    groupEnd = Math.max(groupEnd, st + s.minutes)
  }
  if (group.length) flush()
  return pos
}

function TimeGutter() {
  const ax = useAxis()
  return (
    <div data-swipe-fixed className="sticky left-0 z-[15] w-12 shrink-0 bg-background shadow-[1px_0_0_0_color-mix(in_oklab,var(--border)_45%,transparent)]" style={{ height: ax.height }}>
      {Array.from({ length: (ax.end - ax.start) / 60 }, (_, i) => ax.start + i * 60).filter((m) => !ax.runs.some((r) => m >= r.start && m < r.end)).map((m, i) => (
        <div key={m} className={cn("absolute right-2 text-2xs text-muted-foreground tabular-nums", i === 0 ? "top-1" : "-translate-y-1/2")} style={i === 0 ? undefined : { top: ax.y(m) }}>
          {fromMinutes(m)}
        </div>
      ))}
      {ax.runs.map((r) => (
        <div key={r.start} className="absolute right-2 -translate-y-1/2 text-2xs text-muted-foreground" style={{ top: ax.y(r.start) + ax.gap / 2 }} title={`${fromMinutes(r.start)}–${fromMinutes(r.end)} ไม่มีคลาส`}>⋯</div>
      ))}
    </div>
  )
}

function Column({ date, sessions, ctx, onSlot, maxCols = 3, onMore }: { date: DateStr; sessions: Session[]; ctx: CardCtx; onSlot?: (start: string) => void; maxCols?: number; onMore?: () => void }) {
  const [over, setOver] = useState(false)
  const [hov, setHov] = useState<{ from: number; to: number } | null>(null)
  const branch = useBranch()
  const holidays = useStore((s) => s.holidays)
  const hours = branch.hours[weekdayOf(date)]
  const holiday = isHoliday(date, branch.id, holidays)
  const pos = layout(sessions)
  const attendance = useStore((st) => st.attendance)
  const summaries = useStore((st) => st.summaries)
  // owner 2026-12-21: while a clash fix is previewed, a moved class glides to its new place (never on zoom / normal use)
  const previewing = useConflictFix((st) => !!st.preview)
  const ax = useAxis()
  const { start: DAY_START, end: DAY_END, height } = ax
  const past = date < toDateStr(ctx.now)
  // owner 2026-12-21: hovering shows the free part of the hour a click will create — never covers an existing class
  const slotAt = (e: { clientY: number; currentTarget: HTMLElement }): { from: number; to: number } | null => {
    if (!onSlot || past || !hours || holiday) return null
    const m = ax.at(e.clientY - e.currentTarget.getBoundingClientRect().top)
    const h = Math.floor(m / 60) * 60
    let from = Math.max(h, toMinutes(hours.open))
    let to = Math.min(h + 60, toMinutes(hours.close))
    if (date === toDateStr(ctx.now)) from = Math.max(from, ctx.now.getHours() * 60 + ctx.now.getMinutes())
    const busy = sessions.filter((x) => !x.cancelled).map((x) => [toMinutes(x.start), toMinutes(x.start) + x.minutes] as const)
    if (busy.some(([s0, s1]) => m >= s0 && m < s1)) return null
    for (const [s0, s1] of busy) {
      if (s1 <= from || s0 >= to) continue
      if (s1 <= m) from = Math.max(from, s1)
      else if (s0 > m) to = Math.min(to, s0)
    }
    return to - from >= 15 && m >= from && m < to ? { from, to } : null
  }
  return (
    <div
      data-swipe-move
      className={cn("relative flex-1 border-l border-border/45", hov !== null && "cursor-pointer", (!hours || holiday) && "bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,var(--muted)_6px,var(--muted)_12px)]", over && "bg-primary/10")}
      style={{ height }}
      onDragOver={(e) => {
        if (!hours || holiday || !e.dataTransfer.types.includes("text/session")) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onMouseMove={(e) => setHov((e.target as HTMLElement).closest("[data-session-id],button") ? null : slotAt(e))}
      onMouseLeave={() => setHov(null)}
      onDrop={(e) => {
        setOver(false)
        const id = e.dataTransfer.getData("text/session")
        if (!id) return
        const y = e.clientY - e.currentTarget.getBoundingClientRect().top
        ctx.onMove(id, { date, start: fromMinutes(Math.round(ax.at(y) / 15) * 15) })
      }}
      onClick={(e) => {
        const sl = slotAt(e)
        if (sl) onSlot?.(fromMinutes(sl.from))
      }}
    >
      {Array.from({ length: (DAY_END - DAY_START) / 60 }, (_, i) => DAY_START + i * 60).filter((m) => !ax.runs.some((r) => m >= r.start && m < r.end)).filter((m) => ax.y(m) > 0).map((m) => <div key={m} className="absolute inset-x-0 border-t border-dashed border-border/40" style={{ top: ax.y(m) }} />)}
      {ax.runs.map((r) => <div key={r.start} className="pointer-events-none absolute inset-x-0 border-y border-dashed border-border bg-muted/50" style={{ top: ax.y(r.start), height: ax.gap }} />)}
      {hours && !holiday && (
        <>
          <div className="absolute inset-x-0 top-0 bg-muted/60" style={{ height: ax.y(Math.max(DAY_START, toMinutes(hours.open))) }} />
          <div className="absolute inset-x-0 bottom-0 bg-muted/60" style={{ top: ax.y(Math.min(DAY_END, toMinutes(hours.close))) }} />
        </>
      )}
      {hov !== null && (
        <div className="pointer-events-none absolute inset-x-0 z-[5] p-0.5" style={{ top: ax.y(hov.from), height: ax.y(hov.to) - ax.y(hov.from) }}>
          <div className="flex size-full items-center justify-center gap-1.5 rounded-xl border bg-muted text-sm text-muted-foreground">
            <PlusIcon className="size-4" aria-hidden />
            สร้างคลาส
          </div>
        </div>
      )}
      {holiday && <div className="absolute inset-x-1 top-1 rounded bg-danger-soft px-1 text-2xs text-danger-ink">{nm(holiday.name)}</div>}
      {sessions.map((s) => {
        const p = pos.get(s.id)!
        const top = ax.y(toMinutes(s.start))
        // owner 2026-12-21: a group with more side-by-side classes than fit gets ONE vertical "+N" strip on the right edge of the column, as tall as the group; the cards share the width left of it
        const hasMore = p.cols > maxCols
        const h = Math.max(ax.y(toMinutes(s.start) + s.minutes) - top, 0)
        if (p.col >= maxCols) {
          if (p.col === maxCols) {
            return (
              <Button variant="ghost" size="inline" key={`more-${s.id}`} aria-label={`+${p.cols - maxCols}`} title={`+${p.cols - maxCols}`} onClick={(e) => { e.stopPropagation(); onMore?.() }} className={cn("absolute right-0.5 z-10 rounded-full p-0 transition-none hover:opacity-80", subjectColor(s.subject).bar, workState(s, ctx.now, attendance, summaries).state === "done" && "opacity-60 saturate-50")} style={{ top: top + 2, height: Math.max(Math.min(h, ax.height - top) - 4, 20), width: MORE_W }} />
            )
          }
          return null
        }
        const cols = Math.min(p.cols, maxCols)
        return (
          <div key={s.id} className={cn("absolute p-0.5 max-sm:p-px", previewing && "transition-[top,height,left,width] duration-300 ease-out")} style={{ top, height: h, left: hasMore ? `calc((100% - ${MORE_W + 4}px) * ${p.col / cols})` : `${(p.col / cols) * 100}%`, width: hasMore ? `calc((100% - ${MORE_W + 4}px) / ${cols})` : `${100 / cols}%` }}>
            <SessionCard s={s} {...ctx} compact={cols > 1 || h < 50} boxH={h - 4} />
          </div>
        )
      })}
      {date === toDateStr(ctx.now) && (() => {
        const m = ctx.now.getHours() * 60 + ctx.now.getMinutes()
        return m > DAY_START && m < DAY_END ? <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-danger" style={{ top: ax.y(m) }} /> : null
      })()}
    </div>
  )
}

function WeekView({ from, dayCount = 7, sessions, onDay, onSlot, today, hideEmpty, showDay, zoom: zoomIn, zMin: setZMin, onZoom, ...ctx }: CardCtx & { zoom: number; zMin: (z: number) => void; onZoom: (z: number) => void; showDay: (d: DateStr) => boolean; from: DateStr; dayCount?: number; sessions: Session[]; onDay: (d: DateStr) => void; onSlot?: (d: DateStr, start: string) => void; today: DateStr; hideEmpty: boolean }) {
  // owner 2026-10-12: hide the days with no classes — fewer, wider columns (the switch is on the filter row, 2026-10-15)
  const all = Array.from({ length: dayCount }, (_, i) => addDays(from, i)).filter((d) => dayCount === 1 || showDay(d))
  const busy = all.filter((d) => sessions.some((s) => s.date === d && !s.cancelled))
  const days = hideEmpty && busy.length ? busy : all
  const [box, fill] = useFillHeight<HTMLDivElement>()
  const branch = useBranch()
  const daysKey = days.join()
  const inView = useMemo(() => sessions.filter((x) => daysKey.includes(x.date)), [sessions, daysKey])
  const full = dayRange(branch.brand, inView)
  // owner 2026-12-21: the fold button also cuts the hours nobody uses — the axis keeps only a thin "⋯" strip where time was skipped
  const range = hideEmpty ? usedRange(full, inView) : full
  const runs = useMemo(() => (hideEmpty ? emptyRuns({ start: range.start, end: range.end }, inView) : []), [hideEmpty, range.start, range.end, inView])
  const shownHours = (range.end - range.start) / 60 - runs.reduce((a, r) => a + (r.end - r.start) / 60, 0)
  // header row 39 px + the box border 2 px = 41 (measured; 34 left a few px of scrollbar at "fit") (no gap under it — owner 2026-12-21); hours never shrink below the normal size
  const fitHourPx = fill ? (fill - 41 - runs.length * FOLD_GAP) / shownHours : HOUR_PX
  const baseHourPx = Math.max(HOUR_PX, fitHourPx)
  // owner 2026-12-21: zooming OUT stops where the whole day just fits the box — never an endless empty space below
  const zMin = Math.min(1, Math.max(0.3, fitHourPx / baseHourPx))
  const zoom = Math.max(zoomIn, zMin)
  const hourPx = baseHourPx * zoom
  useEffect(() => { setZMin(zMin) }, [zMin, setZMin])
  const zMinRef = useRef(zMin)
  useEffect(() => { zMinRef.current = zMin }, [zMin])
  // owner 2026-12-21: zoom the calendar (Ctrl / Cmd + wheel or a touchpad pinch, around the pointer — like the invoice preview) and drag it
  // to move around (the global DragScroll pans this scroll box; class cards drag on their own). The scroll position is corrected after the
  // new size renders, from how much the content really grew, so the point under the pointer stays put.
  const zoomRef = useRef(zoom)
  const anchor = useRef<{ ox: number; oy: number; w: number; h: number; hh: number; sl: number; st: number } | null>(null)
  const lastScroll = useRef({ l: 0, t: 0 })
  const prevZoom = useRef(zoom)
  useEffect(() => { zoomRef.current = zoom }, [zoom])
  useEffect(() => {
    const el = box.current
    if (!el) return
    // owner 2026-12-21: the sticky header (top) and the hour gutter (left) never scale — the anchor ignores them, so the point under the fingers / pointer stays put
    const mark = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect()
      anchor.current ??= { ox: cx - r.left, oy: cy - r.top, w: el.scrollWidth, h: el.scrollHeight, hh: (el.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0, sl: el.scrollLeft, st: el.scrollTop }
    }
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const from = Math.max(zoomRef.current, zMinRef.current)
      const k = Math.abs(e.deltaY) < 40 ? 0.014 : 0.0025
      const to = Math.min(Math.max(from * Math.exp(-e.deltaY * k), zMinRef.current), CAL_ZOOM[CAL_ZOOM.length - 1])
      if (to === from) return
      mark(e.clientX, e.clientY)
      zoomRef.current = to
      onZoom(to)
    }
    // two-finger pinch on a touch screen: zoom around the midpoint of the fingers
    let p0 = 0, z0 = 1
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const onTouchStart = (e: TouchEvent) => { if (e.touches.length === 2) { p0 = dist(e.touches); z0 = Math.max(zoomRef.current, zMinRef.current) } else p0 = 0 }
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !p0) return
      e.preventDefault()
      const to = Math.min(Math.max(z0 * (dist(e.touches) / p0), zMinRef.current), CAL_ZOOM[CAL_ZOOM.length - 1])
      if (Math.abs(to - zoomRef.current) < 0.005) return
      mark((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2)
      zoomRef.current = to
      onZoom(to)
    }
    // the scroll position BEFORE a zoom — the browser clamps it the moment the content shrinks, so it cannot be read afterwards
    const onScroll = () => { lastScroll.current = { l: el.scrollLeft, t: el.scrollTop } }
    el.addEventListener("scroll", onScroll, { passive: true })
    el.addEventListener("wheel", onWheel, { passive: false })
    el.addEventListener("touchstart", onTouchStart, { passive: true })
    el.addEventListener("touchmove", onTouchMove, { passive: false })
    return () => { el.removeEventListener("scroll", onScroll); el.removeEventListener("wheel", onWheel); el.removeEventListener("touchstart", onTouchStart); el.removeEventListener("touchmove", onTouchMove) }
  }, [box, onZoom])
  // owner 2026-12-22: opening a week puts TODAY in the middle of the screen (e.g. Thursday → Thursday centred), not Monday at the left edge
  useLayoutEffect(() => {
    const el = box.current
    const i = days.indexOf(today)
    if (!el || dayCount === 1 || i < 0 || el.scrollWidth <= el.clientWidth + 2) return
    const cw = (el.scrollWidth - GUTTER_W) / days.length
    el.scrollTo({ left: (i + 0.5) * cw - (el.clientWidth - GUTTER_W) / 2 })
    lastScroll.current = { l: el.scrollLeft, t: el.scrollTop }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daysKey, today, dayCount])
  useLayoutEffect(() => {
    const el = box.current
    const old = prevZoom.current
    prevZoom.current = zoom
    if (!el || old === zoom) return
    // a zoom from the keys / buttons has no pointer — it zooms around the middle of what is on screen
    const a = anchor.current ?? { ox: el.clientWidth / 2, oy: el.clientHeight / 2, w: 0, h: 0, hh: 0, sl: lastScroll.current.l, st: lastScroll.current.t }
    const hh = a.hh || ((el.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0)
    anchor.current = null
    if (a.w) {
      // eslint-disable-next-line react-hooks/immutability -- scrolling the DOM box of a ref
      el.scrollLeft = (a.sl + a.ox - GUTTER_W) * ((el.scrollWidth - GUTTER_W) / (a.w - GUTTER_W)) + GUTTER_W - a.ox
      el.scrollTop = (a.st + a.oy - hh) * ((el.scrollHeight - hh) / (a.h - hh)) + hh - a.oy
    } else {
      // no "before" size was recorded: keep the same fraction of the content in the middle
      const f = zoom / old
      el.scrollTop = (a.st + a.oy - hh) * f + hh - a.oy
      el.scrollLeft = (a.sl + a.ox - GUTTER_W) * f + GUTTER_W - a.ox
    }
  }, [zoom, box])
  // owner 2026-12-21: one day never widens with zoom — only the hours get taller
  // owner 2026-12-22: ONE day never folds classes into "+N" and never scrolls sideways — every class side by side shares the width, cards just get narrower (they drop what no longer fits)
  const minW = dayCount === 1 ? 0 : Math.round(760 * zoom)
  return (
    <DayRange.Provider value={{ ...range, runs }}>
    <HourPx.Provider value={hourPx}>
    <div ref={box} style={fill ? { height: fill, overflowAnchor: "none" } : { overflowAnchor: "none" }} className="overflow-auto rounded-3xl border max-sm:-mx-4 max-sm:-mb-4 max-sm:rounded-none max-sm:border-0">
      <div className="sticky top-0 z-20 flex border-b border-border/50 bg-background text-xs" style={{ minWidth: minW }}>
        <div data-swipe-fixed className="sticky left-0 z-10 w-12 shrink-0 bg-background shadow-[1px_0_0_0_color-mix(in_oklab,var(--border)_45%,transparent)]" />
        {days.map((d) => (
          // owner 2026-12-21: same header as the Month view — the day on the left, that day's class count on the right
          <Button variant="ghost" size="inline" data-swipe-move key={d} onClick={() => onDay(d)} className={cn("flex flex-1 items-center justify-between gap-2 rounded-none border-0 border-l border-border/45 px-3 py-2 text-xs font-normal text-muted-foreground hover:bg-muted/60")}>
            <span className={cn("font-medium text-foreground", d === today && "font-semibold text-primary")}>{dayShort(weekdayOf(d))} {parseDate(d).getDate()}</span>
            <span className="tabular-nums">{sessions.filter((s) => s.date === d && !s.cancelled).length}</span>
          </Button>
        ))}
      </div>
      <div className="flex" style={{ minWidth: minW }}>
        <TimeGutter />
        {days.map((d) => <Column key={d} date={d} sessions={sessions.filter((s) => s.date === d)} ctx={ctx} maxCols={dayCount === 1 ? 99 : zoom >= 1.5 ? 3 : 2} onMore={() => onDay(d)} onSlot={onSlot && ((st) => onSlot(d, st))} />)}
      </div>
    </div>
    </HourPx.Provider>
    </DayRange.Provider>
  )
}

function MonthView({ from, month, sessions, onDay, today, conflictIds, hideEmpty }: { hideEmpty: boolean; from: DateStr; month: string; sessions: Session[]; onDay: (d: DateStr) => void; today: DateStr; conflictIds: Set<string> }) {
  const branch = useBranch()
  const classes = useStore((s) => s.classes)
  const holidays = useStore((s) => s.holidays)
  // owner 2026-12-22: a class that is already over shows in the light colour, one still to come / playing now stays dark (same rule as the day / week cards)
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const over = (s: Session) => s.date < today || (s.date === today && toMinutes(s.start) + s.minutes <= nowMin)
  // owner 2026-11-25: only the weeks the month really has (4–6) — no extra row of the next month; owner 2026-10-15: the rows still stretch to fill the screen, no empty space underneath
  const first = parseDate(`${month}-01`)
  const weeks = Math.ceil((daysBetween(from, toDateStr(first)) + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7)
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i))
  // owner 2026-12-21: every day of the week shows (Sat + Sun too); the fold button (same as Week / Day) hides the weekday columns with no class all month
  const cols = [1, 2, 3, 4, 5, 6, 0].filter((w) => !hideEmpty || days.some((d) => weekdayOf(d) === w && sessions.some((s) => s.date === d && !s.cancelled)))
  const grid = { gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }
  const [box, fill] = useFillHeight<HTMLDivElement>()
  return (
    <div ref={box} className="flex flex-col overflow-hidden rounded-3xl border max-sm:-mx-4 max-sm:-mb-4 max-sm:rounded-none max-sm:border-0" style={fill ? { minHeight: fill } : undefined}>
      {/* owner 2026-12-21: the weekday header has dividers like the cells, the name on the left and that weekday's class count of the month on the right */}
      <div className="grid border-b border-border/50 bg-background text-xs text-muted-foreground" style={grid}>
        {cols.map((w, i) => {
          return (
            <div key={w} className={cn("flex items-center justify-between gap-2 px-3 py-2", i > 0 && "border-l border-border/50")}>
              <span className="font-medium text-foreground">{dayShort(w as 0)}</span>
            </div>
          )
        })}
      </div>
      <div className="grid flex-1 auto-rows-fr" style={grid}>
        {days.filter((d) => cols.includes(weekdayOf(d))).map((d, i) => {
          // owner 2026-12-21: one 1px line everywhere — the outer edge is the card border, the header has its own bottom line
          const edge = cn(i < cols.length && "border-t-0", i % cols.length === 0 && "border-l-0")
          const list = sessions.filter((s) => s.date === d && !s.cancelled).sort((a, b) => a.start.localeCompare(b.start))
          const hol = isHoliday(d, branch.id, holidays)
          const conflict = list.some((s) => conflictIds.has(s.id))
          const special = periodsOn(branch, d)[0]
          return (
            // owner 2026-11-25: a real GRID — straight cells with grid lines, day number AND classes aligned left; a holiday / special-period day carries its icon (holiday red, special period teal)
            <Button variant="ghost" size="inline" key={d} onClick={() => onDay(d)}
              style={!hol && special ? { backgroundColor: `${HUE.teal.hex}14` } : undefined}
              className={cn("flex min-h-24 flex-col items-start justify-start gap-0 rounded-none border-0 border-t border-l border-border/50 p-1.5 text-left hover:bg-muted/60 max-sm:px-0.5", edge, // owner 2026-12-21: days of the neighbouring month are only context — the whole cell fades back
              d.slice(0, 7) !== month && "bg-muted/30 text-muted-foreground hover:bg-muted/40 [&>div]:opacity-50", hol && "bg-danger-soft/50 dark:bg-danger/10")}>
              <div className="flex w-full min-w-0 items-center gap-1 text-xs max-sm:px-1">
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", d === today && "bg-primary text-primary-foreground")}>{parseDate(d).getDate()}</span>
                {conflict && <span className="size-2 shrink-0 rounded-full bg-danger" title="มีคาบชนกัน" />}
                {hol && <span className="flex min-w-0 items-center gap-1 text-2xs text-danger-ink" title={nm(hol.name)}><PalmtreeIcon className="size-3 shrink-0" /><span className="truncate">{nm(hol.name)}</span></span>}
                {special && <span className="flex min-w-0 items-center gap-1 text-2xs" style={{ color: HUE.teal.hex }} title={`${tx("ช่วงพิเศษ")} ${nm(special.name)}`}><SunIcon className="size-3 shrink-0" />{!hol && <span className="truncate">{nm(special.name)}</span>}</span>}
              </div>
              <div className="mt-1 w-full space-y-0.5">
                {list.slice(0, 3).map((s) => (
                  <div key={s.id} className={cn("w-full truncate rounded px-1 text-left text-2xs", over(s) ? cn(subjectColor(s.subject).soft, subjectColor(s.subject).text, "border opacity-75 saturate-75") : subjectColor(s.subject).strong, !s.teacherId && !over(s) && "bg-warning text-white")}>{nm(classes.find((k) => k.id === s.classId)?.name ?? subjectsOf(s).join(" + "))}</div>
                ))}
                {list.length > 3 && <div className="text-left text-2xs text-muted-foreground">+{list.length - 3}</div>}
              </div>
            </Button>
          )
        })}
      </div>
    </div>
  )
}

