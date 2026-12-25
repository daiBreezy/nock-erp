"use client"

// มุมโค้งกล่องเดียวจบ (owner 2026-12-25: "รวมเป็นเรื่องเดียว"): one box, two rules at once. The box's corner is never more than 22.37% of
// its short side, and whatever sits inside takes that corner minus the padding. Preview only: nothing here is written into the code.
import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react"
import { MinusIcon, PlusIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { RADIUS_RATIO } from "@/components/app/sizes"
import { squircleRadius } from "@/design/squircle"

// each one brings its own size, corner, padding and content, so it looks like the real thing
const PRESETS = [{ kind: "menu", label: "เมนู", w: 180, h: 128, r: 22, pad: 4 }, { kind: "kpi", label: "KPI", w: 240, h: 88, r: 17, pad: 8 }, { kind: "card", label: "การ์ด", w: 320, h: 223, r: 28, pad: 12 }]
const MIN = 40, MAX_W = 360, MAX_H = 240, ROW = 36
const clamp = (n: number, max: number) => Math.min(max, Math.max(MIN, Math.round(n)))

function Inside({ kind, radius }: { kind: string; radius: number }) {
  const style = { borderRadius: radius }
  if (kind === "kpi") return <div className="h-full bg-primary-soft px-3 py-2" style={style}><div className="text-xs text-muted-foreground">นักเรียนทั้งหมด</div><div className="text-2xl font-semibold tabular-nums">54</div></div>
  return (
    <div className="space-y-px">
      {kind === "card" && <h4 className="px-3 pb-2 font-semibold">คลาสวันนี้</h4>}
      {["คณิต", "วิทย์", "อังกฤษ"].map((t) => <div key={t} className="flex items-center justify-between bg-primary-soft px-3 text-sm" style={{ ...style, height: ROW }}><span>{t}</span>{kind === "card" && <span className="text-muted-foreground tabular-nums">16:00</span>}</div>)}
    </div>
  )
}

export function CornerResizeTest() {
  const [kind, setKind] = useState("menu")
  const [box, setBox] = useState({ w: PRESETS[0].w, h: PRESETS[0].h })
  const [base, setBase] = useState(PRESETS[0].r)
  const [pad, setPad] = useState(PRESETS[0].pad)
  const outer = Math.min(base, Math.round(Math.min(box.w, box.h) * RADIUS_RATIO))
  // a row cannot be rounder than half its height
  const inner = Math.min(kind === "kpi" ? Infinity : ROW / 2, Math.max(0, outer - pad))
  const fields = [
    { label: "มุมกล่อง", value: base, set: setBase, max: 36 },
    { label: "ระยะขอบ (padding)", value: pad, set: setPad, max: 20 },
  ]

  const pull = (e: ReactPointerEvent<HTMLSpanElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY, from = box
    // the board may be zoomed: screen px → box px
    const zoom = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => setBox({ w: clamp(from.w + (ev.clientX - sx) / zoom, MAX_W), h: clamp(from.h + (ev.clientY - sy) / zoom, MAX_H) })
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("lostpointercapture", up) }
    el.addEventListener("pointermove", move)
    el.addEventListener("lostpointercapture", up)
  }

  return (
    <section data-kit-tool="" className="space-y-4 rounded-card-sm bg-background p-4 ring-1 ring-foreground/5">
      <div className="space-y-1">
        <h3 className="font-semibold">ทดสอบมุมโค้ง · กล่องและของข้างใน</h3>
        <p className="text-sm text-muted-foreground">เลือกแบบ ดึงจุดที่มุมเพื่อย่อขยาย หรือกด − + · ดูได้อย่างเดียว ไม่ได้บันทึกลงโค้ด</p>
      </div>
      {/* the preview on the left, the controls on the right (owner 2026-12-25); stacked on a narrow screen */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* a fixed stage, so nothing below moves while the box is pulled */}
        <div className="h-72 rounded-2xl bg-muted/50 p-4">
          <div className="relative" style={{ width: box.w, height: box.h, maxWidth: "100%" }}>
            <div className="h-full overflow-hidden bg-card shadow-lg ring-1 ring-foreground/10" style={{ padding: pad, borderRadius: squircleRadius(outer), cornerShape: "squircle" } as CSSProperties}><Inside kind={kind} radius={inner} /></div>
            <span data-no-pan="" onPointerDown={pull} aria-label="ดึงเพื่อย่อขยาย" className="absolute -right-3 -bottom-3 grid size-6 cursor-nwse-resize touch-none place-items-center">
              <span className="size-3 rounded-full border-2 border-primary bg-card" />
            </span>
          </div>
        </div>
        <div className="space-y-4">
          <div className="space-y-3 text-sm">
            <div className="flex gap-2">
              {PRESETS.map((p) => <Button key={p.kind} variant={kind === p.kind ? "secondary" : "outline"} size="xs" aria-pressed={kind === p.kind} onClick={() => { setKind(p.kind); setBox({ w: p.w, h: p.h }); setBase(p.r); setPad(p.pad) }}>{p.label}</Button>)}
            </div>
            {fields.map((f) => (
              <div key={f.label} className="flex items-center gap-1">
                <span className="mr-auto text-muted-foreground">{f.label}</span>
                <Button variant="ghost" size="icon-xs" aria-label={`ลด ${f.label}`} disabled={f.value <= 0} onClick={() => f.set(f.value - 1)}><MinusIcon /></Button>
                <span className="w-7 text-center font-semibold tabular-nums">{f.value}</span>
                <Button variant="ghost" size="icon-xs" aria-label={`เพิ่ม ${f.label}`} disabled={f.value >= f.max} onClick={() => f.set(f.value + 1)}><PlusIcon /></Button>
              </div>
            ))}
          </div>
          <div className="space-y-1 text-sm tabular-nums">
            <div>{`มุมกล่อง ${outer}px · มุมข้างใน ${inner}px`}</div>
            <div className="text-xs text-muted-foreground">กฎ: มุมกล่องไม่เกิน 22.37% ของด้านสั้น · มุมข้างใน = มุมกล่อง − ระยะขอบ</div>
          </div>
        </div>
      </div>
    </section>
  )
}
