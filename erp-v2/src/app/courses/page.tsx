"use client"

import { useCourseColumns, useCourseStats } from "@/components/courses/course-columns"
import { tx } from "@/lib/i18n"
import { ListPage, ShowChip, SearchBox } from "@/components/app/page-layout"
import { BranchCode, useBranchScope } from "@/components/app/branch-scope"
import { Pager, usePage, useSort } from "@/components/app/data-table"
import { ColumnsMenu, DataTable, type Column } from "@/components/app/data-grid"
import { useState } from "react"
import { BookOpenIcon, PlusIcon, StarIcon, UsersIcon, WalletIcon } from "@/components/icons"
import { Kpi, kpiMoney } from "@/components/app/kpi"
import { FilterMenu } from "@/components/app/filter-menu"
import { emptyCourse } from "@/components/courses/course-dialog"
import { CoursePanel } from "@/components/courses/course-panel"
import { Button } from "@/components/ui/button"
import { toDateStr } from "@/domain/dates"
import { can } from "@/domain/rules/permissions"
import { PACKAGE_LABEL } from "@/domain/rules/settings"
import { matchesPeriod, usePeriodFilterOptions, usePeriods } from "@/components/app/period-tag"
import type { Course, ID, PriceUnit } from "@/domain/types"
import { useBranch, useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

type SortKey = "subject" | "name" | "kind" | "package" | "price" | "students" | "classes" | "start" | "period"

/** Course page (owner design 2026-09-28): KPIs · search + filters · table with each course's linked classes on expand. */
export default function CoursesPage() {
  const branch = useBranch()
  const me = useStore((s) => s.me())
  const courses = useStore((s) => s.courses)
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

  // per-course stats (shared with the select-course dialog): enrolled = students holding a still-valid package; revenue = paid invoices
  const stats = useCourseStats(today, { revenue: true })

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

  // the SAME columns as the select-course dialog (components/courses/course-columns.tsx); only the branch code is this page's own
  const baseColumns = useCourseColumns(stats)
  const columns: Column<Course>[] = [
    ...baseColumns,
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
        rowClassName={(c) => cn(panel === c.id && "bg-primary-soft", c.archived && "opacity-50")} sort={sort} onSort={toggle} minWidth={1180} empty="ไม่มีคอร์สตามเงื่อนไข" />
      <Pager {...pg} unit="คอร์ส" />

      <CoursePanel key={typeof panel === "string" ? panel : panel?.id ?? "none"} target={panel} stats={(id) => stats.get(id)} onClose={() => setPanel(null)} />
    </ListPage>
  )
}
