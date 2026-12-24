"use client"

import type { ComponentType, ReactElement, ReactNode } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { SheetClose, SheetTrigger } from "@/components/ui/sheet"
import { BottomSheet, BottomSheetBody, BottomSheetContent, BottomSheetFooter, BottomSheetHeader } from "@/components/ui/bottom-sheet"
import { useInlineMenus } from "@/components/ui/inline-menu-context"
import { useIsPhone } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import { listItemClass, ListItemContent, type ListRowSize, ROW_ON } from "./list-row"

type TriggerComp = ComponentType<{ render: ReactElement; children?: ReactNode }>

/**
 * owner 2026-12-15 — the phone standard for menus that are popovers elsewhere (filters, columns …): from 640px up a popover under the button; on a phone a BOTTOM SHEET
 * (dim layer, title, close ×). The page passes its trigger as a function so the button keeps its own look: `trigger={(T) => <T render={<Button …/>}>…</T>}`.
 * `className` is the popover's (width, padding); `bodyClassName` is the sheet body's.
 */
export function MenuSheet({ trigger, title, hint, footer, align = "end", side, open, onOpenChange, className, bodyClassName, picker, children }: {
  /** a select's sheet — keeps its own trigger even inside the page's options sheet (anything else is listed right there as rows) */
  picker?: boolean
  trigger: (T: TriggerComp) => ReactNode
  /** the sheet's title (phones only — the popover has none) */
  title: ReactNode
  /** one line under the title (phones only) — the sub-header */
  hint?: ReactNode
  /** the sheet's bottom CTA bar (phones only): pinned under the scrolling body */
  footer?: ReactNode
  align?: "start" | "center" | "end"
  /** the popover's side (from 640px up) */
  side?: "top" | "right" | "bottom" | "left"
  /** controlled open state — for a pick that closes the menu itself */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  const phone = useIsPhone()
  const inl = useInlineMenus()
  // owner 2026-12-23: inside the page's options sheet a menu is not a button that opens ANOTHER sheet — its rows are listed right there under a caption
  if (phone && inl.inline && !picker) {
    return (
      <div className="flex flex-col">
        <p className="pt-4 pb-1 text-sm text-muted-foreground">{title}</p>
        {children}
      </div>
    )
  }
  if (phone) {
    return (
      <BottomSheet open={open} onOpenChange={onOpenChange}>
        {trigger(SheetTrigger as TriggerComp)}
        <BottomSheetContent className="max-h-[85svh]">
          <BottomSheetHeader title={title} description={hint} bordered={false} />
          <BottomSheetBody hasFooter={!!footer} className={bodyClassName}>{children}</BottomSheetBody>
          {footer && <BottomSheetFooter>{footer}</BottomSheetFooter>}
        </BottomSheetContent>
      </BottomSheet>
    )
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {trigger(PopoverTrigger as TriggerComp)}
      <PopoverContent align={align} side={side} className={className}>{children}</PopoverContent>
    </Popover>
  )
}

/* ---- rows for a phone sheet: the WHOLE row is the tap area, hairline between rows — heights come from components/app/list-row.tsx (s 48 · m 56 · l 72 · xl 88) ---- */

/** a small caption above a group of rows */
export function SheetSection({ children }: { children: ReactNode }) {
  return <p className="pt-4 pb-1 text-sm text-muted-foreground first:pt-0">{children}</p>
}

/** tick row — the label, an optional icon and a count; tapping anywhere on the row toggles it */
export function SheetCheckRow({ label, icon: Icon, count, on, onChange, size }: { size?: ListRowSize; label: ReactNode; icon?: ComponentType<{ className?: string }>; count?: number; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={cn(listItemClass(size), "cursor-pointer")}>
      <Checkbox checked={on} onCheckedChange={(v) => onChange(!!v)} className="size-5 after:-inset-3.75" />
      <ListItemContent icon={Icon} label={label} badge={count !== undefined && <span className="rounded-full bg-muted px-2 text-sm text-muted-foreground tabular-nums">{count}</span>} />
    </label>
  )
}

/** pick-one row — a ✓ on the right when chosen */
export function SheetRadioRow({ label, on, onSelect, size }: { size?: ListRowSize; label: ReactNode; on: boolean; onSelect: () => void }) {
  return (
    <Button variant="ghost" size="inline" type="button" aria-pressed={on} onClick={onSelect} className={cn(listItemClass(size), on && ROW_ON)}>
      <ListItemContent label={label} on={on} />
    </Button>
  )
}

/** an action row (create / export …) — tapping it closes the sheet and runs the action */
export function SheetAction({ icon, onClick, destructive, disabled, title, children, size }: { size?: ListRowSize; icon?: ComponentType<{ className?: string }>; onClick: () => void; destructive?: boolean; disabled?: boolean; title?: string; children: ReactNode }) {
  return (
    <SheetClose render={<Button variant="ghost" size="inline" type="button" disabled={disabled} title={title} onClick={onClick} className={cn(listItemClass(size), destructive && "text-destructive hover:text-destructive")} />}>
      <ListItemContent icon={icon} label={children} destructive={destructive} />
    </SheetClose>
  )
}

/** pick-one row that also closes the sheet — a single choice (branch, status …) is done the moment it is tapped */
export function SheetPickRow({ label, icon, thumb, lead, wide, on, disabled, onSelect, size }: { size?: ListRowSize; label: ReactNode; icon?: ComponentType<{ className?: string }>; /** a picture (a person) before the label — wins over `icon` */ thumb?: ReactNode; /** reserve the picture slot even when this row has none (the list mixes rows with and without) */ lead?: boolean; /** the list has pictures */ wide?: boolean; on: boolean; disabled?: boolean; onSelect: () => void }) {
  return (
    <SheetClose render={<Button variant="ghost" size="inline" type="button" disabled={disabled} aria-pressed={on} onClick={onSelect} className={cn(listItemClass(size ?? (thumb || wide ? "media" : "s")), on && ROW_ON)} />}>
      <ListItemContent icon={icon} thumb={thumb} lead={lead} wide={wide} label={label} on={on} />
    </SheetClose>
  )
}

/** a pick row for free-form content (a picture + two lines): whole row is the tap area, ✓ on the right */
export function SheetRow({ on, onClick, children, size }: { size?: ListRowSize; on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" size="inline" type="button" aria-pressed={on} onClick={onClick} className={listItemClass(size)}>
      <span className="flex min-w-0 flex-1 items-center gap-3">{children}</span>
      <ListItemContent label={null} on={!!on} />
    </Button>
  )
}
