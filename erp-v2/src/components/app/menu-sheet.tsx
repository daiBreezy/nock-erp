"use client"

import type { ComponentType, ReactElement, ReactNode } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CheckIcon, XIcon } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

type TriggerComp = ComponentType<{ render: ReactElement; children?: ReactNode }>

/**
 * owner 2026-12-15 — the phone standard for menus that are popovers elsewhere (filters, columns …): from 640px up a popover under the button; on a phone a BOTTOM SHEET
 * (dim layer, title, close ×). The page passes its trigger as a function so the button keeps its own look: `trigger={(T) => <T render={<Button …/>}>…</T>}`.
 * `className` is the popover's (width, padding); `bodyClassName` is the sheet body's.
 */
export function MenuSheet({ trigger, title, hint, footer, align = "end", className, bodyClassName, children }: {
  trigger: (T: TriggerComp) => ReactNode
  /** the sheet's title (phones only — the popover has none) */
  title: ReactNode
  /** one line under the title (phones only) — the sub-header */
  hint?: ReactNode
  /** the sheet's bottom CTA bar (phones only): pinned under the scrolling body */
  footer?: ReactNode
  align?: "start" | "center" | "end"
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <Sheet>
        {trigger(SheetTrigger as TriggerComp)}
        <SheetContent side="bottom" showCloseButton={false} className="max-h-[85svh] rounded-t-3xl">
          {/* header = one 64px+ row: 16px sides, title and the 40px close button share the centre line (12px above/below the button) */}
          <SheetHeader className="min-h-16 shrink-0 flex-row items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <SheetTitle className="truncate">{title}</SheetTitle>
              {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
            </div>
            <SheetClose render={<Button variant="ghost" size="icon" className="size-10 shrink-0" aria-label="ปิด" />}><XIcon className="size-5" /></SheetClose>
          </SheetHeader>
          <div className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-4", footer ? "pb-2" : "pb-6", bodyClassName)}>{children}</div>
          {footer && <div className="shrink-0 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Popover>
      {trigger(PopoverTrigger as TriggerComp)}
      <PopoverContent align={align} className={className}>{children}</PopoverContent>
    </Popover>
  )
}

/* ---- rows for a phone sheet: the WHOLE row is the tap area, 48px tall, hairline between rows ---- */
const ROW = "flex h-12 w-full shrink-0 items-center gap-3 border-b text-base last:border-b-0"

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
export function SheetAction({ icon: Icon, onClick, children }: { icon?: ComponentType<{ className?: string }>; onClick: () => void; children: ReactNode }) {
  return (
    <SheetClose render={<Button variant="ghost" type="button" onClick={onClick} className={cn(ROW, "h-12 justify-start rounded-none px-3.5 text-base font-normal hover:bg-transparent")} />}>
      {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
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
