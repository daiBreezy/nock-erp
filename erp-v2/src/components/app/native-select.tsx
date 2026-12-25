"use client"

import { Fragment, isValidElement, type ComponentProps, type ComponentType, type ReactNode } from "react"
import { BookOpenIcon, ChevronDownIcon, UsersIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { RowSlot } from "./list-row"
import { MenuSheet, SheetPickRow, SheetSection } from "@/components/app/menu-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
// eslint-disable-next-line no-restricted-imports -- ds-exception: this IS the shared NativeSelect wrapper around the shadcn Select
import { Select, SelectContent, SelectGroup, SelectItem, selectItemClass, SelectLabel, SelectTrigger, selectTriggerClass, SelectValue, type SelectSize } from "@/components/ui/select"

/** the look of the closed field and of a row, for /kit */
export { selectItemClass, selectTriggerClass }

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

function OptionLabel({ o, wide }: { o: Option; /** the list has pictures */ wide: boolean }) {
  const Icon = o.icon
  return <>{(o.thumb || Icon) && <RowSlot wide={wide} media={!!o.thumb}>{o.thumb ?? (Icon && <Icon className="size-(--row-icon) text-muted-foreground" />)}</RowSlot>}<span className="truncate">{o.label}</span></>
}

/** The closed field (owner 2026-12-25). A list with pictures: the field draws the same slot as the list, at the same x
 *  (see the trigger's padding), so picture, icon and words do not jump when it opens. A list with icons only: the icon
 *  stands where the search box's icon stands. */
function FieldLabel({ o, wide }: { o: Option; wide: boolean }) {
  const Icon = o.icon
  if (wide || !Icon) return <OptionLabel o={o} wide={wide} />
  return <><Icon className="-ml-0.5 mr-0.5 size-4 shrink-0 text-muted-foreground" /><span className="truncate">{o.label}</span></>
}

/** ListRow's media-xs picture size, for the select's own rows and closed field */
const PICTURE = "[&_[data-row-media]]:size-(--row-picture-xs) [&_[data-row-media]>*]:size-full!"

// the box takes its height from the size its trigger says it has
const BOX = "relative rounded-full h-(--select-h-s) has-data-[size=xs]:h-(--select-h-xs) has-data-[size=m]:h-(--select-h-m)"

type Props = Pick<ComponentProps<"button">, "id" | "disabled" | "className" | "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid" | "title" | "tabIndex"> & {
  value?: string
  defaultValue?: string
  name?: string
  required?: boolean
  options: Option[]
  placeholder?: string
  onChange?: (event: { target: { value: string } }) => void
  /** xs 32 · s 40 (standard) · m 56 — the same ladder as Button (owner 2026-12-24) */
  size?: SelectSize
  /** kept for old call sites — since 2026-12-17 EVERY select opens as a bottom sheet on a phone (48px rows, tap = choose + close) */
  sheet?: boolean
}

/** Shared Luma select. Keep the existing call-site API while using shadcn for the popup. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `sheet` is accepted for old call sites but ignored (every select is a sheet on a phone)
export function NativeSelect({ options, placeholder, className, value, defaultValue, onChange, name, required, disabled, size = "s", sheet: _sheet, ...props }: Props) {
  const items = withLead(placeholder === undefined ? options : [{ value: "", label: placeholder }, ...options.filter((o) => o.value !== "")])
  const phone = useIsPhone()
  if (phone) {
    const current = items.find((o) => o.value === (value ?? defaultValue ?? ""))
    const title = props["aria-label"] ?? placeholder ?? ""
    return (
      <div className={cn(BOX, className)}>
        <MenuSheet picker title={title} trigger={(T) => (
          <T render={<Button {...props} variant="ghost" size="inline" type="button" data-slot="select-trigger" data-size={size} disabled={disabled} aria-label={title} className={cn(selectTriggerClass(size), "h-full! w-full min-w-0 font-normal hover:bg-input/70")} />}>
            {/* no leading icon in the field itself (the list rows keep theirs) — every select's text starts at the same x */}
            {current ? <span className="truncate">{current.label}</span> : null}
            <RowSlot><ChevronDownIcon className="text-muted-foreground" /></RowSlot>
          </T>
        )}>
          {groupsOf(items).map(([group, list], index) => (
            <Fragment key={group ?? index}>
              {group && <SheetSection>{group}</SheetSection>}
              {list.map((o) => <SheetPickRow size={items.some((x) => x.thumb) ? "media-xs" : undefined} key={o.value} label={o.label} icon={o.icon} thumb={o.thumb} lead={items.some((x) => x.icon || x.thumb)} wide={items.some((x) => x.thumb)} disabled={o.disabled} on={o.value === current?.value} onSelect={() => onChange?.({ target: { value: o.value } })} />)}
            </Fragment>
          ))}
        </MenuSheet>
      </div>
    )
  }
  return (
    // rounded like the trigger — a background given to the select (bg-background) follows the pill, no square box behind it
    <div className={cn(BOX, className)}>
      <Select value={value} defaultValue={defaultValue} name={name} required={required} disabled={disabled}
        items={items} onValueChange={(next) => onChange?.({ target: { value: next ?? "" } })}>
        <SelectTrigger {...props} size={size} className={cn("h-full! w-full min-w-0", size !== "xs" && PICTURE, size === "s" && items.some((x) => x.thumb) && "pl-[calc(0.375rem+0.25rem-1px)] [&_[data-row-media]]:mr-0.5")} aria-label={props["aria-label"] ?? placeholder}>
          <SelectValue className="min-w-0 truncate">{items.some((o) => o.icon || o.thumb) ? (v: string | null) => { const o = items.find((x) => x.value === v); return o ? <FieldLabel o={o} wide={items.some((x) => x.thumb)} /> : null } : undefined}</SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="max-h-80">
          {groupsOf(items).map(([group, list], index) => (
            <SelectGroup key={group ?? index}>
              {group && <SelectLabel>{group}</SelectLabel>}
              {list.map((o) => <SelectItem key={o.value} value={o.value} disabled={o.disabled} className={o.thumb ? cn("min-h-(--row-h-media-xs) pl-1.5 [&>[data-row-slot]:first-child]:mr-0.5", PICTURE) : undefined}>{o.icon || o.thumb ? <OptionLabel o={o} wide={items.some((x) => x.thumb)} /> : <span className="truncate">{o.label}</span>}</SelectItem>)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** owner 2026-12-25: a list with pictures follows ListRow's small picture row (media-xs: row 40, picture 28). A row
 *  without a picture ("every teacher", "not assigned") keeps the 16 icon, centred in a slot as big as the pictures — no circle behind it (plan "ก." on /kit › ListRow) */
function withLead(items: Option[]): Option[] {
  const pictured = items.find((o) => o.thumb)
  if (!pictured) return items
  const Fallback = isValidElement<{ course?: unknown }>(pictured.thumb) && pictured.thumb.props.course ? BookOpenIcon : UsersIcon
  const slot = (Icon: ComponentType<{ className?: string }>) => <span className="grid size-6 shrink-0 place-items-center text-muted-foreground"><Icon className="size-4" /></span>
  return items.map((o) => (o.thumb ? o : { ...o, thumb: slot(o.icon ?? Fallback) }))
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
