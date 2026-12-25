"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { cn } from "cn"
import { listItemClass, POPUP_BOX, POPUP_LABEL, RowSlot, TICK_ROOM, popupRadius } from "@/components/app/list-row"
import { ChevronDownIcon, CheckIcon, ChevronUpIcon } from "@/components/icons"

const Select = SelectPrimitive.Root

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1 p-1", className)}
      {...props}
    />
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex flex-1 text-left", className)}
      {...props}
    />
  )
}

/** owner 2026-12-24: the Button's own ladder — height, text and icon from the same tokens; xs and s carry the invisible 48px tap area, m is its own.
 *  The words of s start 12px in, like every other field, so a form's fields line up. */
const TRIGGER_SIZE = {
  xs: "[&_svg:not([class*='size-'])]:size-(--select-icon-xs) [--row-icon:var(--select-icon-xs)] [--icon-area:var(--select-icon-area-xs)] h-(--select-h-xs) gap-1 pl-(--select-pl-xs) pr-(--select-pr-xs) text-sm after:inset-y-[min(0px,calc((100%-3rem)/2))]",
  s: "[&_svg:not([class*='size-'])]:size-(--select-icon-s) [--row-icon:var(--select-icon-s)] [--icon-area:var(--select-icon-area-s)] h-(--select-h-s) pl-(--select-pl-s) pr-(--select-pr-s) text-base sm:text-sm after:inset-y-[min(0px,calc((100%-3rem)/2))]",
  m: "[&_svg:not([class*='size-'])]:size-(--select-icon-m) [--row-icon:var(--select-icon-m)] [--icon-area:var(--select-icon-area-m)] h-(--select-h-m) gap-2 pl-(--select-pl-m) pr-(--select-pr-m) text-base after:inset-y-0",
} as const
export type SelectSize = keyof typeof TRIGGER_SIZE
// bg-clip-border: on a Button (a phone, the colours on /kit) the fill would stop at the 1px border and look 38px, not 40
export const selectTriggerClass = (size: SelectSize = "s") => cn(
  "flex w-fit items-center justify-between gap-2 rounded-full border border-transparent bg-input/50 bg-clip-border text-foreground whitespace-nowrap transition-[color,box-shadow,background-color] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground relative after:absolute after:content-[''] after:inset-x-0 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  TRIGGER_SIZE[size],
)

function SelectTrigger({
  className,
  size = "s",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: SelectSize
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(selectTriggerClass(size), className)}
      {...props}
    >
      {children}
      {/* owner 2026-12-24: the icon stays 16, the area it sits in is as high (and wide) as the text line */}
      <RowSlot>
        <SelectPrimitive.Icon
          render={
            <ChevronDownIcon className="pointer-events-none text-muted-foreground" />
          }
        />
      </RowSlot>
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          ref={popupRadius}
          data-align-trigger={alignItemWithTrigger}
          className={cn(POPUP_BOX, "p-0 relative isolate z-50 max-h-(--available-height) w-max max-w-[min(24rem,var(--available-width))] min-w-[max(9rem,var(--anchor-width))] origin-(--transform-origin) overflow-x-hidden overflow-y-auto duration-100 data-[align-trigger=true]:animate-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95", className )}
          {...props}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn(POPUP_LABEL, className)}
      {...props}
    />
  )
}

/** the look of one row, also drawn as it is on /kit */
const selectItemClass = cn(listItemClass("xs"), TICK_ROOM, "focus:bg-foreground/6 data-[selected]:bg-accent data-[selected]:font-medium data-[selected]:text-accent-foreground data-[selected]:focus:bg-accent data-disabled:pointer-events-none data-disabled:opacity-50 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-(--row-lead-xs)")

function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        selectItemClass,
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex min-w-0 flex-1 items-center gap-(--row-lead-xs) whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-(--row-pr-xs) flex size-[max(1lh,var(--icon-area))] items-center justify-center" />
        }
      >
        <CheckIcon className="pointer-events-none" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn(
        "pointer-events-none -mx-1.5 my-1.5 h-px bg-border",
        className
      )}
      {...props}
    />
  )
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        "top-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <ChevronUpIcon
      />
    </SelectPrimitive.ScrollUpArrow>
  )
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        "bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <ChevronDownIcon
      />
    </SelectPrimitive.ScrollDownArrow>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  selectItemClass,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
