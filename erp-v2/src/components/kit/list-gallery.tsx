// /kit › ListRow (owner 2026-12-24): every make-up of a row on one screen — what stands at the left, in the middle and at the right.
// All of them are THE list row (listItemClass + ListItemContent); only what is put into it differs.
import { useState, type CSSProperties, type ReactNode } from "react"
import { ChevronRightIcon, EllipsisVerticalIcon, DownloadIcon, ListIcon, PlusIcon, SettingsIcon, StarIcon, Trash2Icon, UserRoundIcon, UsersIcon } from "@/components/icons"
import { ListItemContent, listItemClass, navRowClass, RowSlot, ROW_ON } from "@/components/app/list-row"
import { Segmented } from "@/components/app/page-layout"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button, buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { menuItemClass } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { StateList, type StateInfo } from "./state-list"

const box = <RowSlot><Checkbox size="s" defaultChecked aria-label="Checkbox" /></RowSlot>
const radio = <RowSlot><RadioGroup defaultValue="on" className="contents"><RadioGroupItem value="on" size="s" aria-label="Radio" /></RadioGroup></RowSlot>
const icon = <RowSlot><SettingsIcon className="size-(--row-icon) text-muted-foreground" /></RowSlot>
const thumb = <RowSlot wide media><span className="size-7 rounded-md bg-primary-soft" /></RowSlot>
const person = <RowSlot wide media><Avatar size="sm"><AvatarFallback><UserRoundIcon className="size-4" /></AvatarFallback></Avatar></RowSlot>
const end = <RowSlot><ChevronRightIcon className="size-(--row-icon) text-muted-foreground" /></RowSlot>
const two = (a: string, b: string) => <><span className="block truncate">{a}</span><span className="block truncate text-xs text-muted-foreground">{b}</span></>

interface Row { name: string; /** has a picture: the `media` row */ media?: boolean; before?: ReactNode; label?: ReactNode; hint?: string; badge?: ReactNode; on?: boolean; after?: ReactNode }
const count = <span className="min-w-5 rounded-full bg-danger px-1.5 text-center text-xs leading-5 font-semibold text-white">14</span>
// One box = one left edge (owner 2026-12-24): every row in a box starts its words at the same x. A list never mixes these in real work.
const GROUPS: { title: string; rows: Row[] }[] = [
  { title: "Text", rows: [
    { name: "Text" },
    { name: "Text + Icon", after: end },
    { name: "Text + Check", on: true },
    { name: "Text + Hint", hint: "12:30" },
    { name: "Text + Badge", badge: count },
    { name: "Text + Switch", after: <Switch defaultChecked aria-label="Switch" /> },
    { name: "Text + Button Icon", after: <Button variant="ghost" size="icon-s" aria-label="More"><EllipsisVerticalIcon /></Button> },
    { name: "Text + Text", label: two("Text", "Supporting text") },
  ] },
  { title: "Icon", rows: [
    { name: "Icon + Text", before: icon },
    { name: "Icon + Text + Icon", before: icon, after: end },
    { name: "Icon + Text + Check", before: icon, on: true },
    { name: "Icon + Text + Hint", before: icon, hint: "12:30" },
    { name: "Icon + Text + Badge", before: icon, badge: count },
    { name: "Icon + Text · ลบ", before: <RowSlot><Trash2Icon className="size-(--row-icon) text-destructive" /></RowSlot>, label: <span className="text-destructive">ลบ</span> },
    { name: "Icon + Text + Switch", before: icon, after: <Switch aria-label="Switch" /> },
    { name: "Icon + Text + Text", before: icon, label: two("Icon + Text", "Supporting text") },
  ] },
  { title: "Thumb / Avatar", rows: [
    { name: "Thumb + Text", media: true, before: thumb },
    { name: "Thumb + Text + Icon", media: true, before: thumb, after: end },
    { name: "Avatar + Text", media: true, before: person },
    { name: "Avatar + Text + Icon", media: true, before: person, after: end },
    { name: "Avatar + Text + Hint", media: true, before: person, hint: "12:30" },
    { name: "Avatar + Text + Button Icon", media: true, before: person, after: <Button variant="ghost" size="icon-s" aria-label="Star"><StarIcon /></Button> },
    { name: "Avatar + Text + Text + Icon", media: true, before: person, label: two("Avatar + Text", "Supporting text"), after: end },
  ] },
  { title: "Checkbox / Radio", rows: [
    { name: "Checkbox + Text", before: box },
    { name: "Checkbox + Text + Icon", before: box, after: end },
    { name: "Radio + Text", before: radio },
  ] },
  { title: "Checkbox + Icon", rows: [
    { name: "Checkbox + Icon + Text", before: <>{box}{icon}</> },
    { name: "Checkbox + Icon + Text + Icon", before: <>{box}{icon}</>, after: end },
  ] },
  { title: "Checkbox + Thumb / Avatar", rows: [
    { name: "Checkbox + Thumb + Text + Icon", media: true, before: <>{box}{thumb}</>, after: end },
    { name: "Checkbox + Avatar + Text", media: true, before: <>{box}{person}</> },
  ] },
]

/** the picture row of each size */
const PICTURE = { xs: "media-xs", s: "media", m: "media-m" } as const

/** like /kit › Button (owner 2026-12-24): one box per make-up, the same row in every size together */
function SizeCompare() {
  return (
    <div className="space-y-2">
      <h4 className="border-b pb-1 text-sm font-semibold">เทียบขนาด</h4>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {[...GROUPS.map((g) => ({ title: g.title, r: g.rows[1] })), { title: "Switch", r: GROUPS[0].rows[5] }, { title: "Radio", r: GROUPS[3].rows[2] }, { title: "Button Icon", r: GROUPS[0].rows[6] }, { title: "Avatar + Button Icon", r: GROUPS[2].rows[5] }].map((g) => {
          const media = !!g.r.media, r = g.r
          return (
            <div key={g.title} data-kit-box="" className="rounded-card border p-5">
              <h5 className="text-base font-semibold">{g.title}</h5>
              <div className="mt-3 space-y-3">
                {(["s", "xs", "m"] as const).map((z) => (
                  <div key={z} className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-2">
                    <span className="text-xs text-muted-foreground">{z}</span>
                    {/* a faint fill behind: a row has no body of its own, so without it its height cannot be seen (tried without 2026-12-24) */}
                    <div className="overflow-hidden rounded-xl bg-muted">
                      <div data-slot="list-row" className={listItemClass(media ? PICTURE[z] : z)}>
                        {r.before}
                        <ListItemContent label={r.label ?? r.name} hint={r.hint} badge={r.badge} on={r.on} trailing={r.after} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// The states of a row, held still (owner 2026-12-24). xs is a menu's row; s and m are the rows of the phone sheet, which is a Button:
// each is drawn by what the app really puts on it, so they do not change in the same way.
const POPUP_STATES: StateInfo[] = [
  { name: "Enabled", when: "ปกติ", from: null, props: {} },
  { name: "Hovered / Focused", when: "เมาส์ชี้ หรือเลื่อนมาด้วยลูกศร", from: "focus", props: { "data-show": "focus" } },
  { name: "Selected", when: "เลือกอยู่ มี ✓", from: null, props: { "data-selected": true } },
  { name: "Disabled", when: "กดไม่ได้", from: "data-disabled", props: { "data-disabled": "" } },
  { name: "Destructive", when: "คำสั่งลบ", from: "data-[variant=destructive]", props: { "data-variant": "destructive" } },
]
const SHEET_STATES: StateInfo[] = [
  { name: "Enabled", when: "ปกติ", from: null, props: {} },
  { name: "Focused", when: "เลื่อนมาด้วยปุ่ม Tab", from: "focus-visible", props: { "data-show": "focus-visible" } },
  { name: "Selected", when: "เลือกอยู่ มี ✓", from: null, props: { "data-selected": true } },
  { name: "Disabled", when: "กดไม่ได้", from: "disabled", props: { disabled: true } },
  { name: "Destructive", when: "คำสั่งลบ", from: null, props: { "data-variant": "destructive" } },
]
function stateContent(props: StateInfo["props"]) {
  const bad = !!props["data-variant"]
  return <ListItemContent icon={bad ? Trash2Icon : SettingsIcon} destructive={bad} label={bad ? <span className="text-destructive">ลบ</span> : "รายการ"} on={props["data-selected"] ? true : undefined} />
}
function StateCompare() {
  return (
    <div className="space-y-2">
      <h4 className="border-b pb-1 text-sm font-semibold">State</h4>
      {(["xs", "s", "m"] as const).map((z) => (
        <div key={z} data-kit-box="" className="rounded-card border p-5">
          <h5 className="text-base font-semibold">{z} · {z === "xs" ? "แถวในเมนู" : "แถวในแผ่นเมนูบนมือถือ (ไม่มีเมาส์ชี้)"}</h5>
          {z === "xs" ? (
            <StateList states={POPUP_STATES} classes={menuItemClass}>
              {(props) => <div data-slot="dropdown-menu-item" className={cn(menuItemClass, props["data-selected"] && ROW_ON)} {...props}>{stateContent(props)}</div>}
            </StateList>
          ) : (
            <StateList states={SHEET_STATES} classes={cn(buttonVariants({ variant: "ghost", size: "inline" }), listItemClass(z))}>
              {(props) => <Button variant="ghost" size="inline" type="button" className={cn(listItemClass(z), props["data-selected"] && ROW_ON)} {...props}>{stateContent(props)}</Button>}
            </StateList>
          )}
        </div>
      ))}
    </div>
  )
}

// owner 2026-12-25: one menu whose rows are NOT all the same kind (person · cover · words only · icon). Chosen: every row keeps
// a slot as big as the pictures — an icon sits centred in it, a words-only row leaves it empty (no circles, no dashes).
type Lead = "person" | "cover" | "none" | "users" | "plus"
const MIXED: { lead: Lead; label: string }[] = [
  { lead: "users", label: "ครูทุกคน" }, { lead: "person", label: "ครูพลอย" }, { lead: "cover", label: "คณิต ป.5" },
  { lead: "none", label: "ยังไม่ระบุ" }, { lead: "person", label: "ครูได" }, { lead: "plus", label: "เพิ่มคลาสใหม่" },
]
function mixedLead(lead: Lead) {
  if (lead === "person") return <RowSlot wide media><Avatar><AvatarFallback className="bg-primary-soft text-primary"><UserRoundIcon className="size-4" /></AvatarFallback></Avatar></RowSlot>
  // eslint-disable-next-line @next/next/no-img-element -- a sample picture from /public
  if (lead === "cover") return <RowSlot wide media><img src="/thumbs/01.jpg" alt="" className="rounded-md object-cover" /></RowSlot>
  const Icon = lead === "users" ? UsersIcon : lead === "plus" ? PlusIcon : null
  const glyph = Icon && <Icon className="size-(--row-icon) text-muted-foreground" />
  return <RowSlot wide media><span className="grid place-items-center">{glyph}</span></RowSlot>
}

/** The space between a picture and the row's edge (top, bottom, left). The row's height and the picture's centre stay put:
 *  a smaller edge only grows the picture, so the words do not move either. Owner 2026-12-25 picked 6 (picture 28) for the xs row. */
const EDGES = [8, 6, 4] as const

function MixedMenu() {
  const [size, setSize] = useState<"24" | "32">("24")
  const base = Number(size)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold">ตัวอย่าง: เมนูที่มีแถวหลายแบบปนกัน</h3>
        <Segmented label="ขนาดรูป" size="xs" value={size} onChange={setSize} options={[{ value: "24", label: "รูป 24" }, { value: "32", label: "รูป 32" }]} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {EDGES.map((edge) => {
          const grow = 8 - edge, picture = base + grow * 2
          const row = { "--row-h-media-xs": `${base + 16}px`, "--row-picture-xs": `${picture}px`, "--row-pl-media-xs": `${edge}px`, "--row-lead-media-xs": `${12 - grow}px` } as CSSProperties
          return (
            <div key={edge} data-kit-box="" className="space-y-2">
              <p className="text-sm font-semibold">{`ขอบ ${edge} · รูป ${picture}`}</p>
              <div className="rounded-2xl bg-popover px-1 py-1 shadow-md ring-1 ring-foreground/10">
                {MIXED.map((r, i) => (
                  <div key={i} data-slot="list-row" style={row} className={listItemClass("media-xs")}>
                    {mixedLead(r.lead)}
                    <ListItemContent label={r.label} on={i === 1} />
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ListGallery() {
  return (
    <section className="space-y-6">
      <MixedMenu />
      <div>
        <h3 className="text-base font-semibold">ภาพรวมของแถว</h3>
        <p className="text-sm text-muted-foreground">แถวในกล่องเดียวกัน ข้อความเริ่มตรงกัน</p>
      </div>
      <SizeCompare />
      <StateCompare />
      {/* every picture row, at its s size (`media`); xs and m are compared above */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 text-sm font-semibold">media · 56</h4>
        <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GROUPS.filter((g) => g.rows[0].media).map((g) => (
            <div key={g.title} data-kit-box="" className="rounded-card border px-4 pt-3">
              <p className="text-xs font-medium text-muted-foreground">{`${g.title} · ${g.rows.length}`}</p>
              {g.rows.map((r) => (
                <div key={r.name} data-slot="list-row" className={listItemClass("media")}>
                  {r.before}
                  <ListItemContent label={r.label ?? r.name} hint={r.hint} badge={r.badge} on={r.on} trailing={r.after} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {/* the side menu: the same list row in its `nav` look — a pill, tonal when it is the page you are on */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 text-sm font-semibold">nav · เมนูข้าง</h4>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {(["s", "m"] as const).map((z) => (
            <div key={z} data-kit-box="" className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{`${z} · ${{ s: 40, m: 48 }[z]}`}</p>
              <div className="flex flex-col gap-0.5 rounded-2xl bg-sidebar p-2">
                <Button variant="ghost" size="inline" type="button" data-active="" className={navRowClass(z)}><DownloadIcon /><span>หน้าที่เปิดอยู่</span></Button>
                <Button variant="ghost" size="inline" type="button" className={navRowClass(z)}><ListIcon /><span>Need Attention</span></Button>
                <Button variant="ghost" size="inline" type="button" data-show="hover" className={navRowClass(z)}><SettingsIcon /><span>เมาส์ชี้อยู่</span></Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
