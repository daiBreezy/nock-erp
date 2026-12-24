"use client"

import { useState } from "react"
import { AlertTriangleIcon, BookOpenIcon, CheckIcon, PlusIcon } from "@/components/icons"
import { tagChip } from "@/components/app/tags"
import { CourseDialog, emptyCourse } from "@/components/courses/course-dialog"
import { useCourseColumns, useCourseStats } from "@/components/courses/course-columns"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { courseSeats, filterCourses } from "@/domain/rules/course"
import { can } from "@/domain/rules/permissions"
import { brandPriceUnits, PACKAGE_LABEL } from "@/domain/rules/settings"
import type { Branch, Course, ID, PriceUnit } from "@/domain/types"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { SearchBox } from "@/components/app/page-layout"
import { FilterMenu } from "@/components/app/filter-menu"
import { DataTable, type Column } from "@/components/app/data-grid"
import { matchesPeriod, usePeriodFilterOptions } from "@/components/app/period-tag"
import { PhoneMoreCtx } from "@/components/app/phone-more"
import { nm } from "@/lib/i18n"

const PAGE = 24

/**
 * Select Course: THE Courses-page table (same columns, same filters — owner 2026-12-23; before that it had its own look-alike), multi-select,
 * "Create new Course". Only the invoice's own branch — Directors see every branch elsewhere, but an invoice sells
 * its own branch's courses (owner 2026-09-30).
 */
export function CoursePicker({ branch, today, studentGrade, studentId, onInvoice, onClose, onConfirm, forForm, interestedIds }: {
  branch: Branch
  today: string
  studentGrade?: string
  /** the invoice's student — a course they already hold doesn't count as a new seat */
  studentId?: ID | null
  /** course ids already on the invoice — shown ticked, can't be picked twice */
  onInvoice: ID[]
  onClose: () => void
  onConfirm: (courses: Course[]) => void
  /** owner 2026-11-19: opened from the Test / Trial form dialog, not an invoice — only the wording changes */
  forForm?: boolean
  /** owner 2026-11-20: courses the parent tapped "interested" on in the catalog — marked in the list and shown first, so the admin sees what they asked about */
  interestedIds?: ID[]
}) {
  const allCourses = useStore((s) => s.courses)
  const entitlements = useStore((s) => s.entitlements)
  const me = useStore((s) => s.me())
  // the same filters as the Courses page: search · subject · course kind · package · special period (+ the grade, which starts at the student's grade)
  const [q, setQ] = useState("")
  const [subjectF, setSubjectF] = useState("")
  const [kindF, setKindF] = useState("")
  const [unitF, setUnitF] = useState("")
  const [periodF, setPeriodF] = useState("")
  // owner 2026-10-16: every course is there; the grade filter just starts at the student's grade (clear it to see all)
  const [grade, setGrade] = useState(studentGrade && branch.grades.includes(studentGrade) ? studentGrade : "")
  const [picked, setPicked] = useState<ID[]>([])
  const [limit, setLimit] = useState(PAGE)
  const [creating, setCreating] = useState<Course | null>(null)

  const asked = new Set(interestedIds ?? [])
  const branchCourses = filterCourses(allCourses, branch.id, { q: "", subject: "", format: "", pack: "" }, today)
  const needle = q.trim().toLowerCase()
  const list = branchCourses
    .filter((c) => !needle || [c.name, ...c.subjects, ...c.grades].some((x) => x.toLowerCase().includes(needle)))
    .filter((c) => !subjectF || c.subjects.includes(subjectF))
    .filter((c) => !kindF || c.kind === kindF)
    .filter((c) => !unitF || c.unit === unitF)
    .filter((c) => matchesPeriod(periodF, c.periodId))
    .filter((c) => !grade || !c.grades.length || c.grades.includes(grade))
    .filter((c) => brandPriceUnits(branch.brand).includes(c.unit))
    .map((c, i) => ({ c, i })).sort((a, b) => Number(asked.has(b.c.id)) - Number(asked.has(a.c.id)) || a.i - b.i).map((x) => x.c)
  const subjects = [...new Set(branchCourses.flatMap((c) => c.subjects))]
  const periodOptions = usePeriodFilterOptions(branchCourses.map((c) => c.periodId))
  const reset = () => setLimit(PAGE)
  const toggle = (id: ID) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  // what a row is right now: already on the invoice / ticked / can't take a new student (a renewing one is fine)
  const state = (c: Course) => {
    const already = onInvoice.includes(c.id)
    const on = already || picked.includes(c.id)
    const seats = courseSeats(c, entitlements, today, studentId)
    return { already, on, seats, blocked: already || (seats.full && !on), gradeOff: !!studentGrade && c.grades.length > 0 && !c.grades.includes(studentGrade) }
  }
  const stats = useCourseStats(today)
  const shared = useCourseColumns(stats)
  const columns: Column<Course>[] = [
    { id: "pick", label: "", width: "44px", min: "44px", max: "44px", defaultLocked: true, required: true,
      cell: (c) => { const t = state(c); return <span className={cn("grid size-5 place-items-center rounded-md border", t.on ? "border-primary bg-primary text-primary-foreground" : "bg-background")}>{t.on && <CheckIcon className="size-3" />}</span> } },
    // the Courses-page columns, the name pinned; under the name the dialog's own notes (parent asked · already there · grade off)
    ...shared.map((col) => col.id !== "name" ? col : {
      ...col, defaultLocked: true, width: "300px", min: "280px",
      cell: (c: Course) => {
        const t = state(c)
        return (
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              {col.cell(c)}
              {asked.has(c.id) && <span className={cn("inline-flex w-fit items-center gap-1 rounded-full px-1.5 py-px text-2xs font-medium", tagChip("interest", "catalog"))}><BookOpenIcon className="size-2.5" /> ผู้ปกครองสนใจ</span>}
              {t.already && <span className="block truncate text-xs text-muted-foreground">{forForm ? "เลือกไว้แล้ว" : "อยู่ในใบแล้ว"}</span>}
            </span>
            {/* owner 2026-12-23: the grade warning is just an icon, after the name, flush right — in a slot that is always there so the names never shift (hover says what it is) */}
            <span className="grid size-5 shrink-0 place-items-center">
              {!t.already && t.gradeOff && (
                <HoverCard>
                  <HoverCardTrigger render={<span className="grid size-5 place-items-center text-warning" aria-label={`อาจไม่ตรงชั้น ${studentGrade}`} />}><AlertTriangleIcon className="size-4" /></HoverCardTrigger>
                  <HoverCardContent side="top" className="w-auto px-2.5 py-1.5 text-xs">อาจไม่ตรงชั้น {studentGrade}</HoverCardContent>
                </HoverCard>
              )}
            </span>
          </span>
        )
      },
    }),
  ]

  return (
    <>
      {/* this dialog sits ON TOP of a list page: without this, its filter menu would join that page's ⋯ sheet (phone) instead of showing its own button */}
      <PhoneMoreCtx.Provider value={null}>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="flex max-h-[92vh] flex-col gap-3 lg:max-w-5xl">
          <DialogHeader>
            <DialogTitle>เลือกคอร์ส {picked.length > 0 && <span className="text-primary">({picked.length})</span>}</DialogTitle>
            <DialogDescription>เลือกได้หลายคอร์ส</DialogDescription>
          </DialogHeader>

          {/* the Courses page's own search + ONE filter menu, on every screen */}
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><SearchBox value={q} onChange={(v) => { setQ(v); reset() }} placeholder="ค้นหาคอร์ส / วิชา / ระดับชั้น" block /></div>
            <FilterMenu fields={[
              { id: "grade", label: "ระดับชั้น", value: grade, onChange: (v) => { setGrade(v); reset() }, placeholder: "ทุกชั้น", options: branch.grades.map((g) => ({ value: g, label: g })) },
              { id: "subject", label: "วิชา", value: subjectF, onChange: (v) => { setSubjectF(v); reset() }, placeholder: "ทุกวิชา", options: subjects.map((x) => ({ value: x, label: x })) },
              { id: "kind", label: "ประเภทคอร์ส", value: kindF, onChange: (v) => { setKindF(v); reset() }, placeholder: "ทุกประเภท", options: [{ value: "single", label: "Single" }, { value: "bundle", label: "Bundle" }] },
              { id: "unit", label: "แพ็กเกจ", value: unitF, onChange: (v) => { setUnitF(v); reset() }, placeholder: "ทุกแพ็กเกจ", options: (["month", "week", "hour", "session"] as PriceUnit[]).map((u) => ({ value: u, label: PACKAGE_LABEL[u] })) },
              { id: "period", label: "ช่วง", value: periodF, onChange: (v) => { setPeriodF(v); reset() }, placeholder: "ทุกช่วง", options: periodOptions },
            ]} />
          </div>

          {/* owner 2026-10-13: a table, not cards — scan many courses at once. owner 2026-12-17: THE shared DataTable (frameless + edge-to-edge on a phone, pinned first columns) */}
          <DataTable id="course-picker-v2" columns={columns} rows={list.slice(0, limit)} rowKey={(c) => c.id} minWidth={1180} maxHeight="52vh"
            onRowClick={(c) => { if (!state(c).blocked) toggle(c.id) }}
            rowClassName={(c) => { const t = state(c); return cn(t.blocked ? "cursor-default opacity-55" : "cursor-pointer", t.on && !t.already && "bg-primary-soft") }}
            empty="ไม่พบคอร์สตามตัวกรอง" />
          {list.length > limit && (
            <div className="py-1 text-center">
              <Button variant="ghost" size="s" onClick={() => setLimit((l) => l + PAGE)}>แสดงเพิ่ม ({list.length - limit})</Button>
            </div>
          )}

          <DialogFooter className="items-center">
            {/* F8 (owner 2026-10-09): a gentle heads-up only — the admin may still pick it */}
            {(() => {
              const off = studentGrade ? picked.map((id) => allCourses.find((c) => c.id === id)).filter((c) => c && c.grades.length > 0 && !c.grades.includes(studentGrade)) : []
              return off.length > 0 && (
                <p className="mr-auto flex items-center gap-1.5 text-xs text-warning">
                  <AlertTriangleIcon className="size-3.5 shrink-0" />
                  {off.length === 1 ? `คอร์ส ${nm(off[0]!.name)}` : `${off.length} คอร์สที่เลือก`} อาจไม่ตรงกับชั้น {studentGrade} ของนักเรียน
                </p>
              )
            })()}
            <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
            {me && can(me, "course.manage") && <Button variant="outline" onClick={() => setCreating(emptyCourse(branch))}><PlusIcon /> สร้างคอร์สใหม่</Button>}
            <Button disabled={!picked.length} onClick={() => onConfirm(picked.map((id) => allCourses.find((c) => c.id === id)!).filter(Boolean))}>
              เพิ่ม {picked.length || ""} คอร์ส
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </PhoneMoreCtx.Provider>
      {creating && (
        <CourseDialog key={creating.id} branch={branch} initial={creating}
          onClose={() => {
            // a course created from here is ticked straight away
            if (useStore.getState().courses.some((c) => c.id === creating.id)) setPicked((p) => [...p, creating.id])
            setCreating(null)
          }} />
      )}
    </>
  )
}

