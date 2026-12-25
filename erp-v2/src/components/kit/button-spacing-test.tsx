"use client"

// ทดลองระยะในปุ่ม (owner 2026-12-25): one button with text and an icon, every distance adjustable and drawn large.
// Preview only: nothing here is written into the code.
// Reference — Material 3 (androidx Button.kt, ButtonDefaults): TextButtonWithIconContentPadding = 12 on the icon side, 16 on the text side,
// icon 18; ButtonWithIconContentPadding starts at 16 on the icon side. Material 3 Expressive XSmall is equal again (12 / 12, icon 20).
import { useState, type PointerEvent as ReactPointerEvent } from "react"
import { MinusIcon, PlusIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/app/page-layout"

type Values = { h: number; text: number; icon: number; gap: number; glyph: number }
// what the app's buttons use today (--button-* in globals.css)
const OURS = {
  xs: { h: 32, text: 12, icon: 8, gap: 4, glyph: 16 },
  s: { h: 40, text: 16, icon: 12, gap: 8, glyph: 16 },
  m: { h: 56, text: 24, icon: 20, gap: 8, glyph: 18 },
} satisfies Record<string, Values>
const LINE: Record<Size, number> = { xs: 20, s: 20, m: 24 } // the text's line height = the icon's box
const FONT: Record<Size, string> = { xs: "text-sm", s: "text-sm", m: "text-base" }
const SIZES = [{ value: "xs", label: "XS 32" }, { value: "s", label: "S 40" }, { value: "m", label: "M 56" }]
const FIELDS: { key: keyof Values; label: string; min: number; max: number }[] = [
  { key: "h", label: "สูง", min: 24, max: 72 },
  { key: "icon", label: "ขอบฝั่งไอคอน", min: 0, max: 40 },
  { key: "gap", label: "ช่องว่าง", min: 0, max: 16 },
  { key: "text", label: "ขอบฝั่งตัวหนังสือ", min: 0, max: 40 },
  { key: "glyph", label: "ตัวไอคอน", min: 12, max: 24 },
]
const ZOOM = 3

/** one button from the numbers; `marks` colours each distance */
function Sample({ v, size, side, marks, onPull }: { v: Values; size: Size; side: "start" | "end" | "none"; marks?: boolean; onPull?: (key: "icon" | "text", value: number) => void }) {
  const line = LINE[size]
  const pad = (key: "icon" | "text", toLeft: boolean) => {
    const pull = (e: ReactPointerEvent<HTMLSpanElement>) => {
      e.preventDefault()
      e.stopPropagation()
      const el = e.currentTarget, sx = e.clientX, from = v[key]
      // the drawing is zoomed, and so may the board be: screen px → button px
      const scale = el.offsetWidth ? (el.getBoundingClientRect().width / el.offsetWidth) * ZOOM : ZOOM
      el.setPointerCapture(e.pointerId)
      const move = (ev: PointerEvent) => onPull!(key, Math.min(40, Math.max(0, Math.round(from + ((ev.clientX - sx) * (toLeft ? -1 : 1)) / scale))))
      const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("lostpointercapture", up) }
      el.addEventListener("pointermove", move)
      el.addEventListener("lostpointercapture", up)
    }
    return <span data-no-pan="" onPointerDown={onPull ? pull : undefined} className={`self-stretch ${marks ? "bg-pink/30" : ""} ${onPull ? "cursor-ew-resize touch-none" : ""}`} style={{ width: v[key] }} />
  }
  const icon = (
    <span className={`grid shrink-0 place-items-center ${marks ? "bg-primary-foreground/30" : ""}`} style={{ width: line, height: line }}>
      <PlusIcon style={{ width: v.glyph, height: v.glyph }} />
    </span>
  )
  const gap = <span className={marks ? "self-stretch bg-warning/60" : ""} style={{ width: v.gap }} />
  return (
    <span className={`inline-flex items-center overflow-hidden rounded-full bg-primary font-medium whitespace-nowrap text-primary-foreground ${FONT[size]}`} style={{ height: v.h }}>
      {pad(side === "start" ? "icon" : "text", true)}
      {side === "start" && <>{icon}{gap}</>}
      <span className={marks ? "bg-primary-foreground/20" : ""} style={{ lineHeight: `${line}px` }}>เพิ่มคลาส</span>
      {side === "end" && <>{gap}{icon}</>}
      {pad(side === "end" ? "icon" : "text", false)}
    </span>
  )
}

export type Size = keyof typeof OURS
export function ButtonSpacingTest({ size, onSize }: { size: Size; onSize: (s: Size) => void }) {
  const [v, setV] = useState<Values>(OURS[size])
  // the size may be picked in the box below too
  const [at, setAt] = useState(size)
  if (at !== size) { setAt(size); setV(OURS[size]) }
  const set = (key: keyof Values, value: number) => setV((all) => ({ ...all, [key]: value }))
  const line = LINE[size]
  return (
    <section data-kit-tool="" className="space-y-4 rounded-card-sm bg-background p-4 ring-1 ring-foreground/5">
      <div className="space-y-1">
        <h3 className="font-semibold">ทดลองระยะในปุ่ม · ตัวหนังสือกับไอคอน</h3>
        <p className="text-sm text-muted-foreground">กด − + หรือดึงแถบสีชมพูบนปุ่มใหญ่ · ดูได้อย่างเดียว ไม่ได้บันทึกลงโค้ด</p>
      </div>
      {/* the preview on the left, the controls on the right (owner 2026-12-25); stacked on a narrow screen */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-2xl bg-muted/50">
            <span style={{ transform: `scale(${ZOOM})` }}><Sample v={v} size={size} side="start" marks onPull={set} /></span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Sample v={v} size={size} side="start" />
            <Sample v={v} size={size} side="end" />
            <Sample v={{ ...v, icon: v.text }} size={size} side="none" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={size} onChange={(s) => onSize(s as Size)} options={SIZES} label="ขนาดปุ่ม" />
            <Button variant="outline" size="xs" onClick={() => setV(OURS[size])}>ค่าที่ใช้อยู่</Button>
          </div>
          <div className="space-y-2 text-sm">
            {FIELDS.map((f) => (
              <div key={f.key} className="flex items-center gap-1">
                <span className="mr-auto text-muted-foreground">{f.label}</span>
                <Button variant="ghost" size="icon-xs" aria-label={`ลด ${f.label}`} disabled={v[f.key] <= f.min} onClick={() => set(f.key, v[f.key] - 1)}><MinusIcon /></Button>
                <span className="w-7 text-center font-semibold tabular-nums">{v[f.key]}</span>
                <Button variant="ghost" size="icon-xs" aria-label={`เพิ่ม ${f.label}`} disabled={v[f.key] >= f.max} onClick={() => set(f.key, v[f.key] + 1)}><PlusIcon /></Button>
              </div>
            ))}
          </div>
          <ul className="space-y-1 text-sm">
            <li className="tabular-nums">{`กล่องไอคอนสูงเท่าบรรทัดตัวหนังสือ = ${line}px`}</li>
            <li className="tabular-nums">{`ขอบบนล่าง = (สูง ${v.h} − ${line}) ÷ 2 = ${(v.h - line) / 2}px`}</li>
            <li className="tabular-nums">{`ฝั่งตัวหนังสือ ${v.text}px · ฝั่งไอคอน ${v.icon}px`}</li>
            <li className="text-muted-foreground">Material 3 แบบข้อความมีไอคอน: ฝั่งไอคอน 12 ฝั่งตัวหนังสือ 16 · แบบ Expressive ขนาด XS กลับมาเท่ากัน 12 / 12</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
