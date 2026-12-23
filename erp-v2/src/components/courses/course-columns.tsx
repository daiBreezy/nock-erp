"use client"

import { useMemo } from "react"
import { CourseKindTag } from "@/components/app/course-kind"
import { FitChips } from "@/components/app/chip-overflow"
import { CourseThumb } from "@/components/app/course-thumb"
import { SubjectChip } from "@/components/app/subject-chip"
import { Pill } from "@/components/app/badges"
import { PACKAGE_LEGEND, PackageBadge } from "@/components/app/package-badge"
import { PeriodCell, usePeriods } from "@/components/app/period-tag"
import { gradeTone } from "@/components/app/subject-color"
import type { Column } from "@/components/app/data-grid"
import type { CourseStats } from "@/components/courses/course-panel"
import { fmtDate, fmtMoney } from "@/domain/dates"
import { invoiceTotals } from "@/domain/rules/billing"
import { gradeRanges } from "@/domain/rules/settings"
import type { Course } from "@/domain/types"
import { nm, tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/**
 * The course table, in one place (owner 2026-12-23): the Courses page AND the "select course" dialog show the SAME columns —
 * picture · subject · name (+ period dates) · grades · special period · kind · package · price · students · linked classes.
 * Change a column here and both follow. (The dialog used to carry its own look-alike columns.)
 */

/** per-course numbers: students holding a still-valid package · classes linked · paid revenue (only when asked — it walks every paid invoice) */
export function useCourseStats(today: string, opts?: { revenue?: boolean }): Map<string, CourseStats> {
  const branches = useStore((s) => s.branches)
  const courses = useStore((s) => s.courses)
  const classes = useStore((s) => s.classes)
  const invoices = useStore((s) => s.invoices)
  const holidays = useStore((s) => s.holidays)
  const entitlements = useStore((s) => s.entitlements)
  const withRevenue = !!opts?.revenue
  return useMemo(() => {
    const m = new Map<string, CourseStats>()
    courses.forEach((c) => {
      const students = new Set(entitlements.filter((e) => e.courseId === c.id && e.to >= today).map((e) => e.studentId)).size
      const revenue = !withRevenue ? 0 : invoices
        .filter((i) => i.status === "paid" && i.lines.some((l) => l.courseId === c.id))
        .reduce((a, i) => a + invoiceTotals(i, { branch: branches.find((b) => b.id === i.branchId)!, courses, classes, holidays }).lines
          .filter((l) => l.line.courseId === c.id).reduce((x, l) => x + l.amount + l.courseFee - l.promotion, 0), 0)
      m.set(c.id, { students, revenue, classes: classes.filter((k) => k.courseId === c.id).length })
    })
    return m
  }, [courses, entitlements, invoices, classes, holidays, branches, today, withRevenue])
}

export function useCourseColumns(stats: Map<string, CourseStats>): Column<Course>[] {
  const allPeriods = usePeriods()
  return [
    { id: "thumb", label: "IMG", width: "72px", media: true, cell: (c) => <CourseThumb course={c} className="size-9 sm:size-12" /> },
    { id: "subject", label: "วิชา", width: "170px", min: "84px", grow: 0, sort: "subject", cell: (c) => <FitChips items={c.subjects} label={(x) => tx(x)} render={(x) => <SubjectChip subject={x} />} /> },
    { id: "name", label: "ชื่อคอร์ส", width: "220px", min: "160px", grow: 2, sort: "name", required: true, cell: (c) => (
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="flex min-w-0 items-center gap-1.5"><span className="min-w-0 truncate font-medium">{nm(c.name)}</span>{c.archived && <Pill tone="gray">เก็บเข้าคลัง</Pill>}</span>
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
      const n = stats.get(c.id)?.students ?? 0
      if (c.maxStudents) return <span className={cn(n >= c.maxStudents && "font-medium text-danger")} title={n >= c.maxStudents ? "คอร์สเต็ม" : `รับได้อีก ${c.maxStudents - n} คน`}>{n}/{c.maxStudents}</span>
      return n || <span className="text-muted-foreground">—</span>
    } },
    { id: "classes", label: "คลาสที่ผูก", width: "100px", grow: 0, sort: "classes", align: "center", className: "tabular-nums", cell: (c) => stats.get(c.id)?.classes || <span className="text-muted-foreground">—</span> },
  ]
}
