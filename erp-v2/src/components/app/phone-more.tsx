"use client"

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { useIsPhone } from "@/hooks/use-mobile"
import { InlineMenusCtx } from "@/components/ui/inline-menu-context"

/**
 * owner 2026-12-23 — ONE phone sheet per list page: the ⋯ in the header holds the main button, the branch AND the page's filters / show-menu.
 * ListPage provides this; a <FilterMenu>/<ShowMenu> inside it draws no button of its own on a phone — it portals its rows into the sheet's slot and reports how many are on (the badge on ⋯).
 * Outside a ListPage (no provider) they keep their own sheet.
 */
export type PhoneMore = { slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void; counts: Record<string, number>; setCount: (id: string, n: number | null) => void }
export const PhoneMoreCtx = createContext<PhoneMore | null>(null)
export function PhoneMoreProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const setCount = useCallback((id: string, n: number | null) => setCounts((c) => {
    if (n === null) { if (!(id in c)) return c; const next = { ...c }; delete next[id]; return next }
    return c[id] === n ? c : { ...c, [id]: n }
  }), [])
  const value = useMemo(() => ({ slot, setSlot, counts, setCount }), [slot, counts, setCount])
  return <PhoneMoreCtx.Provider value={value}>{children}</PhoneMoreCtx.Provider>
}
/** a menu that lives inside the page's ⋯ sheet on a phone: `put(node)` portals it into the slot (or returns null while the sheet is closed); `merged` = true when there is a sheet to join */
export function useMergedIntoSheet(n: number) {
  const more = useContext(PhoneMoreCtx)
  const phone = useIsPhone()
  const merged = !!more && phone
  const id = useId()
  const setCount = more?.setCount
  useEffect(() => {
    if (!merged || !setCount) return
    setCount(id, n)
    return () => setCount(id, null)
  }, [merged, setCount, id, n])
  return { merged, put: (node: ReactNode) => (more?.slot ? createPortal(<InlineMenusCtx.Provider value={{ inline: true, close: () => {} }}>{node}</InlineMenusCtx.Provider>, more.slot) : null) }
}

