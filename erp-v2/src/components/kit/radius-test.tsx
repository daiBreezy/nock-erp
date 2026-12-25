"use client"

// ทดสอบมุมโค้ง (owner 2026-12-25): one radius, two corner shapes. Pull a corner of any card (all are linked) and see, before saving anything, how a plain corner
// and a squircle look at it — the squircle with the bigger radius from design/squircle.ts, so both look equally round. Preview only:
// nothing here is written into the code.
import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/app/page-layout"
import { RADIUS_RATIO, radiusFor } from "@/components/app/sizes"
import { fits, midInset, SQUIRCLE_FACTOR, squircleRadius } from "@/design/squircle"
import { cn } from "@/lib/utils"

const PLAIN = "var(--special)" // purple, dashed
const SQ = "var(--pink)" // pink, solid
const SIZES = [{ value: "40", label: "40" }, { value: "74", label: "74 Card เตี้ย" }, { value: "125", label: "125" }, { value: "223", label: "223 Card" }]
const squircle = (r: number): CSSProperties => ({ borderRadius: r, cornerShape: "squircle" } as CSSProperties)
const px = (n: number) => `${Math.round(n * 10) / 10}px`

/** both outlines on one box, and a dot where the middle of each curve is */
function Overlay({ r, w, h, zoom = 1 }: { r: number; w: number; h: number; zoom?: number }) {
  const R = squircleRadius(r), mid = r * midInset(2)
  const line = (style: CSSProperties) => ({ position: "absolute", inset: 0, ...style }) as CSSProperties
  return (
    <div className="relative" style={{ width: w * zoom, height: h * zoom }}>
      <div style={{ width: w, height: h, transform: `scale(${zoom})`, transformOrigin: "0 0" }} className="relative">
        <div style={line({ borderRadius: r, border: `${2 / zoom}px dashed ${PLAIN}` })} />
        <div style={line({ ...squircle(R), border: `${2 / zoom}px solid ${SQ}` })} />
        <span className="absolute size-1 -translate-1/2 rounded-full bg-foreground" style={{ left: mid, top: mid }} />
      </div>
    </div>
  )
}

const MAX = 48
const clamp = (n: number) => Math.min(MAX, Math.max(0, Math.round(n)))
/** the four corners and which way is "into the card" from each */
const CORNERS = [{ x: 1, y: 1, at: "left-0 top-0" }, { x: -1, y: 1, at: "right-0 top-0" }, { x: 1, y: -1, at: "left-0 bottom-0" }, { x: -1, y: -1, at: "right-0 bottom-0" }]

/** dots inside the corners, pulled like Figma's: towards the middle = rounder. data-no-pan: the board must not move with them */
function CornerHandles({ r, onChange }: { r: number; onChange: (r: number) => void }) {
  const pull = (e: ReactPointerEvent<HTMLSpanElement>, c: (typeof CORNERS)[number]) => {
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY, from = r
    // the board may be zoomed: screen px → card px
    const zoom = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => onChange(clamp(from + ((ev.clientX - sx) * c.x + (ev.clientY - sy) * c.y) / 2 / zoom))
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("lostpointercapture", up) }
    el.addEventListener("pointermove", move)
    el.addEventListener("lostpointercapture", up)
  }
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0
    if (!step) return
    e.preventDefault()
    onChange(clamp(r + step))
  }
  const inset = Math.max(12, r)
  return CORNERS.map((c, i) => (
    <span key={c.at} data-no-pan="" role="slider" tabIndex={i ? -1 : 0} aria-label="รัศมี" aria-valuemin={0} aria-valuemax={MAX} aria-valuenow={r}
      onPointerDown={(e) => pull(e, c)} onKeyDown={key}
      className={cn("absolute grid size-6 cursor-pointer touch-none place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring", c.at)}
      style={{ transform: `translate(${c.x * (inset - 12)}px, ${c.y * (inset - 12)}px)` }}>
      <span className="size-2.5 rounded-full border-2 border-primary bg-card" />
    </span>
  ))
}

export function RadiusTest() {
  const [r, setR] = useState(20)
  const [size, setSize] = useState("125")
  const short = Number(size), R = squircleRadius(r), mid = r * midInset(2)
  const ok = fits(R, short), supported = typeof CSS !== "undefined" && CSS.supports("corner-shape", "squircle")
  const box = "bg-card shadow-md ring-1 ring-foreground/10"
  return (
    <section data-kit-tool="" className="space-y-4 rounded-card-sm bg-background p-4 ring-1 ring-foreground/5">
      <div className="space-y-1">
        <h3 className="font-semibold">ทดสอบมุมโค้ง · มุมมนธรรมดา กับ Squircle</h3>
        <p className="text-sm text-muted-foreground">ใส่ค่าเดียว Squircle จะใช้ค่าที่ใหญ่กว่าข้างใน ให้จุดกลางของโค้งอยู่ที่เดียวกับมุมมนธรรมดา ตาเลยเห็นว่ามนเท่ากัน · ดึงจุดที่มุมการ์ดใบไหนก็ได้ ทุกใบเปลี่ยนตาม · ดูได้อย่างเดียว ไม่ได้บันทึกลงโค้ด</p>
        {!supported && <p className="text-sm text-warning">เบราว์เซอร์นี้ยังไม่รองรับ Squircle (corner-shape) ทุกอันจะเห็นเป็นมุมมนธรรมดา ลองเปิดใน Chrome</p>}
      </div>

      {/* the preview on the left, the controls on the right (owner 2026-12-25); stacked on a narrow screen */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-6">
            {[
              { name: "มุมมนธรรมดา", note: `border-radius ${r}px`, style: { borderRadius: r, cornerShape: "round" } as CSSProperties }, // the app's card rule would make this bg-card box a squircle too
              { name: "Squircle ปรับแล้ว (ที่ใช้อยู่)", note: `squircle ${px(R)} · มนเท่ามุมธรรมดา`, style: squircle(R) },
            ].map((c) => (
              <figure key={c.name} className="space-y-2">
                <div className="relative">
                  <div className={cn(box, "w-full")} style={{ ...c.style, height: Math.min(short, 223) }} />
                  <CornerHandles r={r} onChange={setR} />
                </div>
                <figcaption className="text-sm"><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground tabular-nums">{c.note}</div></figcaption>
              </figure>
            ))}
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-6">
            <figure className="space-y-2">
              <div className="overflow-hidden rounded-lg bg-muted p-3" style={{ width: 252, height: 252 }}><Overlay r={r} w={240} h={240} zoom={4} /></div>
              <figcaption className="text-xs text-muted-foreground">ขยายมุมซ้ายบน 4 เท่า</figcaption>
            </figure>
            <div className="space-y-3">
              <Overlay r={r} w={320} h={Math.min(short, 223)} />
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="text-sm tabular-nums"><span className="font-semibold">{`รัศมี ${r}px`}</span><span className="ml-3 text-muted-foreground">{`Squircle ข้างใน ${px(R)} (× ${SQUIRCLE_FACTOR.toFixed(3)}) · จุดกลาง ${px(mid)}`}</span></div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">ด้านสั้นของกล่อง</span>
            <Segmented value={size} onChange={setSize} options={SIZES} label="ด้านสั้นของกล่อง" />
            <span className="text-muted-foreground">{`สูตรปัจจุบันให้ ${radiusFor(short)}px (${(RADIUS_RATIO * 100).toFixed(2)}% ของด้านสั้น)`}</span>
            <Button variant="ghost" size="xs" onClick={() => setR(radiusFor(short))}>ลากไปค่านี้</Button>
          </div>
          <ul className="space-y-1 text-sm">
            <li className="flex items-center gap-2"><span className="w-8 border-t-2 border-dashed" style={{ borderColor: PLAIN }} />มุมมนธรรมดา (ม่วง เส้นประ)</li>
            <li className="flex items-center gap-2"><span className="w-8 border-t-2" style={{ borderColor: SQ }} />Squircle ปรับแล้ว (ชมพู เส้นทึบ)</li>
            <li className="flex items-center gap-2"><span className="ml-3.5 size-1 rounded-full bg-foreground" /><span className="ml-3">จุดกลางของโค้ง สองเส้นแตะกันตรงนี้ · สองข้าง Squircle เริ่มโค้งไกลกว่าและเนียนกว่า</span></li>
          </ul>
        </div>
      </div>
      {/* last in the section: showing up while a corner is being pulled must not push the cards (owner 2026-12-25) */}
      {!ok && <p className="text-sm text-warning">{`Squircle ${px(R)} เกินครึ่งของด้านสั้น (${short / 2}px) เบราว์เซอร์จะหดมุมลงเอง กล่องขนาดนี้เลยจะมนไม่เท่ามุมมนธรรมดา`}</p>}
    </section>
  )
}
