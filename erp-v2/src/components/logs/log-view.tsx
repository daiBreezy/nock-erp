"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { BookOpenIcon, CircleCheckIcon, ClipboardListIcon, CogIcon, GraduationCapIcon, InboxIcon, NotebookPenIcon, ReceiptIcon, UserSearchIcon } from "lucide-react"
import { BranchCode } from "@/components/app/branch-scope"
import { ColumnsMenu, DataTable, type Column } from "@/components/app/data-grid"
import { Pager, usePage } from "@/components/app/data-table"
import { NativeSelect } from "@/components/app/native-select"
import { SearchBox } from "@/components/app/page-layout"
import { PersonAvatar } from "@/components/app/photo-cell"
import { StudentSheet } from "@/components/app/student-sheet"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { addDays, fmtDate, toDateStr } from "@/domain/dates"
import type { ActivityEvent, ActivityScope } from "@/domain/rules/activity"
import type { ID, LogCategory } from "@/domain/types"
import { useNow } from "@/lib/hooks"
import { tx } from "@/lib/i18n"
import { useActivityFor } from "@/lib/use-activity"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/**
 * THE Logs & Timeline view (owner 2026-12-03: "ความเคลื่อนไหว = Logs & Timeline — make them all alike"). One table — date · time · branch · category icon · who (picture) · action · detail —
 * used by the /logs page, the Dashboard's feed button, and the Student / Family / Staff panels; each only narrows the ROWS (`useLogRows`). It reads the three sources the system has
 * today (student audit log · system log · activity feed); the plan to make them ONE log at the source is still ahead.
 */
export type Area = "student" | "class" | "attendance" | "billing" | "note" | "lead" | "request" | "form" | "system"
export const AREA: Record<Area, { label: string; icon: typeof BookOpenIcon; cls: string }> = {
  student: { label: "ข้อมูลนักเรียน", icon: GraduationCapIcon, cls: "text-muted-foreground" }, class: { label: "คลาส", icon: BookOpenIcon, cls: "text-info-ink" },
  attendance: { label: "เช็คชื่อ", icon: CircleCheckIcon, cls: "text-success-ink" }, billing: { label: "การเงิน", icon: ReceiptIcon, cls: "text-warning-ink" },
  note: { label: "โน้ต", icon: NotebookPenIcon, cls: "text-muted-foreground" }, lead: { label: "ลีด", icon: UserSearchIcon, cls: "text-special-ink" },
  request: { label: "คำขอผู้ปกครอง", icon: InboxIcon, cls: "text-info-ink" }, form: { label: "ฟอร์ม", icon: ClipboardListIcon, cls: "text-special-ink" }, system: { label: "ระบบ", icon: CogIcon, cls: "text-danger-ink" },
}
const OF_LOG: Record<LogCategory, Area> = { profile: "student", class: "class", attendance: "attendance", billing: "billing", note: "note" }
const OF_KIND = { payment: "billing", invoice: "billing", credit_note: "billing", attendance: "attendance", lead: "lead", request: "request", form: "form" } as const
const KIND_ACTION = { payment: "ชำระเงิน", invoice: "ใบแจ้งหนี้", credit_note: "ใบลดหนี้", attendance: "เข้าเรียน", lead: "ลีด", request: "คำขอ", form: "ฟอร์ม" } as const
const RANGES = { all: "ทั้งหมด", today: "วันนี้", week: "7 วันล่าสุด", month: "30 วันล่าสุด" } as const
export type Range = keyof typeof RANGES

export type LogRow = { id: string; at: string; by: string; area: Area; action: string; detail: string; branchId: ID; studentId?: ID; href?: string }
const timeOf = (at: string) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` }

export interface LogScope {
  /** only students of these branches (the system log is left out unless `system`) */
  branchIds?: ID[]
  /** only these students */
  studentIds?: ID[] | Set<ID>
  /** only what this person did */
  staffId?: ID
  /** narrows the activity feed (one student / one family) */
  feedScope?: ActivityScope
  /** an already role-cut feed (the Dashboard's) */
  feed?: ActivityEvent[]
  noFeed?: boolean
  /** include the system log (bank accounts …) */
  system?: boolean
  limit?: number
}

export function useLogRows(o: LogScope): LogRow[] {
  const students = useStore((s) => s.students)
  const logs = useStore((s) => s.logs)
  const sysLogs = useStore((s) => s.systemLogs ?? [])
  const ownFeed = useActivityFor(o.feedScope ?? (o.branchIds ? { branchIds: o.branchIds } : {}), o.limit ?? 400)
  const feed = o.noFeed ? [] : o.feed ?? ownFeed
  return useMemo(() => {
    const stu = (id?: ID) => students.find((x) => x.id === id)
    const only = o.studentIds ? new Set(o.studentIds) : null
    const fromLogs = logs.flatMap((l) => {
      if (o.staffId && l.by !== o.staffId) return []
      if (only && !l.studentIds.some((i) => only.has(i))) return []
      const st = stu(l.studentIds[0])
      if (o.branchIds && !(st && o.branchIds.includes(st.branchId))) return []
      const names = l.studentIds.map((i) => stu(i)?.nickname).filter(Boolean).join(", ")
      return [{ id: l.id, at: l.at, by: l.by ?? "", area: OF_LOG[l.category], action: l.action, detail: names ? `${names} · ${l.detail}` : l.detail, branchId: st?.branchId ?? "", studentId: st?.id } satisfies LogRow]
    })
    const fromSys = o.system ? sysLogs.filter((l) => !o.staffId || l.by === o.staffId).map((l) => ({ id: l.id, at: l.at, by: l.by ?? "", area: "system" as const, action: l.action, detail: l.detail, branchId: "" }) satisfies LogRow) : []
    const fromFeed = o.staffId ? [] : feed.filter((e) => !only || (!!e.studentId && only.has(e.studentId))).map((e) => ({ id: e.id, at: e.at, by: "", area: OF_KIND[e.kind] as Area, action: tx(KIND_ACTION[e.kind]), detail: e.text, branchId: e.branchId, studentId: e.studentId, href: e.href }) satisfies LogRow)
    return [...fromLogs, ...fromSys, ...fromFeed].sort((a, b) => b.at.localeCompare(a.at))
  }, [logs, sysLogs, feed, students, o.branchIds, o.studentIds, o.staffId, o.system]) // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * the controls and the table of a log. `search` + `filters` go into a ListPage's bar (or `<LogPanel>` lays them out for a panel); `body` is the table and its pager.
 * `branchCode` set = the branch column shows (the branches in view).
 */
export function useLogView(rows: LogRow[], o: { id: string; branchCode?: (id: ID) => string; defaultRange?: Range; pageSize?: number; openStudent?: boolean; maxHeight?: string }) {
  const staff = useStore((s) => s.staff)
  const router = useRouter()
  const today = toDateStr(useNow(60_000))
  const [q, setQ] = useState("")
  const [area, setArea] = useState<Area | "">("")
  const [by, setBy] = useState("")
  const [range, setRange] = useState<Range>(o.defaultRange ?? "all")
  const [openId, setOpenId] = useState<ID | null>(null)
  const nick = (id: ID | null) => (id ? staff.find((x) => x.id === id)?.nickname ?? "—" : tx("ระบบ"))
  const from = range === "today" ? today : range === "week" ? addDays(today, -6) : range === "month" ? addDays(today, -29) : ""
  const needle = q.trim().toLowerCase()
  const shown = rows.filter((r) => (!area || r.area === area) && (!by || r.by === by) && (!from || toDateStr(new Date(r.at)) >= from)
    && (!needle || `${r.action} ${r.detail} ${nick(r.by || null)}`.toLowerCase().includes(needle)))
  const pg = usePage(shown, o.pageSize ?? 25)
  const people = [...new Set(rows.map((r) => r.by).filter(Boolean))]

  // one short line each, the long detail is at most 2 lines (owner 2026-12-08) cut with … and opens in full on hover; the category is an icon, the person a small picture
  const tip = (trigger: React.ReactNode, text: React.ReactNode, wide?: boolean, fill?: boolean) => (
    <HoverCard><HoverCardTrigger render={<span className={wide ? "line-clamp-2 break-words whitespace-normal" : fill ? "block w-full" : "inline-flex max-w-full"} />}>{trigger}</HoverCardTrigger><HoverCardContent className={cn("text-xs", wide ? "w-72" : "w-auto")}>{text}</HoverCardContent></HoverCard>
  )
  const columns: Column<LogRow>[] = [
    // owner 2026-12-08: date and time share one column — date on top, the time under it smaller and lighter
    { id: "date", label: "วันที่", required: true, width: "1%", cell: (r) => <span className="block leading-tight"><span className="block whitespace-nowrap">{fmtDate(toDateStr(new Date(r.at)), { year: true })}</span><span className="block text-xs tabular-nums text-muted-foreground/70">{timeOf(r.at)}</span></span> },
    ...(o.branchCode ? [{ id: "branch", label: "สาขา", width: "1%", cell: (r: LogRow) => (r.branchId ? <BranchCode code={o.branchCode!(r.branchId)} /> : <span className="text-muted-foreground">—</span>) } as Column<LogRow>] : []),
    // owner 2026-12-08: wide column = icon + words, narrow column = just the icon / picture (hover shows the words) — decided by the cell's own width
    { id: "area", label: "หมวด", width: "1%", align: "center", leftWhenWide: true, cell: (r) => { const A = AREA[r.area]; return tip(<span className="@container/c block w-full"><span className="mx-auto flex w-fit max-w-full items-center justify-center gap-1.5 @min-[6.5rem]/c:w-full @min-[6.5rem]/c:justify-start"><span className={cn("grid size-6 shrink-0 place-items-center", A.cls)}><A.icon className="size-4" /></span><span className="hidden truncate @min-[6.5rem]/c:inline">{tx(A.label)}</span></span></span>, tx(A.label), false, true) } },
    { id: "by", label: "ผู้ทำ", width: "1%", align: "center", leftWhenWide: true, cell: (r) => {
      const p = staff.find((x) => x.id === r.by)
      const name = p?.nickname ?? tx("ระบบ")
      return tip(<span className="@container/c block w-full"><span className="mx-auto flex w-fit max-w-full items-center justify-center gap-1.5 @min-[6.5rem]/c:w-full @min-[6.5rem]/c:justify-start">{p ? <PersonAvatar person={p} className="size-6 shrink-0 text-2xs" /> : <span className="grid size-6 shrink-0 place-items-center text-muted-foreground"><CogIcon className="size-4" /></span>}<span className="hidden truncate @min-[6.5rem]/c:inline">{name}</span></span></span>, name, false, true)
    } },
    { id: "action", label: "การกระทำ", width: "1%", cell: (r) => <span className="whitespace-nowrap">{r.action}</span> },
    { id: "detail", label: "รายละเอียด", className: "w-full max-w-0", cell: (r) => tip(<span className="text-muted-foreground">{r.detail}</span>, r.detail, true) },
  ]
  const canOpen = (r: LogRow) => !!r.href || (o.openStudent !== false && !!r.studentId)

  return {
    search: <SearchBox value={q} onChange={setQ} placeholder="ค้นหาการกระทำ / รายละเอียด / ผู้ทำ" />,
    filters: <>
      <NativeSelect className="h-9 w-36" value={range} onChange={(e) => setRange(e.target.value as Range)} options={Object.entries(RANGES).map(([v, l]) => ({ value: v, label: tx(l) }))} />
      <NativeSelect className="h-9 w-40" value={area} onChange={(e) => setArea(e.target.value as Area | "")} options={[{ value: "", label: tx("ทุกหมวด") }, ...(Object.keys(AREA) as Area[]).filter((a) => rows.some((r) => r.area === a)).map((a) => ({ value: a, label: `${tx(AREA[a].label)} (${rows.filter((r) => r.area === a).length})` }))]} />
      {people.length > 1 && <NativeSelect className="h-9 w-36" value={by} onChange={(e) => setBy(e.target.value)} options={[{ value: "", label: tx("ทุกคน") }, ...people.map((id) => ({ value: id, label: nick(id) }))]} />}
      <ColumnsMenu id={o.id} columns={columns} />
    </>,
    body: <>
      <DataTable id={o.id} columns={columns} rows={pg.rows} rowKey={(r) => r.id} fit maxHeight={o.maxHeight} empty="ยังไม่มีรายการ"
        onRowClick={(r) => { if (r.href) router.push(r.href); else if (o.openStudent !== false && r.studentId) setOpenId(r.studentId) }}
        rowClassName={(r) => canOpen(r) && "cursor-pointer"} />
      <Pager {...pg} unit="รายการ" />
      {o.openStudent !== false && <StudentSheet studentId={openId} onClose={() => setOpenId(null)} />}
    </>,
  }
}

/** the log inside a panel / dialog: its controls on one line, the table under them */
export function LogPanel({ scope, id, branchCode, defaultRange, pageSize, openStudent, maxHeight }: { scope: LogScope; id: string; branchCode?: (id: ID) => string; defaultRange?: Range; pageSize?: number; openStudent?: boolean; maxHeight?: string }) {
  const rows = useLogRows(scope)
  const v = useLogView(rows, { id, branchCode, defaultRange, pageSize: pageSize ?? 20, openStudent, maxHeight })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2"><div className="min-w-48 flex-1">{v.search}</div>{v.filters}</div>
      {v.body}
    </div>
  )
}
