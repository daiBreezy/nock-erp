"use client"

// Every icon ERP V2 draws, once each, beside the settings that change them all at once (owner 2026-12-24: one table, its size
// from the panel) — the way fonts.google.com/icons does it. Read from the code by design/icon-scan.ts.
import { useState, type ReactNode } from "react"
import SYMBOLS from "@/components/icons/material.json"
import { InfoTip } from "@/components/app/info-tip"
import { SearchBox, Segmented } from "@/components/app/page-layout"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ICON_AXES, ICON_FONTS, iconFont } from "@/data/design-system"
import type { IconGroup } from "@/design/icon-scan"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { put, valueOf, type SizeEdit } from "./size-editor"

export interface IconSet { groups: IconGroup[]; pictures: Record<string, ReactNode> }

const symbolOf = (name: string) => (SYMBOLS as Record<string, string>)[name]
const AXIS_TIP: Record<string, string> = {
  "icon-weight": "ความหนาของเส้น",
  "icon-grade": "ปรับความหนาทีละนิดโดยขนาดไอคอนไม่เปลี่ยน เช่น ลดลงเมื่ออยู่บนพื้นมืด",
  "icon-optical": "ปรับรายละเอียดเส้นให้เหมาะกับขนาดที่แสดง ไอคอนเล็กใช้ค่าน้อย",
}

const VIEW_SIZE = 24

export function IconGallery({ set: { groups, pictures }, ed }: { set: IconSet; ed: SizeEdit }) {
  const [q, setQ] = useState("")
  const [size, setSize] = useState(VIEW_SIZE) // of this table only: in the app each place has its own
  const material = valueOf(ed, "icon-material") !== "none"
  const nameOf = (n: string) => (material && symbolOf(n)?.replace(/(^|_)(\w)/g, (_, gap: string, c: string) => (gap ? " " : "") + c.toUpperCase())) || n.replace(/Icon$/, "")
  const find = q.trim().toLowerCase().replace(/ /g, "_")
  // two Lucide icons can share one Material Symbol: then it stands here once
  const all = new Map<string, { icon: string; names: Set<string>; sizes: Set<number> }>()
  for (const g of groups) for (const { name } of g.icons) {
    const key = nameOf(name), it = all.get(key) ?? { icon: name, names: new Set<string>(), sizes: new Set<number>() }
    it.names.add(name)
    if (g.px) it.sizes.add(g.px)
    all.set(key, it)
  }
  const shown = [...all].filter(([, i]) => [...i.names].some((n) => n.toLowerCase().includes(find.replace(/_/g, "")) || symbolOf(n)?.includes(find))).sort(([x], [y]) => x.localeCompare(y))
  return (
    <section className="space-y-4 border-t pt-6">
      <header className="flex items-end justify-between gap-4">
        <div><h3 className="text-base font-semibold">ไอคอนทั้งหมด</h3><p className="text-sm text-muted-foreground">{tx("{0} แบบ อ่านจากโค้ดที่ใช้จริงใน ERP V2", [all.size])}</p></div>
        <div data-kit-tool className="w-72 shrink-0"><SearchBox block value={q} onChange={setQ} placeholder="ค้นหาชื่อไอคอน เช่น Pencil" /></div>
      </header>
      <div className="grid grid-cols-[17rem_minmax(0,1fr)] gap-6">
        <Customize ed={ed} material={material} size={size} setSize={setSize} />
        <div className="min-w-0 space-y-6">
          {!shown.length && <p className="text-sm text-muted-foreground">ไม่พบไอคอนชื่อนี้</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-2 gap-y-3">
            {shown.map(([label, i]) => (
              <li key={label} title={[[...i.names].join(" / "), i.sizes.size ? `${[...i.sizes].join(" · ")}px` : ""].filter(Boolean).join(" — ")} className="flex min-w-0 flex-col items-center gap-2 py-2 text-center">
                <span className="grid h-12 place-items-center text-muted-foreground"><span className="block" style={{ width: size, height: size }}>{pictures[i.icon]}</span></span>
                <span className="w-full truncate text-xs text-muted-foreground">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Customize({ ed, material, size, setSize }: { ed: SizeEdit; material: boolean; size: number; setSize: (n: number) => void }) {
  const pickSource = (v: string) => { put(ed, "icon-lucide", v === "lucide" ? "inline" : "none"); put(ed, "icon-material", v === "lucide" ? "none" : "inline") }
  const reset = () => { setSize(VIEW_SIZE); put(ed, "icon-fill", "0"); for (const a of ICON_AXES) put(ed, a.name, String(a.base)) }
  // Lucide has lines of one kind only: it follows the weight, the rest waits in its place
  const only = cn(!material && "opacity-40")
  return (
    <div data-kit-tool className="sticky top-24 space-y-5 self-start border-r pr-6">
      <div className="flex h-10 items-center justify-between"><h4 className="text-sm font-semibold">Customize</h4><Button variant="ghost" size="xs" className="-mr-3" onClick={reset}>ค่าเริ่มต้น</Button></div>
      <Axis label="Size" tip="ขนาดที่ดูในตารางนี้เท่านั้น ขนาดในแอปยังตามแต่ละจุด" value={size} min={12} max={48} step={4} unit="px" onChange={setSize} />
      <div inert={ed.readOnly} className="space-y-5">
      <Segmented value={material ? "material" : "lucide"} onChange={pickSource} options={[{ value: "lucide", label: "Lucide" }, { value: "material", label: "Material" }]} label="Source" className="my-0 w-fit" />
      <div inert={!material} className={cn("space-y-1", only)}>
        <p className="text-sm">Style</p>
        <div role="group" aria-label="Style" className="flex flex-wrap gap-1">{ICON_FONTS.map((f) => <Button key={f} variant="toggle" size="xs" aria-pressed={valueOf(ed, "icon-font") === iconFont(f)} onClick={() => put(ed, "icon-font", iconFont(f))}>{f}</Button>)}</div>
      </div>
      <div inert={!material} className={cn("flex h-10 items-center justify-between", only)}>
        <span className="flex items-center gap-1 text-sm">Fill<InfoTip title="Fill" text="เติมพื้นในไอคอน" /></span>
        <Switch aria-label="Fill" checked={valueOf(ed, "icon-fill") === "1"} onCheckedChange={(on) => put(ed, "icon-fill", on ? "1" : "0")} />
      </div>
      {ICON_AXES.map((a) => {
        const free = a.name === "icon-weight" || material, v = Number(valueOf(ed, a.name))
        return <Axis key={a.name} label={a.label} tip={AXIS_TIP[a.name]} value={v} min={a.min} max={a.max} step={a.step} off={!free} onChange={(n) => put(ed, a.name, String(n))} />
      })}
      <p className={cn("text-xs text-muted-foreground", material && "invisible")}>ใช้ได้กับ Material Symbols เท่านั้น</p>
      </div>
    </div>
  )
}

function Axis({ label, tip, value, min, max, step, unit = "", off, onChange }: { label: string; tip: string; value: number; min: number; max: number; step: number; unit?: string; off?: boolean; onChange: (n: number) => void }) {
  return (
    <div inert={off} className={cn(off && "opacity-40")}>
      <p className="flex items-center justify-between text-sm"><span className="flex items-center gap-1">{label}<InfoTip title={label} text={tip} /></span><span className="font-medium tabular-nums">{value}{unit}</span></p>
      <Slider aria-label={label} min={min} max={max} step={step} value={value} onValueChange={onChange} />
      <p className="flex justify-between text-xs text-muted-foreground tabular-nums"><span>{min}{unit}</span><span>{max}{unit}</span></p>
    </div>
  )
}
