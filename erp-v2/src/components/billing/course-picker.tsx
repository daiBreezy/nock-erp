"use client"

import { useState } from "react"
import { AlertTriangleIcon, BookOpenIcon, CheckIcon, LayersIcon, PlusIcon } from "lucide-react"
import { tagChip } from "@/components/app/tags"
import { GradeChips } from "@/components/app/grade-chips"
import { NativeSelect } from "@/components/app/native-select"
import { PackageBadge } from "@/components/app/package-badge"
import { initial, subjectColor } from "@/components/app/subject-color"
import { CourseDialog, emptyCourse } from "@/components/courses/course-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDate, fmtMoney } from "@/domain/dates"
import { COURSE_FORMAT_LABEL, courseSeats, filterCourses, packageLabel, packKey, priceUnitSuffix, type CourseFilter } from "@/domain/rules/course"
import { can } from "@/domain/rules/permissions"
import { brandPriceUnits, branchLabel } from "@/domain/rules/settings"
import type { Branch, Course, ID } from "@/domain/types"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { SearchBox } from "@/components/app/page-layout"
import { FilterMenu } from "@/components/app/filter-menu"
import { DataTable, type Column } from "@/components/app/data-grid"
import { nm } from "@/lib/i18n"

const PAGE = 24

/**
 * Select Course (Staging "Course selection"): a table (owner 2026-10-13, was cards), multi-select, filters Subject / Course type / Package + search,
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
  const classes = useStore((s) => s.classes)
  const entitlements = useStore((s) => s.entitlements)
  const me = useStore((s) => s.me())
  const [f, setF] = useState<CourseFilter>({ q: "", subject: "", format: "", pack: "" })
  // owner 2026-10-16: every course is there; the grade filter just starts at the student's grade (clear it to see all)
  const [grade, setGrade] = useState(studentGrade && branch.grades.includes(studentGrade) ? studentGrade : "")
  const [picked, setPicked] = useState<ID[]>([])
  const [limit, setLimit] = useState(PAGE)
  const [creating, setCreating] = useState<Course | null>(null)

  const branchCourses = filterCourses(allCourses, branch.id, { q: "", subject: "", format: "", pack: "" }, today)
  const asked = new Set(interestedIds ?? [])
  const list = filterCourses(allCourses, branch.id, f, today).filter((c) => !grade || !c.grades.length || c.grades.includes(grade)).filter((c) => brandPriceUnits(branch.brand).includes(c.unit))
    .map((c, i) => ({ c, i })).sort((a, b) => Number(asked.has(b.c.id)) - Number(asked.has(a.c.id)) || a.i - b.i).map((x) => x.c)
  const packs = [...new Map(branchCourses.map((c) => [packKey(c), packageLabel(c)])).entries()].map(([value, label]) => ({ value, label }))
  const toggle = (id: ID) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  // what a row is right now: already on the invoice / ticked / can't take a new student (a renewing one is fine)
  const state = (c: Course) => {
    const already = onInvoice.includes(c.id)
    const on = already || picked.includes(c.id)
    const seats = courseSeats(c, entitlements, today, studentId)
    return { already, on, seats, blocked: already || (seats.full && !on), gradeOff: !!studentGrade && c.grades.length > 0 && !c.grades.includes(studentGrade) }
  }
  const columns: Column<Course>[] = [
    { id: "pick", label: "", width: "44px", min: "44px", max: "44px", defaultLocked: true, required: true,
      cell: (c) => { const t = state(c); return <span className={cn("grid size-5 place-items-center rounded-md border", t.on ? "border-primary bg-primary text-primary-foreground" : "bg-background")}>{t.on && <CheckIcon className="size-3" />}</span> } },
    { id: "course", label: "คอร์ส", width: "300px", min: "280px", defaultLocked: true, required: true, cell: (c) => {
      const t = state(c)
      return (
        <span className="flex items-center gap-2">
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold", subjectColor(c.subjects[0]).chip)}>{c.kind === "bundle" ? <LayersIcon className="size-3.5" /> : initial(c.subjects[0])}</span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5"><span className="truncate font-medium">{nm(c.name)}</span>
              {asked.has(c.id) && <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-2xs font-medium", tagChip("interest", "catalog"))}><BookOpenIcon className="size-2.5" /> ผู้ปกครองสนใจ</span>}
            </span>
            {t.already ? <span className="block truncate text-xs text-muted-foreground">{forForm ? "เลือกไว้แล้ว" : "อยู่ในใบแล้ว"}</span>
              : t.gradeOff ? <span className="flex items-center gap-1 text-xs text-warning"><AlertTriangleIcon className="size-3" /> อาจไม่ตรงชั้น {studentGrade}</span> : null}
          </span>
        </span>
      )
    } },
    { id: "grades", label: "ชั้น", width: "150px", cell: (c) => <GradeChips grades={c.grades} size="xs" max={3} className="flex-nowrap" /> },
    { id: "type", label: "ประเภท", width: "130px", cell: (c) => <span className="text-xs text-muted-foreground">{c.kind === "bundle" ? "Bundle" : "Single"} · {COURSE_FORMAT_LABEL[c.format]}</span> },
    { id: "package", label: "Package", width: "120px", cell: (c) => <PackageBadge course={c} /> },
    { id: "period", label: "ช่วงเปิดขาย", width: "170px", cell: (c) => <span className="text-xs text-muted-foreground">{c.from || c.to ? `${c.from ? fmtDate(c.from) : "…"} – ${c.to ? fmtDate(c.to) : "…"}` : "เปิดตลอด"}</span> },
    { id: "classes", label: "คลาส", width: "80px", align: "right", cell: (c) => { const n = classes.filter((k) => k.courseId === c.id && k.active).length; return <span className="tabular-nums">{n || <span className="text-muted-foreground">—</span>}</span> } },
    { id: "students", label: "นักเรียน", width: "110px", align: "right", cell: (c) => { const { seats } = state(c); return <span className="tabular-nums">{seats.max === null ? seats.enrolled : <span className={cn(seats.full && "font-medium text-danger")}>{seats.enrolled}/{seats.max}{seats.full && " · เต็ม"}</span>}</span> } },
    { id: "price", label: "ราคา", width: "150px", align: "right", cell: (c) => <span><span className="font-semibold tabular-nums">{fmtMoney(c.price)}</span> <span className="text-xs text-muted-foreground">{priceUnitSuffix(c)}</span></span> },
  ]

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="flex max-h-[92vh] flex-col gap-3 lg:max-w-5xl">
          <DialogHeader>
            <DialogTitle>เลือกคอร์ส {picked.length > 0 && <span className="text-primary">({picked.length})</span>}</DialogTitle>
            <DialogDescription>{forForm ? "เลือกได้หลายคอร์ส · เฉพาะคอร์สของสาขา" : "เลือกได้หลายคอร์สในใบเดียว · เฉพาะคอร์สของสาขา"}{branchLabel(branch)}</DialogDescription>
          </DialogHeader>

          {/* phone (owner 2026-12-17): search + ONE "ตัวกรอง" button (the same FilterMenu as every list page) instead of four stacked dropdowns */}
          <div className="flex items-center gap-2 sm:hidden">
            <div className="min-w-0 flex-1"><SearchBox value={f.q} onChange={(v) => { setF({ ...f, q: v }); setLimit(PAGE) }} placeholder="ค้นหาชื่อคอร์ส / วิชา / ชั้น" block /></div>
            <FilterMenu fields={[
              { id: "grade", label: "ชั้น", value: grade, onChange: (v) => { setGrade(v); setLimit(PAGE) }, placeholder: "ทุกชั้น", options: branch.grades.map((g) => ({ value: g, label: g })) },
              { id: "subject", label: "วิชา", value: f.subject, onChange: (v) => { setF({ ...f, subject: v }); setLimit(PAGE) }, placeholder: "ทุกวิชา", options: branch.subjects.map((x) => ({ value: x, label: x })) },
              { id: "format", label: "ประเภท", value: f.format, onChange: (v) => { setF({ ...f, format: v as CourseFilter["format"] }); setLimit(PAGE) }, placeholder: "เดี่ยว + กลุ่ม", options: [{ value: "group", label: "กลุ่ม" }, { value: "single", label: "เดี่ยว" }] },
              { id: "pack", label: "แพ็กเกจ", value: f.pack, onChange: (v) => { setF({ ...f, pack: v }); setLimit(PAGE) }, placeholder: "ทุกแพ็กเกจ", options: packs },
            ]} />
          </div>
          <div className="grid gap-2 max-sm:hidden sm:grid-cols-[1fr_1fr_1fr_1fr_1.4fr]">
            <NativeSelect value={grade} onChange={(e) => { setGrade(e.target.value); setLimit(PAGE) }} placeholder="ทุกชั้น" options={branch.grades.map((g) => ({ value: g, label: g }))} />
            <NativeSelect value={f.subject} onChange={(e) => { setF({ ...f, subject: e.target.value }); setLimit(PAGE) }} placeholder="ทุกวิชา" options={branch.subjects.map((s) => ({ value: s, label: s }))} />
            <NativeSelect value={f.format} onChange={(e) => { setF({ ...f, format: e.target.value as CourseFilter["format"] }); setLimit(PAGE) }} placeholder="เดี่ยว + กลุ่ม" options={[{ value: "group", label: "กลุ่ม" }, { value: "single", label: "เดี่ยว" }]} />
            <NativeSelect value={f.pack} onChange={(e) => { setF({ ...f, pack: e.target.value }); setLimit(PAGE) }} placeholder="ทุกแพ็กเกจ" options={packs} />
            <SearchBox value={f.q} onChange={(v) => { setF({ ...f, q: v }); setLimit(PAGE) }} placeholder="ค้นหาชื่อคอร์ส / วิชา / ชั้น" block />
          </div>

          {/* owner 2026-10-13: a table, not cards — scan many courses at once. owner 2026-12-17: THE shared DataTable (frameless + edge-to-edge on a phone, pinned first columns) */}
          <DataTable id="course-picker" columns={columns} rows={list.slice(0, limit)} rowKey={(c) => c.id} minWidth={900} maxHeight="52vh"
            onRowClick={(c) => { if (!state(c).blocked) toggle(c.id) }}
            rowClassName={(c) => { const t = state(c); return cn(t.blocked ? "cursor-default opacity-55" : "cursor-pointer", t.on && !t.already && "bg-primary/5") }}
            empty="ไม่พบคอร์สตามตัวกรอง" />
          {list.length > limit && (
            <div className="py-1 text-center">
              <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + PAGE)}>แสดงเพิ่ม ({list.length - limit})</Button>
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

