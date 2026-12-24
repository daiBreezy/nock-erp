"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { cn } from "@/lib/utils"

/** Shared bits for list pages shown as data tables (owner 2026-09-28: tables, not cards — easier to scan).
 *  Lists are always paged so a branch with thousands of rows stays fast. The table itself is `DataTable` (data-grid.tsx). */

/** `custom` = the person picked this column; false = the page's default order (no arrow shown on any header) */
export interface SortState<K extends string> { key: K; desc: boolean; custom?: boolean }

/**
 * Three states per header (owner 2026-10-12): default → ↑ ascending → ↓ descending → default again.
 * In the default state the rows keep the page's own order (`initial` / `desc`).
 */
export function useSort<K extends string>(initial: K, desc = false) {
  const base: SortState<K> = { key: initial, desc, custom: false }
  const [sort, setSort] = useState<SortState<K>>(base)
  const toggle = (key: K) => setSort((s) => (!s.custom || s.key !== key ? { key, desc: false, custom: true } : !s.desc ? { key, desc: true, custom: true } : base))
  return { sort, toggle }
}

export function usePage<T>(rows: T[], size = 25) {
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const p = Math.min(page, pages - 1)
  return { rows: rows.slice(p * size, p * size + size), page: p, pages, total: rows.length, size, setPage }
}

export function Pager({ page, pages, total, size, setPage, unit = "รายการ" }: { page: number; pages: number; total: number; size: number; setPage: (p: number) => void; unit?: string }) {
  if (total === 0) return null
  const from = page * size + 1
  const to = Math.min(total, from + size - 1)
  return (
    <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
      <span>{from.toLocaleString()}–{to.toLocaleString()} จาก {total.toLocaleString()} {unit}</span>
      {pages > 1 && (
        <span className="ml-auto flex items-center gap-1">
          <Button size="icon-s" variant="ghost" aria-label="หน้าก่อน" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeftIcon /></Button>
          หน้า {page + 1}/{pages}
          <Button size="icon-s" variant="ghost" aria-label="หน้าถัดไป" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><ChevronRightIcon /></Button>
        </span>
      )}
    </div>
  )
}

/** row classes for every data table: middle-aligned, one height, cells padded the same */
export const ROW = "cursor-pointer border-b last:border-0 hover:bg-muted/40 [&>td]:h-14 [&>td]:px-3 [&>td]:py-1.5 max-sm:[&>td]:h-12 max-sm:[&>td:first-child]:pl-4 max-sm:[&>td:last-child]:pr-4"
/** header row */
export const HEAD = "border-b bg-muted/40 text-xs text-muted-foreground"

/** grade order for sorting (อ.1 … ป.6 … ม.6 as the branch lists them; unknown grades last, by name) */
export function gradeCompare(grades: string[]) {
  const rank = (g: string) => { const i = grades.indexOf(g); return i < 0 ? grades.length : i }
  return (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b, "th")
}

/** the grade pill used in every table's own "ชั้น" column */
export function GradeCell({ grade, tone }: { grade: string; tone: string }) {
  return grade ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", tone)}>{grade}</span> : <span className="text-muted-foreground/60">—</span>
}

/**
 * owner 2026-12-01 — text that loses its FRONT as the column narrows: `variants` run widest → shortest and the longest one that fits is shown
 * (an invoice number: INV-LIS-TL-691201-001 → INV…691201-001 → 691201-001 → 001). The column fits the longest by default; the hover has the whole `title`.
 */
export function FrontTrunc({ variants, title, className, initial = 0 }: { variants: string[]; title?: string; className?: string; /** the variant shown before the column is measured — a short one keeps a "fit the cells" column from starting wide */ initial?: number }) {
  const box = useRef<HTMLSpanElement>(null)
  const meas = useRef<(HTMLSpanElement | null)[]>([])
  const [pick, setPick] = useState(Math.min(initial, variants.length - 1))
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const check = () => {
      const i = variants.findIndex((_, k) => (meas.current[k]?.offsetWidth ?? Infinity) <= el.clientWidth)
      setPick(i === -1 ? variants.length - 1 : i)
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [variants])
  const text = variants[Math.min(pick, variants.length - 1)]
  return (
    <span ref={box} className="relative block w-full">
      {variants.map((v, k) => <span key={k} ref={(e) => { meas.current[k] = e }} aria-hidden className={cn("pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap", className)}>{v}</span>)}
      <HoverCard>
        <HoverCardTrigger render={<span className={cn("block cursor-default truncate whitespace-nowrap", className)} />}>{text}</HoverCardTrigger>
        <HoverCardContent className="w-auto px-3 py-2 text-xs tabular-nums">{title ?? variants[0]}</HoverCardContent>
      </HoverCard>
    </span>
  )
}

/**
 * Long codes shortened in the middle (owner 2026-10-07): "690401-02-001-0001" → "690401…0001" — the start (date)
 * and the end (running number) are what people scan for; hover shows the whole thing.
 */
export function MidText({ text, head = 6, tail = 4, className }: { text: string; head?: number; tail?: number; className?: string }) {
  // owner 2026-11-05: shortened while the column is narrow, the full text once it is dragged wide enough
  const box = useRef<HTMLSpanElement>(null)
  const full = useRef<HTMLSpanElement>(null)
  const [fits, setFits] = useState(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const check = () => setFits((full.current?.offsetWidth ?? Infinity) <= el.clientWidth)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text])
  if (text.length <= head + tail + 1) return <span className={className}>{text}</span>
  return (
    <span ref={box} className="relative block w-full">
      <span ref={full} aria-hidden className={cn("pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap", className)}>{text}</span>
      {fits ? <span className={cn("whitespace-nowrap", className)}>{text}</span> : (
        <HoverCard>
          <HoverCardTrigger render={<span className={cn("cursor-default whitespace-nowrap", className)} />}>{text.slice(0, head)}…{text.slice(-tail)}</HoverCardTrigger>
          <HoverCardContent>{text}</HoverCardContent>
        </HoverCard>
      )}
    </span>
  )
}
