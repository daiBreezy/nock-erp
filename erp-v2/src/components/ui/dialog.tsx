"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { BottomSheetContent, BottomSheetFooter, BottomSheetHeaderFrame } from "@/components/ui/bottom-sheet"
import { useSidePanel } from "@/hooks/use-mobile"
import { XIcon } from "lucide-react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      // owner 2026-11-02: forceRender so a dialog opened over a bottom sheet still dims the layer behind it
      forceRender
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/40 duration-100 supports-backdrop-filter:backdrop-blur-sm data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

const DlgCtx = React.createContext({ sheet: false, close: false })

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  // phones + tablet-portrait: THE bottom sheet (SheetContent, same shell as every panel / menu — owner 2026-12-17); a wide landscape screen keeps the centred popup (owner 2026-11-02)
  const wide = useSidePanel()
  if (!wide) {
    return (
      <DlgCtx.Provider value={{ sheet: true, close: showCloseButton }}>
        <BottomSheetContent handleClassName="-mb-[var(--dlg-gap)]" className={cn("group/dlg [--dlg-gap:1.5rem] gap-[var(--dlg-gap)] overflow-y-auto px-4 pt-0 pb-8 has-[[data-slot=bottom-sheet-footer]]:pb-0", className, "max-w-none sm:max-w-none")} {...props}>
          {children}
          {/* no DialogHeader to carry the ✕ → a floating one */}
          {showCloseButton && (
            <DialogPrimitive.Close data-slot="dialog-close" render={<Button variant="ghost" size="icon" className="absolute top-3 right-3 text-muted-foreground group-has-[[data-slot=sheet-header]]/dlg:hidden" />}>
              <XIcon /><span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          )}
        </BottomSheetContent>
      </DlgCtx.Provider>
    )
  }
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed z-50 grid gap-6 bg-popover text-sm text-popover-foreground shadow-xl outline-none duration-100",
          "top-1/2 left-1/2 w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-4xl p-6 ring-1 ring-foreground/5 sm:max-w-md dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={<Button variant="ghost" className="absolute top-4 right-4 bg-secondary" size="icon-sm" />}
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

/** `leading` = an icon / avatar at the very front, with the title + sub-line stacked together beside it (owner 2026-12-17) */
function DialogHeader({ className, children, leading, ...props }: React.ComponentProps<"div"> & { leading?: React.ReactNode }) {
  const { sheet, close } = React.useContext(DlgCtx)
  // bottom sheet: the header is PINNED (sticky) — only the body scrolls under it; the ✕ is in the header row — same centre line as the title, no background (the panel-header standard)
  if (sheet && close) {
    // a caller's header classes describe ONE row: the line / spacing belong to the whole header (✕ included), the layout to the title block
    const toks = (className ?? "").split(/\s+/).filter(Boolean)
    const outer = (t: string) => /^(border|pb-|pt-|py-|mb-|mt-|bg-)/.test(t)
    const frame = toks.filter(outer).join(" ")
    const inner = toks.filter((t) => !outer(t)).join(" ")
    return (
      <BottomSheetHeaderFrame leading={leading} padded={false} pinned className={cn("-mx-4 px-4 pt-4", frame)} contentClassName={inner} {...props}>{children}</BottomSheetHeaderFrame>
    )
  }
  return (
    <div
      data-slot="dialog-header"
      className={cn(leading ? "flex items-center gap-3" : "flex flex-col gap-1.5", className)}
      {...props}
    >{leading ? <>{leading}<div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div></> : children}</div>
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  const { sheet } = React.useContext(DlgCtx)
  const close = showCloseButton && (
    <DialogPrimitive.Close render={<Button variant="outline" />}>
      Close
    </DialogPrimitive.Close>
  )
  // phone: THE shared bottom bar (ui/bottom-sheet.tsx), pinned to the sheet's bottom edge while the body scrolls, buttons on the right
  if (sheet) {
    return (
      <BottomSheetFooter className={cn("sticky bottom-0 z-10 -mx-4 justify-end [&>:first-child:not(:only-child)]:mr-auto", className)}>
        {children}
        {close}
      </BottomSheetFooter>
    )
  }
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-row flex-wrap items-center justify-end gap-2", className)}
      {...props}
    >
      {children}
      {close}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  const { sheet } = React.useContext(DlgCtx)
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        // a bottom sheet's title is the same size as every other sheet header (BottomSheetHeader → text-lg)
        "font-heading text-base leading-none font-medium", sheet && "text-lg",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
