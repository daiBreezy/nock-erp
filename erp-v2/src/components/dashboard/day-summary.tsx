"use client"

import { CalendarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { subjectColor } from "@/components/app/subject-color"
import { endTime } from "@/domain/dates"
import { sessionState } from "@/domain/rules/scheduling"
import type { Session } from "@/domain/types"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "danger" }) {
  return (
    <div className="min-w-24">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-2xl font-semibold leading-tight tabular-nums", tone === "danger" && "text-danger-ink")}>{value}</p>
      {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

/**
 * owner 2026-12-01 — today's classes as a SUMMARY, not a strip of cards: how many · how far along · what is running · what is next · how many children · what is wrong,
 * then ONE thin timeline of the whole day (a block per class in its subject's colour, side by side when they overlap, a mark for "now"). The classes themselves live on the Calendar.
 */
export function DaySummary({ todays, now, problems, mineOnly, onOpen }: { todays: Session[]; now: Date; problems: number; mineOnly: boolean; onOpen: (id: string) => void }) {
  const live = todays.filter((s) => sessionState(s, now) === "live")
  const over = todays.filter((s) => ["ended", "closed"].includes(sessionState(s, now)))
  const ordered = [...todays].sort((a, b) => a.start.localeCompare(b.start))
  const next = ordered.find((s) => sessionState(s, now) === "upcoming")
  const children = new Set(todays.flatMap((s) => s.studentIds)).size
  const first = live[0]

  // the timeline: hours on the axis, a lane per overlapping class
  const from = Math.floor(Math.min(...ordered.map((s) => mins(s.start)), 9 * 60) / 60) * 60
  const to = Math.ceil(Math.max(...ordered.map((s) => mins(s.start) + s.minutes), from + 6 * 60) / 60) * 60
  const span = to - from
  const lanes: number[] = []
  const laid = ordered.map((s) => {
    const a = mins(s.start), b = a + s.minutes
    let lane = lanes.findIndex((end) => end <= a)
    if (lane === -1) { lane = lanes.length; lanes.push(b) } else lanes[lane] = b
    return { s, a, b, lane }
  })
  const nowM = now.getHours() * 60 + now.getMinutes()
  const hours = Array.from({ length: span / 60 + 1 }, (_, i) => from + i * 60)

  return (
    <section className="space-y-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarIcon className="size-4 text-muted-foreground" />{mineOnly ? tx("คาบของฉันวันนี้") : tx("คาบเรียนวันนี้")}</h2>
      {todays.length === 0 ? <p className="text-sm text-muted-foreground">{tx("วันนี้ไม่มีคาบเรียน")}</p> : (
        <>
          <div className="flex flex-wrap gap-x-12 gap-y-4">
            <Stat label={tx("คาบทั้งหมด")} value={todays.length} sub={tx("จบแล้ว {0}", [over.length])} />
            <Stat label={tx("กำลังเรียน")} value={live.length}
              sub={first ? <span className="inline-flex items-center gap-1.5"><span className={cn("size-2 rounded-full", subjectColor(first.subject).bar)} />{first.subject} · {first.start}–{endTime(first.start, first.minutes)}</span> : tx("ไม่มีคาบที่กำลังเรียน")} />
            <Stat label={tx("คาบถัดไป")} value={next ? next.start : "—"}
              sub={next ? <span className="inline-flex items-center gap-1.5"><span className={cn("size-2 rounded-full", subjectColor(next.subject).bar)} />{next.subject} · {tx("{0} คน", [next.studentIds.length])}</span> : tx("หมดคาบของวันนี้แล้ว")} />
            <Stat label={tx("นักเรียนวันนี้")} value={children} sub={tx("คน (นับไม่ซ้ำ)")} />
            <Stat label={tx("ต้องแก้")} value={problems} tone={problems > 0 ? "danger" : undefined} sub={tx("ไม่มีครู / ชนกัน")} />
          </div>

          {/* the day on one line */}
          <div>
            <div className="relative" style={{ height: `${lanes.length * 22}px` }}>
              {laid.map(({ s, a, b, lane }) => {
                const c = subjectColor(s.subject)
                const isLive = sessionState(s, now) === "live", isOver = ["ended", "closed"].includes(sessionState(s, now))
                return (
                  <HoverCard key={s.id}>
                    <HoverCardTrigger render={<Button variant="ghost" size="inline" type="button" onClick={() => onOpen(s.id)} aria-label={`${s.subject} ${s.start}`}
                      className={cn("absolute h-4.5 rounded-md border p-0 hover:opacity-100", c.bar, isLive ? "opacity-100 ring-2 ring-foreground/60" : isOver ? "opacity-25" : "opacity-60")}
                      style={{ left: `${((a - from) / span) * 100}%`, width: `calc(${((b - a) / span) * 100}% - 2px)`, top: `${lane * 22}px` }} />} />
                    <HoverCardContent className="w-auto px-3 py-2 text-xs">
                      <b>{s.subject}</b> · {s.start}–{endTime(s.start, s.minutes)}<br />{tx("{0} คน", [s.studentIds.length])}
                    </HoverCardContent>
                  </HoverCard>
                )
              })}
              {nowM >= from && nowM <= to && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-foreground/70" style={{ left: `${((nowM - from) / span) * 100}%` }} />}
            </div>
            <div className="relative mt-1 h-4 text-2xs text-muted-foreground">
              {hours.map((h) => <span key={h} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${((h - from) / span) * 100}%` }}>{String(h / 60).padStart(2, "0")}:00</span>)}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
