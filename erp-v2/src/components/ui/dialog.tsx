"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { BottomSheetContent, BottomSheetFooter, BottomSheetHeaderFrame } from "@/components/ui/bottom-sheet"
import { useSidePanel } from "@/hooks/use-mobile"
import { XIcon } from "@/components/icons"

/**
 * owner 2026-12-23: a dialog written as `{x && <Dialog open …>}` is MOUNTED already open and UNMOUNTED the moment it closes — Base UI then plays neither
 * animation, the sheet just pops in and vanishes (83 dialogs in the app are written that way). So, once, here:
 *  · open on the very first render → held closed for two frames, then opened → the slide-up
 *  · the dialog asks to close (✕ · Esc · outside · handle · a Cancel button that calls onOpenChange) → it closes first, and the caller is told only after the slide-down
 * (a caller that unmounts it some other way, e.g. `setX(null)` right after Save, still cuts the close short.)
 */
export function useDialogMotion<E>(open: boolean | undefined, onOpenChange?: (open: boolean, event: E) => void) {
  const wide = useSidePanel()
  const [armed, setArmed] = React.useState(open !== true)
  const [closing, setClosing] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => {
    if (armed) return
    let id2 = 0
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => setArmed(true)) })
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2) }
  }, [armed])
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const change = (o: boolean, event: E) => {
    if (!o && open === true && onOpenChange && !closing) {
      setClosing(true)
      timer.current = setTimeout(() => { setClosing(false); onOpenChange(false, event) }, wide ? 120 : 300)
      return
    }
    onOpenChange?.(o, event)
  }
  return { open: armed ? (open === true ? !closing : open) : false, onOpenChange: onOpenChange ? change : undefined }
}

function Dialog({ open, onOpenChange, ...props }: DialogPrimitive.Root.Props) {
  const m = useDialogMotion(open, onOpenChange)
  return <DialogPrimitive.Root data-slot="dialog" open={m.open} onOpenChange={m.onOpenChange} {...props} />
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

/** the bottom sheet owns its own 16px side padding (its header and footer pull back with -mx-4): a caller's bare `p-0` (written for the centred popup) would push them 16px past the screen edge → dropped here; `lg:p-0` and friends are kept */
const sheetClass = (c: unknown) => (typeof c === "string" ? c.split(/\s+/).filter((t) => t && t !== "p-0").join(" ") : c) as string | undefined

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
        <BottomSheetContent handleClassName="-mb-[var(--dlg-gap)]" className={cn("group/dlg [--dlg-gap:1.5rem] gap-[var(--dlg-gap)] overflow-y-auto px-4 pt-0 pb-8 has-[[data-slot=bottom-sheet-footer]]:pb-0", sheetClass(className), "max-w-none sm:max-w-none")} {...props}>
          {children}
          {/* no DialogHeader to carry the ✕ → a floating one */}
          {showCloseButton && (
            <DialogPrimitive.Close data-slot="dialog-close" render={<Button variant="ghost" size="icon-s" className="absolute top-3 right-3 text-muted-foreground group-has-[[data-slot=sheet-header]]/dlg:hidden" />}>
              <XIcon /><span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          )}
        </BottomSheetContent>
      </DlgCtx.Provider>
    )
  }
  return (
    <DlgCtx.Provider value={{ sheet: false, close: showCloseButton }}>
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed z-50 grid gap-0 bg-popover text-sm text-popover-foreground shadow-xl outline-none duration-100",
          // Header · Body · CTA bar (owner 2026-12-23): no outer padding — header / body / footer each own theirs; footer has a divider
          "has-[[data-slot=sheet-header]]:[&>[data-slot=dialog-close]]:hidden [&>*]:px-6 [&>:not([data-slot=dialog-header],[data-slot=dialog-footer],[data-slot=dialog-close])]:py-4",
          "top-1/2 left-1/2 w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-dialog p-0 ring-1 ring-foreground/5 sm:max-w-md dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={<Button variant="ghost" className="absolute top-4 right-4 bg-secondary" size="icon-s" />}
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
    </DlgCtx.Provider>
  )
}

/** `leading` = an icon / avatar at the very front, with the title + sub-line stacked together beside it (owner 2026-12-17) */
function DialogHeader({ className, children, leading, ...props }: React.ComponentProps<"div"> & { leading?: React.ReactNode }) {
  const { sheet, close } = React.useContext(DlgCtx)
  // THE panel header (BottomSheetHeaderFrame) in the bottom sheet AND the centred popup (owner 2026-12-23: "the same header, just no grab bar"):
  // pinned, ✕ in the header row on the title's centre line, divider under it; only the sheet's handle is missing in the popup.
  // a caller's header classes describe ONE row: the line / spacing belong to the whole header (✕ included), the layout to the title block
  const toks = (className ?? "").split(/\s+/).filter((t) => t && !/^p[xlr]-/.test(t)) // the header owns its side padding (a caller's px-5 was written for the old popup)
  const outer = (t: string) => /^(border|pb-|pt-|py-|mb-|mt-|bg-)/.test(t)
  const frame = toks.filter(outer).join(" ")
  const inner = toks.filter((t) => !outer(t)).join(" ")
  if (close) {
    return (
      <BottomSheetHeaderFrame leading={leading} padded={false} pinned className={cn(sheet ? "-mx-4 px-4 pt-4" : "rounded-t-[inherit] pt-4", frame)} contentClassName={inner} {...props}>{children}</BottomSheetHeaderFrame>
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
      <BottomSheetFooter className={cn("sticky bottom-0 z-10 -mx-4 justify-end [&>:first-child:not(:only-child)]:mr-auto", className?.split(/\s+/).filter((t) => t && !/^p[xlr]-/.test(t)).join(" "))}>
        {children}
        {close}
      </BottomSheetFooter>
    )
  }
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-row flex-wrap items-center justify-end gap-2 border-t py-4", className)}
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
        "font-heading text-lg leading-none font-medium",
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
