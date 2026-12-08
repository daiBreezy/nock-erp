"use client"

import { ExternalLinkIcon } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { StringList } from "@/components/settings/branch-basic"
import { SaveRow, useBranchDraft } from "@/components/settings/common"
import { formEnabled } from "@/domain/rules/forms"
import type { Branch } from "@/domain/types"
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

function previewUrl(f: (typeof FORM_TEMPLATES)[number], b: Branch) {
  const q = `lang=th&branchName=${encodeURIComponent(b.name)}${b.sourceOptions?.length ? `&sources=${encodeURIComponent(b.sourceOptions.join("|"))}` : ""}`
  if (f.key === "exit") return `/liff/exit?preview=1&lang=th`
  if (f.key === "survey") return `/liff/survey?preview=1&lang=th`
  return `/liff/form?preview=${f.preview}&brand=${b.brand}&${q}`
}

export function FormsTab({ branch }: { branch: Branch }) {
  const { b, setB, dirty, reset, save } = useBranchDraft(branch, ["enabledForms", "sourceOptions"])
  const toggle = (key: string, on: boolean) => {
    const cur = b.enabledForms ?? FORM_TEMPLATES.map((f) => f.key)
    setB({ ...b, enabledForms: on ? [...cur, key] : cur.filter((k) => k !== key) })
  }
  const anyAsks = FORM_TEMPLATES.some((f) => f.asksSource && isFormOn(b, f.key))
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{tx("เทมเพลตฟอร์ม")}</h2>
        <p className="text-xs text-muted-foreground">{tx("ฟอร์มพื้นฐานของระบบ — เลือกว่าสาขานี้ใช้ฟอร์มไหน (ปิดแล้วจะไม่ส่งฟอร์มนั้นให้ผู้ปกครองของสาขานี้)")}</p>
        <ul className="divide-y rounded-2xl border">
          {FORM_TEMPLATES.map((f) => (
            <li key={f.key} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{f.name}</p>
                <p className="truncate text-xs text-muted-foreground">{tx(f.short)}</p>
              </div>
              <Button size="icon" variant="ghost" aria-label={tx("เปิดตัวอย่าง")} nativeButton={false} render={<a href={previewUrl(f, b)} target="_blank" rel="noreferrer" />}><ExternalLinkIcon /></Button>
              <Switch checked={isFormOn(b, f.key)} onCheckedChange={(on) => toggle(f.key, on)} aria-label={f.name} />
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{tx("รู้จักเราจากช่องทางไหน? (How did you hear about us?)")}</h2>
        <p className="text-xs text-muted-foreground">{anyAsks ? tx("แต่ละสาขาใส่รายการของตัวเอง ขึ้นในฟอร์ม Test / Trial / Enroll — ว่าง = ใช้ 7 ช่องทางมาตรฐาน") : tx("ต้องเปิดฟอร์ม Test / Trial / Enroll อย่างน้อยหนึ่งฟอร์มก่อน รายการนี้ถึงจะถูกใช้")}</p>
        <StringList values={b.sourceOptions ?? []} onChange={(sourceOptions) => setB({ ...b, sourceOptions })} placeholder={tx("เช่น ป้ายหน้าโรงเรียน")} addLabel={tx("เพิ่มช่องทาง")} />
      </section>
      <SaveRow dirty={dirty} onSave={() => save()} onReset={reset} />
    </div>
  )
}
