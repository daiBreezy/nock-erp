"use client"

import type { ComponentProps, ComponentType } from "react"
import { ChevronDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { MenuSheet, SheetPickRow, SheetSection } from "@/components/app/menu-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
// eslint-disable-next-line no-restricted-imports -- ds-exception: this IS the shared NativeSelect wrapper around the shadcn Select
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"

export interface Option {
  value: string
  label: string
  disabled?: boolean
  group?: string
  /** owner 2026-11-20: a small icon before the label (in the list and in the closed select) — for quick scanning */
  icon?: ComponentType<{ className?: string }>
}

function OptionLabel({ o }: { o: Option }) {
  const Icon = o.icon
  return <>{Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}<span className="truncate">{o.label}</span></>
}

type Props = Pick<ComponentProps<"button">, "id" | "disabled" | "className" | "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid" | "title" | "tabIndex"> & {
  value?: string
  defaultValue?: string
  name?: string
  required?: boolean
  options: Option[]
  placeholder?: string
  onChange?: (event: { target: { value: string } }) => void
  /** owner 2026-12-15: on a phone the list opens as a bottom sheet (48px rows, tap = choose + close) instead of a floating popup */
  sheet?: boolean
}

/** Shared Luma select. Keep the existing call-site API while using shadcn for the popup. */
export function NativeSelect({ options, placeholder, className, value, defaultValue, onChange, name, required, disabled, sheet, ...props }: Props) {
  const items = placeholder === undefined ? options : [{ value: "", label: placeholder }, ...options.filter((o) => o.value !== "")]
  const phone = useIsPhone()
  if (sheet && phone) {
    const current = items.find((o) => o.value === (value ?? defaultValue ?? ""))
    const title = props["aria-label"] ?? placeholder ?? ""
    return (
      <div className={cn("relative h-9 rounded-3xl", className)}>
        <MenuSheet title={title} trigger={(T) => (
          <T render={<Button variant="ghost" type="button" data-slot="select-trigger" disabled={disabled} aria-label={title} className="h-full w-full justify-between gap-1.5 rounded-3xl bg-input/50 px-3 text-sm font-normal hover:bg-input/70" />}>
            <span className="min-w-0 truncate">{current?.label}</span>
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
          </T>
        )}>
          {groupsOf(items).map(([group, list], index) => (
            <div key={group ?? index} className="flex flex-col">
              {group && <SheetSection>{group}</SheetSection>}
              {list.map((o) => <SheetPickRow key={o.value} label={o.label} icon={o.icon} disabled={o.disabled} on={o.value === current?.value} onSelect={() => onChange?.({ target: { value: o.value } })} />)}
            </div>
          ))}
        </MenuSheet>
      </div>
    )
  }
  return (
    // rounded like the trigger — a background given to the select (bg-background) follows the pill, no square box behind it
    <div className={cn("relative h-9 rounded-3xl", className)}>
      <Select value={value} defaultValue={defaultValue} name={name} required={required} disabled={disabled}
        items={items} onValueChange={(next) => onChange?.({ target: { value: next ?? "" } })}>
        <SelectTrigger {...props} className="h-full! w-full min-w-0" aria-label={props["aria-label"] ?? placeholder}>
          <SelectValue className="min-w-0 truncate">{items.some((o) => o.icon) ? (v: string | null) => { const o = items.find((x) => x.value === v); return o ? <OptionLabel o={o} /> : null } : undefined}</SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="max-h-80">
          {groupsOf(items).map(([group, list], index) => (
            <SelectGroup key={group ?? index}>
              {group && <SelectLabel>{group}</SelectLabel>}
              {list.map((o) => <SelectItem key={o.value} value={o.value} disabled={o.disabled}>{o.icon ? <OptionLabel o={o} /> : o.label}</SelectItem>)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** keep the order; consecutive options of one group go under one <optgroup> */
function groupsOf(options: Option[]): [string | undefined, Option[]][] {
  const out: [string | undefined, Option[]][] = []
  for (const o of options) {
    const last = out[out.length - 1]
    if (last && last[0] === o.group) last[1].push(o)
    else out.push([o.group, [o]])
  }
  return out
}
