"use client"
/* eslint-disable react/forbid-elements -- ds-exception: a room is one big clickable picture (a plain <button> wrapping an svg), not a styled control */

import { useLayoutEffect, useMemo, useRef, useState } from "react"
import { AlertTriangleIcon, PalmtreeIcon, RadioIcon } from "lucide-react"
import { useBranchScope } from "@/components/app/branch-scope"
import { Pill } from "@/components/app/badges"
import { FilterMenu } from "@/components/app/filter-menu"
import { CountdownPills, usePeriodCountdown } from "@/components/app/period-countdown"
import { PersonAvatar } from "@/components/app/photo-cell"
import { WEEKDAY_TONE } from "@/components/app/tags"
import { WORK_ORDER } from "@/components/app/work-state"
import { classTypeOf } from "@/components/calendar/session-meta"
import { Empty } from "@/components/app/empty"
import { Page, PageHeader, RangeStepper } from "@/components/app/page-layout"
import { SessionSheet } from "@/components/app/session-sheet"
import { subjectHex } from "@/components/app/subject-color"
import { RoomDefs, RoomTop, type SceneRoom } from "@/components/visualize/room-top"
import { Badge } from "@/components/ui/badge"
import { addDays, endTime, fmtDate, fromMinutes, TH_DAYS_FULL, toDateStr, toMinutes, weekdayOf } from "@/domain/dates"
import { calendarNotesFor } from "@/domain/rules/calendar-notes"
import { staffAt } from "@/domain/rules/permissions"
import { findConflicts, isHoliday, periodsOn, removedWithClass, sessionState, WORK_LABEL, workState, type WorkState } from "@/domain/rules/scheduling"
import { subjectAbbr } from "@/domain/rules/settings"
import { dayRange, HOUR_PX, LANE_PX, packLane } from "@/domain/rules/visualize"
import { useLookup, useNow, useQueryState } from "@/lib/hooks"
import { nm, tx } from "@/lib/i18n"
import { staffAvatar, studentAvatar } from "@/lib/avatar"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

const dayTone = (date: string, today: string) => { const t = WEEKDAY_TONE[weekdayOf(date)]; return date === today ? t.strong : date < today ? t.faded : t.soft }
const spanOf = (s: { start: string; minutes: number }) => ({ startMin: toMinutes(s.start), endMin: toMinutes(s.start) + s.minutes })

/**
 * Visualize (owner 2026-12-09): the school seen from above, laid out like the Calendar day board — a column per teacher, time running down,
 * a classroom per class whose HEIGHT is the length of the class. A line marks the real time on today.
 */
export default function VisualizePage() {
  const scope = useBranchScope()
  const now = useNow()
  const sessions = useStore((s) => s.sessions)
  const classes = useStore((s) => s.classes)
  const students = useStore((s) => s.students)
  const staff = useStore((s) => s.staff)
  const calendarNotes = useStore((s) => s.calendarNotes)
  const branches = useStore((s) => s.branches)
  const holidays = useStore((s) => s.holidays)
  const attendance = useStore((s) => s.attendance)
  const summaries = useStore((s) => s.summaries)
  const subjectNames = useStore((s) => s.system.subjectNames)
  const L = useLookup()
  const countdown = usePeriodCountdown({ includeRunning: true })
  // the same filters, the same ?teacher= ?subject= ?kind= ?status= as the Calendar
  const [teacher, setTeacher] = useQueryState<string>("teacher", "all")
  const [subject, setSubject] = useQueryState<string>("subject", "all")
  const [kindFilter, setKindFilter] = useQueryState<string>("kind", "all")
  const [workParam, setWorkParam] = useQueryState<WorkState | "all">("status", "all")
  const workFilter = workParam === "all" ? null : workParam
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const today = toDateStr(now)
  const [openId, setOpenId] = useState<string | null>(null)
  const [date, setDate] = useState(today)

  const inScope = useMemo(() => sessions.filter((s) => s.date === date && !s.cancelled && scope.ids.includes(s.branchId) && !removedWithClass(s, classes)), [sessions, classes, date, scope.ids])
  const day = useMemo(() => inScope
    .filter((s) => (teacher === "all" || (teacher === "none" ? !staff.some((t) => t.id === s.teacherId) : s.teacherId === teacher || s.coTeacherIds.includes(teacher)))
      && (subject === "all" || s.subject === subject)
      && (kindFilter === "all" || classTypeOf(s, classes.find((k) => k.id === s.classId)) === kindFilter)
      && (!workFilter || workState(s, now, attendance, summaries).state === workFilter))
    .sort((a, b) => (a.start + a.id).localeCompare(b.start + b.id)), [inScope, teacher, subject, kindFilter, workFilter, staff, classes, now, attendance, summaries])
  // one branch in view: its opening hours, holiday and special period show on the board like the Calendar's
  const oneBranch = scope.ids.length === 1 ? branches.find((b) => b.id === scope.ids[0]) : undefined
  const holiday = oneBranch ? isHoliday(date, oneBranch.id, holidays) : undefined
  const hoursToday = oneBranch?.hours[weekdayOf(date)]
  const period = oneBranch ? periodsOn(oneBranch, date)[0] : undefined
  // clashes still ahead (past ones can't be fixed) — red ring on the room
  const conflicts = useMemo(() => scope.ids.flatMap((id) => {
    const b = branches.find((x) => x.id === id)
    return b ? findConflicts(inScope.filter((s) => s.branchId === id), b, staff) : []
  }).filter((c) => c.sessionIds.every((id) => { const x = inScope.find((y) => y.id === id); return !!x && sessionState(x, now) === "upcoming" })), [scope.ids, branches, inScope, staff, now])
  const conflictIds = useMemo(() => new Set(conflicts.flatMap((c) => c.sessionIds)), [conflicts])
  const teacherOptions = [
    { value: "none", label: "ยังไม่มีครู" },
    ...staff.filter((t) => t.roles.includes("teacher") && t.branchIds.some((b) => scope.ids.includes(b))).map((t) => ({ value: t.id, label: t.active ? nm(staffAt(t, scope.ids[0]).nickname) : `${nm(t.nickname)} (ออกแล้ว)` })),
  ]
  const workCounts: Partial<Record<WorkState, number>> = {}
  inScope.forEach((s) => { const w = workState(s, now, attendance, summaries).state; workCounts[w] = (workCounts[w] ?? 0) + 1 })
  const subjectOptions = [...new Set(branches.filter((b) => scope.ids.includes(b.id)).flatMap((b) => b.subjects))].map((x) => ({ value: x, label: x }))
  const range = useMemo(() => dayRange(day.map(spanOf)), [day])
  // the line is the real clock (only on today); every room's state comes from the real time too
  const m = Math.min(range.to, Math.max(range.from, nowMin))

  // the board is its own scroll area (the teacher row stays pinned on top of it): it fills the screen under the controls, and follows the line while it plays
  const card = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(560)
  useLayoutEffect(() => {
    const fit = () => { if (card.current) setCardH(Math.max(360, window.innerHeight - card.current.getBoundingClientRect().top - 28)) }
    fit()
    window.addEventListener("resize", fit)
    const t = setTimeout(fit, 300) // the header above settles after the first paint
    return () => { window.removeEventListener("resize", fit); clearTimeout(t) }
  }, [])
  const roomOf = (s: (typeof day)[number]): SceneRoom => {
    const st = sessionState(s, now)
    const k = classes.find((x) => x.id === s.classId)
    const kids = s.studentIds.map((id) => students.find((x) => x.id === id)).filter((x) => !!x)
    const t = s.teacherId ? staff.find((x) => x.id === s.teacherId) : undefined
    return {
      id: s.id, name: nm(k?.name ?? s.subject), subject: nm(s.subject), color: subjectHex(s.subject),
      time: `${s.start}–${endTime(s.start, s.minutes)}`, state: st === "upcoming" ? "upcoming" : st === "live" ? "live" : "ended",
      students: kids.map((x) => {
        const n = calendarNotesFor(s, x.id, calendarNotes)
        return { id: x.id, src: x.photo || studentAvatar(x.id, x.gender), note: n.length ? `${n[0].text}${n.length > 1 ? ` (+${n.length - 1})` : ""}` : undefined }
      }),
      teacher: t ? { src: t.photo || staffAvatar(t.id) } : null,
      count: `${kids.length} ${tx("คน")}`,
    }
  }
  // a column per teacher (no teacher = the last column) — the same order as the calendar's board
  const lanes = useMemo(() => {
    const name = (id: string) => staff.find((t) => t.id === id)?.nickname ?? "~"
    const ids = [...new Set(day.map((s) => s.teacherId ?? ""))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : name(a).localeCompare(name(b), "th")))
    return ids.map((id) => ({ id, list: day.filter((s) => (s.teacherId ?? "") === id) }))
  }, [day, staff])
  const rooms = day.map(roomOf)
  const liveN = rooms.filter((r) => r.state === "live").length
  const kidsN = new Set(day.flatMap((s) => s.studentIds)).size
  const go = (d: string) => setDate(d)
  const top = (min: number) => ((min - range.from) / 60) * HOUR_PX
  const boardH = ((range.to - range.from) / 60) * HOUR_PX
  const hours = Array.from({ length: (range.to - range.from) / 60 + 1 }, (_, i) => range.from + i * 60)

  const today0 = today
  return (
    <Page className="max-w-none">
      {/* same structure as the Calendar: header · one toolbar (switches left, date stepper) · then the board in a card */}
      <div className="z-[15] -mx-3 -mt-3 space-y-4 bg-background px-3 pt-3 pb-1 sm:sticky sm:top-0 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
        <PageHeader title="Visualize"
          description={<span className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-foreground">{fmtDate(date, { weekday: true, year: true })}</span> · {rooms.length} {tx("ห้องเรียนวันนี้")} · {kidsN} {tx("นักเรียน")} · <span className="inline-flex items-center gap-1"><RadioIcon className="size-3.5 text-success" />{liveN} {tx("กำลังเรียนตอนนี้")}</span>
            {conflicts.length > 0 && <Pill tone="red"><AlertTriangleIcon className="size-3" /> ชนกัน {conflicts.length} จุด</Pill>}
            {holiday && <Pill tone="amber"><PalmtreeIcon className="size-3" /> วันหยุด</Pill>}
            <CountdownPills items={countdown.items} branchId={countdown.branchId} />
          </span>}
          actions={scope.select} />
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <RangeStepper label={fmtDate(date, { weekday: true, year: true })} current={date === today0} onPrev={() => go(addDays(date, -1))} onNext={() => go(addDays(date, 1))}
              onToday={() => setDate(today0)} pick={{ from: date, to: date, onPick: (r) => go(r.from) }} />
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-success" />{tx("กำลังเรียน")}</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-warning" />{tx("รอเริ่ม")}</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-muted-foreground" />{tx("เรียนจบแล้ว")}</span>
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="ตัวกรอง">
              <FilterMenu fields={[
                { id: "teacher", label: "ครู", value: teacher === "all" ? "" : teacher, onChange: (v) => setTeacher(v || "all"), placeholder: "ครูทุกคน", options: teacherOptions },
                { id: "subject", label: "วิชา", value: subject === "all" ? "" : subject, onChange: (v) => setSubject(v || "all"), placeholder: "ทุกวิชา", options: subjectOptions },
                { id: "kind", label: "ประเภทคาบ", value: kindFilter === "all" ? "" : kindFilter, onChange: (v) => setKindFilter(v || "all"), placeholder: "ทุกประเภท", options: [{ value: "learning", label: "เรียน" }, { value: "test", label: "สอบ" }, { value: "interview", label: "สัมภาษณ์" }, { value: "other", label: "อื่นๆ" }] },
                { id: "work", label: "สถานะ", value: workFilter ?? "", onChange: (v) => setWorkParam((v || "all") as WorkState | "all"), placeholder: `ทุกสถานะ (${inScope.length})`,
                  options: WORK_ORDER.map((w) => ({ value: w, label: `${WORK_LABEL[w]} (${workCounts[w] ?? 0})` })) },
              ]} />
            </span>
          </div>
        </div>
      </div>

      <RoomDefs />
      {lanes.length ? (
        <div ref={card} className="overflow-auto rounded-3xl bg-card shadow-sm ring-1 ring-foreground/10" style={{ height: cardH }}>
          <div className="min-w-fit">
            <div className="sticky top-0 z-20">
            {/* the day's band — weekday colour, "วันนี้" / "ผ่านไปแล้ว" / holiday / closed, like the calendar's day sections */}
            <div className={cn("sticky left-0 flex items-center gap-2 px-4 py-2 text-sm font-semibold", dayTone(date, today))}>
              <span className="sticky left-4">{TH_DAYS_FULL[weekdayOf(date)]} {fmtDate(date, { year: true })}{date === today ? " · วันนี้" : date < today ? " · ผ่านไปแล้ว" : ""}{holiday ? " · วันหยุด" : oneBranch && !hoursToday ? " · สาขาปิด" : ""}</span>
              {period && <span className="rounded-full bg-special-soft px-2 py-0.5 text-2xs font-medium text-special-ink">ช่วง {nm(period.name)}</span>}
            </div>
            {/* teacher headers: picture · name · subjects · how many classes — as on the calendar's teacher board */}
            <div className="flex bg-muted/40 text-sm">
              <div className="sticky left-0 z-10 w-12 shrink-0 border-r border-b bg-card" />
              {lanes.map((l) => {
                const t = l.id ? staff.find((x) => x.id === l.id) : undefined
                // this teacher's leave that day: covered by someone, or the class was cancelled
                const away = sessions.filter((x) => x.date === date && x.teacherLeave?.teacherId === l.id)
                return (
                  <div key={l.id || "none"} className="flex shrink-0 items-center gap-3 border-b border-l bg-card px-4 py-3" style={{ width: LANE_PX }}>
                    {t ? <PersonAvatar person={t} className="size-11 text-base" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-base font-semibold text-muted-foreground">?</span>}
                    <div className="min-w-0 flex-1"><p className="truncate font-semibold">{l.id ? L.teacher(l.id).label : tx("ยังไม่มีครู")}</p><p className="truncate text-xs text-muted-foreground" title={t?.subjects.join(" · ")}>{t?.subjects.map((x) => subjectAbbr(x, subjectNames)).join(" · ") || "—"}</p></div>
                    {away.length > 0 && <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-2xs font-medium text-warning-ink">{away.every((x) => !x.teacherLeave!.substituteId) ? "ลา · ยกเลิกคลาส" : "ลา · เปลี่ยนครู"}</span>}
                    <Badge variant="secondary" className="rounded-full tabular-nums">{l.list.length}</Badge>
                  </div>
                )
              })}
            </div>
            </div>
            <div className="relative flex pt-2" style={{ height: boardH + 16 }}>
              <div className="sticky left-0 z-10 w-12 shrink-0 bg-card">
                {hours.map((h, i) => <div key={h} className="absolute left-0 w-12 -translate-y-1/2 pr-2 text-right text-2xs tabular-nums text-muted-foreground" style={{ top: top(h) + 8 }}>{i === 0 ? "" : fromMinutes(h)}</div>)}
              </div>
              {lanes.map((l) => {
                const pos = packLane(l.list.map((s) => ({ id: s.id, ...spanOf(s) })))
                return (
                  <div key={l.id || "none"} className="relative shrink-0 border-l" style={{ width: LANE_PX }}>
                    {hours.map((h) => <div key={h} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: top(h) + 8 }} />)}
                    {hoursToday && !holiday && (
                      <>
                        <div className="absolute inset-x-0 bg-muted/60" style={{ top: 8, height: Math.max(0, top(toMinutes(hoursToday.open))) }} />
                        <div className="absolute inset-x-0 bg-muted/60" style={{ top: Math.min(boardH, top(toMinutes(hoursToday.close))) + 8, bottom: 0 }} />
                      </>
                    )}
                    {l.list.map((s) => {
                      const r = rooms[day.indexOf(s)]
                      const p = pos.get(s.id)!
                      const colW = (LANE_PX - 8) / p.cols
                      const w = Math.floor(colW - 6), h = Math.floor((s.minutes / 60) * HOUR_PX - 6)
                      return (
                        <button key={s.id} type="button" aria-label={`${r.name} ${r.time} ${r.count}`} onClick={() => setOpenId(s.id)}
                          className={cn("absolute cursor-pointer rounded-lg text-left outline-none transition-[filter] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring", conflictIds.has(s.id) && "ring-2 ring-danger")}
                          style={{ top: top(toMinutes(s.start)) + 11, left: 4 + p.col * colW + 3, width: w, height: h }}>
                          <RoomTop room={r} w={w} h={h} />
                          <span className="pointer-events-none absolute top-1.5 left-1.5 flex max-w-[calc(100%-12px)] items-center gap-1.5 rounded-full bg-background/90 px-2 py-0.5 text-xs text-foreground shadow-sm ring-1 ring-foreground/10">
                            <i className={cn("size-2 shrink-0 rounded-full", r.state === "live" ? "bg-success" : r.state === "upcoming" ? "bg-warning" : "bg-muted-foreground")} />
                            <b className="truncate">{r.name}</b><span className="shrink-0 text-muted-foreground">{r.time} · {r.count}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
              {/* the calendar's "now" line */}
              {date === today && <div className="pointer-events-none absolute right-0 left-0 z-10 border-t-2 border-danger" style={{ top: top(m) + 8 }}>
                <span className="absolute -top-2.5 left-0 rounded-r bg-danger px-1 text-2xs font-semibold text-background tabular-nums">{fromMinutes(m)}</span>
              </div>}
            </div>
          </div>
        </div>
      ) : (
        <Empty>{tx("วันนี้ไม่มีคลาสเรียน — เลือกวันอื่น หรือปรับตัวกรอง")}</Empty>
      )}
      <SessionSheet sessionId={openId} onClose={() => setOpenId(null)} />
    </Page>
  )
}
