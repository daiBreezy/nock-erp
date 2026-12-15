"use client"

import { CourseKindTag } from "@/components/app/course-kind"
import { FitChips } from "@/components/app/chip-overflow"
import { CourseThumb } from "@/components/app/course-thumb"
import { SubjectChip } from "@/components/app/subject-chip"
import { tx, nm } from "@/lib/i18n"
import { ListPage, ShowChip, SearchBox } from "@/components/app/page-layout"
import { BranchCode, useBranchScope } from "@/components/app/branch-scope"
import { Pager, usePage, useSort } from "@/components/app/data-table"
import { ColumnsMenu, DataTable, type Column } from "@/components/app/data-grid"
import { useMemo, useState } from "react"
import { BookOpenIcon, PlusIcon, StarIcon, UsersIcon, WalletIcon } from "lucide-react"
import { Pill } from "@/components/app/badges"
import { Kpi, kpiMoney } from "@/components/app/kpi"
import { FilterMenu } from "@/components/app/filter-menu"
import { gradeTone } from "@/components/app/subject-color"
import { emptyCourse } from "@/components/courses/course-dialog"
import { CoursePanel } from "@/components/courses/course-panel"
import { Button } from "@/components/ui/button"
import { fmtDate, fmtMoney, toDateStr } from "@/domain/dates"
import { invoiceTotals } from "@/domain/rules/billing"
import { PACKAGE_LEGEND, PackageBadge } from "@/components/app/package-badge"
import { can } from "@/domain/rules/permissions"
import { gradeRanges, PACKAGE_LABEL } from "@/domain/rules/settings"
import { matchesPeriod, PeriodCell, usePeriodFilterOptions, usePeriods } from "@/components/app/period-tag"
import type { Course, ID, PriceUnit } from "@/domain/types"
import { useBranch, useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

type SortKey = "subject" | "name" | "kind" | "package" | "price" | "students" | "classes" | "start" | "period"

/** Course page (owner design 2026-09-28): KPIs · search + filters · table with each course's linked classes on expand. */
export default function CoursesPage() {
  const branch = useBranch()
  const me = useStore((s) => s.me())
  const branches = useStore((s) => s.branches)
  const courses = useStore((s) => s.courses)
  const classes = useStore((s) => s.classes)
  const invoices = useStore((s) => s.invoices)
  const holidays = useStore((s) => s.holidays)
  const entitlements = useStore((s) => s.entitlements)
  const today = toDateStr(useNow())
  const manage = can(me, "course.manage")

  const [q, setQ] = useState("")
  // owner 2026-10-09: the shared branch filter (sidebar branch by default, several for Director / Area Manager)
  const scope = useBranchScope()
  const [subjectF, setSubjectF] = useState("")
  const [kindF, setKindF] = useState("")
  const [unitF, setUnitF] = useState("")
  const [periodF, setPeriodF] = useState("") // owner 2026-11-26: Special Period courses show and filter
  const [showArchived, setShowArchived] = useState(false) // NEGATIVE-ACTIONS.md §5: ดูที่เก็บเข้าคลัง
  const { sort, toggle } = useSort<SortKey>("subject")
  // the course panel: an id = that course, a Course = a new one being created
  const [panel, setPanel] = useState<ID | Course | null>(null)

  // NEGATIVE-ACTIONS.md §5: archived (the unified "เก็บเข้าคลัง" / old ปิดขาย) are hidden until the ShowChip is on
  const scopedAll = courses.filter((c) => scope.ids.includes(c.branchId))
  const allPeriods = usePeriods()
  const periodNameOf = (id?: string) => (id ? allPeriods.find((x) => x.id === id)?.name ?? "~" : "")
  const periodOptions = usePeriodFilterOptions(scopedAll.map((c) => c.periodId))
  const archivedCount = scopedAll.filter((c) => c.archived).length
  const scoped = showArchived ? scopedAll : scopedAll.filter((c) => !c.archived)

  // per-course stats: enrolled = students holding a still-valid package of the course; revenue = paid invoices
  const stats = useMemo(() => {
    const m = new Map<string, { students: number; revenue: number; classes: number }>()
    courses.forEach((c) => {
      const students = new Set(entitlements.filter((e) => e.courseId === c.id && e.to >= today).map((e) => e.studentId)).size
      const revenue = invoices
        .filter((i) => i.status === "paid" && i.lines.some((l) => l.courseId === c.id))
        .reduce((a, i) => a + invoiceTotals(i, { branch: branches.find((b) => b.id === i.branchId)!, courses, classes, holidays }).lines
          .filter((l) => l.line.courseId === c.id).reduce((x, l) => x + l.amount + l.courseFee - l.promotion, 0), 0)
      m.set(c.id, { students, revenue, classes: classes.filter((k) => k.courseId === c.id).length })
    })
    return m
  }, [courses, entitlements, invoices, classes, holidays, branches, today])

  const subjects = [...new Set(scoped.flatMap((c) => c.subjects))]
  const needle = q.trim().toLowerCase()
  const list = scoped
    .filter((c) => !needle || [c.name, ...c.subjects, ...c.grades].some((x) => x.toLowerCase().includes(needle)))
    .filter((c) => !subjectF || c.subjects.includes(subjectF))
    .filter((c) => !kindF || c.kind === kindF)
    .filter((c) => !unitF || c.unit === unitF)
    .filter((c) => matchesPeriod(periodF, c.periodId))
    .sort((a, b) => {
      const unitRank = { hour: 0, session: 0.5, week: 1, month: 2 }
      const v = sort.key === "subject" ? (a.subjects.join("+")).localeCompare(b.subjects.join("+"), "th") || a.name.localeCompare(b.name, "th")
        : sort.key === "name" ? a.name.localeCompare(b.name, "th")
          : sort.key === "kind" ? a.kind.localeCompare(b.kind)
            : sort.key === "package" ? unitRank[a.unit] - unitRank[b.unit] || a.duration - b.duration
              : sort.key === "price" ? a.price - b.price
                : sort.key === "students" ? stats.get(a.id)!.students - stats.get(b.id)!.students
                  : sort.key === "classes" ? stats.get(a.id)!.classes - stats.get(b.id)!.classes
                    : sort.key === "period" ? periodNameOf(a.periodId).localeCompare(periodNameOf(b.periodId), "th")
                      : (a.from ?? "9").localeCompare(b.from ?? "9")
      return sort.desc ? -v : v
    })
  const pg = usePage(list)

  const activeCourses = scopedAll.filter((c) => !c.archived)
  const kpi = {
    total: activeCourses.length,
    single: activeCourses.filter((c) => c.kind === "single").length,
    bundle: activeCourses.filter((c) => c.kind === "bundle").length,
    students: new Set(entitlements.filter((e) => e.to >= today && activeCourses.some((c) => c.id === e.courseId)).map((e) => e.studentId)).size,
    revenue: activeCourses.reduce((a, c) => a + stats.get(c.id)!.revenue, 0),
  }

  const columns: Column<Course>[] = [
    { id: "thumb", label: "IMG", width: "72px", media: true, cell: (c) => <CourseThumb course={c} className="size-9 sm:size-12" /> },
    { id: "subject", label: "วิชา", width: "170px", min: "84px", grow: 0, sort: "subject", cell: (c) => <FitChips items={c.subjects} label={(x) => tx(x)} render={(x) => <SubjectChip subject={x} />} /> },
    { id: "name", label: "ชื่อคอร์ส", width: "220px", min: "160px", grow: 2, sort: "name", required: true, cell: (c) => (
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="flex items-center gap-1.5"><span className="font-medium">{nm(c.name)}</span>{c.archived && <Pill tone="gray">เก็บเข้าคลัง</Pill>}</span>
        {(() => {
          // a Special Period course runs the period's own dates unless it has its own (owner 2026-12-03: every special period has a start and an end)
          const per = c.periodId ? allPeriods.find((x) => x.id === c.periodId) : undefined
          const from = c.from ?? per?.from, to = c.to ?? per?.to
          return from && <span className="text-xs tabular-nums text-muted-foreground">{fmtDate(from, { year: true })}{to && ` – ${fmtDate(to, { year: true })}`}</span>
        })()}
      </span>
    ) },
    { id: "grades", label: "ระดับชั้น", width: "110px", min: "84px", grow: 0, cell: (c) => <FitChips items={gradeRanges(c.grades)} render={(g) => <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", gradeTone(g))}>{g}</span>} /> },
    { id: "period", label: "ช่วงพิเศษ", width: "130px", grow: 0, align: "center", leftWhenWide: true, sort: "period", cell: (c) => <PeriodCell periodId={c.periodId} /> },
    { id: "kind", label: "ประเภท", width: "100px", min: "56px", grow: 0, align: "center", leftWhenWide: true, sort: "kind", cell: (c) => <CourseKindTag kind={c.kind} /> },
    { id: "package", label: "Package", width: "96px", grow: 0, sort: "package", info: PACKAGE_LEGEND, cell: (c) => <PackageBadge course={c} /> },
    { id: "price", label: "ราคา", width: "110px", grow: 0, sort: "price", align: "right", className: "tabular-nums", cell: (c) => <span className="font-medium" title={c.courseFee > 0 ? `+ Course fee ${fmtMoney(c.courseFee)}` : undefined}>{fmtMoney(c.price)}</span> },
    // owner 2026-10-12: counts centred, start date right-aligned
    { id: "students", label: "นักเรียน", width: "96px", grow: 0, sort: "students", align: "center", className: "tabular-nums", cell: (c) => {
      // owner 2026-10-13: with a Max Student the cell reads enrolled / max (red when full)
      const n = stats.get(c.id)!.students
      if (c.maxStudents) return <span className={cn(n >= c.maxStudents && "font-medium text-danger")} title={n >= c.maxStudents ? "คอร์สเต็ม" : `รับได้อีก ${c.maxStudents - n} คน`}>{n}/{c.maxStudents}</span>
      return n || <span className="text-muted-foreground">—</span>
    } },
    { id: "classes", label: "คลาสที่ผูก", width: "100px", grow: 0, sort: "classes", align: "center", className: "tabular-nums", cell: (c) => stats.get(c.id)!.classes || <span className="text-muted-foreground">—</span> },
    ...(scope.many ? [{ id: "branch", label: "สาขา", width: "72px", grow: 0, cell: (c) => <BranchCode code={scope.code(c.branchId)} /> } as Column<Course>] : []),
  ]

  return (
    <ListPage branch={scope.select} title="คอร์ส" description="คอร์สที่เปิดขาย แพ็กเกจ ราคา และคลาสที่ผูก"
        actions={manage && <Button onClick={() => setPanel(emptyCourse(branch))}><PlusIcon /> สร้างคอร์ส</Button>}
      kpis={<>
        <Kpi icon={BookOpenIcon} label="คอร์สทั้งหมด" value={kpi.total} />
        <Kpi icon={StarIcon} label="Single / Bundle" value={<>{kpi.single} <span className="text-base text-muted-foreground">/</span> {kpi.bundle}</>} sub="คอร์สวิชาเดียว / หลายวิชา" tone="special" />
        <Kpi icon={UsersIcon} label="นักเรียนที่ลงเรียน" value={kpi.students} />
        <Kpi icon={WalletIcon} label="รายได้จากคอร์ส (ชำระแล้ว)" value={kpiMoney(kpi.revenue)} />
      </>}
      search={<SearchBox value={q} onChange={setQ} placeholder="ค้นหาคอร์ส / วิชา / ระดับชั้น" />}
      filters={<>
        <FilterMenu fields={[
          { id: "subject", label: "วิชา", value: subjectF, onChange: setSubjectF, placeholder: "ทุกวิชา", options: subjects.map((x) => ({ value: x, label: x })) },
          { id: "kind", label: "ประเภทคอร์ส", value: kindF, onChange: setKindF, placeholder: "ทุกประเภท", options: [{ value: "single", label: "Single" }, { value: "bundle", label: "Bundle" }] },
          { id: "unit", label: "แพ็กเกจ", value: unitF, onChange: setUnitF, placeholder: "ทุกแพ็กเกจ", options: (["month", "week", "hour", "session"] as PriceUnit[]).map((u) => ({ value: u, label: PACKAGE_LABEL[u] })) },
          { id: "period", label: tx("ช่วง"), value: periodF, onChange: setPeriodF, placeholder: tx("ทุกช่วง"), options: periodOptions },
        ]} />
        {/* owner 2026-10-09: branch chip always last in the row */}
        {(archivedCount > 0 || showArchived) && <ShowChip label="ที่เก็บเข้าคลัง" on={showArchived} count={archivedCount} onChange={setShowArchived} />}
        <ColumnsMenu id="courses" columns={columns} />
      </>}>
      {/* owner 2026-10-12: subject and course name in their own columns, branch as its code only, package as the badge
          (legend on the header ⓘ) · columns arranged per person (DataTable) */}
      <DataTable id="courses" columns={columns} rows={pg.rows} rowKey={(c) => c.id} onRowClick={(c) => setPanel(c.id)}
        rowClassName={(c) => cn(panel === c.id && "bg-primary/5", c.archived && "opacity-50")} sort={sort} onSort={toggle} minWidth={1180} empty="ไม่มีคอร์สตามเงื่อนไข" />
      <Pager {...pg} unit="คอร์ส" />

      <CoursePanel key={typeof panel === "string" ? panel : panel?.id ?? "none"} target={panel} stats={(id) => stats.get(id)} onClose={() => setPanel(null)} />
    </ListPage>
  )
}
