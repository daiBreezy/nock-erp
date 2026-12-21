"use client"

import { useMemo, useState } from "react"
import { CheckIcon, MessageCircleOffIcon, UserRoundIcon, UsersIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CUSTOMER_KIND_LABEL, customerRows, filterCustomers, type CustomerKind, type CustomerRow, type CustomerSort } from "@/domain/rules/customers"
import type { ID } from "@/domain/types"
import { useBranch, useLeadSets } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { Pill } from "./badges"
import { Pager, usePage } from "./data-table"
import { NativeSelect } from "./native-select"
import { avatarTone, gradeTone, initial } from "./subject-color"
import { SearchBox } from "./page-layout"

/**
 * owner 2026-12-01: the ONE look of a person in a list or a field — avatar (initial, tone by id) · name · family line · grade tag. Used by the picker's rows and by
 * every field that shows the chosen person (the invoice editor's Student), so a chosen student looks exactly like the one in the list.
 */
export function CustomerItem({ id, short, title, sub, noLine, grade, trailing, className }: {
  id: string; short: string; title: string; sub?: string
  /** the family has no LINE linked yet — an icon (hover says so), never a line of text (owner 2026-12-01) */
  noLine?: boolean
  grade?: string; trailing?: React.ReactNode; className?: string
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-3", className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full font-semibold", avatarTone(id))}>{initial(short)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {sub && <span className="flex items-center gap-1 truncate text-xs text-muted-foreground"><UsersIcon className="size-3 shrink-0" /><span className="truncate">{sub}</span></span>}
      </span>
      {noLine && (
        <HoverCard>
          <HoverCardTrigger render={<span role="img" aria-label="ยังไม่ผูก LINE" className="inline-grid size-6 shrink-0 place-items-center rounded-full text-warning-ink" />}><MessageCircleOffIcon className="size-4" /></HoverCardTrigger>
          <HoverCardContent side="top" className="w-auto px-3 py-2 text-xs">ยังไม่ผูก LINE</HoverCardContent>
        </HoverCard>
      )}
      {grade && <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", gradeTone(grade))}>{grade}</span>}
      {trailing}
    </span>
  )
}

/**
 * "Select Customer" (owner design): search + type/grade filter chips + sort + paged radio list + Confirm.
 * Only one page of rows is rendered, so it stays usable with 100,000 records.
 */
export function CustomerPicker({
  kinds, title = "เลือกลูกค้า", onConfirm, onClose, initialKinds, excludeIds, customersOnly = true,
}: {
  kinds: CustomerKind[]
  title?: string
  initialKinds?: CustomerKind[]
  excludeIds?: ID[]
  /** owner 2026-11-26: a student / family that is still a Lead is not listed as a Customer (the Lead row stands for it). Billing turns this off: a Lead's child can be invoiced. */
  customersOnly?: boolean
  onConfirm: (row: CustomerRow) => void
  onClose: () => void
}) {
  const branch = useBranch()
  const students = useStore((s) => s.students)
  const families = useStore((s) => s.families)
  const leads = useStore((s) => s.leads)
  const leadSet = useLeadSets()
  const [q, setQ] = useState("")
  const [on, setOn] = useState<CustomerKind[]>(initialKinds ?? kinds)
  const [grade, setGrade] = useState("")
  const [sort, setSort] = useState<CustomerSort>("name")
  const [picked, setPicked] = useState<CustomerRow | null>(null)

  const all = useMemo(() => {
    const rows = customerRows({ students: students.filter((s) => s.branchId === branch.id), families, leads: leads.filter((l) => l.branchId === branch.id) }, kinds)
    const visible = customersOnly ? rows.filter((r) => !(r.kind === "student" && leadSet.studentIds.has(r.id)) && !(r.kind === "family" && leadSet.familyIds.has(r.id))) : rows
    return excludeIds?.length ? visible.filter((r) => !excludeIds.includes(r.id)) : visible
  }, [students, families, leads, branch.id, kinds, excludeIds, customersOnly, leadSet])
  const rows = useMemo(() => filterCustomers(all, { q, kinds: on, grade, sort, gradeOrder: branch.grades }), [all, q, on, grade, sort, branch.grades])
  const page = usePage(rows, 30)
  const filtered = q || grade || on.length !== kinds.length

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 lg:max-w-lg">
        <DialogHeader className="flex-row items-center gap-2 border-b pb-3">
          <UserRoundIcon className="size-5" />
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <SearchBox value={q} onChange={(v) => { setQ(v); page.setPage(0) }} placeholder="ค้นหาชื่อ / ชื่อเล่น / ครอบครัว / เบอร์" block autoFocus />
        <div className="flex items-center gap-1.5 sm:flex-wrap">
          {kinds.length > 1 && (
            <NativeSelect className="h-8 min-w-0 flex-1 sm:w-32 sm:flex-none" value={on.length === kinds.length ? "" : on[0]} onChange={(e) => { setOn(e.target.value ? [e.target.value as CustomerKind] : kinds); page.setPage(0) }} placeholder="ทุกประเภท"
              options={kinds.map((k) => ({ value: k, label: CUSTOMER_KIND_LABEL[k] }))} />
          )}
          <NativeSelect className="h-8 min-w-0 flex-1 sm:w-28 sm:flex-none" value={grade} onChange={(e) => { setGrade(e.target.value); page.setPage(0) }} placeholder="ทุกชั้น" options={branch.grades.map((g) => ({ value: g, label: g }))} />
          <NativeSelect className="h-8 min-w-0 flex-1 sm:w-32 sm:flex-none" value={sort} onChange={(e) => setSort(e.target.value as CustomerSort)} options={[{ value: "name", label: "เรียงตามชื่อ" }, { value: "grade", label: "เรียงตามชั้น" }, { value: "recent", label: "เพิ่มล่าสุด" }]} />
          {filtered && <Button variant="link" size="inline" type="button" className="ml-auto text-sm text-primary" onClick={() => { setQ(""); setGrade(""); setOn(kinds); page.setPage(0) }}>ล้างทั้งหมด</Button>}
        </div>
        <ul className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
          {page.rows.map((r) => {
            const sel = picked?.kind === r.kind && picked.id === r.id
            return (
              <li key={`${r.kind}-${r.id}`}>
                <Button variant="row" size="inline" type="button" aria-pressed={sel} onClick={() => setPicked(r)} onDoubleClick={() => onConfirm(r)}
                  className="flex w-full items-center gap-3 rounded-2xl p-2.5 transition-colors">
                  <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", sel ? "border-primary" : "border-muted-foreground/50")}>{sel && <span className="size-2.5 rounded-full bg-primary" />}</span>
                  <CustomerItem className="flex-1" id={r.id} short={r.short} title={r.title} sub={r.sub} grade={kinds.length > 1 || !r.grade ? undefined : r.grade}
                    trailing={<>
                      {kinds.length > 1 && <Pill tone={r.kind === "lead" ? "amber" : r.kind === "family" ? "blue" : "gray"}>{CUSTOMER_KIND_LABEL[r.kind]}</Pill>}
                      {kinds.length > 1 && r.grade && <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", gradeTone(r.grade))}>{r.grade}</span>}
                    </>} />
                </Button>
              </li>
            )
          })}
          {rows.length === 0 && <li className="p-8 text-center text-sm text-muted-foreground">ไม่พบ — ลองคำค้นอื่นหรือล้างตัวกรอง</li>}
        </ul>
        <Pager {...page} unit="รายชื่อ" />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button disabled={!picked} onClick={() => picked && onConfirm(picked)}><CheckIcon /> ยืนยัน</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
