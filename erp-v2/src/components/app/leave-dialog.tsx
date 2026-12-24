"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { endTime, fmtDate, toDateStr } from "@/domain/dates"
import { canSaveLeave, effectiveTo, packageCovers } from "@/domain/rules/attendance"
import type { ID, Session, StudentLeave } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useNow } from "@/lib/hooks"
import { useStore } from "@/store/store"
import { Field } from "./student-form"
import { Segmented } from "./page-layout"
import { PeriodNote } from "@/components/app/period-note"
import { MinusIcon, PlusIcon } from "@/components/icons"
import { cn } from "@/lib/utils"
import { nm, sj } from "@/lib/i18n"

/** Create / edit a student-level, date-range "ลาพักยาว ไม่หักโควตา" record — editable any time, always re-notifies. */
export function LeaveDialog({ studentId, leave, onClose }: { studentId: ID; leave?: StudentLeave; onClose: () => void }) {
  const today = toDateStr(useNow(60_000))
  const me = useStore((s) => s.me())
  const save = useStore((s) => s.saveStudentLeave)
  const [from, setFrom] = useState(leave?.from ?? today)
  const [to, setTo] = useState(leave?.to ?? today)
  const [reason, setReason] = useState(leave?.reason ?? "")
  const [touched, setTouched] = useState(false)
  // "เลือกคาบเอง": the picked sessions as separate runs — each run is saved as its own leave (skipped sessions in between stay un-leaved)
  const [runs, setRuns] = useState<LeaveRun[] | null>(null)
  const r = canSaveLeave(me, from, to, reason)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>{leave ? "แก้ไขการลาพักยาว" : "บันทึกการลาพักยาว (ไม่หักโควตา)"}</DialogTitle>
        </DialogHeader>
        <LongLeaveFields studentId={studentId} from={from} to={to} reason={reason} leaveId={leave?.id} onRuns={setRuns} onChange={(v) => { if (v.from !== undefined) setFrom(v.from); if (v.to !== undefined) setTo(v.to); if (v.reason !== undefined) setReason(v.reason) }} error={touched && !r.ok ? r.error : undefined} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button
            disabled={!!runs && runs.length === 0}
            onClick={() => {
              setTouched(true)
              if (runs && runs.length === 0) return
              const list = runs ?? [{ from, to }]
              const done = list.map((x, i) => report(save({ id: i === 0 ? leave?.id : undefined, studentId, from: x.from, to: x.to, reason }), leave ? "แก้ไขการลาแล้ว" : "บันทึกการลาแล้ว"))
              if (done.every(Boolean)) onClose()
            }}
          >
            บันทึก
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * owner 2026-11-26: ONE field for "how many sessions" — "−" at its left edge, "+" at its right, the number centred (used by both leave tabs).
 * `value` is the text so a half-typed number is allowed; `max` caps what + and typing can reach.
 */
export function CountStepper({ value, onChange, max = 60, disabled, invalid, className }: { value: string; onChange: (text: string) => void; max?: number; disabled?: boolean; invalid?: boolean; className?: string }) {
  const n = Number(value)
  const valid = Number.isInteger(n) && n >= 1 && n <= max
  const set = (x: number) => onChange(String(Math.max(1, Math.min(max, x))))
  return (
    <div className={cn("flex h-9 w-28 items-center rounded-3xl bg-background px-0.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring/40", (invalid ?? !valid) && "ring-destructive/40", className)}>
      <Button variant="ghost" size="icon-s" type="button" aria-label="ลดจำนวนคาบ" className="shrink-0 rounded-full" disabled={disabled || !valid || n <= 1} onClick={() => set(n - 1)}><MinusIcon /></Button>
      <Input type="number" min={1} max={max} className="h-7 min-w-0 flex-1 border-0 bg-transparent px-0 text-center shadow-none focus-visible:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" value={value} disabled={disabled}
        onChange={(e) => { const x = Number(e.target.value); onChange(e.target.value === "" || !Number.isFinite(x) ? e.target.value : String(Math.min(max, x))) }} aria-invalid={invalid ?? !valid} aria-label="จำนวนคาบ" />
      <Button variant="ghost" size="icon-s" type="button" aria-label="เพิ่มจำนวนคาบ" className="shrink-0 rounded-full" disabled={disabled || !valid || n >= max} onClick={() => set(n + 1)}><PlusIcon /></Button>
    </div>
  )
}

/**
 * The ลาพักยาว fields — the ONE look wherever a long leave is recorded (owner 2026-10-12: student ⋯ › ลาพักยาว and the
 * session's ลา › ลาพักยาว are the same thing, so they show the same form). Two ways to say how long, pick one:
 *  - เลือกคาบ: from a day, the next N sessions of this student (any subject) — the end date follows the last one
 *  - ช่วงวันที่: from – to
 * Either way it is saved as one date range.
 */
export function LongLeaveFields({ studentId, from, to, reason, onChange, onRuns, leaveId, error, afterSwitch }: { studentId: ID; from: string; to: string; reason: string; onChange: (v: { from?: string; to?: string; reason?: string }) => void; error?: string
  /** "เลือกคาบเอง": the picked sessions grouped into runs of neighbours (`null` = not in that mode) — save one leave per run */
  onRuns?: (runs: LeaveRun[] | null) => void
  /** the leave being edited — left out of the "what it does to the package" summary so it is not counted twice */
  leaveId?: ID
  /** owner 2026-11-26: sits right under the "เลือกคาบ / ช่วงวันที่" switch (the leave dialog puts the student's course there) */
  afterSwitch?: React.ReactNode }) {
  const sessions = useStore((s) => s.sessions)
  // an existing leave (a real range) opens on its dates; a new one on "เลือกคาบ"
  const [mode, setMode] = useState<"sessions" | "pick" | "dates">(from === to ? "sessions" : "dates")
  const [picked, setPicked] = useState<Set<ID>>(new Set())
  const [baseFrom] = useState(from)
  const pickList = upcomingFrom(sessions, studentId, baseFrom)
  const applyPicks = (next: Set<ID>) => { setPicked(next); const runs = runsOf(pickList, next); onRuns?.(runs); if (runs.length) onChange({ from: runs[0].from, to: runs.at(-1)!.to }) }
  const [countText, setCountText] = useState("1")
  const count = Number(countText)
  const countOk = Number.isInteger(count) && count >= 1 && count <= 60
  const upcoming = (start: string) => sessions.filter((x) => x.studentIds.includes(studentId) && !x.cancelled && x.date >= start).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const run = countOk ? upcoming(from).slice(0, count) : []
  const inRange = upcoming(from).filter((x) => x.date <= to)
  // keep the saved range in step with the sessions picked
  const syncTo = (start: string, n: number) => { const r = upcoming(start).slice(0, n); onChange({ from: start, to: r.at(-1)?.date ?? start }) }
  // opens on "เลือกคาบ · 1 คาบ" — set the end date to that session once (a new leave only; editing keeps its dates)
  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    if (from === to) syncTo(from, 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, [])
  return (
    <div className="space-y-3">
      <Segmented label="วิธีเลือก" value={mode} onChange={(m) => { setMode(m); onRuns?.(m === "pick" ? runsOf(pickList, picked) : null); if (m === "sessions" && countOk) syncTo(from, count); if (m === "pick") { const r = runsOf(pickList, picked); if (r.length) onChange({ from: r[0].from, to: r.at(-1)!.to }) } }}
        options={[{ value: "sessions", label: "ลาต่อเนื่อง" }, { value: "pick", label: "เลือกคาบเอง" }, { value: "dates", label: "ช่วงวันที่" }]} />
      {afterSwitch}
      {mode === "pick" ? (
        <>
          <p className="text-sm font-medium">เลือก {picked.size} คาบ</p>
          <SessionPickList sessions={pickList} picked={picked} onToggle={(id, on) => { const n = new Set(picked); if (on) n.add(id); else n.delete(id); applyPicks(n) }} tag={(on) => (on ? "ยืดวันจบ" : "")} />
        </>
      ) : mode === "sessions" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="เริ่มลา *"><Input type="date" value={from} onChange={(e) => { onChange({ from: e.target.value }); if (countOk) syncTo(e.target.value, count) }} /></Field>
            <Field label="จำนวนคาบ *"><CountStepper className="w-full" value={countText} invalid={!countOk} onChange={(t) => { setCountText(t); const n = Number(t); if (Number.isInteger(n) && n >= 1 && n <= 60) syncTo(from, n) }} /></Field>
          </div>
          <PeriodNote date={from} />
          <SessionList sessions={run} more={countOk && run.length < count ? `มีคาบในตารางแค่ ${run.length} คาบ` : undefined}
            empty={countOk ? "ไม่มีคาบตั้งแต่วันนี้ — ใช้แบบ “ช่วงวันที่” แทน" : undefined} />
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="เริ่มลา *"><Input type="date" value={from} onChange={(e) => onChange({ from: e.target.value })} /></Field>
            <Field label="ถึงวันที่ *"><Input type="date" value={to} onChange={(e) => onChange({ to: e.target.value })} /></Field>
          </div>
          <PeriodNote date={from} /><PeriodNote date={to} />
          {/* owner 2026-10-12: a date range also shows which sessions it covers — how many, which day, what time */}
          {from && to && from <= to && <SessionList sessions={inRange} empty="ไม่มีคาบในช่วงนี้" />}
        </>
      )}
      <LeaveSummary studentId={studentId} leaveId={leaveId} runs={mode === "pick" ? runsOf(pickList, picked) : from && to && from <= to ? [{ from, to }] : []} />
      <Field label="หมายเหตุ (บังคับ) *">
        <Textarea rows={2} value={reason} onChange={(e) => onChange({ reason: e.target.value })} placeholder="เช่น ไปต่างประเทศ 2 สัปดาห์" />
      </Field>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}

/** the sessions a long leave covers: count, day, time, subject — and the range it saves as */
function SessionList({ sessions, more, empty }: { sessions: Session[]; more?: string; empty?: string }) {
  if (!sessions.length) return empty ? <p className="text-xs text-muted-foreground">{empty}</p> : null
  return (
    <div className="rounded-xl bg-muted/40 p-2 text-xs">
      <p className="mb-1 font-medium">หยุด {sessions.length} คาบ · {fmtDate(sessions[0].date, { weekday: true })} – {fmtDate(sessions.at(-1)!.date, { weekday: true, year: true })}</p>
      <ul className="max-h-40 space-y-1 overflow-y-auto">
        {sessions.map((x) => <li key={x.id} className="flex justify-between"><span>{fmtDate(x.date, { weekday: true })} {x.start}–{endTime(x.start, x.minutes)} · {sj(x.subject)}</span><span className="text-success">ยืดวันจบ</span></li>)}
        {more && <li className="text-muted-foreground">{more}</li>}
      </ul>
    </div>
  )
}

export type LeaveRun = { from: string; to: string }
const upcomingFrom = (sessions: Session[], studentId: ID, start: string) => sessions.filter((x) => x.studentIds.includes(studentId) && !x.cancelled && x.date >= start).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
/** picked sessions → runs of neighbours in the student's own timetable (a gap = a new leave, so skipped sessions are never covered) */
function runsOf(list: Session[], picked: Set<ID>): LeaveRun[] {
  const runs: LeaveRun[] = []
  let open = false
  for (const x of list) {
    if (!picked.has(x.id)) { open = false; continue }
    if (open) runs[runs.length - 1].to = x.date
    else runs.push({ from: x.date, to: x.date })
    open = true
  }
  return runs
}

/** The list to tick the sessions to leave from — ONE look for the quota leave and the long leave (owner 2026-12-17) */
export function SessionPickList({ sessions, picked, onToggle, locked, isFull, tag }: {
  sessions: Session[]; picked: Set<ID>; onToggle: (id: ID, on: boolean) => void
  /** already on leave from another entry — shown ticked + locked */
  locked?: Set<ID>
  /** can't be ticked right now (quota used up …) */
  isFull?: (id: ID, on: boolean) => boolean
  /** the note at the row's end */
  tag: (on: boolean, locked: boolean) => string
}) {
  return (
    <ul className="h-48 space-y-0.5 overflow-y-auto rounded-xl bg-muted/40 p-1.5 text-xs">
      {sessions.length === 0 && <li className="p-1.5 text-muted-foreground">ไม่มีคาบให้ลา</li>}
      {sessions.map((x, i) => {
        const lock = !!locked?.has(x.id)
        const on = lock || picked.has(x.id)
        const full = lock || !!isFull?.(x.id, on)
        return (
          <li key={x.id}>
            <label className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 hover:bg-muted/60", full && "cursor-not-allowed opacity-50")}>
              <Checkbox checked={on} disabled={full} onCheckedChange={(v) => onToggle(x.id, !!v)} />
              <span className="w-6 shrink-0 text-muted-foreground">#{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{fmtDate(x.date, { weekday: true })} {x.start} · {sj(x.subject)}</span>
              <span className={cn("shrink-0", on && !lock ? "text-success" : "text-muted-foreground")}>{tag(on, lock)}</span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * What the leave does, in one box (owner 2026-12-17): from which day to which day, how many sessions are missed, and for every package it touches the
 * last day before → after. A long leave pushes the last day out by the days of each run (`effectiveTo`) — the same rule the rest of the app reads.
 */
function LeaveSummary({ studentId, leaveId, runs }: { studentId: ID; leaveId?: ID; runs: LeaveRun[] }) {
  const sessions = useStore((st) => st.sessions)
  const ents = useStore((st) => st.entitlements)
  const leaves = useStore((st) => st.leaves)
  const courses = useStore((st) => st.courses)
  if (!runs.length) return <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">ยังไม่ได้เลือกคาบ</p>
  const first = runs[0].from
  const last = runs.at(-1)!.to
  const inRuns = (d: string) => runs.some((r) => d >= r.from && d <= r.to)
  const missed = sessions.filter((x) => x.studentIds.includes(studentId) && !x.cancelled && inRuns(x.date))
  const others = leaves.filter((l) => l.id !== leaveId)
  const added = runs.map((r) => ({ id: "new", studentId, from: r.from, to: r.to, reason: "" }) as StudentLeave)
  const touched = ents.filter((e) => e.studentId === studentId && e.from <= last && e.to >= first)
  return (
    <div className="space-y-1.5 rounded-xl bg-muted/40 px-3 py-2.5 text-xs">
      <p className="font-medium">
        ลา {fmtDate(first, { weekday: true })} → {fmtDate(last, { weekday: true, year: true })} · รวม {missed.length} คาบ{runs.length > 1 && ` (แยก ${runs.length} ช่วง)`}
      </p>
      {touched.length === 0 ? (
        // a leave only pushes out a package it overlaps — say which package it misses and why, so "nothing extended" is never a mystery
        ents.filter((e) => e.studentId === studentId).length === 0 ? <p className="text-muted-foreground">นักเรียนยังไม่มีแพ็กเกจ — ไม่มีวันจบให้ยืด</p>
          : ents.filter((e) => e.studentId === studentId).map((e) => (
            <p key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="min-w-0 truncate">{nm(courses.find((c) => c.id === e.courseId)?.name ?? "")}</span>
              <span className="text-warning-ink tabular-nums">{e.to < first ? `แพ็กเกจจบ ${fmtDate(e.to, { year: true })} — ช่วงลาเริ่มหลังวันจบ จึงไม่ยืด` : `แพ็กเกจเริ่ม ${fmtDate(e.from, { year: true })} — ช่วงลาจบก่อนเริ่ม จึงไม่ยืด`}</span>
            </p>
          ))
      ) : touched.map((e) => {
        const before = effectiveTo(e, others)
        const after = effectiveTo(e, [...others, ...added])
        const lost = missed.filter((x) => packageCovers(e, x)).length
        return (
          <p key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0 truncate">{nm(courses.find((c) => c.id === e.courseId)?.name ?? "")}</span>
            <span className="text-muted-foreground tabular-nums">ชดเชย {lost} คาบ · จบ {fmtDate(before, { year: true })} → <b className="text-success">{fmtDate(after, { year: true })}</b></span>
          </p>
        )
      })}
    </div>
  )
}
