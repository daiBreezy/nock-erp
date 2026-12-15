"use client"

import { useEffect, useRef, type PointerEvent as RPointerEvent } from "react"
import { InfoTip } from "@/components/app/info-tip"
import { fromMinutes, toMinutes } from "@/domain/dates"
import { fmtLen, isPartial, seatTime, seatTotal, seatWindows } from "@/domain/rules/seats"
import type { Seat } from "@/domain/types"
import { cn } from "@/lib/utils"

type Win = { offset: number; minutes: number }
const STEP = 15, MIN = 15

/**
 * The class as one bar (owner 2026-12-14): left = the class's start, right = its end; the part the student attends is a range
 * you drag — either end to add/cut time, the middle to slide the whole range. Snaps to 15 minutes, never leaves the class,
 * never overlaps another window of the same student.
 */
function RangeTrack({ classMinutes, start, windows, onChange, center }: { classMinutes: number; start: string; windows: Win[]; onChange: (w: Win[]) => void; /** shown between the class start and end times, under the bar */ center?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ i: number; mode: "l" | "r" | "m"; x: number; orig: Win[] } | null>(null)
  const pct = (m: number) => `${(m / classMinutes) * 100}%`
  const grab = (e: RPointerEvent<HTMLElement>, i: number, mode: "l" | "r" | "m") => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { i, mode, x: e.clientX, orig: windows.map((w) => ({ ...w })) }
  }
  const move = (e: RPointerEvent<HTMLElement>) => {
    const d = drag.current, box = ref.current
    if (!d || !box) return
    const dm = Math.round((((e.clientX - d.x) / box.getBoundingClientRect().width) * classMinutes) / STEP) * STEP
    const o = d.orig[d.i]
    const lo = d.i > 0 ? d.orig[d.i - 1].offset + d.orig[d.i - 1].minutes : 0
    const hi = d.i < d.orig.length - 1 ? d.orig[d.i + 1].offset : classMinutes
    let a = o.offset, b = o.offset + o.minutes
    if (d.mode === "l") a = Math.min(Math.max(a + dm, lo), b - MIN)
    else if (d.mode === "r") b = Math.max(Math.min(b + dm, hi), a + MIN)
    else { const len = b - a; a = Math.min(Math.max(a + dm, lo), hi - len); b = a + len }
    if (a === windows[d.i].offset && b - a === windows[d.i].minutes) return
    onChange(d.orig.map((w, j) => (j === d.i ? { offset: a, minutes: b - a } : w)))
  }
  const release = () => { drag.current = null }
  const end = fromMinutes(toMinutes(start) + classMinutes)
  return (
    <div className="space-y-1">
      <div ref={ref} data-no-pan className="relative h-9 w-full touch-none select-none rounded-full bg-muted">
        {Array.from({ length: Math.ceil(classMinutes / 60) - 1 }, (_, k) => <i key={k} className="absolute inset-y-2 w-px bg-border" style={{ left: pct((k + 1) * 60) }} />)}
        {windows.map((w, i) => (
          <div key={i} className="absolute inset-y-0 flex items-center rounded-full border border-foreground/20 bg-foreground/10" style={{ left: pct(w.offset), width: pct(w.minutes) }}>
            <span role="slider" aria-label="เริ่มเรียน" aria-valuenow={w.offset} tabIndex={0} onPointerDown={(e) => grab(e, i, "l")} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              className="grid h-full w-4 shrink-0 cursor-ew-resize place-items-center"><i className="h-4 w-1 rounded-full bg-foreground/40" /></span>
            <span onPointerDown={(e) => grab(e, i, "m")} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              className="min-w-0 flex-1 cursor-grab truncate text-center text-xs font-medium tabular-nums active:cursor-grabbing">
              {fromMinutes(toMinutes(start) + w.offset)}–{fromMinutes(toMinutes(start) + w.offset + w.minutes)} · {fmtLen(w.minutes)}
            </span>
            <span role="slider" aria-label="เลิกเรียน" aria-valuenow={w.offset + w.minutes} tabIndex={0} onPointerDown={(e) => grab(e, i, "r")} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              className="grid h-full w-4 shrink-0 cursor-ew-resize place-items-center"><i className="h-4 w-1 rounded-full bg-foreground/40" /></span>
          </div>
        ))}
      </div>
      <div className="grid h-5 grid-cols-[1fr_auto_1fr] items-center px-1 text-xs tabular-nums text-muted-foreground"><span>{start}</span><span className="flex items-center justify-center gap-1">{center}</span><span className="text-right">{end}</span></div>
    </div>
  )
}

/**
 * Partial time (owner 2026-11-05, #54): which parts of a class the student attends — by hour chips (any set, e.g. hours
 * 1 + 3) or "กำหนดเอง" (any start time + minutes, as many windows as needed). One component for the three places that
 * set it: the invoice's course picker, the student panel and the session panel (the last two through SeatDialog).
 */
export function SeatHours({ classMinutes, start, value, onChange, onError, note, className }: { classMinutes: number; start: string; value: Seat | undefined; onChange: (seat: Seat | undefined) => void; /** kept for callers — the range can only produce a valid seat, so it always reports null */ onError?: (error: string | null) => void; /** extra context, shown as an ⓘ hover next to the summary */ note?: string; className?: string }) {
  const seat = value ?? { offset: 0, minutes: classMinutes }
  useEffect(() => { onError?.(null) }, [onError])
  const emitWindows = (wins: Win[]) => {
    const [first, ...more] = wins
    const s: Seat = more.length ? { ...first, more } : first
    onChange(isPartial(s, classMinutes) ? s : undefined)
  }
  return (
    <div className={cn("space-y-1.5", className)}>
      <RangeTrack classMinutes={classMinutes} start={start} windows={seatWindows(seat)} onChange={emitWindows}
        center={<>เรียน {fmtLen(seatTotal(seat))} · {seatTime(start, seat)}{note && <InfoTip text={note} />}</>} />
    </div>
  )
}
