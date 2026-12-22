"use client"

import { ExamProgress } from "@/components/reports/exam-progress"
import { KpiRow, Page, PageHeader, Segmented, Tabs } from "@/components/app/page-layout"
import { KPI_DIVIDED_3, KPI_DIVIDED, Kpi, KpiGroup, abbreviate, compactNum } from "@/components/app/kpi"
import { KpiV } from "@/components/app/kpi-v"
import { TipFacts } from "@/components/app/info-tip"
import { BranchChip, scopeOptions as buildScopeOptions } from "@/components/app/branch-scope"
import Link from "next/link"
import { Fragment, Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { SlidersHorizontalIcon, FunnelIcon, WorkflowIcon, FrownIcon, LaughIcon, MehIcon, InfoIcon, BanknoteIcon, ChevronDownIcon, ClockIcon, DownloadIcon, FileSpreadsheetIcon, PrinterIcon, SchoolIcon, UsersIcon, UserCheckIcon, UserSearchIcon, CalendarCheckIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { StudentSheet } from "@/components/app/student-sheet"
import { MenuSheet } from "@/components/app/menu-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { AttentionButton, AttentionDialog } from "@/components/reports/attention-dialog"
import { TeacherPerformance } from "@/components/reports/teacher-performance"
import { LeadFunnel } from "@/components/reports/lead-funnel"
import { Delta, DeltaCount, DeltaPts, Donut, DonutLegend, Empty, InfoTip, TopList, fmtNum, fmtPct, fmtShort, Heatmap, MonthBars, Panel, useChartView, Rank, ShareBar, donutColor, tint } from "@/components/reports/charts"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sankey } from "@/components/reports/sankey"
import { useReports, type ReportData } from "@/components/reports/use-reports"
import { ReportFilterBar, compareOf, initialFilter, spanName, type FilterState } from "@/components/reports/filter-bar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { endTime, fmtDate, fmtMoney, monthShort, toDateStr, weekdayShort, yearOf } from "@/domain/dates"
import { can, canCompareBranches, crossBranch, OFFICE_ROLES, reportBranchIds } from "@/domain/rules/permissions"
import { BUSINESS_SHORT, type ChurnKey, resolveFilter, type CompareChoice, type FlowEntry, type FlowExit, type stockFlow, scopeBranchIds, type SchoolGroup, type SchoolRow, schoolsByGroup } from "@/domain/rules/reports"
import { LEAD_SOURCE_LABEL } from "@/domain/rules/crm"
import { subjectAbbr } from "@/domain/rules/settings"
import { reasonLabel } from "@/domain/rules/loss"
import type { Branch, SurveyCampaign, SurveyResponse, Weekday } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useNow } from "@/lib/hooks"
import { downloadReports } from "@/lib/reports-export"
import { pullSurveyResponses } from "@/lib/forms"
import * as Survey from "@/domain/rules/survey"
import { creditSummary } from "@/domain/rules/credit"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { HUE, tagChip, tagHex } from "@/components/app/tags"
import { RoleChip, type ROLE_TONE } from "@/components/app/badges"
import { subjectHex } from "@/components/app/subject-color"
import { tx, uiLang, nm, sj } from "@/lib/i18n"
import { Checkbox } from "@/components/ui/checkbox"

type Tab = "overview" | "revenue" | "students" | "attendance" | "operations" | "crm" | "satisfaction"
const TABS: { id: Tab; label: string; soon?: string }[] = [
  { id: "overview", label: "ภาพรวม" },
  { id: "revenue", label: "รายได้" },
  { id: "students", label: "นักเรียน" },
  { id: "attendance", label: "การเข้าเรียน" },
  { id: "operations", label: "Operations" },
  { id: "crm", label: "CRM" },
  { id: "satisfaction", label: "ความพึงพอใจ" },
]
const DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0]

export default function ReportsPage() {
  return <Suspense><Reports /></Suspense>
}

/** the year's estimate split into its parts (owner 2026-12-14: the ⓘ writes the formula) — used by the revenue card and the monthly panel */
function forecastBreakdown(d: ReportData) {
  const cur = Number(d.today.slice(5, 7)) - 1
  const actual = d.monthly.thisYear.reduce<number>((a, v) => a + (v ?? 0), 0)
  let renewals = 0, open = 0, fresh = 0
  d.forecast.byMonth.forEach((x, m) => { if (x && m >= cur) { renewals += x.renewals; open += x.open; fresh += x.fresh } })
  const coming = renewals + open + fresh
  return { actual, coming, total: actual + coming, renewals, open, fresh, rate: d.forecast.renewal, openCount: d.forecast.openCount, perMonth: d.forecast.newAvg.perMonth }
}

/** the ⓘ of the year's estimate: the title, the total, the formula with its numbers, then what each part is — one idea per line (owner 2026-11-26 · 2026-12-14) */
function ForecastTip({ title, b }: { title: string; b: ReturnType<typeof forecastBreakdown> }) {
  const dark = "font-medium text-foreground"
  // Shibasan 2026-12-14: actual (left) and the year's estimate (right) on one line, then the gap and how much of the estimate is done
  const done = b.total ? Math.round((b.actual / b.total) * 1000) / 10 : null
  const head = (
    <span className="flex items-start justify-between gap-6">
      <span className="block"><span className="block text-xs font-normal text-muted-foreground">{tx("ยอดจริงถึงวันนี้")}</span>{fmtNum(b.actual)}
        <span className="block text-xs font-normal text-muted-foreground">{tx("ทำได้แล้ว {0}", [done === null ? "—" : `${done}%`])}</span></span>
      <span className="block text-right"><span className="block text-xs font-normal text-muted-foreground">{title}</span><span className="text-primary">{fmtNum(b.total)}</span>
        <span className="block text-xs font-normal text-muted-foreground">{tx("Gap {0}", [`+${fmtNum(b.coming)}`])}</span></span>
    </span>
  )
  return <TipFacts wide title={tx("ยอดจริง vs คาดการณ์ทั้งปี")} value={head}
    sum={[
      { label: tx("ยอดจริง"), value: fmtNum(b.actual) }, { label: tx("ต่อคอร์ส"), value: fmtNum(b.renewals), tone: "text-primary" },
      { label: tx("ใบรอจ่าย"), value: fmtNum(b.open), tone: "text-[color-mix(in_oklab,var(--warning)_75%,black)]" }, { label: tx("นักเรียนใหม่"), value: fmtNum(b.fresh), tone: "text-primary" },
    ]}
    measure={<span className="block space-y-2"><span className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1.5">
      <span className={dark}>{tx("ยอดจริง")}</span><span>{tx("รายได้ที่รับแล้วตั้งแต่ต้นปีถึงวันนี้")}</span>
      <span className="font-medium text-primary">{tx("ต่อคอร์ส")}</span><span>{tx("แพ็กที่ยังเรียนอยู่หรือเพิ่งหมดไม่เกิน 30 วัน × ราคาเดิม × อัตราต่อคอร์ส {0} (ทบทุกรอบแพ็ก)", [fmtPct(b.rate)])}</span>
      <span className="font-medium text-[color-mix(in_oklab,var(--warning)_75%,black)]">{tx("ใบรอจ่าย")}</span><span>{tx("ใบแจ้งหนี้ที่ส่งแล้วยังไม่ได้รับเงิน {0} ใบ นับเต็มจำนวน", [b.openCount])}</span>
      <span className="font-medium text-primary">{tx("นักเรียนใหม่")}</span><span>{tx("รายได้นักเรียนใหม่เฉลี่ย 3 เดือนล่าสุด {0}/เดือน × เดือนที่เหลือ", [fmtNum(Math.round(b.perMonth))])}</span>
    </span>
    {/* what the colours mean — black is money in, yellow a document waiting for money, purple a guess (Shibasan 2026-12-14) */}
    <span className="flex flex-col gap-1 border-t pt-2">
      {([["bg-foreground", "เงินเข้าแล้ว"], ["bg-warning", "มีใบในระบบแล้ว รอเงินเข้า"], ["bg-primary", "ประมาณการ ยังไม่มีเอกสาร"]] as const).map(([dot, text]) => (
        <span key={text} className="flex items-center gap-2"><span className={cn("size-2 shrink-0 rounded-full", dot)} />{tx(text)}</span>
      ))}
    </span></span>} />
}

/**
 * owner 2026-11-26: the revenue number with the forecast after it ("2,012,980 / 2,320,630"). In a small card (container width, not the
 * screen's) both shorten — Million with 2 decimals, Thousand with 1 ("2.01M / 2.32M") — so it never wraps to a second line.
 */
function RevenueValue({ revenue, forecast }: { revenue: number; forecast: number | null }) {
  return (
    <span className="block @container">
      <span className="hidden @[15rem]:inline" title={compactNum(revenue)}>{fmtNum(revenue)}{forecast !== null && <span className="ml-1.5 text-sm font-medium text-primary" title={tx("คาดการณ์ทั้งปี")}>/ {fmtNum(forecast)}</span>}</span>
      <span className="@[15rem]:hidden" title={fmtNum(revenue)}>{compactNum(revenue)}{forecast !== null && <span className="ml-1 text-sm font-medium text-primary" title={`${tx("คาดการณ์ทั้งปี")} ${fmtNum(forecast)}`}>/ {compactNum(forecast)}</span>}</span>
    </span>
  )
}

/**
 * Reports R1 (owner 2026-10-01): Overview + Revenue + Students. Director sees every branch and compares them,
 * Area Manager the branches of their area, Manager / Admin / Teacher only their own branch (no comparison). Everyone may open it (owner 2026-11-26).
 */
function Reports() {
  // owner 2026-12-23: on a phone the sections alternate white / light grey, so you can tell where one ends while scrolling — the panels are
  // spread over different wrappers (no common parent for :nth-child), so every render numbers them in page order
  useLayoutEffect(() => { document.querySelectorAll<HTMLElement>("[data-panel]").forEach((el, i) => { el.dataset.stripe = i % 2 ? "b" : "a" }) })
  const params = useSearchParams()
  const me = useStore((s) => s.me())
  const branches = useStore((s) => s.branches)
  const students = useStore((s) => s.students)
  // owner 2026-10-09: branch staff (Manager) read their sidebar branch — only Director / Super Admin / Area Manager pick
  const sidebarBranch = useStore((s) => s.branchId)
  const allowed = useMemo(() => (crossBranch(me) ? reportBranchIds(me, branches) : [sidebarBranch]), [me, branches, sidebarBranch])
  const compare = canCompareBranches(me) && allowed.length > 1
  // owner 2026-10-20: no "ทุกสาขา" in the filter — start on the sidebar's branch (regions / business types still group)
  const [scope, setScope] = useState<string>(() => sidebarBranch)
  const allowedBranches = useMemo(() => branches.filter((b) => allowed.includes(b.id)), [branches, allowed])
  // owner 2026-10-07: read by region (BKK / CBR), by business (NAS / LIS), both, or one branch
  const branchIds = useMemo(() => scopeBranchIds(scope, allowedBranches), [scope, allowedBranches])
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "overview")
  const today = toDateStr(useNow(60_000))
  const curYear = Number(today.slice(0, 4))
  // owner 2026-11-18: Year · Period · Compare — two buttons (components/reports/filter-bar.tsx); opens on this year, YTD, against last year
  const [fs, setFs] = useState<FilterState>(() => initialFilter(today))
  const invoices = useStore((s) => s.invoices)
  const years = useMemo(() => {
    const first = Math.min(curYear, ...invoices.map((i) => Number(i.createdAt.slice(0, 4))))
    return Array.from({ length: curYear - first + 1 }, (_, k) => curYear - k)
  }, [invoices, curYear])
  const cmpChoice: CompareChoice = compareOf(fs, today)
  const filter = useMemo(() => resolveFilter({ year: fs.year, span: fs.span, month: fs.month, custom: fs.custom, compare: cmpChoice }, today), [fs, cmpChoice, today])
  const year = filter.year, span = fs.span
  const [showAttention, setShowAttention] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const d = useReports(branchIds, filter)
  // the Satisfaction tab's filters sit where the periods sit on the other tabs (owner 2026-10-22: same spacing)
  const [sat, setSat] = useState<SatFilter>({ year: null, subject: "", grade: "" })
  // survey answers live on the form server — pull new ones in (unhappy families notify their managers)
  useEffect(() => { pullSurveyResponses() }, [])
  const periodLabel = span === "custom" ? `${fmtDate(d.range.from)} – ${fmtDate(d.range.to)}`
    : span === "ytd" ? tx("ตั้งแต่ต้นปี") : span === "qtd" ? tx("ตั้งแต่ต้นไตรมาส") : span === "mtd" ? tx("ตั้งแต่ต้นเดือน")
    : span === "year" ? tx("ปี {0}", [yearOf(year)]) : `${spanName(fs)} ${yearOf(year)}`
  /** what the "change" figures are against — empty when nothing is compared */
  /** Buddhist years in 2 digits (2568 → 68) — the same short form the dates use; other languages keep the full year */
  const shortYear = (y: number) => { const v = yearOf(y); return v > 2400 ? String(v).slice(-2) : v }
  const pctOf = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0)
  const cmpLabel = filter.prev === null ? "" : cmpChoice === "prev"
    ? (span === "mtd" || span === "month" ? tx("vs เดือนก่อน (MoM)") : span === "qtd" || /^q\d$/.test(span) ? tx("vs ไตรมาสก่อน (QoQ)") : tx("vs ช่วงก่อนหน้า"))
    : tx("vs ปี {0}", [shortYear(cmpChoice as number)])
  const cmpName = filter.prev === null ? "" : cmpChoice === "prev"
    ? (span === "mtd" || span === "month" ? tx("เดือนก่อน") : span === "qtd" || /^q\d$/.test(span) ? tx("ไตรมาสก่อน") : tx("ช่วงก่อนหน้า"))
    : tx("ปี {0}", [shortYear(cmpChoice as number)])
  const cmp: Cmp = { label: cmpLabel, name: cmpName }
  /** the Revenue tab's strip highlights the card that is the chosen stretch (the running year to date) */
  const scopeOptions = buildScopeOptions(allowedBranches, allowed.length === branches.length).filter((o) => o.value !== "all")
  const scopeLabel = scopeOptions.find((o) => o.value === scope)?.label ?? scopeOptions[0]?.label ?? ""
  const showCompare = compare && branchIds.length > 1
  // the year's forecast for the revenue card: real so far + still expected (only the running year has one)
  const forecastParts = useMemo(() => (d.isCurrentYear ? forecastBreakdown(d) : null), [d])
  const forecastYear = forecastParts?.total ?? null

  if (!can(me, "reports.view")) return <Empty>{tx("บทบาทนี้ไม่ได้ใช้ Reports")}</Empty>

  const exportXlsx = async () => {
    try {
      await downloadReports(d, { scope: scopeLabel, periodLabel, compare: showCompare, nameOf: (id) => students.find((x) => x.id === id)?.nickname ?? id, branchOf: (id) => branches.find((b) => b.id === id)?.name ?? "" })
      report({ ok: true, value: undefined }, tx("ดาวน์โหลด Reports (.xlsx) แล้ว"))
    } catch (e) { report({ ok: false, error: tx("สร้างไฟล์ไม่สำเร็จ — {0}", [(e as Error).message]) }, "") }
  }

  return (
    <Page className="space-y-5 print:max-w-none print:space-y-3">
      <title>Reports · NockERP</title>
      <PageHeader pinned={false} title={<span className="inline-flex items-center gap-2">Reports <HoverCard><HoverCardTrigger render={<Button variant="ghost" size="inline" type="button" aria-label="รายละเอียดรายงาน" className="rounded-full text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />}><InfoIcon className="size-4" /></HoverCardTrigger><HoverCardContent className="max-w-sm">{scopeLabel} · {periodLabel}{span !== "custom" && ` ${fmtDate(d.range.from)} – ${fmtDate(d.range.to)}`}  {filter.prev && <>{tx("· เทียบ")} {fmtDate(filter.prev.from, { year: filter.prev.from.slice(0, 4) !== d.range.from.slice(0, 4) })} – {fmtDate(filter.prev.to, { year: filter.prev.to.slice(0, 4) !== d.range.to.slice(0, 4) })}</>}  {tx("· ข้อมูลจริงจากใบแจ้งหนี้ที่จ่ายแล้ว แพ็กเกจ และการเช็คชื่อ")}</HoverCardContent></HoverCard></span>}
        description="รายงานสรุปข้อมูลในหัวข้อต่างๆ"
        actions={<>
          {/* "needs attention" is about now — a past year has none */}
          {d.isCurrentYear && <AttentionButton count={d.kpi.attention} onClick={() => setShowAttention(true)} className="print:hidden" />}
          {allowed.length > 1 && <BranchChip className="print:hidden" value={scope} onChange={setScope} options={scopeOptions} active={false} />}
          {/* owner 2026-10-07: one download button, pick the format */}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="print:hidden" />}><DownloadIcon /> {tx("ดาวน์โหลด")} <ChevronDownIcon className="text-muted-foreground" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => window.print()}><PrinterIcon /> .PDF <span className="ml-auto text-2xs text-muted-foreground">{tx("หน้าที่เปิดอยู่")}</span></DropdownMenuItem>
              <DropdownMenuItem onClick={exportXlsx}><FileSpreadsheetIcon /> .xlsx <span className="ml-auto text-2xs text-muted-foreground">{tx("ทุกแท็บ")}</span></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>} />

      {/* headline numbers */}
      <KpiRow>
        {/* owner 2026-11-26: the Forecast sits right after the revenue number · 2026-12-14 (Shibasan): the label says so ("… / คาดการณ์"), the formula lives behind the ⓘ */}
        <KpiV icon={BanknoteIcon} label={forecastParts ? tx("รายได้ · {0} / คาดการณ์", [periodLabel]) : tx("รายได้ · {0}", [periodLabel])}
          value={<RevenueValue revenue={d.kpi.revenue} forecast={forecastYear} />}
          sub={<><Delta value={d.kpi.revenueChange} /> <span>{cmpLabel || tx("ไม่เทียบ")}</span></>}
          info={forecastParts ? <ForecastTip title={tx("คาดการณ์ทั้งปี")} b={forecastParts} /> : undefined} />
        <KpiV icon={UsersIcon} label={d.asOf === d.today ? tx("นักเรียน Active") : tx("นักเรียน Active · {0}", [fmtDate(d.asOf)])} value={fmtNum(d.kpi.active)} sub={<><DeltaCount value={d.kpi.activeChange} /> <span>{cmpLabel || tx("ไม่เทียบ")}</span></>}
          info={tx("ลาพักยาว (Pause) {0} คน", [d.kpi.paused])} />
        <KpiV icon={UserSearchIcon} label={tx("ลีด · {0}", [periodLabel])} value={fmtNum(d.crm.split.total)}
          sub={tx("ลงทะเบียน {0}", [d.crm.split.enrolled])} />
        <KpiV icon={CalendarCheckIcon} label={tx("คาบที่ได้เรียน · {0}", [periodLabel])} value={fmtPct(d.kpi.plan.deliveredRate)}
          sub={<span>{tx("ลา {0}% · ย้าย {1}% · เลื่อน {2}%", [pctOf(d.kpi.plan.leave, d.kpi.plan.total), pctOf(d.kpi.plan.moved, d.kpi.plan.total), pctOf(d.kpi.plan.shifted, d.kpi.plan.total)])}{d.kpi.plan.cancelled > 0 && ` · ${tx("ยกเลิก {0}%", [pctOf(d.kpi.plan.cancelled, d.kpi.plan.total)])}`}</span>}
          info={tx("ได้เรียน = ตามแผน + เปลี่ยนนัด (ย้าย / เลื่อน) · นับเป็นนักเรียน-คาบ · ไม่ได้เรียน = ลา + คาบที่ถูกยกเลิก")} />
      </KpiRow>

      {/* owner 2026-10-07: tabs + periods stick under the top bar while scrolling — always one tap away */}
      <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-3 max-sm:-mt-5 max-sm:gap-4 border-b border-transparent bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 print:hidden">
        {/* owner 2026-10-09: underline = which topic · grey boxes = which period */}
        <Tabs value={tab} onChange={setTab}
          options={TABS.map((t) => ({ value: t.id, label: <>{tx(t.label)}{t.soon && <span className="ml-1 text-2xs text-muted-foreground">{t.soon}</span>}</> }))} />
        {/* Year · Period · Compare (owner 2026-11-18) — not on Satisfaction, which is one survey round a year */}
        {tab === "satisfaction" ? <SatisfactionFilters d={d} f={sat} onChange={setSat} /> : <ReportFilterBar today={today} years={years} state={fs} onChange={setFs} filter={filter} />}
      </div>

      {tab === "overview" && <Overview d={d} compare={showCompare} periodLabel={periodLabel} cmp={cmp} onAllRevenue={() => setTab("revenue")} onAllStudents={() => setTab("students")} />}
      {tab === "revenue" && <RevenueTab d={d} compare={showCompare} periodLabel={periodLabel} cmp={cmp} branchIds={branchIds} />}
      {tab === "students" && <StudentsTab d={d} compare={showCompare} cmp={cmp} onOpen={setOpenId} />}
      {tab === "attendance" && <AttendanceTab d={d} compare={showCompare} cmp={cmp} onOpen={setOpenId} />}
      {tab === "operations" && <OperationsTab d={d} compare={showCompare} />}
      {tab === "crm" && <CrmTab d={d} compare={showCompare} cmp={cmp} />}
      {tab === "satisfaction" && <SatisfactionTab d={d} compare={showCompare} f={sat} />}
      {TABS.find((t) => t.id === tab)?.soon && <Empty>{tx("แท็บนี้อยู่ในรอบ")} {TABS.find((t) => t.id === tab)!.soon}  {tx("— คุยสเปกแล้ว ยังไม่ได้สร้าง")}</Empty>}

      <AttentionDialog open={showAttention} onClose={() => setShowAttention(false)} items={d.attention} />
      {openId && <StudentSheet studentId={openId} onClose={() => setOpenId(null)} />}
    </Page>
  )
}



// ---------------- Overview ----------------

function Overview({ d, compare, periodLabel, cmp, onAllRevenue, onAllStudents }: { d: ReportData; compare: boolean; periodLabel: string; cmp: Cmp; onAllRevenue: () => void; onAllStudents: () => void }) {
  const [chartView, chartSwitch] = useChartView()
  const [showFunnel, setShowFunnel] = useState(false)
  return (
    <div className="space-y-4">
      {/* owner 2026-10-21: students | courses side by side — the same questions, per student and per course */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel fill title={tx("นักเรียน")} hint={tx("ตอนนี้ = วันนี้ · ในช่วงนี้ = {0} — ชี้ ⓘ ที่แต่ละช่องเพื่อดูว่านับอย่างไร", [periodLabel])}
          action={<Button variant="link" size="inline" type="button" className="text-xs text-primary" onClick={onAllStudents}>{tx("ดูทั้งหมด ›")}</Button>}>
          <StudentOverview d={d} periodLabel={periodLabel} cmp={cmp} />
        </Panel>
        <Panel fill title={tx("คอร์ส")} hint={tx("ตอนนี้ = วันนี้ · ในช่วงนี้ = {0} — นับทีละคอร์สที่นักเรียนถือ · ชี้ ⓘ ที่แต่ละช่องเพื่อดูว่านับอย่างไร", [periodLabel])}>
          <CourseOverview d={d} periodLabel={periodLabel} cmp={cmp} />
        </Panel>
      </div>

      {/* Shibasan 2026-12-14: Churn rate (month · quarter · year) between Students / Courses and Lead */}
      <ChurnCard d={d} />

      {/* owner 2026-10-20: leads right under the students · 2026-10-21: one section with the funnel (the same leads) */}
      <Panel title="Lead" action={<Button variant="outline" size="sm" type="button" aria-pressed={showFunnel} onClick={() => setShowFunnel((o) => !o)}><FunnelIcon className="size-4" />{showFunnel ? tx("ซ่อน Funnel") : tx("ดู Funnel")}</Button>} hint={tx("{0} · Lead ที่เข้ามาในช่วงนี้ · ช่องทาง = มาจากไหน · เส้นทาง = กี่ % มานัด Test / Trial · ผล = Test & Trial กี่ % สมัคร + หลุดกี่ %", [periodLabel])}>
        <LeadOverview d={d} cmp={cmp} />
        {showFunnel && <div className="mt-5 border-t pt-5"><LeadFunnel steps={d.crm.funnel} /></div>}
      </Panel>

      {/* owner 2026-10-21: revenue by type lives on the Revenue tab · monthly revenue | Subject Engine side by side */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tx("รายได้รายเดือน")} sub={tx("ทั้งปี {0}", [yearOf(d.monthly.year)])} action={chartSwitch}
          hint={d.isCurrentYear ? tx("ปี {0} เทียบปีที่แล้ว · ลายทาง = คาดการณ์ (ต่อคอร์ส {1} + ใบที่รอจ่าย + นักเรียนใหม่ตามอัตราเดิม)", [yearOf(d.monthly.year), fmtPct(d.forecast.renewal)]) : tx("ปี {0} · ทั้ง 12 เดือน (ยอดจริง)", [yearOf(d.monthly.year)])}>
          <MonthBars view={chartView} thisYear={d.monthly.thisYear} lastYear={d.monthly.lastYear} current={d.isCurrentYear ? Number(d.today.slice(5, 7)) - 1 : -1}
            thisLabel={String(yearOf(d.monthly.year))} lastLabel={d.monthly.compareYear === null ? null : String(yearOf(d.monthly.compareYear))}
            forecast={d.isCurrentYear ? d.forecast.byMonth.map((x) => x?.total ?? null) : undefined}
            currentLastYearToDate={d.isCurrentYear && d.monthly.compareYear !== null ? d.monthly.lastYearToDate : undefined} todayLabel={`${Number(d.today.slice(8)) === 1 ? "" : "1–"}${Number(d.today.slice(8))} ${fmtDate(d.today).split(" ")[1] ?? ""}`} />
        </Panel>
        <Panel title="Subject Engine" hint={tx("รายได้ค่าเรียนแยกวิชา · คอร์สหลายวิชาแบ่งเท่าๆ กัน")} center><SubjectEngine d={d} /></Panel>
      </div>
      {compare && (
        <Panel title={tx("รายได้ตามสาขา")} hint={`Top 10 · ${periodLabel}`} action={<Button variant="link" size="inline" type="button" className="text-xs text-primary" onClick={onAllRevenue}>{tx("ดูทั้งหมด ›")}</Button>}>
          <BranchRevenue rows={d.byBranch.slice(0, 10)} />
        </Panel>
      )}

      {/* owner 2026-10-21: what parents say — the latest survey round */}
      <NpsOverview d={d} />

      {/* owner 2026-10-07: retention is a big-picture number — it lives on the overview */}
      <CohortPanel d={d} compare={compare} />
    </div>
  )
}

/** Demand Heatmap (owner 2026-10-20: on the Students tab) — students in class by weekday × start hour */
function DemandPanel({ d }: { d: ReportData }) {
  const [subject, setSubject] = useState("")
  const demand = d.demand(subject || undefined)
  return (
    <Panel title="Demand Heatmap" hint={tx("จำนวนนักเรียนในคาบ · วัน × เวลาเริ่ม · 08:00–21:00")}
      action={<NativeSelect className="h-8 w-36 max-sm:h-10" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tx("ทุกวิชา")}
        options={[...new Set(d.bySubject.map((x) => x.subject))].map((x) => ({ value: x, label: sj(x) }))} />}>
      {/* owner 2026-11-18: wide card = days down the left, hours across the top · a squeezed card (< 42rem, measured on the card,
          not the screen) swaps them — hours down the left, days across the top — so 14 hours never get crushed */}
      <div className="@container">
        <div className="hidden @2xl:block">
          <Heatmap rows={DAYS} cols={demand.hours} labelWidth="3rem" rowLabel={(w) => weekdayShort(w)} colLabel={(h) => `${String(h).padStart(2, "0")}:00`} value={(w, h) => demand.count(w, h)} />
        </div>
        <div className="@2xl:hidden">
          <Heatmap rows={demand.hours} cols={DAYS} labelWidth="3.5rem" rowLabel={(h) => `${String(h).padStart(2, "0")}:00`} colLabel={(w) => weekdayShort(w)} value={(h, w) => demand.count(w, h)} />
        </div>
      </div>
    </Panel>
  )
}

/**
 * Churn card (Shibasan 2026-12-14): the rate for this month · this quarter · this year (each from its first day to today), one card,
 * three equal tiles. Fixed to today — it does not follow the Year / Period filter — so all three can be read side by side.
 * Sits between Students / Courses and Lead on the Overview, and on the Students tab.
 */
const CHURN_NAME: Record<ChurnKey, { now: string; prev: string }> = {
  month: { now: "เดือนนี้", prev: "เดือนก่อน" }, quarter: { now: "ไตรมาสนี้", prev: "ไตรมาสก่อน" }, year: { now: "ปีนี้", prev: "ปีก่อน" },
}
function ChurnCard({ d }: { d: ReportData }) {
  const span = (r: { from: string; to: string }) => `${fmtDate(r.from)} – ${fmtDate(r.to)}`
  // owner 2026-12-23: ONE ⓘ on the title opens everything at once — what churn is, then each period's figures (not an ⓘ on every tile)
  const hint = (
    <div className="space-y-3">
      <p className="font-medium text-foreground">Churn rate</p>
      <p className="-mt-1.5 text-muted-foreground">{tx("นักเรียนที่หลุด ÷ ทุกคนในช่วงนั้น (นับคนละครั้ง ดู ณ วันนี้) · หลุด = แพ็กเกจหมดเกิน 30 วันแล้วไม่ซื้อต่อ · นับจากวันแรกของเดือน / ไตรมาส / ปีถึงวันนี้ ไม่ตามตัวกรองด้านบน")}</p>
      {d.courseFlow.flow.churn.map((c) => {
        const nm = CHURN_NAME[c.key]
        return (
          <div key={c.key} className="space-y-0.5 border-t pt-3">
            <p className="flex items-baseline justify-between gap-3 text-foreground"><span className="font-medium">{tx(nm.now)}</span><span className="text-lg font-semibold tabular-nums">{fmtPct(c.rate)}</span></p>
            <p className="flex justify-between gap-3 text-xs"><span>{tx("หลุด {0} จาก {1} คน", [c.lost, c.base])}</span><span className="tabular-nums">{span(c.range)}</span></p>
            <p className="flex justify-between gap-3 text-xs"><span>{tx(nm.prev)} {fmtPct(c.prev.rate)} · {c.prev.lost} ÷ {c.prev.base}</span><span className="tabular-nums">{span(c.prev.range)}</span></p>
          </div>
        )
      })}
    </div>
  )
  return (
    <Panel title="Churn rate" hint={hint}>
      <KpiGroup className="grid grid-cols-3 gap-2 max-sm:gap-x-3">
        {d.courseFlow.flow.churn.map((c) => {
          const nm = CHURN_NAME[c.key]
          return (
            <Kpi key={c.key} variant="tonal" label={tx(nm.now)} value={fmtPct(c.rate)} tone={c.rate ? "red" : undefined}
              sub={<span className="flex flex-wrap items-center gap-x-2">
                <span>{tx("หลุด {0} จาก {1} คน", [c.lost, c.base])}</span>
                {c.rate !== null && c.prev.rate !== null ? <DeltaPts value={Math.round((c.rate - c.prev.rate) * 1000) / 10} invert /> : <DeltaPts value={null} />}
                <span>{tx("vs {0}", [tx(nm.prev)])}</span>
              </span>} />
          )
        })}
      </KpiGroup>
    </Panel>
  )
}

/** the students' numbers — on the Students tab and on the Overview (owner 2026-10-20: numbers, not a chart) */
function StudentStats({ d, cmp }: { d: ReportData; cmp: Cmp }) {
  const f = d.studentFlow
  const net = f.newCount + f.returning - f.lost
  const ok = d.comparable
  // seven narrow tiles: the change only (what it is against is on the line under the filter)
  const netPrev = f.newPrev + f.returningPrev - f.lostPrev
  return (
    <KpiGroup className={`grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7 ${KPI_DIVIDED_3}`}>
      <Kpi variant="tonal" label={d.asOf === d.today ? tx("Active วันนี้") : tx("Active · {0}", [fmtDate(d.asOf)])} value={fmtNum(d.kpi.active)} sub={dCount(cmp, ok, d.kpi.active, d.kpi.activePrev)} />
      <Kpi variant="tonal" label={<><span className="max-sm:hidden">{tx("Pause (ลาพักยาว)")}</span><span className="sm:hidden">Pause</span></>} value={fmtNum(d.kpi.paused)} tone="amber" emphasis />
      <Kpi variant="tonal" label={tx("ใหม่")} value={`+${f.newCount}`} tone="emerald" emphasis sub={dCount(cmp, ok, f.newCount, f.newPrev)} />
      <Kpi variant="tonal" label={tx("กลับมาซื้อใหม่")} value={`+${f.returning}`} tone="emerald" emphasis sub={dCount(cmp, ok, f.returning, f.returningPrev)} />
      <Kpi variant="tonal" label="Churn" value={`−${f.lost}`} tone="red" emphasis sub={dCount(cmp, ok, f.lost, f.lostPrev, true)} />
      <Kpi variant="tonal" label="Net" value={`${net > 0 ? "+" : ""}${net}`} tone="red" emphasis={!!(net < 0)} sub={dCount(cmp, ok, net, netPrev)} />
      <Kpi variant="tonal" label={tx("อัตราต่อคอร์ส")} value={fmtPct(f.renewal)} sub={dPts(cmp, ok, f.renewal, f.renewalPrev)} />
    </KpiGroup>
  )
}


/** what the page compares with: `label` ("vs ปี 2568" — empty when nothing is compared) and `name` ("ปี 2568") */
type Cmp = { label: string; name: string }
/**
 * The change line under a number (owner 2026-11-18): nothing compared → null (the line stays, blank) · no data to compare →
 * "—" · otherwise counts → the difference, rates → points. Where less is better, pass `invert`.
 */
const dCount = (cmp: Cmp | undefined, ok: boolean, now: number | null, before: number | null | undefined, invert?: boolean) =>
  !cmp?.label ? null : ok && now !== null && before != null ? <DeltaCount value={now - before} invert={invert} /> : <DeltaCount value={null} />
const dPts = (cmp: Cmp | undefined, ok: boolean, now: number | null, before: number | null | undefined, invert?: boolean) =>
  !cmp?.label ? null : ok && now !== null && before != null ? <DeltaPts value={Math.round((now - before) * 1000) / 10} invert={invert} /> : <DeltaPts value={null} />

const dPct = (cmp: Cmp | undefined, ok: boolean, now: number | null, before: number | null | undefined, invert?: boolean) =>
  !cmp?.label ? null : ok && now !== null && before ? <Delta value={Math.round(((now - before) / Math.abs(before)) * 1000) / 10} invert={invert} /> : <Delta value={null} />

type Figure = { label: string; value: string; tone?: string; sub?: React.ReactNode; info?: string
  /** the change under the value (a line is always kept, blank when empty) */
  delta?: React.ReactNode
  /** the full name when the chip shows a short one (said in the hover) */
  full?: string }

// owner 2026-10-21: colours come from the tags (components/app/tags) — the same as the students list's status chips
const FLOW_COLOR = (k: FlowEntry | FlowExit) => tagHex("studentFlow", k)
const FLOW_LABEL: Record<FlowEntry | FlowExit, string> = { start: "มีอยู่แล้วต้นช่วง", new: "ใหม่", returning: "กลับมาซื้อใหม่", active: "เรียนอยู่", paused: "พัก", grace: "รอต่อ", future: "ซื้อแล้ว ยังไม่เริ่ม", lost: "Churn" }
const FLOW_HINT: Partial<Record<FlowEntry | FlowExit, string>> = {
  start: "เรียนอยู่ในวันก่อนเริ่มช่วงนี้ (รวมที่แพ็กเกจเพิ่งหมดไม่ถึง 30 วัน และที่ย้ายมาจากระบบเดิม)",
  new: "ซื้อแพ็กเกจครั้งแรกในช่วงนี้",
  returning: "เคยหลุด (ไม่มีแพ็กเกจเกิน 30 วัน) แล้วกลับมาซื้อในช่วงนี้",
  grace: "แพ็กเกจหมดแล้ว ยังไม่ครบ 30 วัน — ตามให้ต่อก่อนกลายเป็น Lost",
  future: "จ่ายแล้ว แพ็กเกจยังไม่ถึงวันเริ่ม",
  lost: "แพ็กเกจหมดเกิน 30 วันแล้วไม่ซื้อต่อ · % ของแถวนี้ = Churn rate (÷ ทั้งหมดในช่วงนี้)",
}

/**
 * Students | courses on the Overview (owner 2026-10-21) — the numbers a flow can't show on a strip (rates, events),
 * then the flow itself (Sankey): how each one came in over the period → where it is at the period's end. It follows the
 * period chips (the 12-month chart didn't, so it went); each student / course is counted once, left = right.
 */
/** owner 2026-11-18: the in/out flow as numbers (the Sankey moved to the Students tab) — the two heads on a line, then
 *  the entry nodes and the end nodes each as a row of coloured chips; hover a chip for how it's counted. */
function FlowNumbers({ total, cmpName, columns }: { total: number; cmpName?: string; columns: { head: React.ReactNode; nodes: { key: string; label: string; value: number; color: string; hint?: string; prev?: number }[] }[] }) {
  return (
    // owner 2026-11-18: like the Lead card — two columns split by one divider, each = its headline (left-aligned) over its list
    <div className="grid grid-cols-2 divide-x">
      {columns.map((c, i) => (
        <div key={i} className={cn("min-w-0 space-y-3", i ? "pl-3 sm:pl-6" : "pr-3 sm:pr-6")}>
          {c.head}
          <ul className="text-sm">
            {c.nodes.length ? c.nodes.map((n) => (
              <li key={n.key} className="flex items-center gap-2 border-t py-1.5 first:border-t-0 max-sm:gap-1 max-sm:text-xs">
                <span className="size-2 shrink-0 rounded-full max-sm:size-1.5" style={{ background: n.color }} />
                <span className="flex min-w-0 flex-1 items-center gap-1 max-sm:gap-0"><span className="truncate">{n.label}</span>{n.hint && <InfoTip text={n.hint} />}</span>
                {/* phone: the number and its share sit on their own line under the label (two columns side by side leave no room beside it) */}
                <div className="contents">
                {/* the number, and what it was in the compared stretch — on hover (never a second % beside the share) */}
                {n.prev !== undefined && cmpName ? (
                  <HoverCard>
                    <HoverCardTrigger render={<span tabIndex={0} className="flex cursor-default items-center gap-2 outline-none" />}>
                      <span className="font-semibold tabular-nums">{fmtNum(n.value)}</span>
                      <span className="w-12 text-right text-xs text-muted-foreground tabular-nums max-sm:w-7 max-sm:text-2xs">{fmtPct(total ? n.value / total : null)}</span>
                    </HoverCardTrigger>
                    <HoverCardContent side="top" align="end" className="w-auto space-y-0.5 text-xs">
                      <p className="text-muted-foreground">{cmpName}</p>
                      <p className="flex items-center gap-2"><b className="tabular-nums">{fmtNum(n.prev)}</b><DeltaCount value={n.value - n.prev} invert={n.key === "lost"} /></p>
                    </HoverCardContent>
                  </HoverCard>
                ) : (
                  <>
                    <span className="font-semibold tabular-nums">{fmtNum(n.value)}</span>
                    <span className="w-12 text-right text-xs text-muted-foreground tabular-nums max-sm:w-7 max-sm:text-2xs">{fmtPct(total ? n.value / total : null)}</span>
                  </>
                )}
                </div>
              </li>
            )) : <li className="py-1.5 text-xs text-muted-foreground">—</li>}
          </ul>
        </div>
      ))}
    </div>
  )
}

function StockSection({ stats, flow, before, ok, cmp, unit, periodLabel, chart }: { stats: Figure[]; flow: ReturnType<typeof stockFlow>; unit: "คน" | "คอร์ส"; periodLabel: string
  /** the same flow for the compared stretch · is there data to compare with · what is compared */
  before?: ReturnType<typeof stockFlow>; ok?: boolean; cmp?: Cmp
  /** owner 2026-11-18: the Sankey only on the Students tab — the Overview shows the numbers alone */
  chart?: boolean }) {
  const today = flow.end === toDateStr(useNow(60_000))
  const comparing = !!cmp?.label && !!before && !!ok
  const node = (k: FlowEntry | FlowExit, m: Map<string, number>, bm?: Map<string, number>) => ({ key: k, label: tx(FLOW_LABEL[k]), value: m.get(k) ?? 0, color: FLOW_COLOR(k), hint: FLOW_HINT[k] && tx(FLOW_HINT[k]!), prev: comparing && bm ? (bm.get(k) ?? 0) : undefined })
  const head = (title: string, value: number, label: string, sub: React.ReactNode, right?: boolean) => (
    <div className={cn(right && "text-right")}>
      <p className="text-xs text-muted-foreground">{title}</p>
      {/* owner 2026-10-21: the number sits on the outer edge — left of its words on the left, after them on the right */}
      <p className={cn("mt-0.5 flex items-baseline gap-1.5", right && "flex-row-reverse")}><span className="text-3xl font-semibold tabular-nums">{fmtNum(value)}</span><span className="text-sm text-muted-foreground">{label}</span></p>
      <p className={cn("flex h-6 items-center gap-2 text-2xs text-muted-foreground tabular-nums", right && "justify-end")}>{sub}</p>
    </div>
  )
  // owner 2026-11-18: under each headline number its change against the compared stretch (counts → the difference); the
  // start / new split is already in the rows below, so the old "ต้นช่วง · เข้ามา" line gave way to it
  const cmpTail = cmp?.label ? <span>{cmp.label}</span> : null
  const leftHead = head(periodLabel, flow.total, tx(unit), <>{dCount(cmp, !!ok, flow.total, before?.total)} {cmpTail}</>)
  const rightHeadOf = (right: boolean) => head(today ? tx("วันนี้") : tx("สิ้นช่วง"), flow.right.get("active") ?? 0, tx("เรียนอยู่"),
    <>{dCount(cmp, !!ok, flow.right.get("active") ?? 0, before ? (before.right.get("active") ?? 0) : null)} {cmpTail}
      <span className={cn("rounded-full px-2 py-0.5 font-semibold", flow.net < 0 ? "bg-danger-soft text-danger-ink" : "bg-success-soft text-success-ink")}>Net {flow.net > 0 ? "+" : flow.net < 0 ? "−" : ""}{Math.abs(flow.net)}</span></>, right)
  const leftNodes = (["start", "new", "returning"] as const).map((k) => node(k, flow.left, before?.left)).filter((n) => n.value)
  const rightNodes = (["active", "paused", "grace", "future", "lost"] as const).map((k) => node(k, flow.right, before?.right)).filter((n) => n.value)
  // the rates (churn, renewal …) as equal tiles — hover for how each is counted and the period before
  const statTiles = (
    <div className="flex flex-wrap gap-2 max-sm:grid max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:gap-x-3">
      {stats.map((x) => (
        <HoverCard key={x.label}>
          <HoverCardTrigger render={<div tabIndex={0} className="min-w-24 flex-1 cursor-default rounded-2xl bg-muted/50 px-3 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 max-sm:rounded-none max-sm:bg-transparent max-sm:min-w-0 max-sm:px-0 max-sm:py-0 max-sm:hover:bg-transparent" />}>
            <p className="text-xs whitespace-nowrap text-muted-foreground">{x.label}</p>
            <p className={cn("text-lg font-semibold tabular-nums", x.tone)}>{x.value}</p>
            <p className="h-4 text-xs leading-4 text-muted-foreground">{x.delta}</p>
          </HoverCardTrigger>
          {(x.info || x.sub) && <HoverCardContent side="bottom" align="start" className="max-w-72 space-y-1 leading-relaxed">{x.full && <p className="font-semibold">{x.full}</p>}{x.info && <p>{x.info}</p>}{x.sub && <p className="text-muted-foreground">{x.sub}</p>}</HoverCardContent>}
        </HoverCard>
      ))}
    </div>
  )
  // owner 2026-12-08: the numbers are always the same; "ดู Sankey" adds the picture under them
  return (
    <div className="flex flex-1 flex-col gap-5">
      <FlowNumbers total={flow.total} cmpName={comparing ? cmp?.name : undefined} columns={[
        { head: leftHead, nodes: leftNodes },
        { head: rightHeadOf(false), nodes: rightNodes },
      ]} />
      {chart && (
        <Sankey total={flow.total} unit={unit} name={unit === "คน" ? "นักเรียน" : "คอร์ส"} size={{ w: 560, h: 260 }} minWidth="min-w-[18rem]"
          columns={[
            { title: "", nodes: leftNodes },
            { title: "", nodes: rightNodes },
          ]}
          flows={flow.flows} />
      )}
      <div className="mt-auto">{statTiles}</div>
    </div>
  )
}

const ptsSub = (now: number | null, before: number | null, ok: boolean) => (ok && before !== null ? <span>{tx("ก่อนหน้า")} {fmtPct(before)}</span> : undefined)

/** Students on the Overview — rates on the strip, the flow under it (owner 2026-10-21) */
function StudentOverview({ d, periodLabel, chart, cmp }: { d: ReportData; periodLabel: string; chart?: boolean; cmp?: Cmp }) {
  const f = d.studentFlow
  const fl = d.courseFlow.flow
  const ok = d.comparable
  return (
    <StockSection unit="คน" periodLabel={periodLabel} chart={chart} flow={fl.now.student} before={fl.before.student} ok={ok} cmp={cmp} stats={[
      { label: tx("นักเรียนต่อ"), full: tx("อัตรานักเรียนต่อ"), value: fmtPct(f.renewal), delta: dPts(cmp, ok, f.renewal, f.renewalPrev), sub: ptsSub(f.renewal, f.renewalPrev, ok), info: tx("นักเรียนที่แพ็กเกจหมดในช่วงนี้ ซื้อต่อกี่ % (นับรวมทุกคอร์สของนักเรียน — ต่อคอร์สไหนก็นับว่าต่อ)") },
      { label: "Returning", full: "Returning Student", value: fmtNum(f.backStudents), tone: "text-info", delta: dCount(cmp, ok, f.backStudents, f.backStudentsPrev), sub: ok && cmp?.label ? <span>{cmp.name}: {fmtNum(f.backStudentsPrev)}</span> : undefined, info: tx("ลายาว (ขาด / ลา ติดกัน 3 คาบขึ้นไป) หรือ Pause แล้วกลับมาเรียนในช่วงนี้") },
    ]} />
  )
}

/** Courses on the Overview — per course a student holds: a student who stops maths but keeps English loses one course */
function CourseOverview({ d, periodLabel, chart, cmp }: { d: ReportData; periodLabel: string; chart?: boolean; cmp?: Cmp }) {
  const c = d.courseFlow
  const f = d.studentFlow
  const fl = c.flow
  const ok = d.comparable
  return (
    <StockSection unit="คอร์ส" periodLabel={periodLabel} chart={chart} flow={fl.now.course} before={fl.before.course} ok={ok} cmp={cmp} stats={[
      { label: tx("คอร์สต่อ"), full: tx("อัตราคอร์สต่อ"), value: fmtPct(c.renewal), delta: dPts(cmp, ok, c.renewal, c.prev.renewal), sub: ptsSub(c.renewal, c.prev.renewal, ok), info: tx("แพ็กเกจของคอร์สที่หมดในช่วงนี้ ซื้อคอร์สเดิมต่อกี่ % — กลับมาเรียนหลังพักไม่ใช่การต่อ (นับใน Returning Course)") },
      { label: "Returning", full: "Returning Course", value: fmtNum(f.backCourses), tone: "text-info", delta: dCount(cmp, ok, f.backCourses, f.backCoursesPrev), sub: ok && cmp?.label ? <span>{cmp.name}: {fmtNum(f.backCoursesPrev)}</span> : undefined, info: tx("คอร์สที่พัก (ไม่ได้เรียน ติดกัน 3 คาบขึ้นไป) แล้วกลับมาเรียนในช่วงนี้") },
      { label: "Act buy", full: "Course Actual buy", value: fmtNum(c.bought), delta: dCount(cmp, ok, c.bought, c.boughtPrev), sub: ok && cmp?.label ? <span>{cmp.name}: {fmtNum(c.boughtPrev)}</span> : undefined, info: tx("จำนวนคอร์สที่จ่ายเงินแล้วในช่วงนี้ — ทั้งซื้อใหม่และซื้อต่อ (ใบแจ้งหนี้ 1 ใบมีได้หลายคอร์ส)") },
      { label: tx("คอร์ส/คน"), full: tx("คอร์ส / นักเรียน"), value: c.studentsActive ? (c.active / c.studentsActive).toFixed(2) : "—", info: tx("คอร์ส Active ÷ นักเรียน Active — นักเรียนหนึ่งคนเรียนเฉลี่ยกี่คอร์ส") },
    ]} />
  )
}

/**
 * Leads on the Overview (owner 2026-10-20) — one story: the pipeline as a Sankey (2026-10-21), and each column's
 * headline number sits right above that column (the step cards next to the chart didn't line up with it):
 * new leads over the channels · booked over the ways · came over the appointments · enrolled + conversion over the outcome.
 */
/**
 * Leads on the Overview (owner 2026-11-18) — three columns, every row "No. (%)" and every % of ALL new leads, so each
 * column adds up to 100%: ช่องทาง (where from) · Test / Trial (which way they went, + not booked yet) · Result
 * (enrolled · lost · still talking; the headline = Conversion rate).
 */
function LeadOverview({ d, cmp }: { d: ReportData; cmp?: Cmp }) {
  const l = d.leadSummary
  const total = l.total
  const pct = (n: number) => fmtPct(total ? n / total : null)
  const src = new Map(d.crm.sources.map((s) => [s.source, s.leads]))
  const path = (k: string) => d.crm.paths.find((p) => p.key === k)?.leads ?? 0
  const booked = path("test") + path("trial") + path("both")
  const enrolled = d.crm.funnel[d.crm.funnel.length - 1].count
  const lost = d.crm.lost.reduce((a, x) => a + x.count, 0)
  const still = Math.max(0, total - enrolled - lost)
  const SOURCES = ["facebook", "line", "website", "walkin", "phone", "referral"] as const
  // best channels first, "other" always last
  const ranked = [...[...SOURCES].sort((a, b) => (src.get(b) ?? 0) - (src.get(a) ?? 0)), "other" as const]
  const [allSources, setAllSources] = useState(false)
  const row = (label: string, n: number, color: string, tone?: string) => (
    <li key={label} className="grid grid-cols-[1fr_3.5rem_2.25rem_3rem] items-center gap-2 border-t py-1.5 first:border-t-0">
      <span className="truncate text-muted-foreground">{label}</span>
      <ShareBar value={total ? n / total : 0} color={color} />
      <span className={cn("text-right font-medium tabular-nums", tone)}>{fmtNum(n)}</span>
      <span className="text-right text-xs text-muted-foreground tabular-nums">{pct(n)}</span>
    </li>
  )
  const head = (title: React.ReactNode, big: React.ReactNode, sub: React.ReactNode) => (
    <div>
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="mt-0.5 flex items-baseline gap-1.5">{big}</p>
      <p className="flex h-6 items-center text-2xs text-muted-foreground">{sub}</p>
    </div>
  )
  const num = (v: string, tone?: string) => <span className={cn("text-3xl font-semibold tabular-nums", tone)}>{v}</span>
  // owner 2026-11-18: the change of each headline against the compared stretch — counts → the difference, the rate → points
  const ok = d.comparable
  const tail = cmp?.label ? <span>{cmp.label}</span> : null
  const totalDelta = <>{dCount(cmp, ok, total, l.prev.total)} {tail}</>
  const enrolledDelta = <>{dCount(cmp, ok, enrolled, l.prev.enrolled)} {tail}</>
  const convDelta = <>{dPts(cmp, ok, l.conversion, l.prev.conversion)} {tail}</>
  const why = (text: string) => <InfoTip text={text} />
  return (
    <div className="grid gap-5 lg:grid-cols-3 lg:gap-0 lg:divide-x">
      <div className="space-y-3 lg:pr-6">
        {head(tx("ช่องทาง"), <>{num(fmtNum(total))}<span className="text-sm text-muted-foreground">({pct(total)})</span></>, totalDelta)}
        <ul className="text-sm">{(allSources ? ranked : ranked.slice(0, 3)).map((k) => row(tx(LEAD_SOURCE_LABEL[k]), src.get(k) ?? 0, HUE.indigo.hex))}</ul>
        {/* owner 2026-11-18: the top 3 channels, the rest on a click */}
        <Button variant="link" size="inline" type="button" onClick={() => setAllSources((o) => !o)} className="text-xs text-primary hover:underline">
          {allSources ? tx("แสดงน้อยลง") : tx("แสดงทั้งหมด ({0} ช่องทาง)", [ranked.length])}
        </Button>
      </div>
      <div className="space-y-3 lg:px-6">
        {head("Test / Trial", <>{num(fmtNum(booked))}<span className="text-sm text-muted-foreground">({pct(booked)})</span></>, tx("นัดทั้ง Test และ Trial {0} ราย — นับในทั้งสองแถว", [fmtNum(path("both"))]))}
        <ul className="text-sm">
          {row("Test", path("test") + path("both"), tagHex("leadStage", "test"))}
          {row("Trial", path("trial") + path("both"), tagHex("leadStage", "trial"))}
          {path("direct") > 0 && row(tx("สมัครเลย (ไม่นัด)"), path("direct"), tagHex("leadStage", "closing"))}
          {row(tx("ยังไม่ได้นัด"), path("none"), HUE.gray.hex)}
        </ul>
      </div>
      <div className="space-y-3 lg:pl-6">
        {head(
          // owner 2026-11-18: the two names are the caption (no "ผล" word) — each above its own number, the rate on the outer edge
          <span className="flex justify-between gap-3">
            <span className="flex items-center gap-1">{tx("คนสมัครแล้ว")}{why(tx("จาก Lead ใหม่ {0} ราย", [fmtNum(total)]))}</span>
            <span className="flex items-center gap-1">Conversion rate{why(tx("สมัคร ÷ Lead ใหม่ทั้งหมด"))}</span>
          </span>,
          <span className="flex w-full items-baseline justify-between gap-3">{num(fmtNum(enrolled), "text-success")}{num(fmtPct(l.conversion), "text-primary")}</span>,
          <span className="flex w-full justify-between gap-3"><span className="flex items-center gap-1">{enrolledDelta}</span><span className="flex items-center gap-1">{convDelta}</span></span>)}
        <ul className="text-sm">
          {row(tx("สมัครแล้ว"), enrolled, tagHex("leadStage", "enrolled"), "text-success")}
          {row(tx("หลุด (Lost rate)"), lost, tagHex("leadStage", "archived"), "text-danger")}
          {row(tx("ยังคุยอยู่"), still, tagHex("leadStage", "contact"))}
        </ul>
      </div>
    </div>
  )
}

/** who turns leads into students (owner 2026-10-21: on the Operations tab) — like "ครอบครัวทั้งหมด": two halves, top 10 first */
function MembersConversion({ d }: { d: ReportData }) {
  const l = d.leadSummary
  const [all, setAll] = useState(false)
  const shown = all ? l.members : l.members.slice(0, 10)
  const half = shown.length > 5 ? Math.ceil(shown.length / 2) : shown.length
  const parts = half < shown.length ? [shown.slice(0, half), shown.slice(half)] : [shown]
  return (
    <div className="space-y-1.5">
        {l.members.length === 0 ? <Empty /> : (
          <div className={cn("grid", parts.length > 1 && "lg:grid-cols-2 lg:divide-x")}>
            {parts.map((part, c) => (
              <div key={c} className={cn(parts.length > 1 && (c ? "lg:pl-6" : "lg:pr-6"))}>
                <table className="w-full text-sm">
                  <thead className={cn("text-xs text-muted-foreground", c > 0 && "max-lg:hidden")}><tr>
                    <th className="text-left font-normal">{tx("ชื่อ")}</th><th className="text-left font-normal">Role</th>
                    <th className="w-12 text-right font-normal">Lead</th><th className="w-14 text-right font-normal">{tx("สมัคร")}</th><th className="w-36 pl-4 text-left font-normal">Conversion</th>
                  </tr></thead>
                  <tbody>{part.map((m, i) => (
                    <tr key={m.staffId ?? "none"} className="border-t">
                      <td className="py-1.5"><span className="flex items-center gap-2"><Rank n={c * half + i + 1} />{m.staff ? <span className="truncate font-medium">{m.staff.nickname}</span> : <span className="truncate text-muted-foreground">{tx("ยังไม่มีผู้ดูแล")}</span>}</span></td>
                      <td className="py-1.5"><span className="flex flex-wrap gap-1">{(m.staff?.roles ?? []).filter((r) => r !== "developer" && r !== "driver").map((r) => <RoleChip key={r} role={r as keyof typeof ROLE_TONE} className="text-2xs" />)}</span></td>
                      <td className="text-right tabular-nums">{m.leads}</td>
                      <td className="text-right text-success tabular-nums">{m.enrolled}</td>
                      <td className="pl-4"><span className="flex items-center gap-2"><ShareBar value={m.conversion ?? 0} color="#be123c" /><span className="w-10 shrink-0 text-right tabular-nums">{fmtPct(m.conversion)}</span></span></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ))}
          </div>
        )}
        {l.members.length > 10 && (
          <Button variant="link" size="inline" type="button" onClick={() => setAll(!all)} className="mt-1 text-xs text-primary hover:underline">
            {all ? tx("แสดงน้อยลง") : tx("แสดงทั้งหมด ({0} คน)", [l.members.length])}
          </Button>
        )}
      </div>
  )
}

/** NPS on the overview (owner 2026-10-21) — the latest survey round */
function NpsOverview({ d }: { d: ReportData }) {
  // the survey of the chosen year; while the year is running and its round has not come yet, the latest round
  const year = d.surveyYears.includes(d.monthly.year) ? d.monthly.year : d.isCurrentYear ? d.surveyYears[0] : undefined
  if (year === undefined) return d.surveyYears.length ? <Panel title="NPS" sub={tx("ปี {0}", [yearOf(d.monthly.year)])}><Empty>{tx("ไม่มีแบบสอบถามของปีนี้")}</Empty></Panel> : null
  const cur = d.surveyOf(year)
  return <NpsCard year={year} responses={cur.responses.filter(Survey.isCurrent)} s={cur.summary} p={d.surveyOf(year - 1).summary} />
}

/** owner 2026-10-21/22: the NPS card — score, who'd recommend us, why they scored as they did and the one thing they'd
 *  most like improved (the questions of the school's real form). One card: the Overview and the Satisfaction tab
 *  (with its year / subject / grade filter) show this same card. */
function NpsCard({ year, responses, s, p }: { year: number; responses: SurveyResponse[]; s: ReturnType<typeof Survey.summarize>; p: ReturnType<typeof Survey.summarize> }) {
  return (
    <Panel title="NPS" hint={tx("แบบสอบถามผู้ปกครองปี {0} · แนะนำ 9–10 · เฉยๆ 7–8 · ไม่แนะนำ 0–6", [yearOf(year)])}>
      {/* owner 2026-10-22: the score across the full width on top · below: why they scored (left) and the one thing to improve (right) */}
      <NpsScore nps={s.nps} prev={p.nps} responses={responses} />
      {/* owner 2026-10-22: both sides are the same ranked list (same rows, bar size, spacing) — reasons' bars split by NPS group */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:gap-0 lg:divide-x">
        <div className="lg:pr-6">
          <TopList title={tx("เหตุผลที่ให้คะแนน")} hint={tx("เลือกได้หลายข้อ · สีในแถบ = กลุ่มที่เลือกเหตุผลนั้น (แนะนำ / เฉยๆ / ไม่แนะนำ) · ชี้ “อื่นๆ” เพื่อดูข้อความ")} wide top={7}
            icon={<span className="size-2.5 rounded-full" style={{ background: `conic-gradient(${NPS_HEX.promoter} 0 33%, ${NPS_HEX.passive} 0 66%, ${NPS_HEX.detractor} 0)` }} />}
            rows={s.reasons.map((r) => ({ label: tx(r.label), value: r.total, parts: [{ value: r.promoter, color: NPS_HEX.promoter }, { value: r.passive, color: NPS_HEX.passive }, { value: r.detractor, color: NPS_HEX.detractor }],
              hover: r.key === "other" && s.reasonOther.length ? <OtherTexts texts={s.reasonOther} /> : undefined }))} />
        </div>
        <div className="lg:pl-6">
          <TopList title={tx("อยากให้ปรับปรุงมากที่สุด")} hint={tx("เลือกได้ 1 ข้อต่อครอบครัว · ชี้ “อื่นๆ” เพื่อดูข้อความ")} icon={<span className="size-2.5 rounded-full" style={{ background: NPS_HEX.passive }} />} color={NPS_HEX.passive} wide top={7}
            rows={s.improve.map((x) => ({ label: tx(x.label), value: x.count, hover: x.key === "other" && s.improveOther.length ? <OtherTexts texts={s.improveOther} /> : undefined }))} />
        </div>
      </div>
    </Panel>
  )
}

/** Ranked branch rows split into two columns once there are more than five — same layout as revenue by branch. */
function SplitRanks<T extends { id: string; name: string }>({ rows, cols }: { rows: T[]; cols: { label: string; cell: (r: T) => React.ReactNode }[] }) {
  const half = rows.length > 5 ? Math.ceil(rows.length / 2) : rows.length
  const parts = rows.length > 5 ? [rows.slice(0, half), rows.slice(half)] : [rows]
  return (
    <div className={cn("grid", parts.length > 1 && "sm:grid-cols-2 sm:divide-x")}>
      {parts.map((list, c) => (
        <div key={c} className={cn(parts.length > 1 && (c ? "sm:pl-6" : "sm:pr-6"))}><table className="w-full text-sm">
          <thead className={cn("text-xs text-muted-foreground", c > 0 && "max-sm:hidden")}>
            <tr><th className="text-left font-normal">{tx("สาขา")}</th>{cols.map((x) => <th key={x.label} className="text-right font-normal">{x.label}</th>)}</tr>
          </thead>
          <tbody>{list.map((r, i) => (
            <tr key={r.id} className="border-t">
              <td className="py-1.5"><span className="flex items-center gap-2"><Rank n={c * half + i + 1} /><span className="truncate">{nm(r.name)}</span></span></td>
              {cols.map((x) => <td key={x.label} className="text-right tabular-nums">{x.cell(r)}</td>)}
            </tr>
          ))}</tbody>
        </table></div>
      ))}
    </div>
  )
}


/** Branches ranked by revenue — two columns of five (like the ref) once there are more than five. */
function BranchRevenue({ rows }: { rows: ReportData["byBranch"] }) {
  if (!rows.some((r) => r.amount)) return <Empty />
  const half = rows.length > 5 ? Math.ceil(rows.length / 2) : rows.length
  const cols = rows.length > 5 ? [rows.slice(0, half), rows.slice(half)] : [rows]
  return (
    <div className={cn("grid", cols.length > 1 && "sm:grid-cols-2 sm:divide-x")}>
      {cols.map((list, c) => (
        <div key={c} className={cn(cols.length > 1 && (c ? "sm:pl-6" : "sm:pr-6"))}><table className="w-full text-sm">
          <thead className={cn("text-xs text-muted-foreground", c > 0 && "max-sm:hidden")}><tr><th className="text-left font-normal">{tx("สาขา")}</th><th /><th className="text-right font-normal">{tx("ยอด")}</th><th className="text-right font-normal">%</th></tr></thead>
          <tbody>{list.map((b, i) => (
            <tr key={b.id} className="border-t">
              <td className="py-2"><span className="flex items-center gap-2"><Rank n={c * half + i + 1} /><span className="truncate">{nm(b.name)}</span></span></td>
              <td className="w-1/4 px-2"><ShareBar value={b.share / (rows[0].share || 1)} /></td>
              <td className="pl-2 text-right tabular-nums">{fmtShort(b.amount)}</td>
              <td className="w-12 pl-2 text-right text-muted-foreground tabular-nums">{fmtPct(b.share)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ))}
    </div>
  )
}

function RevenueParts({ d, cmp }: { d: ReportData; cmp: Cmp }) {
  const parts = [[tx("ค่าเรียน"), d.rev.tuition, d.revPrev.tuition], [tx("ค่ารถ"), d.rev.bus, d.revPrev.bus], [tx("ค่าแรกเข้า / ค่าธรรมเนียม"), d.rev.advance, d.revPrev.advance], [tx("ค่าหนังสือ"), d.rev.book, d.revPrev.book], [tx("ใบลดหนี้ (หัก)"), -d.rev.credit, -d.revPrev.credit]] as const
  return (
    <ul className="divide-y text-sm">
      {parts.map(([label, now, before]) => (
        <li key={label} className="flex items-center gap-2 py-2">
          <span className="flex-1">{label}</span>
          {/* owner 2026-11-18: the change first, the amount on the card's edge — a fixed width on both so the columns line up */}
          <span className="w-16 text-right">{dPct(cmp, d.comparable, now, before, label.startsWith("ใบลดหนี้"))}</span>
          <span className={cn("w-28 text-right tabular-nums", now < 0 && "text-danger")}>{fmtMoney(now)}</span>
        </li>
      ))}
      <li className="flex items-center gap-2 py-2 font-semibold"><span className="flex-1">{tx("รวม")}</span><span className="w-16" /><span className="w-28 text-right tabular-nums">{fmtMoney(d.rev.total)}</span></li>
    </ul>
  )
}

function SubjectEngine({ d }: { d: ReportData }) {
  if (!d.bySubject.length) return <Empty />
  const total = d.bySubject.reduce((a, x) => a + x.amount, 0)
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[1fr_11rem]">
      <ul className="space-y-2 text-sm">
        {d.bySubject.map((x) => (
          <li key={x.subject} className="grid grid-cols-[6rem_2.5rem_1fr_4rem] items-center gap-2">
            {/* owner 2026-10-21: each subject in its own colour (Settings → System), as on the calendar */}
            <span className="flex items-center gap-1.5 truncate"><span className="size-2 shrink-0 rounded-full" style={{ background: subjectHex(x.subject) }} />{sj(x.subject)}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{fmtPct(x.share)}</span>
            <ShareBar value={x.share} color={subjectHex(x.subject)} />
            <span className="text-right tabular-nums">{fmtShort(x.amount)}</span>
          </li>
        ))}
      </ul>
      <Donut parts={d.bySubject.map((x) => ({ label: sj(x.subject), value: x.amount }))} colors={d.bySubject.map((x) => subjectHex(x.subject))} center={fmtShort(total)} sub={tx("ค่าเรียนทุกวิชา")} />
    </div>
  )
}

/** Families ranked by spend. `split` = two columns of ten + "ดูทั้งหมด" (owner 2026-10-05: no wide half-empty tables). */
function Families({ rows, split }: { rows: ReportData["families"]; split?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!rows.length) return <Empty />
  const list = split && !open ? rows.slice(0, 20) : rows
  const half = split && list.length > 10 ? Math.ceil(list.length / 2) : list.length
  const parts = half < list.length ? [list.slice(0, half), list.slice(half)] : [list]
  return (
    <div>
      <div className={cn("grid", parts.length > 1 && "lg:grid-cols-2 lg:divide-x")}>
        {parts.map((part, c) => (
          <div key={c} className={cn(parts.length > 1 && (c ? "lg:pl-6" : "lg:pr-6"))}>
            <table className="w-full text-sm">
              <thead className={cn("text-xs text-muted-foreground", c > 0 && "max-lg:hidden")}><tr><th className="text-left font-normal">{tx("ครอบครัว")}</th><th className="text-right font-normal">{tx("อายุลูกค้า")}</th><th className="text-right font-normal">{tx("ยอด")}</th><th className="text-right font-normal">{tx("ใบ")}</th><th className="text-right font-normal">{tx("ลูก")}</th></tr></thead>
              <tbody>{part.map((f, i) => (
                <tr key={f.key} className="border-t">
                  <td className="py-1.5"><span className="flex items-center gap-2"><Rank n={c * half + i + 1} /><span className="truncate">{nm(f.name)}</span></span></td>
                  <td className="w-20 text-right text-muted-foreground tabular-nums">{f.tenureMonths}  {tx("ด.")}</td>
                  <td className="w-20 text-right tabular-nums">{fmtShort(f.amount)}</td>
                  <td className="w-10 text-right tabular-nums">{f.invoices}</td>
                  <td className="w-10 text-right tabular-nums">{f.kids}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ))}
      </div>
      {split && rows.length > 20 && <Button variant="link" size="inline" type="button" onClick={() => setOpen((o) => !o)} className="mt-3 text-xs text-primary hover:underline">{open ? tx("ย่อเหลือ 20 อันดับ") : tx("ดูทั้งหมด {0} ครอบครัว", [rows.length])}</Button>}
    </div>
  )
}

/** "10h" → "10 ชม." / "10 hrs" / "10時間" (same keys as packageLabel, in the chosen language) */
const pkgName = (key: string) => { const m = key.match(/^(\d+)([hwm])$/); return m ? tx({ h: tx("{0} ชม."), w: tx("{0} สัปดาห์"), m: tx("{0} เดือน") }[m[2] as "h" | "w" | "m"], [m[1]]) : key }

const PACKAGE_TYPES = [{ suffix: "h", label: "รายชั่วโมง (Hourly)" }, { suffix: "w", label: "รายสัปดาห์ (Weekly)" }, { suffix: "m", label: "รายเดือน (Monthly)" }]

/**
 * Packages by type (owner 2026-10-01): Hourly / Weekly / Monthly in one table — a type header with its subtotal, then
 * its packages. A switch per type would leave Weekly/Monthly with 1–3 rows, so all three stay visible together.
 */
function PackageMix({ d }: { d: ReportData }) {
  if (!d.packages.length) return <Empty />
  const maxU = Math.max(1, ...d.packages.map((x) => x.units)), maxV = Math.max(1, ...d.packages.map((x) => x.amount))
  const groups = PACKAGE_TYPES.map((t) => {
    const list = d.packages.filter((x) => x.key.endsWith(t.suffix))
    return { ...t, list, units: list.reduce((a, x) => a + x.units, 0), amount: list.reduce((a, x) => a + x.amount, 0), share: list.reduce((a, x) => a + x.share, 0) }
  }).filter((g) => g.list.length)
  const cell = (x: number) => cn("h-8 rounded-md text-center tabular-nums", x > 0.55 && "text-primary-foreground")
  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* owner 2026-11-18: no split bar — the group rows and the %Mix column already say it */}
      <table className="w-full flex-1 border-separate border-spacing-0.5 text-sm">
        {/* owner 2026-11-18: the column-header row is the same height (h-6) as the matrix beside it, so both tables start level */}
        <thead className="text-xs text-muted-foreground"><tr><th className="h-6 text-left font-normal">{tx("แพ็กเกจ")}</th><th className="h-6 font-normal">{tx("จำนวน")}</th><th className="h-6 font-normal">{tx("รายได้")}</th><th className="h-6 text-right font-normal">%Mix</th></tr></thead>
        {groups.map((g, i) => (
          <tbody key={g.suffix}>
            <tr className="font-medium">
              <td className="pt-2 pb-1"><span className="flex items-center gap-1.5"><span className="size-2 shrink-0 rounded-full" style={{ background: donutColor(i) }} /><span className="sm:hidden">{g.label.match(/\(([^)]+)\)/)?.[1] ?? tx(g.label)}</span><span className="hidden sm:inline">{tx(g.label)}</span></span></td>
              <td className="pt-2 pb-1 text-center tabular-nums">{fmtNum(g.units)}</td>
              <td className="pt-2 pb-1 text-center tabular-nums">{fmtShort(g.amount)}</td>
              <td className="pt-2 pb-1 text-right tabular-nums">{fmtPct(g.share)}</td>
            </tr>
            {g.list.map((x) => (
              <tr key={x.key}>
                <td className="py-0.5 pl-3.5 text-muted-foreground">{pkgName(x.key)}</td>
                <td className={cell(x.units / maxU)} style={{ background: tint(x.units / maxU) }}>{fmtNum(x.units)}</td>
                <td className={cell(x.amount / maxV)} style={{ background: tint(x.amount / maxV) }}>{fmtShort(x.amount)}</td>
                <td className="text-right text-muted-foreground tabular-nums">{fmtPct(x.share)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

/** Bestselling packages (owner 2026-11-18): ONE card for "package × subject" and "package × grade" — a switch picks the
 *  rows (วิชา | ระดับชั้น), another picks the number (จำนวน = Volume | รายได้ = Value); both sit on the header's line. */
function BestsellerMatrix({ d }: { d: ReportData }) {
  const ps = d.packageSubject, pg = d.packageGrade
  const subjectNames = useStore((st) => st.system.subjectNames)
  const [dim, setDim] = useState<"subject" | "grade">("subject")
  const [metric, setMetric] = useState<"units" | "amount">("units")
  const t = dim === "subject" ? { rows: ps.subjects, cols: ps.keys, units: ps.units, amount: ps.amount } : { rows: pg.grades, cols: pg.keys, units: pg.count, amount: pg.amount }
  const has = t.rows.length > 0 && t.cols.length > 0
  return (
    <Panel title={dim === "subject" ? tx("แพ็กเกจ × วิชา") : tx("แพ็กเกจ × ระดับชั้น")} fill
      hint={dim === "subject" ? tx("วิชาไหนซื้อแพ็กแบบไหนมากสุด · เรียงวิชาที่ขายดีก่อน") : tx("แต่ละชั้นซื้อแพ็กแบบไหนมากสุด")}
      action={<div className="flex flex-wrap items-center gap-2">
        <Segmented value={dim} onChange={setDim} options={[{ value: "subject", label: tx("วิชา") }, { value: "grade", label: tx("ระดับชั้น") }]} />
        <Segmented value={metric} onChange={setMetric} options={[{ value: "units", label: tx("จำนวน") }, { value: "amount", label: tx("รายได้") }]} />
      </div>}>
      {has ? (
        // fixed columns (one label width, the rest equal) · rows fill the card · never shorter than the taller set (subjects 3 · grades 6+)
        <Heatmap rows={t.rows} cols={t.cols} corner={dim === "subject" ? tx("วิชา") : tx("ชั้น")} labelWidth="4.5rem" phoneLabelWidth="2.75rem" minRows={Math.max(ps.subjects.length, pg.grades.length)}
          rowLabel={(r) => dim === "subject"
            ? <span className="flex items-center gap-1.5 whitespace-nowrap" title={sj(r)}><span className="size-2 shrink-0 rounded-full" style={{ background: subjectHex(r) }} />{subjectAbbr(r, subjectNames)}</span>
            : nm(r)}
          colLabel={(k) => k /* owner 2026-11-18: 10h · 4w · 1m — h hour, w week, m month (the package key as it is, same in every language) */} value={(r, k) => (metric === "units" ? t.units(r, k) : t.amount(r, k))} fmt={metric === "units" ? fmtNum : fmtShort} />
      ) : <Empty />}
    </Panel>
  )
}

// ---------------- Revenue ----------------

const TH_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"]

/** owner 2026-12-02: Credit Course owed (still chased, by age) and bad debt apart — as of today, not the period filter */
function CreditOwedPanel({ branchIds }: { branchIds: string[] }) {
  const ents = useStore((s) => s.entitlements)
  const invoices = useStore((s) => s.invoices)
  const students = useStore((s) => s.students)
  const today = toDateStr(useNow(60_000))
  const owed = ents.filter((e) => e.credit && !e.invoiceId && branchIds.includes(students.find((x) => x.id === e.studentId)?.branchId ?? ""))
  const sum = creditSummary(owed, invoices, today)
  if (sum.chased === 0 && sum.badDebt === 0) return null
  const rows: [string, number][] = [["ยังไม่ถึงกำหนด", sum.notDue], ["ยังไม่มีกำหนดชำระ", sum.noDue], ["เลย 1–7 วัน", sum.over1to7], ["เลยเกิน 7 วัน", sum.over8plus]]
  return (
    <Panel title="Credit Course" hint={tx("เรียนก่อนจ่าย · ณ วันนี้ ไม่ตามตัวกรองช่วง")} sub={tx("ค้างชำระ {0}", [fmtMoney(sum.chased)])}>
      <dl className={`grid grid-cols-2 gap-3 sm:grid-cols-5 ${KPI_DIVIDED} max-sm:[&>*]:py-3`}>
        {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{tx(k)}</dt><dd className="text-lg font-semibold tabular-nums">{fmtMoney(v)}</dd></div>)}
        <div className="border-l border-border pl-3 max-sm:col-span-2 max-sm:border-l-0 max-sm:pl-0"><dt className="text-xs text-muted-foreground">{tx("หนี้เสีย (แยกจากยอดค้าง)")}</dt><dd className="text-lg font-semibold tabular-nums text-muted-foreground">{fmtMoney(sum.badDebt)}</dd></div>
      </dl>
    </Panel>
  )
}

function RevenueTab({ d, compare, periodLabel, cmp, branchIds }: { d: ReportData; compare: boolean; periodLabel: string; cmp: Cmp; branchIds: string[] }) {
  const ok = d.comparable
  const tail = cmp.label ? <span>{cmp.label}</span> : null
  const avg = (r: { total: number; invoices: number }) => (r.invoices ? r.total / r.invoices : null)
  return (
    <div className="space-y-4">
      <KpiGroup className={`grid grid-cols-2 gap-2 sm:grid-cols-4 ${KPI_DIVIDED}`}>
        <Kpi variant="tonal" label={tx("รายได้รวม")} value={fmtShort(d.rev.total)}
          info={d.isCurrentYear ? (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{tx("ตามวันนี้ · ไม่ตามตัวกรองด้านบน")}</p>
              {d.strip.map((p) => (
                <div key={p.key} className="flex items-center gap-3 tabular-nums">
                  <span className="min-w-24 flex-1">{tx(p.label)}</span>
                  <span className="w-16 text-right font-medium" title={fmtNum(p.value)}>{abbreviate(p.value) ?? fmtNum(p.value)}</span>
                  <span className="w-16 text-right"><Delta value={p.change} /></span>
                </div>
              ))}
            </div>
          ) : undefined} sub={<>{dPct(cmp, ok, d.rev.total, d.revPrev.total)} {tail}</>} />
        <Kpi variant="tonal" label={tx("ใบแจ้งหนี้ที่จ่ายแล้ว")} value={fmtNum(d.rev.invoices)} sub={<>{dCount(cmp, ok, d.rev.invoices, d.revPrev.invoices)} {tail}</>} />
        <Kpi variant="tonal" label={tx("นักเรียนที่จ่าย")} value={fmtNum(d.rev.students)} sub={<>{dCount(cmp, ok, d.rev.students, d.revPrev.students)} {tail}</>} />
        <Kpi variant="tonal" label={tx("เฉลี่ยต่อใบ")} value={fmtShort(d.rev.invoices ? d.rev.total / d.rev.invoices : 0)} sub={<>{dPct(cmp, ok, avg(d.rev), avg(d.revPrev))} {tail}</>} />
      </KpiGroup>
      {/* owner 2026-11-18: chart + KPIs + forecast + monthly numbers — one card */}
      <RevenueMonthsPanel d={d} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tx("ประเภทรายได้")} hint={`${periodLabel} ${cmp.label}`}><RevenueParts d={d} cmp={cmp} /></Panel>
        <Panel title="Subject Engine" hint={tx("รายได้ค่าเรียนแยกวิชา")} center><SubjectEngine d={d} /></Panel>
      </div>
      {compare && <Panel title={tx("รายได้ตามสาขา")} hint={tx("ทุกสาขาในขอบเขต")}><BranchRevenue rows={d.byBranch} /></Panel>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tx("แพ็กเกจขายดี")} hint={tx("จำนวน (Volume) vs รายได้ (Value)")} fill><PackageMix d={d} /></Panel>
        {/* owner 2026-11-18: package × grade and package × subject merged — one card, a switch between them */}
        <BestsellerMatrix d={d} />
      </div>
      <CreditOwedPanel branchIds={branchIds} />
      <Panel title={tx("ครอบครัวทั้งหมด")} hint={tx("{0} ครอบครัวที่จ่ายในช่วงนี้", [d.families.length])}>
        <Families rows={d.families} split />
      </Panel>
    </div>
  )
}

// ---------------- Students ----------------

function StudentsTab({ d, compare, cmp, onOpen }: { d: ReportData; compare: boolean; cmp: Cmp; onOpen: (id: string) => void }) {
  const f = d.studentFlow
  const net = f.newCount + f.returning - f.lost
  const name = (id: string) => d.students.find((x) => x.id === id)
  const events = d.events.filter((e) => e.kind !== "renewed" && e.date >= d.range.from && e.date <= d.range.to).reverse()
  const [listOpen, setListOpen] = useState(false)
  // owner 2026-12-08: the Sankey picture stays hidden until asked for — the numbers are always there; one switch for both cards
  const [showFlow, setShowFlow] = useState(false)
  const flowSwitch = <Button variant="outline" size="sm" type="button" aria-pressed={showFlow} onClick={() => setShowFlow((o) => !o)}><WorkflowIcon className="size-4" />{showFlow ? tx("ซ่อน Sankey") : tx("ดู Sankey")}</Button>
  return (
    <div className="space-y-4">
      <StudentStats d={d} cmp={cmp} />
      <ChurnCard d={d} />
      {/* owner 2026-11-18: the in/out flow (Sankey) lives here now — moved off the Overview, which shows the numbers alone */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel fill title={tx("การไหลเข้า–ออก · นักเรียน")} action={flowSwitch} hint={tx("แต่ละคนนับครั้งเดียว · ซ้าย = ต้นช่วง + เข้ามา · ขวา = ตอนนี้ · {0}", [periodLabelOf(d)])}>
          <StudentOverview d={d} periodLabel={periodLabelOf(d)} cmp={cmp} chart={showFlow} />
        </Panel>
        <Panel fill title={tx("การไหลเข้า–ออก · คอร์ส")} action={flowSwitch} hint={tx("นับทีละคอร์สที่นักเรียนถือ · {0}", [periodLabelOf(d)])}>
          <CourseOverview d={d} periodLabel={periodLabelOf(d)} cmp={cmp} chart={showFlow} />
        </Panel>
      </div>
      {/* owner 2026-10-07: what moved, not just how many — monthly in / out + the share of each in the period */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title={tx("ความเคลื่อนไหวรายเดือน")} hint={tx("ปี {0} · เหนือเส้น = เข้า (ใหม่ + กลับมาเรียน) · ใต้เส้น = ออก (Lost + Pause) · ชี้ที่เดือนเพื่อดูตัวเลข", [yearOf(d.monthly.year)])} fill>
          <MovementBars months={d.movementMonthly} current={d.isCurrentYear ? Number(d.today.slice(5, 7)) - 1 : -1} />
        </Panel>
        <Panel title={tx("สัดส่วนในช่วงนี้")} hint={periodLabelOf(d)} fill
          action={events.length > 0 && <Button variant="link" size="inline" type="button" className="text-xs text-primary hover:underline" onClick={() => setListOpen(true)}>{tx("ดูรายชื่อ ›")}</Button>}>
          <div className="flex flex-1 flex-col justify-center">
            <DonutLegend keepOrder stack title="" colors={MOVE_COLORS} center={`${net > 0 ? "+" : ""}${net}`} sub={tx("สุทธิ")}
              parts={[{ label: tx("ใหม่"), value: f.newCount }, { label: tx("กลับมาซื้อใหม่"), value: f.returning }, { label: "Pause", value: f.pauses }, { label: "Lost", value: f.lost }]} />
          </div>
        </Panel>
      </div>
      {compare && (
        <Panel title={tx("แยกตามสาขา")}>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-normal">{tx("สาขา")}</th><th className="text-right font-normal">Active</th><th className="text-right font-normal">{tx("ใหม่")}</th><th className="text-right font-normal">{tx("กลับมา")}</th><th className="text-right font-normal">Lost</th><th className="text-right font-normal">Pause</th><th className="text-right font-normal">Net</th></tr></thead>
            <tbody>{d.perBranch.map((b) => {
              const n = b.newCount + b.returning - b.lost
              return (
                <tr key={b.id} className="border-t">
                  <td className="py-1.5">{nm(b.name)}</td><td className="text-right tabular-nums">{b.active}</td>
                  <td className="text-right text-success tabular-nums">+{b.newCount}</td><td className="text-right text-success tabular-nums">+{b.returning}</td>
                  <td className="text-right text-danger tabular-nums">−{b.lost}</td><td className="text-right text-warning tabular-nums">{b.pauses}</td>
                  <td className={cn("text-right font-medium tabular-nums", n < 0 && "text-danger")}>{n > 0 ? "+" : ""}{n}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </Panel>
      )}
      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto lg:max-w-4xl">
          <DialogHeader><DialogTitle>{tx("ความเคลื่อนไหวนักเรียน")}</DialogTitle><DialogDescription>{tx("{0} รายการในช่วงนี้ · ล่าสุดอยู่บน · กดชื่อเพื่อเปิดข้อมูลนักเรียน", [events.length])}</DialogDescription></DialogHeader>
          <div className="grid gap-6 sm:grid-cols-3 sm:gap-0 sm:divide-x">
            {(["new", "returning", "lost"] as const).map((kind, c) => (
              <div key={kind} className={cn(c > 0 && "sm:pl-6", c < 2 && "sm:pr-6")}>
                <MoveList title={kind === "new" ? tx("ใหม่") : kind === "returning" ? tx("กลับมาซื้อใหม่") : "Lost"} tone={kind === "lost" ? "text-danger" : "text-success"}
                  rows={events.filter((e) => e.kind === kind).map((e) => ({ id: e.studentId, date: e.date, name: nm(name(e.studentId)?.nickname ?? "—"), grade: name(e.studentId)?.grade ?? "" }))} onOpen={(id) => { setListOpen(false); onOpen(id) }} />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {/* owner 2026-10-20: moved from the overview */}
      <DemandPanel d={d} />
      {/* owner 2026-12-08: under the Demand Heatmap */}
      <ExamProgress students={d.students} />
      <SchoolsPanel d={d} />
      <ExitPanelReport d={d} />
      <p className="text-xs text-muted-foreground">{tx("นักเรียนที่ Import จากระบบเดิมไม่นับเป็น \"ใหม่\" และไม่อยู่ใน Cohort (ไม่รู้วันที่เริ่มเรียนจริง)")}</p>
    </div>
  )
}

/**
 * "BKK  TL 11 · PP 5 · BN 5" — region + branch codes with counts (owner 2026-10-07: codes only, no full names or
 * business type on the row); hovering the line lists every branch in full.
 */
function SchoolWhere({ row, branches }: { row: SchoolRow; branches: Branch[] }) {
  const list = row.branches.map((b) => ({ ...b, br: branches.find((x) => x.id === b.id) }))
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className="block cursor-default truncate" />}>
        {row.regions.map((r) => <span key={r} className="mr-1 rounded bg-info-soft px-1 text-2xs font-semibold text-info-ink">{r}</span>)}
        {list.map((b, i) => <span key={b.id}>{i > 0 && " · "}{b.br?.code ?? "?"} <span className="tabular-nums">{b.count}</span></span>)}
      </HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="p-2.5">
        <table className="text-xs">
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td className="pr-2 font-semibold">{b.br?.code}</td>
                <td className="pr-3">{b.br ? `${nm(b.br.name)} · ${BUSINESS_SHORT[b.br.brand]} · ${b.br.province}` : b.id}</td>
                <td className="text-right tabular-nums">{tx("{0} คน", [b.count])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </HoverCardContent>
    </HoverCard>
  )
}

type SchoolView = "school" | "branch" | "region"
const SCHOOL_VIEWS: { key: SchoolView; label: string }[] = [{ key: "school", label: "โรงเรียน → สาขา" }, { key: "branch", label: "สาขา → โรงเรียน" }, { key: "region", label: "ภูมิภาค → โรงเรียน" }]

/**
 * โรงเรียนของนักเรียน (owner 2026-10-07) — three ways round: School → Branch (Region), Branch → School,
 * Region → School. Branch / Region views only show when the scope above has more than one of them.
 */
function SchoolsPanel({ d }: { d: ReportData }) {
  const branches = useStore((s) => s.branches)
  const [view, setView] = useState<SchoolView>("school")
  const x = d.schools
  const byBranch = schoolsByGroup(x, (id) => id)
  const byRegion = schoolsByGroup(x, (id) => branches.find((b) => b.id === id)?.province)
  const views = SCHOOL_VIEWS.filter((v) => v.key === "school" || (v.key === "branch" ? byBranch.length > 1 : byRegion.length > 1))
  const use = views.some((v) => v.key === view) ? view : "school"
  const top = x.rows[0]
  const known = x.students - x.unknown
  const pct = (n: number) => (known ? Math.round((n / known) * 100) : 0)
  return (
    <Panel title={tx("โรงเรียนของนักเรียน")} sub={tx("ตอนนี้")} hint={tx("นักเรียน Active ตอนนี้ ตามสาขาที่เลือก · ไม่ขึ้นกับช่วงเวลา · แก้ชื่อโรงเรียนได้ที่ข้อมูลนักเรียน")}
      action={views.length > 1 ? <Segmented value={use} onChange={setView} options={views.map((v) => ({ value: v.key, label: tx(v.label) }))} /> : undefined}>
      <div className="grid gap-6 lg:grid-cols-[14rem_1fr] lg:gap-0 lg:divide-x">
        <div className="grid grid-cols-3 gap-4 lg:grid-cols-1 lg:content-center lg:pr-6">
          <div><p className="text-xs text-muted-foreground">{tx("จำนวนโรงเรียน")}</p><p className="text-2xl font-semibold tabular-nums">{fmtNum(x.schools)}</p></div>
          <div><p className="text-xs text-muted-foreground">{tx("3 โรงเรียนแรก")}</p><p className="text-2xl font-semibold tabular-nums">{pct(x.rows.slice(0, 3).reduce((n, r) => n + r.value, 0))}%</p><p className="truncate text-xs text-muted-foreground" title={top?.label}>{top ? tx("มากสุด {0}", [top.label]) : "—"}</p></div>
          <div><p className="text-xs text-muted-foreground">{tx("ยังไม่ระบุโรงเรียน")}</p><p className={cn("text-2xl font-semibold tabular-nums", x.unknown > 0 && "text-warning")}>{fmtNum(x.unknown)}</p><p className="text-xs text-muted-foreground">{tx("จาก {0} คน", [fmtNum(x.students)])}</p></div>
        </div>
        <div className="min-w-0 lg:pl-6">
          {use === "school" && (
            <TopList title={tx("นักเรียนต่อโรงเรียน")} icon={<SchoolIcon className="size-4 text-muted-foreground" />} color="#0ea5e9" wide
              rows={x.rows.map((r) => ({ label: r.label, value: r.value, sub: <SchoolWhere row={r} branches={branches} /> }))} />
          )}
          {use === "branch" && <SchoolsByBranch groups={byBranch} branches={branches} />}
          {use === "region" && (
            <div className={cn("grid gap-6", byRegion.length > 1 && "sm:grid-cols-2 sm:gap-0 sm:divide-x")}>
              {byRegion.map((g, i) => (
                <div key={g.key} className={cn("min-w-0", byRegion.length > 1 && (i === 0 ? "sm:pr-6" : "sm:pl-6"))}>
                  <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="rounded bg-info-soft px-1.5 text-xs font-semibold text-info-ink">{g.key}</span>
                    <span className="text-sm">{tx("{0} คน · {1} โรงเรียน", [fmtNum(g.students), fmtNum(g.rows.length)])}</span>
                    <Top3 share={g.top3} />
                  </div>
                  <TopList title={tx("นักเรียนต่อโรงเรียน")} color="#0ea5e9" rows={g.rows} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Panel>
  )
}

/** "3 แรก 72%" — amber when over 60%: the group leans on a few schools (one school changing its hours hurts) */
function Top3({ share, bare }: { share: number; bare?: boolean }) {
  return <span className={cn("text-xs tabular-nums", share > 0.6 ? "font-medium text-warning" : "text-muted-foreground")} title={tx("สัดส่วนนักเรียนจาก 3 โรงเรียนแรก — เกิน 60% = พึ่งไม่กี่โรงเรียน")}>{bare ? fmtPct(share) : tx("3 แรก {0}", [fmtPct(share)])}</span>
}

/** Branch → School: one row per branch — its students, schools, top 3 schools; click a row for the whole list */
function SchoolsByBranch({ groups, branches }: { groups: SchoolGroup[]; branches: Branch[] }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <table className="w-full table-fixed text-sm">
      <colgroup><col style={{ width: "13rem" }} /><col style={{ width: "4.5rem" }} /><col style={{ width: "5rem" }} /><col /><col style={{ width: "5.5rem" }} /></colgroup>
      <thead className="text-xs text-muted-foreground">
        <tr className="[&>th]:pb-2 [&>th]:font-normal">
          <th className="text-left">{tx("สาขา")}</th><th className="text-right">{tx("นักเรียน")}</th><th className="text-right">{tx("โรงเรียน")}</th><th className="pl-4 text-left">{tx("3 โรงเรียนหลัก")}</th><th className="text-right">{tx("3 แรก")}</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => {
          const br = branches.find((b) => b.id === g.key)
          const isOpen = open === g.key
          return (
            <Fragment key={g.key}>
              <tr onClick={() => setOpen(isOpen ? null : g.key)} className="cursor-pointer border-t hover:bg-muted/40 [&>td]:h-11">
                <td className="truncate">
                  <ChevronDownIcon className={cn("mr-1 inline size-3.5 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} />
                  {br ? <>{br.code} {nm(br.name)} <span className="text-xs text-muted-foreground">({BUSINESS_SHORT[br.brand]} · {br.province})</span></> : g.key}
                </td>
                <td className="text-right tabular-nums">{fmtNum(g.students)}</td>
                <td className="text-right tabular-nums">{fmtNum(g.rows.length)}</td>
                <td className="truncate pl-4">{g.rows.slice(0, 3).map((r) => <span key={r.key} className="mr-1.5 inline-flex max-w-[12rem] items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs" title={r.label}><span className="truncate">{r.label}</span><b className="font-semibold tabular-nums">{r.value}</b></span>)}</td>
                <td className="text-right"><Top3 share={g.top3} bare /></td>
              </tr>
              {isOpen && (
                <tr><td colSpan={5} className="pb-4 pl-6"><TopList title={tx("ทุกโรงเรียนของสาขานี้")} color="#0ea5e9" rows={g.rows} wide /></td></tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

// ใหม่ · กลับมาเรียน · Pause · Lost — the student-flow tag colours (components/app/tags)
const MOVE_COLORS = [tagHex("studentFlow", "new"), tagHex("studentFlow", "returning"), tagHex("studentFlow", "paused"), tagHex("studentFlow", "lost")]
const periodLabelOf = (d: ReportData) => `${fmtDate(d.range.from)} – ${fmtDate(d.range.to)}`

/** Diverging monthly bars: in (new + returning) above the line, out (lost + long leave) below; hover = the numbers */
function MovementBars({ months, current }: { months: ReportData["movementMonthly"]; current: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const maxIn = Math.max(1, ...months.map((m) => (m ? m.newCount + m.returning : 0)))
  const maxOut = Math.max(1, ...months.map((m) => (m ? m.lost + m.pauses : 0)))
  const scale = Math.max(maxIn, maxOut)
  const h = (n: number) => `${(n / scale) * 100}%`
  const show = hover ?? current
  const m = months[show]
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="grid flex-1 grid-cols-12 gap-1.5 sm:gap-2.5" onMouseLeave={() => setHover(null)}>
        {months.map((x, i) => (
          <div key={i} onMouseEnter={() => setHover(i)} className={cn("flex min-h-56 flex-col rounded-lg px-0.5", (hover === i || (hover === null && i === current)) && "bg-muted/60")}>
            <div className="flex flex-1 flex-col justify-end">
              {x && <><div className="rounded-t-sm" style={{ height: h(x.returning), background: MOVE_COLORS[1] }} /><div style={{ height: h(x.newCount), background: MOVE_COLORS[0] }} className={cn(!x.returning && "rounded-t-sm")} /></>}
            </div>
            <div className="h-px bg-foreground/30" />
            <div className="flex flex-1 flex-col">
              {x && <><div style={{ height: h(x.lost), background: MOVE_COLORS[3] }} className={cn(!x.pauses && "rounded-b-sm")} /><div className="rounded-b-sm" style={{ height: h(x.pauses), background: MOVE_COLORS[2] }} /></>}
            </div>
            <p className={cn("mt-1 text-center text-2xs text-muted-foreground", i === current && "font-semibold text-foreground")}>{monthShort(i)}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl bg-muted/50 px-3 py-2 text-xs">
        <span className="font-medium">{monthShort(show)}</span>
        {m ? <>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: MOVE_COLORS[0] }} />{tx("ใหม่")} <b className="tabular-nums">+{m.newCount}</b></span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: MOVE_COLORS[1] }} />{tx("กลับมาซื้อใหม่")} <b className="tabular-nums">+{m.returning}</b></span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: MOVE_COLORS[3] }} />Lost <b className="tabular-nums">−{m.lost}</b></span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: MOVE_COLORS[2] }} />Pause <b className="tabular-nums">{m.pauses}</b></span>
          <span className="ml-auto">{tx("สุทธิ")} <b className={cn("tabular-nums", m.newCount + m.returning - m.lost < 0 ? "text-danger" : "text-success")}>{m.newCount + m.returning - m.lost > 0 ? "+" : ""}{m.newCount + m.returning - m.lost}</b></span>
        </> : <span className="text-muted-foreground">{tx("ยังไม่ถึงเดือนนี้")}</span>}
      </div>
    </div>
  )
}

/** One kind of student movement: newest ten, then "ดูทั้งหมด" */
function MoveList({ title, tone, rows, onOpen }: { title: string; tone: string; rows: { id: string; date: string; name: string; grade: string }[]; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const list = open ? rows : rows.slice(0, 10)
  return (
    <div>
      <p className="mb-2 flex items-baseline gap-2 text-sm font-medium">{title}<span className={cn("tabular-nums", tone)}>{rows.length}</span></p>
      {rows.length ? (
        <ul className="divide-y text-sm">{list.map((r, i) => (
          <li key={`${r.id}-${i}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-3 py-1.5">
            <span className="text-xs text-muted-foreground">{fmtDate(r.date)}</span>
            <Button variant="link" size="inline" type="button" className="truncate text-left hover:underline" onClick={() => onOpen(r.id)}>{nm(r.name)}</Button>
            <span className="text-right text-xs text-muted-foreground">{nm(r.grade)}</span>
          </li>
        ))}</ul>
      ) : <p className="text-xs text-muted-foreground">{tx("ไม่มี")}</p>}
      {rows.length > 10 && <Button variant="link" size="inline" type="button" onClick={() => setOpen((o) => !o)} className="mt-2 text-xs text-primary hover:underline">{open ? tx("ย่อเหลือ 10 รายการ") : tx("ดูทั้งหมด {0} รายการ", [rows.length])}</Button>}
    </div>
  )
}

// ---------------- Attendance (R2) ----------------

/** label · bar · value rows — the bar is the rate itself (0–100%) */
function RateRows({ rows, plain }: { rows: { key: string; label: React.ReactNode; rate: number | null; sub?: React.ReactNode; tone?: string }[]; plain?: boolean }) {
  if (!rows.length) return <Empty />
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-3">
          <span className="truncate">{r.label}</span>
          <span className="flex items-center gap-2"><ShareBar value={r.rate ?? 0} color={r.tone ?? (plain ? undefined : r.rate !== null && r.rate < 0.8 ? "#dc2626" : "#10b981")} />{r.sub && <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">{r.sub}</span>}</span>
          <span className={cn("text-right tabular-nums", !plain && r.rate !== null && r.rate < 0.8 && "font-medium text-danger")}>{fmtPct(r.rate)}</span>
        </li>
      ))}
    </ul>
  )
}

function AttendanceTab({ d, compare, cmp, onOpen }: { d: ReportData; compare: boolean; cmp: Cmp; onOpen: (id: string) => void }) {
  const a = d.attendanceTab
  const ok = a.comparable
  const name = (id: string) => d.students.find((x) => x.id === id)
  const days = [1, 2, 3, 4, 5, 6, 0].map((w) => a.byWeekday.find((r) => r.key === String(w)) ?? { key: String(w), present: 0, leave: 0, noQuota: 0, rate: null, sessions: 0 })
  return (
    <div className="space-y-4">
      <KpiGroup className={`grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 ${KPI_DIVIDED_3}`}>
        <Kpi variant="tonal" label={tx("อัตราเข้าเรียน")} value={fmtPct(a.total.rate)} tone="red" info={<TipFacts title={tx("อัตราเข้าเรียน")} value={fmtPct(a.total.rate)}
          rows={[{ label: tx("เขียว"), value: tx("80% ขึ้นไป") }, { label: tx("แดง"), value: tx("ต่ำกว่า 80%") }, { label: tx("ข้อมูลเริ่ม"), value: `${fmtDate(a.since, { year: true })} ${tx("(คาบแรกในระบบ)")}` }]}
          measure={tx("มา ÷ (มา + ลา)")} />} emphasis={!!(a.total.rate !== null && a.total.rate < 0.8)} sub={dPts(cmp, ok, a.total.rate, a.prev.total.rate)} />
        <Kpi variant="tonal" label={tx("มา")} value={fmtNum(a.total.present)} tone="emerald" emphasis sub={dCount(cmp, ok, a.total.present, a.prev.total.present)} />
        <Kpi variant="tonal" label={tx("ลา")} value={fmtNum(a.total.leave)} tone="amber" emphasis sub={dCount(cmp, ok, a.total.leave, a.prev.total.leave, true)} info={<>{tx("ไม่หักโควตา")} {a.noQuota}</>} />
        <Kpi variant="tonal" label={tx("คาบยกเลิก")} value={fmtNum(a.cancelled.total)} sub={dCount(cmp, ok, a.cancelled.total, a.prev.cancelled.total, true)} info={<>{tx("นักเรียนได้รับผล")} {a.cancelled.students}</>} />
        <Kpi variant="tonal" label={tx("ยกเลิกเพราะครูลา")} value={fmtNum(a.cancelled.teacher)} tone="red" emphasis={!!(a.cancelled.teacher)} sub={dCount(cmp, ok, a.cancelled.teacher, a.prev.cancelled.teacher, true)} />
        <Kpi variant="tonal" label={tx("หยุดช่วงพิเศษ / อื่นๆ")} value={`${a.cancelled.period} / ${a.cancelled.other}`} />
      </KpiGroup>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tx("อัตราเข้าเรียนรายเดือน")} hint={tx("ปี {0}", [yearOf(d.monthly.year)])} center>
          <MonthBars height="h-28" thisYear={a.monthly.map((x) => (x === null ? null : Math.round(x * 1000) / 10))} lastYear={a.monthly.map(() => null)} lastLabel={null} current={d.isCurrentYear ? Number(d.today.slice(5, 7)) - 1 : -1} unit="%" />
        </Panel>
        <Panel title={tx("แยกตามวิชา")} center><RateRows rows={a.bySubject.map((r) => ({ key: r.key, label: sj(r.key), rate: r.rate, sub: tx("ลา {0}", [r.leave]) }))} /></Panel>
      </div>
      {/* owner 2026-10-05: pairs of similar length — branches | lowest classes, weekdays | frequent leavers */}
      <div className="grid gap-4 lg:grid-cols-2">
        {compare ? (
          <Panel title={tx("แยกตามสาขา")} hint={tx("ต่ำสุดอยู่บน")} fill>
            <RateRows rows={a.byBranch.map((r) => ({ key: r.key, label: nm(r.name), rate: r.rate, sub: `${r.present}/${r.present + r.leave}` }))} />
          </Panel>
        ) : (
          <Panel title={tx("แยกตามวัน")} fill>
            <RateRows rows={days.map((r) => ({ key: r.key, label: weekdayShort(Number(r.key)), rate: r.rate, sub: tx("{0} คาบ", [r.sessions]) }))} />
          </Panel>
        )}
        <Panel title={tx("คลาสที่เข้าเรียนต่ำสุด")} hint={compare ? tx("ต่ำสุดอยู่บน · บอกสาขา") : tx("ต่ำสุดอยู่บน")} fill><RateRows rows={a.byClass.slice(0, compare ? Math.max(10, a.byBranch.length) : 7).map((r) => ({ key: r.key, label: <span title={`${nm(r.name)} · ${r.branch}`}>{nm(r.name)}{compare && <span className="text-xs text-muted-foreground"> · {nm(r.branch)}</span>}</span>, rate: r.rate, sub: tx("ลา {0}", [r.leave]) }))} /></Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {compare && <Panel title={tx("แยกตามวัน")} fill><RateRows rows={days.map((r) => ({ key: r.key, label: weekdayShort(Number(r.key)), rate: r.rate, sub: tx("{0} คาบ", [r.sessions]) }))} /></Panel>}
        <Panel title={tx("นักเรียนลาบ่อย")} hint={tx("ลา ≥ 2 ครั้งในช่วงนี้ · เสี่ยงหลุด · กดชื่อเพื่อเปิด")} center className={compare ? "" : "lg:col-span-2"}>
          {a.leavers.length ? (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-normal">{tx("นักเรียน")}</th><th className="text-left font-normal">{tx("ชั้น")}</th><th className="text-right font-normal">{tx("มา")}</th><th className="text-right font-normal">{tx("ลา")}</th><th className="text-right font-normal">{tx("ไม่หักโควตา")}</th><th className="text-right font-normal">{tx("อัตรา")}</th></tr></thead>
              <tbody>{a.leavers.slice(0, 10).map((x) => (
                <tr key={x.studentId} className="border-t">
                  <td className="py-1.5"><Button variant="link" size="inline" type="button" className="hover:underline" onClick={() => onOpen(x.studentId)}>{nm(name(x.studentId)?.nickname ?? "—")}</Button></td>
                  <td className="text-muted-foreground">{nm(name(x.studentId)?.grade)}</td>
                  <td className="text-right tabular-nums">{x.present}</td>
                  <td className="text-right text-warning tabular-nums">{x.leave}</td>
                  <td className="text-right text-muted-foreground tabular-nums">{x.noQuota}</td>
                  <td className={cn("text-right tabular-nums", x.rate < 0.8 && "text-danger")}>{fmtPct(x.rate)}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <Empty>{tx("ไม่มีนักเรียนที่ลาบ่อยในช่วงนี้")}</Empty>}
        </Panel>
      </div>
    </div>
  )
}

// ---------------- Operations (R2) ----------------

const hrs = (min: number) => tx("{0} ชม.", [(min / 60).toLocaleString("th-TH", { maximumFractionDigits: 1 })])

const SHOW_TEACHER_HEALTH = false
const SHOW_MEMBERS_CONVERSION = false

function OperationsTab({ d, compare }: { d: ReportData; compare: boolean }) {
  // owner 2026-11-26: a Teacher (no office role) sees only their own Teacher Performance
  const me = useStore((s) => s.me())
  const teacherOnly = !me.roles.some((r) => OFFICE_ROLES.includes(r))
  const members = <Panel title="Members Conversion rate" hint={tx("Admin / ครูที่ดูแล Lead — ดูแลกี่ราย สมัครกี่ราย (ตามผู้ดูแลของ Lead) · Lead ที่เข้ามาในช่วงนี้")}><MembersConversion d={d} /></Panel>
  const o = d.operations
  const [onlyPartTime, setOnlyPartTime] = useState(false)
  const teachers = o.teachers.filter((t) => !onlyPartTime || t.staff?.partTime)
  const partTimeMin = o.teachers.filter((t) => t.staff?.partTime).reduce((a, t) => a + t.minutes, 0)
  const low = o.fill.filter((c) => c.students <= 1)
  const over = o.fill.filter((c) => c.fill > 1).sort((a, b) => b.fill - a.fill)
  const branchOf = (id: string) => nm(d.operations.rooms.find((b) => b.id === id)?.name ?? "")
  return (
    <div className="space-y-4">
      <KpiGroup className={`grid grid-cols-2 gap-2 sm:grid-cols-4 ${KPI_DIVIDED}`}>
        <Kpi variant="tonal" label={tx("ครูที่สอนในช่วงนี้")} value={fmtNum(o.teachers.filter((t) => t.sessions).length)} info={<TipFacts title={tx("ครูที่สอนในช่วงนี้")} value={fmtNum(o.teachers.filter((t) => t.sessions).length)}
          rows={[{ label: tx("นับเฉพาะ"), value: tx("คาบที่สอนจบแล้ว") }, { label: tx("ตั้งแต่"), value: `${fmtDate(o.since, { year: true })} ${tx("(คาบแรกในระบบ)")}` }]}
          measure={tx("ชั่วโมงสอนของครูหลัก ใช้คิดค่าสอน Part-time")} />} />
        <Kpi variant="tonal" label={tx("ชั่วโมงสอนรวม")} value={hrs(o.teachers.reduce((a, t) => a + t.minutes, 0))} />
        <Kpi variant="tonal" label={tx("ชั่วโมง Part-time")} value={hrs(partTimeMin)} tone="special" emphasis />
        <Kpi variant="tonal" label={tx("งานค้างของครู")} value={fmtNum(o.teachers.reduce((a, t) => a + t.unmarked + t.summariesPending, 0))} sub={<span>{tx("เช็คชื่อ + สรุปการเรียน")}</span>} />
      </KpiGroup>
      {/* owner 2026-10-21: moved here from the overview's lead section · owner 2026-11-26: HIDDEN for now (kept — switch SHOW_MEMBERS_CONVERSION on to bring it back) */}
      {SHOW_MEMBERS_CONVERSION && members}
      {/* owner 2026-11-19: Teacher Health hidden for now (kept below, switch SHOW_TEACHER_HEALTH on to bring it back); Teacher Performance (mock) replaces it */}
      <TeacherPerformance mine={teacherOnly} teachers={teacherOnly ? [me] : o.teachers.flatMap((t) => (t.staff ? [t.staff] : []))} today={d.today} />
      {SHOW_TEACHER_HEALTH && (
      <Panel title={tx("สุขภาพครู (Teacher Health)")} hint={tx("เรียงตามชั่วโมงสอน")}
        action={<label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Checkbox checked={onlyPartTime} onCheckedChange={(v) => setOnlyPartTime(v === true)} />  {tx("เฉพาะ Part-time")}</label>}>
        {teachers.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="text-left font-normal">{tx("ครู")}</th>{compare && <th className="text-left font-normal">{tx("สาขา")}</th>}<th className="text-right font-normal">{tx("คาบ")}</th><th className="text-right font-normal">{tx("ชั่วโมง")}</th><th className="text-right font-normal">{tx("นักเรียน")}</th><th className="text-right font-normal">{tx("อัตราเข้าเรียน")}</th><th className="text-right font-normal">{tx("ยังไม่เช็คชื่อ")}</th><th className="text-right font-normal">{tx("สรุปค้าง")}</th><th className="text-right font-normal">{tx("สรุปตรงเวลา")}</th><th className="text-right font-normal">{tx("สอนแทน")}</th><th className="text-right font-normal">{tx("ลา (คาบ)")}</th></tr>
              </thead>
              <tbody>{teachers.map((t) => (
                <tr key={t.teacherId} className="border-t">
                  <td className="py-1.5"><span className="flex items-center gap-1.5">{nm(t.staff?.nickname ?? "—")}{t.staff?.partTime && <span className="rounded-full bg-special-soft px-1.5 text-2xs text-special-ink">Part-time</span>}{t.staff && !t.staff.active && <span className="text-2xs text-muted-foreground">{tx("(ออกแล้ว)")}</span>}</span></td>
                  {compare && <td className="text-muted-foreground">{(t.staff?.branchIds ?? []).map(branchOf).filter(Boolean).join(", ") || "—"}</td>}
                  <td className="text-right tabular-nums">{t.sessions}</td>
                  <td className="text-right font-medium tabular-nums">{hrs(t.minutes)}</td>
                  <td className="text-right tabular-nums">{t.students}</td>
                  <td className={cn("text-right tabular-nums", t.rate !== null && t.rate < 0.8 && "text-danger")}>{fmtPct(t.rate)}</td>
                  <td className={cn("text-right tabular-nums", t.unmarked && "font-medium text-danger")}>{t.unmarked || "—"}</td>
                  <td className={cn("text-right tabular-nums", t.summariesPending && "font-medium text-warning")}>{t.summariesPending || "—"}</td>
                  <td className={cn("text-right tabular-nums", t.summariesOnTime !== null && t.summariesOnTime < 0.8 && "text-danger")}>{fmtPct(t.summariesOnTime)}</td>
                  <td className="text-right tabular-nums">{t.coverFor || "—"}</td>
                  <td className="text-right tabular-nums">{t.awaySessions || "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <Empty />}
      </Panel>
      )}
      {/* owner 2026-10-15: no teacher Workload here — comparing teachers on Reports is risky; it's on Staff, Director only */}
      {/* owner 2026-11-18: Room use removed — the class fill (with each class's day + time) is what matters */}
      <Panel title={tx("ความเต็มของคลาส")} sub={tx("ตอนนี้")} hint={tx("นักเรียน ÷ ขนาดที่แนะนำ (กลุ่ม 6 · เดี่ยว 3) · ว่างสุดอยู่บน · คนน้อย {0} · เกิน {1} คลาส", [low.length, over.length])} fill>
        <RateRows plain rows={[...over, ...o.fill.filter((c) => c.fill <= 1)].slice(0, Math.max(12, over.length)).map((c) => ({
          key: c.id, label: (
            <span className="flex flex-col" title={nm(c.name)}>
              <span className="truncate">{nm(c.name)}{compare && <span className="text-xs text-muted-foreground"> · {branchOf(c.branchId)}</span>}</span>
              <span className="text-2xs text-muted-foreground tabular-nums">{weekdayShort(c.weekday)} · {c.start}–{endTime(c.start, c.minutes)}</span>
            </span>
          ),
          rate: Math.min(1, c.fill), sub: `${c.students}/${c.capacity}`, tone: c.fill > 1 ? "#dc2626" : c.students <= 1 ? "#f59e0b" : undefined,
        }))} />
        <p className="mt-2 text-2xs text-muted-foreground"><span className="text-warning">■</span>  {tx("คนน้อย (≤ 1 คน) ·")} <span className="text-danger">■</span>  {tx("เกินขนาดแนะนำ (แสดงบนสุด)")}</p>
      </Panel>
    </div>
  )
}

// ---------------- Forecast / Cohort / CRM (R3) ----------------

/**
 * Monthly revenue in ONE card (owner 2026-11-18: the chart, the forecast and the monthly table were the same story).
 * Left: the chart with the three headline numbers under it. Right: every month of the year — actual this year, last year,
 * the change, and what is still expected (renewals at the recent rate + invoices waiting; hover for the split).
 * Always 12 rows, so the card never changes height with the month.
 */
function RevenueMonthsPanel({ d }: { d: ReportData }) {
  const [chartView, chartSwitch] = useChartView()
  const f = d.forecast
  const run = d.isCurrentYear
  const cur = run ? Number(d.today.slice(5, 7)) - 1 : -1
  const fb = forecastBreakdown(d)
  const { coming, actual: actualYtd } = fb
  const cy = d.monthly.compareYear
  const cmpTotal = d.monthly.lastYear.reduce<number>((a, v) => a + (v ?? 0), 0)
  const year = String(yearOf(d.monthly.year)), cmpName = cy === null ? "" : String(yearOf(cy))
  return (
    <Panel title={tx("รายได้รายเดือน")} sub={tx("ทั้งปี {0}", [year])} fill action={chartSwitch}
      hint={run ? tx("ปี {0} เทียบปีที่แล้ว · คาดการณ์ = ต่อคอร์สตามอัตรา 6 เดือนล่าสุด {1} + ใบแจ้งหนี้ที่ส่งแล้วรอจ่าย {2} ใบ + นักเรียนใหม่ตามอัตรา 3 เดือนล่าสุด", [yearOf(d.monthly.year), fmtPct(f.renewal), f.openCount]) : tx("ปี {0} · ทั้ง 12 เดือน (ยอดจริง)", [yearOf(d.monthly.year)])}>
      <div className="grid flex-1 gap-6 lg:grid-cols-2 lg:gap-0 lg:divide-x">
        <div className="flex flex-col gap-4 lg:pr-6">
          <MonthBars view={chartView} height="h-64" thisYear={d.monthly.thisYear} lastYear={d.monthly.lastYear} current={cur}
            thisLabel={year} lastLabel={cy === null ? null : cmpName}
            forecast={run ? f.byMonth.map((x) => x?.total ?? null) : undefined}
            currentLastYearToDate={run && cy !== null ? d.monthly.lastYearToDate : undefined}
            todayLabel={`${Number(d.today.slice(8)) === 1 ? "" : "1–"}${Number(d.today.slice(8))} ${fmtDate(d.today).split(" ")[1] ?? ""}`} />
          {/* owner 2026-11-18: one sum that reads left to right — real so far + still expected = the year. A year that is over has
              nothing left to expect: what it made, its monthly average, and (if compared) the other year */}
          <KpiGroup className="mt-auto grid grid-cols-1 gap-2 max-sm:grid-cols-3 max-sm:gap-0 max-sm:divide-x max-sm:divide-border/60 max-sm:[&>*:nth-child(n+2)]:pl-3 max-sm:[&>*:nth-child(-n+2)]:pr-3 sm:grid-cols-3">
            {run ? (
              <>
                <Kpi variant="tonal" label={tx("จริงสะสมปีนี้")} value={fmtShort(actualYtd)} />
                <Kpi variant="tonal" label={tx("+ คาดว่าจะเข้าอีก")} value={fmtShort(coming)} tone="primary" emphasis
                  info={tx("ต่อคอร์ส · ใบแจ้งหนี้รอจ่าย · นักเรียนใหม่ตามอัตรา 3 เดือนล่าสุด ({0} คน/เดือน ≈ {1}/เดือน)", [Math.round(f.newAvg.students), fmtShort(f.newAvg.perMonth)])} />
                <Kpi variant="tonal" label={tx("= ประมาณการทั้งปี")} value={fmtShort(actualYtd + coming)}
                  info={<ForecastTip title={tx("ประมาณการทั้งปี")} b={fb} />} />
              </>
            ) : (
              <>
                <Kpi variant="tonal" label={tx("รายได้ทั้งปี {0}", [year])} value={fmtShort(actualYtd)} />
                <Kpi variant="tonal" label={tx("เฉลี่ยต่อเดือน")} value={fmtShort(actualYtd / 12)} />
                {cy !== null && cmpTotal > 0 && <Kpi variant="tonal" label={tx("เทียบ {0}", [cmpName])} value={fmtShort(cmpTotal)} sub={<Delta value={cmpTotal ? Math.round(((actualYtd - cmpTotal) / cmpTotal) * 1000) / 10 : null} />} />}
              </>
            )}
          </KpiGroup>
        </div>
        <div className="flex flex-col lg:pl-6">
          <table className="w-full flex-1 text-sm">
            <thead className="text-xs text-muted-foreground"><tr>
              {/* owner 2026-11-18: the other year · the forecast · the change · what it really was (the number that matters, on the edge) */}
              <th className="text-left font-normal">{tx("เดือน")}</th>
              {cy !== null && <th className="text-right font-normal">{cmpName}</th>}
              {run && <th className="text-right font-normal">{tx("คาดการณ์")}</th>}
              {cy !== null && <th className="text-right font-normal">{tx("เปลี่ยนแปลง")}</th>}
              <th className="text-right font-normal">{tx("จริง")}</th>
            </tr></thead>
            <tbody>{TH_MONTHS.map((name, m) => {
              const a = d.monthly.thisYear[m], b = d.monthly.lastYear[m]
              const x = m >= cur ? f.byMonth[m] : null
              // the month in progress compares with the same days of the other year
              const base = m === cur ? d.monthly.lastYearToDate : b
              const change = a !== null && base ? Math.round(((a - base) / base) * 1000) / 10 : null
              return (
                <tr key={name} className={cn("border-t", m === cur && "bg-muted/40 font-medium")}>
                  <td className="py-1.5">{tx(name)}</td>
                  {cy !== null && <td className="text-right text-muted-foreground tabular-nums">{b ? fmtNum(b) : "—"}</td>}
                  {run && <td className="text-right tabular-nums" title={x ? tx("ต่อคอร์ส {0} + ใบรอจ่าย {1} + นักเรียนใหม่ {2}", [fmtNum(x.renewals), fmtNum(x.open), fmtNum(x.fresh)]) : undefined}>{x ? fmtNum(x.total) : "—"}</td>}
                  {cy !== null && <td className="text-right"><Delta value={change} /></td>}
                  <td className="text-right font-medium tabular-nums">{a === null ? "—" : fmtNum(a)}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      </div>
    </Panel>
  )
}

/** Why students left — from the exit form (owner 2026-10-05): reasons, the parents' scores, will they come back. */
/** the exit-form summary (owner 2026-12-08): NPS with its −100…+100 scale, will-they-come-back bars, the four topic scores — shown on the Reports card AND at the top of its popup */
function ExitSummary({ e }: { e: ReportData["exits"] }) {
  const SC = { teacher: tx("ครู"), content: tx("เนื้อหา"), admin: tx("แอดมิน"), value: tx("ความคุ้มค่า") } as const
  const scores = Object.values(e.scores).filter((x): x is number => x !== null)
  const avgScore = scores.length ? scores.reduce((a, x) => a + x, 0) / scores.length : null
  const back = Math.max(1, e.comeBack.yes + e.comeBack.maybe + e.comeBack.no)
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="flex items-center gap-1 text-xs text-muted-foreground">NPS
            <InfoTip text={<TipFacts title={tx("ผู้ปกครองแนะนำเราต่อไหม (NPS)")} value={e.nps === null ? "—" : `${e.nps > 0 ? "+" : ""}${e.nps}`}
              rows={[
                { label: "9–10 · " + tx("แนะนำ"), value: tx("นับเป็นบวก · {0} คน", [e.npsCount.pro]) },
                { label: "7–8 · " + tx("เฉยๆ"), value: tx("ไม่นับ แต่อยู่ในจำนวนที่ตอบ · {0} คน", [e.npsCount.pas]) },
                { label: "0–6 · " + tx("ไม่แนะนำ"), value: tx("นับเป็นลบ · {0} คน", [e.npsCount.det]) },
              ]}
              formula={{ labels: tx("(แนะนำ − ไม่แนะนำ) ÷ ที่ตอบข้อ NPS × 100"), values: `(${e.npsCount.pro} − ${e.npsCount.det}) ÷ ${e.npsCount.n} × 100 = ${e.nps === null ? "—" : e.nps}` }}
              measure={tx("ช่วง −100 ถึง +100 · ติดลบ = คนไม่แนะนำมากกว่า")} />} />
            <span>· {tx("{0} ครอบครัว", [e.answered])}</span>
          </p>
          <p className={cn("text-5xl font-semibold tabular-nums", e.nps !== null && e.nps < 0 ? "text-danger" : "text-success")}>{e.nps === null ? "—" : `${e.nps > 0 ? "+" : ""}${e.nps}`}</p>
          {e.nps !== null && (
            <div className="pt-1.5">
              <div className="relative h-2 rounded-full bg-gradient-to-r from-danger/30 via-muted to-success/30">
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-foreground/30" />
                <span className={cn("absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card", e.nps < 0 ? "bg-danger" : "bg-success")} style={{ left: `${(e.nps + 100) / 2}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-2xs tabular-nums text-muted-foreground"><span>−100</span><span>0</span><span>+100</span></div>
            </div>
          )}
        </div>
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{tx("จะกลับมาเรียนไหม")}</p>
          {([["yes", tx("จะกลับมา"), "bg-success", "text-success"], ["maybe", tx("อาจจะ"), "bg-warning", "text-warning"], ["no", tx("คงไม่"), "bg-muted-foreground/40", "text-muted-foreground"]] as const).map(([k, label, bar, txt]) => (
            <div key={k} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs">
              <span className={txt}>{label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full rounded-full", bar)} style={{ width: `${(e.comeBack[k] / back) * 100}%` }} /></span>
              <span className="text-right tabular-nums">{e.comeBack[k]}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs text-muted-foreground">{tx("คะแนนเฉลี่ยแต่ละหัวข้อ (เต็ม 5)")}{avgScore !== null && <span> · {tx("รวม")} {avgScore.toFixed(1)}</span>}</p>
        <div className="grid grid-cols-4">
          {(Object.keys(SC) as (keyof typeof SC)[]).map((k) => {
            const v = e.scores[k]
            /** 4+ happy · 3.5+ so-so · below unhappy (same faces as the parents' exit form) */
            const F = v === null ? null : v >= 4 ? { Icon: LaughIcon, ink: "text-success" } : v >= 3.5 ? { Icon: MehIcon, ink: "text-warning" } : { Icon: FrownIcon, ink: "text-danger" }
            return (
              <div key={k} className="min-w-0 border-l px-3 text-left first:border-l-0 first:pl-0">
                <p className="flex items-center gap-1.5 text-lg font-semibold tabular-nums">{F && <F.Icon className={cn("size-5", F.ink)} />}{v === null ? "—" : v.toFixed(1)}<span className="text-xs font-normal text-muted-foreground">/5</span></p>
                <p className="text-2xs text-muted-foreground">{SC[k]}</p>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
function ExitPanelReport({ d }: { d: ReportData }) {
  const e = d.exits
  const lossReasons = useStore((st) => st.system.lossReasons)
  const max = Math.max(1, ...e.reasons.map((r) => r.main + r.other))
  return (
    <div className="grid gap-4">
      {/* owner 2026-12-08: one card — the numbers on the left, why they left on the right */}
      <Panel title={tx("เหตุผลและคะแนนจากผู้ปกครองที่ออก")} hint={<TipFacts title={tx("นักเรียนที่ปิดการออกในช่วงนี้")} value={tx("{0} คน", [e.total])}
        rows={[{ label: tx("ผู้ปกครองตอบฟอร์ม"), value: tx("{0} ครอบครัว", [e.answered]) }, { label: tx("ไม่ตอบ"), value: tx("{0} คน", [e.noReply]) }]} measure={tx("จากฟอร์มแจ้งออก")} />} fill>
        <div className="grid gap-5 lg:grid-cols-2 lg:gap-0">
          <div className="flex min-w-0 flex-col lg:pr-6">
            <p className="mb-3 text-xs font-medium text-muted-foreground">{tx("คะแนนจากผู้ปกครอง")}</p>
            {e.answered ? (
              <div className="flex w-full flex-1 flex-col justify-between gap-5"><ExitSummary e={e} /></div>
            ) : <Empty>{tx("ยังไม่มีผู้ปกครองตอบฟอร์มแจ้งออกในช่วงนี้")}</Empty>}
          </div>
          <div className="flex min-w-0 flex-col border-t pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <p className="mb-3 text-xs font-medium text-muted-foreground">{tx("ทำไมนักเรียนออก")}</p>
                {e.reasons.length ? (
                  <ul className="space-y-2 text-sm">{e.reasons.map((r) => (
                    <li key={r.id} className="grid grid-cols-[minmax(0,15rem)_1fr_4.5rem] items-center gap-3 max-sm:grid-cols-[1fr_4.5rem] max-sm:gap-y-1">
                      <span className="truncate max-sm:col-span-2">{reasonLabel(r.id, lossReasons, uiLang())}</span>
                      <span className="flex h-2 overflow-hidden rounded-full bg-muted"><span className="bg-primary" style={{ width: `${(r.main / max) * 100}%` }} /><span className="bg-primary/30" style={{ width: `${(r.other / max) * 100}%` }} /></span>
                      {/* two fixed slots so the numbers line up: "+other" (muted, optional) then the main count */}
                      <HoverCard>
                        <HoverCardTrigger render={<span tabIndex={0} className="flex cursor-default items-baseline justify-end gap-1.5 text-xs tabular-nums outline-none" />}>
                          <span className="w-6 text-right text-muted-foreground">{r.other ? `+${r.other}` : ""}</span>
                          <span className="w-6 text-right text-sm font-medium">{r.main}</span>
                        </HoverCardTrigger>
                        <HoverCardContent side="top" align="end" className="w-auto text-xs">{tx("เหตุผลหลัก {0} · เหตุผลอื่นที่เลือกด้วย {1}", [r.main, r.other])}</HoverCardContent>
                      </HoverCard>
                    </li>
                  ))}</ul>
                ) : <Empty>{tx("ยังไม่มีนักเรียนที่ปิดการออกในช่วงนี้")}</Empty>}
                {e.reasons.length > 0 && <p className="mt-2 text-2xs text-muted-foreground">{tx("สีเข้ม = เหตุผลหลัก (ตัวเลขใหญ่) · สีอ่อน = เหตุผลอื่นที่เลือกด้วย (+ตัวเลขเล็ก)")}</p>}
          </div>
        </div>
          </Panel>
    </div>
  )
}

/** Cohort retention (owner's layout): branch × year joined, M0…M12; click a branch for the months it joined. */
/** a sticky-left cell of the cohort table — opaque in the panel colour, and its shadow fills the 2px gaps so the tiles never show between sticky cells */
const STK = "sticky z-10 bg-(--stk) shadow-[2px_0_0_0_var(--stk)]"

function CohortPanel({ d, compare }: { d: ReportData; compare: boolean }) {
  const [drill, setDrill] = useState<string | null>(null)
  // owner 2026-10-07: up to 24 months after joining — switch 12 / 24
  const [span, setSpan] = useState<12 | 24>(12)
  const branchName = (id: string) => nm(d.operations.rooms.find((b) => b.id === id)?.name ?? id)
  const rows = drill !== null || !compare
    ? d.cohortMonthly(drill).map((g) => ({ key: g.key, label: fmtMonthKey(g.key), sub: "", size: g.size, cells: g.cells, branch: "" }))
    : d.cohortByBranchYear.map((g) => { const [b, y] = g.key.split("|"); return { key: g.key, label: branchName(b), sub: String(yearOf(Number(y))), size: g.size, cells: g.cells, branch: b } })
  const months = Array.from({ length: span + 1 }, (_, n) => n)
  // the sticky widths: cohort label 3.75rem, or branch 6rem + year 2.5rem when comparing branches
  const branchMode = rows.some((r) => r.branch)
  const countLeft = branchMode ? "8.5rem" : "3.75rem"
  const avg = months.map((n) => { const xs = rows.filter((r) => r.cells[n] !== null); const size = xs.reduce((a, r) => a + r.size, 0); return size ? xs.reduce((a, r) => a + r.cells[n]! * r.size, 0) / size : null })
  return (
    <Panel title="Cohort Retention" hint={drill ? tx("{0} · แยกตามเดือนที่สมัคร", [branchName(drill)]) : compare ? tx("% นักเรียนที่ยังเรียนอยู่ N เดือนหลังสมัคร · สาขา × ปีที่สมัคร · กดสาขาเพื่อดูรายเดือน") : tx("% นักเรียนที่ยังเรียนอยู่ N เดือนหลังสมัคร · แยกตามเดือนที่สมัคร")}
      action={<span className="flex items-center gap-2">
        {drill && <Button variant="link" size="inline" type="button" className="text-xs text-primary" onClick={() => setDrill(null)}>{tx("‹ ทุกสาขา")}</Button>}
        <Segmented value={String(span) as "12" | "24"} onChange={(v) => setSpan(Number(v) as 12 | 24)} options={[{ value: "12", label: "12M" }, { value: "24", label: "24M" }]} />
      </span>}>
      {rows.length ? (
        // owner 2026-12-23: the left columns (cohort · people) stay put while the months scroll sideways; the cells paint the panel's own colour (--stk) so tiles slide under them
        <div className="overflow-x-auto [--stk:var(--background)] [[data-stripe=b]_&]:[--stk:color-mix(in_oklab,var(--background),var(--muted)_50%)]">
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <thead className="text-muted-foreground"><tr><th colSpan={2} className={cn(STK, "z-20 w-px px-1 text-left font-normal")} style={{ left: 0 }}>Cohort</th><th className={cn(STK, "z-20 w-px px-1 pl-1.5 text-right font-normal")} style={{ left: countLeft }}>{tx("คน")}</th>{months.map((n) => <th key={n} className="min-w-11 font-normal">M{n}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => {
                const first = i === 0 || rows[i - 1].branch !== r.branch || !r.branch
                // owner 2026-10-15: branch · year · people in their own columns — the years line up, whatever the name's length
                const group = r.branch ? rows.filter((x) => x.branch === r.branch).length : 1
                return (
                  <tr key={r.key}>
                    {r.branch ? <>
                      {first && (
                        <td rowSpan={group} className={cn(STK, "w-24 min-w-24 max-w-24 px-1 pr-3 align-top whitespace-nowrap")} style={{ left: 0 }}>
                          <Button variant="link" size="inline" type="button" className="h-7 text-left text-sm hover:underline" onClick={() => setDrill(r.branch)}>{r.label}</Button>
                        </td>
                      )}
                      <td className={cn(STK, "w-10 min-w-10 px-1 text-left text-muted-foreground tabular-nums")} style={{ left: "6rem" }}>{r.sub}</td>
                    </> : <td colSpan={2} className={cn(STK, "w-15 min-w-15 px-1 text-sm whitespace-nowrap")} style={{ left: 0 }}>{r.label}</td>}
                    <td className={cn(STK, "w-px px-1 pl-1.5 text-right text-muted-foreground tabular-nums")} style={{ left: countLeft }}>{r.size}</td>
                    {r.cells.slice(0, span + 1).map((c, n) => (
                      <td key={n} className={cn("h-7 rounded-md text-center tabular-nums", c !== null && c > 0.55 && "text-primary-foreground")} style={{ background: c === null ? "transparent" : tint(c) }}>{c === null ? "" : `${Math.round(c * 100)}%`}</td>
                    ))}
                  </tr>
                )
              })}
              <tr className="font-medium"><td colSpan={2} className={cn(STK, "px-1 pt-1")} style={{ left: 0 }}>{tx("เฉลี่ยรวม")}</td><td className={cn(STK, "px-1 pt-1 text-right tabular-nums")} style={{ left: countLeft }}>{rows.reduce((a, r) => a + r.size, 0)}</td>{avg.map((c, n) => <td key={n} className="pt-1 text-center tabular-nums">{c === null ? "" : `${Math.round(c * 100)}%`}</td>)}</tr>
            </tbody>
          </table>
        </div>
      ) : <Empty>{tx("ยังไม่มีนักเรียนที่สมัครผ่านระบบ")}</Empty>}
    </Panel>
  )
}

const fmtMonthKey = (k: string) => `${monthShort(Number(k.slice(5, 7)) - 1)} ${yearOf(Number(k.slice(0, 4))) % 100}`

function CrmTab({ d, compare, cmp }: { d: ReportData; compare: boolean; cmp: Cmp }) {
  const c = d.crm
  const lp = d.leadSummary.prev
  const ok = d.comparable
  const enrolled = c.funnel[c.funnel.length - 1]
  const days = c.sources.map((x) => x.medianDays).filter((x): x is number => x !== null).sort((a, b) => a - b)
  const lostTotal = c.lost.reduce((a, x) => a + x.count, 0)
  return (
    <div className="space-y-4">
      <KpiGroup className={`grid grid-cols-2 gap-2 sm:grid-cols-5 ${KPI_DIVIDED_3}`}>
        <Kpi variant="tonal" label={tx("Lead ใหม่")} value={fmtNum(c.funnel[0].count)} sub={dCount(cmp, ok, c.funnel[0].count, lp.total)} />
        <Kpi variant="tonal" label={tx("สมัครแล้ว")} value={fmtNum(enrolled.count)} tone="emerald" emphasis sub={dCount(cmp, ok, enrolled.count, lp.enrolled)} />
        <Kpi variant="tonal" label="Conversion" value={fmtPct(enrolled.ofAll)} sub={dPts(cmp, ok, enrolled.ofAll, lp.conversion)} />
        <Kpi variant="tonal" label={<><span className="max-sm:hidden">{tx("วันถึงสมัคร (มัธยฐาน)")}</span><span className="sm:hidden">{tx("วันถึงสมัคร")}</span></>} value={days.length ? tx("{0} วัน", [days[Math.floor(days.length / 2)]]) : "—"} />
        <div className="max-sm:col-span-2"><Kpi variant="tonal" label={tx("Lead ที่ยังเปิดอยู่")} value={fmtNum(c.open)} sub={<Link href="/crm" className="text-primary">{tx("ตอนนี้ · ไปหน้า CRM ›")}</Link>} /></div>
      </KpiGroup>
      {/* owner 2026-10-20: the funnel moved to the overview */}
      <Panel title={tx("Lead รายเดือน")} sub={tx("ทั้งปี {0}", [yearOf(d.monthly.year)])} hint={d.monthly.compareYear === null ? tx("ปี {0}", [yearOf(d.monthly.year)]) : tx("ปี {0} เทียบ {1}", [yearOf(d.monthly.year), yearOf(d.monthly.compareYear)])}>
          <MonthBars thisYear={c.monthly.thisYear} lastYear={c.monthly.lastYear} current={d.isCurrentYear ? Number(d.today.slice(5, 7)) - 1 : -1}
            thisLabel={String(yearOf(d.monthly.year))} lastLabel={d.monthly.compareYear === null ? null : String(yearOf(d.monthly.compareYear))} unit={tx(" ราย")} />
      </Panel>
      <Panel title={tx("Lead ที่หลุด")} hint={tx("ปิดไปที่ขั้นไหน · เพราะอะไร · จากคอร์ส/ครูไหน — ข้อมูลสำคัญ ดูก่อนแหล่งที่มา")}>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-0 lg:divide-x">
          <div className="lg:pr-8"><DonutLegend keepOrder title={tx("หลุดที่ขั้นไหน")} parts={c.lost.map((x) => ({ label: tx(x.label), value: x.count }))} center={fmtNum(lostTotal)} sub={tx("Lead ที่หลุด")} /></div>
          <div className="lg:pl-8"><DonutLegend title={tx("เหตุผล")} parts={c.lostReasons.map((x) => ({ label: x.reason, value: x.count }))} center={fmtNum(c.lostReasons.reduce((a, x) => a + x.count, 0))} sub={tx("มีเหตุผล")} /></div>
        </div>
        {/* owner 2026-11-18: which course + teacher the lost leads were lost from */}
        <div className="mt-6 grid gap-6 border-t pt-5 lg:grid-cols-2 lg:gap-0 lg:divide-x">
          <div className="lg:pr-8"><TopList title={tx("หลุดจากคอร์สไหน")} icon={<SchoolIcon className="size-4 text-muted-foreground" />} color={HUE.indigo.hex} rows={c.lostBy.byCourse.map((x) => ({ label: sj(x.subject), value: x.count }))} /></div>
          <div className="lg:pl-8"><TopList title={tx("หลุดจากครูไหน")} icon={<UserCheckIcon className="size-4 text-muted-foreground" />} color="#be123c" rows={c.lostBy.byTeacher.map((x) => ({ label: x.name, value: x.count }))} /></div>
        </div>
        {(c.competitors.length > 0 || c.wantedTimes.length > 0) && (
          <div className="mt-6 grid gap-6 border-t pt-5 lg:grid-cols-2 lg:gap-0 lg:divide-x">
            <div className="lg:pr-8"><TopList title={tx("ไปเรียนที่ไหนแทน")} icon={<SchoolIcon className="size-4 text-muted-foreground" />} color="#64748b" rows={c.competitors.map((x) => ({ label: nm(x.name), value: x.count }))} /></div>
            <div className="lg:pl-8"><TopList title={tx("เวลาที่ลูกค้าต้องการแต่เราไม่มี")} icon={<ClockIcon className="size-4 text-muted-foreground" />} color="#f59e0b" rows={c.wantedTimes.map((x) => ({ label: x.time, value: x.count }))} /></div>
          </div>
        )}
      </Panel>
      <Panel title={tx("แหล่งที่มา (Source)")} hint={tx("เรียงตามจำนวนที่สมัคร · รายได้ = เงินที่นักเรียนจาก Lead เหล่านี้จ่ายมาแล้วทั้งหมด")}>
        {c.sources.length ? (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-normal">{tx("แหล่ง")}</th><th className="text-right font-normal">Lead</th><th className="text-right font-normal">{tx("สมัคร")}</th><th className="w-1/4 px-2 text-left font-normal">Conversion</th><th className="text-right font-normal">{tx("วันถึงสมัคร")}</th><th className="text-right font-normal">{tx("รายได้")}</th></tr></thead>
            <tbody>{c.sources.map((x, i) => (
              <tr key={x.source} className="border-t">
                <td className="py-1.5"><span className="flex items-center gap-2"><Rank n={i + 1} />{tx(LEAD_SOURCE_LABEL[x.source as keyof typeof LEAD_SOURCE_LABEL] ?? x.source)}</span></td>
                <td className="text-right tabular-nums">{x.leads}</td>
                <td className="text-right text-success tabular-nums">{x.enrolled}</td>
                <td className="px-2"><span className="flex items-center gap-2"><ShareBar value={x.conversion ?? 0} /><span className="w-10 text-right text-xs tabular-nums">{fmtPct(x.conversion)}</span></span></td>
                <td className="text-right text-muted-foreground tabular-nums">{x.medianDays === null ? "—" : tx("{0} วัน", [x.medianDays])}</td>
                <td className="text-right tabular-nums">{fmtShort(x.revenue)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty />}
      </Panel>
      {compare && (
        <Panel title={tx("แยกตามสาขา")} hint={tx("Lead · สมัคร · Conversion")}>
          <SplitRanks rows={[...c.perBranch].sort((a, b) => b.enrolled - a.enrolled)} cols={[
            { label: "Lead", cell: (b) => b.leads },
            { label: tx("สมัคร"), cell: (b) => <span className="text-success">{b.enrolled}</span> },
            { label: "%", cell: (b) => fmtPct(b.conversion) },
          ]} />
        </Panel>
      )}
    </div>
  )
}

// ---------------- Satisfaction (yearly parent survey) ----------------

const NPS_HEX = { promoter: tagHex("npsGroup", "promoter"), passive: tagHex("npsGroup", "passive"), detractor: tagHex("npsGroup", "detractor") }

/** owner 2026-10-22: the NPS block is one component — the Overview's NPS card and the Satisfaction tab show it alike:
 *  the score, the change from last year, how many answered, then who'd recommend / is neutral / wouldn't */
function NpsScore({ nps, prev, responses }: { nps: number | null; prev: number | null; responses: SurveyResponse[] }) {
  const dNps = nps !== null && prev !== null ? nps - prev : null
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <p className={cn("text-4xl font-semibold tabular-nums", nps !== null && nps < 0 ? "text-danger" : "text-success")}>{nps === null ? "—" : `${nps > 0 ? "+" : ""}${nps}`}</p>
        <p className="pb-1 text-xs text-muted-foreground">{dNps === null ? tx("ปีก่อน —") : <span className="inline-flex items-center gap-1"><DeltaCount value={dNps} /><span>{tx("จากปีก่อน")}</span></span>}<span className="block">{tx("ตอบ {0} ครอบครัว", [responses.length])}</span></p>
      </div>
      <NpsSplit responses={responses} />
    </div>
  )
}

/** promoters / passives / detractors of a set of answers — the bar under an NPS */
function NpsSplit({ responses }: { responses: SurveyResponse[] }) {
  const v = responses.map((r) => r.answers.nps).filter((x): x is number => x !== null)
  const pro = v.filter((x) => x >= 9).length, pas = v.filter((x) => x >= 7 && x <= 8).length, det = v.filter((x) => x <= 6).length, n = Math.max(1, v.length)
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-muted">
        <span style={{ width: `${(pro / n) * 100}%`, background: NPS_HEX.promoter }} /><span style={{ width: `${(pas / n) * 100}%`, background: NPS_HEX.passive }} /><span style={{ width: `${(det / n) * 100}%`, background: NPS_HEX.detractor }} />
      </div>
      {/* owner 2026-10-22: a line drops from where each part starts, the label sits after it — number first, then the name */}
      <div className="flex text-xs">
        {(() => {
          const parts = ([[pro, NPS_HEX.promoter, "แนะนำ"], [pas, NPS_HEX.passive, "เฉยๆ"], [det, NPS_HEX.detractor, "ไม่แนะนำ"]] as const).filter(([c]) => c)
          return parts.map(([c, color, label], i) => {
            // the LAST part of a short bar is too narrow for its label — the label hangs off the card's edge. Pin it to the bar's right end instead (the line stays at the part's start)
            const edge = i === parts.length - 1 && (c / n) * 100 < 30
            return (
              <div key={label} className={cn("flex h-6 min-w-0 items-end border-l pl-1.5 whitespace-nowrap", edge && "relative")} style={{ width: `${(c / n) * 100}%`, borderColor: color, color }}>
                <span className={cn("leading-none", edge && "absolute right-0 bottom-0")}><span className="font-semibold tabular-nums">{c}</span> {tx(label)}</span>
              </div>
            )
          })
        })()}
      </div>
    </div>
  )
}

const SAT_LEVELS = [1, 2, 3, 4, 5] as const

/** each topic: one 100% bar split by how many answered 1…5 (red → emerald), the average on the right */
function SatisfactionBars({ rows }: { rows: { key: string; label: string; score: number | null; prev: number | null; levels: number[] }[] }) {
  return (
    <ul className="space-y-2.5 text-sm">{rows.map((r, idx) => {
      const n = r.levels.reduce((a, x) => a + x, 0) || 1
      return (
        // owner 2026-10-22: the same columns as the ranked lists (TopList wide) — rank · name · bar · number · small number line up across cards
        <li key={r.key} className="grid grid-cols-[1.25rem_minmax(0,18rem)_1fr_2rem_2.5rem] items-center gap-3">
          <Rank n={idx + 1} />
          <span className="truncate" title={r.label}>{r.label}</span>
          {/* owner 2026-10-22: the same bar size as the lists around it; the share of each answer is on hover */}
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">{r.levels.map((c, i) => c ? (
            <HoverCard key={i}>
              <HoverCardTrigger render={<span style={{ flex: c, background: tagHex("satisfaction", `l${i + 1}` as "l1") }} />} />
              <HoverCardContent side="top" className="w-auto text-sm">{r.label} · {i + 1} {tx(Survey.SCALE_LABEL[i + 1])} · {tx("{0} ครอบครัว", [c])} ({Math.round((c / n) * 100)}%)</HoverCardContent>
            </HoverCard>
          ) : null)}</div>
          <span className="text-right font-medium tabular-nums">{r.score?.toFixed(1) ?? "—"}</span>
          <span className="text-right text-xs text-muted-foreground tabular-nums">{r.prev?.toFixed(1) ?? ""}</span>
        </li>
      )
    })}</ul>
  )
}

/** what families typed under "อื่นๆ" — same text once with a count, scrolls past ~10 lines */
function OtherTexts({ texts }: { texts: string[] }) {
  const rows = groupComments(texts)
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{tx("ผู้ปกครองพิมพ์เอง {0} ข้อความ", [texts.length])}</p>
      <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1 text-sm">{rows.map((x) => (
        <li key={x.label} className="flex items-start justify-between gap-3"><span>{x.label}</span>{x.value > 1 && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">×{x.value}</span>}</li>
      ))}</ul>
    </div>
  )
}

const realText = (t: string) => !!t.trim() && !/^[-–.\s]+$/.test(t.trim())

/**
 * The yearly parent survey (owner 2026-10-05; 2026-10-21: the questions of the school's real form — NPS + why,
 * satisfaction on five topics, the one thing to improve, courses to open, a message to the school). Filter by the
 * subject / level of the children (the real form's Q1–Q2, filled in from the enrolment).
 */
type SatFilter = { year: number | null; subject: string; grade: string }

/** year · subject · grade (owner 2026-10-22: the year as a dropdown, subject and grade as two filters) */
function SatisfactionFilters({ d, f, onChange }: { d: ReportData; f: SatFilter; onChange: (f: SatFilter) => void }) {
  const phone = useIsPhone()
  const [open, setOpen] = useState(false)
  const year = f.year ?? d.surveyYears[0]
  if (year === undefined) return null
  const curAll = d.surveyOf(year)
  const opt = Survey.kidOptions(curAll.responses.filter(Survey.isCurrent))
  const yearSel = (cls: string) => <NativeSelect className={cls} aria-label={tx("ปี")} value={String(year)} onChange={(e) => onChange({ year: Number(e.target.value), subject: "", grade: "" })}
    options={d.surveyYears.map((y) => ({ value: String(y), label: `${tx("ปี")} ${yearOf(y)}` }))} />
  const subjectSel = (cls: string) => <NativeSelect className={cls} aria-label={tx("วิชา")} value={f.subject} onChange={(e) => onChange({ ...f, subject: e.target.value })} placeholder={tx("ทุกวิชา")} options={opt.subjects.map((x) => ({ value: x, label: sj(x) }))} />
  const gradeSel = (cls: string) => <NativeSelect className={cls} aria-label={tx("ชั้นเรียน")} value={f.grade} onChange={(e) => onChange({ ...f, grade: e.target.value })} placeholder={tx("ทุกชั้นเรียน")} options={opt.grades.map((x) => ({ value: x, label: x }))} />
  // owner 2026-12-23: on a phone the filter reads as text on the left and ONE round icon button on the right opens the three lists as a bottom sheet
  if (phone) {
    const changed = !!(f.subject || f.grade || (f.year !== null && f.year !== d.surveyYears[0]))
    return (
      <div className="space-y-1.5 py-1">
        <div className="flex items-center gap-3">
          {/* the survey note is the sub-line of the header, the same shape as the period filter (title + sub, button on the right) */}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{tx("ปี")} {yearOf(year)} · {f.subject ? sj(f.subject) : tx("ทุกวิชา")} · {f.grade || tx("ทุกชั้นเรียน")}</p>
            {cur(curAll)}
          </div>
          <MenuSheet open={open} onOpenChange={setOpen} title={tx("ตัวกรอง")} align="end" className="gap-4" bodyClassName="flex flex-col gap-4"
            trigger={(T) => (
              <T render={<Button variant="outline" size="icon" type="button" aria-label={tx("ตัวกรอง")} className="relative size-10 shrink-0 rounded-full" />}>
                <SlidersHorizontalIcon />
                {changed && <span className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background" />}
              </T>
            )}>
            <div className="space-y-1.5"><p className="text-xs text-muted-foreground">{tx("ปี")}</p>{yearSel("h-11 w-full")}</div>
            <div className="space-y-1.5"><p className="text-xs text-muted-foreground">{tx("วิชา")}</p>{subjectSel("h-11 w-full")}</div>
            <div className="space-y-1.5"><p className="text-xs text-muted-foreground">{tx("ชั้นเรียน")}</p>{gradeSel("h-11 w-full")}</div>
          </MenuSheet>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {yearSel("h-9 w-32")}
      {subjectSel("h-9 w-40")}
      {gradeSel("h-9 w-40")}
      {cur(curAll)}
    </div>
  )
}

function SatisfactionTab({ d, compare, f }: { d: ReportData; compare: boolean; f: SatFilter }) {
  const year = f.year ?? d.surveyYears[0] ?? null
  const group = f.subject || f.grade
  const [showAllCalls, setShowAllCalls] = useState(false)
  const families = useStore((st) => st.families)
  const branches = useStore((st) => st.branches)
  const staff = useStore((st) => st.staff)
  if (year === null) return <Empty>{tx("ยังไม่เคยส่งแบบสอบถามความพึงพอใจ — ส่งได้ที่ Settings › ระบบ")}</Empty>
  const curAll = d.surveyOf(year), prevAll = d.surveyOf(year - 1)
  const pick = (rs: SurveyResponse[]) => rs.filter(Survey.isCurrent).filter((r) => Survey.kidMatch(r, f))
  const rs = pick(curAll.responses), prs = pick(prevAll.responses)
  const s = Survey.summarize(rs, group ? 0 : curAll.summary.sent), p = Survey.summarize(prs, group ? 0 : prevAll.summary.sent)
  const topics = Survey.topicRanking(s)
  const prevTopic = (k: string) => Survey.topicRanking(p).find((x) => x.key === k)?.score ?? null
  const toCall = Survey.toCall(rs, d.today)
  // waiting first (oldest answer first), then the ones already called
  const unhappy = rs.filter((r) => Survey.isUnhappy(r.answers)).sort((a, b) => Number(!!a.followUp) - Number(!!b.followUp) || a.submittedAt.localeCompare(b.submittedAt))
  const fam = (id: string) => nm(families.find((f) => f.id === id)?.name ?? "—")
  const improveText = (r: SurveyResponse) => (r.answers.improve === "other" ? r.answers.improveOther : r.answers.improve ? tx(Survey.IMPROVE_LABEL[r.answers.improve]) : "—")
  const courses = groupComments(rs.map((r) => r.answers.wantCourses).filter(realText))
  const messages = (good: boolean) => groupComments(rs.filter((r) => good === !Survey.isUnhappy(r.answers)).map((r) => r.answers.message).filter(realText))
  const dNps = s.nps !== null && p.nps !== null ? s.nps - p.nps : null
  return (
    <div className="space-y-4">
      <KpiGroup className={`grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 ${KPI_DIVIDED_3}`}>
        <Kpi variant="tonal" label="NPS" value={s.nps === null ? "—" : `${s.nps > 0 ? "+" : ""}${s.nps}`} tone={s.nps !== null && s.nps < 0 ? "red" : "emerald"} emphasis sub={dNps === null ? <span>{tx("ปีก่อน —")}</span> : <span className="inline-flex items-center gap-1"><DeltaCount value={dNps} /><span className="max-sm:hidden">{tx("จากปีก่อน (")}{p.nps})</span><span className="sm:hidden">{tx("ปีก่อน")} {p.nps}</span></span>} />
        <Kpi variant="tonal" label={tx("ตอบแล้ว")} value={group ? String(s.responses) : `${s.responses}/${s.sent}`} sub={s.rate !== null ? <span>{fmtPct(s.rate)}</span> : undefined} />
        <Kpi variant="tonal" label={tx("พอใจเฉลี่ย 5 ด้าน")} value={s.overall === null ? "—" : s.overall.toFixed(1)} sub={<span>{tx("ปีก่อน")} {p.overall === null ? "—" : p.overall.toFixed(1)}</span>} />
        <Kpi variant="tonal" label={tx("ไม่แนะนำ (0–6)")} value={String(s.unhappy)} tone="red" emphasis={!!(s.unhappy)} sub={<span>{tx("โทรคุยภายใน 3 วัน")}</span>} />
        <Kpi variant="tonal" label={tx("ยังไม่ได้โทร")} value={String(toCall.length)} tone="red" emphasis={!!(toCall.some((x) => x.overdue))} sub={<span>{tx("เกิน 3 วัน")} {toCall.filter((x) => x.overdue).length}</span>} />
      </KpiGroup>
      {/* owner 2026-10-22: the NPS card is the Overview's own card (NPS · reasons · improve), filtered here */}
      <NpsCard year={year} responses={rs} s={s} p={p} />
      {/* owner 2026-10-22: satisfaction from low to high — each topic one 100% bar split by the five answers (a radar only
          showed the average) */}
      <Panel title={tx("ความพึงพอใจ 5 ด้าน")} hint={tx("แต่ละแถบ = ทุกครอบครัวที่ตอบข้อนั้น แบ่งตามระดับที่ตอบ 1–5 · ตัวเลขขวา = เฉลี่ย (ตัวเล็ก = ปีก่อน) · ต่ำสุดอยู่บน = ควรปรับก่อน · ชี้ที่สีเพื่อดูจำนวน")}
        action={<div className="flex flex-wrap justify-end gap-1.5">{SAT_LEVELS.map((l) => <span key={l} className={cn("rounded-full px-2 py-0.5 text-xs", tagChip("satisfaction", `l${l}`))}>{l} {tx(Survey.SCALE_LABEL[l])}</span>)}</div>}>
        {topics.length ? <SatisfactionBars rows={topics.map((t) => ({ key: t.key, label: tx(t.label), score: t.score, prev: prevTopic(t.key), levels: s.levels[t.key] }))} /> : <Empty />}
      </Panel>
      {/* owner 2026-10-22: no per-teacher card — the form rates "the teacher" once per family (the 5-topic row), it can't say which teacher */}
      <Panel title={tx("คอร์สที่อยากให้เปิดเพิ่ม")} sub={tx("รวม {0}", [courses.reduce((a, x) => a + x.value, 0)])} hint={tx("ผู้ปกครองพิมพ์เอง · ข้อความซ้ำรวมเป็นแถวเดียว · เกิน 8 แถวกด “ดูทั้งหมด”")}>
        <TopList color={NPS_HEX.passive} top={8} wide rows={courses} />
      </Panel>
      {compare && !group && (
        <Panel title={tx("NPS ตามสาขา")} hint={tx("ตัวเลขเล็ก = ปีก่อน · (ตอบ/ส่ง)")} fill>
          <SplitRanks rows={[...curAll.byBranch].sort((a, b) => (b.nps ?? -999) - (a.nps ?? -999))} cols={[
            { label: "NPS", cell: (b) => <span className={cn("font-medium", b.nps !== null && b.nps < 0 && "text-danger")}>{b.nps === null ? "—" : `${b.nps > 0 ? "+" : ""}${b.nps}`}<span className="ml-1 text-2xs font-normal text-muted-foreground">{prevAll.byBranch.find((x) => x.id === b.id)?.nps ?? "—"}</span></span> },
            { label: tx("ตอบ"), cell: (b) => <span className="text-xs text-muted-foreground">{b.n}/{b.sent}</span> },
          ]} />
        </Panel>
      )}
      {/* owner 2026-10-22: every unhappy family with where it stands — called (and what came of it) or still waiting */}
      <Panel title={tx("ผลการติดตามผู้ปกครองที่ไม่พอใจ")} sub={tx("{0} ครอบครัว · โทรแล้ว {1} · รอโทร {2}", [unhappy.length, unhappy.filter((r) => r.followUp).length, unhappy.filter((r) => !r.followUp).length])}
        hint={tx("ผู้ที่ให้คะแนนแนะนำ 0–6 · ต้องโทรคุยภายใน 3 วันหลังตอบ · โทรและบันทึกผลที่หน้า CRM")}>
        {unhappy.length ? (
          <>
          {/* owner 2026-12-23 (phone): one family = one block (name + status on top, score · what to improve · who called under it) instead of a 6-column table squeezed into 343px */}
          <ul className="divide-y sm:hidden">{unhappy.slice(0, showAllCalls ? undefined : 10).map((r) => {
            const overdue = !r.followUp && toCall.find((x) => x.r.id === r.id)?.overdue
            return (
              <li key={r.id} className="space-y-1 py-3 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{fam(r.familyId)}{compare && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{branches.find((b) => b.id === r.branchId)?.code}</span>}</span>
                  <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", r.followUp ? HUE.emerald.chip : overdue ? HUE.red.chip : HUE.amber.chip)}>
                    {r.followUp ? tx("โทรแล้ว") : overdue ? tx("เกิน 3 วัน") : tx("รอโทร")}
                  </span>
                </div>
                <p className="text-sm"><span className="mr-2 text-danger tabular-nums">{r.answers.nps ?? "—"}/10</span>{improveText(r)}</p>
                <p className="text-xs text-muted-foreground">{r.followUp ? `${nm(staff.find((x) => x.id === r.followUp!.by)?.nickname)} · ${fmtDate(r.followUp.at.slice(0, 10))}${r.followUp.note ? ` · ${r.followUp.note}` : ""}` : `${tx("ตอบเมื่อ")} ${fmtDate(r.submittedAt.slice(0, 10))}`}</p>
              </li>
            )
          })}</ul>
          <div className="overflow-x-auto max-sm:hidden">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-normal">{tx("ครอบครัว")}</th>{compare && <th className="px-3 text-left font-normal">{tx("สาขา")}</th>}<th className="px-3 text-right font-normal">{tx("แนะนำ")}</th><th className="px-3 text-left font-normal">{tx("อยากให้ปรับปรุง")}</th><th className="px-3 text-left font-normal">{tx("สถานะ")}</th><th className="px-3 text-left font-normal">{tx("โทรโดย")}</th><th className="text-left font-normal">{tx("ผลการคุย")}</th></tr></thead>
              <tbody>{unhappy.slice(0, showAllCalls ? undefined : 10).map((r) => {
                const overdue = !r.followUp && toCall.find((x) => x.r.id === r.id)?.overdue
                return (
                  <tr key={r.id} className="border-t align-middle [&>td]:py-2">
                    <td>{fam(r.familyId)}</td>
                    {compare && <td className="px-3 text-muted-foreground">{branches.find((b) => b.id === r.branchId)?.code}</td>}
                    <td className="px-3 text-right text-danger tabular-nums">{r.answers.nps ?? "—"}/10</td>
                    <td className="px-3">{improveText(r)}</td>
                    <td className="px-3 whitespace-nowrap">
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", r.followUp ? HUE.emerald.chip : overdue ? HUE.red.chip : HUE.amber.chip)}>
                        {r.followUp ? tx("โทรแล้ว") : overdue ? tx("เกิน 3 วัน") : tx("รอโทร")}
                      </span>
                    </td>
                    <td className="px-3 whitespace-nowrap text-muted-foreground">{r.followUp ? `${nm(staff.find((x) => x.id === r.followUp!.by)?.nickname)} · ${fmtDate(r.followUp.at.slice(0, 10))}` : `${tx("ตอบเมื่อ")} ${fmtDate(r.submittedAt.slice(0, 10))}`}</td>
                    <td className={r.followUp ? undefined : "text-muted-foreground"}>{r.followUp?.note ?? "—"}</td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
            {unhappy.length > 10 && <Button variant="link" size="inline" type="button" onClick={() => setShowAllCalls((o) => !o)} className="mt-2 max-sm:mt-1 text-xs text-primary hover:underline">{showAllCalls ? tx("ย่อเหลือ 10 รายการ") : tx("ดูทั้งหมด {0} รายการ", [unhappy.length])}</Button>}
          </>
        ) : <Empty>{tx("ไม่มีผู้ปกครองที่ไม่พอใจในปีนี้")}</Empty>}
      </Panel>
      <Panel title={tx("ข้อความถึงครูและสถาบัน")} hint={tx("แยกตามคะแนนแนะนำ · ข้อความซ้ำรวมเป็นแถวเดียว")}>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-0 lg:divide-x">
          {[true, false].map((good, c) => (
            <div key={String(good)} className={c ? "lg:pl-6" : "lg:pr-6"}>
              <TopList title={good ? tx("จากผู้ที่แนะนำ / เฉยๆ (7–10)") : tx("จากผู้ที่ไม่แนะนำ (0–6)")} icon={<span className="size-2.5 rounded-full" style={{ background: good ? NPS_HEX.promoter : NPS_HEX.detractor }} />} color={good ? NPS_HEX.promoter : NPS_HEX.detractor} wide rows={messages(good)} />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}

/** the send-out's dates behind an ⓘ */
function cur(c: { campaign?: SurveyCampaign }) {
  if (!c.campaign) return null
  const text = `${tx("ส่ง")} ${fmtDate(c.campaign.sentAt.slice(0, 10))} ${tx("· ปิดรับ")} ${fmtDate(c.campaign.to)} · ${tx("แบบสอบถามส่งปีละครั้ง จึงเลือกเป็นปี ไม่ใช้ช่วงเวลาด้านบน")}`
  // owner 2026-12-23: on a phone the note is its own line of text under the filters (not an ⓘ hanging beside them)
  return <><span className="max-sm:hidden"><InfoTip text={text} /></span><p className="truncate text-xs text-muted-foreground/70 sm:hidden">{`${tx("ส่ง")} ${fmtDate(c.campaign.sentAt.slice(0, 10))} ${tx("· ปิดรับ")} ${fmtDate(c.campaign.to)}`}</p></>
}

/** Same comment from many families → one row with a count (the survey has many identical short answers) */
function groupComments(texts: string[]) {
  const m = new Map<string, number>()
  for (const t of texts) { const k = t.trim(); m.set(k, (m.get(k) ?? 0) + 1) }
  return [...m].map(([label, value]) => ({ label: `“${label}”`, value })).sort((a, b) => b.value - a.value)
}

// ---------------- Needs attention ----------------

