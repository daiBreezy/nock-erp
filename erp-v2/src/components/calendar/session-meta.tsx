"use client"

// owner 2026-10-15: the same small icons for a session's room and head-count in every calendar view
import { DoorOpenIcon, FlaskConicalIcon, ListChecksIcon, MessagesSquareIcon, ShapesIcon, UsersRoundIcon } from "@/components/icons"
import { subjectsOf } from "@/domain/rules/scheduling"
import type { Klass, Session } from "@/domain/types"
import { useLookup } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"

/** 🚪 3 — the room's number / short name, the full name on hover */
export function RoomMeta({ roomId, className }: { roomId: string | null; className?: string }) {
  const L = useLookup()
  const full = L.room(roomId)
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1", className)} title={full}>
      <DoorOpenIcon className="size-3.5 shrink-0" /><span className="truncate">{roomId ? full.replace(/^(room|ห้อง)\s*/i, "") : "—"}</span>
    </span>
  )
}

/** 👥 4 — students in the session */
export function StudentsMeta({ n, className }: { n: number; className?: string }) {
  return <span className={cn("inline-flex shrink-0 items-center gap-1 tabular-nums", className)} title={`นักเรียน ${n} คน`}><UsersRoundIcon className="size-3.5" />{n}</span>
}

// owner 2026-10-15: on the card's top line, coloured, the meaning on hover (test no longer shares the check-in icon)
export const KIND_ICON = {
  test: { icon: ListChecksIcon, label: "สอบวัดระดับ", tone: "bg-special-soft text-special-ink" },
  trial: { icon: FlaskConicalIcon, label: "ทดลองเรียน", tone: "bg-special-soft text-special-ink" },
  interview: { icon: MessagesSquareIcon, label: "สัมภาษณ์", tone: "bg-warning-soft text-warning-ink" },
  other: { icon: ShapesIcon, label: "อื่นๆ", tone: "bg-muted text-muted-foreground" },
} as const

/** What kind of session this is, for the Room line (normal learning sessions show nothing). */
export function kindOf(s: Session, klass?: Klass): keyof typeof KIND_ICON | null {
  if (s.assessment === "test" || klass?.kind === "test") return "test"
  if (s.assessment === "trial" || s.trial) return "trial"
  if (klass?.kind === "interview") return "interview"
  if (klass?.kind === "other") return "other"
  return null
}

/** the class type for filtering: learning / test / interview / other — a trial (or a plain session) counts as learning */
export function classTypeOf(s: Session, klass?: Klass): "learning" | "test" | "interview" | "other" {
  const k = kindOf(s, klass)
  return k === null || k === "trial" ? "learning" : k
}

/** the session's type as a chip — the same colour + icon everywhere (calendar card, list, panel, dashboard) */
export function KindChip({ s, klass, className }: { s: Session; klass?: Klass; className?: string }) {
  const k = kindOf(s, klass)
  if (!k) return null
  const K = KIND_ICON[k]
  return <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 align-middle text-xs font-medium", K.tone, className)}><K.icon className="size-3" />{K.label}</span>
}

/** a session's title in both calendar views: the class name, or its subjects when it has no class */
export const sessionTitle = (s: Session, klass?: Klass) => klass?.name || subjectsOf(s).join(" + ")

/** The kind mark (Test / Trial …) of a session box — one piece, two places: a corner tab flush with a card (owner 2026-12-22), or a round dot on a line */
export function KindMark({ kind, corner, className }: { kind: keyof typeof KIND_ICON; corner?: boolean; className?: string }) {
  const K = KIND_ICON[kind]
  // the card is itself a button, so its corner tab only carries a title
  if (corner) return <span title={K.label} className={cn("absolute right-0 bottom-0 grid size-5 place-items-center rounded-tl-md rounded-br-md", K.tone, className)}><K.icon className="size-3" /></span>
  return (
    <HoverCard>
      <HoverCardTrigger render={<span tabIndex={0} aria-label={K.label} className={cn("grid size-5 shrink-0 place-items-center rounded-full", K.tone, className)} />}>
        <K.icon className="size-3" />
      </HoverCardTrigger>
      <HoverCardContent>{K.label}</HoverCardContent>
    </HoverCard>
  )
}
