"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "@/components/icons"
import type { ClassPrefill } from "@/components/app/class-dialog"
import { ConflictResolver, liveConflicts } from "@/components/app/conflict-resolver"
import { PersonAvatar } from "@/components/app/photo-cell"
import { SessionContextMenu } from "@/components/app/session-sheet"
import { avatarTone, subjectColor } from "@/components/app/subject-color"
import { DAY_FULL, dayTone, MoveStudentDialog, RoomLine, SessionBlock, TeacherAwayBadge, TeacherDayDialog, TeacherDayMenu } from "@/components/calendar/week-teacher-board"
import { Button } from "@/components/ui/button"
import { addDays, fmtDate, toDateStr, toMinutes, weekdayOf } from "@/domain/dates"
import type { MoveTarget } from "@/domain/rules/scheduling"
import { isHoliday, sessionState, workState } from "@/domain/rules/scheduling"
import { subjectAbbr } from "@/domain/rules/settings"
import type { DateStr, Session, TimeStr } from "@/domain/types"
import { useBranch, useLookup, useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/** the smallest height one minute takes — a row grows past it when the students inside need more room */
const PX_PER_MIN = 1.2
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` as TimeStr

const ZOOM_MIN = 0.5
const ZOOM_MAX = 2

/** zoom the whole board — Ctrl / Cmd + wheel, a touchpad pinch or two fingers — keeping the point under the pointer where it is */
function useBoxZoom() {
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const z = useRef(1)
  useEffect(() => {
    if (!box) return
    const to = (next: number, cx: number, cy: number) => {
      const v = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next))
      if (Math.abs(v - z.current) < 0.005) return
      const r = box.getBoundingClientRect(), f = v / z.current
      const left = (box.scrollLeft + cx - r.left) * f - (cx - r.left), top = (box.scrollTop + cy - r.top) * f - (cy - r.top)
      z.current = v
      setZoom(v)
      requestAnimationFrame(() => box.scrollTo({ left, top }))
    }
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      to(z.current * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY)
    }
    let d0 = 0, z0 = 1
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const onTouchStart = (e: TouchEvent) => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = z.current } else d0 = 0 }
    const onTouchMove = (e: TouchEvent) => {
      if (!d0 || e.touches.length !== 2) return
      e.preventDefault()
      to(z0 * (dist(e.touches) / d0), (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2)
    }
    box.addEventListener("wheel", onWheel, { passive: false })
    box.addEventListener("touchstart", onTouchStart, { passive: true })
    box.addEventListener("touchmove", onTouchMove, { passive: false })
    return () => { box.removeEventListener("wheel", onWheel); box.removeEventListener("touchstart", onTouchStart); box.removeEventListener("touchmove", onTouchMove) }
  }, [box])
  return { box, setBox, zoom }
}

/** day band height in the week (px) — the teacher names pin right under it */
const BAND_PX = 36

/** the board fills the screen from its own top to the bottom edge, and shows step arrows while columns are off to a side */
function useBoard(box: HTMLDivElement | null, zoom: number) {
  const [edge, setEdge] = useState({ left: false, right: false })
  const [fill, setFill] = useState<number | null>(null)
  const measure = useCallback(() => {
    if (!box) return
    // a day scrolled past its own top has its teacher names pinned — mark it so they shrink
    const top = box.getBoundingClientRect().top - 4
    box.querySelectorAll<HTMLElement>("[data-day]").forEach((el) => { el.dataset.stuck = String(el.getBoundingClientRect().top < top) })
    const left = box.scrollLeft > 1, right = box.scrollLeft + box.clientWidth < box.scrollWidth - 1
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }))
  }, [box])
  useEffect(() => {
    if (!box) return
    const fit = () => { setFill(Math.max(240, window.innerHeight - (box.getBoundingClientRect().top + window.scrollY))); measure() }
    // the observer also fires once on attach — and again whenever the board grows (zoom, another day)
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    if (box.firstElementChild) ro.observe(box.firstElementChild)
    if (box.parentElement?.parentElement) ro.observe(box.parentElement.parentElement)
    window.addEventListener("resize", fit)
    return () => { ro.disconnect(); window.removeEventListener("resize", fit) }
  }, [box, measure])
  const step = (dir: -1 | 1) => box?.scrollBy({ left: dir * 256 * zoom, behavior: "smooth" })
  return { edge, fill, measure, step }
}

function BoardFrame({ setBox, board, className, children }: { setBox: (el: HTMLDivElement | null) => void; board: ReturnType<typeof useBoard>; className?: string; children: ReactNode }) {
  return (
    <div className="relative -mx-4 -mb-4 sm:-mx-6 sm:-mb-6">
      {(["left", "right"] as const).map((side) => board.edge[side] && (
        <Button key={side} variant="outline" size="icon-s" type="button" aria-label={side === "left" ? "ครูก่อนหน้า" : "ครูถัดไป"} onClick={() => board.step(side === "left" ? -1 : 1)}
          className={cn("absolute top-1/2 z-40 bg-card shadow-md max-sm:hidden", side === "left" ? "left-14" : "right-2")}>
          {side === "left" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
        </Button>
      ))}
      <div ref={setBox} onScroll={board.measure} style={{ height: board.fill ?? undefined }} className={cn("touch-pan-x touch-pan-y overflow-auto border-t bg-background", className)}>{children}</div>
    </div>
  )
}

/**
 * Trial view (Dai, 2026-12-25): one day as a calendar — time runs down, one column per teacher, and every class box lists its
 * students exactly like the teacher board (the same SessionBlock). The rows are CSS grid tracks cut at every start / end,
 * so a full class stretches its time span instead of clipping names, and all teachers stay lined up by time.
 */
export function DayLanes({ date, sessions, onOpen, onSlot, canCreate, hideEmpty, onMove, stacked, zoom: sharedZoom, teachers }: { stacked?: boolean; zoom?: number; teachers?: string[]; date: DateStr; sessions: Session[]; onOpen: (id: string) => void; onSlot: (p: ClassPrefill) => void; canCreate: boolean; hideEmpty?: boolean; onMove: (id: string, target: MoveTarget) => void }) {
  const branch = useBranch()
  const staff = useStore((s) => s.staff)
  const subjectNames = useStore((s) => s.system.subjectNames)
  const classes = useStore((s) => s.classes)
  const attendance = useStore((s) => s.attendance)
  const summaries = useStore((s) => s.summaries)
  const allSessions = useStore((s) => s.sessions)
  const holidays = useStore((s) => s.holidays)
  const me = useStore((s) => s.userId)
  const now = useNow(60_000)
  const today = toDateStr(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const L = useLookup()
  const [moving, setMoving] = useState<{ from: string; studentId: string; to: string } | null>(null)
  const [resolving, setResolving] = useState<string[] | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [dayAction, setDayAction] = useState<{ mode: "substitute" | "cancel"; teacherId: string; date: DateStr } | null>(null)
  const own = useBoxZoom()
  const { box, setBox } = own
  const zoom = sharedZoom ?? own.zoom
  const board = useBoard(stacked ? null : box, zoom)
  const fill = board.fill

  const live = useMemo(() => sessions.filter((s) => s.date === date && !s.cancelled).sort((a, b) => a.start.localeCompare(b.start)), [sessions, date])
  const clashIds = useMemo(() => new Set(liveConflicts(live.map((x) => x.id), allSessions.filter((x) => x.branchId === branch.id), { branch, staff, now }).flatMap((c) => c.sessionIds)), [live, allSessions, branch, staff, now])

  // same order as the teacher board: a teacher finds their own column first
  const teacherIds = useMemo(() => {
    const name = (id: string) => staff.find((t) => t.id === id)?.nickname ?? "~"
    // a teacher on leave keeps their column, so the leave can be seen (and taken back)
    const onLeave = allSessions.filter((x) => x.date === date && x.branchId === branch.id && x.teacherLeave).map((x) => x.teacherLeave!.teacherId)
    const ids = [...new Set([...(teachers ?? []), ...live.map((s) => s.teacherId ?? ""), ...onLeave])].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : name(a).localeCompare(name(b), "th")))
    return staff.find((t) => t.id === me)?.roles.includes("teacher") ? [me, ...ids.filter((id) => id !== me)] : ids
  }, [live, staff, me, allSessions, date, branch.id, teachers])

  const start = (s: Session) => toMinutes(s.start)
  const end = (s: Session) => toMinutes(s.start) + s.minutes

  // a teacher with two classes at once gets two side-by-side lanes
  const columns = teacherIds.map((tid) => {
    const lanes: number[] = []
    const items = live.filter((s) => (s.teacherId ?? "") === tid).map((s) => {
      let lane = lanes.findIndex((e) => e <= start(s))
      if (lane < 0) lane = lanes.length
      lanes[lane] = end(s)
      return { s, lane }
    })
    return { tid, items, lanes: Math.max(1, lanes.length) }
  })

  const hours = branch.hours[weekdayOf(date)]
  const froms = [hours ? toMinutes(hours.open) : null, ...live.map(start)].filter((x): x is number => x !== null)
  const tos = [hours ? toMinutes(hours.close) : null, ...live.map(end)].filter((x): x is number => x !== null)
  const closed = !hours || isHoliday(date, branch.id, holidays)

  if (!live.length && (closed || !froms.length)) return <p className="rounded-3xl border p-6 text-center text-sm text-muted-foreground">ไม่มีคลาส</p>
  if (!columns.length) return <p className="rounded-3xl border p-6 text-center text-sm text-muted-foreground">ยังไม่มีคลาสวันนี้</p>

  const first = Math.floor(Math.min(...froms) / 60) * 60
  const last = Math.ceil(Math.max(...tos) / 60) * 60
  const hourMarks = Array.from({ length: (last - first) / 60 }, (_, i) => first + i * 60)
  // every hour, start and end is a grid line
  const marks = [...new Set([...hourMarks, last, ...(hours ? [toMinutes(hours.open), toMinutes(hours.close)] : []).filter((m) => m > first && m < last), ...live.flatMap((s) => [start(s), end(s)])])].sort((a, b) => a - b)
  const row = (m: number) => marks.indexOf(m) + 2 // row 1 = the teacher names
  const gridRow = (a: number, b: number) => `${row(a)} / ${row(b)}`
  // every teacher column is the same width (Dai, 2026-12-25): each is cut into `split` sub-tracks, so two classes at once share the column instead of widening it
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const split = columns.reduce((n, c) => (n * c.lanes) / gcd(n, c.lanes), 1)
  const colStart = (i: number) => 2 + i * split
  const gridTemplateColumns = `3rem repeat(${columns.length * split}, minmax(${16 / split}rem, 1fr))`
  const used = (m: number) => live.some((s) => start(s) < Math.floor(m / 60) * 60 + 60 && end(s) > Math.floor(m / 60) * 60)
  // folding takes the empty hours out altogether — no strip, no grey; only the hours with a class card stay (Dai, 2026-12-25)
  const folded = (m: number) => !!hideEmpty && !used(m)
  const shown = hourMarks.filter((m) => !folded(m))
  const track = (from: number, to: number) => (folded(from) ? "0px" : `minmax(${(to - from) * PX_PER_MIN}px, auto)`)
  const gridTemplateRows = `4.25rem ${marks.slice(1).map((m, i) => track(marks[i], m)).join(" ")}`
  const holiday = holidays.find((h) => isHoliday(date, branch.id, [h]))
  // the free stretches of a column (≥ 15 นาที, inside opening hours), cut at every hour
  const freeSlots = (items: { s: Session }[]) => hourMarks.flatMap((m) => {
    if (!hours || closed || folded(m)) return []
    let from = Math.max(m, toMinutes(hours.open))
    const to = Math.min(m + 60, toMinutes(hours.close))
    const out: [number, number][] = []
    for (const { s } of [...items].sort((a, b) => start(a.s) - start(b.s))) {
      if (end(s) <= from || start(s) >= to) continue
      if (start(s) - from >= 15) out.push([from, start(s)])
      from = Math.max(from, end(s))
    }
    if (to - from >= 15) out.push([from, to])
    return out
  })
  const drop = (e: React.DragEvent<HTMLElement>, from: number, teacherId: string) => {
    const id = e.dataTransfer.getData("text/session")
    if (!id) return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    const at = from + Math.floor((((e.clientY - r.top) / r.height) * 60) / 15) * 15
    onMove(id, { date, start: hhmm(at), teacherId: teacherId || undefined })
  }
  const nowRow = date === today ? marks.findIndex((m, i) => i < marks.length - 1 && m <= nowMin && nowMin < marks[i + 1]) : -1
  const dayDate = (d: DateStr) => fmtDate(d, { weekday: true })

  // in the week the days share one scroll box: the day band pins at the top, the teacher names right under it
  const headTop = stacked ? BAND_PX / zoom : 0
  const grid = (
      <div data-day={stacked ? undefined : ""} className={cn("grid min-w-fit text-sm", !stacked && "group/sec")} style={{ gridTemplateColumns, gridTemplateRows, zoom, minHeight: !stacked && fill ? fill / zoom - 1 : undefined }}>
        <div data-swipe-fixed className="sticky left-0 z-30 h-17 self-start border-b border-border/50 bg-background group-data-[stuck=true]/sec:h-11" style={{ gridColumn: 1, gridRow: 1, top: headTop }} />
        {columns.map((c, i) => {
          const t = staff.find((x) => x.id === c.tid)
          const away = allSessions.filter((x) => x.date === date && x.teacherLeave?.teacherId === c.tid)
          return (
            <div key={c.tid || "none"} data-swipe-move className={cn("group/head flex h-17 self-start items-center gap-3 transition-[height] duration-200 group-data-[stuck=true]/sec:h-11 group-data-[stuck=true]/sec:shadow-sm border-b border-l border-border/50 bg-card px-4", "sticky z-20")} style={{ gridColumn: `${colStart(i)} / span ${split}`, gridRow: 1, top: headTop }}>
              {t ? <PersonAvatar person={t} className="size-11 text-base transition-all duration-200 group-data-[stuck=true]/sec:size-8 group-data-[stuck=true]/sec:text-sm" /> : <span className={cn("grid size-11 shrink-0 place-items-center rounded-full text-base font-semibold group-data-[stuck=true]/sec:size-8 group-data-[stuck=true]/sec:text-sm", avatarTone("none"))}>?</span>}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.tid ? L.teacher(c.tid).label : "ยังไม่มีครู"}</p>
                <p className="truncate text-xs text-muted-foreground group-data-[stuck=true]/sec:hidden">{t?.subjects.map((x) => subjectAbbr(x, subjectNames)).join(" · ") || "—"}</p>
              </div>
              <TeacherAwayBadge away={away} />
              <span className="text-xs text-muted-foreground tabular-nums">{c.items.length}</span>
              {canCreate && !!c.tid && <TeacherDayMenu tid={c.tid} date={date} away={away} n={c.items.length} upcoming={date >= today} closed={!hours} holiday={!!holiday} firstSlot={hours?.open} onSlot={onSlot} onDayAction={setDayAction} />}
            </div>
          )
        })}

        {/* the hour column and the hour lines */}
        {shown.map((m) => (
          <div key={`t-${m}`} data-swipe-fixed className="sticky left-0 z-10 border-t border-border/45 bg-background px-1 pt-1 text-center text-2xs text-muted-foreground tabular-nums" style={{ gridColumn: 1, gridRow: gridRow(m, m + 60) }}>{hhmm(m)}</div>
        ))}
        {/* one drop zone per hour (drag a class here to change its time / teacher) · shaded outside opening hours */}
        {columns.map((c, i) => shown.map((m) => {
          const shut = closed || !hours || m + 60 <= toMinutes(hours.open) || m >= toMinutes(hours.close)
          return (
            <div key={`h-${c.tid}-${m}`} data-swipe-move className={cn("border-t border-l border-border/45", shut && "bg-muted/60")} style={{ gridColumn: `${colStart(i)} / span ${split}`, gridRow: gridRow(m, m + 60) }}
              onDragOver={(e) => { if (canCreate && !closed && e.dataTransfer.types.includes("text/session")) e.preventDefault() }}
              onDrop={(e) => drop(e, m, c.tid)} />
          )
        }))}
        {canCreate && columns.map((c, i) => !!c.tid && freeSlots(c.items).map(([from, to]) => (date > today || (date === today && to > nowMin)) && (
          <div key={`f-${c.tid}-${from}`} data-swipe-move className="group/cell p-0.5" style={{ gridColumn: `${colStart(i)} / span ${split}`, gridRow: gridRow(from, to) }}
            onDragOver={(e) => { if (e.dataTransfer.types.includes("text/session")) e.preventDefault() }}
            onDrop={(e) => drop(e, Math.floor(from / 60) * 60, c.tid)}>
            <Button variant="ghost" size="inline" type="button" onClick={() => onSlot({ date, start: hhmm(from), teacherId: c.tid })}
              className="flex size-full items-center justify-center gap-1.5 rounded-xl text-sm text-transparent group-hover/cell:bg-muted group-hover/cell:text-muted-foreground">
              <PlusIcon className="size-4" /> สร้างคลาส
            </Button>
          </div>
        )))}
        {holiday && <div className="pointer-events-none z-[6] m-1 self-start justify-self-start rounded bg-danger-soft px-2 py-0.5 text-2xs text-danger-ink" style={{ gridColumn: "2 / -1", gridRow: 2 }}>{holiday.name}</div>}

        {columns.map((c, i) => c.items.map(({ s, lane }) => {
          const ended = date < today || (date === today && end(s) <= nowMin)
          const state = workState(s, now, attendance, summaries).state
          return (
            <div key={s.id} data-swipe-move data-session-id={s.id} role="button" tabIndex={-1}
              draggable={canCreate && sessionState(s, now) === "upcoming"}
              onDragStart={(e) => { if (e.target !== e.currentTarget) return; e.dataTransfer.setData("text/session", s.id); e.dataTransfer.effectAllowed = "move" }} className="z-[5] flex min-w-0 p-0.5" style={{ gridColumn: `${colStart(i) + lane * (split / c.lanes)} / span ${split / c.lanes}`, gridRow: gridRow(start(s), end(s)) }}
              onContextMenu={(e) => {
                if (!(canCreate || s.teacherId === me || s.coTeacherIds.includes(me)) || (e.target as HTMLElement).closest("input, textarea, [role=menu], [role=dialog]")) return
                e.preventDefault()
                setMenu({ id: s.id, x: e.clientX, y: e.clientY })
              }}
              onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a, input, textarea, [role=menu], [role=menuitem], [role=dialog]")) onOpen(s.id) }}>
              <div className={cn("relative min-w-0 flex-1 cursor-pointer overflow-hidden rounded-xl border bg-card pl-1 shadow-xs outline-2 -outline-offset-2 outline-transparent transition-[outline-color] hover:outline-primary/50", ended && "opacity-75", clashIds.has(s.id) && "border-danger ring-1 ring-danger")}>
                <span className={cn("absolute inset-y-0 left-0 w-1", subjectColor(s.subject).bar)} />
                <SessionBlock s={s}
                  room={<RoomLine inCell sessions={[s]} classes={classes} clash={clashIds.has(s.id) ? [s.id] : []} onResolve={canCreate ? setResolving : undefined} />}
                  state={state} ended={ended} dayDate={dayDate}
                  canEdit={canCreate || s.teacherId === me || s.coTeacherIds.includes(me)}
                  onOpen={onOpen} klass={classes.find((k) => k.id === s.classId)} attendance={attendance} allSessions={allSessions}
                  canDrag={canCreate} onDropStudent={(from, studentId) => from !== s.id && setMoving({ from, studentId, to: s.id })} />
              </div>
            </div>
          )
        }))}

        {nowRow >= 0 && (
          <div className="pointer-events-none relative z-[8]" style={{ gridColumn: "2 / -1", gridRow: nowRow + 2 }}>
            <span className="absolute inset-x-0 h-px bg-danger" style={{ top: `${((nowMin - marks[nowRow]) / (marks[nowRow + 1] - marks[nowRow])) * 100}%` }} />
          </div>
        )}
      </div>
  )
  const dialogs = (
    <>
      {menu && <SessionContextMenu key={`${menu.id}-${menu.x}-${menu.y}`} {...menu} onClose={() => setMenu(null)} />}
      {dayAction && <TeacherDayDialog {...dayAction} onClose={() => setDayAction(null)} />}
      {moving && <MoveStudentDialog {...moving} onClose={() => setMoving(null)} />}
      {resolving && <ConflictResolver sessionIds={resolving} onClose={() => setResolving(null)} onOpen={(id) => { setResolving(null); onOpen(id) }} />}
    </>
  )

  if (stacked) return (
    <section id={`day-${date}`} data-day="" className="group/sec min-w-fit border-b">
      {dialogs}
      <div className={cn("sticky top-0 z-[25] flex items-center text-sm font-semibold", dayTone(date, today))} style={{ height: BAND_PX }}>
        <span className="sticky left-0 px-4 whitespace-nowrap">{DAY_FULL[weekdayOf(date)]} {fmtDate(date, { year: true })}{date === today ? " · วันนี้" : date < today ? " · ผ่านไปแล้ว" : ""}{holiday ? " · วันหยุด" : !hours ? " · สาขาปิด" : ""}</span>
      </div>
      {grid}
    </section>
  )

  return (
    <BoardFrame setBox={setBox} board={board}>
      {dialogs}
      {grid}
    </BoardFrame>
  )
}

/** the week in the calendar-by-teacher look: the days stacked, scrolling down like the teacher table (Dai, 2026-12-25) · one zoom for all days */
export function WeekLanes({ from, showDay, ...props }: Omit<Parameters<typeof DayLanes>[0], "date" | "stacked" | "zoom" | "teachers"> & { from: DateStr; showDay?: (d: DateStr) => boolean }) {
  const { box, setBox, zoom } = useBoxZoom()
  const board = useBoard(box, zoom)
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    .filter((d) => !showDay || showDay(d))
    .filter((d) => !props.hideEmpty || props.sessions.some((s) => s.date === d && !s.cancelled))
  // the same teachers on every day, so the columns line up down the week
  const teachers = useMemo(() => [...new Set(props.sessions.filter((s) => !s.cancelled && s.date >= from && s.date <= addDays(from, 6)).map((s) => s.teacherId ?? ""))], [props.sessions, from])
  return (
    <BoardFrame setBox={setBox} board={board}>
      <div className="min-w-fit">
        {days.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">ยังไม่มีคลาสสัปดาห์นี้</p>}
        {days.map((date) => <DayLanes key={date} {...props} date={date} stacked zoom={zoom} teachers={teachers} />)}
      </div>
    </BoardFrame>
  )
}
