"use client"

// ทดสอบมุมโค้ง (owner 2026-12-25): one radius, two corner shapes. Drag the radius and see, before saving anything, how a plain corner
// and a squircle look at it — the squircle with the bigger radius from design/squircle.ts, so both look equally round. Preview only:
// nothing here is written into the code.
import { useState, type CSSProperties } from "react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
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

export function RadiusTest() {
  const [r, setR] = useState(20)
  const [size, setSize] = useState("125")
  const short = Number(size), R = squircleRadius(r), mid = r * midInset(2)
  const ok = fits(R, short), supported = typeof CSS !== "undefined" && CSS.supports("corner-shape", "squircle")
  const box = "bg-card shadow-md ring-1 ring-foreground/10"
  return (
    <section className="space-y-4 rounded-card-sm p-4 ring-1 ring-foreground/5">
      <div className="space-y-1">
        <h3 className="font-semibold">ทดสอบมุมโค้ง · มุมมนธรรมดา กับ Squircle</h3>
        <p className="text-sm text-muted-foreground">ใส่ค่าเดียว Squircle จะใช้ค่าที่ใหญ่กว่าข้างใน ให้จุดกลางของโค้งอยู่ที่เดียวกับมุมมนธรรมดา ตาเลยเห็นว่ามนเท่ากัน · ลากดูได้อย่างเดียว ไม่ได้บันทึกลงโค้ด</p>
        {!supported && <p className="text-sm text-warning">เบราว์เซอร์นี้ยังไม่รองรับ Squircle (corner-shape) ทุกอันจะเห็นเป็นมุมมนธรรมดา ลองเปิดใน Chrome</p>}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <Slider aria-label="รัศมี" min={0} max={48} step={1} value={r} onValueChange={(v) => setR(Array.isArray(v) ? v[0] : v)} />
        <div className="w-44 text-sm tabular-nums"><div className="font-semibold">{`รัศมี ${r}px`}</div><div className="text-muted-foreground">{`Squircle ข้างใน ${px(R)} (× ${SQUIRCLE_FACTOR.toFixed(3)}) · จุดกลาง ${px(mid)}`}</div></div>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">ด้านสั้นของกล่อง</span>
        <Segmented value={size} onChange={setSize} options={SIZES} label="ด้านสั้นของกล่อง" />
        <span className="text-muted-foreground">{`สูตรปัจจุบันให้ ${radiusFor(short)}px (${(RADIUS_RATIO * 100).toFixed(2)}% ของด้านสั้น)`}</span>
        <Button variant="ghost" size="xs" onClick={() => setR(radiusFor(short))}>ลากไปค่านี้</Button>
      </div>
      {!ok && <p className="text-sm text-warning">{`Squircle ${px(R)} เกินครึ่งของด้านสั้น (${short / 2}px) เบราว์เซอร์จะหดมุมลงเอง กล่องขนาดนี้เลยจะมนไม่เท่ามุมมนธรรมดา`}</p>}

      <div className="grid grid-cols-3 gap-6">
        {[
          { name: "มุมมนธรรมดา", note: `border-radius ${r}px`, style: { borderRadius: r } as CSSProperties },
          { name: "Squircle ค่าเดิม (ที่ใช้อยู่)", note: `squircle ${r}px · ดูมนน้อยกว่า`, style: squircle(r) },
          { name: "Squircle ปรับแล้ว", note: `squircle ${px(R)} · มนเท่ามุมธรรมดา`, style: squircle(R) },
        ].map((c) => (
          <figure key={c.name} className="space-y-2">
            <div className={cn(box, "w-full")} style={{ ...c.style, height: Math.min(short, 223) }} />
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
          <ul className="space-y-1 text-sm">
            <li className="flex items-center gap-2"><span className="w-8 border-t-2 border-dashed" style={{ borderColor: PLAIN }} />มุมมนธรรมดา (ม่วง เส้นประ)</li>
            <li className="flex items-center gap-2"><span className="w-8 border-t-2" style={{ borderColor: SQ }} />Squircle ปรับแล้ว (ชมพู เส้นทึบ)</li>
            <li className="flex items-center gap-2"><span className="ml-3.5 size-1 rounded-full bg-foreground" /><span className="ml-3">จุดกลางของโค้ง สองเส้นแตะกันตรงนี้ · สองข้าง Squircle เริ่มโค้งไกลกว่าและเนียนกว่า</span></li>
          </ul>
        </div>
      </div>
    </section>
  )
}
