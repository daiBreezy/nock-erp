"use client"

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react"
import { create } from "zustand"
import { persist } from "zustand/middleware"
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, Columns3Icon, GripVerticalIcon, InfoIcon, PinIcon, PinOffIcon, RotateCcwIcon } from "@/components/icons"
import { MenuSheet } from "./menu-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { cn } from "@/lib/utils"
import { listRowClass } from "./list-row"
import { useStore } from "@/store/store"
import { HEAD, ROW, type SortState } from "./data-table"
import { Button, buttonVariants } from "@/components/ui/button"
import { Empty } from "./empty"
import { Checkbox } from "@/components/ui/checkbox"

/**
 * Data table each person can arrange for themselves (owner 2026-10-12):
 *  - drag a column by its ⋮⋮ handle (header or the "คอลัมน์" menu) to any position
 *  - pin a column → it jumps to the front and stays put while the table scrolls sideways; unpin → back to where it was
 *  - drag a column edge to make it wider / narrower (the last column by its left edge) — double-click = fit content
 *  - the "คอลัมน์" menu lists the columns in display order: drag · show / hide (checkbox) · lock
 * The layout is saved per person and per table (this browser), so each user keeps their own.
 * Cells never wrap (owner: one line per row) and are never cut off — columns grow to fit their content.
 */
export interface Column<R> {
  id: string
  label: string
  /** minimum width (the column grows to fit its content) */
  width?: string
  align?: "left" | "center" | "right"
  /** owner 2026-11-26: the alignment while this column is the LAST visible one (e.g. a Status pill sits flush right at the row end) — elsewhere `align` applies */
  alignWhenLast?: "left" | "center" | "right"
  /** owner 2026-12-08: centred while narrow (an icon only), LEFT once the column is wide enough to show words (≥ 6.5rem of content) — header and cells switch together
   *  (the cell does the same with the `@min-[6.5rem]/c` container query) */
  leftWhenWide?: boolean
  /** sort key — the header becomes a sort button */
  sort?: string
  /** ⓘ after the label — hover explains the column */
  info?: ReactNode
  cell: (row: R) => ReactNode
  /** extra classes for the cell */
  className?: string | ((row: R) => string | undefined)
  /** cannot be hidden (e.g. the name) */
  required?: boolean
  /** owner 2026-10-15: starts unticked in the column menu — shown only when someone turns it on */
  defaultHidden?: boolean
  /** owner 2026-12-15: starts pinned (Billing: the picture + the number) — always on a phone, and on a layout nobody has customised yet */
  defaultLocked?: boolean
  /** owner 2026-12-07 (table rules): `width` is the wanted width; `min` = a floor you set (the table also raises it by itself when a cell would be clipped — the
   *  narrowest is always "the content fits"); `max` = never wider (default none); `grow` = weight when the table has room to spare / must give some back
   *  (0 = keeps its width; default 1, or 0 for a `media` / `max` column). Narrower than every minimum added up → the table scrolls sideways; columns are
   *  never hidden or overlapped. Setting any of these turns the table "managed": it measures its own card (not the screen), so collapsing the side menu re-flows it. */
  min?: string
  max?: string
  grow?: number
  /** a picture column (48px, never stretched) — fixed width, and every row of the table is as tall as the picture needs */
  media?: boolean
  /** owner 2026-12-01: the column is as wide as its CELLS, not its header — a long header label is clipped with … (the full name is in the hover title) */
  fitCells?: boolean
}

/** widths: px per column once someone dragged a column edge (owner 2026-10-29) — none = columns fit their content */
interface Prefs { order: string[]; locked: string[]; hidden: string[]; widths?: Record<string, number> }

const usePrefsStore = create<{ prefs: Record<string, Prefs>; put: (key: string, p: Prefs | null) => void }>()(
  persist((set) => ({
    prefs: {},
    put: (key, p) => set((s) => {
      const prefs = { ...s.prefs }
      if (p) prefs[key] = p
      else delete prefs[key]
      return { prefs }
    }),
  }), { name: "nockerp-table-layout" }),
)

/** the columns as this person arranged them, and the actions that change it */
function useLayout<R>(tableId: string, columns: Column<R>[]) {
  const userId = useStore((s) => s.userId)
  const key = `${userId}:${tableId}`
  const saved = usePrefsStore((s) => s.prefs[key])
  const put = usePrefsStore((s) => s.put)
  const ids = columns.map((c) => c.id)
  // columns added later (not in the saved order yet) keep their place after the saved ones
  const order = saved ? [...saved.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !saved.order.includes(id))] : ids
  const locked = (saved?.locked ?? columns.filter((c) => c.defaultLocked).map((c) => c.id)).filter((id) => ids.includes(id))
  // a column that starts hidden stays hidden until turned on — also when it is new to an already-saved layout
  const fresh = columns.filter((c) => c.defaultHidden && !saved?.order.includes(c.id)).map((c) => c.id)
  const hidden = [...(saved?.hidden ?? []), ...fresh].filter((id) => ids.includes(id) && !columns.find((c) => c.id === id)?.required)
  const byId = new Map(columns.map((c) => [c.id, c]))
  // locked columns go first — their place in `order` is kept, so unlocking puts them back where they were
  const display = [...order.filter((id) => locked.includes(id)), ...order.filter((id) => !locked.includes(id))].map((id) => byId.get(id)!)
  const widths = saved?.widths
  const save = (p: Partial<Prefs>) => put(key, { order, locked, hidden, widths, ...p })
  return {
    display,
    visible: display.filter((c) => !hidden.includes(c.id)),
    locked, hidden, custom: !!saved, widths,
    setWidths: (w: Record<string, number> | undefined) => save({ widths: w }),
    /** drop `src` onto `target`: it takes the target's place (and its locked / unlocked side) */
    move(src: string, target: string) {
      if (src === target) return
      const di = display.map((c) => c.id)
      const right = di.indexOf(src) < di.indexOf(target)
      const rest = order.filter((id) => id !== src)
      const at = rest.indexOf(target) + (right ? 1 : 0)
      const nextLocked = locked.includes(target) ? [...new Set([...locked, src])] : locked.filter((id) => id !== src)
      save({ order: [...rest.slice(0, at), src, ...rest.slice(at)], locked: nextLocked })
    },
    toggleLock: (id: string) => save({ locked: locked.includes(id) ? locked.filter((x) => x !== id) : [...locked, id] }),
    toggleHidden(id: string) {
      if (hidden.includes(id)) return save({ hidden: hidden.filter((x) => x !== id) })
      // always keep at least one column on screen
      if (display.length - hidden.length <= 1) return
      save({ hidden: [...hidden, id] })
    },
    reset: () => put(key, null),
  }
}

const DRAG_TYPE = "application/x-nock-column"
/** header icons: no width until the header is hovered, then they slide open */
const justify = (a?: Column<unknown>["align"]) => (a === "right" ? "justify-end" : a === "center" ? "justify-center" : "justify-start")
const textAlign = (a?: Column<unknown>["align"]) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left")

/** owner 2026-12-25: a page's main table has no frame — it runs to the page edges, a hairline above and below, and the first / last
 *  column line up with the page title. Inside a panel or popup it keeps the card frame, so it still reads as a table there. */
const PAGE_TABLE = cn(
  "border-y bg-card sm:-mx-6 sm:[&_td:first-child]:pl-6 sm:[&_th:first-child]:pl-6 sm:[&_td:last-child]:pr-6 sm:[&_th:last-child]:pr-6",
  "in-[[role=dialog]]:mx-0 in-[[role=dialog]]:rounded-card in-[[role=dialog]]:border-y-0 in-[[role=dialog]]:shadow-sm in-[[role=dialog]]:ring-1 in-[[role=dialog]]:ring-foreground/5 max-sm:in-[[role=dialog]]:rounded-none max-sm:in-[[role=dialog]]:shadow-none max-sm:in-[[role=dialog]]:ring-0",
)

export function DataTable<R>({ id, columns, rows, rowKey, onRowClick, rowClassName, rowProps, sort, onSort, empty, minWidth = 900, fit, expanded, rowActions, maxHeight }: {
  /** one id per table — the saved layout is kept under it */
  id: string
  columns: Column<R>[]
  rows: R[]
  rowKey: (row: R) => string
  onRowClick?: (row: R) => void
  rowClassName?: (row: R) => string | undefined | false
  rowProps?: (row: R) => HTMLAttributes<HTMLTableRowElement> & Record<`data-${string}`, string | undefined>
  sort?: SortState<string>
  onSort?: (key: never) => void
  empty?: ReactNode
  minWidth?: number
  /** owner 2026-11-19: the table is only as wide as the columns showing (their `width`s added up) — it fills the card and scrolls sideways only once more columns are turned on. Replaces `minWidth`. */
  fit?: boolean
  /** owner 2026-10-19 (Bus Route): a row that opens in place — what to show under it (null = closed) */
  expanded?: (row: R) => ReactNode
  /** owner 2026-10-29: row actions are not a column — the ⋯ floats over the end of the row on hover only */
  rowActions?: (row: R) => ReactNode
  /** rows scroll inside the table and the header stays in view (owner 2026-10-29) */
  maxHeight?: string
}) {
  const L = useLayout(id, columns)
  const all = L.visible
  // owner 2026-12-07: a managed table measures ITS CARD (collapsing the side menu changes the card, not the screen)
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardW, setCardW] = useState(0)
  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setCardW(Math.floor(e.contentRect.width)))
    ro.observe(el)
    setCardW(Math.floor(el.clientWidth))
    return () => ro.disconnect()
  }, [])
  const px = (v: string | undefined, d = 120) => parseInt(v ?? "", 10) || d
  // owner 2026-12-15 (phones): a picture column is 64px (the picture 36px, 16px page margin) instead of 72px / 48px
  const phone = useIsPhone()
  const mediaW = (c: Column<R>) => (phone ? 64 : px(c.width, 72))
  const managed = all.some((c) => c.grow !== undefined || c.min || c.max || c.media)
  const hasMedia = all.some((c) => c.media)
  const userWidths = !!L.widths && all.every((c) => L.widths![c.id]) && Object.keys(L.widths).every((k) => columns.some((c) => c.id === k))
  const live = managed && cardW > 0
  // a width someone dragged is the WANTED width — a managed table still re-flows to its card; a picture column never moves from its width
  const pref = (c: Column<R>) => (c.media ? mediaW(c) : (L.widths?.[c.id] ?? px(c.width)))
  // the narrowest a column may be: what the author set (default = its width), raised by what a clipped cell was seen to need (see the effect below)
  const [need, setNeed] = useState<Record<string, number>>({})
  const minOf = (c: Column<R>) => (c.media ? mediaW(c) : L.widths?.[c.id] ? Math.min(px(c.min ?? c.width), pref(c)) : Math.max(px(c.min ?? c.width), need[c.id] ?? 0))
  const maxOf = (c: Column<R>) => (c.media ? mediaW(c) : c.max ? Math.max(px(c.max), pref(c), L.widths?.[c.id] ? 0 : need[c.id] ?? 0) : Infinity)
  const weight = (c: Column<R>) => c.grow ?? (c.media || c.max ? 0 : 1)
  const cols = all
  // owner 2026-12-15 (phones): the leftmost column is always locked while the table scrolls sideways — and a picture column with it (the picture + the first data column).
  // `all` already lists locked columns first, so this is always a run at the left edge.
  const autoLocked: string[] = []
  if (phone) { let i = 0; while (i < cols.length && cols[i].media) autoLocked.push(cols[i++].id); if (i < cols.length) autoLocked.push(cols[i].id); for (const c of cols) if (c.defaultLocked && !autoLocked.includes(c.id)) autoLocked.push(c.id) }
  const lockedIds = phone ? [...new Set([...L.locked, ...autoLocked])] : L.locked
  // the divider between the locked and the scrolling columns shows only once the table has been scrolled sideways (phones)
  const [scrolled, setScrolled] = useState(false)
  // widths: start at `width` (kept inside min…max), then share the spare room — or take the shortfall back — by `grow` weight
  const W: Record<string, number> = {}
  if (live) {
    for (const c of cols) W[c.id] = Math.min(maxOf(c), Math.max(minOf(c), pref(c)))
    const total = () => cols.reduce((a, c) => a + W[c.id], 0)
    for (let i = 0; i < 6; i++) {
      const diff = cardW - total()
      if (Math.abs(diff) < 1) break
      const pool = cols.filter((c) => weight(c) > 0 && (diff > 0 ? W[c.id] < maxOf(c) : W[c.id] > minOf(c)))
      const tw = pool.reduce((a, c) => a + weight(c), 0)
      if (!pool.length) break
      for (const c of pool) W[c.id] = Math.min(maxOf(c), Math.max(minOf(c), W[c.id] + (diff * weight(c)) / tw))
    }
    for (const c of cols) W[c.id] = Math.floor(W[c.id])
  }
  const sumW = cols.reduce((a, c) => a + (W[c.id] ?? 0), 0)
  // a cell (or header) that is clipped at its column's width tells the table what that column really needs — the minimum only ever goes UP, capped (long text
  // columns end in …); once the sum of the minimums is wider than the card the table scrolls sideways instead of squeezing / hiding columns
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card || !live) return
    const seen: Record<string, number> = {}
    card.querySelectorAll<HTMLTableRowElement>("tbody > tr").forEach((tr) => {
      if (tr.children.length !== cols.length) return
      cols.forEach((c, i) => {
        const td = tr.children[i] as HTMLElement
        if (!c.media && td.scrollWidth > td.clientWidth + 1) seen[c.id] = Math.max(seen[c.id] ?? 0, td.scrollWidth)
      })
    })
    card.querySelectorAll<HTMLElement>("thead th").forEach((th, i) => {
      const c = cols[i]
      const nat = th.querySelector<HTMLElement>("[data-natural]")?.offsetWidth
      if (c && nat && nat + 24 > th.clientWidth + 1) seen[c.id] = Math.max(seen[c.id] ?? 0, nat + 24)
    })
    setNeed((prev) => {
      let changed = false
      const next = { ...prev }
      for (const c of cols) {
        const v = Math.min(seen[c.id] ?? 0, c.max ? px(c.max) : 320)
        if (v > (next[c.id] ?? 0)) { next[c.id] = v; changed = true }
      }
      return changed ? next : prev
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measured again when the rows, the card or the widths change (`need` only ever grows, so this settles)
  }, [rows, cardW, live, need, sumW, cols.length])
  const lockedVisible = cols.filter((c) => lockedIds.includes(c.id))
  const lastLocked = lockedVisible.at(-1)?.id
  const [over, setOver] = useState<string | null>(null)
  // owner 2026-10-29: the column under the pointer (header) is tinted top to bottom, so you can see which one you are on
  const [hoverCol, setHoverCol] = useState<string | null>(null)
  // owner 2026-11-26: how much room the hovered header has — 0 = enough for the label + every icon · 1 = icons only (the label moves to a
  // popup) · 2 = very tight: the ⓘ folds into that popup too. Measured when the pointer enters the header.
  const [room, setRoom] = useState<Record<string, 0 | 1 | 2>>({})
  const [overInfo, setOverInfo] = useState(false)
  // widths saved for a different set of columns (one added / removed in the code since) are stale — fit content again
  const fixed = userWidths && !managed
  // owner 2026-12-08: dragged widths never push the table past its card — the LAST column takes whatever is left (min 120px), so the table always fits
  const totalWidth = fixed ? cols.reduce((a, c) => a + L.widths![c.id], 0) : 0
  /** drag a column edge: every column's current width is taken as the start, then only the dragged edge moves.
   *  The last column is dragged by its LEFT edge (owner) — it and the column before it trade width. */
  const startResize = (e: React.PointerEvent<HTMLSpanElement>, colId: string) => {
    e.preventDefault(); e.stopPropagation()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const base: Record<string, number> = {}
    for (const c of cols) base[c.id] = L.widths?.[c.id] ?? heads.current.get(c.id)?.offsetWidth ?? 120
    const i = cols.findIndex((c) => c.id === colId)
    const last = i === cols.length - 1 && i > 0
    const x0 = e.clientX
    const MIN = 48
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0
      const next = { ...base }
      if (last) {
        const prev = cols[i - 1].id
        const d = Math.max(MIN - base[prev], Math.min(dx, base[colId] - MIN))
        next[prev] = base[prev] + d
        next[colId] = base[colId] - d
      } else next[colId] = Math.max(MIN, base[colId] + dx)
      L.setWidths(next)
    }
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); document.body.style.cursor = "" }
    document.body.style.cursor = "col-resize"
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
  }
  // sticky offsets of the locked columns, measured from the header cells
  const heads = useRef(new Map<string, HTMLTableCellElement>())
  const [left, setLeft] = useState<Record<string, number>>({})
  const lockKey = lockedVisible.map((c) => c.id).join("|")
  useLayoutEffect(() => {
    const measure = () => {
      let x = 0
      const next: Record<string, number> = {}
      for (const c of lockedVisible) { next[c.id] = x; x += heads.current.get(c.id)?.offsetWidth ?? 0 }
      setLeft((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    heads.current.forEach((el) => ro.observe(el))
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measure when the locked set or the rows change
  }, [lockKey, rows])

  // owner 2026-12-09: how much room the HOVERED header has is measured live (it re-measures whenever the header's width changes — a column re-flowing or being dragged
  // while the pointer rests on it never shows a stale answer). Wide → the label and every icon; 
  // the whole label does not fit → the label is hidden and the icons sit centred; very tight → the ⓘ moves into the popup too.
  const hoverLocked = hoverCol ? L.locked.includes(hoverCol) : false
  useLayoutEffect(() => {
    if (!hoverCol) return
    const th = heads.current.get(hoverCol), c = cols.find((x) => x.id === hoverCol)
    if (!th || !c) return
    const measure = () => {
      const natural = th.querySelector<HTMLElement>("[data-natural]")?.offsetWidth ?? 0
      const avail = th.clientWidth - 24
      const icons = hoverLocked ? 24 : 48
      const withSort = c.sort && onSort ? 20 : 0
      // the label stays only when ALL of it fits next to the icons (owner 2026-12-25: a cut-off name mixed with icons read as clutter)
      // an icons-only row may use the WHOLE cell (it ignores the cell's side padding), icons 2px apart
      const row = (withSort ? 16 : 0) + (c.info ? 16 : 0) + 32 + 2 * ((c.sort && onSort ? 1 : 0) + (c.info ? 1 : 0) + 1)
      const lv: 0 | 1 | 2 = avail - (icons - 4) >= natural ? 0 : th.clientWidth - 4 >= row ? 1 : 2
      setRoom((r) => (r[c.id] === lv ? r : { ...r, [c.id]: lv }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(th)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measured when the hovered header, its lock state or the column set changes (and by the observer on every resize)
  }, [hoverCol, hoverLocked, cols.length, !!onSort])

  // owner 2026-12-07 (all lists): the header stays pinned to the top while the page scrolls. The table sits in an overflow-x box (needed for sideways
  // scroll), which breaks CSS `position: sticky` against the page — so the header is slid down by hand: translateY = how far the table's top has gone
  // above the visible top (the app header on a page; the scrolling box in a dialog / panel), never past the last rows. A `maxHeight` table scrolls itself.
  const theadRef = useRef<HTMLTableSectionElement>(null)
  // owner 2026-12-21: when the table fits its card (no sideways scroll) nothing needs an overflow box — so the header is pinned by plain CSS
  // `position: sticky` (no per-frame JS, no lag / bounce while scrolling); only a table that scrolls sideways uses the hand-slid header below
  const scrollBoxRef = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState(false)
  useEffect(() => {
    const box = scrollBoxRef.current, table = box?.querySelector("table")
    if (!box || !table || maxHeight) return
    const measure = () => { const t = box.querySelector("table"); if (t) setFits(t.scrollWidth <= box.clientWidth + 1) }
    const ro = new ResizeObserver(measure)
    ro.observe(box); ro.observe(table)
    measure()
    return () => ro.disconnect()
  }, [maxHeight, rows.length, columns.length])
  useEffect(() => {
    const card = cardRef.current, head = theadRef.current
    if (!card || !head || maxHeight) return
    let sp: HTMLElement | null = card.parentElement
    while (sp && !/(auto|scroll)/.test(getComputedStyle(sp).overflowY)) sp = sp.parentElement
    let raf = 0
    const run = () => {
      raf = 0
      const tb = card.querySelector("table")?.getBoundingClientRect()
      if (!tb) return
      // owner 2026-12-15: on a phone the page header is pinned (PageHeader `data-page-pin`) — the table header meets it and stays right under it
      const pin = document.querySelector("[data-page-pin]")
      const pinBottom = pin && getComputedStyle(pin).position === "sticky" ? pin.getBoundingClientRect().bottom : 0
      // owner 2026-12-21: a page with its own pinned control strip (`data-sticky-top`, e.g. the Calendar header + toolbar) — the table header stops right under it
      const strip = document.querySelector("[data-sticky-top]")
      const stripBottom = strip && getComputedStyle(strip).position === "sticky" ? strip.getBoundingClientRect().bottom : 0
      const top = Math.max(sp ? sp.getBoundingClientRect().top : Math.max(document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 0, pinBottom), stripBottom)
      if (fits) {
        // CSS sticky does the pinning — only tell it where (just under the app header / control strip) and when it is stuck
        head.style.transform = ""
        head.style.top = `${Math.max(0, top - (sp ? sp.getBoundingClientRect().top : 0))}px`
        if (tb.top < top - 0.5) head.setAttribute("data-stuck", ""); else head.removeAttribute("data-stuck")
        return
      }
      head.style.top = ""
      const dy = Math.max(0, Math.min(top - tb.top, tb.height - head.offsetHeight - 48))
      head.style.transform = dy ? `translateY(${dy}px)` : ""
      if (dy) head.setAttribute("data-stuck", ""); else head.removeAttribute("data-stuck")
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(run) }
    const target: HTMLElement | Window = sp ?? window
    target.addEventListener("scroll", queue, { passive: true })
    if (sp) window.addEventListener("scroll", queue, { passive: true })
    window.addEventListener("resize", queue)
    queue()
    return () => { target.removeEventListener("scroll", queue); if (sp) window.removeEventListener("scroll", queue); window.removeEventListener("resize", queue); if (raf) cancelAnimationFrame(raf) }
  }, [maxHeight, rows.length, fits])

  const sticky = (c: Column<R>) => lockedIds.includes(c.id)
  const stickyCls = (c: Column<R>, head: boolean) => sticky(c) && cn("sticky z-10", head ? "bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]" : "bg-card max-sm:bg-background group-hover/row:shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--muted)_40%,transparent)]", c.id === lastLocked && (!phone || scrolled) && (phone ? "after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border" : "border-r"))

  // owner 2026-12-15: on a phone the table has no frame — edge to edge, rows divided by lines
  return (
    <div ref={cardRef} className={cn(fits ? "overflow-clip" : "overflow-hidden", PAGE_TABLE, "max-sm:-mx-4 max-sm:bg-transparent")}>
      <div ref={scrollBoxRef} className={maxHeight ? "overflow-auto" : fits ? "overflow-clip" : "overflow-x-auto"} style={maxHeight ? { maxHeight } : undefined} onScroll={phone ? (e) => setScrolled(e.currentTarget.scrollLeft > 0) : undefined}>
        <table className={cn("text-sm [&_td]:align-middle [&_th]:align-middle", fixed || live ? "table-fixed" : "w-full")} style={fixed ? { width: totalWidth - L.widths![cols[cols.length - 1].id], minWidth: "100%" } : live ? { width: sumW > cardW ? sumW : "100%" } : { minWidth: fit ? cols.reduce((a, c) => a + (parseInt(c.width ?? "", 10) || 120), 0) : minWidth }}>
          <colgroup>{cols.map((c) => <col key={c.id} style={fixed ? (c.id === cols[cols.length - 1].id && cols.length > 1 ? { minWidth: 120 } : { width: L.widths![c.id] }) : live ? { width: W[c.id] } : c.width ? { width: c.width } : undefined} />)}</colgroup>
          <thead ref={theadRef} className={cn(HEAD, maxHeight ? "sticky top-0 z-20" : fits ? "sticky z-20" : "relative z-20", "bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))] [&_th]:border-b [&_th]:border-border data-[stuck]:[&_th:first-child]:rounded-tl-3xl data-[stuck]:[&_th:last-child]:rounded-tr-3xl")}>
            <tr>
              {cols.map((c) => {
                const active = !!sort?.custom && sort.key === c.sort
                const SortIcon = !active ? ArrowUpDownIcon : sort!.desc ? ArrowDownIcon : ArrowUpIcon
                // on a phone the picture + first column are pinned on their own: show them pinned (not toggleable)
const autoPin = phone && autoLocked.includes(c.id) && !L.locked.includes(c.id)
            const isLocked = L.locked.includes(c.id) || autoPin
                const isLast = cols.length > 1 && c.id === cols.at(-1)!.id
                // owner 2026-11-23 (all tables): the pin / drag icons that slide in on hover sit on the side AWAY from the text —
                // a right-aligned header (numbers) shows them on its left, a left-aligned header on its right. Mirrored order, drag handle outermost.
                const al = isLast && c.alignWhenLast ? c.alignWhenLast : c.align
                const toLeft = al === "right"
                // how much room this header has while it is hovered (0 = everything fits)
                const lv = hoverCol === c.id ? (room[c.id] ?? 0) : 0
                // owner 2026-11-26: the three header icons (sort · pin · drag) are the same size and the same colour — a 24px box each (icon-xs, 2026-12-24), no extra spacers
                // owner 2026-12-25: ONE size in every column (16×24px box, 14px glyph) — only the air between them changes: 8px from a 4.5rem column up, none below that
                const ICON = "h-6 w-4 text-muted-foreground [&_svg:not([class*='size-'])]:size-3.5 [:where(&>svg)]:m-0"
                const pinBtn = (
                      <Button variant="ghost" size="icon-xs" type="button" onClick={() => L.toggleLock(c.id)} disabled={autoPin} aria-pressed={isLocked}
                        title={isLocked ? "เลิกปักหมุด — กลับไปที่เดิม" : "ปักหมุดคอลัมน์ — ไว้ด้านหน้า ไม่เลื่อนตาม"} aria-label={isLocked ? `เลิกปักหมุด ${c.label}` : `ปักหมุด ${c.label}`}
                        className={cn(ICON, isLocked && "text-primary hover:text-primary")}>
                        {isLocked ? <PinIcon /> : <PinOffIcon />}
                      </Button>
                )
                const gripBtn = (
                      <span draggable title="ลากเพื่อย้ายคอลัมน์" aria-label={`ย้ายคอลัมน์ ${c.label}`}
                        onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, c.id); e.dataTransfer.effectAllowed = "move" }}
                        onDragEnd={() => setOver(null)}
                        className={cn(buttonVariants({ variant: "ghost", size: "icon-xs" }), ICON, "cursor-grab active:cursor-grabbing")}>
                        <GripVerticalIcon />
                      </span>
                )
                const sortNode = c.sort && onSort ? (
                  <Button variant="ghost" size="inline" type="button" title={c.label} onClick={() => (onSort as (k: string) => void)(c.sort!)} className={cn("inline-flex min-w-0 shrink items-center gap-1 text-xs font-medium hover:bg-transparent aria-expanded:bg-transparent", active && "text-foreground")}>
                    {toLeft && <SortIcon className={cn("size-3.5 shrink-0 transition-colors", active ? "text-foreground" : "text-muted-foreground group-hover/button:text-foreground")} />}<span className="truncate">{c.label}</span>{!toLeft && <SortIcon className={cn("size-3.5 shrink-0 transition-colors", active ? "text-foreground" : "text-muted-foreground group-hover/button:text-foreground")} />}
                  </Button>
                ) : <span className="truncate" title={c.label}>{c.label}</span>
                const infoNode = c.info && (
                        <span className="inline-flex" onMouseEnter={() => setOverInfo(true)} onMouseLeave={() => setOverInfo(false)}>
                        <HoverCard>
                          <HoverCardTrigger render={<Button variant="ghost" size="icon-xs" type="button" aria-label={`เกี่ยวกับคอลัมน์ ${c.label}`} className={ICON} />}>
                            <InfoIcon />
                          </HoverCardTrigger>
                          <HoverCardContent side="top" align="start" className="leading-relaxed">{c.info}</HoverCardContent>
                        </HoverCard>
                        </span>
                      )
                return (
                  <th key={c.id} ref={(el) => { if (el) heads.current.set(c.id, el); else heads.current.delete(c.id) }}
                    style={sticky(c) ? { left: left[c.id] ?? 0 } : undefined}
                    onMouseEnter={() => setHoverCol(c.id)} onMouseLeave={() => { setHoverCol((h) => (h === c.id ? null : h)); setOverInfo(false) }}
                    onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setOver(c.id) } }}
                    onDragLeave={() => setOver((o) => (o === c.id ? null : o))}
                    onDrop={(e) => { const src = e.dataTransfer.getData(DRAG_TYPE); setOver(null); if (src) L.move(src, c.id) }}
                    className={cn("group/th relative h-10 px-3 py-2 font-medium whitespace-nowrap max-sm:h-12 max-sm:first:pl-4 max-sm:last:pr-4", maxHeight && "sticky top-0 z-[5] bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]", textAlign(al), stickyCls(c, true), maxHeight && sticky(c) && "z-20", hoverCol === c.id && "bg-primary-soft text-foreground", over === c.id && "bg-primary-soft shadow-[inset_2px_0_0_var(--primary)]")}>
                    {/* owner 2026-10-12: the pin / drag icons take no room until the header is hovered — then they slide in
                        and the label gets shorter (…) inside the SAME column width: hovering never widens a column.
                        owner 2026-10-29: drag handle goes LAST, lock → pin. The invisible sizer gives the column its width. */}
                    {!c.fitCells && (
                      <span aria-hidden className="invisible flex h-0 items-center gap-1 overflow-hidden">
                        {c.label}{c.sort && onSort && <span className="size-3.5" />}{c.info && <span className="size-6" />}{isLocked && <span className="w-6" />}
                      </span>
                    )}
                    {/* the header's natural width (label + its own icons), measured when the pointer enters */}
                    <span aria-hidden data-natural className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center gap-1 whitespace-nowrap">
                      {c.label}{c.sort && onSort && <span className="size-3.5" />}{c.info && <span className="size-6" />}{isLocked && <span className="w-6" />}
                    </span>
                    {lv === 0 ? (
                      <>
                        <span className={cn("flex min-w-0 items-center [contain:inline-size]", justify(al), c.leftWhenWide && "@container/h block", hoverCol === c.id && (toLeft ? (isLocked ? "pl-5" : "pl-11") : (isLocked ? "pr-5" : "pr-11")))}>
                          {c.leftWhenWide ? (
                            <span className={cn("flex items-center", justify(al), "@min-[6.5rem]/h:justify-start")}>
                              {toLeft ? <>{isLocked && pinBtn}{infoNode}{sortNode}</> : <>{sortNode}{infoNode}{isLocked && pinBtn}</>}
                            </span>
                          ) : toLeft ? <>{isLocked && pinBtn}{infoNode}{sortNode}</> : <>{sortNode}{infoNode}{isLocked && pinBtn}</>}
                        </span>
                        {/* owner 2026-11-26: with room to spare, the drag / pin icons slide in on the free side of the header (away from the text) */}
                        <span className={cn("pointer-events-none absolute top-1/2 z-[1] flex -translate-y-1/2 items-center rounded-full px-0.5 opacity-0 transition-opacity group-hover/th:pointer-events-auto group-hover/th:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100", toLeft ? "left-1" : "right-1")}>
                          {toLeft ? <>{gripBtn}{!isLocked && pinBtn}</> : <>{!isLocked && pinBtn}{gripBtn}</>}
                        </span>
                      </>
                    ) : (
                      <>
                        {/* owner 2026-11-26: not enough room → the label is hidden and the icons are laid out in a row; the title (and, when it is really
                            tight, the ⓘ too) shows in a popup instead */}
                        <span className="@container absolute inset-0"><span className="flex size-full items-center justify-center @min-[4.5rem]:gap-2">
                          {c.sort && onSort && (
                            <Button variant="ghost" size="icon-xs" type="button" aria-label={c.label} onClick={() => (onSort as (k: string) => void)(c.sort!)} className={cn(ICON, active && "text-foreground")}>
                              <SortIcon />
                            </Button>
                          )}
                          {lv === 1 && infoNode}
                          {pinBtn}{gripBtn}
                        </span></span>
                        <HoverCard open={hoverCol === c.id && !overInfo}>
                          <HoverCardTrigger render={<span aria-hidden className="pointer-events-none absolute inset-0" />} />
                          <HoverCardContent side="top" align="start" className="leading-relaxed">
                            <p className="text-xs font-medium text-foreground">{c.label}</p>
                            {lv === 2 && c.info && <div className="mt-1.5 border-t pt-1.5 text-muted-foreground">{c.info}</div>}
                          </HoverCardContent>
                        </HoverCard>
                      </>
                    )}
                    {/* resize: right edge — the last column from its left edge */}
                    <span role="separator" aria-orientation="vertical" aria-label={`ปรับความกว้าง ${c.label}`} title="ลากเพื่อปรับความกว้าง · ดับเบิลคลิก = พอดีเนื้อหา"
                      onPointerDown={(e) => startResize(e, c.id)} onDoubleClick={() => L.setWidths(undefined)} onClick={(e) => e.stopPropagation()}
                      className={cn("group/rs absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none", isLast ? "-left-1" : "-right-1")}>
                      <span className="absolute inset-y-3.5 left-1/2 w-px -translate-x-1/2 bg-border transition-all group-hover/rs:inset-y-0 group-hover/rs:w-0.5 group-hover/rs:bg-primary" />
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const more = expanded?.(r)
              return (
                <Fragment key={rowKey(r)}>
                  <tr data-row-id={rowKey(r)} onClick={onRowClick && (() => onRowClick(r))} {...rowProps?.(r)} className={cn("group/row", ROW, hasMedia && "[&>td]:h-15", "[&>td]:whitespace-nowrap", !onRowClick && "cursor-default", more != null && "bg-primary-soft hover:bg-primary-soft", rowClassName?.(r))}>
                    {cols.map((c, ci) => (
                      <td key={c.id} style={sticky(c) ? { left: left[c.id] ?? 0 } : undefined}
                        className={cn(textAlign(ci === cols.length - 1 && cols.length > 1 && c.alignWhenLast ? c.alignWhenLast : c.align), stickyCls(c, false), (fixed || live) && "overflow-hidden text-ellipsis", hoverCol === c.id && "bg-primary/5", rowActions && ci === cols.length - 1 && !sticky(c) && "relative", typeof c.className === "function" ? c.className(r) : c.className)}>
                        {c.cell(r)}
                        {rowActions && ci === cols.length - 1 && (
                          // over the last cell, so nothing moves: hidden until the row is hovered (or its menu is open)
                          <span onClick={(e) => e.stopPropagation()}
                            className="absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-[color-mix(in_oklab,var(--muted)_40%,var(--card))] from-70% to-transparent pr-2 pl-8 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
                            {rowActions(r)}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {more != null && <tr className="border-b last:border-0"><td colSpan={cols.length} className="p-0">{more}</td></tr>}
                </Fragment>
              )
            })}
            {rows.length === 0 && <tr><td colSpan={cols.length} className="p-4"><Empty>{empty ?? "ไม่มีข้อมูล"}</Empty></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** "คอลัมน์" button (owner 2026-10-12): every column in display order — drag to reorder, tick to show / hide, lock */
export function ColumnsMenu<R>({ id, columns }: { id: string; columns: Column<R>[] }) {
  const L = useLayout(id, columns)
  const phone = useIsPhone()
  const [over, setOver] = useState<string | null>(null)
  const shown = L.display.length - L.hidden.length
  // phones pin the picture columns + the first data column on their own (same rule as the table)
  const autoLocked: string[] = []
  if (phone) { const vis = L.display.filter((c) => !L.hidden.includes(c.id)); let i = 0; while (i < vis.length && vis[i].media) autoLocked.push(vis[i++].id); if (i < vis.length) autoLocked.push(vis[i].id); for (const c of vis) if (c.defaultLocked && !autoLocked.includes(c.id)) autoLocked.push(c.id) }
  return (
    <MenuSheet title="คอลัมน์" hint="ลากเพื่อเรียง · ติ๊กเพื่อแสดง · หมุด = ปักไว้ด้านหน้า"
      // phone: the reset is the sheet's CTA section — pinned under the list with a full-width divider; a quiet row (not a filled button): dimmed (disabled) until something is changed (L.custom), then active
      footer={<Button variant="ghost" size="inline" type="button" disabled={!L.custom} onClick={L.reset} className="h-14 w-full gap-3 rounded-none text-base font-normal text-foreground hover:bg-transparent"><RotateCcwIcon className="size-4 shrink-0 text-muted-foreground" />คืนค่าเริ่มต้น</Button>}
      align="end" className="w-64 gap-0 p-1.5" bodyClassName="gap-0"
      // owner 2026-10-12: icon only — "การจัดการคอลัมน์" on hover
      trigger={(T) => (
      <HoverCard>
        <HoverCardTrigger render={<T render={<Button variant="ghost" size="icon-s" type="button" aria-label="การจัดการคอลัมน์" className={cn("relative shrink-0", L.custom ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground hover:text-foreground")} />} />}>
          <Columns3Icon />
          {L.hidden.length > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums">{L.hidden.length}</span>}
        </HoverCardTrigger>
        <HoverCardContent>การจัดการคอลัมน์{L.hidden.length > 0 ? ` · ซ่อน ${L.hidden.length}` : ""}</HoverCardContent>
      </HoverCard>
      )}>
        <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground max-sm:hidden">ลากเพื่อเรียง · ติ๊กเพื่อแสดง · หมุด = ปักไว้ด้านหน้า</p>
        <ul>
          {L.display.map((c) => {
            // on a phone the picture + first column are pinned on their own: show them pinned (not toggleable)
const autoPin = phone && autoLocked.includes(c.id) && !L.locked.includes(c.id)
            const isLocked = L.locked.includes(c.id) || autoPin
            const isShown = !L.hidden.includes(c.id)
            return (
              <li key={c.id} draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_TYPE, c.id); e.dataTransfer.effectAllowed = "move"
                  // the browser's own snapshot of a row inside the bottom sheet came out as the whole sheet — hand it a small clone of just this row
                  const row = e.currentTarget, ghost = row.cloneNode(true) as HTMLElement
                  ghost.style.cssText = `position:fixed;top:-1000px;left:0;width:${row.offsetWidth}px;background:var(--card);border-radius:12px;box-shadow:0 4px 16px rgb(0 0 0 / .15)`
                  document.body.appendChild(ghost)
                  e.dataTransfer.setDragImage(ghost, 24, row.offsetHeight / 2)
                  setTimeout(() => ghost.remove(), 0)
                }}
                onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setOver(c.id) } }}
                onDragLeave={() => setOver((o) => (o === c.id ? null : o))}
                onDrop={(e) => { const src = e.dataTransfer.getData(DRAG_TYPE); setOver(null); if (src) L.move(src, c.id) }}
                onDragEnd={() => setOver(null)}
                className={cn("flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm hover:bg-muted", listRowClass("s", { phoneOnly: true }), over === c.id && "bg-primary-soft shadow-[inset_0_2px_0_var(--primary)]")}>
                <span className="grid shrink-0 cursor-grab place-items-center max-sm:order-last max-sm:size-10"><GripVerticalIcon className="size-4 text-muted-foreground/60" aria-hidden /></span>
                <label className={cn("flex min-w-0 flex-1 items-center gap-2 max-sm:gap-3.5 max-sm:pl-3.5", c.required ? "cursor-default" : "cursor-pointer")}>
                  <Checkbox className="max-sm:size-5 max-sm:after:-inset-3.75" checked={isShown} disabled={c.required || (isShown && shown <= 1)} onCheckedChange={() => L.toggleHidden(c.id)} />
                  <span className={cn("truncate", !isShown && "text-muted-foreground")}>{c.label}</span>
                </label>
                <Button variant="ghost" size="icon-xs" type="button" onClick={() => L.toggleLock(c.id)} disabled={autoPin} aria-pressed={isLocked} aria-label={isLocked ? `เลิกปักหมุด ${c.label}` : `ปักหมุด ${c.label}`}
                  title={isLocked ? "เลิกปักหมุด — กลับไปที่เดิม" : "ปักไว้ด้านหน้า"}
                  className={cn("max-sm:ml-2", isLocked ? "text-primary" : "text-muted-foreground/60")}>
                  {isLocked ? <PinIcon /> : <PinOffIcon />}
                </Button>
              </li>
            )
          })}
        </ul>
        {/* popover: a quiet row under the list */}
        <Button variant="row" size="inline" type="button" disabled={!L.custom} onClick={L.reset}
          className="mt-1 flex w-full items-center gap-2 rounded-lg border-t px-2 pt-2 pb-1 text-left text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 max-sm:hidden">
          <RotateCcwIcon className="size-3.5" />คืนค่าเริ่มต้น
        </Button>
    </MenuSheet>
  )
}
