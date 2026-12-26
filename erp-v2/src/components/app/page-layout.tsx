"use client"

// One page structure for every list page (owner 2026-10-09):
//   Header  — page name + one-line description · main CTA on the right
//   KPI     — up to 4 cards, same size (clickable when they filter the list)
//   Toolbar — branch chip first · search · filters · (right) view switch / count
//   Content — the table, full width
// Same width and spacing everywhere; Calendar and Inbox stay full-screen work areas.
import { RowSlot } from "./list-row"
import { fieldHeightClass } from "./list-row"
import { TAP_Y, BUTTON_H, FIELD_GLYPH, FIELD_PAD, FIELD_PAD_ICON, FIELD_PR_ICON, FIELD_TEXT, STEP_NEXT, STEP_PREV, type FieldSize } from "./sizes"
import { Children, Fragment, cloneElement, isValidElement, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { KpiGroup } from "@/components/app/kpi"
import { EllipsisIcon, MenuIcon, XIcon, SlidersHorizontalIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, EyeIcon, EyeOffIcon, MinusIcon, PlusIcon, SearchIcon } from "@/components/icons"
import Link from "next/link"
import { useSidebarOptional } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DateRangePicker } from "@/components/app/date-range-picker"
import type { DateStr } from "@/domain/types"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MenuSheet, SheetCheckRow, SheetRadioRow, SheetSection } from "@/components/app/menu-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { PhoneMoreCtx, PhoneMoreProvider, useMergedIntoSheet } from "@/components/app/phone-more"
import { InlineMenusCtx } from "@/components/ui/inline-menu-context"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Chip } from "./chip"

export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto max-w-7xl space-y-4", className)}>{children}</div>
}

/** owner 2026-12-15: the app has no top bar — on a phone each page's own header starts with this ☰ (opens the menu drawer); from lg up the sidebar has its own toggle */
export function MenuButton({ className }: { className?: string }) {
  const sidebar = useSidebarOptional()
  if (!sidebar) return null // the component gallery (/kit/preview) has no shell, so no menu to open
  const { toggleSidebar } = sidebar
  return <Button variant="ghost" size="icon-s" type="button" aria-label="เมนู" onClick={toggleSidebar} className={cn("-ml-3 lg:hidden", className)}><MenuIcon /></Button>
}

/**
 * owner 2026-12-15 — the phone standard for EVERY page: the header is ☰ + title + description and stays pinned at the top while the page scrolls;
 * the page's `actions` (filters, branch chip, CTA) drop to a row UNDER it and scroll away with the page. From sm up it is one row, as before.
 * (`max-sm:contents` takes the wrapper out of the layout on a phone so the pinned row is a direct child of the page and can stick for its whole height; the page's `space-y` no longer reaches it, so the gap under the header is set here: `mb-4` under the actions row, `mb-1` under a bare title row.)
 */
export function PageHeader({ title, description, actions, phoneNav, back, pinned = true }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode
  /** phone only: replaces the title + description + actions with ONE Nav row (☰ then this) */
  phoneNav?: React.ReactNode
  /** a page that has its own pinned bar can turn the phone pin off */
  pinned?: boolean
  /** owner 2026-12-08: a detail page's way back — an icon button at the start of the header row (label = hover) */
  back?: { href: string; label: string }
 }) {
  // owner 2026-12-23: on a phone the page's main button(s) + branch are NOT shown on the page — one ⋯ at the end of the header row opens them in a bottom sheet (nobody creates things on a phone)
  const phone = useIsPhone()
  const more = useContext(PhoneMoreCtx)
  const moreCounts = more ? Object.values(more.counts) : []
  const inSheet = phone && (!!actions || moreCounts.length > 0) && !back && !phoneNav
  return (
    <div className={"max-sm:contents sm:flex sm:flex-wrap sm:items-end sm:gap-3"}>
      <div data-page-pin={pinned ? "" : undefined} className={cn("flex items-end gap-3 max-sm:gap-2 sm:contents", pinned && "max-sm:sticky max-sm:top-0 max-sm:z-30 max-sm:bg-background", "max-sm:-mx-4 max-sm:-mt-4 max-sm:py-3 max-sm:pl-3", actions && back ? "max-sm:pr-3" : "max-sm:pr-4", (!actions || back || inSheet) && "max-sm:mb-1")}>
        <MenuButton className={cn("self-center max-sm:ml-0", back && "max-sm:hidden")} />
        {/* owner 2026-12-15: on a phone a detail page's ← sits where the ☰ would (same 48px box, no ring) */}
        {back && <Button size="icon-s" variant="outline" className="shrink-0 self-center max-sm:border-0 max-sm:bg-transparent" aria-label={back.label} title={back.label} nativeButton={false} render={<Link href={back.href} />}><ChevronLeftIcon /></Button>}
        {phoneNav && <div className="flex min-w-0 flex-1 self-center sm:hidden">{phoneNav}</div>}
        <div className={cn("min-w-0", phoneNav && "max-sm:hidden")}>
          <h1 className="text-xl font-semibold">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground max-sm:truncate">{description}</p>}
        </div>
        {inSheet && <PageMoreSheet badge={moreCounts.reduce((a, b) => a + b, 0)}>{actions}</PageMoreSheet>}
        {/* a detail page's actions (info · ⋯) share the pinned row on a phone, at its right end */}
        {actions && back && <div className="flex shrink-0 items-center gap-2 self-center max-sm:ml-auto sm:ml-auto sm:justify-end">{actions}</div>}
      </div>
      {actions && !back && !inSheet && <div className={cn("flex flex-wrap items-center justify-between gap-2 max-sm:mb-3 max-sm:pt-5 sm:ml-auto sm:justify-end", phoneNav && "max-sm:hidden")}>{actions}</div>}
    </div>
  )
}

/** the ⋯ at the end of a phone header: everything the page's header row would hold (branch, main button, export …) in one bottom sheet. Picking something that opens a dialog closes the sheet first. */
export function PageMoreSheet({ children, badge = 0 }: { children?: ReactNode; badge?: number }) {
  const more = useContext(PhoneMoreCtx)
  const [open, setOpen] = useState(false)
  // the divider above the actions shows only when there ARE actions (a page with just a branch picker has none)
  const [hasActions, setHasActions] = useState(false)
  const actionsRef = (el: HTMLDivElement | null) => setHasActions(!!el && [...el.children].some((c) => !c.querySelector("[data-slot=select-trigger]") && c.getAttribute("role") !== "group"))
  useEffect(() => {
    if (!open) return
    // a menu item (e.g. "เพิ่ม ▾ → นักเรียน") lives in its own popup outside the sheet — closing the sheet when one is chosen lets the dialog it opens take the screen
    const onClick = (e: MouseEvent) => { if ((e.target as HTMLElement | null)?.closest?.("[role=menuitem]")) setOpen(false) }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [open])
  return (
    <MenuSheet open={open} onOpenChange={setOpen} title="ตัวเลือกของหน้านี้" hint="ปุ่มหลัก · สาขา · ตัวกรอง"
      trigger={(T) => <T render={<Button variant="ghost" size="icon-s" type="button" aria-label="ตัวเลือกของหน้านี้ (เพิ่ม · สาขา · ตัวกรอง)" className="relative ml-auto self-center" />}><EllipsisIcon />{badge > 0 && <span className="absolute top-1.5 right-0 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums">{badge}</span>}</T>}>
      {children && (
        <InlineMenusCtx.Provider value={{ inline: true, close: () => setOpen(false) }}>
          <div ref={actionsRef}
            className="contents [&_.w-40]:h-11 [&_.w-40]:w-full [&_.w-44]:h-11 [&_.w-44]:w-full [&>*]:order-2 [&>*]:w-full [&>*:has([data-slot=select-trigger])]:order-first [&>*:has([data-slot=select-trigger])]:mb-3 [&>[role=group]]:order-[-1] [&>[role=group]]:mt-1 [&>[role=group]]:mb-3 [&>[role=group]]:h-10 [&>[role=group]]:max-w-none [&>[role=group]>button]:h-[38px] [&>[role=group]>button]:flex-1 [&>[role=group]>button]:justify-center [&>[data-slot=button]]:h-12 [&>[data-slot=button]]:after:hidden [&>[data-slot=button]]:justify-start [&>[data-slot=button]]:rounded-none [&>[data-slot=button]]:border-x-0 [&>[data-slot=button]]:border-t-0 [&>[data-slot=button]]:border-b-border [&>[data-slot=button]:last-of-type]:border-b-0 [&>[data-slot=button]]:bg-transparent [&>[data-slot=button]]:px-0 [&>[data-slot=button]]:text-base [&>[data-slot=button]]:font-normal [&>[data-slot=button]]:text-foreground [&>[data-slot=button]]:hover:bg-transparent [&>[data-slot=button]_svg]:text-muted-foreground"
            onClick={(e) => { const b = (e.target as HTMLElement).closest("button"); if (b && !b.hasAttribute("aria-haspopup") && !b.closest("[role=menuitem],[role=group],[data-keep-sheet]")) setTimeout(() => setOpen(false), 0) }}>
            {children}
          </div>
        </InlineMenusCtx.Provider>
      )}
      {/* filters / show menus of the page land here */}
      <div ref={more?.setSlot} className="order-1" />
      {children && hasActions && <div role="separator" className="order-1 -mx-4 mt-3 mb-3 h-px shrink-0 bg-border" />}
    </MenuSheet>
  )
}

/**
 * Design System › Kpi (2026-11-10): the columns follow the card count so a row never ends with a lone card.
 *   2 → 2 · 3 → 3 · 4 → 2+2 then 4 on desktop · 6 → 2 / 3+3.  Only 2, 3, 4 or 6 cards are allowed;
 *   5 still renders (2 / 3 / 5) but warns in development — trim to 4 or add a 6th.
 */
/** a Fragment counts as its children — ListPage hands over `kpis={<>…</>}`, which used to count as ONE card and fell into the 5-column layout */
function flat(node: ReactNode): ReactNode[] {
  return Children.toArray(node).flatMap((c) => (isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment ? flat(c.props.children) : [c]))
}

export function KpiRow({ children }: { children: React.ReactNode }) {
  const n = flat(children).length
  if (process.env.NODE_ENV !== "production" && ![0, 2, 3, 4, 6].includes(n)) console.warn(`KpiRow: ${n} cards — the Design System allows 2, 3, 4 or 6`)
  // each column is at most 18rem (288px) so cards never stretch wide on big screens; 6 cards stay 3 + 3 so none drops
  // under the 160px minimum next to the sidebar
  const cols =
    n === 2 ? "grid-cols-[repeat(2,minmax(0,18rem))]"
    : n === 3 ? "grid-cols-3 sm:grid-cols-[repeat(3,minmax(0,18rem))]"
    // 4 = the standard (teaching menu, 2026-11-13): 2×2 on phones / iPad portrait, columns share the full width equally. owner 2026-12-01: the row of four is decided by the WIDTH OF THE ROW
    // (a container query, 768px+ ≈ 190px a card) not the screen — with the menu open a 1000px screen leaves a ~900px row, which used to wrap to 2×2 too early
    : n === 4 ? "grid-cols-2 @3xl:grid-cols-4"
    : n === 6 ? "grid-cols-[repeat(2,minmax(0,18rem))] sm:grid-cols-[repeat(3,minmax(0,18rem))]"
    : "grid-cols-[repeat(2,minmax(0,18rem))] sm:grid-cols-[repeat(3,minmax(0,18rem))] lg:grid-cols-[repeat(5,minmax(0,18rem))]"
  // owner 2026-12-15: on a phone the KPI row is not cards — numbers in a grid divided by hairlines, edge to edge (cards come back from sm)
  const perRow = n === 3 ? 3 : 2
  const lines = cn("max-sm:-mx-4 max-sm:gap-0",
    "max-sm:*:rounded-none max-sm:*:bg-transparent max-sm:*:px-4 max-sm:*:shadow-none max-sm:*:ring-0 max-sm:*:aria-pressed:bg-primary-soft",
    // the lines are only as long as the text (owner 2026-12-15) but they always MEET at the crossing: a hairline under each cell, inset only at the OUTER end (left edge for the left
    // column, right edge for the right one) and a line at the cell's right edge, inset only at the outer top (first row) / bottom (last row)
    "max-sm:*:before:absolute max-sm:*:before:right-0 max-sm:*:before:bottom-0 max-sm:*:before:left-0 max-sm:*:before:h-px max-sm:*:before:bg-border max-sm:*:before:content-['']",
    "max-sm:*:after:absolute max-sm:*:after:inset-y-0 max-sm:*:after:right-0 max-sm:*:after:w-px max-sm:*:after:bg-border max-sm:*:after:content-['']",
    perRow === 3
      ? "max-sm:[&>*:nth-child(3n)]:after:hidden max-sm:[&>*]:before:hidden max-sm:[&>*]:after:top-3 max-sm:[&>*]:after:bottom-3"
      : "max-sm:[&>*:nth-child(odd)]:before:left-4 max-sm:[&>*:nth-child(even)]:before:right-4 max-sm:[&>*:nth-child(2n)]:after:hidden max-sm:[&>*:nth-last-child(-n+2)]:before:hidden max-sm:[&>*:nth-child(-n+2)]:after:top-3 max-sm:[&>*:nth-last-child(-n+2)]:after:bottom-3")
  return <div className="@container"><KpiGroup className={cn("grid gap-4", cols, lines)}>{children}</KpiGroup></div>
}

/** filters on the left (branch chip first), `end` on the right */
/** The one search box for list pages (owner 2026-10-13: Sessions · Attendance · Summaries got one too) — 40px (+ 48 tap area) like every toolbar control.
 *  Design System (2026-11-10): full width on phones · 160–240px from 640 up · 16px text on phones so iPhone Safari
 *  doesn't zoom in on focus. No className — the width belongs to the system, not the page. */
/** the field itself, shared so /kit can read what each state changes */
export const SEARCH_BOX = cn("h-(--search-h) [--icon-area:var(--search-icon-area)] relative z-10 flex w-full min-w-0 items-center gap-2 rounded-full border border-transparent bg-input/50 pl-(--button-pl-icon-s) pr-(--button-pr-s) has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/30")

export function SearchBox({ value, onChange, placeholder, block, autoFocus, compact, onFocus, onBlur, inputProps, noClear, size = "s" }: {
  /** xs 32 · s 40 (standard) · m 56 — Button's ladder */
  size?: FieldSize
  /** the caller draws its own ✕ (the phone list bar's "close search") */
  noClear?: boolean
  /** extra attributes for the input (/kit holds a state with them) */
  inputProps?: Record<string, string | boolean>
  value: string; onChange: (v: string) => void; placeholder: string
  onFocus?: () => void; onBlur?: () => void
  /** inside a picker / dialog: always the full width of its box (list pages leave this off: 160–240px) */
  block?: boolean
  autoFocus?: boolean
  /** set by ListBar on a phone when the row has no room: the box shows as a round search icon, and opens full width when tapped (owner 2026-12-15) */
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const icon = !!compact && !open && !value
  const clear = !noClear && !!value // the ✕ that empties the box (owner 2026-12-24); the browser's own is hidden
  useEffect(() => { if (open) ref.current?.focus() }, [open])
  return (
    <label className={cn("relative block", !icon && "after:absolute after:content-[''] after:-inset-y-1 after:inset-x-0", block ? "w-full" : "min-w-0 sm:w-auto sm:max-w-60 sm:min-w-48 sm:flex-1", !block && (icon ? "max-sm:flex-none" : compact ? "max-sm:basis-full" : "max-sm:flex-1"))}>
      {icon && <Button type="button" variant="outline" size="icon-s" aria-label={placeholder} title={placeholder} className="sm:hidden" onClick={() => setOpen(true)}><SearchIcon /></Button>}
      {/* icon · words · ✕ side by side in one capsule, so /kit can show and change each (owner 2026-12-24); above the label's enlarged tap area */}
      <span data-search="" className={cn(SEARCH_BOX, FIELD_TEXT[size], size !== "s" && [BUTTON_H[size], FIELD_PAD_ICON[size]], clear && FIELD_PR_ICON[size], icon && "max-sm:hidden")}>
        <RowSlot className={size === "m" ? "text-base" : "text-sm"}><SearchIcon className={cn(size === "s" ? "size-(--field-icon)" : FIELD_GLYPH[size], "text-muted-foreground")} /></RowSlot>
        <input ref={ref} type="search" value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} onBlur={() => { onBlur?.(); if (!value) setOpen(false) }} placeholder={placeholder} autoFocus={autoFocus}
          {...inputProps} className={cn("h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden", size !== "m" && "sm:text-sm")} />
        {/* pressing it must not blur the field first */}
        {/* drawn like the icon in front: same slot, same drawing, same distance from the edge (owner 2026-12-25) */}
        {clear && <button type="button" aria-label="ล้างคำค้น" title="ล้างคำค้น" onPointerDown={(e) => e.preventDefault()} onClick={() => { onChange(""); ref.current?.focus() }} className={cn("relative shrink-0 rounded-full outline-none after:absolute after:-inset-2.5 after:content-[''] focus-visible:ring-3 focus-visible:ring-ring/30", size === "m" ? "text-base" : "text-sm")}>
          <RowSlot><XIcon className={cn(size === "s" ? "size-(--field-icon)" : FIELD_GLYPH[size], "text-muted-foreground")} /></RowSlot>
        </button>}
      </span>
    </label>
  )
}

/**
 * Design System › ListPage (2026-11-10): the one formula for list pages. The page hands over its parts; order,
 * spacing and responsive behaviour live here, so every list page looks the same and one change reaches them all.
 *   header (title · description · actions) → KPI row (2, 3, 4 or 6) → search + filters → the list (children)
 * Need something the formula can't do? Add it here, or mark the page `// ds-exception: <why>` (rule of three).
 */
export function ListPage({ title, description, actions, branch, kpis, status, search, period, view, filters, children }: {
  title: React.ReactNode
  description?: React.ReactNode
  /** the page's main button(s) — one `default` button, others `outline` */
  actions?: React.ReactNode
  /** the branch chip (`scope.select`) — sits in the header row, always just before the CTA */
  branch?: React.ReactNode
  /** <Kpi> cards — 2, 3, 4 or 6 */
  kpis?: React.ReactNode
  /** a <SearchBox> */
  search?: React.ReactNode
  /** a status switch (All / Pending / Done) — gets a line of its own above the rest of the bar */
  status?: React.ReactNode
  /** the shared date control (`usePeriod().control`) — sits first, left of the search */
  period?: React.ReactNode
  /** a <Segmented> that changes the whole view (day / student · All / Pending / Done) */
  view?: React.ReactNode
  /** <FilterMenu> · ShowChip · ColumnsMenu · branch chip (last) */
  filters?: React.ReactNode
  /** the table / cards, pager, and the page's panels */
  children: React.ReactNode
}) {
  return (
    <PhoneMoreProvider><Page>
      <PageHeader title={title} description={description} actions={(branch || actions) ? <>{branch}{actions}</> : undefined} />
      {kpis && <KpiRow>{kpis}</KpiRow>}
      {(status || search || period || view || filters) && <ListBar status={status} search={search} period={period} view={view}>{filters}</ListBar>}
      {children}
    </Page></PhoneMoreProvider>
  )
}

/**
 * Design System › ListBar (2026-11-13, owner): two rows, same on every list page.
 *   row 0 (only with a date control): [period]
 *   row 1: [status (All/Pending/Done)] [view switch] [search]                [filters ▾] [columns] …
 * The branch chip is not here — it lives in the page header, just before the CTA (ListPage `branch`).
 */
export function ListBar({ status, search, period, view, children }: { status?: React.ReactNode; search?: React.ReactNode; period?: React.ReactNode; view?: React.ReactNode; children?: React.ReactNode }) {
  // owner 2026-12-15: on a phone the search and the filters share ONE line; when the search box would get less than 11rem it becomes a round icon (tap → full-width box, filters wrap under it)
  const rowRef = useRef<HTMLDivElement>(null)
  const filtersRef = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  useLayoutEffect(() => {
    const row = rowRef.current, f = filtersRef.current
    if (!row || !f) return
    const measure = () => setCompact(row.clientWidth - f.getBoundingClientRect().width - 8 < 176)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(row); ro.observe(f)
    return () => ro.disconnect()
  }, [])
  const searchEl = isValidElement(search) && search.type === SearchBox && children ? cloneElement(search as React.ReactElement<{ compact?: boolean }>, { compact }) : search
  // owner 2026-12-15: on a phone the status switch and the search share ONE line — search is a round icon beside the filter icons;
  // tapping it turns the WHOLE line into the search bar (✕ brings the line back)
  const phone = useIsPhone()
  const [searching, setSearching] = useState(false)
  const barRef = useRef<HTMLDivElement>(null)
  // phone, search sits beside only filter icons (no status / view switch): focusing the field makes it take the whole line (✕ or a tap elsewhere gives the line back)
  const [focused, setFocused] = useState(false)
  // owner 2026-12-23: the search box stretches between a min and a max; when the buttons beside it leave it less than the min (11rem) it turns into a round icon button
  const lineRef = useRef<HTMLDivElement>(null)
  const sideRef = useRef<HTMLDivElement>(null)
  const [tight, setTight] = useState(false)
  useLayoutEffect(() => {
    const line = lineRef.current, side = sideRef.current
    if (!phone || !line || !side) return
    const measure = () => setTight(line.clientWidth - side.scrollWidth - 8 < 176)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(line); ro.observe(side)
    return () => ro.disconnect()
  })
  if (phone && !(status || view) && !tight && isValidElement(search) && search.type === SearchBox) {
    const sp = (search as React.ReactElement<{ value: string; onChange: (v: string) => void; placeholder: string }>).props
    return (
      <div className="space-y-2">
        {period && <div className="flex flex-wrap items-center gap-2">{period}</div>}
        <div ref={lineRef} className="flex min-h-12 items-center gap-2">
          <div className={cn("relative min-w-0 flex-1 [&_input::-webkit-search-cancel-button]:hidden", focused && "[&_[data-search]]:pr-11")}>
            <SearchBox block noClear value={sp.value} onChange={sp.onChange} placeholder={sp.placeholder} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
            <Button variant="ghost" size="icon-s" type="button" aria-label="ปิดการค้นหา" aria-hidden={!focused} tabIndex={focused ? 0 : -1} onPointerDown={(e) => e.preventDefault()} onClick={() => { sp.onChange(""); setFocused(false); (document.activeElement as HTMLElement | null)?.blur() }} className={cn("absolute inset-y-0 right-0 my-auto transition-opacity duration-200", focused ? "opacity-100" : "pointer-events-none opacity-0")}><XIcon /></Button>
          </div>
          {/* the buttons beside the field slide away (width → 0) while the field grows into their room */}
          {children && <div ref={sideRef} className={cn("flex shrink-0 items-center gap-1.5 transition-[max-width,opacity,margin] duration-200 ease-out", focused ? "-ml-2 max-w-0 overflow-hidden opacity-0" : "max-w-48 opacity-100")}>{children}</div>}
        </div>
      </div>
    )
  }
  if (phone && (status || view || tight) && isValidElement(search) && search.type === SearchBox) {
    const sp = (search as React.ReactElement<{ value: string; onChange: (v: string) => void; placeholder: string }>).props
    return (
      <div className="space-y-2">
        {period && <div className="flex flex-wrap items-center gap-2">{period}</div>}
        {/* the search bar grows out of the right end (where the icon is) over the row — both layers stay mounted so it can animate */}
        <div ref={lineRef} className="relative">
          <div className={cn("flex min-h-12 flex-wrap items-center gap-2 transition-opacity duration-200", searching && "pointer-events-none opacity-0")} inert={searching}>
            <div className="flex max-w-full shrink-0 items-center gap-2 max-sm:flex-wrap">{status}{view}</div>
            <div className="ml-auto flex items-center gap-1.5">
              <Button variant="ghost" size="icon-s" type="button" aria-label={sp.placeholder} title={sp.placeholder} onClick={() => { setSearching(true); requestAnimationFrame(() => barRef.current?.querySelector("input")?.focus()) }} className="relative bg-input/50 hover:bg-input/70">
                <SearchIcon />
                {sp.value && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary" />}
              </Button>
              <div ref={sideRef} className="flex items-center gap-1.5">{children}</div>
            </div>
          </div>
          <div ref={barRef} inert={!searching}
            className={cn("absolute inset-0 [&_input::-webkit-search-cancel-button]:hidden [&_[data-search]]:pr-11 transition-[clip-path,opacity] duration-300 ease-out",
              searching ? "opacity-100 [clip-path:inset(0_0_0_0_round_1.5rem)]" : "pointer-events-none opacity-0 [clip-path:inset(0_0_0_calc(100%-3rem)_round_1.5rem)]")}>
            <SearchBox block noClear value={sp.value} onChange={sp.onChange} placeholder={sp.placeholder} onBlur={() => { if (!sp.value) setSearching(false) }} />
            <Button variant="ghost" size="icon-s" type="button" aria-label="ปิดการค้นหา" onPointerDown={(e) => e.preventDefault()} onClick={() => { sp.onChange(""); setSearching(false); (document.activeElement as HTMLElement | null)?.blur() }} className="absolute inset-y-0 right-0 my-auto"><XIcon /></Button>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {period && <div className="flex flex-wrap items-center gap-2">{period}</div>}
      {(status || view || search || children) && (
        <div ref={rowRef} className="flex flex-wrap items-center gap-2 max-sm:min-h-12">
          {(status || view) && <div className="flex flex-wrap items-center gap-2 max-sm:basis-full sm:contents">{status}{view}</div>}
          {searchEl}
          <div ref={filtersRef} className="flex flex-wrap items-center gap-2 sm:ml-auto sm:justify-end">{children}</div>
        </div>
      )}
    </div>
  )
}

/** Second toolbar row (owner 2026-10-13): search on the left, filters on the right (branch chip last) */
export function FilterBar({ search, children }: { search: React.ReactNode; children?: React.ReactNode }) {
  // phones: search on its own full-width row, filters in a tidy 2-column grid; desktop: one inline right-aligned row
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {search}
      {children && <div className="grid grid-cols-2 gap-2 *:min-w-0 sm:ml-auto sm:flex sm:flex-none sm:flex-wrap sm:items-center sm:justify-end">{children}</div>}
    </div>
  )
}

export function Toolbar({ children, end }: { children: React.ReactNode; end?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {end && <div className="ml-auto flex flex-wrap items-center gap-2">{end}</div>}
    </div>
  )
}

/**
 * ( ‹  range  › ) — the one date stepper (owner 2026-10-09): Sessions / Attendance / Summaries (inside PeriodControl)
 * and Calendar. Off the current period a Tonal "วันนี้" button appears (owner 2026-11-12) — in a slot that is ALWAYS reserved
 * (hidden, not removed) on the side away from the pinned edge (`todaySide`), so the stepper never shifts. The date text keeps its colour.
 */
export function RangeStepper({ label, current = true, onPrev, onNext, onToday, pick, todaySide = "right", full, field, plusMinus, prevDisabled, nextDisabled, soft, size = "s" }: { /** xs 32 · s 40 (standard) · m 56 */ size?: FieldSize; label: React.ReactNode; /** owner 2026-12-22: inside a sheet — same soft fill as a Segmented track instead of an outlined pill */ soft?: boolean; current?: boolean; /** which side the "วันนี้" slot sits on — the side AWAY from the edge the group is pinned to, so it never pushes the arrows (a right-aligned header → "left") */ todaySide?: "left" | "right"; onPrev: () => void; onNext: () => void; onToday?: () => void
  /** fill the row (a form field): the stepper stretches and the label takes the middle */ full?: boolean
  /** − / + instead of ‹ › (a number stepper: months, packs) */ plusMinus?: boolean; prevDisabled?: boolean; nextDisabled?: boolean
  /** a ready-made control for the middle (the form's single-date picker) instead of the label text */ field?: React.ReactNode
  /** click the date text to choose any range in a calendar popup (replaces the old "กำหนดเอง" button) */
  pick?: { from: DateStr; to: DateStr; onPick: (r: { from: DateStr; to: DateStr }) => void; /** one tap on any day picks its whole week (the parent app) */ week?: boolean } }) {
  // fixed-width slot, kept even when the button is hidden → no layout shift when it appears
  const slot = onToday ? (
    <div className={cn("flex w-[4.5rem] shrink-0", todaySide === "left" && "justify-end", "max-sm:hidden")}>
      <Button variant="tonal" type="button" onClick={onToday} aria-hidden={current} tabIndex={current ? -1 : 0} className={cn(current && "invisible")}>วันนี้</Button>
    </div>
  ) : null
  return (
    <div className={cn("flex items-center gap-2 max-sm:w-full", full && "w-full")}>
      {todaySide === "left" && slot}
      <div data-stepper="" className={cn("inline-flex items-center rounded-full border max-sm:min-w-0 max-sm:flex-1", BUTTON_H[size], soft ? "border-transparent bg-muted/60" : "bg-background", full && "w-full")}>
        <button type="button" aria-label={plusMinus ? "ลด" : "ก่อนหน้า"} onClick={onPrev} disabled={prevDisabled} className={cn("flex h-full shrink-0 items-center rounded-l-full hover:bg-muted", STEP_PREV[size], size === "m" ? "text-base" : "text-sm", " disabled:pointer-events-none disabled:opacity-40", TAP_Y)}>{plusMinus ? <RowSlot><MinusIcon className={FIELD_GLYPH[size]} /></RowSlot> : <RowSlot><ChevronLeftIcon className={FIELD_GLYPH[size]} /></RowSlot>}</button>
        {/* owner 2026-12-21 (phone): "วันนี้" sits INSIDE the pill, right of the date text (the outside slot is hidden on a phone) */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-1 sm:contents">
          {field ? <div className="min-w-0 flex-1">{field}</div> : pick
            ? <DateRangePicker labelOnly={label} className={cn("px-0", size === "m" && "text-base")} week={pick.week} from={pick.from} to={pick.to} onChange={pick.onPick} />
            : <span className={cn(size === "m" ? "text-base" : "text-sm", "min-w-36 text-center font-medium whitespace-nowrap tabular-nums max-sm:min-w-0", !(onToday && !current) && "max-sm:flex-1")}>{label}</span>}
          {onToday && !current && <Button variant="tonal" size="s" type="button" onClick={onToday} className="relative shrink-0 after:absolute after:-inset-y-2 after:-left-1 after:right-0 after:content-[''] sm:hidden">วันนี้</Button>}
        </div>
        <button type="button" aria-label={plusMinus ? "เพิ่ม" : "ถัดไป"} onClick={onNext} disabled={nextDisabled} className={cn("flex h-full shrink-0 items-center rounded-r-full hover:bg-muted disabled:pointer-events-none disabled:opacity-40", STEP_NEXT[size], size === "m" ? "text-base" : "text-sm", "", TAP_Y)}>{plusMinus ? <RowSlot><PlusIcon className={FIELD_GLYPH[size]} /></RowSlot> : <RowSlot><ChevronRightIcon className={FIELD_GLYPH[size]} /></RowSlot>}</button>
      </div>
      {todaySide === "right" && slot}
    </div>
  )
}

/** show / hide toggle with a dashed outline when off (Billing Done / Void, CRM closed leads …) — same 40px as every chip */
export function ShowChip({ label, on, count, onChange }: { label: string; on: boolean; count?: number; onChange: (v: boolean) => void }) {
  return (
    <Chip on={on} onClick={() => onChange(!on)} className={cn("gap-1.5", !on && "border-dashed")}>
      <RowSlot>{on ? <EyeIcon className="size-4" /> : <EyeOffIcon className="size-4" />}</RowSlot>{label}
      {count !== undefined && <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{count}</span>}
    </Chip>
  )
}

/**
 * Design System › ShowMenu (2026-11-13, owner): several show / hide toggles (Billing "Done" · "Void") folded into ONE chip with a
 * dropdown of checkboxes. Looks like any other dropdown (grey pill, no accent); it names what is on: "แสดง · Done, Void".
 */
function ShowMenuPopover({ label, items, pick }: {
  label: string; items: { key: string; label: string; on: boolean; count?: number; onChange: (v: boolean) => void }[]
  /** owner 2026-11-15: one "pick one" setting folded in above the toggles (Billing: date range by created / paid) */
  pick?: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }
}) {
  const on = items.filter((i) => i.on)
  const picked = pick?.options.find((o) => o.value === pick.value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={
        <button type="button" aria-label={label}
          className="relative inline-flex h-(--button-h-s) shrink-0 items-center justify-center gap-1.5 rounded-full border border-transparent bg-input/50 px-3 text-sm whitespace-nowrap max-sm:size-(--button-h-s) max-sm:px-0 after:absolute after:content-[''] after:-inset-y-1.25 after:inset-x-0 max-sm:after:-inset-1.25 outline-none transition-colors hover:bg-input/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30" />
      }>
        <RowSlot className="sm:hidden"><EyeIcon className="size-4" /></RowSlot>
        <span className="max-sm:hidden">{label}{(picked || on.length > 0) && <> · {[picked?.label, ...on.map((i) => i.label)].filter(Boolean).join(", ")}</>}</span>
        {on.length > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums sm:hidden">{on.length}</span>}
        <RowSlot className="max-sm:hidden"><ChevronDownIcon className="size-4 text-muted-foreground" /></RowSlot>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        {pick && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{pick.label}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={pick.value} onValueChange={(v) => pick.onChange(String(v))}>
                {pick.options.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value}>{o.label}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {items.map((i) => (
          // a menu row with a real checkbox on the left; the menu stays open so several can be ticked
          <DropdownMenuItem key={i.key} closeOnClick={false} onClick={() => i.onChange(!i.on)}>
            <Checkbox checked={i.on} tabIndex={-1} aria-hidden className="pointer-events-none" />
            {i.label}{i.count !== undefined && <span className="ml-auto rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{i.count}</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Design System › FilterMenu (2026-11-30, owner): a "pick several" filter folded into ONE chip — grouped checkboxes (Billing: what an invoice
 * contains / what lowered it). Same grey pill as ShowMenu; it names what is picked ("รายการในใบ · รถ, หนังสือ +1") and a clear row empties it.
 */
function FilterMenuPopover({ label, groups, onClear }: {
  label: string
  groups: { label: string; items: { key: string; label: string; icon?: React.ComponentType<{ className?: string }>; on: boolean; count?: number; onChange: (v: boolean) => void }[] }[]
  onClear: () => void
}) {
  const on = groups.flatMap((g) => g.items.filter((i) => i.on))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={
        <button type="button" aria-label={label}
          className="relative inline-flex h-(--button-h-s) shrink-0 items-center justify-center gap-1.5 rounded-full border border-transparent bg-input/50 px-3 text-sm whitespace-nowrap max-sm:size-(--button-h-s) max-sm:px-0 after:absolute after:content-[''] after:-inset-y-1.25 after:inset-x-0 max-sm:after:-inset-1.25 outline-none transition-colors hover:bg-input/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30" />
      }>
        <RowSlot className="sm:hidden"><SlidersHorizontalIcon className="size-4" /></RowSlot>
        <span className="max-sm:hidden">{label}{on.length > 0 && <> · {on.slice(0, 2).map((i) => i.label).join(", ")}{on.length > 2 && ` +${on.length - 2}`}</>}</span>
        {on.length > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums sm:hidden">{on.length}</span>}
        <RowSlot className="max-sm:hidden"><ChevronDownIcon className="size-4 text-muted-foreground" /></RowSlot>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        {groups.map((g, gi) => (
          <Fragment key={g.label}>
            {gi > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              <DropdownMenuLabel>{g.label}</DropdownMenuLabel>
              {g.items.map((i) => (
                <DropdownMenuItem key={i.key} closeOnClick={false} onClick={() => i.onChange(!i.on)}>
                  <Checkbox checked={i.on} tabIndex={-1} aria-hidden className="pointer-events-none" />
                  {i.icon && <i.icon className="size-4 text-muted-foreground" />}
                  {i.label}{i.count !== undefined && <span className="ml-auto rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{i.count}</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </Fragment>
        ))}
        {on.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem closeOnClick={false} onClick={onClear} className="text-muted-foreground">ล้างตัวกรอง</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export interface SegmentOption<T extends string> { value: T; label: React.ReactNode; icon?: React.ComponentType<{ className?: string }>; title?: string }

/**
 * Grey segmented switch (owner 2026-10-09) — for "pick one, the whole view changes": view, range, mode.
 * 40px like every toolbar control; the picked one is a white pill. Filters stay dropdowns, show / hide stays ShowChip.
 */
export function Segmented<T extends string>({ value, onChange, options, className, label, iconOnly, size = "s" }: { value: T; onChange: (v: T) => void; options: SegmentOption<T>[]; className?: string; label?: string; /** xs 32 · s 40 (standard) · m 56 */ size?: FieldSize
  /** owner 2026-10-12: icons only (e.g. Kanban / ตาราง) — the name shows on hover */
  iconOnly?: boolean }) {
  return (
    // the outer box only scrolls sideways and has 4px above / below: room for each button's 48px tap area (a scroll box clips whatever sticks out of it)
    <div role="group" aria-label={label} className={cn("-my-1 inline-flex shrink-0 py-1 max-sm:max-w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none]", className)}>
     <div className={cn("inline-flex items-center rounded-full bg-muted/60 p-px", BUTTON_H[size])}>
      {options.map((o) => {
        const cls = cn("relative flex h-full items-center rounded-full whitespace-nowrap", FIELD_TEXT[size], "after:absolute after:content-[''] after:-inset-y-1.25 after:inset-x-0", iconOnly && o.icon ? "aspect-square justify-center" : o.icon ? FIELD_PAD_ICON[size] : FIELD_PAD[size], value === o.value ? "bg-card font-medium shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground")
        if (iconOnly && o.icon) {
          const Icon = o.icon
          return (
            <HoverCard key={o.value}>
              <HoverCardTrigger render={<button type="button" aria-pressed={value === o.value} aria-label={typeof o.label === "string" ? o.label : undefined} onClick={() => onChange(o.value)} className={cls} />}>
                <RowSlot><Icon className="size-4" /></RowSlot>
              </HoverCardTrigger>
              <HoverCardContent>{o.title ?? o.label}</HoverCardContent>
            </HoverCard>
          )
        }
        return (
          <button key={o.value} type="button" aria-pressed={value === o.value} title={o.title} onClick={() => onChange(o.value)} className={cls}>
            {o.icon && <RowSlot><o.icon className={FIELD_GLYPH[size]} /></RowSlot>}{o.label}
          </button>
        )
      })}
     </div>
    </div>
  )
}

/** Section tabs with an underline (owner 2026-10-09) — for "which topic": Reports sections, Settings, panel tabs.
 *  Different from Segmented on purpose: underline = change topic, grey box = change view / range. */
export function Tabs<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: SegmentOption<T>[]; className?: string }) {
  return (
    // sideways only: `overflow-x-auto` alone makes the other axis scroll too, and the old `-mb-px` tab overlapped the border by 1px → a vertical scroll + scrollbars.
    // The baseline is an inset line UNDER the tabs (the active tab's 2px underline covers it), nothing sticks out, scrollbars hidden on a phone (swipe)
    <div role="tablist" className={cn("-mt-2 flex gap-1 overflow-x-auto overflow-y-hidden pt-2 shadow-[inset_0_-1px_0_var(--border)] max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} title={o.title} onClick={() => onChange(o.value)}
          className={cn("relative flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap after:absolute after:content-[''] after:inset-x-0 after:-top-2 after:-bottom-0.5", value === o.value ? "border-primary font-medium text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {o.icon && <RowSlot><o.icon className="size-4" /></RowSlot>}{o.label}
        </button>
      ))}
    </div>
  )
}

type ShowMenuProps = { label: string; items: { key: string; label: string; on: boolean; count?: number; onChange: (v: boolean) => void }[]; pick?: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void } }
type FilterMenuProps = { label: string; groups: { label: string; items: { key: string; label: string; icon?: React.ComponentType<{ className?: string }>; on: boolean; count?: number; onChange: (v: boolean) => void }[] }[]; onClear: () => void }

/** the round icon button that opens a phone sheet, with the number picked in a corner badge */
function SheetIconTrigger({ T, label, icon: Icon, n }: { T: React.ComponentType<{ render: React.ReactElement; children?: React.ReactNode }>; label: string; icon: React.ComponentType<{ className?: string }>; n: number }) {
  return (
    <T render={<Button variant="ghost" size="icon-s" type="button" aria-label={label} className="relative bg-input/50 hover:bg-input/70" />}>
      <Icon />
      {n > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums">{n}</span>}
    </T>
  )
}

/** Show menu: a popover from 640px up, a bottom sheet on a phone (owner 2026-12-15) */
/** a pick-several field inside the page's options sheet: a caption + a select-look button (summary of what is ticked) that opens the tick rows */
function PickField({ label, summary, footer, children }: { label: string; summary: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1 pt-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <MenuSheet picker title={label} footer={footer} trigger={(T) => (
        <T render={<Button variant="ghost" type="button" data-slot="select-trigger" aria-label={label} className="w-full justify-between gap-1.5 bg-input/50 text-sm font-normal hover:bg-input/70" />}>
          <span className="truncate">{summary}</span>
          <RowSlot><ChevronDownIcon className="size-4 text-muted-foreground" /></RowSlot>
        </T>
      )}>{children}</MenuSheet>
    </div>
  )
}

export function ShowMenu(props: ShowMenuProps) {
  const phone = useIsPhone()
  const sheet = useMergedIntoSheet(0)
  if (!phone) return <ShowMenuPopover {...props} />
  const { label, items, pick } = props
  if (sheet.merged) return sheet.put(
    <>
      <PickField label={label} summary={items.filter((i) => i.on).map((i) => i.label).join(" · ") || "ไม่เลือก"}>
        {items.map((i) => <SheetCheckRow key={i.key} label={i.label} count={i.count} on={i.on} onChange={i.onChange} />)}
      </PickField>
    </>,
  )
  return (
    <MenuSheet title={label} trigger={(T) => <SheetIconTrigger T={T} label={label} icon={EyeIcon} n={items.filter((i) => i.on).length} />}>
      {pick && (
        <>
          <SheetSection>{pick.label}</SheetSection>
          {pick.options.map((o) => <SheetRadioRow key={o.value} label={o.label} on={pick.value === o.value} onSelect={() => pick.onChange(o.value)} />)}
          <SheetSection>{label}</SheetSection>
        </>
      )}
      {items.map((i) => <SheetCheckRow key={i.key} label={i.label} count={i.count} on={i.on} onChange={i.onChange} />)}
    </MenuSheet>
  )
}

/** Filter menu (pick several): a popover from 640px up, a bottom sheet on a phone — "ล้างตัวกรอง" is its bottom CTA once something is picked */
export function FilterMenu(props: FilterMenuProps) {
  const phone = useIsPhone()
  const n = props.groups.reduce((a, g) => a + g.items.filter((i) => i.on).length, 0)
  const sheet = useMergedIntoSheet(n)
  if (!phone) return <FilterMenuPopover {...props} />
  const { label, groups, onClear } = props
  if (sheet.merged) return sheet.put(
    <PickField label={label} summary={n > 0 ? `เลือกแล้ว ${n} รายการ` : "ทั้งหมด"}
      footer={n > 0 ? <Button size="m" variant="outline" type="button" onClick={onClear} className="w-full text-base">ล้างตัวกรอง</Button> : undefined}>
      {groups.map((g) => (
        <Fragment key={g.label}>
          <SheetSection>{g.label}</SheetSection>
          {g.items.map((i) => <SheetCheckRow key={i.key} label={i.label} icon={i.icon} count={i.count} on={i.on} onChange={i.onChange} />)}
        </Fragment>
      ))}
    </PickField>,
  )
  return (
    <MenuSheet title={label} trigger={(T) => <SheetIconTrigger T={T} label={label} icon={SlidersHorizontalIcon} n={n} />}
      footer={n > 0 ? <Button size="m" variant="outline" type="button" onClick={onClear} className="w-full text-base">ล้างตัวกรอง</Button> : undefined}>
      {groups.map((g) => (
        <Fragment key={g.label}>
          <SheetSection>{g.label}</SheetSection>
          {g.items.map((i) => <SheetCheckRow key={i.key} label={i.label} icon={i.icon} count={i.count} on={i.on} onChange={i.onChange} />)}
        </Fragment>
      ))}
    </MenuSheet>
  )
}
