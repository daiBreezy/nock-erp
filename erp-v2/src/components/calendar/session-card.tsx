"use client"

// The session card of the week / day calendar (moved out of the page 2026-12-25 so /kit shows the very same one).
import { AlertTriangleIcon, UserIcon } from "@/components/icons"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { subjectColor } from "@/components/app/subject-color"
import { WorkIcon } from "@/components/app/work-state"
import { kindOf, KindMark, sessionTitle, RoomMeta, StudentsMeta } from "@/components/calendar/session-meta"
import { Button } from "@/components/ui/button"
import { endTime } from "@/domain/dates"
import { workState, type MoveTarget } from "@/domain/rules/scheduling"
import type { Session } from "@/domain/types"
import { useLookup } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { useConflictFix } from "@/store/conflict-fix"
import { useSidePanel } from "@/hooks/use-mobile"
import { sessionKindLabel } from "@/domain/rules/forms"
import { GradeChips } from "@/components/app/grade-chips"

export interface CardCtx {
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

export function SessionCard({ s, conflictIds, now, onOpen, classes, compact, boxH, canMove, dim, fixFor }: CardCtx & { s: Session; compact?: boolean; boxH?: number }) {
  const L = useLookup()
  const attendance = useStore((st) => st.attendance)
  const summaries = useStore((st) => st.summaries)
  const t = L.teacher(s.teacherId)
  const klass = classes.find((c) => c.id === s.classId)
  const name = klass?.name || `${sessionTitle(s)}${sessionKindLabel(s) ? ` · ${sessionKindLabel(s)}` : ""}`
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
  // owner 2026-12-21: a section the card has no room for is hidden whole (never half-cut) — name · time · grades · icons, dropped from the bottom up (the kind badge sits on the name line, so it is always seen)
  const room = boxH === undefined ? Infinity : boxH - 10
  const showTime = room >= 32, showGrades = room >= 50, showMeta = room >= 66
  const card = (
    <Button variant="ghost" size="inline" data-session-id={s.id}
      draggable={canMove(s)}
      data-card-shape
      onDragStart={(e) => { e.dataTransfer.setData("text/session", s.id); e.dataTransfer.effectAllowed = "move" }}
      onClick={(e) => { e.stopPropagation(); onOpen(s.id) }}
      className={cn(
        "relative h-full w-full flex-col items-stretch justify-start gap-0 overflow-hidden [&>*]:shrink-0 rounded-md border px-1.5 py-1 pl-2.5 text-left text-xs shadow-sm transition hover:shadow-md",
        compact && "px-0.5 pl-1.5", // owner 2026-12-21: a narrow card gives its text the room (thin bar, small margins)
        filled ? c.strong : c.soft, // owner 2026-12-22: coming up / playing now = dark filled · already over = the light colour
        live && "ring-2 ring-foreground/60 ring-offset-1",
        w.state === "done" && "opacity-75 saturate-75", // owner 2026-12-22: a class that is over fades back — in dark mode too
        s.cancelled && "line-through opacity-50 grayscale",
        conflict && "outline outline-danger outline-dashed",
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
      {kind && <KindMark kind={kind} corner />}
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
