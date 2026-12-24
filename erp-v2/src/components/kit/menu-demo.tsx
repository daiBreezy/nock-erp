"use client"

// /kit › DropdownMenu (owner 2026-12-24): the same page as NativeSelect — the button in every size, the menu open on a computer and on a phone, the states of a row.
import { ChevronDownIcon, DownloadIcon, PencilIcon, Trash2Icon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, menuItemClass } from "@/components/ui/dropdown-menu"
import { OpenPair, SizeRows } from "./open-demo"
import { StateList, useHeldStates, type StateInfo } from "./state-list"

const ROWS = [{ icon: PencilIcon, label: "แก้ไข" }, { icon: DownloadIcon, label: "ดาวน์โหลด" }, { icon: Trash2Icon, label: "ลบ", destructive: true }]
const STATES: StateInfo[] = [
  { name: "Enabled", when: "ปกติ", from: null, props: {} },
  { name: "Hovered", when: "เมาส์ชี้อยู่ หรือเลื่อนมาด้วยลูกศร", from: "focus", props: { "data-show": "focus" } },
  { name: "Disabled", when: "กดไม่ได้", from: "data-disabled", props: { "data-disabled": "" } },
  { name: "Destructive", when: "คำสั่งลบ", from: "data-[variant=destructive]", props: { "data-variant": "destructive" } },
]

export function MenuDemo() {
  useHeldStates()
  return (
    <section data-kit-box="" className="rounded-card border p-5">
      <SizeRows>
        {(z) => (["outline", "tonal"] as const).map((variant) => (
          <DropdownMenu key={variant}>
            <DropdownMenuTrigger render={<Button variant={variant} size={z} />}>จัดการ <ChevronDownIcon data-icon="inline-end" /></DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem><PencilIcon /> แก้ไข</DropdownMenuItem>
              <DropdownMenuItem><DownloadIcon /> ดาวน์โหลด</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive"><Trash2Icon /> ลบ</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ))}
      </SizeRows>
      <OpenPair slot="dropdown-menu-content" rows={ROWS}>
        <div data-slot="dropdown-menu-item" className={menuItemClass}><PencilIcon /> แก้ไข</div>
        <div data-slot="dropdown-menu-item" className={menuItemClass}><DownloadIcon /> ดาวน์โหลด</div>
        <div className="-mx-1 my-1 h-px bg-border/50" />
        <div data-slot="dropdown-menu-item" data-variant="destructive" className={menuItemClass}><Trash2Icon /> ลบ</div>
      </OpenPair>
      <StateList states={STATES} classes={menuItemClass}>{(props) => <div data-slot="dropdown-menu-item" className={menuItemClass} {...props}>{props["data-variant"] ? <><Trash2Icon /> ลบ</> : <><PencilIcon /> แก้ไข</>}</div>}</StateList>
    </section>
  )
}
