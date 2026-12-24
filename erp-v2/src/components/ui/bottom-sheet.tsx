"use client"

import { useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react"
import { XIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "cn"

/**
 * THE bottom sheet (owner 2026-12-17) — the one place that decides how a sheet looks on a phone. Panels (EntityPanel), menus (MenuSheet, DropdownMenu),
 * dialogs (Dialog, AlertDialog) and pickers all render THROUGH these pieces, so a change to the handle, radius, header row, ✕ or paddings is made here once:
 *
 *   <BottomSheet>                       root (= Sheet)
 *     <BottomSheetContent>              shell: dim layer · rounded top · grab handle
 *       <BottomSheetHeader title … />   title (+ⓘ +badges) · quiet line · ✕ (ghost, no background, same centre line) · tabs
 *       <BottomSheetBody>               the ONLY part that scrolls
 *       <BottomSheetFooter>             pinned CTA bar
 */
export const BottomSheet = Sheet

export function BottomSheetContent({ className, children, handleClassName, style, ...props }: Omit<ComponentProps<typeof SheetContent>, "side" | "showCloseButton"> & { handleClassName?: string }) {
  // owner 2026-12-23: EVERY bottom sheet's height is draggable by its grab handle (up = taller, down = shorter; a plain tap still closes). One place → every sheet.
  const [h, setH] = useState<number | null>(null)
  // owner 2026-12-23: drag to the very top → the sheet becomes a full page (only when it has its own ✕ to close it); drag back down → a sheet again
  const [full, setFull] = useState(false)
  const drag = useRef<{ y: number; h: number; moved: boolean; canFull: boolean } | null>(null)
  const moved = useRef(false)
  const lim = () => ({ min: Math.round(window.innerHeight * 0.3), max: Math.round(window.innerHeight * 0.92) })
  return (
    <SheetContent side="bottom" showCloseButton={false} style={full ? { ...(typeof style === "object" ? style : {}), height: "100dvh" } : h ? { ...(typeof style === "object" ? style : {}), height: h } : style} className={cn("max-h-[92dvh] rounded-t-3xl", className, full && "max-h-none rounded-t-none")} {...props}>
      {/* the grab handle is a real tap area (a wide 24px strip, tap = close, drag = resize): a 6px bar alone is too thin to hit */}
      <SheetClose render={<button type="button" aria-label="ปิด" data-slot="sheet-handle" className={cn("relative z-20 mx-auto mt-0.5 flex h-6 w-24 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing", handleClassName)}
        onPointerDown={(e) => {
          const pop = e.currentTarget.closest("[data-slot=sheet-content]") as HTMLElement | null
          if (!pop) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { y: e.clientY, h: pop.getBoundingClientRect().height, moved: false, canFull: !!pop.querySelector("[data-slot=sheet-close],[data-slot=dialog-close]") }
          moved.current = false
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          if (!d.moved && Math.abs(e.clientY - d.y) < 6) return
          d.moved = true; moved.current = true
          const { min, max } = lim()
          const raw = Math.round(d.h + d.y - e.clientY)
          const toFull = d.canFull && raw >= window.innerHeight * 0.95
          setFull(toFull)
          if (!toFull) setH(Math.min(max, Math.max(min, raw)))
        }}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
        onClick={(e) => { if (moved.current) { moved.current = false; (e as unknown as { preventBaseUIHandler?: () => void }).preventBaseUIHandler?.(); e.preventDefault() } }} />}>
        <span className="h-1.5 w-10 rounded-full bg-muted" />
      </SheetClose>
      {children}
    </SheetContent>
  )
}

/** a panel: the right-hand side panel on a wide landscape screen, this bottom sheet everywhere else */
export function ResponsiveSheetContent({ sidePanel, rightStyle, rightClassName, bottomHeight, bottomClassName, overlay, children }: {
  overlay?: boolean; sidePanel: boolean; rightStyle?: CSSProperties; rightClassName?: string; bottomHeight?: string; bottomClassName?: string; children: ReactNode
}) {
  if (sidePanel) {
    return <SheetContent side="right" showCloseButton={false} overlay={overlay} style={rightStyle} className={cn("flex w-full flex-col gap-0 overflow-hidden p-0", rightClassName)}>{children}</SheetContent>
  }
  return <BottomSheetContent style={bottomHeight ? { height: bottomHeight } : undefined} className={cn("w-full gap-0 overflow-hidden p-0", bottomClassName)}>{children}</BottomSheetContent>
}

/**
 * The header row itself — [leading] · whatever is `children` (the title block) · ✕. Used directly by Dialog (whose own DialogTitle/Description are the
 * children); everything else uses BottomSheetHeader below.
 * `padded` = the header brings its own paddings (panels, menus); false = it sits inside a padded container (dialogs).
 * `pinned` = stays at the top while the sheet scrolls.
 */
export function BottomSheetHeaderFrame({ leading, eyebrow, below, tabs, children, padded = true, pinned, bordered = true, flush, closeButton = true, className, contentClassName }: {
  leading?: ReactNode; eyebrow?: ReactNode; below?: ReactNode; tabs?: ReactNode; children: ReactNode
  padded?: boolean; pinned?: boolean; bordered?: boolean; flush?: boolean; closeButton?: boolean; className?: string
  /** layout of the title block itself (a Dialog caller's own flex-row / gap classes land here) */
  contentClassName?: string
}) {
  return (
    <SheetHeader className={cn("shrink-0 gap-3", padded ? "p-4 pb-3 sm:p-6 sm:pb-3" : "px-0 py-3", bordered && "border-b", (flush || tabs) && "pb-0 sm:pb-0", pinned && "sticky top-0 z-10 bg-popover", className)}>
      {eyebrow}
      <div className="flex items-center gap-3">
        {leading}
        <div className={cn("flex min-w-0 flex-1 flex-col gap-0.5", contentClassName)}>{children}</div>
        {closeButton && <SheetClose render={<Button variant="ghost" size="icon-s" className="-mt-1 -mr-2 shrink-0 self-start text-muted-foreground" aria-label="ปิด" />}><XIcon /></SheetClose>}
      </div>
      {below}
      {tabs && <div className="-mx-4 sm:-mx-6">{tabs}</div>}
    </SheetHeader>
  )
}

export function BottomSheetHeader({ leading, title, info, badges, description, descriptionClassName, eyebrow, children, tabs, wrapTitle, bordered = true, flush, padded, pinned, closeButton, className }: {
  leading?: ReactNode; title: ReactNode
  /** ⓘ right after the title */
  info?: ReactNode
  /** pills right after the title (status …) */
  badges?: ReactNode
  /** the quiet line under the title */
  description?: ReactNode; descriptionClassName?: string
  /** a row ABOVE the title (chips / number) */
  eyebrow?: ReactNode
  /** under the row (chips, dropdowns …) */
  children?: ReactNode
  /** a tab bar INSIDE the header: touches the divider, spans the full width */
  tabs?: ReactNode
  /** long titles (a question) wrap instead of truncating */
  wrapTitle?: boolean
  bordered?: boolean; flush?: boolean; padded?: boolean; pinned?: boolean; closeButton?: boolean; className?: string
}) {
  return (
    <BottomSheetHeaderFrame leading={leading} eyebrow={eyebrow} below={children} tabs={tabs} bordered={bordered} flush={flush} padded={padded} pinned={pinned} closeButton={closeButton} className={className}>
      <div className="flex items-center gap-2">
        <SheetTitle className={cn("min-w-0 flex-1 text-lg", wrapTitle ? "leading-snug" : "truncate")}>{title}</SheetTitle>
        {info}
        {badges}
      </div>
      {description && <SheetDescription className={descriptionClassName}>{description}</SheetDescription>}
    </BottomSheetHeaderFrame>
  )
}

/** the only scrolling part of a bottom sheet */
export function BottomSheetBody({ children, className, hasFooter }: { children: ReactNode; className?: string; hasFooter?: boolean }) {
  return <div className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-4", hasFooter ? "pb-2" : "pb-6", className)}>{children}</div>
}

/** THE bottom bar (CTAs): divider on top, 16px sides, buttons HUG their content and wrap on a phone. Panels, dialogs, menus all use this one. */
export function BottomSheetFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div data-slot="bottom-sheet-footer" className={cn("mt-auto flex shrink-0 flex-wrap items-center gap-2 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]", className)}>{children}</div>
}
