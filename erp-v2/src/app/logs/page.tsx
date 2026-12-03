"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { BookOpenIcon, CircleCheckIcon, ClipboardListIcon, CogIcon, GraduationCapIcon, InboxIcon, NotebookPenIcon, ReceiptIcon, UserSearchIcon } from "lucide-react"
import { PersonAvatar } from "@/components/app/photo-cell"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { cn } from "@/lib/utils"
import { BranchCode, useBranchScope } from "@/components/app/branch-scope"
import { DataTable, ColumnsMenu, type Column } from "@/components/app/data-grid"
import { Pager, usePage } from "@/components/app/data-table"
import { NativeSelect } from "@/components/app/native-select"
import { ListPage, SearchBox } from "@/components/app/page-layout"
import { StudentSheet } from "@/components/app/student-sheet"
import { useActivityFor } from "@/components/dashboard/activity-box"
import { addDays, fmtDate, toDateStr } from "@/domain/dates"
import { crossBranch } from "@/domain/rules/permissions"
import type { ID, LogCategory } from "@/domain/types"
import { tx } from "@/lib/i18n"
import { useNow } from "@/lib/hooks"
import { useStore } from "@/store/store"

/**
 * Logs & Timeline (owner 2026-12-03: "build it"): ONE table of who did what, when — across the branches in view. Today it reads the three sources the system already has
 * (the student audit log, the system log, and the activity feed) and lays them side by side; the plan to make them ONE log at the source is still ahead.
 */
type Area = "student" | "class" | "attendance" | "billing" | "note" | "lead" | "request" | "form" | "system"
const AREA: Record<Area, { label: string; icon: typeof BookOpenIcon; cls: string }> = {
  student: { label: "ข้อมูลนักเรียน", icon: GraduationCapIcon, cls: "bg-muted text-muted-foreground" }, class: { label: "คลาส", icon: BookOpenIcon, cls: "bg-info-soft text-info-ink" },
  attendance: { label: "เช็คชื่อ", icon: CircleCheckIcon, cls: "bg-success-soft text-success-ink" }, billing: { label: "การเงิน", icon: ReceiptIcon, cls: "bg-warning-soft text-warning-ink" },
  note: { label: "โน้ต", icon: NotebookPenIcon, cls: "bg-muted text-muted-foreground" }, lead: { label: "ลีด", icon: UserSearchIcon, cls: "bg-special-soft text-special-ink" },
  request: { label: "คำขอผู้ปกครอง", icon: InboxIcon, cls: "bg-info-soft text-info-ink" }, form: { label: "ฟอร์ม", icon: ClipboardListIcon, cls: "bg-special-soft text-special-ink" }, system: { label: "ระบบ", icon: CogIcon, cls: "bg-danger-soft text-danger-ink" },
}
const OF_LOG: Record<LogCategory, Area> = { profile: "student", class: "class", attendance: "attendance", billing: "billing", note: "note" }
const OF_KIND = { payment: "billing", invoice: "billing", credit_note: "billing", attendance: "attendance", lead: "lead", request: "request", form: "form" } as const
const RANGES = { all: "ทั้งหมด", today: "วันนี้", week: "7 วันล่าสุด", month: "30 วันล่าสุด" } as const

type Row = { id: string; at: string; by: string; area: Area; action: string; detail: string; branchId: ID; studentId?: ID; href?: string }
const timeOf = (at: string) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` }

export default function LogsPage() {
  const scope = useBranchScope()
  const me = useStore((s) => s.me())
  const staff = useStore((s) => s.staff)
  const students = useStore((s) => s.students)
  const logs = useStore((s) => s.logs)
  const sysLogs = useStore((s) => s.systemLogs ?? [])
  const feed = useActivityFor({ branchIds: scope.ids }, 400)
  const router = useRouter()
  const now = useNow(60_000)
  const today = toDateStr(now)
  const [q, setQ] = useState("")
  const [area, setArea] = useState<Area | "">("")
  const [by, setBy] = useState("")
  const [range, setRange] = useState<keyof typeof RANGES>("month")
  const [openId, setOpenId] = useState<ID | null>(null)

  const nick = (id: ID | null) => (id ? staff.find((x) => x.id === id)?.nickname ?? "—" : tx("ระบบ"))
  const all = useMemo<Row[]>(() => {
    const stu = (id?: ID) => students.find((x) => x.id === id)
    const fromLogs = logs.flatMap((l) => {
      const st = stu(l.studentIds[0])
      if (!st || !scope.ids.includes(st.branchId)) return []
      return [{ id: l.id, at: l.at, by: l.by ?? "", area: OF_LOG[l.category], action: l.action, detail: `${l.studentIds.map((i) => stu(i)?.nickname).filter(Boolean).join(", ")} · ${l.detail}`, branchId: st.branchId, studentId: st.id } satisfies Row]
    })
    const fromSys = crossBranch(me) ? sysLogs.map((l) => ({ id: l.id, at: l.at, by: l.by ?? "", area: "system" as const, action: l.action, detail: l.detail, branchId: "" }) satisfies Row) : []
    const fromFeed = feed.map((e) => ({ id: e.id, at: e.at, by: "", area: OF_KIND[e.kind] as Area, action: tx(({ payment: "ชำระเงิน", invoice: "ใบแจ้งหนี้", credit_note: "ใบลดหนี้", attendance: "เข้าเรียน", lead: "ลีด", request: "คำขอ", form: "ฟอร์ม" } as const)[e.kind]), detail: e.text, branchId: e.branchId, studentId: e.studentId, href: e.href }) satisfies Row)
    return [...fromLogs, ...fromSys, ...fromFeed].sort((a, b) => b.at.localeCompare(a.at))
  }, [logs, sysLogs, feed, students, scope.ids, me])

  const from = range === "today" ? today : range === "week" ? addDays(today, -6) : range === "month" ? addDays(today, -29) : ""
  const needle = q.trim().toLowerCase()
  const rows = all.filter((r) => (!area || r.area === area) && (!by || r.by === by) && (!from || toDateStr(new Date(r.at)) >= from)
    && (!needle || `${r.action} ${r.detail} ${nick(r.by || null)}`.toLowerCase().includes(needle)))
  const pg = usePage(rows, 25)
  const people = [...new Set(all.map((r) => r.by).filter(Boolean))]

  // owner 2026-12-03: no sideways scroll — everything is one short line; the long detail is cut with … and the full text opens on hover. The category is an icon, the person a small picture.
  const tip = (trigger: React.ReactNode, text: React.ReactNode) => (
    <HoverCard><HoverCardTrigger render={<span className="inline-flex max-w-full" />}>{trigger}</HoverCardTrigger><HoverCardContent className="w-72 text-xs">{text}</HoverCardContent></HoverCard>
  )
  const columns: Column<Row>[] = [
    { id: "date", label: "วันที่", required: true, width: "1%", cell: (r) => <span className="whitespace-nowrap">{fmtDate(toDateStr(new Date(r.at)), { year: true })}</span> },
    { id: "time", label: "เวลา", width: "1%", cell: (r) => <span className="tabular-nums text-muted-foreground">{timeOf(r.at)}</span> },
    { id: "branch", label: "สาขา", width: "1%", cell: (r) => (r.branchId ? <BranchCode code={scope.code(r.branchId)} /> : <span className="text-muted-foreground">—</span>) },
    { id: "area", label: "หมวด", width: "1%", align: "center", cell: (r) => { const A = AREA[r.area]; return tip(<span className={cn("grid size-6 place-items-center rounded-md", A.cls)}><A.icon className="size-3.5" /></span>, tx(A.label)) } },
    { id: "by", label: "ผู้ทำ", width: "1%", align: "center", cell: (r) => {
      const p = staff.find((x) => x.id === r.by)
      return tip(p ? <PersonAvatar person={p} className="size-6 text-2xs" /> : <span className="grid size-6 place-items-center rounded-full bg-muted text-muted-foreground"><CogIcon className="size-3.5" /></span>, p?.nickname ?? tx("ระบบ"))
    } },
    { id: "action", label: "การกระทำ", width: "1%", cell: (r) => <span className="whitespace-nowrap">{r.action}</span> },
    { id: "detail", label: "รายละเอียด", cell: (r) => tip(<span className="block min-w-0 truncate text-muted-foreground [contain:inline-size]">{r.detail}</span>, r.detail) },
  ]

  return (
    <ListPage branch={scope.select} title="Logs & Timeline" description="ใคร ทำอะไร เมื่อไหร่ — รวมทุกสาขาที่เลือก"
      search={<SearchBox value={q} onChange={setQ} placeholder="ค้นหาการกระทำ / รายละเอียด / ผู้ทำ" />}
      filters={<>
        <NativeSelect className="h-9 w-36" value={range} onChange={(e) => setRange(e.target.value as keyof typeof RANGES)} options={Object.entries(RANGES).map(([v, l]) => ({ value: v, label: tx(l) }))} />
        <NativeSelect className="h-9 w-40" value={area} onChange={(e) => setArea(e.target.value as Area | "")} options={[{ value: "", label: tx("ทุกหมวด") }, ...(Object.keys(AREA) as Area[]).map((a) => ({ value: a, label: `${tx(AREA[a].label)} (${all.filter((r) => r.area === a).length})` }))]} />
        <NativeSelect className="h-9 w-36" value={by} onChange={(e) => setBy(e.target.value)} options={[{ value: "", label: tx("ทุกคน") }, ...people.map((id) => ({ value: id, label: nick(id) }))]} />
        <ColumnsMenu id="logs" columns={columns} />
      </>}>
      <DataTable id="logs" columns={columns} rows={pg.rows} rowKey={(r) => r.id} fit empty="ยังไม่มีรายการ"
        onRowClick={(r) => { if (r.href) router.push(r.href); else if (r.studentId) setOpenId(r.studentId) }}
        rowClassName={(r) => (r.href || r.studentId) && "cursor-pointer"} />
      <Pager {...pg} unit="รายการ" />
      <StudentSheet studentId={openId} onClose={() => setOpenId(null)} />
    </ListPage>
  )
}
