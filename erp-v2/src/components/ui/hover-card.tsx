"use client"

import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

// owner 2026-12-15: a phone has no hover — a TAP on the trigger opens the card (a tap anywhere else closes it)
const TouchTap = createContext<(() => void) | null>(null)

function HoverCard({ open: openProp, onOpenChange, ...props }: PreviewCardPrimitive.Root.Props) {
  const [open, setOpen] = useState(false)
  const controlled = openProp !== undefined
  const shown = controlled ? openProp : open
  const change: NonNullable<PreviewCardPrimitive.Root.Props["onOpenChange"]> = (v, ev) => { if (!controlled) setOpen(v); onOpenChange?.(v, ev) }
  const tap = useCallback(() => { setOpen(true) }, [])
  useEffect(() => {
    if (!shown || controlled) return
    const close = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return
      if ((e.target as Element | null)?.closest("[data-slot=hover-card-content], [data-slot=hover-card-trigger]")) return
      setOpen(false)
    }
    document.addEventListener("pointerdown", close, true)
    return () => document.removeEventListener("pointerdown", close, true)
  }, [shown, controlled])
  return <TouchTap.Provider value={tap}><PreviewCardPrimitive.Root data-slot="hover-card" open={shown} onOpenChange={change} {...props} /></TouchTap.Provider>
}

// owner 2026-10-15: every hover hint in the app is a Hover Card — opens quickly (it replaces the old tooltips)
function HoverCardTrigger({ delay = 150, closeDelay = 100, onPointerDown, onClick, ...props }: PreviewCardPrimitive.Trigger.Props) {
  const tap = useContext(TouchTap)
  const touch = useRef(false)
  return (
    <PreviewCardPrimitive.Trigger data-slot="hover-card-trigger" delay={delay} closeDelay={closeDelay}
      onPointerDown={(e) => { touch.current = e.pointerType === "touch"; onPointerDown?.(e) }}
      onClick={(e) => { if (touch.current) tap?.(); onClick?.(e) }}
      {...props} />
  )
}

function HoverCardContent({
  className,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 4,
  center,
  ...props
}: PreviewCardPrimitive.Popup.Props & {
    /** phone only: a big card (a breakdown) sits in the middle of the screen — scrolls when long, a tap outside closes it (owner 2026-12-23) */
    center?: boolean
  } &
  Pick<
    PreviewCardPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <PreviewCardPrimitive.Portal data-slot="hover-card-portal">
      {center && <div aria-hidden className="pointer-events-none fixed inset-0 z-40 bg-foreground/20 sm:hidden" />}
      <PreviewCardPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className={cn("isolate z-50", center && "max-sm:!fixed max-sm:!top-1/2 max-sm:!left-1/2 max-sm:!w-[calc(100vw-2rem)] max-sm:![transform:translate(-50%,-50%)]")}
      >
        <PreviewCardPrimitive.Popup
          data-slot="hover-card-content"
          className={cn(
            "z-50 w-max max-w-80 origin-(--transform-origin) rounded-2xl bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-lg ring-1 ring-foreground/5 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            center && "max-sm:max-h-[70vh] max-sm:w-full max-sm:max-w-none max-sm:overflow-y-auto max-sm:overscroll-contain",
            className
          )}
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  )
}

export { HoverCard, HoverCardTrigger, HoverCardContent }
