"use client"

// One demo in its own small viewport: drag the right edge (or pick a width) and the component's sm:/lg: react to the
// frame, not to the browser window. Light/dark and the colours being tried out are streamed in.
import { useEffect, useRef, useState } from "react"
import { useEdgeDrag } from "@/components/ui/sheet"
import type { TokenEdit } from "@/design/css-tokens"
import type { VariantTry } from "@/design/variant"
import type { Picked } from "./inspector"

/** picked in the bar at the top of /kit (owner 2026-12-24): the example turns into what that screen shows */
export type Device = "mobile" | "tablet" | "desktop"
const DEVICE_W = { mobile: 375, tablet: 768 } as const
/** the narrowest width the app still treats as a computer (lg) — with less room than that the example is drawn smaller, not as a tablet */
const DESKTOP_MIN = 1024

/** the demo's own padding (room for shadows); the iframe is pulled out by it so the demo lines up with the text above */
const PAD = 16

export function Frame({ id, part, device, dark, edits, css, tries, height, onPick }: { id: string; /** one group of the demo only */ part?: number; device: Device; tries: VariantTry[]; dark: boolean; edits: TokenEdit[]; /** colours chosen but not saved, as a stylesheet */ css: string; height: number; onPick: (p: Picked | null) => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [dragged, setDragged] = useState<{ device: Device; w: number } | null>(null) // px, until another screen is picked
  const [room, setRoom] = useState(0)
  const [tall, setTall] = useState(0) // the demo's own height
  const [src] = useState(() => `/kit/preview?only=${id}&mode=${dark ? "dark" : "light"}${part === undefined ? "" : `&part=${part}`}`)

  useEffect(() => {
    const post = () => frame.current?.contentWindow?.postMessage({ type: "kit:state", dark, edits, css, tries }, window.location.origin)
    post()
    // a frame that has just loaded asks for the current state
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return
      if (e.data?.type === "kit:ready") post()
      if (e.data?.type === "kit:picked") {
        const send = (m: object) => frame.current?.contentWindow?.postMessage(m, window.location.origin)
        const box = frame.current!.getBoundingClientRect(), zoom = box.width / frame.current!.offsetWidth
        onPick(e.data.info ? { info: e.data.info, x: { left: box.left + e.data.info.x.left * zoom, right: box.left + e.data.info.x.right * zoom }, layer: (i) => send({ type: "kit:layer", i }), clear: () => send({ type: "kit:clear" }) } : null)
      }
      if (e.data?.type === "kit:height") setTall(Number(e.data.height) || 0)
    }
    window.addEventListener("message", onMsg)
    return () => window.removeEventListener("message", onMsg)
  }, [dark, edits, css, tries, onPick])

  // the wheel over the example belongs to the board around it (kit/canvas.tsx): hand it on, unless something inside scrolls by itself
  useEffect(() => {
    const f = frame.current
    if (!f) return
    let off = () => {}
    const listen = () => {
      off()
      const doc = f.contentDocument, win = doc?.defaultView
      if (!doc || !win) return
      const scrolls = (from: Element | null) => {
        for (let e = from; e && e !== doc.body && e !== doc.documentElement; e = e.parentElement)
          if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(win.getComputedStyle(e).overflowY)) return true
        return false
      }
      const on = (e: WheelEvent) => {
        if (!(e.ctrlKey || e.metaKey) && scrolls(e.target as Element)) return
        e.preventDefault()
        const box = f.getBoundingClientRect(), zoom = box.width / f.offsetWidth
        f.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: box.left + e.clientX * zoom, clientY: box.top + e.clientY * zoom, deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }))
      }
      doc.addEventListener("wheel", on, { passive: false })
      off = () => doc.removeEventListener("wheel", on)
    }
    listen()
    f.addEventListener("load", listen)
    return () => { f.removeEventListener("load", listen); off() }
  }, [])

  useEffect(() => {
    if (!wrap.current) return
    const ro = new ResizeObserver(([e]) => setRoom(Math.round(e.contentRect.width) + PAD * 2))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  const drag = useEdgeDrag((x) => {
    const box = wrap.current?.getBoundingClientRect()
    if (box) setDragged({ device, w: Math.round(Math.min(Math.max(x - box.left + PAD, 300), box.width + PAD * 2)) })
  })
  const w = dragged?.device === device ? dragged.w : device === "desktop" ? Math.max(room, DESKTOP_MIN) : DEVICE_W[device]
  const scale = room && w > room ? room / w : 1
  const h = Math.max(height, tall)

  return (
    <div ref={wrap} className="space-y-2">
      <p className="text-right text-xs text-muted-foreground tabular-nums">{room ? `${w}px${scale < 1 ? ` · ${Math.round(scale * 100)}%` : ""}` : ""}</p>
      <div className="relative -mx-4" style={{ width: room ? w * scale : "calc(100% + 2rem)", height: h * scale }}>
        <iframe ref={frame} src={src} title={id} className="block origin-top-left" style={{ width: room ? w : "100%", height: h, transform: scale < 1 ? `scale(${scale})` : undefined }} />
        <div role="separator" aria-orientation="vertical" aria-label="ลากปรับความกว้าง" title="ลากปรับความกว้าง" onPointerDown={drag} onDoubleClick={() => setDragged(null)}
          className="group/rs absolute inset-y-0 right-0 z-10 w-3 cursor-col-resize touch-none">
          <span className="absolute top-1/2 left-1/2 h-10 w-1 -translate-1/2 rounded-full bg-border transition-colors group-hover/rs:bg-primary/50 group-active/rs:bg-primary" />
        </div>
      </div>
    </div>
  )
}
