"use client"

import { listItemClass } from "@/components/app/list-row"
import * as React from "react"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { cn } from "cn"
import { ChevronDownIcon, ChevronRightIcon, CheckIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetTrigger } from "@/components/ui/sheet"
import { BottomSheetBody, BottomSheetContent, BottomSheetHeader } from "@/components/ui/bottom-sheet"
import { useIsPhone } from "@/hooks/use-mobile"
import { useInlineMenus } from "@/components/ui/inline-menu-context"

/**
 * owner 2026-12-17 — EVERY menu with actions is a bottom sheet on a phone (< 640px): one place, so no page decides it by itself.
 * From 640px up it is the normal popup. Phone: dim layer · title · ✕ · 48px rows (whole row = tap area) · a submenu expands in place.
 * Pass `title` to <DropdownMenuContent> to name the sheet (default: "เลือกการทำงาน").
 */
const PhoneCtx = React.createContext<{ phone: boolean; close: () => void }>({ phone: false, close: () => {} })
const usePhoneMenu = () => React.useContext(PhoneCtx)

// a row of the phone sheet — height comes from the shared list ladder (components/app/list-row.tsx: s 48 · m 56 · l 72 · xl 88); hairline under it (a Button carries `border border-transparent`, set per side)
const SHEET_ROW = cn(listItemClass(), "[&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*=text-])]:text-muted-foreground")

function DropdownMenu({ open, defaultOpen, onOpenChange, ...props }: MenuPrimitive.Root.Props) {
  const phone = useIsPhone()
  const inl = useInlineMenus()
  const [inner, setInner] = React.useState(!!defaultOpen)
  const set = (o: boolean, ev?: unknown) => { setInner(o); (onOpenChange as ((o: boolean, ev?: unknown) => void) | undefined)?.(o, ev) }
  // inside the page's options sheet the menu's items are listed right there (no trigger, no second sheet)
  if (phone && inl.inline) return <PhoneCtx.Provider value={{ phone: true, close: inl.close }}>{props.children as React.ReactNode}</PhoneCtx.Provider>
  if (phone) {
    return (
      <PhoneCtx.Provider value={{ phone: true, close: () => set(false) }}>
        <Sheet open={open ?? inner} onOpenChange={(o) => set(o)}>{props.children}</Sheet>
      </PhoneCtx.Provider>
    )
  }
  return <MenuPrimitive.Root data-slot="dropdown-menu" open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange} {...props} />
}

function DropdownMenuPortal({ ...props }: MenuPrimitive.Portal.Props) {
  return <MenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  const inl = useInlineMenus()
  const phone = usePhoneMenu().phone
  if (phone && inl.inline) return null
  if (phone) return <SheetTrigger {...(props as React.ComponentProps<typeof SheetTrigger>)} />
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  className,
  title = "เลือกการทำงาน",
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  > & { /** the sheet's title on a phone */ title?: React.ReactNode }) {
  const inl = useInlineMenus()
  const phone = usePhoneMenu().phone
  if (phone && inl.inline) {
    return (
      <div className="flex flex-col">
        <p className="pt-4 pb-1 text-sm text-muted-foreground">{title}</p>
        {props.children as React.ReactNode}
      </div>
    )
  }
  if (phone) {
    return (
      <BottomSheetContent className="max-h-[85svh]">
        <BottomSheetHeader title={title} bordered={false} />
        <BottomSheetBody>{props.children as React.ReactNode}</BottomSheetBody>
      </BottomSheetContent>
    )
  }
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="isolate z-50 outline-none"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn("z-50 max-h-(--available-height) w-(--anchor-width) min-w-48 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-3xl bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/5 duration-100 outline-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:overflow-hidden data-closed:fade-out-0 data-closed:zoom-out-95", className )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
  if (usePhoneMenu().phone) return <div role="group" data-slot="dropdown-menu-group">{props.children as React.ReactNode}</div>
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: MenuPrimitive.GroupLabel.Props & {
  inset?: boolean
}) {
  if (usePhoneMenu().phone) return <div data-slot="dropdown-menu-label" className={cn("flex items-center gap-1.5 pt-4 pb-1 text-sm text-muted-foreground first:pt-0", className as string)}>{props.children as React.ReactNode}</div>
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "px-3 py-2.5 text-xs text-muted-foreground data-inset:pl-9.5",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean
  variant?: "default" | "destructive"
}) {
  const menu = usePhoneMenu()
  if (menu.phone) {
    const { onClick, closeOnClick, render, disabled, title, children } = props as { onClick?: (e: React.MouseEvent) => void; closeOnClick?: boolean; render?: React.ReactElement; disabled?: boolean; title?: string; children?: React.ReactNode }
    return (
      <Button variant="ghost" size="inline" type="button" role="menuitem" nativeButton={!render} render={render} disabled={disabled} title={title}
        className={cn(SHEET_ROW, "text-left [&_span]:text-left", /* owner 2026-12-21: a two-line row (title + hint) stays 72px (a one-off, not on the ladder: l/xl removed 2026-12-23), hint a step lighter — 48px squeezed it */ "has-[span.text-xs]:h-18 [&_span.text-xs]:text-muted-foreground/80 [&_span.flex-col]:gap-0.5", variant === "destructive" && "text-destructive hover:text-destructive [&_svg:not([class*=text-])]:text-destructive!", className as string)}
        onClick={(e) => { onClick?.(e); if (closeOnClick !== false) menu.close() }}>{children}</Button>
    )
  }
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "group/dropdown-menu-item relative flex cursor-default items-center gap-2.5 rounded-2xl px-3 py-2 text-sm font-medium outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-9.5 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive",
        className
      )}
      {...props}
    />
  )
}

// phone: a submenu is not a second sheet — its trigger expands the rows in place
const SubCtx = React.createContext<{ open: boolean; toggle: () => void }>({ open: false, toggle: () => {} })

function DropdownMenuSub({ ...props }: MenuPrimitive.SubmenuRoot.Props) {
  const [open, setOpen] = React.useState(false)
  if (usePhoneMenu().phone) return <SubCtx.Provider value={{ open, toggle: () => setOpen((o) => !o) }}>{props.children as React.ReactNode}</SubCtx.Provider>
  return <MenuPrimitive.SubmenuRoot data-slot="dropdown-menu-sub" {...props} />
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & {
  inset?: boolean
}) {
  const sub = React.useContext(SubCtx)
  if (usePhoneMenu().phone) {
    return (
      <Button variant="ghost" size="inline" type="button" role="menuitem" aria-expanded={sub.open} disabled={props.disabled} className={cn(SHEET_ROW, className as string)} onClick={sub.toggle}>
        {children}
        <ChevronDownIcon className={cn("ml-auto transition-transform", sub.open && "rotate-180")} />
      </Button>
    )
  }
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        "flex cursor-default items-center gap-2 rounded-2xl px-3 py-2 text-sm font-medium outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-9.5 data-popup-open:bg-accent data-popup-open:text-accent-foreground data-open:bg-accent data-open:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto" />
    </MenuPrimitive.SubmenuTrigger>
  )
}

function DropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "right",
  sideOffset = 0,
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuContent>) {
  const sub = React.useContext(SubCtx)
  if (usePhoneMenu().phone) return sub.open ? <div data-slot="dropdown-menu-sub-content" className="ml-4 flex flex-col border-l pl-2">{props.children as React.ReactNode}</div> : null
  return (
    <DropdownMenuContent
      data-slot="dropdown-menu-sub-content"
      className={cn("w-auto min-w-36 rounded-3xl bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/5 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95", className )}
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      {...props}
    />
  )
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  inset,
  ...props
}: MenuPrimitive.CheckboxItem.Props & {
  inset?: boolean
}) {
  const menu = usePhoneMenu()
  if (menu.phone) {
    const { onCheckedChange, closeOnClick, disabled } = props as { onCheckedChange?: (c: boolean, ev?: unknown) => void; closeOnClick?: boolean; disabled?: boolean }
    return (
      <Button variant="ghost" size="inline" type="button" role="menuitemcheckbox" aria-checked={!!checked} disabled={disabled} className={cn(SHEET_ROW, "justify-between", className as string)}
        onClick={() => { onCheckedChange?.(!checked); if (closeOnClick) menu.close() }}>
        <span className="flex min-w-0 items-center gap-3">{children}</span>
        <CheckIcon className={cn("size-5", !checked && "invisible")} />
      </Button>
    )
  }
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      data-inset={inset}
      className={cn(
        "relative flex cursor-default items-center gap-2.5 rounded-2xl py-2 pr-8 pl-3 text-sm font-medium outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-9.5 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      checked={checked}
      {...props}
    >
      <span
        className="pointer-events-none absolute right-2 flex items-center justify-center"
        data-slot="dropdown-menu-checkbox-item-indicator"
      >
        <MenuPrimitive.CheckboxItemIndicator>
          <CheckIcon
          />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  )
}

const RadioCtx = React.createContext<{ value?: unknown; onValueChange?: (v: unknown) => void }>({})

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  if (usePhoneMenu().phone) return <RadioCtx.Provider value={{ value: props.value, onValueChange: props.onValueChange as ((v: unknown) => void) | undefined }}><div role="radiogroup" data-slot="dropdown-menu-radio-group">{props.children as React.ReactNode}</div></RadioCtx.Provider>
  return (
    <MenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  )
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean
}) {
  const radio = React.useContext(RadioCtx)
  const menu = usePhoneMenu()
  if (menu.phone) {
    const { value, closeOnClick, disabled } = props as { value?: unknown; closeOnClick?: boolean; disabled?: boolean }
    const on = radio.value === value
    return (
      <Button variant="ghost" size="inline" type="button" role="menuitemradio" aria-checked={on} disabled={disabled} className={cn(SHEET_ROW, "justify-between", on && "font-medium", className as string)}
        onClick={() => { radio.onValueChange?.(value); if (closeOnClick) menu.close() }}>
        <span className="flex min-w-0 items-center gap-3">{children}</span>
        <CheckIcon className={cn("size-5", !on && "invisible")} />
      </Button>
    )
  }
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "relative flex cursor-default items-center gap-2.5 rounded-2xl py-2 pr-8 pl-3 text-sm font-medium outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-9.5 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <span
        className="pointer-events-none absolute right-2 flex items-center justify-center"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator>
          <CheckIcon
          />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  if (usePhoneMenu().phone) return <div role="separator" data-slot="dropdown-menu-separator" className="hidden" />
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("-mx-1.5 my-1.5 h-px bg-border/50", className)}
      {...props}
    />
  )
}

function DropdownMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-focus/dropdown-menu-item:text-accent-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
}
