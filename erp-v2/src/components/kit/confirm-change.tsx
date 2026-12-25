"use client"

// The list of saved changes and Confirm Change (owner 2026-12-24): what changes, from what to what, how much of the app it reaches, and a ✕
// to take any one of them back. Nothing is written before the confirm.
import type { ReactNode } from "react"
import { ArrowUpRightIcon, CheckIcon, XIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { colourName, ICON_AXES, ICON_TOKENS, SIZE_TOKENS } from "@/data/design-system"
import type { ClassSwap } from "@/design/class-swap"
import { ROW_KIND_NAME, splitOver } from "@/design/css-tokens"
import { editId, swapId, tryId, type Changes } from "@/design/pending"
import { pxOf, valueIn, type CssTokens, type Mode, type TokenEdit } from "@/design/css-tokens"

const Swatch = ({ value }: { value: string }) => <span className="block h-6 w-12 rounded-lg ring-1 ring-foreground/15 ring-inset" style={{ background: value }} />
const size = (name: string, value: string) => name === "button-weight" ? value : (name === "button-radius" || name === "button-icon-radius") && value === "62.5rem" ? "แคปซูล" : name === "icon-area" && parseFloat(value) === 0 ? "Default" : `${pxOf({ light: { [name]: value } }, name)}px`
/** the token a class like "hover:bg-info-soft/50" paints with */
const tokenIn = (cls: string | null) => cls && (/(?:^|:)(?:text|bg|border|ring)-([a-z-]+)/.exec(cls)?.[1] ?? null)

const iconLabel = (n: string) => n === "icon-material" ? "Source" : n === "icon-font" ? "Style" : n === "icon-fill" ? "Fill" : ICON_AXES.find((a) => a.name === n)!.label
const iconValue = (n: string, v: string) => n === "icon-material" ? (v === "none" ? "Lucide" : "Material") : n === "icon-font" ? v.replace(/"|Material Symbols /g, "") : n === "icon-fill" ? (v === "1" ? "On" : "Off") : v

interface Row { key: string; id: string; name: string; from: ReactNode; to: ReactNode; files?: number }

interface ListProps { changes: Changes; tokens: CssTokens; usage: Record<string, number>; reach: Record<string, number>; saving: boolean; /** where each was changed */ pageName: (id: string) => string; onRemove: (id: string) => void
  /** saved into the list as it is now · save just this one · open the page it was changed on */
  isSaved: (id: string) => boolean; onSaveOne: (id: string) => void; onGo: (id: string) => void }

function ChangeList({ changes: { edits, swaps, tries }, tokens, usage, reach, saving, pageName, onRemove, isSaved, onSaveOne, onGo }: ListProps) {
  const info = (n: string) => SIZE_TOKENS.find((t) => t.name === splitOver(n).token)
  const sizeRow = (e: TokenEdit): Row => ({ key: e.name, id: editId(e), name: splitOver(e.name).kind ? `${info(e.name)!.label} · ${ROW_KIND_NAME[splitOver(e.name).kind!]}` : info(e.name)!.label, from: size(e.name, (tokens.over?.[e.name] ?? tokens.light[splitOver(e.name).token])), to: size(e.name, e.value || tokens.light[splitOver(e.name).token]), files: e.name.startsWith("button-") ? usage.Button : reach[e.name.replace(/-line$/, "")] })
  // looks unlinked for one kind of row: what they were is not kept, only what they become
  const looks = edits.filter((e) => /^(look|ctl)-/.test(e.name))
  const lookRow = (e: TokenEdit): Row => { const [token, kind] = e.name.split("@"); return { key: e.name, id: editId(e), name: `${token.replace(/^(look|ctl)-/, "")} · ${ROW_KIND_NAME[kind as keyof typeof ROW_KIND_NAME]}`, from: tokens.over?.[e.name] ?? "ค่ากลาง", to: e.value || "ค่ากลาง" } }
  const groups: { title: string; rows: Row[] }[] = [
    { title: "Text", rows: edits.filter((e) => e.name.startsWith("type-")).map(sizeRow) },
    { title: "Button", rows: edits.filter((e) => e.name.startsWith("button-")).map(sizeRow) },
    { title: "Select", rows: edits.filter((e) => e.name.startsWith("select-")).map(sizeRow) },
    { title: "List row", rows: edits.filter((e) => e.name.startsWith("row-")).map(sizeRow) },
    { title: "List row · สีและตัวอักษร", rows: looks.map(lookRow) },
    { title: "Icon", rows: [...edits.filter((e) => e.name === "icon-area").map(sizeRow), ...edits.filter((e) => ICON_TOKENS.includes(e.name) && e.name !== "icon-lucide").map((e) => ({ key: e.name, id: editId(e), name: iconLabel(e.name), from: iconValue(e.name, tokens.light[e.name]), to: iconValue(e.name, e.value) }))] },
    { title: "Variant", rows: tries.flatMap((t) => Object.keys(t.to).filter((k) => t.to[k] !== t.props[k]).map((k) => ({ key: `${tryId(t)}-${k}`, id: tryId(t), name: `${t.kind} “${t.label}” · ${t.found!.file.split("/").pop()!.replace(".tsx", "")}`, from: t.props[k], to: t.to[k] }))) },
    { title: "Component", rows: swaps.map((s, i) => ({ key: `swap-${i}`, id: swapId(s), name: s.file.split("/").pop()!.replace(".tsx", ""), from: s.say ? s.say[0] : tokenIn(s.from) ? colourName(tokenIn(s.from)!) : "–", to: s.say ? s.say[1] : colourName(s.token) })) },
  ].filter((g) => g.rows.length)
  // one row a colour, light and dark side by side
  const colours = [...new Set(edits.filter((e) => !info(e.name) && !/^(look|ctl)-/.test(e.name) && !ICON_TOKENS.includes(e.name)).map((e) => e.name))]
  const pair = (name: string, mode: Mode) => {
    const e = edits.find((x) => x.name === name && x.mode === mode)
    return e ? <span className="flex items-center gap-1.5"><Swatch value={valueIn(tokens, name, mode)} /><span aria-hidden className="text-muted-foreground">→</span><Swatch value={e.value} /></span> : <span />
  }
  const remove = (id: string, name: string) => <Button variant="ghost" size="icon-xs" aria-label={`ยกเลิก ${name}`} onClick={() => onRemove(id)} disabled={saving}><XIcon /></Button>
  // each row (owner 2026-12-25): a tick = saved (press to save just this one), and a jump to the page it was changed on
  const actions = (id: string, name: string) => <>
    <Button variant={isSaved(id) ? "ghost" : "outline"} size="icon-xs" aria-label={isSaved(id) ? `Save แล้ว ${name}` : `Save ${name}`} title={isSaved(id) ? "Save แล้ว" : "Save"} aria-pressed={isSaved(id)} onClick={() => { if (!isSaved(id)) onSaveOne(id) }} disabled={saving} className={isSaved(id) ? "text-success" : "text-muted-foreground"}><CheckIcon /></Button>
    <Button variant="ghost" size="icon-xs" aria-label={`ไปหน้า ${pageName(id)}`} title={`ไปหน้า ${pageName(id)}`} onClick={() => onGo(id)} disabled={saving} className="text-muted-foreground"><ArrowUpRightIcon /></Button>
  </>
  const what = (id: string, name: string) => <span className="min-w-0"><span className="block truncate">{name}</span><span className="block truncate text-xs text-muted-foreground">{pageName(id)}</span></span>
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <section key={g.title}>
          <h4 className="text-sm font-semibold">{g.title}</h4>
          <ul className="divide-y">
            {g.rows.map((r) => (
              <li key={r.key} className="grid min-h-12 grid-cols-[minmax(0,1fr)_7rem_1rem_7rem_4rem_2rem_2rem_2rem] items-center gap-x-2 py-1.5 text-sm">
                {what(r.id, r.name)}<span className="text-muted-foreground tabular-nums">{r.from}</span><span aria-hidden className="text-muted-foreground">→</span><span className="font-medium tabular-nums">{r.to}</span>
                <span className="text-right text-xs text-muted-foreground tabular-nums">{r.files === undefined ? "" : `${r.files} ไฟล์`}</span>{actions(r.id, r.name)}{remove(r.id, r.name)}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {colours.length > 0 && (
        <section>
          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_4rem_2rem_2rem_2rem] items-center gap-x-2 text-xs text-muted-foreground"><h4 className="text-sm font-semibold text-foreground">Color</h4><span>สว่าง</span><span>มืด</span></div>
          <ul className="divide-y">
            {colours.map((n) => (
              <li key={n} className="grid min-h-12 grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_4rem_2rem_2rem_2rem] items-center gap-x-2 py-1.5 text-sm">
                {what(`t:${n}`, colourName(n))}{pair(n, "light")}{pair(n, "dark")}
                <span className="text-right text-xs text-muted-foreground tabular-nums">{reach[n] === undefined ? "" : `${reach[n]} ไฟล์`}</span>{actions(`t:${n}`, colourName(n))}{remove(`t:${n}`, colourName(n))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export function ConfirmChange({ open, onClose, onConfirm, onSaveAll, saved, unsaved, ...list }: Omit<ListProps, "changes"> & { open: boolean; onClose: () => void; onConfirm: () => void; /** save what every page still holds, from whichever page you are on */ onSaveAll: () => void; saved: Changes; unsaved: Changes }) {
  const has = (c: Changes) => c.edits.length + c.swaps.length + c.tries.length > 0
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !list.saving && onClose()}>
      <DialogContent className="lg:max-w-2xl">
        <DialogHeader>
          <DialogTitle>รายการที่แก้</DialogTitle>
          <DialogDescription>กด Confirm Change แล้วรายการที่ Save ไว้จะเปลี่ยนทั้ง ERP V2</DialogDescription>
        </DialogHeader>
        <div className="max-h-96 space-y-6 overflow-y-auto">
          {has(saved) && <ChangeList changes={saved} {...list} />}
          {has(unsaved) && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-warning">ยังไม่ Save (ไม่ถูกเขียนลงโค้ด)</h3>
              <ChangeList changes={unsaved} {...list} />
            </section>
          )}
          {!has(saved) && !has(unsaved) && <p className="text-sm text-muted-foreground">ไม่มีรายการที่แก้</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={list.saving}>ปิด</Button>
          {has(unsaved) && <Button variant="outline" onClick={onSaveAll} disabled={list.saving}>Save ทั้งหมด</Button>}
          <Button onClick={onConfirm} disabled={list.saving || !has(saved)}>Confirm Change</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
