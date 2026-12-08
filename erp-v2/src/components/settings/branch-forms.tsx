"use client"

import { useState } from "react"
import { ExternalLinkIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { PreviewLayout } from "@/components/forms/preview-layout"
import { cn } from "@/lib/utils"
import { EllipsisIcon, PencilIcon } from "lucide-react"
import { Pill } from "@/components/app/badges"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { StringList } from "@/components/settings/branch-basic"
import { SaveRow, useBranchDraft } from "@/components/settings/common"
import { formEnabled } from "@/domain/rules/forms"
import type { Branch, FormLang } from "@/domain/types"
import { tx } from "@/lib/i18n"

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
    <PreviewLayout bare onRestart={() => setReload((n) => n + 1)}
      picker={<h2 className="mr-auto text-sm font-semibold">{tx("ตัวอย่างฟอร์ม")} · {f.name}</h2>}
      controls={<>
        <NativeSelect className="w-[4.5rem]" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as FormLang)} options={[{ value: "th", label: "TH" }, { value: "en", label: "EN" }, { value: "ja", label: "JP" }]} />
        <Button size="icon" variant="ghost" aria-label={tx("เปิดตัวอย่าง")} nativeButton={false} render={<a href={url} target="_blank" rel="noreferrer" />}><ExternalLinkIcon /></Button>
      </>}
      phone={<iframe key={`${url}-${reload}`} src={url} title={f.name} className="h-full w-full rounded-[1.9rem] bg-white" />}
      info={<>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{tx("เทมเพลตฟอร์ม")}</h2>
          <p className="text-xs text-muted-foreground">{tx("ฟอร์มพื้นฐานของระบบ — เลือกว่าสาขานี้ใช้ฟอร์มไหน (ปิดแล้วจะไม่ส่งฟอร์มนั้นให้ผู้ปกครองของสาขานี้)")}</p>
          <ul className="space-y-0.5">
            {FORM_TEMPLATES.map((x) => (
              <li key={x.key} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors", key === x.key ? "bg-primary/10" : "hover:bg-muted/50")}>
                <Button type="button" variant="ghost" size="inline" onClick={() => setKey(x.key)} className="h-auto min-w-0 flex-1 flex-col items-start justify-start gap-0 rounded-none px-0 py-0 text-left font-normal hover:bg-transparent" aria-pressed={key === x.key}>
                  <p className="text-sm font-medium">{x.name}</p>
                  <p className="max-w-full truncate text-xs text-muted-foreground">{tx(x.short)}</p>
                </Button>
                {!isFormOn(b, x.key) && <Pill tone="gray">{tx("ปิดอยู่")}</Pill>}
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button size="icon" variant="ghost" className="rounded-full" aria-label={`${x.name} · ${tx("เพิ่มเติม")}`} />}><EllipsisIcon /></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="bottom" className="w-max min-w-40">
                    <DropdownMenuCheckboxItem checked={isFormOn(b, x.key)} onCheckedChange={(on) => toggle(x.key, !!on)}>Active</DropdownMenuCheckboxItem>
                    <DropdownMenuItem onClick={() => setKey(x.key)}><PencilIcon /> Edit</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        </section>
        {f.asksSource && <section className="space-y-2">
          <h2 className="text-sm font-semibold">{tx("รู้จักเราจากช่องทางไหน? (How did you hear about us?)")}</h2>
          <p className="text-xs text-muted-foreground">{isFormOn(b, f.key) ? tx("แต่ละสาขาใส่รายการของตัวเอง ขึ้นในฟอร์ม Test / Trial / Enroll — ว่าง = ใช้ 7 ช่องทางมาตรฐาน") : tx("ฟอร์มนี้ปิดอยู่ — เปิด Active ก่อน รายการนี้ถึงจะถูกใช้")}</p>
          <StringList values={b.sourceOptions ?? []} onChange={(sourceOptions) => setB({ ...b, sourceOptions })} placeholder={tx("เช่น ป้ายหน้าโรงเรียน")} addLabel={tx("เพิ่มช่องทาง")} />
        </section>}
        <SaveRow dirty={dirty} onSave={() => save()} onReset={reset} />
      </>} />
  )
}
