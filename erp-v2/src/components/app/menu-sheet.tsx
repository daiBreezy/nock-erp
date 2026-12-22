"use client"

import type { ComponentType, ReactElement, ReactNode } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CheckIcon } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { SheetClose, SheetTrigger } from "@/components/ui/sheet"
import { BottomSheet, BottomSheetBody, BottomSheetContent, BottomSheetFooter, BottomSheetHeader } from "@/components/ui/bottom-sheet"
import { useInlineMenus } from "@/components/ui/inline-menu-context"
import { useIsPhone } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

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

/* ---- rows for a phone sheet: the WHOLE row is the tap area, 48px tall, hairline between rows ---- */
// a Button carries `border border-transparent`, so the line is set per side: no left/right/top, a visible bottom (a lighter line in light mode, a clearer one in dark)
const ROW = "flex h-12 w-full shrink-0 items-center gap-3 border-x-0 border-t-0 border-b border-b-border text-base last:border-b-0"

/** a small caption above a group of rows */
export function SheetSection({ children }: { children: ReactNode }) {
  return <p className="pt-4 pb-1 text-sm text-muted-foreground first:pt-0">{children}</p>
}

/** tick row — the label, an optional icon and a count; tapping anywhere on the row toggles it */
export function SheetCheckRow({ label, icon: Icon, count, on, onChange }: { label: ReactNode; icon?: ComponentType<{ className?: string }>; count?: number; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={cn(ROW, "cursor-pointer gap-3.5 pl-3.5")}>
      <Checkbox checked={on} onCheckedChange={(v) => onChange(!!v)} className="size-5 after:-inset-3.75" />
      {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="rounded-full bg-muted px-2 text-sm text-muted-foreground tabular-nums">{count}</span>}
    </label>
  )
}

/** pick-one row — a ✓ on the right when chosen */
export function SheetRadioRow({ label, on, onSelect }: { label: ReactNode; on: boolean; onSelect: () => void }) {
  return (
    <Button variant="ghost" type="button" aria-pressed={on} onClick={onSelect} className={cn(ROW, "h-12 justify-between rounded-none px-3.5 text-base font-normal hover:bg-transparent", on && "font-medium")}>
      <span className="min-w-0 truncate">{label}</span>
      {on && <CheckIcon className="size-5 shrink-0" />}
    </Button>
  )
}

/** an action row (create / export …) — tapping it closes the sheet and runs the action */
export function SheetAction({ icon: Icon, onClick, destructive, disabled, title, children }: { icon?: ComponentType<{ className?: string }>; onClick: () => void; destructive?: boolean; disabled?: boolean; title?: string; children: ReactNode }) {
  return (
    <SheetClose render={<Button variant="ghost" type="button" disabled={disabled} title={title} onClick={onClick} className={cn(ROW, "h-12 justify-start rounded-none px-3.5 text-base font-normal hover:bg-transparent", destructive && "text-destructive hover:text-destructive")} />}>
      {Icon && <Icon className={cn("size-4 shrink-0", destructive ? "text-destructive" : "text-muted-foreground")} />}
      <span className="min-w-0 truncate">{children}</span>
    </SheetClose>
  )
}

/** pick-one row that also closes the sheet — a single choice (branch, status …) is done the moment it is tapped */
export function SheetPickRow({ label, icon: Icon, on, disabled, onSelect }: { label: ReactNode; icon?: ComponentType<{ className?: string }>; on: boolean; disabled?: boolean; onSelect: () => void }) {
  return (
    <SheetClose render={<Button variant="ghost" type="button" disabled={disabled} aria-pressed={on} onClick={onSelect} className={cn(ROW, "h-12 justify-between rounded-none px-3.5 text-base font-normal hover:bg-transparent", on && "font-medium")} />}>
      <span className="flex min-w-0 items-center gap-3.5">
        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
        <span className="min-w-0 truncate">{label}</span>
      </span>
      {on && <CheckIcon className="size-5 shrink-0" />}
    </SheetClose>
  )
}

/** a taller pick row (min 56px) for lists with a picture / two lines (people, branches): whole row is the tap area, a visible line under it, ✓ on the right */
export function SheetRow({ on, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" type="button" aria-pressed={on} onClick={onClick}
      className="flex h-auto min-h-14 w-full shrink-0 items-center gap-3 rounded-none border-x-0 border-t-0 border-b border-b-border px-3.5 py-2 text-left text-base font-normal last:border-b-0 hover:bg-transparent">
      <span className="flex min-w-0 flex-1 items-center gap-3">{children}</span>
      <CheckIcon className={cn("size-5 shrink-0", !on && "invisible")} />
    </Button>
  )
}
