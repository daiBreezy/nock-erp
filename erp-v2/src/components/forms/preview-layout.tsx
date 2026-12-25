"use client"
/* eslint-disable no-restricted-syntax -- ds-exception: phone frame mock-up, not themed UI */

// One layout for both tabs of ฟอร์มผู้ปกครอง (owner 2026-11-06, so it's the same wherever you open it):
// the picker as a switch + its controls + เริ่มใหม่ on one row; the phone on the left, what it is on the right.
import { useEffect, useRef, useState } from "react"
import { RotateCwIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { tx } from "@/lib/i18n"

export function PreviewLayout({ picker, controls, onRestart, phone, info, panel }: {
  picker: React.ReactNode
  /** extra controls after the picker (language, brand, open in a new tab) */
  controls?: React.ReactNode
  onRestart: () => void
  phone: React.ReactNode
  info: React.ReactNode
  /** owner 2026-12-08: the info side as a Panel — fixed header + fixed bottom CTA bar, only the body scrolls; the phone's own controls sit above the phone */
  panel?: { title: React.ReactNode; footer: React.ReactNode }
}) {
  const bar = (
    <div className="flex flex-wrap items-center gap-2 [&>button]:whitespace-nowrap">
      {picker}
      {controls}
      <Button variant="outline" onClick={onRestart}><RotateCwIcon /> เริ่มใหม่</Button>
    </div>
  )
  const frame = <div className={(panel ? "h-190 lg:h-[calc(100svh-17.25rem)] lg:max-h-[56rem] lg:min-h-[34rem]" : "h-190") + " mx-auto w-97.5 max-w-full overflow-hidden rounded-[2.5rem] border-8 border-zinc-800 bg-zinc-800 shadow-xl"}>{phone}</div>
  if (panel) return <SplitPanel left={<div className="space-y-4">{bar}{frame}</div>} panel={panel} info={info} />
  return (
    <div className="space-y-4">
      {bar}
      <div className="grid items-start gap-4 lg:grid-cols-[390px_1fr]">
        {frame}
        <section className="h-190 max-h-190 space-y-4 overflow-y-auto rounded-card bg-card p-5 shadow-sm ring-1 ring-foreground/10">{info}</section>
      </div>
    </div>
  )
}

const SPLIT_KEY = "nockerp-form-split"
const LEFT_MIN = 440
const RIGHT_MIN = 360

/** Phone | divider | panel. No card box: a line splits left and right; drag the line to resize (double-click resets). Header and bottom bar of the panel stay put. */
function SplitPanel({ left, panel, info }: { left: React.ReactNode; panel: { title: React.ReactNode; footer: React.ReactNode }; info: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState<number | null>(null)
  const [drag, setDrag] = useState(false)
  useEffect(() => { const v = Number(localStorage.getItem(SPLIT_KEY)); if (v) queueMicrotask(() => setW(v)) }, [])
  const move = (x: number) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return
    setW(Math.round(Math.min(Math.max(x - r.left, LEFT_MIN), r.width - RIGHT_MIN)))
  }
  return (
    <div ref={box} className="flex flex-col gap-6 lg:flex-row lg:gap-0">
      <div className="min-w-0 lg:pr-6" style={w ? { flex: `0 0 ${w}px` } : { flex: "1 1 0" }}>{left}</div>
      <div role="separator" aria-orientation="vertical" aria-label={tx("ลากเพื่อย่อ/ขยาย")} title={tx("ลากเพื่อย่อ/ขยาย · ดับเบิลคลิกเพื่อรีเซ็ต")} data-no-pan
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true) }}
        onPointerMove={(e) => { if (drag) move(e.clientX) }}
        onPointerUp={() => { setDrag(false); if (w) localStorage.setItem(SPLIT_KEY, String(w)) }}
        onDoubleClick={() => { setW(null); localStorage.removeItem(SPLIT_KEY) }}
        className="group hidden w-3 shrink-0 cursor-col-resize touch-none justify-center lg:flex">
        <span className={"h-full w-px transition-colors group-hover:w-0.5 group-hover:bg-primary/60 " + (drag ? "w-0.5 bg-primary" : "bg-border")} />
      </div>
      <section className="relative h-190 min-w-0 lg:h-auto lg:pl-6" style={w ? { flex: "1 1 0", minWidth: RIGHT_MIN } : { flex: "1 1 0" }}>
        <div className="flex h-full flex-col lg:absolute lg:inset-0 lg:left-6">
          <header className="shrink-0 border-b pb-3">{panel.title}</header>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto py-4 pr-2">{info}</div>
          <footer className="shrink-0 border-t pt-3 [&>div]:mt-0">{panel.footer}</footer>
        </div>
      </section>
    </div>
  )
}
