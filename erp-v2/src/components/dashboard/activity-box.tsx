"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { ActivityIcon, BanknoteIcon, CheckCircle2Icon, FileTextIcon, InboxIcon, SendIcon, UserSearchIcon, XCircleIcon } from "lucide-react"
import { toDateStr, fmtDate } from "@/domain/dates"
import { buildActivity, type ActivityEvent, type ActivityKind, type ActivityScope, type ActivityTone } from "@/domain/rules/activity"
import { useStore } from "@/store/store"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DataTable, type Column } from "@/components/app/data-grid"
import { FilterChipGroup } from "@/components/app/filter-chip-group"
import { NativeSelect } from "@/components/app/native-select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"

const ICON: Record<ActivityKind, typeof BanknoteIcon> = { payment: BanknoteIcon, attendance: CheckCircle2Icon, invoice: FileTextIcon, lead: UserSearchIcon, request: InboxIcon, credit_note: FileTextIcon, form: SendIcon }
const TONE: Record<ActivityTone, string> = {
  green: "bg-success-soft text-success-ink", blue: "bg-info-soft text-info-ink", red: "bg-danger-soft text-danger-ink", amber: "bg-warning-soft text-warning-ink", gray: "bg-muted text-muted-foreground",
}
const timeOf = (at: string) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` }

/**
 * ความเคลื่อนไหว (owner 2026-11-27: "data ที่ไหลเหมือนน้ำ ไม่ควรเป็น Section — แค่ Icon กดดูเมื่อจำเป็น") — an icon in the page header
 * (badge = today's count) that opens the feed. The events are the shared `buildActivity` ones, already cut down to this role + branch.
 */
export function ActivityButton({ events, today }: { events: ActivityEvent[]; today: string }) {
  const [open, setOpen] = useState(false)
  const todayCount = events.filter((e) => toDateStr(new Date(e.at)) === today).length
  return (
    <>
      <HoverCard>
        <HoverCardTrigger render={<Button variant="outline" size="icon-sm" className="relative" aria-label={tx("ความเคลื่อนไหว")} onClick={() => setOpen(true)} />}>
          <ActivityIcon />
          {todayCount > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums">{todayCount}</span>}
        </HoverCardTrigger>
        <HoverCardContent>{tx("ความเคลื่อนไหว")}</HoverCardContent>
      </HoverCard>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto lg:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ActivityIcon className="size-5" /> {tx("ความเคลื่อนไหว")}</DialogTitle>
            <DialogDescription>{tx("สิ่งที่เกิดขึ้นล่าสุดตามสิทธิ์และสาขาของคุณ")}</DialogDescription>
          </DialogHeader>
          <ActivityList events={events} today={today} onNavigate={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

/** the feed rows grouped by day — shared by the Dashboard dialog and the student / family panels */
export function ActivityList({ events, today, onNavigate }: { events: ActivityEvent[]; today: string; onNavigate?: () => void }) {
  const days = [...new Set(events.map((e) => toDateStr(new Date(e.at))))]
  return (
    <>
          {events.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{tx("ยังไม่มีความเคลื่อนไหว")}</p>}
          {days.map((d) => (
            <div key={d}>
              <p className="px-1 pb-0.5 text-xs font-medium text-muted-foreground">{d === today ? tx("วันนี้") : fmtDate(d, { weekday: true })}</p>
              {events.filter((e) => toDateStr(new Date(e.at)) === d).map((e) => {
                const Icon = e.tone === "red" ? XCircleIcon : ICON[e.kind]
                const row = (
                  <>
                    <span className={cn("grid size-6 shrink-0 place-items-center rounded-md", TONE[e.tone])}><Icon className="size-3.5" /></span>
                    <span className="min-w-0 flex-1 truncate text-sm">{e.text}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeOf(e.at)}</span>
                  </>
                )
                return e.href
                  ? <Link key={e.id} href={e.href} onClick={() => onNavigate?.()} className="flex items-center gap-2.5 rounded-lg px-1 py-1 hover:bg-muted/60">{row}</Link>
                  : <div key={e.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1">{row}</div>
              })}
            </div>
          ))}
    </>
  )
}

/** the same feed (domain/rules/activity.ts) cut down to ONE student or family — for their panels (owner 2026-11-27) */
export function useActivityFor(scope: ActivityScope): ActivityEvent[] {
  const students = useStore((s) => s.students)
  const invoices = useStore((s) => s.invoices)
  const attendance = useStore((s) => s.attendance)
  const sessions = useStore((s) => s.sessions)
  const leads = useStore((s) => s.leads)
  const parentRequests = useStore((s) => s.parentRequests ?? [])
  const creditNotes = useStore((s) => s.creditNotes)
  const formSends = useStore((s) => s.formSends ?? [])
  return buildActivity({ students, invoices, attendance, sessions, leads, parentRequests, creditNotes, formSends, tr: tx }, scope)
}

const KIND_LABEL: Record<ActivityKind, string> = { payment: "ชำระเงิน", attendance: "เข้าเรียน", invoice: "ใบแจ้งหนี้", lead: "ลีด", request: "คำขอ", credit_note: "ใบลดหนี้", form: "ฟอร์ม" }
type ActRow = { e: ActivityEvent; day: string; who: string; detail: string }

/**
 * panel tab body (owner 2026-12-03): a TABLE — date · time · type · student · detail — with filters for the type (chips with counts) and, in a family, the child.
 * The detail drops the child's name when its own column already says it.
 */
export function ActivityTab({ scope }: { scope: ActivityScope }) {
  const events = useActivityFor(scope)
  const students = useStore((s) => s.students)
  const router = useRouter()
  const [kind, setKind] = useState<ActivityKind | "all">("all")
  const [who, setWho] = useState("")
  const nick = (id?: string) => students.find((x) => x.id === id)?.nickname ?? ""
  const rows: ActRow[] = events.map((e) => { const w = nick(e.studentId); return { e, day: toDateStr(new Date(e.at)), who: w, detail: w ? e.text.split(" · ").filter((p) => p !== w).join(" · ") : e.text } })
  const kinds = (Object.keys(KIND_LABEL) as ActivityKind[]).filter((k) => rows.some((r) => r.e.kind === k))
  const kidIds = [...new Set(events.map((e) => e.studentId).filter((x): x is string => !!x))]
  const shown = rows.filter((r) => (kind === "all" || r.e.kind === kind) && (!who || r.e.studentId === who))
  const columns: Column<ActRow>[] = [
    { id: "date", label: "วันที่", required: true, width: "1%", cell: ({ day }) => <span className="whitespace-nowrap">{fmtDate(day, { year: true })}</span> },
    { id: "time", label: "เวลา", width: "1%", cell: ({ e }) => <span className="tabular-nums text-muted-foreground">{timeOf(e.at)}</span> },
    { id: "kind", label: "ประเภท", width: "1%", cell: ({ e }) => { const Icon = e.tone === "red" ? XCircleIcon : ICON[e.kind]; return <span className="flex items-center gap-1.5 whitespace-nowrap"><span className={cn("grid size-6 shrink-0 place-items-center rounded-md", TONE[e.tone])}><Icon className="size-3.5" /></span>{tx(KIND_LABEL[e.kind])}</span> } },
    ...(kidIds.length > 1 ? [{ id: "student", label: "นักเรียน", width: "1%", cell: ({ who: w }: ActRow) => <span className="font-medium">{w}</span> } as Column<ActRow>] : []),
    { id: "detail", label: "รายละเอียด", cell: ({ detail }) => <span>{detail}</span> },
  ]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChipGroup value={kind} onChange={setKind} layout="scroll" className="min-w-0 flex-1"
          options={[{ value: "all", label: tx("ทั้งหมด"), count: rows.length }, ...kinds.map((k) => ({ value: k, label: tx(KIND_LABEL[k]), count: rows.filter((r) => r.e.kind === k).length }))]} />
        {kidIds.length > 1 && <NativeSelect className="w-32" value={who} onChange={(e) => setWho(e.target.value)} options={[{ value: "", label: tx("ทุกคน") }, ...kidIds.map((id) => ({ value: id, label: nick(id) }))]} />}
      </div>
      <DataTable id="activity" columns={columns} rows={shown} rowKey={(r) => r.e.id} minWidth={480} maxHeight="calc(100dvh - 18rem)" empty={tx("ยังไม่มีความเคลื่อนไหว")}
        onRowClick={({ e }) => { if (e.href) router.push(e.href) }} rowClassName={({ e }) => e.href && "cursor-pointer"} />
    </div>
  )
}
