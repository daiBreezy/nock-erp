"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "cn"
import { CheckIcon, MinusIcon } from "@/components/icons"

/** owner 2026-12-24: xs 16 (standard) · s 20. Tap area 40 / 48 like the icon buttons, set in /kit */
export type CheckboxSize = "xs" | "s"
const SIZE = { xs: "size-4 rounded-[5px] [&_svg]:size-3.5! after:top-1/2 after:left-1/2 after:size-(--check-tap-xs) after:-translate-x-1/2 after:-translate-y-1/2", s: "size-5 rounded-[6px] [&_svg]:size-4.5! after:top-1/2 after:left-1/2 after:size-(--check-tap-s) after:-translate-x-1/2 after:-translate-y-1/2" } as const
export const checkboxClass = (size: CheckboxSize = "xs") => cn("peer relative flex shrink-0 items-center justify-center border border-transparent bg-input/90 transition-shadow outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-transparent after:absolute focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 data-disabled:cursor-not-allowed data-disabled:not-data-indeterminate:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary", SIZE[size])

function Checkbox({ className, size = "xs", ...props }: CheckboxPrimitive.Root.Props & { size?: CheckboxSize }) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      data-size={size}
      className={cn(checkboxClass(size), className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none"
      >
        {/* indeterminate = "can't be ticked here" (rows that are not selectable): a grey box with a dash, not a blank one */}
        {/* its own colour and size stand inside a popup row, which greys and sizes bare icons */}
        {props.indeterminate ? <MinusIcon className="text-current" /> : <CheckIcon className="text-current" />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
