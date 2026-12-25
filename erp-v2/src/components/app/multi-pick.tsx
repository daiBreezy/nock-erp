"use client"

import { RowSlot, POPUP_BOX, popupRadius } from "./list-row"
import { ChevronDownIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { PopupRow } from "./list-row"
import { cn } from "@/lib/utils"

/** A dropdown you tick several things in (owner 2026-11-18) — looks like the NativeSelect, shows the picks as one line. */
export function MultiPick<T extends string>({ value, onChange, options, placeholder }: { value: T[]; onChange: (v: T[]) => void; options: { value: T; label: string }[]; placeholder?: string }) {
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  const shown = options.filter((o) => value.includes(o.value)).map((o) => o.label).join(", ")
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="inline" type="button" className="flex h-9 w-full items-center justify-between gap-2 rounded-3xl bg-input/50 px-3 text-left text-base font-normal sm:text-sm" />}>
        <span className={cn("min-w-0 flex-1 truncate", !shown && "text-muted-foreground")}>{shown || placeholder}</span>
        <RowSlot><ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" /></RowSlot>
      </PopoverTrigger>
      <PopoverContent ref={popupRadius} align="start" className={cn(POPUP_BOX, "w-(--anchor-width) min-w-52 gap-0.5 p-1.5")}>
        {options.map((o) => <PopupRow key={o.value} label={o.label} on={value.includes(o.value)} aria-pressed={value.includes(o.value)} onClick={() => toggle(o.value)} />)}
      </PopoverContent>
    </Popover>
  )
}
