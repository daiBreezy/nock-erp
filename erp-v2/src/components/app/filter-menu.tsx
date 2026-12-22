"use client"

// Design System › FilterMenu (teaching menu tidy-up, 2026-11-13): every list page used to show 3–5 loose dropdowns.
// Now they live behind ONE button — "ตัวกรอง" with the number picked — so the bar reads: search · period · view · filters · columns · branch.
import { useState } from "react"
import { ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react"
import { SearchBox } from "@/components/app/page-layout"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { NativeSelect, type Option } from "@/components/app/native-select"
import { MenuSheet } from "@/components/app/menu-sheet"
import { useMergedIntoSheet } from "@/components/app/phone-more"
import { cn } from "@/lib/utils"

export interface FilterField {
  id: string
  /** small label above the select, e.g. "วิชา" */
  label: string
  value: string
  onChange: (v: string) => void
  options: Option[]
  /** what "no filter" says, e.g. "ทุกวิชา" */
  placeholder: string
  /** leave the field out (e.g. a teacher filter for someone who only sees their own sessions) */
  hidden?: boolean
  /** a long list (schools…): the dropdown has a search box (owner 2026-11-23) */
  searchable?: boolean
}

/** a dropdown with a search box on top — for lists too long to scroll (schools) */
function SearchSelect({ f }: { f: FilterField }) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const shown = f.options.filter((o) => !q || o.label.toLowerCase().includes(q.toLowerCase()))
  const current = f.options.find((o) => o.value === f.value)
  const pick = (v: string) => { f.onChange(v); setOpen(false); setQ("") }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" type="button" aria-label={f.label} className="h-9 w-full justify-between gap-1.5 rounded-3xl border-transparent bg-input/50 px-3 text-sm font-normal max-sm:h-11" />}>
        <span className={cn("min-w-0 truncate", !current && "text-muted-foreground")}>{current?.label ?? f.placeholder}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-2 p-2">
        <SearchBox block autoFocus value={q} onChange={setQ} placeholder="ค้นหา" />
        <ul className="max-h-60 overflow-y-auto" role="listbox">
          <li><Button variant="ghost" size="inline" type="button" className={cn("w-full justify-start rounded-lg px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted", !f.value && "font-medium text-foreground")} onClick={() => pick("")}>{f.placeholder}</Button></li>
          {shown.map((o) => (
            <li key={o.value}><Button variant="ghost" size="inline" type="button" role="option" aria-selected={o.value === f.value} className={cn("w-full justify-start rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted", o.value === f.value && "bg-primary/10 font-medium text-primary")} onClick={() => pick(o.value)}><span className="truncate">{o.label}</span></Button></li>
          ))}
          {shown.length === 0 && <li className="px-2 py-3 text-center text-xs text-muted-foreground">ไม่พบ</li>}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

export interface FilterCheck { key: string; label: string; on: boolean; count?: number; onChange: (v: boolean) => void }

type FilterBodyProps = { fields: FilterField[]; checks?: FilterCheck[]; extra?: React.ReactNode; lead?: React.ReactNode }

/** how many filters are on (selects with a value + ticked "show also" boxes) — the badge on a button that opens them */
export function filterCount({ fields, checks }: Pick<FilterBodyProps, "fields" | "checks">) {
  return fields.filter((f) => !f.hidden && f.value !== "").length + (checks ?? []).filter((c) => c.on).length
}

/** the filter controls on their own (no button, no sheet) — so a page can put them inside a menu it already has (owner 2026-12-22: calendar phone Nav = ONE ⋯ button) */
export function FilterBody({ fields, checks, extra, lead }: FilterBodyProps) {
  const list = fields.filter((f) => !f.hidden)
  const active = list.filter((f) => f.value !== "")
  const checked = (checks ?? []).filter((c) => c.on)
  return (
    <>
        {lead && <div className="grid gap-3 border-b pb-3">{lead}</div>}
        {list.map((f) => (
          <label key={f.id} className="grid gap-1">
            <span className="text-xs text-muted-foreground max-sm:text-sm">{f.label}</span>
            {f.searchable ? <SearchSelect f={f} /> : <NativeSelect className="h-9 w-full max-sm:h-11" value={f.value} onChange={(e) => f.onChange(e.target.value)} placeholder={f.placeholder} options={f.options} aria-label={f.label} />}
          </label>
        ))}
        {checks && checks.length > 0 && (
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground max-sm:text-sm">แสดง</span>
            {checks.map((c) => (
              <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-xl px-1 py-1 text-sm hover:bg-muted max-sm:min-h-12 max-sm:gap-3.5 max-sm:rounded-none max-sm:px-3.5 max-sm:py-0 max-sm:text-base">
                <Checkbox checked={c.on} onCheckedChange={(v) => c.onChange(!!v)} />
                {c.label}
                {c.count !== undefined && <span className="ml-auto rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{c.count}</span>}
              </label>
            ))}
          </div>
        )}
        {extra && <div className="flex flex-wrap gap-2">{extra}</div>}
        {(active.length > 0 || checked.length > 0) && (
          <Button variant="ghost" size="sm" type="button" className="justify-self-start text-muted-foreground" onClick={() => { active.forEach((f) => f.onChange("")); checked.forEach((c) => c.onChange(false)) }}>
            ล้างตัวกรอง
          </Button>
        )}
    </>
  )
}

export function FilterMenu({ fields, checks, extra, lead }: {
  fields: FilterField[]
  /** "show also …" tick boxes (e.g. closed / archived leads) — listed under the selects, under a "แสดง" heading */
  checks?: FilterCheck[]
  /** toggles that belong with the filters (e.g. a ShowChip) */
  extra?: React.ReactNode
  /** view options (not filters) — on top of the menu, split from the filters by a divider */
  lead?: React.ReactNode
}) {
  const list = fields.filter((f) => !f.hidden)
  const active = list.filter((f) => f.value !== "")
  const checked = (checks ?? []).filter((c) => c.on)
  const activeCount = active.length + checked.length
  // owner 2026-12-23: on a phone, inside a ListPage, the filters live in the page's ONE ⋯ sheet (header) — no button of their own here
  const sheet = useMergedIntoSheet(activeCount)
  if (!list.length && !extra && !lead && !checks?.length) return null
  if (sheet.merged) return sheet.put(<div className="grid gap-3 pt-2"><FilterBody fields={fields} checks={checks} extra={extra} lead={lead} /></div>)
  return (
    <MenuSheet title="ตัวกรอง" align="end" className="w-72 gap-3 p-3" bodyClassName="gap-3"
      trigger={(T) => (
        <T render={
          <Button variant="outline" type="button" aria-label="ตัวกรอง"
            className={cn("relative h-9 shrink-0 gap-1.5 rounded-3xl px-3 text-sm max-sm:size-10 max-sm:px-0 max-sm:after:absolute max-sm:after:-inset-1 max-sm:after:content-['']", activeCount > 0 && "border-primary bg-primary/10 font-medium text-primary hover:bg-primary/15")} />
        }>
          <SlidersHorizontalIcon className="size-4" />
          <span className="max-sm:hidden">ตัวกรอง</span>
          {activeCount > 0 && <span className="max-sm:absolute max-sm:-top-1 max-sm:-right-1 rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground tabular-nums">{activeCount}</span>}
        </T>
      )}>
        <FilterBody fields={fields} checks={checks} extra={extra} lead={lead} />
    </MenuSheet>
  )
}
