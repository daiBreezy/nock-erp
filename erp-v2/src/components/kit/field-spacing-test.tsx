"use client"

// ช่องตามสูตรปุ่มจริงไหม (owner 2026-12-25: "นายแค่พูดไปเรื่อยหรือเปล่า"): the app's real controls, drawn twice as large, with every number
// read from what is on screen — nothing here is typed in by hand, so a control that drifts from Button shows a ✕ by itself.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { CheckIcon, PlusIcon, XIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { DateRangePicker } from "@/components/app/date-range-picker"
import { NativeSelect } from "@/components/app/native-select"
import { RangeStepper, SearchBox, Segmented } from "@/components/app/page-layout"
import type { FieldSize } from "@/components/app/sizes"
import { tx } from "@/lib/i18n"

const ZOOM = 2
type Box = { left: number; width: number }
type Read = { h: number; pl: number; pr: number; gap: number; zones: (Box & { tone: string })[]; top: number; height: number }

/** `box` = what has the height, `pad` = what has the padding and holds icon + words */
/** a stepper keeps its padding on the arrows, so it is read from where the drawings stand */
function measureStepper(wrap: HTMLElement): Read | null {
  const b = wrap.querySelector<HTMLElement>("[data-stepper]"), slots = wrap.querySelectorAll("[data-stepper] > button [data-row-slot]"), words = wrap.querySelector("[data-stepper] > div")?.firstElementChild
  if (!b || slots.length < 2 || !words) return null
  const w = wrap.getBoundingClientRect(), box = b.getBoundingClientRect(), s = wrap.offsetWidth ? w.width / wrap.offsetWidth : 1
  const border = parseFloat(getComputedStyle(b).borderLeftWidth)
  const first = slots[0].getBoundingClientRect(), last = slots[slots.length - 1].getBoundingClientRect()
  const icon = slots[0].querySelector("svg")!.getBoundingClientRect(), text = words.getBoundingClientRect()
  const pl = Math.round((first.left - box.left) / s - border), pr = Math.round((box.right - last.right) / s - border), gap = Math.round(((text.left - icon.right) / s) * 2) / 2
  const zones = [
    { left: (first.left - w.left) / s - pl, width: pl, tone: "bg-pink/35" },
    { left: (last.right - w.left) / s, width: pr, tone: "bg-pink/35" },
    { left: (icon.right - w.left) / s, width: gap, tone: "bg-warning/60" },
  ]
  return { h: b.offsetHeight, pl, pr, gap, zones, top: (box.top - w.top) / s, height: box.height / s }
}

function measure(wrap: HTMLElement, box: string, pad: string): Read | null {
  const b = wrap.querySelector<HTMLElement>(box), p = wrap.querySelector<HTMLElement>(pad)
  if (!b || !p || !b.offsetWidth) return null
  const w = wrap.getBoundingClientRect(), r = p.getBoundingClientRect(), s = wrap.offsetWidth ? w.width / wrap.offsetWidth : 1
  const css = getComputedStyle(p)
  const pl = parseFloat(css.paddingLeft), pr = parseFloat(css.paddingRight)
  // the first two things inside, words included
  const parts = [...p.childNodes].flatMap((n) => {
    const range = document.createRange()
    // an icon counts by its drawing, not by the box round it — that is the gap the eye sees
    if (n instanceof Element) range.selectNode(n.querySelector("svg") ?? n)
    else range.selectNodeContents(n)
    const q = range.getBoundingClientRect()
    return q.width > 1 ? [q] : []
  })
  const gap = parts.length > 1 ? (parts[1].left - parts[0].right) / s : 0
  const x = (r.left - w.left) / s, width = r.width / s
  const bl = parseFloat(css.borderLeftWidth), br = parseFloat(css.borderRightWidth)
  const zones = [
    { left: x + bl, width: pl, tone: "bg-pink/35" },
    { left: x + width - br - pr, width: pr, tone: "bg-pink/35" },
    ...(parts.length > 1 ? [{ left: (parts[0].right - w.left) / s, width: gap, tone: "bg-warning/60" }] : []),
  ]
  return { h: b.offsetHeight, pl, pr, gap: Math.round(gap * 2) / 2, zones, top: (r.top - w.top) / s, height: r.height / s }
}

const ITEMS = [
  { id: "button", name: "Button (ตัวตั้ง)", box: "[data-slot=button]", pad: "[data-slot=button]" },
  { id: "select", name: "Select", iconEnd: true, box: "[data-slot=select-trigger]", pad: "[data-slot=select-trigger]" },
  { id: "search", bothIcons: true, name: "Search Box", box: "[data-search]", pad: "[data-search]" },
  { id: "date", name: "Date Range", box: "button", pad: "button" },
  { id: "segment", name: "Segmented", box: "[role=group] > div", pad: "[role=group] button" },
  { id: "stepper", bothIcons: true, name: "Range Stepper", box: "[data-stepper]", pad: "[data-stepper]" },
]

export function FieldSpacingTest({ size, onSize }: { size: FieldSize; onSize: (s: FieldSize) => void }) {
  const [q, setQ] = useState("คณิต")
  const [pick, setPick] = useState("a")
  const [seg, setSeg] = useState("a")
  const [range, setRange] = useState({ from: "2026-12-01", to: "2026-12-31" })
  const [read, setRead] = useState<Record<string, Read | null>>({})
  const wraps = useRef<Record<string, HTMLDivElement | null>>({})
  useEffect(() => {
    const all = () => setRead(Object.fromEntries(ITEMS.map((i) => [i.id, wraps.current[i.id] ? (i.id === "stepper" ? measureStepper(wraps.current[i.id]!) : measure(wraps.current[i.id]!, i.box, i.pad)) : null])))
    const t = setTimeout(all, 300)
    const ro = new ResizeObserver(all)
    const els = Object.values(wraps.current).filter((el) => !!el)
    for (const el of els) { ro.observe(el); el.addEventListener("transitionend", all) } // a button eases into a new size
    return () => { clearTimeout(t); ro.disconnect(); for (const el of els) el.removeEventListener("transitionend", all) }
  }, [q, pick, seg, range, size])

  const live: Record<string, ReactNode> = {
    button: <Button size={size}><PlusIcon />เพิ่มคลาส</Button>,
    select: <NativeSelect size={size} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="สาขา" options={[{ value: "a", label: "ทองหล่อ" }, { value: "b", label: "ศรีราชา" }]} />,
    search: <div className="w-44"><SearchBox size={size} value={q} onChange={setQ} placeholder="ค้นหา" /></div>,
    date: <DateRangePicker size={size} from={range.from} to={range.to} active plain onChange={setRange} />,
    segment: <Segmented size={size} value={seg} onChange={setSeg} label="มุมมอง" options={[{ value: "a", label: "รายการ", icon: PlusIcon }, { value: "b", label: "ตาราง" }]} />,
    stepper: <RangeStepper size={size} label="ธ.ค. 2569" onPrev={() => {}} onNext={() => {}} />,
  }
  const ref = read.button
  const Num = ({ v, want }: { v: number; want: number }) => (
    <span className={`inline-flex items-center justify-end gap-0.5 tabular-nums ${Math.abs(v - want) <= 0.5 ? "" : "font-semibold text-danger"}`}>
      {v}{Math.abs(v - want) <= 0.5 ? <CheckIcon className="size-3.5 text-success" /> : <XIcon className="size-3.5" />}
    </span>
  )
  const cols = "grid grid-cols-[9rem_minmax(0,1fr)_repeat(4,4.5rem)] items-center gap-3"
  return (
    <section data-kit-tool="" className="space-y-3 rounded-card-sm bg-background p-4 ring-1 ring-foreground/5">
      <div className="space-y-1">
        <h3 className="font-semibold">ช่องตามสูตรปุ่มจริงไหม · วัดจากของจริง</h3>
        <p className="text-sm text-muted-foreground">ทุกตัวเป็นของจริงในระบบ ขยาย 2 เท่า · ตัวเลขอ่านจากบนจอ เทียบกับ Button · สีชมพู = ขอบซ้ายขวา · สีส้ม = ช่องว่าง</p>
      </div>
      <Segmented value={size} onChange={(v) => onSize(v as FieldSize)} label="ขนาดปุ่ม" options={[{ value: "xs", label: "XS 32" }, { value: "s", label: "S 40" }, { value: "m", label: "M 56" }]} />
      <div className={`${cols} border-b pb-2 text-xs text-muted-foreground`}><span /><span /><span className="text-right">สูง</span><span className="text-right">ฝั่งไอคอน</span><span className="text-right">ฝั่งตัวหนังสือ</span><span className="text-right">ช่องว่าง</span></div>
      {ITEMS.map((i) => {
        const m = read[i.id]
        return (
          <div key={i.id} className={`${cols} text-sm`}>
            <span className="font-medium">{tx(i.name)}</span>
            <div className="flex h-28 items-center pl-4">
              <div style={{ transform: `scale(${ZOOM})`, transformOrigin: "left center" }}>
                <div ref={(el) => { wraps.current[i.id] = el }} className="relative inline-flex">
                  {live[i.id]}
                  {m?.zones.map((z, n) => <span key={n} className={`pointer-events-none absolute z-20 ${z.tone}`} style={{ left: z.left, width: z.width, top: m.top, height: m.height }} />)}
                </div>
              </div>
            </div>
            {m && ref ? [[m.h, ref.h], [i.iconEnd ? m.pr : m.pl, ref.pl], [i.iconEnd ? m.pl : m.pr, i.bothIcons ? ref.pl : ref.pr], [m.gap, ref.gap]].map(([v, want], n) => <span key={n} className="text-right"><Num v={v} want={want} /></span>) : <span className="col-span-4" />}
          </div>
        )
      })}
    </section>
  )
}
