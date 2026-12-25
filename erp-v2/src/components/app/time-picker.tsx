"use client"

import { RowSlot, POPUP_BOX, popupRadius } from "./list-row"
import { useEffect, useRef, useState } from "react"
import { ClockIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { tx } from "@/lib/i18n"

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"))
/** height of one list row (h-8) — used to scroll the hour list */
const ROW = 32
const pad = (n: number) => String(n).padStart(2, "0")

/**
 * owner 2026-12-15 — ONE time field: shows 00:00 until a time is chosen; a click opens a single popup split in two panels —
 * hours 00–23 on the left, minutes (every `step`, default 5: 00 … 55) on the right. Picking either one sets the time; picking
 * a minute closes the popup. `value` is "" (nothing chosen) or "HH:MM".
 */
/** the two panels on their own (hours 00–23 left · minutes right) — used inside a bigger popup; `onMinute` fires when a minute is picked */
export function TimeColumns({ value, onChange, step = 15, onMinute, before }: { value: string; onChange: (v: string) => void; step?: number; onMinute?: () => void; /** an extra panel in FRONT of the hours (the weekday list of the slot picker) */ before?: React.ReactNode }) {
  const [h, m] = value ? value.split(":") : ["", ""]
  const minutes = Array.from({ length: Math.ceil(60 / step) }, (_, i) => pad(i * step))
  const hourBox = useRef<HTMLDivElement>(null)
  // owner 2026-12-15: the hour list always opens with 09 at the top (the chosen hour, if there is one) — scroll for the rest
  useEffect(() => {
    if (hourBox.current) hourBox.current.scrollTop = (h ? Number(h) : 9) * ROW
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const col = (items: string[], chosen: string, pick: (v: string) => void, label: string, box?: React.RefObject<HTMLDivElement | null>) => (
    <div ref={box} data-no-pan role="listbox" aria-label={label} className="max-h-60 w-20 overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]">
      {items.map((v) => (
        <Button key={v} variant="ghost" size="inline" type="button" role="option" aria-selected={v === chosen} onClick={() => pick(v)}
          className={cn("h-8 w-full justify-start rounded-full px-3 text-sm font-normal tabular-nums", v === chosen && "bg-primary font-medium text-primary-foreground hover:bg-primary hover:text-primary-foreground")}>{v}</Button>
      ))}
    </div>
  )
  return (
    <div className="flex divide-x">
      {before}
      <div>
        <p className="px-4 pt-1.5 text-left text-2xs font-medium text-muted-foreground">{tx("ชม.")}</p>
        {col(HOURS, h, (v) => onChange(`${v}:${m || "00"}`), tx("ชั่วโมง"), hourBox)}
      </div>
      <div>
        <p className="px-4 pt-1.5 text-left text-2xs font-medium text-muted-foreground">{tx("นาที")}</p>
        {col(minutes, m, (v) => { onChange(`${h || "00"}:${v}`); onMinute?.() }, tx("นาที"))}
      </div>
    </div>
  )
}

export function TimePicker({ value, onChange, step = 15, className, "aria-label": ariaLabel, noIcon }: { value: string; onChange: (v: string) => void; step?: number; className?: string; "aria-label"?: string; /** no clock icon — the time alone in the middle of a stepper (same as StartDatePicker `centered`) */ noIcon?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="ghost" size="inline" type="button" aria-label={ariaLabel ?? tx("เวลา")} className={cn("h-8 w-32 justify-between gap-1.5 rounded-3xl bg-input/50 px-3 text-sm font-normal tabular-nums hover:bg-input/70", !value && "text-muted-foreground", className)} />}>
        <span>{value || "00:00"}</span>
        {!noIcon && <RowSlot><ClockIcon className="size-4 shrink-0 text-muted-foreground" /></RowSlot>}
      </PopoverTrigger>
      <PopoverContent ref={popupRadius} align="start" className={cn(POPUP_BOX, "w-auto flex-row gap-0 p-1.5")}>
        <TimeColumns value={value} onChange={onChange} step={step} onMinute={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
