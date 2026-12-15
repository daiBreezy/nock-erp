"use client"

import { idChip } from "@/components/app/tags"
import { ListBar, Page as PageShell, PageHeader, KpiRow, ShowMenu, FilterMenu, Segmented, SearchBox } from "@/components/app/page-layout"
import { MenuSheet, SheetAction } from "@/components/app/menu-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Kpi, kpiMoney } from "@/components/app/kpi"
import { usePeriod } from "@/components/app/period-control"
import { InfoTip } from "@/components/app/info-tip"
import { BranchCode, useBranchScope } from "@/components/app/branch-scope"
import { SalesTaxDialog } from "@/components/billing/sales-tax-dialog"
import { AmountCell, FACET_ICON, ItemCell } from "@/components/billing/invoice-facts-ui"
import { combineFacts, FACET_LABEL, invoiceFacts, ITEM_FACETS, itemTitle, matchesFacets, MONEY_FACETS, type Facet } from "@/domain/rules/invoice-facts"
import { PrintDocument } from "@/components/billing/print-document"
import { FamilyInvoiceDialog } from "@/components/billing/family-invoice-dialog"
import { RenewalDraftsDialog } from "@/components/billing/renewal-drafts-dialog"
import { CreditCardIcon } from "lucide-react"
import { CreditOwedDialog, useCreditOwed } from "@/components/billing/credit-owed"
import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import { AlertTriangleIcon, BadgeCheckIcon, ChevronDownIcon, CopyPlusIcon, FileSpreadsheetIcon, Link2Icon, UsersRoundIcon, FileClockIcon, HourglassIcon, PlusIcon, WalletIcon } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Pill } from "@/components/app/badges"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { invoiceTone } from "@/components/billing/status"
import { InvoiceStepper } from "@/components/billing/invoice-stepper"
import { combineSteps, invoiceSteps } from "@/domain/rules/invoice-steps"
import { Button } from "@/components/ui/button"
import { fmtDate, toDateStr } from "@/domain/dates"
import * as Bill from "@/domain/rules/billing"
import * as Bank from "@/domain/rules/bank-accounts"
import { can } from "@/domain/rules/permissions"
import { useBranch, useNow, useQueryState } from "@/lib/hooks"
import { FrontTrunc, GradeCell, gradeCompare, Pager, usePage, useSort } from "@/components/app/data-table"
import { ColumnsMenu, DataTable, type Column } from "@/components/app/data-grid"
import { gradeTone } from "@/components/app/subject-color"
import { invoiceOverdue, paymentUnconfirmed } from "@/domain/rules/reports"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { report } from "@/lib/feedback"
import type { Invoice, Student } from "@/domain/types"
import { nm } from "@/lib/i18n"

type BillSort = "number" | "created" | "due" | "student" | "grade" | "total" | "status"
type DateBasis = "created" | "paid"
type Filter = "all" | "pending" | "draft" | "pending_approval" | "awaiting_payment" | "to_confirm" | "paid" | "void"

export default function Page() {
  return (
    <Suspense>
      <BillingPage />
    </Suspense>
  )
}

function BillingPage() {
  const params = useSearchParams()
  const branch = useBranch()
  const me = useStore((s) => s.me())
  const invoices = useStore((s) => s.invoices)
  const students = useStore((s) => s.students)
  const courses = useStore((s) => s.courses)
  const classes = useStore((s) => s.classes)
  const holidays = useStore((s) => s.holidays)
  const creditNotes = useStore((s) => s.creditNotes)
  const sessionCredits = useStore((s) => s.sessionCredits)
  // owner 2026-10-06: sync to the URL (?filter=) so a reload or shared link keeps it — the ?open=/?new=/?renew=/?slip= deep-links above are untouched
  const [filter, setFilter] = useQueryState<Filter>("filter", "all")
  // owner 2026-11-30: filter by what an invoice contains / what lowered it (bus · book · exam · special period · discount · concession · credit) — any of the picked; in the URL (?facets=bus,book)
  const [facetQ, setFacetQ] = useQueryState<string>("facets", "")
  const ALL_FACETS: Facet[] = [...ITEM_FACETS, ...MONEY_FACETS]
  const picked = facetQ.split(",").filter((x): x is Facet => (ALL_FACETS as string[]).includes(x))
  const setPicked = (l: Facet[]) => setFacetQ(l.join(","))
  const togglePick = (f: Facet) => setPicked(picked.includes(f) ? picked.filter((x) => x !== f) : [...picked, f])
  const [taxOpen, setTaxOpen] = useState(false)
  // owner 2026-11-15: date range like Sessions / Attendance / Summaries (usePeriod) — by day created, or by day the money arrived
  const period = usePeriod("month")
  const [basis, setBasis] = useQueryState<DateBasis>("by", "created")
  const [showVoid, setShowVoid] = useQueryState<"0" | "1">("void", "0")
  const [showDone, setShowDone] = useQueryState<"0" | "1">("done", "1")
  const [q, setQ] = useState("")
  const [renewing, setRenewing] = useState(false)
  const [familyOpen, setFamilyOpen] = useState(false)
  // Credit Course › "ออกใบ": a new invoice for that student
  const [creditStudent, setCreditStudent] = useState<string | undefined>()
  // ?new=<studentId> opens the panel on a new invoice pre-filled (from the student panel)
  const [openId, setOpenId] = useState<string | null>(() => params.get("open") ?? (params.get("new") ? "new" : null))
  const presetStudent = params.get("new") ?? undefined
  const renewFrom = params.get("renew") ?? undefined
  const slipFromChat = params.get("slip") ?? undefined

  const { sort, toggle } = useSort<BillSort>("created", true)
  const byGrade = gradeCompare(branch.grades)
  // owner 2026-10-09: Director / Area Manager can list several branches at once — totals use each invoice's own branch
  const phone = useIsPhone()
  const scope = useBranchScope()
  const [creditList, setCreditList] = useState(false)
  const creditOwed = useCreditOwed(scope.ids)
  const allBranches = useStore((s) => s.branches)
  const now = useNow()
  const rows = invoices
    .filter((i) => scope.ids.includes(i.branchId))
    .map((i) => {
      const total = Bill.invoiceTotals(i, { branch: allBranches.find((b) => b.id === i.branchId) ?? branch, courses, classes, holidays }).total
      const paid = i.payments.reduce((a, p) => a + p.amount, 0)
      const facts = invoiceFacts(i, { branch: allBranches.find((b) => b.id === i.branchId) ?? branch, courses, classes, holidays, creditNotes, sessionCredits })
      return { inv: i, total, paid, facts, toConfirm: i.payments.some((p) => !p.confirmedBy), student: students.find((s) => s.id === i.studentId) }
    })

  // BL-10: every card says exactly what it counts
  const payDay = (p: Invoice["payments"][number]) => p.paidOn ?? p.recordedAt.slice(0, 10)
  const inPeriod = (d: string) => d >= period.from && d <= period.to
  const cards = [
    { key: "pending_approval" as Filter, icon: FileClockIcon, tone: "amber" as const, label: "รออนุมัติ", value: rows.filter((r) => r.inv.status === "pending_approval").length, unit: "ใบ" },
    { key: "awaiting_payment" as Filter, icon: HourglassIcon, tone: "sky" as const, label: "รอชำระ", value: kpiMoney(rows.filter((r) => ["approved", "sent"].includes(r.inv.status)).reduce((a, r) => a + r.total - r.paid, 0)), unit: "" },
    { key: "to_confirm" as Filter, icon: WalletIcon, tone: "special" as const, label: "รอยืนยันยอดเงิน", value: rows.filter((r) => r.toConfirm).length, unit: "รายการ" },
    { key: "paid" as Filter, icon: BadgeCheckIcon, tone: "emerald" as const, label: period.mode === "month" ? "รับเงินแล้วเดือนนี้" : "รับเงินแล้วในช่วงนี้", value: kpiMoney(rows.flatMap((r) => r.inv.payments).filter((p) => p.confirmedBy && inPeriod(payDay(p))).reduce((a, p) => a + p.amount, 0)), unit: "" },
  ]

  const voidCount = rows.filter((r) => r.inv.status === "void").length
  const doneCount = rows.filter((r) => r.inv.status === "paid").length
  /** still needs someone to act: not yet PDF / approved / paid, or money in but not confirmed */
  const isPending = (r: (typeof rows)[number]) => ["draft", "pending_approval", "approved", "sent"].includes(r.inv.status) || r.toConfirm
  const pendingCount = rows.filter(isPending).length
  const visible = rows
    // owner 2026-10-07: Done (paid) and Void are show / hide toggles — picking that status on a card always shows it
    .filter((r) => showVoid === "1" || filter === "void" || r.inv.status !== "void")
    .filter((r) => showDone === "1" || filter === "paid" || r.inv.status !== "paid" || r.toConfirm)
    // the date range narrows the history views (All / Paid / Void); Pending and the "needs action" cards always show everything open
    // owner 2026-12-01: All must never hide what Pending shows — an open invoice made last month stays in All too (it was "Pending 4, All empty" on the 1st of a month)
    .filter((r) => !["all", "paid", "void"].includes(filter) || (filter === "all" && isPending(r)) || (basis === "paid" ? r.inv.payments.some((p) => inPeriod(payDay(p))) : inPeriod(r.inv.createdAt.slice(0, 10))))
    .filter((r) => {
      if (filter === "all") return true
      if (filter === "pending") return isPending(r)
      if (filter === "awaiting_payment") return ["approved", "sent"].includes(r.inv.status)
      if (filter === "to_confirm") return r.toConfirm
      return r.inv.status === filter
    })
    .filter((r) => matchesFacets(r.facts, picked))
    .filter((r) => !q || `${r.inv.number} ${r.student?.nickname} ${r.student?.name}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      const k = sort.key
      const v = k === "number" ? (a.inv.number ?? "").localeCompare(b.inv.number ?? "")
        : k === "student" ? (a.student?.nickname ?? "").localeCompare(b.student?.nickname ?? "", "th")
          : k === "grade" ? byGrade(a.student?.grade ?? "", b.student?.grade ?? "")
            : k === "due" ? Bill.dueDateOf(a.inv).date.localeCompare(Bill.dueDateOf(b.inv).date)
            : k === "total" ? a.total - b.total
              : k === "status" ? Bill.INVOICE_STATUS_LABEL[a.inv.status].localeCompare(Bill.INVOICE_STATUS_LABEL[b.inv.status], "th")
                : a.inv.createdAt.localeCompare(b.inv.createdAt)
      return sort.desc ? -v : v
    })
  // family sets (owner 2026-11-05): linked invoices are ONE row (expand to see each child's invoice)
  type BaseRow = (typeof visible)[number]
  type Row = BaseRow & { group?: BaseRow[]; member?: boolean; lastMember?: boolean }
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const display: Row[] = (() => {
    const out: Row[] = []
    const done = new Set<string>()
    for (const r of visible) {
      const b = r.inv.bundleId
      const mates = b ? visible.filter((x) => x.inv.bundleId === b) : []
      if (!b || mates.length < 2) { out.push(r); continue }
      if (done.has(b)) continue
      done.add(b)
      out.push({ ...r, group: mates })
      if (openGroups.includes(b)) mates.forEach((m, i) => out.push({ ...m, member: true, lastMember: i === mates.length - 1 }))
    }
    return out
  })()
  const pg = usePage(display)
  // invoices linked to be sent together (owner 2026-11-05): same colour chip on every row of a bundle, hover = who
  const bundles = new Map<string, Invoice[]>()
  invoices.filter((i) => i.bundleId && i.status !== "void").forEach((i) => bundles.set(i.bundleId!, [...(bundles.get(i.bundleId!) ?? []), i]))
  const STATUS_ORDER: Invoice["status"][] = ["draft", "pending_approval", "approved", "sent", "paid", "void"]
  const courseNames = (i: Invoice) => i.lines.map((l) => courses.find((c) => c.id === l.courseId)?.name).filter((n): n is string => !!n)
  const titleOf = (r: BaseRow) => itemTitle(r.inv, courseNames(r.inv), r.facts)
  const columns: Column<Row>[] = [
    // owner 2026-11-05: the invoice itself at the very front of every row (a set shows a dropdown tile of the SAME size;
    // opening it lists every child's invoice, each with its own thumbnail)
    { id: "thumb", label: "", width: "64px", required: true, defaultLocked: true, cell: ({ inv, group }) => (group ? (
      <Button type="button" variant="outline" size="icon" aria-label="ดูใบของแต่ละคน" aria-expanded={openGroups.includes(inv.bundleId!)} className="rounded-full" style={{ width: THUMB, height: THUMB }}
        onClick={(e) => { e.stopPropagation(); setOpenGroups((g) => (g.includes(inv.bundleId!) ? g.filter((x) => x !== inv.bundleId) : [...g, inv.bundleId!])) }}>
        <ChevronDownIcon className={cn("size-5 transition-transform", openGroups.includes(inv.bundleId!) && "rotate-180")} />
      </Button>
    ) : inv.status === "draft" && inv.pdf !== "ready" ? <AddPdfTile inv={inv} /> : <InvThumb id={inv.id} />) },
    { id: "number", label: "เลขที่", width: "1%", fitCells: true, sort: "number", required: true, defaultLocked: true, className: "text-sm tabular-nums text-foreground/70", cell: ({ inv, group, member }) => {
      // owner 2026-12-01: the list shows the SHORT number (day + running; a set lists its members) — hover = every full number
      const all = (group ? group.map((g) => g.inv.number) : [inv.number]).filter((n): n is string => !!n)
      return (
      <span className="flex items-center gap-1">
        <span className="min-w-0 flex-1">{all.length === 0 ? <span className="text-muted-foreground">—</span> : all.length === 1 ? <FrontTrunc variants={Bill.numberVariants(all[0])} initial={2} /> : (
          <HoverCard>
            <HoverCardTrigger render={<span className="block cursor-default truncate" />}>{Bill.shortNumbers(all)}</HoverCardTrigger>
            <HoverCardContent className="w-auto px-3 py-2 text-xs tabular-nums">{all.map((n) => <span key={n} className="block">{n}</span>)}</HoverCardContent>
          </HoverCard>
        )}</span>
        {group ? (all.length === 0 && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-2xs font-semibold text-primary">{group.length}</span>)
          : !member && inv.bundleId && bundles.get(inv.bundleId) && <BundleChip inv={inv} members={bundles.get(inv.bundleId)!} students={students} />}
      </span>
      )
    } },
    { id: "created", label: "สร้างเมื่อ", width: "96px", defaultHidden: true, sort: "created", className: "text-muted-foreground tabular-nums", cell: ({ inv }) => fmtDate(inv.createdAt.slice(0, 10)) },
    { id: "student", label: "นักเรียน", width: "120px", sort: "student", cell: ({ student, group }) => (group ? group.map((g) => g.student?.nickname).filter(Boolean).join(", ") : student?.nickname ?? "—") },
    // owner 2026-10-15: every list shows which branch each row comes from
    ...(scope.many ? [{ id: "branch", label: "สาขา", width: "72px", cell: ({ inv }) => <BranchCode code={scope.code(inv.branchId)} /> } as Column<Row>] : []),
    { id: "grade", label: "ชั้น", width: "76px", sort: "grade", cell: ({ student, group }) => !group && student && <GradeCell grade={student.grade} tone={gradeTone(student.grade)} /> },
    // owner 2026-11-30: two lines — the title on top, small icons below (bus · book · exam · special period); hover = detail, click = filter
    { id: "lines", label: "รายการ", width: "340px", className: "text-muted-foreground", cell: (r) => <ItemCell title={r.group ? r.group.map(titleOf).join(" · ") : titleOf(r)} facts={r.group ? combineFacts(r.group.map((g) => g.facts)) : r.facts} picked={picked} onPick={togglePick} /> },
    // owner 2026-12-01: the pay-by date (grey, like "สร้างเมื่อ"); a SENT invoice under 7 days away adds a small countdown line — yellow, and red under 3 days / overdue. A set shows its soonest date
    { id: "due", label: "Due", width: "1%", fitCells: true, sort: "due", className: "tabular-nums", cell: ({ inv, group }) => {
      const list = (group ? group.map((g) => g.inv) : [inv]).filter((i) => i.status !== "void")
      if (!list.length) return <span className="text-muted-foreground">—</span>
      const soonest = (xs: Invoice[]) => xs.map((i) => Bill.dueDateOf(i).date).sort()[0]
      const sent = list.filter(Bill.isFollowed)
      const cd = sent.length ? Bill.dueCountdown(Bill.daysToDue(soonest(sent), toDateStr(now))) : null
      return (
        <span className="block leading-tight">
          <span className="text-muted-foreground">{fmtDate(soonest(list))}</span>
          {cd && <span className={cn("block text-2xs", cd.tone === "red" ? "text-danger" : "text-warning-ink")}>{cd.text}</span>}
        </span>
      )
    } },
    // owner 2026-11-30: what the parent pays on top; when something lowered it the full price is struck through below, with the icons of what lowered it (discount · concession · credit)
    { id: "total", label: "ยอด", width: "92px", sort: "total", align: "right", className: "font-medium tabular-nums", cell: (r) => <AmountCell facts={r.group ? combineFacts(r.group.map((g) => g.facts)) : r.facts} /> },
    // owner 2026-12-01: อนุมัติ → ส่ง → ชำระ → ใบเสร็จ as four joined icons (a set shows its slowest member per step)
    { id: "steps", label: "ขั้นตอน", width: "132px", cell: ({ inv, group }) => <InvoiceStepper steps={group ? combineSteps(group.map((g) => invoiceSteps(g.inv))) : invoiceSteps(inv)} /> },
    // owner 2026-10-07: the old "การส่ง / เงิน" column folded in — a small icon after the status, hover = what's wrong
    { id: "status", label: "สถานะ", width: "112px", sort: "status", align: "right", cell: ({ inv: own, toConfirm, group }) => {
      // a set shows its least-advanced member's status (+ how many are at it)
      const inv = group ? group.map((g) => g.inv).sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))[0] : own
      const same = group ? group.filter((g) => g.inv.status === inv.status).length : 0
      // owner 2026-11-05: no icons around the status — a problem is the pill's own text (and colour), hover explains it.
      // Delivery / confirm problems only matter until the invoice is paid.
      const open = inv.status !== "paid" && inv.status !== "void"
      const issue = !open ? null
        : toConfirm ? { text: "รอยืนยันเงิน", tone: "special" as const, why: "บันทึกรับเงินแล้ว รออีกคนตรวจยืนยัน" }
          : inv.delivery === "failed" ? { text: "ส่ง LINE ไม่สำเร็จ", tone: "amber" as const, why: "เช่น ผู้ปกครอง block OA" } : null
      const label = inv.pdf === "generating" ? "กำลังสร้าง PDF" : inv.pdf === "failed" ? "PDF ไม่สำเร็จ" : Bill.invoiceStatusLabel(inv)
      const pill = <Pill tone={issue?.tone ?? invoiceTone(inv)}>{issue ? issue.text : label}{group && same < group.length ? ` ${same}/${group.length}` : ""}</Pill>
      return (
        <span className="flex items-center justify-end">
          {issue ? (
            <HoverCard>
              <HoverCardTrigger render={<span className="cursor-default" />}>{pill}</HoverCardTrigger>
              <HoverCardContent>{label} · {issue.why}</HoverCardContent>
            </HoverCard>
          ) : pill}
        </span>
      )
    } },
  ]

  return (
    <PageShell>
      <PageHeader title="ใบแจ้งหนี้ & รับเงิน" description="ออกใบแจ้งหนี้ อนุมัติ ส่งผู้ปกครอง รับเงิน และยืนยันยอด"
        actions={<>
          {scope.select}
          {/* owner 2026-11-13: the four header buttons folded into one dropdown button */}
          {(can(me, "billing.manage") || can(me, "billing.view")) && (phone ? (
            // phone: the same actions as a bottom sheet — whole-row 48px taps
            <MenuSheet title="สร้าง / รายงาน" trigger={(T) => <T render={<Button />}><PlusIcon /> สร้าง / รายงาน <ChevronDownIcon /></T>}>
              {can(me, "billing.manage") && <SheetAction icon={PlusIcon} onClick={() => setOpenId("new")}>สร้างใบแจ้งหนี้</SheetAction>}
              {can(me, "billing.manage") && <SheetAction icon={UsersRoundIcon} onClick={() => setFamilyOpen(true)}>สร้างทั้งครอบครัว</SheetAction>}
              {can(me, "billing.manage") && <SheetAction icon={CopyPlusIcon} onClick={() => setRenewing(true)}>ต่ออายุหลายคน</SheetAction>}
              {creditOwed.length > 0 && <SheetAction icon={CreditCardIcon} onClick={() => setCreditList(true)}>Credit Course ที่ค้าง ({new Set(creditOwed.map((x) => x.studentId)).size})</SheetAction>}
              {can(me, "billing.view") && <SheetAction icon={FileSpreadsheetIcon} onClick={() => setTaxOpen(true)}>รายงานภาษีขาย</SheetAction>}
            </MenuSheet>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button />}><PlusIcon /> สร้าง / รายงาน <ChevronDownIcon /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-52">
                {can(me, "billing.manage") && <DropdownMenuItem onClick={() => setOpenId("new")}><PlusIcon /> สร้างใบแจ้งหนี้</DropdownMenuItem>}
                {can(me, "billing.manage") && <DropdownMenuItem onClick={() => setFamilyOpen(true)}><UsersRoundIcon /> สร้างทั้งครอบครัว</DropdownMenuItem>}
                {can(me, "billing.manage") && <DropdownMenuItem onClick={() => setRenewing(true)}><CopyPlusIcon /> ต่ออายุหลายคน</DropdownMenuItem>}
                {creditOwed.length > 0 && <DropdownMenuItem onClick={() => setCreditList(true)}><CreditCardIcon /> Credit Course ที่ค้าง ({new Set(creditOwed.map((x) => x.studentId)).size})</DropdownMenuItem>}
                {can(me, "billing.view") && <DropdownMenuItem onClick={() => setTaxOpen(true)}><FileSpreadsheetIcon /> รายงานภาษีขาย</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          ))}
        </>} />
      {/* owner 2026-11-24: a branch with no bank account (Global deleted it, none sent yet) cannot create / issue / send invoices */}
      {Bank.billingBlockReason(branch) && (
        <p className="flex items-start gap-2 rounded-2xl bg-danger-soft/50 px-3 py-2 text-sm text-danger-ink"><AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />{Bank.billingBlockReason(branch)}</p>
      )}
      <KpiRow>
        {cards.map((c) => (
          <Kpi key={c.key} icon={c.icon} tone={c.tone} label={c.label} value={<>{c.value} {c.unit && <span className="text-xs font-normal text-muted-foreground">{c.unit}</span>}</>}
            onClick={() => setFilter(filter === c.key ? "all" : c.key)} active={filter === c.key} />
        ))}
      </KpiRow>

      {/* owner 2026-11-15: All / Pending sit before Search (status slot, like Summaries); "by day created / paid" is folded into the แสดง menu */}
      <ListBar period={<>{period.control}<InfoTip text="ช่วงวันที่กรองตามวันที่สร้างใบ หรือวันที่เงินเข้า (เลือกในเมนู แสดง) · ใช้กับมุมมอง All / Done / Void — Pending และการ์ดที่รอดำเนินการแสดงทุกใบที่ค้างเสมอ ไม่ว่าสร้างเมื่อไหร่" className="max-sm:hidden" /></>} search={<SearchBox value={q} onChange={setQ} placeholder="ค้นหาเลขที่ / ชื่อนักเรียน" />}
        status={<Segmented label="สถานะ" value={filter} onChange={(v) => setFilter(v)}
          options={[{ value: "all" as Filter, label: "All" }, { value: "pending" as Filter, label: <>Pending{pendingCount > 0 && <span className="rounded-full bg-warning-soft px-1.5 text-xs text-warning-ink tabular-nums">{pendingCount}</span>}</> }]} />}>
        <FilterMenu label="รายการในใบ" onClear={() => setPicked([])}
          groups={[
            { label: "ของที่ซื้อ", items: ITEM_FACETS.map((f) => ({ key: f, label: FACET_LABEL[f], icon: FACET_ICON[f], on: picked.includes(f), count: rows.filter((r) => r.facts.facets.includes(f)).length, onChange: () => togglePick(f) })) },
            { label: "การลดยอด", items: MONEY_FACETS.map((f) => ({ key: f, label: FACET_LABEL[f], icon: FACET_ICON[f], on: picked.includes(f), count: rows.filter((r) => r.facts.facets.includes(f)).length, onChange: () => togglePick(f) })) },
          ]} />
        <ShowMenu label="แสดง"
          pick={{ label: "ช่วงวันที่ตาม", value: basis, onChange: (v) => setBasis(v as DateBasis), options: [{ value: "created", label: "วันที่สร้าง" }, { value: "paid", label: "วันรับเงิน" }] }}
          items={[
            { key: "done", label: "Done", on: showDone === "1", count: doneCount, onChange: (v) => setShowDone(v ? "1" : "0") },
            { key: "void", label: "Void", on: showVoid === "1", count: voidCount, onChange: (v) => setShowVoid(v ? "1" : "0") },
          ]} />
        <ColumnsMenu id="billing-v2" columns={columns} />
      </ListBar>

      {/* owner 2026-10-07: a real table — number, date, student, grade, amounts and status each in their own column;
          scrolls inside the card on phones (BL-23) · owner 2026-10-12: columns arranged per person (DataTable) */}
      <DataTable id="billing-v2" columns={columns} rows={pg.rows} rowKey={(r) => `${r.member ? "m:" : r.group ? "g:" : ""}${r.inv.id}`} rowClassName={(r) => (r.member ? cn("bg-muted/40", r.lastMember && "[&>td]:border-b-2 [&>td]:border-b-primary/40") : r.group ? cn("bg-primary/[0.03]", openGroups.includes(r.inv.bundleId!) && "[&>td]:border-t-2 [&>td]:border-t-primary/40") : undefined)} onRowClick={(r) => setOpenId(r.inv.id)}
        rowProps={({ inv }) => ({ "data-focus": [Bill.canApprove(inv, me).ok && "invoice_approve", invoiceOverdue(inv, now) && "unpaid", paymentUnconfirmed(inv, now) && "unconfirmed"].filter(Boolean).join(" ") || undefined })}
        sort={sort} onSort={toggle} minWidth={1080} empty="ไม่มีใบแจ้งหนี้ในหมวดนี้" />
      <Pager {...pg} unit="ใบ" />

      <SalesTaxDialog open={taxOpen} onOpenChange={setTaxOpen} onOpenInvoice={(id) => { setTaxOpen(false); setOpenId(id) }} />
      {familyOpen && <FamilyInvoiceDialog onClose={() => setFamilyOpen(false)} onCreated={(id) => setOpenId(id)} />}
      {renewing && <RenewalDraftsDialog branchIds={scope.ids} onClose={() => setRenewing(false)} />}
      {creditList && <CreditOwedDialog branchIds={scope.ids} onClose={() => setCreditList(false)} onInvoice={(sid, invId) => { setCreditList(false); if (invId) { setOpenId(invId); return } setCreditStudent(sid); setOpenId("new") }} />}
      <InvoiceSheet id={openId} slipMediaId={openId === params.get("open") ? slipFromChat : undefined} defaultStudentId={creditStudent ?? presetStudent} renewEntitlementId={renewFrom} onClose={() => { setOpenId(null); setCreditStudent(undefined) }} />
    </PageShell>
  )
}


// 1:1 — the thumbnail (top of the page) and the set's dropdown button share one size
const THUMB = 40

/** a Draft not created yet: an "add" tile of the same size — click creates the invoice (pending approval, no number yet) */
function AddPdfTile({ inv }: { inv: Invoice }) {
  const create = useStore((s) => s.createInvoice)
  return (
    <Button variant="dashed" size="inline" type="button" aria-label="สร้างใบแจ้งหนี้" title="สร้างใบแจ้งหนี้"
      onClick={(e) => { e.stopPropagation(); report(create(inv.id), "สร้างใบแจ้งหนี้แล้ว — รอคนอื่นอนุมัติ (ยังไม่มีเลข)") }}
      className="grid shrink-0 place-items-center rounded-md border border-dashed text-muted-foreground hover:bg-muted hover:text-foreground" style={{ width: THUMB, height: THUMB }}>
      <PlusIcon className="size-5" />
    </Button>
  )
}

/** the invoice page, drawn small (the real document scaled down — no iframe, so a full page of rows stays light) */
function InvThumb({ id }: { id: string }) {
  return (
    <span aria-hidden className="relative block shrink-0 overflow-hidden rounded-md border bg-white shadow-sm" style={{ width: THUMB, height: THUMB }}>
      <span className="pointer-events-none absolute top-0 left-0 block origin-top-left" style={{ width: 794, transform: `scale(${THUMB / 794})` }}><PrintDocument kind="invoice" id={id} bare /></span>
    </span>
  )
}

const bundleTone = idChip

/** link chip on a row: the colour is the bundle's (every linked invoice shares it) · hover lists the linked invoices */
function BundleChip({ inv, members, students }: { inv: Invoice; members: Invoice[]; students: Student[] }) {
  const others = members.filter((x) => x.id !== inv.id)
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className={cn("inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-2xs font-semibold", bundleTone(inv.bundleId!))} aria-label="เชื่อมกับใบอื่น" />}><Link2Icon className="size-3" />{members.length}</HoverCardTrigger>
      <HoverCardContent side="right" className="w-auto max-w-72 text-xs">
        <p className="mb-1 font-medium">เชื่อมไว้ — ส่งผู้ปกครองทีเดียวกับ</p>
        {others.map((x) => <p key={x.id} className="flex gap-2"><span className="font-mono">{x.number ?? "ร่าง"}</span><span>{nm(students.find((s) => s.id === x.studentId)?.nickname)}</span><span className="text-muted-foreground">{Bill.INVOICE_STATUS_LABEL[x.status]}</span></p>)}
      </HoverCardContent>
    </HoverCard>
  )
}
