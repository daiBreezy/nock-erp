"use client"

import { useEffect, useState } from "react"
import type { Found, InkSource } from "@/design/class-swap"

/** where in the code this look is written: undefined = still looking, null = not in one place that can be changed from here */
export function useFound(source: InkSource | undefined, page: string): Found | null | undefined {
  // only what says where to look: a measure that changes while a size is dragged must not start the search again
  const ask = source && JSON.stringify({ find: { classes: source.classes, target: source.target, prop: source.prop, variant: source.variant, comps: [...source.comps, page] } })
  const [answer, setAnswer] = useState<{ ask: string; found: Found | null } | null>(null)
  useEffect(() => {
    if (!ask) return
    let on = true
    const tell = (found: Found | null) => { if (on) setAnswer({ ask, found }) }
    fetch("/api/design-classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: ask }).then((r) => r.json()).then((r) => tell(r.found ?? null)).catch(() => tell(null))
    return () => { on = false }
  }, [ask])
  return !ask ? null : answer?.ask === ask ? answer.found : undefined
}
