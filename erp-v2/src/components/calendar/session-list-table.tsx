"use client"

import { Pill } from "@/components/app/badges"
import { DataTable, type Column } from "@/components/app/data-grid"
import { useSort } from "@/components/app/data-table"
import { subjectColor } from "@/components/app/subject-color"
import { PersonAvatar } from "@/components/app/photo-cell"
import { WORK_ICON_TONE, WORK_ORDER } from "@/components/app/work-state"
import { KIND_ICON, kindOf } from "@/components/calendar/session-meta"
import { endTime, fmtDate } from "@/domain/dates"
import { sessionKindLabel } from "@/domain/rules/forms"
import { WORK_LABEL, workState } from "@/domain/rules/scheduling"
import type { Session } from "@/domain/types"
import { nm } from "@/lib/i18n"
import { useLookup } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/** owner 2026-12-21: ONE session table for Calendar › List and the Sessions page — same columns, same sorting */
type ListSort = "date" | "class" | "type" | "teacher" | "room" | "students" | "status"
/** owner 2026-10-15: the list is a real table — every column sorts (date first by default); type (regular / trial /
 *  placement test) has its own column; status is the state icon, right-aligned */
export function SessionListTable({ sessions, conflictIds, now, classes, onOpen, mineId, id = "calendar-list" }: {
  /** already limited to the period / filters by the page */
  sessions: Session[]
  conflictIds: Set<string>
  now: Date
  classes: { id: string; name: string }[]
  onOpen: (id: string) => void
  /** the signed-in teacher — their own rows get a soft highlight */
  mineId?: string
  id?: string
}) {
  const ctx = { conflictIds, now, classes, onOpen }
  const L = useLookup()
  const attendance = useStore((st) => st.attendance)
  const summaries = useStore((st) => st.summaries)
  const { sort, toggle } = useSort<ListSort>("date")
  const allClasses = useStore((st) => st.classes)
  const staff = useStore((st) => st.staff)
  const rows = sessions.map((s) => {
    const w = workState(s, ctx.now, attendance, summaries)
    const t = L.teacher(s.teacherId)
    return { s, w, t, name: nm(ctx.classes.find((c) => c.id === s.classId)?.name ?? s.subject), kind: sessionKindLabel(s) ?? "" }
  })
  type Row = (typeof rows)[number]
  const by = (r: Row): string | number => {
    switch (sort.key) {
      case "class": return r.name
      case "type": return r.kind || "~"
      case "teacher": return r.t.missing ? "~" : r.t.label
      case "room": return L.room(r.s.roomId)
      case "students": return r.s.studentIds.length
      case "status": return WORK_ORDER.indexOf(r.w.state)
      default: return `${r.s.date} ${r.s.start}`
    }
  }
  rows.sort((a, b) => {
    const x = by(a), y = by(b)
    const v = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "th")
    return (sort.desc ? -v : v) || `${a.s.date} ${a.s.start}`.localeCompare(`${b.s.date} ${b.s.start}`)
  })
  const columns: Column<Row>[] = [
    { id: "date", label: "วันที่", width: "110px", sort: "date", required: true, className: "tabular-nums", cell: (r) => fmtDate(r.s.date, { weekday: true }) },
    { id: "time", label: "เวลา", width: "100px", className: "tabular-nums text-muted-foreground", cell: (r) => `${r.s.start}–${endTime(r.s.start, r.s.minutes)}` },
    { id: "class", label: "คลาส", width: "200px", sort: "class", cell: (r) => (
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn("size-2 shrink-0 rounded-full", subjectColor(r.s.subject).bar)} />
        <span className="truncate font-medium">{nm(r.name)}</span>
        {ctx.conflictIds.has(r.s.id) && <Pill tone="red" className="shrink-0">ชนกัน</Pill>}
      </span>
    ) },
    // owner 2026-12-21: no icons in cells — plain text like the Classes table (type keeps its tint, as a text-only chip)
    { id: "type", label: "ประเภท", width: "130px", sort: "type", cell: (r) => {
      const k = kindOf(r.s, allClasses.find((c) => c.id === r.s.classId))
      if (!k) return <span className="text-muted-foreground">—</span>
      const K = KIND_ICON[k]
      return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", K.tone)}>{K.label}</span>
    } },
    // same teacher cell as the Classes table: small photos (main teacher on top) + name + "+N" for co-teachers
    { id: "teacher", label: "ครู", width: "140px", sort: "teacher", cell: (r) => {
      if (r.t.missing) return <span className="text-muted-foreground">—</span>
      const co = r.s.coTeacherIds.map((x) => L.teacher(x).label)
      const people = [r.s.teacherId, ...r.s.coTeacherIds].slice(0, 3)
      return (
        <div className="flex items-center gap-2">
          <span className="flex shrink-0 -space-x-2">
            {people.map((id, i) => { const p = staff.find((x) => x.id === id); return p
              ? <span key={id} style={{ zIndex: people.length - i }} className="shrink-0 rounded-full ring-2 ring-background"><PersonAvatar person={p} className="size-6" /></span>
              : <span key={i} style={{ zIndex: people.length - i }} className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-2xs font-semibold text-muted-foreground ring-2 ring-background">?</span>
            })}
          </span>
          <span className="text-sm">{r.t.label}</span>
          {co.length > 0 && <span className="text-xs text-muted-foreground" title={`ครูร่วม: ${co.join(", ")}`}>+{co.length}</span>}
        </div>
      )
    } },
    { id: "room", label: "ห้อง", width: "100px", sort: "room", cell: (r) => L.room(r.s.roomId) },
    { id: "students", label: "นักเรียน", width: "90px", sort: "students", align: "center", className: "tabular-nums", cell: (r) => r.s.studentIds.length },
    { id: "status", label: "สถานะ", width: "100px", sort: "status", align: "right", cell: (r) => <span className={cn("text-sm font-medium", WORK_ICON_TONE[r.w.state])}>{WORK_LABEL[r.w.state]}</span> },
  ]
  return (
    <DataTable id={id} columns={columns} rows={rows} rowKey={(r) => r.s.id} onRowClick={(r) => ctx.onOpen(r.s.id)}
      rowClassName={(r) => !!mineId && (r.s.teacherId === mineId || r.s.coTeacherIds.includes(mineId)) ? "bg-primary/[0.04]" : undefined}
      rowProps={(r) => ({ "data-focus": [ctx.conflictIds.has(r.s.id) && "conflict", r.t.missing && "no_teacher", r.s.teacherLeave && "teacher_leave"].filter(Boolean).join(" ") || undefined })}
      sort={sort} onSort={toggle as (k: never) => void} minWidth={900} empty="ไม่มีคาบเรียนในช่วงนี้" />
  )
}
