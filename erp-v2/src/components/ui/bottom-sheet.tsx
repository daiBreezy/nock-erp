"use client"

import type { ComponentProps, CSSProperties, ReactNode } from "react"
import { XIcon } from "lucide-react"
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

export function BottomSheetContent({ className, children, handleClassName, ...props }: Omit<ComponentProps<typeof SheetContent>, "side" | "showCloseButton"> & { handleClassName?: string }) {
  return (
    <SheetContent side="bottom" showCloseButton={false} className={cn("max-h-[92dvh] rounded-t-3xl", className)} {...props}>
      {/* the grab handle is a real tap area (a wide 24px strip, tap = close): a 6px bar alone is too thin to hit */}
      <SheetClose render={<button type="button" aria-label="ปิด" className={cn("mx-auto mt-0.5 flex h-6 w-24 shrink-0 items-center justify-center", handleClassName)} />}>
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
        {closeButton && <SheetClose render={<Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 self-start text-muted-foreground" aria-label="ปิด" />}><XIcon /></SheetClose>}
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
  return <div data-slot="bottom-sheet-footer" className={cn("flex shrink-0 flex-wrap items-center gap-2 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]", className)}>{children}</div>
}
