"use client"

import { useState } from "react"
import { ExternalLinkIcon, GripVerticalIcon, PlusIcon, TrashIcon } from "@/components/icons"
import { NativeSelect } from "@/components/app/native-select"
import { PreviewLayout } from "@/components/forms/preview-layout"
import { cn } from "@/lib/utils"
import { EllipsisIcon, EyeIcon, PencilIcon } from "@/components/icons"
import { Pill } from "@/components/app/badges"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MathGate } from "@/components/app/math-gate"
import { SaveRow, useBranchDraft } from "@/components/settings/common"
import { formEnabled, sourceUsage, STANDARD_SOURCES, usedCount } from "@/domain/rules/forms"
import type { Branch, FormLang } from "@/domain/types"
import { tx, nm } from "@/lib/i18n"
import { useStore } from "@/store/store"

/** Base form templates (owner 2026-12-08). Each branch picks which ones it uses; the "how did you hear about us" list is the branch's own. */
export const FORM_TEMPLATES: { key: string; name: string; short: string; preview: string; asksSource: boolean }[] = [
  { key: "test", name: "Test", short: "นัดสอบวัดระดับ", preview: "test", asksSource: true },
  { key: "trial", name: "Trial", short: "นัดทดลองเรียน", preview: "trial", asksSource: true },
  { key: "enroll", name: "Enroll", short: "เลือกคลาส + วันเริ่มเรียน", preview: "enroll&invoice=0", asksSource: true },
  { key: "exit", name: "Quit", short: "เมื่อนักเรียนจะออก", preview: "", asksSource: false },
  { key: "survey", name: "NPS", short: "ความพึงพอใจประจำปี", preview: "", asksSource: false },
]

const isFormOn = formEnabled

function previewUrl(f: (typeof FORM_TEMPLATES)[number], b: Branch, lang: FormLang) {
  const q = `lang=${lang}&branchName=${encodeURIComponent(b.name)}${b.sourceOptions?.length ? `&sources=${encodeURIComponent(b.sourceOptions.join("|"))}` : ""}`
  if (f.key === "exit") return `/liff/exit?preview=1&lang=${lang}`
  if (f.key === "survey") return `/liff/survey?preview=1&lang=${lang}`
  return `/liff/form?preview=${f.preview}&brand=${b.brand}&${q}`
}

export function FormsTab({ branch }: { branch: Branch }) {
  const { b, setB, dirty, reset, save } = useBranchDraft(branch, ["enabledForms", "sourceOptions"])
  const [key, setKey] = useState(FORM_TEMPLATES[0].key)
  const [lang, setLang] = useState<FormLang>("th")
  const [reload, setReload] = useState(0)
  const f = FORM_TEMPLATES.find((x) => x.key === key)!
  const toggle = (k: string, on: boolean) => {
    const cur = b.enabledForms ?? FORM_TEMPLATES.map((x) => x.key)
    setB({ ...b, enabledForms: on ? [...cur, k] : cur.filter((x) => x !== k) })
  }
  const url = previewUrl(f, b, lang)
  return (
    <PreviewLayout onRestart={() => setReload((n) => n + 1)}
      picker={<h2 className="mr-auto text-sm font-semibold">{tx("ตัวอย่างฟอร์ม")} · {nm(f.name)}</h2>}
      controls={<>
        <NativeSelect className="w-20" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as FormLang)} options={[{ value: "th", label: "TH" }, { value: "en", label: "EN" }, { value: "ja", label: "JP" }]} />
        <Button size="icon-s" variant="ghost" aria-label={tx("เปิดตัวอย่าง")} nativeButton={false} render={<a href={url} target="_blank" rel="noreferrer" />}><ExternalLinkIcon /></Button>
      </>}
      panel={{
        title: <div className="min-w-0"><h2 className="text-base font-semibold">{tx("ตั้งค่าฟอร์มของสาขา")}</h2><p className="truncate text-xs text-muted-foreground">{nm(branch.name)}</p></div>,
        footer: <SaveRow dirty={dirty} onSave={() => save()} onReset={reset} />,
      }}
      phone={<iframe key={`${url}-${reload}`} src={url} title={nm(f.name)} className="h-full w-full rounded-[1.9rem] bg-white" />}
      info={<>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{tx("เทมเพลตฟอร์ม")}</h2>
          <p className="text-xs text-muted-foreground">{tx("ฟอร์มพื้นฐานของระบบ — เลือกว่าสาขานี้ใช้ฟอร์มไหน (ปิดแล้วจะไม่ส่งฟอร์มนั้นให้ผู้ปกครองของสาขานี้)")}</p>
          <ul className="space-y-0.5">
            {FORM_TEMPLATES.map((x) => (
              <li key={x.key} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors", key === x.key ? "bg-primary-soft" : "hover:bg-muted/50")}>
                <Button type="button" variant="ghost" size="inline" onClick={() => setKey(x.key)} className="h-auto min-w-0 flex-1 flex-col items-start justify-start gap-0 rounded-none px-0 py-0 text-left font-normal hover:bg-transparent" aria-pressed={key === x.key}>
                  <p className="text-sm font-medium">{nm(x.name)}</p>
                  <p className="max-w-full truncate text-xs text-muted-foreground">{tx(x.short)}</p>
                </Button>
                {!isFormOn(b, x.key) && <Pill tone="gray">{tx("ปิดอยู่")}</Pill>}
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button size="icon-s" variant="ghost" className="rounded-full" aria-label={`${nm(x.name)} · ${tx("เพิ่มเติม")}`} />}><EllipsisIcon /></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="bottom" className="w-max min-w-40">
                    <DropdownMenuCheckboxItem checked={isFormOn(b, x.key)} onCheckedChange={(on) => toggle(x.key, !!on)}>Active</DropdownMenuCheckboxItem>
                    <DropdownMenuItem onClick={() => setKey(x.key)}><PencilIcon /> Edit</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        </section>
        {f.asksSource && <SourcesSection branch={branch} b={b} setB={setB} formOn={isFormOn(b, f.key)} />}
      </>} />
  )
}

/**
 * "How did you hear about us?" list (owner 2026-12-08) — three states: PREVIEW (read-only rows with how many families picked each, ⋯ Edit) ·
 * EDIT (drag to reorder, rename, remove, add — saved by the page Save bar) · CREATE (the first time: the 7 standard channels are the starting rows).
 * Reports count these answers, so removing a channel somebody already picked goes through the math gate with the Report warning.
 */
function SourcesSection({ branch, b, setB, formOn }: { branch: Branch; b: Branch; setB: (b: Branch) => void; formOn: boolean }) {
  const families = useStore((st) => st.families)
  const students = useStore((st) => st.students)
  const usage = sourceUsage(families, students, branch.id)
  const [editing, setEditing] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [del, setDel] = useState<number | null>(null)
  const rows = b.sourceOptions ?? []
  const own = rows.length > 0
  const set = (sourceOptions: string[]) => setB({ ...b, sourceOptions })
  const startEdit = () => { if (!rows.length) set([...STANDARD_SOURCES]); setEditing(true) }
  const preview = () => { set([...new Set(rows.map((x) => x.trim()).filter(Boolean))]); setEditing(false) }
  const move = (from: number, to: number) => { if (from === to) return; const next = [...rows]; const [x] = next.splice(from, 1); next.splice(to, 0, x); set(next) }
  const remove = (i: number) => set(rows.filter((_, j) => j !== i))
  const ask = (i: number) => { const v = rows[i]?.trim(); if (v && usedCount(usage, v) > 0) setDel(i); else remove(i) }
  const delName = del !== null ? rows[del] : ""
  const delCount = del !== null ? usedCount(usage, delName) : 0
  return (
    <section className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{tx("รู้จักเราจากช่องทางไหน? (How did you hear about us?)")}</h2>
          <p className="text-xs text-muted-foreground">{formOn ? tx("แต่ละสาขาใส่รายการของตัวเอง ขึ้นในฟอร์ม Test / Trial / Enroll — ว่าง = ใช้ 7 ช่องทางมาตรฐาน") : tx("ฟอร์มนี้ปิดอยู่ — เปิด Active ก่อน รายการนี้ถึงจะถูกใช้")}</p>
        </div>
        {editing
          ? <Button size="xs" variant="outline" onClick={preview}><EyeIcon /> {tx("ดูตัวอย่าง")}</Button>
          : <Button size="xs" variant="outline" onClick={startEdit}><PencilIcon /> {own ? tx("แก้ไข") : tx("ตั้งรายการของสาขา")}</Button>}
      </div>
      {!editing ? (
        <ul className="divide-y rounded-2xl border">
          {(own ? rows : STANDARD_SOURCES).map((x, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 truncate">{x}</span>
              {usedCount(usage, x) > 0 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{tx("เลือกแล้ว {0} ครอบครัว", [usedCount(usage, x)])}</span>}
            </li>
          ))}
          {!own && <li className="px-3 py-2 text-xs text-muted-foreground">{tx("ยังไม่ได้ตั้งรายการของสาขา — ใช้ช่องทางมาตรฐาน")}</li>}
        </ul>
      ) : (
        <>
          <ul className="space-y-1.5">
            {rows.map((v, i) => (
              <li key={i} onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(i) } }} onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); setOver(null) }}
                className={cn("flex items-center gap-1.5 rounded-3xl", over === i && drag !== null && drag !== i && "ring-2 ring-primary/40")}>
                <span draggable title={tx("ลากเพื่อสลับที่")} aria-label={tx("ลากเพื่อสลับที่")}
                  onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; const row = (e.currentTarget as HTMLElement).parentElement; if (row) e.dataTransfer.setDragImage(row, 16, 16) }}
                  onDragEnd={() => { setDrag(null); setOver(null) }}
                  className="grid size-7 shrink-0 cursor-grab place-items-center rounded-full text-muted-foreground hover:bg-muted active:cursor-grabbing"><GripVerticalIcon className="size-4" /></span>
                <Input value={v} placeholder={tx("เช่น ป้ายหน้าโรงเรียน")} autoFocus={v === "" && i === rows.length - 1} onChange={(e) => set(rows.map((x, j) => (j === i ? e.target.value : x)))} />
                {v.trim() && usedCount(usage, v) > 0 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{usedCount(usage, v)}</span>}
                <Button size="icon-s" variant="ghost" aria-label={tx("ลบ")} onClick={() => ask(i)}><TrashIcon /></Button>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-2">
            <Button size="xs" variant="outline" onClick={() => set([...rows, ""])}><PlusIcon /> {tx("เพิ่มช่องทาง")}</Button>
          </div>
        </>
      )}
      <MathGate open={del !== null} title={tx("ลบช่องทาง")} target={<>{delName} <span className="text-xs font-normal text-muted-foreground">· {tx("เลือกแล้ว {0} ครอบครัว", [delCount])}</span></>}
        warning={tx("มีผู้ปกครองเลือกช่องทางนี้แล้ว {0} ครอบครัว และถูกนับใน Report — ลบแล้วตัวเลขช่องทางนี้ใน Report จะเปลี่ยน", [delCount])}
        confirmLabel={tx("ลบช่องทาง")} onConfirm={() => { if (del !== null) remove(del) }} onClose={() => setDel(null)} />
    </section>
  )
}
