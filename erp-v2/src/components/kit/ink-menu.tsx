"use client"

// Pressing a colour in the side panel (owner 2026-12-24): a list of the app's colours. Press one = the clicked part uses it
// instead; the pencil = change that colour itself, everywhere.
import { useEffect, useRef, useState } from "react"
import { ArrowLeftIcon, ChevronDownIcon, PencilIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { selectTriggerClass } from "@/components/app/native-select"
import { PopupRow } from "@/components/app/list-row"
import { Chip } from "@/components/app/chip"
import { MenuSheet } from "@/components/app/menu-sheet"
import { SearchBox } from "@/components/app/page-layout"
import { ColourPanel } from "@/components/app/theme-settings"
import { colourName, searchColours } from "@/data/design-system"
import { alphaOf, isAbout, swapFor, withAlpha, type ClassSwap } from "@/design/class-swap"
import type { Ink } from "@/design/inspect"
import { cn } from "@/lib/utils"
import { MODE_NAME, type InkEditor } from "./colour-page"
import { useFound } from "./use-found"

/** the unsaved choices of other colours, and how to add one */
export interface Swapper { swaps: ClassSwap[]; add: (s: ClassSwap) => void; /** the component on this page */ page: string }

/** an unlinked colour is not written into a class: the choice goes here instead */
type Own = (token: string, pct: number) => void
export function InkMenu({ token, ink, editor, swapper, own, ownPct = 100, children }: { token: string | null; ink: Ink; editor: InkEditor; swapper: Swapper; own?: Own; ownPct?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const change = (o: boolean) => { setOpen(o); if (o) setEditing(null) }
  return (
    <MenuSheet picker title={editing ? `${colourName(editing)} · ${MODE_NAME[editor.mode]}` : "เลือกสี"} align="end" className="w-80 gap-0 p-0" open={open} onOpenChange={change}
      trigger={(T) => <T render={<Button variant="ghost" size="inline" type="button" aria-label={token ? `เปลี่ยนสี ${colourName(token)}` : "เลือกสี"} className={cn(selectTriggerClass("xs"), "w-full min-w-0 font-normal text-foreground hover:bg-input/50")} />}>{children}<ChevronDownIcon className="text-muted-foreground" /></T>}>
      {editing ? (
        <div className="p-4">
          <div className="flex items-center gap-2 pb-3">
            <Button variant="ghost" size="icon-s" aria-label="กลับไปรายการสี" className="-ml-2" onClick={() => setEditing(null)}><ArrowLeftIcon /></Button>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{colourName(editing)}</p><p className="truncate text-xs text-muted-foreground">{editing} · {MODE_NAME[editor.mode]}</p></div>
            <span className="text-xs">{editor.reading(editing)}</span>
          </div>
          <ColourPanel value={editor.valueOf(editing)} onChange={(hex) => editor.set(editing, hex)} />
          <p className="pt-3 text-xs text-muted-foreground">ทุกที่ที่ใช้สีนี้จะเปลี่ยนตาม</p>
        </div>
      ) : <List token={token} ink={ink} editor={editor} swapper={swapper} own={own} ownPct={ownPct} onEdit={setEditing} />}
    </MenuSheet>
  )
}

function List({ token, ink, editor, swapper, own: setOwn, ownPct, onEdit }: { token: string | null; ink: Ink; editor: InkEditor; swapper: Swapper; own?: Own; ownPct: number; onEdit: (t: string) => void }) {
  const inCode = useFound(setOwn ? undefined : ink.source, swapper.page), found = setOwn ? undefined : inCode
  const [q, setQ] = useState("")
  const groups = searchColours(q, (n) => editor.valueOf(n))
  const current = useRef<HTMLLIElement>(null)
  const src = ink.source
  const swap = src && swapper.swaps.find((s) => isAbout(s, src))
  // how see-through it is now; a mixed colour (color-mix) has no amount of its own to change
  const pct = setOwn ? ownPct : swap ? alphaOf(swap.to) : alphaOf(src?.target ?? null)
  const tokenNow = swap && !setOwn ? swap.token : token
  const canFade = !!tokenNow && (!!setOwn || (!!found && !!src && !src.target?.includes("["))) && groups.some((g) => g.tokens.some((t) => t.name === tokenNow))
  const fade = (n: number) => { if (setOwn) { if (tokenNow) setOwn(tokenNow, n) } else if (found && src && tokenNow) swapper.add(withAlpha(swapFor(found, src, tokenNow), n)) }
  // the popup puts the focus on the search box; the list shows where the current colour is
  useEffect(() => { const t = setTimeout(() => current.current?.scrollIntoView({ block: "center" }), 80); return () => clearTimeout(t) }, [])
  return (
    <>
      <div className="space-y-2 border-b p-4 pb-3">
        <SearchBox block autoFocus value={q} onChange={setQ} placeholder="ค้นหาสี เช่น Secondary" />
        <p className="text-xs text-muted-foreground">{setOwn ? "แยกอยู่ · สีที่กดใช้เฉพาะแถวแบบเดียวกันนี้" : found === null ? "จุดนี้เลือกสีอื่นจากที่นี่ไม่ได้ แต่แก้ค่าสีได้ด้วยดินสอ" : "กดสี = ชิ้นแบบนี้ใช้สีนั้นแทนทุกที่ · ดินสอ = แก้ค่าของสีนั้น"}</p>
      </div>
      {canFade && (
        <div className="border-b px-4 py-2">
          <p className="pb-2 text-xs text-muted-foreground">ความเข้มของสี</p>
          <div className="flex flex-wrap gap-2">{[...new Set([100, 80, 50, 30, 20, 15, 10, 5, pct])].sort((a, b) => b - a).map((n) => <Chip key={n} size="xs" on={n === pct} onClick={() => fade(n)}>{`${n}%`}</Chip>)}</div>
        </div>
      )}
      {/* one height, so the popup stays put while typing */}
      <div className="overscroll-contain h-80 overflow-y-auto p-2">
        {!groups.length && <p className="px-2 py-8 text-center text-sm text-muted-foreground">ไม่พบสีนี้</p>}
        {groups.map((g) => (
          <section key={g.id}>
            <h3 className="px-2 pt-3 pb-1 text-xs text-muted-foreground">{g.title}</h3>
            <ul>
              {g.tokens.map((t) => {
                const on = t.name === token, own = editor.tokenOf(t.name)
                return (
                  <li key={t.name} ref={on ? current : undefined} className="flex items-center gap-1">
                    <PopupRow on={on} aria-pressed={on} disabled={found === null} onClick={() => setOwn ? setOwn(t.name, pct) : found && ink.source && swapper.add(swap ? withAlpha(swapFor(found, ink.source, t.name), pct) : swapFor(found, ink.source, t.name))} className="w-auto min-w-0 flex-1 shrink disabled:opacity-100"
                      thumb={<span className="size-6 rounded-full ring-1 ring-foreground/15" style={{ background: editor.cssOf(t.name) }} />}
                      label={<span className={cn(found === null && !on && "text-muted-foreground")}>{t.label}</span>} sub={<>{t.name}{own && ` · ${editor.valueOf(own).toUpperCase()}`}</>} />
                    {/* a see-through colour has no picker; the place stays so the list keeps its columns */}
                    <span className="size-10 shrink-0">{own && <Button variant="ghost" size="icon-s" aria-label={`แก้สี ${t.label}`} onClick={() => onEdit(own)}><PencilIcon /></Button>}</span>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
