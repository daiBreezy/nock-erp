"use client"

// /kit › SessionCard: the very card the calendar draws, in each of its states.
import { SessionCard } from "@/components/calendar/session-card"
import { toDateStr } from "@/domain/dates"
import type { Session } from "@/domain/types"
import { useNow } from "@/lib/hooks"
import { useStore } from "@/store/store"

export function SessionCardDemo() {
  const now = useNow(60_000)
  const sample = useStore((st) => st.sessions.find((s) => !s.cancelled && s.studentIds.length > 0))
  const classes = useStore((st) => st.classes)
  if (!sample) return null
  const day = (n: number) => toDateStr(new Date(now.getTime() + n * 86_400_000))
  const looks: [string, Partial<Session>, boolean?][] = [
    ["รอเริ่ม", { date: day(7) }],
    ["จบแล้ว", { date: day(-7) }],
    ["ยกเลิก", { date: day(7), cancelled: true }],
    ["คาบชน", { date: day(7) }, true],
    ["ทดลองเรียน", { date: day(7), assessment: "trial" }],
  ]
  return (
    <div className="flex flex-wrap gap-3">
      {looks.map(([label, patch, clash], i) => {
        const s: Session = { ...sample, ...patch, id: `kit-session-${i}` }
        return (
          <div key={label} className="w-40 space-y-1.5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <div className="h-24"><SessionCard s={s} now={now} classes={classes} conflictIds={new Set(clash ? [s.id] : [])} onOpen={() => {}} onMove={() => {}} canMove={() => false} /></div>
          </div>
        )
      })}
    </div>
  )
}
