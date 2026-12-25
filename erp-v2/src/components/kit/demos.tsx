"use client"

// One live demo per component in data/design-system.ts — the REAL components, mock data only (no store seed, no business data).
// Two places render these: /kit/preview (inside /kit's frames) and the Claude Artifact (scripts/design-export.mjs bundles this file).
import { Fragment, useState, type ReactNode, useEffect, useRef } from "react"
import {
  BookOpenIcon, DoorOpenIcon, DownloadIcon, LayoutGridIcon, ListIcon, LockIcon, PencilIcon, PlusIcon,
  SettingsIcon, Trash2Icon, UsersIcon,
} from "@/components/icons"
import { cn } from "@/lib/utils"
import { report } from "@/lib/feedback"
import { FilterBar, ListPage, PageHeader, RangeStepper, SEARCH_BOX, SearchBox, Segmented, ShowChip, Tabs, type SegmentOption } from "@/components/app/page-layout"
import { EntityPanel, FormShell, PanelBody, PanelFooter, PanelForm, PanelHeader, PanelMore } from "@/components/app/form-shell"
import { ColumnsMenu, DataTable, type Column } from "@/components/app/data-grid"
import { useSort } from "@/components/app/data-table"
import { Kpi } from "@/components/app/kpi"
import { FinanceKpi } from "@/components/dashboard/finance-kpi"
import { StatKpi } from "@/components/dashboard/stat-kpi"
import { LeadStageColumns } from "@/components/dashboard/lead-stages"
import { TrendCard } from "@/components/dashboard/trend-card"
import { MyPerformance } from "@/components/dashboard/my-performance"
import { Panel, StatTile } from "@/components/reports/charts"
import { useStore } from "@/store/store"
import { GradeChips } from "@/components/app/grade-chips"
import { PackageBadge, PACKAGE_LEGEND } from "@/components/app/package-badge"
import { Pill, RoleChip, SessionStateBadge } from "@/components/app/badges"
import { EntityTag } from "@/components/app/entity-tag"
import { HUE, TAG_HUE, tagChip } from "@/components/app/tags"
import { NativeSelect } from "@/components/app/native-select"
import { DateRangePicker } from "@/components/app/date-range-picker"
import { TimePicker } from "@/components/app/time-picker"
import { FilterChipGroup } from "@/components/app/filter-chip-group"
import { EditCell } from "@/components/app/inline-edit"
import { Empty } from "@/components/app/empty"
import { InfoTip, TipFacts } from "@/components/app/info-tip"
import { MathGate } from "@/components/app/math-gate"
import { notify, NotiToaster } from "@/components/app/noti"
import { Button } from "@/components/ui/button"
import { StateList, useHeldStates, type StateInfo } from "./state-list"
import { ButtonsDemo } from "./button-demo"
import { ListGallery } from "./list-gallery"
import { MenuDemo } from "./menu-demo"
import { SelectDemo } from "./select-demo"
import { ToggleDemo } from "./toggle-demo"
import { SessionCardDemo } from "./session-demo"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { CourseThumb } from "@/components/app/course-thumb"
import { Progress } from "@/components/ui/progress"
import type { SessionState } from "@/domain/rules/scheduling"

/** a labelled block so each state reads clearly */
function Demo({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <section className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>
    </section>
  )
}
const Stack = ({ children }: { children: ReactNode }) => <div className="space-y-5">{children}</div>
const noop = () => {}

/** Menu list — one row item, four heights */
function ListRowDemo() {
  useHeldStates()
  return <ListGallery />
}

function CardsDemo() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>การ์ดมาตรฐาน</CardTitle>
          <CardDescription>Card · CardHeader · CardContent · CardFooter</CardDescription>
          <CardAction><Button size="icon-s" variant="ghost" aria-label="ตั้งค่า"><SettingsIcon /></Button></CardAction>
        </CardHeader>
        <CardContent className="text-muted-foreground">เนื้อหาในการ์ด — มุมโค้ง เงานุ่ม ตามสไตล์ base-luma</CardContent>
        <CardFooter className="border-t"><Button size="s" variant="outline">ปุ่มใน footer</Button></CardFooter>
      </Card>
      <Card size="sm">
        <CardHeader><CardTitle>การ์ดเล็ก (size=sm)</CardTitle></CardHeader>
        <CardContent className="text-muted-foreground">ระยะในการ์ดแน่นขึ้น ใช้กับรายการหนาแน่น</CardContent>
      </Card>
      {/* the Reports card is a card too (owner 2026-12-24) */}
      <Panel title="นักเรียน" hint="การ์ดของหน้า Reports (Panel)" action={<Button variant="link" size="inline">ดูทั้งหมด ›</Button>}>
        <p className="text-sm text-muted-foreground">ตั้งแต่ต้นปี</p>
        <p className="text-3xl font-semibold tabular-nums">97 <span className="text-sm font-normal text-muted-foreground">คน</span></p>
      </Panel>
    </div>
  )
}

/** one example with its name and the size it is drawn at (measured, so it is never out of date) */
function Sized({ name, note, children, className }: { name: string; note: string; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState("")
  useEffect(() => {
    const el = box.current?.firstElementChild as HTMLElement | null
    if (!el) return
    const ro = new ResizeObserver(() => setSize(`${el.offsetWidth} × ${el.offsetHeight} px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs"><span className="font-medium">{name}</span><span className="text-muted-foreground tabular-nums">{size}</span></p>
      <p className="text-xs text-muted-foreground">{note}</p>
      <div ref={box} className="flex *:w-full">{children}</div>
    </div>
  )
}

/** a place in the app, with the cards used there */
function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-4 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
      {/* the Dashboard's own four columns and width, so each card is the size it really is */}
      <div className="grid max-w-279 grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </section>
  )
}

function KpiDemo({ part }: { part?: number }) {
  const me = useStore((s) => s.me())
  // grouped by where they are used, one of each (owner 2026-12-24)
  const groups = [
      <Group key="g0" title="Dashboard — แถวบนสุด" note="ตัวเลขที่เป็นอยู่ตอนนี้ แบ่ง 4 คอลัมน์">
        <Sized name="FinanceKpi" note="การเงิน · กว้าง 2 คอลัมน์" className="sm:col-span-2">
          <FinanceKpi received={299330} receivedN={42} waiting={64150} waitingN={11} soon={26350} soonN={5} late={44470} lateN={10} />
        </Sized>
        <Sized name="StatKpi" note="ลีด, รอต่อคอร์ส · 1 คอลัมน์">
          <StatKpi icon={UsersIcon} title="ลีดที่กำลังตาม" value={7} note="เข้ามาเดือนนี้ 10" footer={<LeadStageColumns stages={[{ key: "contact", label: "Contact", value: 2 }, { key: "test", label: "Test", value: 2 }, { key: "trial", label: "Trial", value: 3 }]} />} />
        </Sized>
      </Group>,
      <Group key="g1" title="Dashboard — ความเคลื่อนไหวของสาขา" note="แนวโน้มและผลงาน แถวล่างของหน้า">
        <Sized name="TrendCard" note="รายรับ, Lead ใหม่, นักเรียนเข้า–ออก">
          <TrendCard title="รายรับ" value="฿299,330" sub="30 วันล่าสุด" change={12.4} up points={[18, 24, 22, 31, 29, 38].map((v, i) => ({ date: `2026-12-${19 + i}`, value: v * 1000 }))} fmt={(n) => `฿${n.toLocaleString()}`} />
        </Sized>
        <Sized name="MyPerformance" note="ตัวเลขของผู้ที่ล็อกอินอยู่">
          <MyPerformance me={me} today="2026-12-24" />
        </Sized>
      </Group>,
      <Group key="g2" title="หัวหน้ารายการ — CRM, นักเรียน, คลาส ฯลฯ" note="สรุปเหนือตาราง กดแล้วกรองรายการหรือเปิดแผง">
        <Sized name="Kpi" note="ค่าเริ่มต้น: พื้นขาว มีเงา">
          <Kpi icon={UsersIcon} label="นักเรียน" value={"1,240"} tone="emerald" />
        </Sized>
      </Group>,
      <Group key="g3" title="ข้างในการ์ด — Reports" note="ตัวเลขย่อยในการ์ดอีกที: พื้นเทา ไม่มีเงา">
        <Sized name="Kpi tonal" note="แถบตัวเลขในส่วนของ Reports">
          <Kpi variant="tonal" label="= ประมาณการทั้งปี" value="2.39M" sub="ต่อคอร์ส" />
        </Sized>
        <Sized name="StatTile" note="ท้ายการ์ดนักเรียน / คอร์ส">
          <StatTile>
            <p className="text-xs whitespace-nowrap text-muted-foreground">นักเรียนต่อ</p>
            <p className="text-lg font-semibold tabular-nums">85%</p>
            <p className="h-4 text-xs leading-4 text-muted-foreground">—</p>
          </StatTile>
        </Sized>
      </Group>,
  ]
  return <div className="space-y-6">{part === undefined ? groups.map((g, i) => <Fragment key={i}>{g}</Fragment>) : groups[part]}</div>
}

const VIEW_OPTS: SegmentOption<"table" | "board">[] = [
  { value: "table", label: "ตาราง", icon: ListIcon },
  { value: "board", label: "บอร์ด", icon: LayoutGridIcon },
]
const TAB_OPTS: SegmentOption<"overview" | "students" | "finance">[] = [
  { value: "overview", label: "ภาพรวม" },
  { value: "students", label: "นักเรียน" },
  { value: "finance", label: "การเงิน" },
]

type TRow = { id: string; subject: string; name: string; students: number; teacher: string; room: string; active: boolean }
const T_ROWS: TRow[] = [
  { id: "1", subject: "คณิต", name: "Math ม.3 เสาร์เช้า", students: 8, teacher: "ครูได", room: "A1", active: true },
  { id: "2", subject: "วิทย์", name: "Sci ป.6 อาทิตย์", students: 12, teacher: "ครูมิ้นท์", room: "B2", active: true },
  { id: "3", subject: "อังกฤษ", name: "Eng ม.1 พุธเย็น", students: 5, teacher: "ครูได", room: "A2", active: true },
  { id: "4", subject: "คณิต", name: "Math ป.4 เสาร์บ่าย", students: 10, teacher: "ครูต้น", room: "C1", active: false },
  { id: "5", subject: "ไทย", name: "Thai ป.5 อาทิตย์", students: 7, teacher: "ครูมิ้นท์", room: "B1", active: true },
  { id: "6", subject: "วิทย์", name: "Sci ม.2 ศุกร์เย็น", students: 9, teacher: "ครูต้น", room: "A1", active: true },
]

function TableDemo() {
  const { sort, toggle } = useSort<"subject" | "name" | "students" | "teacher" | "room">("name")
  const rows = [...T_ROWS].sort((a, b) => {
    const v = sort.key === "students" ? a.students - b.students : String(a[sort.key]).localeCompare(String(b[sort.key]), "th")
    return sort.custom ? (sort.desc ? -v : v) : 0
  })
  const columns: Column<TRow>[] = [
    { id: "subject", label: "วิชา", width: "110px", sort: "subject", cell: (r) => <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", HUE.sky.chip)}>{r.subject}</span> },
    { id: "name", label: "ชื่อคลาส", width: "190px", sort: "name", required: true, className: "font-medium", cell: (r) => r.name },
    { id: "students", label: "นักเรียน", width: "96px", sort: "students", align: "right", className: "tabular-nums", info: "จำนวนนักเรียนที่ลงในคลาสนี้", cell: (r) => <span className="inline-flex items-center gap-1"><UsersIcon className="size-3.5 text-muted-foreground" />{r.students}</span> },
    { id: "teacher", label: "ครู", width: "130px", sort: "teacher", cell: (r) => r.teacher },
    { id: "room", label: "ห้อง", width: "90px", sort: "room", defaultHidden: true, cell: (r) => <span className="inline-flex items-center gap-1.5"><DoorOpenIcon className="size-4 text-muted-foreground" />{r.room}</span> },
    { id: "status", label: "สถานะ", width: "100px", align: "right", cell: (r) => (r.active ? <span className="text-sm font-medium text-success">เปิดอยู่</span> : <span className="text-sm text-muted-foreground">ปิดแล้ว</span>) },
  ]
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">6 รายการ</p>
        <ColumnsMenu id="kit-demo" columns={columns} />
      </div>
      <DataTable id="kit-demo" columns={columns} rows={rows} rowKey={(r) => r.id} sort={sort} onSort={toggle}
        rowClassName={(r) => !r.active && "opacity-45"} minWidth={760} empty="ไม่มีข้อมูล" />
    </div>
  )
}


const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block space-y-1.5 text-sm"><span className="font-medium">{label}</span>{children}</label>
)
function InputDemo() {
  return (
    <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <Field label="ชื่อ"><Input placeholder="เช่น Math ม.3" /></Field>
      <Field label="กรอกแล้ว"><Input defaultValue="Math ม.3" /></Field>
      <Field label="กรอกผิด"><Input defaultValue="08-123" aria-invalid /></Field>
      <Field label="ปิดใช้งาน"><Input defaultValue="Math ม.3" disabled /></Field>
      <div className="sm:col-span-2"><Field label="หมายเหตุ"><Textarea placeholder="พิมพ์…" /></Field></div>
    </div>
  )
}

const SEARCH_STATES: StateInfo[] = [
  { name: "Enabled", when: "ปกติ", from: null, props: {} },
  { name: "Focused", when: "กำลังพิมพ์ หรือกด Tab มา", from: "has-[input:focus-visible]", props: { "data-show": "focus-visible" } },
  { name: "Filled", when: "มีคำค้นอยู่", from: null, props: { "data-filled": "" } },
]
function SearchDemo() {
  const [q, setQ] = useState("")
  useHeldStates()
  return (
    <section data-kit-box="" className="rounded-card border p-5">
      <div className="max-w-sm"><SearchBox value={q} onChange={setQ} placeholder="ค้นหาชื่อ / เบอร์โทร" /></div>
      <StateList states={SEARCH_STATES} classes={SEARCH_BOX}>
        {(props) => <SearchBox block value={"data-filled" in props ? "สมชาย" : ""} onChange={() => {}} placeholder="ค้นหา" inputProps={props} />}
      </StateList>
    </section>
  )
}

function DateDemo() {
  const [r, setR] = useState({ from: "2026-12-01", to: "2026-12-14" })
  const [t, setT] = useState("09:00")
  return (
    <Stack>
      <Demo label="DateRangePicker"><DateRangePicker plain from={r.from} to={r.to} onChange={setR} /></Demo>
      <Demo label="TimePicker"><TimePicker value={t} onChange={setT} /></Demo>
    </Stack>
  )
}

function SegmentedDemo() {
  const [view, setView] = useState<"table" | "board">("table")
  return <Segmented value={view} onChange={setView} options={VIEW_OPTS} label="มุมมอง" className="w-fit" />
}

function StepperDemo() {
  const [n, setN] = useState(0)
  const label = n === 0 ? "สัปดาห์นี้" : `สัปดาห์ ${n > 0 ? "+" : ""}${n}`
  return (
    <Stack>
      <Demo label="พื้นขาวมีเส้น"><RangeStepper label={label} current={n === 0} onPrev={() => setN(n - 1)} onNext={() => setN(n + 1)} onToday={() => setN(0)} /></Demo>
      <Demo label="พื้นเทา (soft)"><RangeStepper soft label="2569" onPrev={noop} onNext={noop} /></Demo>
    </Stack>
  )
}

function ChipGroupDemo() {
  const [v, setV] = useState("all")
  return <FilterChipGroup value={v} onChange={setV} options={[{ value: "all", label: "ทั้งหมด", count: 128 }, { value: "active", label: "กำลังเรียน", count: 96 }, { value: "renewal", label: "ต่อคอร์ส", count: 9 }]} />
}

function PillDemo() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Pill tone="green">จ่ายแล้ว</Pill><Pill tone="amber">ต้องตาม</Pill><Pill tone="red">เลยกำหนด</Pill>
      <Pill tone="blue">รอชำระ</Pill><Pill tone="gray">จบแล้ว</Pill><Pill tone="special">เครดิต</Pill>
    </div>
  )
}

function TagDemo() {
  return (
    <Stack>
      <Demo label="บทบาท">{(Object.keys(TAG_HUE.role) as (keyof typeof TAG_HUE.role)[]).map((r) => <RoleChip key={r} role={r} />)}</Demo>
      <Demo label="ประเภทของแผง"><EntityTag kind="lead" /><EntityTag kind="family" /><EntityTag kind="student" /></Demo>
      <Demo label="สถานะคาบ">{(Object.keys(TAG_HUE.sessionState) as SessionState[]).map((s) => <SessionStateBadge key={s} state={s} />)}</Demo>
      <Demo label="leadStage / studentStatus — tagChip()">
        {(Object.keys(TAG_HUE.leadStage) as (keyof typeof TAG_HUE.leadStage)[]).map((k) => <span key={k} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", tagChip("leadStage", k))}>{k}</span>)}
        {(Object.keys(TAG_HUE.studentStatus) as (keyof typeof TAG_HUE.studentStatus)[]).map((k) => <span key={k} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", tagChip("studentStatus", k))}>{k}</span>)}
      </Demo>
      <Demo label="สีทั้งหมดที่แท็กใช้ได้">{(Object.keys(HUE) as (keyof typeof HUE)[]).map((h) => <span key={h} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", HUE[h].chip)}>{h}</span>)}</Demo>
    </Stack>
  )
}

function PackageDemo() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PackageBadge course={{ unit: "hour", duration: 24 }} /><PackageBadge course={{ unit: "week", duration: 4 }} /><PackageBadge course={{ unit: "month", duration: 1 }} size="md" />
      <span className="text-xs text-muted-foreground">{PACKAGE_LEGEND}</span>
    </div>
  )
}

function EditCellDemo() {
  const [v, setV] = useState("Math ม.3")
  return <div className="w-56 rounded-2xl border px-4 py-2 text-sm"><EditCell value={v} onSave={(x) => { setV(x); return true }} /></div>
}

// pictures (owner 2026-12-25): a person is a circle, a course is a rounded square — the same sizes side by side. 48 = list tables (36 on a phone)
const PICTURE_SIZES = [
  { name: "sm", px: 24, avatar: "size-6", thumb: "size-6 rounded-md" },
  { name: "default", px: 32, avatar: "size-8", thumb: "size-8 rounded-lg" },
  { name: "lg", px: 40, avatar: "size-10", thumb: "size-10 rounded-lg" },
  { name: "ตาราง", px: 48, avatar: "size-12!", thumb: "size-12 rounded-lg" },
]
function AvatarDemo() {
  return (
    <div className="grid w-fit grid-cols-[auto_repeat(4,4.5rem)] items-center justify-items-center gap-x-3 gap-y-3 text-sm">
      <span className="justify-self-start text-muted-foreground">คน</span>
      {PICTURE_SIZES.map((s) => <Avatar key={s.name} className={s.avatar}><AvatarFallback>ภ</AvatarFallback></Avatar>)}
      <span className="justify-self-start text-muted-foreground">คอร์ส</span>
      {PICTURE_SIZES.map((s) => <CourseThumb key={s.name} course={{ id: "kit", subjects: [], thumb: "/thumbs/01.jpg" }} className={s.thumb} />)}
      <span />
      {PICTURE_SIZES.map((s) => <span key={s.name} className="text-xs text-muted-foreground tabular-nums">{`${s.name} · ${s.px}`}</span>)}
    </div>
  )
}

function ProgressDemo() {
  return <div className="max-w-sm space-y-2 text-sm"><div className="flex justify-between"><span>เรียนไปแล้ว</span><span className="tabular-nums">16 / 24</span></div><Progress value={67} /></div>
}

function ToastDemo() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => report({ ok: true, value: null }, "บันทึกแล้ว")}>สำเร็จ</Button>
      <Button variant="outline" onClick={() => report({ ok: false, error: "ห้องนี้ถูกใช้แล้ว 09:00–10:30" }, "")}>ผิดพลาด</Button>
    </div>
  )
}

function NotiDemo() {
  return (
    <>
      <NotiToaster />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => notify({ kind: "leave", title: "แจ้งลา", body: "น้องภูมิ · เสาร์ 09:00" })}>แจ้งลา</Button>
        <Button variant="outline" onClick={() => notify({ kind: "exit", title: "แจ้งออก", body: "น้องภูมิ · Math ม.3" })}>แจ้งออก</Button>
        <Button variant="outline" onClick={() => notify({ kind: "message", title: "ข้อความใหม่", body: "คุณแม่น้องภูมิ" })}>ข้อความใหม่</Button>
      </div>
    </>
  )
}

function AlertDemo() {
  return (
    <div className="max-w-xl space-y-3">
      <Alert><LockIcon /><AlertTitle>ใบนี้ถูกล็อก</AlertTitle><AlertDescription>ออกใบเสร็จแล้ว จึงแก้ยอดไม่ได้</AlertDescription></Alert>
      <Alert variant="destructive"><Trash2Icon /><AlertTitle>ใบนี้ถูกยกเลิก</AlertTitle><AlertDescription>ยอดไม่ถูกนับในรายงาน</AlertDescription></Alert>
    </div>
  )
}

function InfoTipDemo() {
  return (
    <Stack>
      <Demo label="คำอธิบายสั้น"><span className="inline-flex items-center gap-1 text-sm">ค่าแรกเข้า <InfoTip text="เก็บครั้งเดียวในใบแรก" /></span></Demo>
      <Demo label="ตัวเลขหลายส่วน (TipFacts)"><span className="inline-flex items-center gap-1 text-sm">รายรับ <InfoTip text={<TipFacts title="รายรับ" value="฿1,250" rows={[{ label: "ค่าเรียน", value: "฿1,000" }, { label: "ค่ารถ", value: "฿250" }]} />} /></span></Demo>
    </Stack>
  )
}

function FormFields() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="ชื่อ"><Input placeholder="เช่น Math ม.3" /></Field>
      <Field label="ห้อง"><Input placeholder="A1" /></Field>
    </div>
  )
}
function FormDemo() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}><PlusIcon /> สร้างคลาส</Button>
      {open && <FormShell title="สร้างคลาส" onClose={close} footer={<><Button variant="outline" onClick={close}>ยกเลิก</Button><Button onClick={close}>สร้างคลาส</Button></>}><FormFields /></FormShell>}
    </>
  )
}

function PanelDemo() {
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState(false)
  const facts = [["วิชา", "คณิต"], ["ครู", "ครูได"], ["ห้อง", "A1"], ["นักเรียน", "8"]]
  return (
    <>
      <Button onClick={() => { setEdit(false); setOpen(true) }}>เปิดแผง</Button>
      <EntityPanel open={open} onClose={() => setOpen(false)}>
        {edit ? (
          <PanelForm><FormShell title="แก้ไขคลาส" onClose={() => setEdit(false)} footer={<><Button variant="outline" onClick={() => setEdit(false)}>ยกเลิก</Button><Button onClick={() => setEdit(false)}>บันทึก</Button></>}><FormFields /></FormShell></PanelForm>
        ) : (
          <>
            <PanelHeader title="Math ม.3 เสาร์เช้า" description="ทองหล่อ" />
            <PanelBody><dl className="divide-y text-sm">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] py-2.5"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl></PanelBody>
            <PanelFooter>
              <PanelMore items={[{ label: "Archive", icon: Trash2Icon, destructive: true, onClick: noop }]} />
              <Button className="ml-auto" onClick={() => setEdit(true)}><PencilIcon /> แก้ไข</Button>
            </PanelFooter>
          </>
        )}
      </EntityPanel>
    </>
  )
}

function MathGateDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}><Trash2Icon /> ลบถาวร</Button>
      <MathGate open={open} title="ลบคลาสนี้ถาวร?" target="Math ม.3 เสาร์เช้า" warning="ลบแล้วกู้คืนไม่ได้" onConfirm={() => setOpen(false)} onClose={() => setOpen(false)} />
    </>
  )
}

function FilterDemo() {
  const [q, setQ] = useState("")
  const [on, setOn] = useState(false)
  return (
    <FilterBar search={<SearchBox value={q} onChange={setQ} placeholder="ค้นหาคลาส / ครู" />}>
      <NativeSelect options={[{ value: "math", label: "คณิต" }]} placeholder="ทุกวิชา" value="" onChange={noop} aria-label="วิชา" />
      <ShowChip label="รวมที่ปิดแล้ว" on={on} count={12} onChange={setOn} />
    </FilterBar>
  )
}

function TabsDemo() {
  const [tab, setTab] = useState<"overview" | "students" | "finance">("overview")
  return <Tabs value={tab} onChange={setTab} options={TAB_OPTS} />
}

function ListPageDemo() {
  const [q, setQ] = useState("")
  const rows = T_ROWS.filter((r) => `${r.name} ${r.teacher}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <ListPage title="คลาส" actions={<Button><PlusIcon /> สร้างคลาส</Button>}
      kpis={<><Kpi icon={BookOpenIcon} label="คลาสที่เปิดอยู่" value={5} /><Kpi icon={UsersIcon} label="นักเรียน" value={51} /></>}
      search={<SearchBox value={q} onChange={setQ} placeholder="ค้นหาคลาส / ครู" />}>
      <DataTable id="kit-list" rows={rows} rowKey={(r) => r.id} empty="ไม่พบคลาส" columns={[
        { id: "name", label: "ชื่อคลาส", width: "190px", required: true, cell: (r) => r.name },
        { id: "teacher", label: "ครู", width: "120px", cell: (r) => r.teacher },
        { id: "students", label: "นักเรียน", width: "96px", align: "right", cell: (r) => r.students },
      ]} />
    </ListPage>
  )
}

/** owner 2026-12-24: the select and the filter row on one page */
function SelectAndFilterDemo() {
  return <div className="space-y-4"><SelectDemo /><section data-kit-box="" className="rounded-card border p-5"><ChipGroupDemo /></section></div>
}

/** demos made of groups: on the phone /kit puts one phone per group side by side, instead of one very tall phone */
export const PARTS: Record<string, number> = { Kpi: 4 }

export const DEMOS: Record<string, (p: { part?: number }) => ReactNode> = {
  Button: ButtonsDemo,
  DropdownMenu: MenuDemo, Input: InputDemo, NativeSelect: SelectAndFilterDemo, SearchBox: SearchDemo, Checkbox: ToggleDemo,
  DateRangePicker: DateDemo, Segmented: SegmentedDemo, RangeStepper: StepperDemo,
  Badge: () => <div className="flex flex-wrap items-center gap-2">{(["default", "secondary", "destructive", "outline", "ghost"] as const).map((v) => <Badge key={v} variant={v}>{v}</Badge>)}</div>,
  Pill: PillDemo, TagChip: TagDemo, PackageBadge: PackageDemo,
  GradeChips: () => <Stack><Demo label="มีคนจองแล้ว"><GradeChips grades={["ป.4", "ป.4", "ป.5", "ม.1"]} /></Demo><Demo label="วางแผนไว้"><GradeChips grades={[]} planned={["ป.6", "ม.2"]} /></Demo></Stack>,
  SessionCard: SessionCardDemo,
  Card: CardsDemo, Kpi: KpiDemo, DataTable: TableDemo, ListRow: ListRowDemo, EditCell: EditCellDemo, Avatar: AvatarDemo, Progress: ProgressDemo,
  Toast: ToastDemo, Noti: NotiDemo, Alert: AlertDemo, InfoTip: InfoTipDemo,
  Empty: () => <div className="max-w-md"><Empty text="ไม่พบนักเรียนที่ตรงกับตัวกรอง" action={<Button variant="link" size="inline">ล้างตัวกรอง</Button>} /></div>,
  FormShell: FormDemo, DetailPanel: PanelDemo, MathGate: MathGateDemo,
  PageHeader: () => <PageHeader title="นักเรียน" actions={<Button><PlusIcon /> เพิ่มนักเรียน</Button>} />,
  FilterBar: FilterDemo, Tabs: TabsDemo, ListPage: ListPageDemo,
}
