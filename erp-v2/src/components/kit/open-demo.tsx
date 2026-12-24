"use client"

// /kit: the two parts DropdownMenu and NativeSelect share (owner 2026-12-24: both pages read the same) — the sizes of what you press, then what opens.
import type { ComponentType, ReactNode } from "react"
import { ListItemContent, listItemClass, POPUP_BOX, ROW_ON } from "@/components/app/list-row"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type DemoSize = "xs" | "s" | "m"

export function SizeRows({ children }: { children: (size: DemoSize) => ReactNode }) {
  return (
    <div className="space-y-3">
      {(["xs", "s", "m"] as const).map((z) => (
        <div key={z} className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2">
          <span className="text-xs text-muted-foreground">{z}</span>
          <div className="flex flex-wrap items-center gap-3">{children(z)}</div>
        </div>
      ))}
    </div>
  )
}

export interface DemoRow { label: string; icon?: ComponentType<{ className?: string }>; destructive?: boolean; on?: boolean }

const Name = ({ title, row }: { title: string; row: string }) => <p className="text-sm font-medium">{title} <span className="text-xs font-normal text-muted-foreground">{row}</span></p>

/** what it looks like open, held still: `children` = the popup's rows on a computer, `rows` = the same rows in the phone sheet */
export function OpenPair({ slot, rows, children }: { slot: string; rows: DemoRow[]; children: ReactNode }) {
  return (
    <div className="mt-5 flex flex-wrap items-start gap-x-10 gap-y-6 border-t pt-4">
      <div className="space-y-3">
        <Name title="เปิดบนคอม" row="List row xs" />
        <div data-slot={slot} className={cn(POPUP_BOX, "w-max min-w-40")}>{children}</div>
      </div>
      <div className="w-72 max-w-full space-y-3">
        <Name title="เปิดบนมือถือ" row="List row s" />
        <div>
          {rows.map((r) => (
            <Button key={r.label} variant="ghost" size="inline" type="button" className={cn(listItemClass(), r.destructive && "text-destructive hover:text-destructive", r.on && ROW_ON)}><ListItemContent {...r} /></Button>
          ))}
        </div>
      </div>
    </div>
  )
}
