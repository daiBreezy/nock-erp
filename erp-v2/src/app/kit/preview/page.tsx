"use client"

// Inner viewport of /kit: one component demo (or a few, "Pill,ListPage"), chosen by ?only=<id>, in its own iframe — so sm:/lg: react to the FRAME's
// width, not the browser's (RESPONSIVE.md). The demos live in components/kit/demos.tsx.
import { Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { DEMOS } from "@/components/kit/demos"
import { showVariants } from "@/components/kit/try-variant"
import type { TokenEdit } from "@/design/css-tokens"
import { startInspector } from "@/design/inspect"
import type { VariantTry } from "@/design/variant"

function PreviewInner() {
  const sp = useSearchParams()
  const [dark, setDark] = useState(sp.get("mode") === "dark")
  const [css, setCss] = useState("")
  const shown = (sp.get("only") ?? "").split(",").filter((id) => DEMOS[id])
  const part = sp.has("part") ? Number(sp.get("part")) : undefined

  // /kit owns the light/dark switch and the colours being tried out, and streams both in
  useEffect(() => {
    const root = document.documentElement
    let tried: string[] = []
    // variants being tried: again whenever the example draws something new (a menu opens, the frame becomes a phone)
    let tries: VariantTry[] = []
    const seen = new MutationObserver(() => { if (tries.length) showVariants(document, tries) })
    seen.observe(document.body, { childList: true, subtree: true })
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "kit:state") return
      const isDark = !!e.data.dark
      setDark(isDark)
      setCss(String(e.data.css ?? ""))
      tries = (e.data.tries ?? []) as VariantTry[]
      showVariants(document, tries)
      tried.forEach((n) => root.style.removeProperty(n))
      tried = []
      for (const t of (e.data.edits ?? []) as TokenEdit[]) if (t.mode === (isDark ? "dark" : "light")) { root.style.setProperty(`--${t.name}`, t.value); tried.push(`--${t.name}`) }
    }
    window.addEventListener("message", onMsg)
    window.parent?.postMessage({ type: "kit:ready" }, window.location.origin)
    return () => { seen.disconnect(); window.removeEventListener("message", onMsg) }
  }, [])
  // see-through, so the board's dots run under the example too (owner 2026-12-24)
  useEffect(() => { for (const el of [document.documentElement, document.body]) el.style.background = "transparent" }, [])
  // no frame, no inner scrollbar (owner 2026-12-24): /kit makes the iframe as tall as the demo
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => window.parent?.postMessage({ type: "kit:height", height: Math.ceil(e.borderBoxSize[0].blockSize) }, window.location.origin))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  // click anything (popups too) → /kit shows what it is made of beside the demo
  useEffect(() => {
    const it = startInspector(document, (info) => window.parent?.postMessage({ type: "kit:picked", info }, window.location.origin))
    let wait = 0
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return
      if (e.data?.type === "kit:layer") it.layer(e.data.i)
      if (e.data?.type === "kit:clear") it.clear()
      if (e.data?.type === "kit:state") { clearTimeout(wait); wait = window.setTimeout(it.refresh, 250) } // after the colours have faded over
    }
    window.addEventListener("message", onMsg)
    return () => { clearTimeout(wait); window.removeEventListener("message", onMsg); it.stop() }
  }, [])
  // on <html>, like the app itself — popups and panels live outside this page's own box
  useEffect(() => { document.documentElement.classList.toggle("dark", dark) }, [dark])

  return <div ref={box} className="space-y-6 p-4 text-foreground">{css && <style>{css}</style>}{shown.map((id) => { const Demo = DEMOS[id]; return <Demo key={id} part={part} /> })}</div>
}

export default function KitPreviewPage() {
  return <Suspense fallback={null}><PreviewInner /></Suspense>
}
