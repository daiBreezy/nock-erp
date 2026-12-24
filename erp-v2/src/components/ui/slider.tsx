"use client"

import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { cn } from "@/lib/utils"

/** one value on a line; drag, click the line, or use the arrow keys */
function Slider({ className, "aria-label": label, ...props }: SliderPrimitive.Root.Props<number>) {
  return (
    <SliderPrimitive.Root data-slot="slider" className={cn("w-full data-disabled:opacity-50", className)} {...props}>
      <SliderPrimitive.Control className="flex h-10 w-full touch-none items-center px-2.5 select-none">
        <SliderPrimitive.Track className="relative h-1 w-full rounded-full bg-primary-soft">
          <SliderPrimitive.Indicator className="rounded-full bg-primary" />
          <SliderPrimitive.Thumb aria-label={label} className="size-5 rounded-full bg-primary shadow-sm outline-none has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/30" />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
