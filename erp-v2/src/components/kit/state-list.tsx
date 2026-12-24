"use client"

// /kit: the states of a control side by side, each held still, with what it changes written under it (read from the control's own classes).
import { useEffect, useState, type ReactNode } from "react"
import { changesIn, holdStates, type Change } from "@/design/state-show"

/** `from` = the class prefix that draws it ("hover", "disabled"); null = the resting look */
export interface StateInfo { name: string; when: string; from: string | null; props: Record<string, string | boolean> }

const say = (c: Change) => {
  const colour = `${c.name}${c.amount ? ` ${c.amount}%` : ""}`
  return { bg: `พื้น ${colour}`, text: `ตัวหนังสือ ${colour}`, border: `ขอบ ${colour}`, ring: `วงรอบ ${c.amount}px`, shadow: "เงาลึกขึ้น", underline: "ขีดเส้นใต้", down: "ขยับลง 1px", fade: `จางเหลือ ${c.amount}%`, mix: "พื้นเข้มขึ้นนิดหน่อย" }[c.what]
}

export function StateList({ states, classes, children }: { states: readonly StateInfo[]; classes: string; children: (props: StateInfo["props"]) => ReactNode }) {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const root = document.documentElement, read = () => setDark(root.classList.contains("dark"))
    read()
    const seen = new MutationObserver(read)
    seen.observe(root, { attributes: true, attributeFilter: ["class"] })
    return () => seen.disconnect()
  }, [])
  return (
    <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 border-t pt-4 sm:grid-cols-3 lg:grid-cols-5">
      {states.map((s) => {
        const all = s.from ? changesIn(classes, s.from, dark) : []
        return (
          <li key={s.name} className="min-w-0 space-y-2">
            <div><p className="text-sm font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{s.when}</p></div>
            {children(s.props)}
            {s.from && <div className="text-xs text-muted-foreground">{all.length ? all.map((c) => <p key={c.what}>{say(c)}</p>) : <p>เหมือนปกติ</p>}</div>}
          </li>
        )
      })}
    </ul>
  )
}

/** once per demo page: makes data-show work */
export const useHeldStates = () => useEffect(() => holdStates(document), [])
