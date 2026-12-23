"use client"

import { fieldHeightClass } from "./list-row"
import { Fragment, type ComponentProps, type ComponentType, type ReactNode } from "react"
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
  /** owner 2026-12-23: a picture before the label (a person's photo) — wins over `icon`, same places */
  thumb?: ReactNode
}

function OptionLabel({ o }: { o: Option }) {
  const Icon = o.icon
  return <>{(o.thumb || Icon) && <span className="grid size-7 shrink-0 place-items-center">{o.thumb ?? (Icon && <Icon className="size-4 text-muted-foreground" />)}</span>}<span className="truncate">{o.label}</span></>
}

type Props = Pick<ComponentProps<"button">, "id" | "disabled" | "className" | "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid" | "title" | "tabIndex"> & {
  value?: string
  defaultValue?: string
  name?: string
  required?: boolean
  options: Option[]
  placeholder?: string
  onChange?: (event: { target: { value: string } }) => void
  /** kept for old call sites — since 2026-12-17 EVERY select opens as a bottom sheet on a phone (48px rows, tap = choose + close) */
  sheet?: boolean
}

/** Shared Luma select. Keep the existing call-site API while using shadcn for the popup. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `sheet` is accepted for old call sites but ignored (every select is a sheet on a phone)
export function NativeSelect({ options, placeholder, className, value, defaultValue, onChange, name, required, disabled, sheet: _sheet, ...props }: Props) {
  const items = placeholder === undefined ? options : [{ value: "", label: placeholder }, ...options.filter((o) => o.value !== "")]
  const phone = useIsPhone()
  if (phone) {
    const current = items.find((o) => o.value === (value ?? defaultValue ?? ""))
    const title = props["aria-label"] ?? placeholder ?? ""
    return (
      <div className={cn("relative rounded-full", fieldHeightClass(), className)}>
        <MenuSheet picker title={title} trigger={(T) => (
          <T render={<Button variant="ghost" size="inline" type="button" data-slot="select-trigger" disabled={disabled} aria-label={title} className={cn("relative h-full w-full justify-between gap-1.5 rounded-full bg-input/50 px-3 text-sm font-normal hover:bg-input/70", "after:absolute after:content-[''] after:-inset-y-1.25 after:inset-x-0")} />}>
            {/* no leading icon in the field itself (the list rows keep theirs) — every select's text starts at the same x */}
            {current ? <span className="truncate">{current.label}</span> : null}
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
          </T>
        )}>
          {groupsOf(items).map(([group, list], index) => (
            <Fragment key={group ?? index}>
              {group && <SheetSection>{group}</SheetSection>}
              {list.map((o) => <SheetPickRow key={o.value} label={o.label} icon={o.icon} thumb={o.thumb} lead={items.some((x) => x.icon || x.thumb)} disabled={o.disabled} on={o.value === current?.value} onSelect={() => onChange?.({ target: { value: o.value } })} />)}
            </Fragment>
          ))}
        </MenuSheet>
      </div>
    )
  }
  return (
    // rounded like the trigger — a background given to the select (bg-background) follows the pill, no square box behind it
    <div className={cn("relative rounded-full", fieldHeightClass(), className)}>
      <Select value={value} defaultValue={defaultValue} name={name} required={required} disabled={disabled}
        items={items} onValueChange={(next) => onChange?.({ target: { value: next ?? "" } })}>
        <SelectTrigger {...props} className="h-full! w-full min-w-0" aria-label={props["aria-label"] ?? placeholder}>
          <SelectValue className="min-w-0 truncate">{items.some((o) => o.icon || o.thumb) ? (v: string | null) => { const o = items.find((x) => x.value === v); return o ? <OptionLabel o={o} /> : null } : undefined}</SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="max-h-80">
          {groupsOf(items).map(([group, list], index) => (
            <SelectGroup key={group ?? index}>
              {group && <SelectLabel>{group}</SelectLabel>}
              {list.map((o) => <SelectItem key={o.value} value={o.value} disabled={o.disabled}>{o.icon || o.thumb ? <OptionLabel o={o} /> : o.label}</SelectItem>)}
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
