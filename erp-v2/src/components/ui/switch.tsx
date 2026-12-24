"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

/** owner 2026-12-24: a round thumb, two sizes — xs 36×20 (standard on a computer) · s 52×32 (Material 3). With no size it is xs, and s on a phone. Tap area 40 / 48 high and at least as wide, set in /kit */
export type SwitchSize = "xs" | "s"
export const switchClass = "peer group/switch relative inline-flex shrink-0 items-center rounded-full border-2 transition-all outline-none data-[size=xs]:h-5 data-[size=xs]:w-9 data-[size=s]:h-8 data-[size=s]:w-13 max-sm:data-auto:h-8 max-sm:data-auto:w-13 group-has-[:focus-visible]/field-label:ring-0 after:absolute after:top-1/2 after:left-1/2 after:-translate-x-1/2 after:-translate-y-1/2 data-[size=xs]:after:h-(--switch-tap-xs) data-[size=xs]:after:w-[max(var(--switch-tap-xs),calc(100%+4px))] data-[size=s]:after:h-(--switch-tap-s) data-[size=s]:after:w-[max(var(--switch-tap-s),calc(100%+4px))] max-sm:data-auto:after:h-(--switch-tap-s) max-sm:data-auto:after:w-[max(var(--switch-tap-s),calc(100%+4px))] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary group-has-[:focus-visible]/field-label:data-checked:border-primary data-unchecked:border-transparent data-unchecked:bg-input/90 group-has-[:focus-visible]/field-label:data-unchecked:border-transparent data-disabled:cursor-not-allowed data-disabled:opacity-50"

function Switch({ className, size, ...props }: SwitchPrimitive.Root.Props & { size?: SwitchSize }) {
  return (
    <SwitchPrimitive.Root data-slot="switch" data-size={size ?? "xs"} data-auto={size ? undefined : ""} className={cn(switchClass, className)} {...props}>
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-full bg-background shadow-sm ring-0 transition-transform not-dark:bg-clip-padding dark:data-checked:bg-primary-foreground dark:data-unchecked:bg-foreground",
          "group-data-[size=xs]/switch:size-4 group-data-[size=xs]/switch:data-checked:translate-x-4",
          "group-data-[size=s]/switch:size-6 group-data-[size=s]/switch:translate-x-0.5 group-data-[size=s]/switch:data-checked:translate-x-5.5",
          "max-sm:group-data-auto/switch:size-6 max-sm:group-data-auto/switch:translate-x-0.5 max-sm:group-data-auto/switch:data-checked:translate-x-5.5",
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
