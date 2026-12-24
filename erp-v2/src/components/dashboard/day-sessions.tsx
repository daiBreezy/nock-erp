"use client"

// Dashboard "คาบวันนี้" box (owner 2026-11-10: "ถ้าวันนึงมี 20 คาบจะแสดงยังไง"). Answer: a fixed-height box that never
// grows with the day — a one-line status summary up top (so you grasp the whole day at a glance), then the live /
// upcoming sessions in a capped, scrollable list, with the finished ones folded under a toggle. The box stays the
// same height whether the day has 3 sessions or 30.
import { useEffect, useRef, useState } from "react"
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "@/components/icons"
import { RoomLine, SessionBlock } from "@/components/calendar/week-teacher-board"
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DashCard } from "./box"
import { sessionState, workState } from "@/domain/rules/scheduling"
import type { Attendance, Session } from "@/domain/types"
import { tx, nm } from "@/lib/i18n"
import { useLookup } from "@/lib/hooks"
import { useStore } from "@/store/store"
import { cn } from "@/lib/utils"
import { can } from "@/domain/rules/permissions"
import { subjectColor } from "@/components/app/subject-color"
import { Button } from "@/components/ui/button"

export function DaySessions({ todays, now, attendance, mineOnly, onOpen, bare }: {
  todays: Session[]; now: Date; attendance: Attendance[]; mineOnly: boolean
  onOpen: (id: string) => void
  /** owner 2026-12-01 (dashboard draft): no card around it — no background, shadow or ring; spacing carries the structure */
  bare?: boolean
}) {
  const ended = (s: Session) => ["ended", "closed"].includes(sessionState(s, now))
  const live = todays.filter((s) => sessionState(s, now) === "live")
  const past = todays.filter(ended)
  // owner 2026-11-25: the whole day left → right in time order; the current card (live, else the next one, else the last that ended) is brought to the LEFT edge as far as the
  // row can scroll — the ones already over sit off the left: scroll or tap the arrows to look back. A day whose cards all fit shows them all (no blank space, nothing to scroll).
  const ordered = [...todays].sort((a, b) => a.start.localeCompare(b.start))
  const current = live[0] ?? ordered.find((s) => sessionState(s, now) === "upcoming") ?? ordered.at(-1)
  const strip = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })
  const measure = () => { const el = strip.current; if (el) setEdge({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }) }
  useEffect(() => {
    const el = strip.current, card = current && el?.querySelector<HTMLElement>(`[data-session="${current.id}"]`)
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft - 4 })
    measure()
  }, [current?.id, ordered.length])
  const step = (dir: -1 | 1) => strip.current?.scrollBy({ left: dir * 248, behavior: "smooth" })

  return (
    <DashCard className={cn("flex h-full flex-col", bare && "gap-3 overflow-visible rounded-none bg-transparent py-0 shadow-none ring-0 data-[size=sm]:[--card-spacing:0px]")}>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold"><CalendarIcon className="size-4 text-muted-foreground" /> {mineOnly ? tx("คาบของฉันวันนี้") : tx("คาบเรียนวันนี้")}</CardTitle>
          {/* owner 2026-11-27: ONE plain count instead of status chips — how many of today's classes are over; the cards carry the state */}
          {todays.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs tabular-nums text-muted-foreground">{tx("วันนี้ {0}/{1} คาบ", [past.length, todays.length])}</span>
              <Button size="icon-s" variant="ghost" aria-label={tx("ก่อนหน้า")} disabled={!edge.left} onClick={() => step(-1)}><ChevronLeftIcon /></Button>
              <Button size="icon-s" variant="ghost" aria-label={tx("ถัดไป")} disabled={!edge.right} onClick={() => step(1)}><ChevronRightIcon /></Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {todays.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{tx("วันนี้ไม่มีคาบเรียน")}</p>}
        <div ref={strip} onScroll={measure} className={cn("no-scrollbar relative -mx-3 -my-2 flex snap-x gap-2 overflow-x-auto px-3 pb-6 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", bare && "items-start")}>
          {ordered.map((s) => <SessionCard key={s.id} s={s} now={now} attendance={attendance} students={bare} onOpen={() => onOpen(s.id)} />)}
        </div>
      </CardContent>
    </DashCard>
  )
}

/**
 * a session card (owner 2026-11-27): THE Calendar's own session block (`SessionBlock` — subject · state icon · time · room · count), just without the student
 * list. Same grey for every card; the OUTLINE's strength is the state: coming up = light · running = strong · over = faint (+ faded). The ring is drawn
 * inset so the scroll strip never clips it.
 */
export function SessionCard({ s, now, attendance, onOpen, students, className, footer }: { s: Session; now: Date; attendance: Attendance[]; onOpen: () => void; /** width etc. when the card is used outside the Dashboard strip (the student room) */ className?: string; /** extra rows inside the card, under the teacher line (the student room: that student's notes for this class) */ footer?: React.ReactNode; /** owner 2026-12-01 (draft): the Calendar's FULL block — the students listed under the header */ students?: boolean }) {
  const allSessions = useStore((st) => st.sessions)
  const me = useStore((st) => st.me())
  const tone = subjectColor(s.subject)
  const piece = (cls: string, prefix: string) => cls.split(" ").find((x) => x.startsWith(prefix)) ?? ""
  // notes from here, like the Calendar: whoever may edit the class, or teaches this session (same rule as the Calendar's block)
  const canEdit = !!students && (can(me, "class.manage") || s.teacherId === me.id || s.coTeacherIds.includes(me.id))
  const summaries = useStore((st) => st.summaries)
  const classes = useStore((st) => st.classes)
  const klass = classes.find((k) => k.id === s.classId)
  const L = useLookup()
  const w = workState(s, now, attendance, summaries)
  const st = sessionState(s, now)
  const over = ["ended", "closed"].includes(st)
  return (
    <div data-session={s.id}
      // the compact card opens the class as a whole; the FULL card (students + notes) opens it from its title only — like the Calendar — so a click on a note or a name stays there
      {...(students ? {} : { role: "button", tabIndex: 0, onClick: onOpen, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen() } } })}
      // the outline is an `outline` drawn just INSIDE the edge (negative offset): it is painted above the card's children, so the divider line of the
      // bottom row can no longer run over it (a box-shadow ring sits under its children)
      className={cn("w-64 shrink-0 snap-start overflow-hidden rounded-2xl transition focus-visible:outline-2 focus-visible:outline-foreground/40", className,
      students ? "hover:brightness-95" : "cursor-pointer",
      // owner 2026-12-01 (draft cards): the card wears its SUBJECT's soft colour; the state is told by the outline and how strong the background is —
      // coming up = pale background + thin outline + soft shadow · running = deeper background + thick dark outline + stronger shadow · over = pale, faded, no shadow
      students
        ? (st === "live" ? cn(piece(tone.chip, "bg-"), piece(tone.strong, "border-"), "border-2 shadow-lg") : over ? cn(piece(tone.soft, "bg-"), piece(tone.soft, "border-"), "border opacity-60") : cn(piece(tone.soft, "bg-"), piece(tone.soft, "border-"), "border shadow-md"))
        : cn("bg-card outline hover:bg-muted/40",
            st === "live" ? "shadow-lg -outline-offset-2 outline-2 outline-foreground/70" : over ? "opacity-60 -outline-offset-1 outline-1 outline-foreground/10" : "shadow-md -outline-offset-1 outline-1 outline-foreground/25"))}>
      <SessionBlock compact={!students} s={s} state={w.state} ended={over} dayDate={(d) => d} canEdit={canEdit} onOpen={onOpen} klass={klass} attendance={attendance} allSessions={students ? allSessions : []}
        canDrag={false} onDropStudent={() => undefined}
        room={<RoomLine sessions={[s]} classes={klass ? [klass] : []} clash={[]} inCell noCoTeacher />} />
      {/* who teaches it (check-in is automatic now — everyone counts as present — so no check-in count here) */}
      {!students && <div className="border-t px-3 py-1.5 text-xs text-muted-foreground"><span className="block truncate">{[s.teacherId, ...s.coTeacherIds].map((id) => nm(L.teacher(id).label)).join(" · ")}</span></div>}
      {footer}
    </div>
  )
}
