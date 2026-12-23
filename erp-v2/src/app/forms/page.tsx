"use client"

import { Page, Segmented, Tabs } from "@/components/app/page-layout"
import { CardsPreview } from "@/components/inbox/cards-preview"
import { LinePreview } from "@/components/forms/line-preview"
import { PreviewLayout } from "@/components/forms/preview-layout"
import { useState } from "react"
import { ArrowRightIcon, FileTextIcon, MessageCircleIcon, ExternalLinkIcon, LayoutTemplateIcon, SendIcon, UserRoundIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { Button } from "@/components/ui/button"
import { StringList } from "@/components/settings/branch-basic"
import { SaveRow, useBranchDraft } from "@/components/settings/common"
import type { Branch, FormLang } from "@/domain/types"
import { tx, nm } from "@/lib/i18n"
import { useStore } from "@/store/store"

// Every parent form in one place (owner 2026-10-05: "อยากเห็น Form ได้ทันที ไม่ต้องส่งก่อน") — open each one right
// away in preview mode (nothing is sent), see what it asks and where the answers land in the ERP.

interface FormDoc {
  key: string
  name: string
  short: string
  url: (lang: FormLang, brand: "nockacademy" | "liclass") => string
  brandMatters?: boolean
  who: string
  how: string
  steps: { title: string; fields: string[] }[]
  lands: string[]
}

const FORMS: FormDoc[] = [
  {
    key: "test", name: "Test", short: "นัดสอบวัดระดับ",
    url: (lang, brand) => `/liff/form?preview=test&lang=${lang}&brand=${brand}`, brandMatters: true,
    who: "ผู้ปกครองของ Lead", how: "Admin กด \"ส่งฟอร์ม\" ในหน้า Lead หรือ Inbox → เลือกวิชา + เวลาที่จะเสนอ → ส่งลิงก์ทาง LINE (ต้องผูก LINE ก่อน)",
    steps: [
      { title: "1 · ผู้ปกครอง", fields: ["ชื่อ *, นามสกุล", "ความสัมพันธ์ · วันเกิด", "LINE (ผูกให้อัตโนมัติเมื่อเปิดใน LINE) · อีเมล", "เบอร์โทร * (เพิ่มได้หลายเบอร์ เลือกเบอร์หลัก)", "เพิ่มผู้ปกครองได้หลายคน + เลือกผู้ติดต่อหลัก", "รู้จักเราจากช่องทางไหน (เลือกได้หลายข้อ — รายการของสาขาที่เลือก ตั้งได้ในกล่องด้านล่าง)", "ที่อยู่ + ปักหมุดบนแผนที่ + รายละเอียดที่อยู่", "ต้องการใบกำกับภาษี: ชื่อ / เลขผู้เสียภาษี / ที่อยู่ (ไม่บังคับ)"] },
      { title: "2 · นักเรียน (เพิ่มได้หลายคน)", fields: ["ชื่อ *, นามสกุล, ชื่อเล่น", "ระดับชั้น * · วันเกิด · โรงเรียน · โรงเรียนที่อยากสอบเข้า (สูงสุด 3) · หมายเหตุ", "วิชาที่สนใจ * (หลายวิชาได้)", "วัน-เวลาสอบ * — จากเวลาที่ Admin เสนอ · หลายวิชาวันเดียวกัน = เวลาเดียวกัน 2 ชม."] },
      { title: "3 · ตรวจสอบ", fields: ["ดูข้อมูลทั้งหมด กดแก้กลับไปขั้นไหนก็ได้ → ส่ง"] },
    ],
    lands: ["Inbox: การ์ดตรวจฟอร์ม (แก้เวลาได้) → อนุมัติ", "อนุมัติ = จองคาบสอบจริงในปฏิทิน + สร้าง/ผูกครอบครัวและนักเรียน", "Lead เลื่อนเป็น \"นัดสอบวัดระดับ\" → เช็คชื่อ \"มา\" แล้วเป็น \"สอบแล้ว\" เอง"],
  },
  {
    key: "trial", name: "Trial", short: "นัดทดลองเรียน",
    url: (lang, brand) => `/liff/form?preview=trial&lang=${lang}&brand=${brand}`, brandMatters: true,
    who: "ผู้ปกครองของ Lead (ปกติหลังสอบแล้ว)", how: "เหมือนฟอร์มสอบ — Admin ส่งจากหน้า Lead / Inbox · ครอบครัวเดิมเห็นข้อมูลที่เคยให้ไว้แล้ว แค่ตรวจ",
    steps: [
      { title: "1 · ผู้ปกครอง", fields: ["เหมือนฟอร์มสอบ (ข้อมูลเดิมขึ้นให้เป็นการ์ด กดแก้ได้)"] },
      { title: "2 · นักเรียน", fields: ["ข้อมูลน้อง (ขึ้นจากที่เคยกรอก)", "วิชาที่สนใจ * · วัน-เวลาทดลองเรียน * (เวลาว่างทั่วไป หรือเข้าคลาสจริงที่มีอยู่)"] },
      { title: "3 · ตรวจสอบ", fields: ["ตรวจแล้วส่ง"] },
    ],
    lands: ["Inbox: การ์ดตรวจ → อนุมัติ = จองเข้าคาบ (หรือเข้าคลาสจริง)", "Lead เป็น \"นัดทดลองเรียน\" → เช็คชื่อ \"มา\" แล้วเป็น \"ทดลองเรียนแล้ว\" → ออกใบแจ้งหนี้"],
  },
  {
    // owner 2026-10-15: like Test / Trial — the admin (after talking in LINE) offers real classes, the parent picks
    // owner 2026-11-30: two versions side by side — WITHOUT an invoice (this one) and WITH one attached (next)
    key: "enroll", name: "Enroll", short: "เลือกคลาสที่แอดมินเสนอ + วันเริ่มเรียน",
    url: (lang, brand) => `/liff/form?preview=enroll&invoice=0&lang=${lang}&brand=${brand}`, brandMatters: true,
    who: "ผู้ปกครองที่คุยกับแอดมินแล้ว — สมัครเลย หรือหลัง Test / Trial · ใบแจ้งหนี้ออกทีหลังจากคำตอบ", how: "Inbox › + › ฟอร์ม › Enroll → แอดมินติ๊กคลาสจริงที่จะเสนอ (วิชา · วัน · เวลา · ที่ว่าง) → ส่งในแชท",
    steps: [
      { title: "1 · ผู้ปกครอง", fields: ["เหมือนฟอร์มสอบ (ชื่อ เบอร์ ที่อยู่ ใบกำกับภาษี ฯลฯ)"] },
      { title: "2 · นักเรียน (เพิ่มได้หลายคน)", fields: ["ชื่อ *, ชื่อเล่น, ระดับชั้น *, วันเกิด, โรงเรียน, โรงเรียนที่อยากสอบเข้า (สูงสุด 3 — เด็กเดิมกรอกใหม่ = อัปเดตของเดิม), หมายเหตุ", "เลือกคลาสที่สะดวก * — จากคลาสที่แอดมินเสนอ (เลือกได้หลายวัน · คลาสเต็มเลือกไม่ได้)", "อยากเริ่มเรียนวันที่ * — แอดมินใช้เป็นวันเริ่มตั้งต้นตอนออกใบแจ้งหนี้", "ต้องการรถรับส่ง (Liclass)", "ไม่ถามวิชา / คอร์ส / แพ็กเกจ — ตกลงกันในแชทแล้ว แอดมินใส่ตอนออกใบแจ้งหนี้"] },
      { title: "3 · ตรวจสอบ", fields: ["ยอมรับเงื่อนไขการเรียน การลา และการชำระเงิน * → ส่ง"] },
    ],
    lands: ["CRM: \"ใบสมัครเรียนรอจัดคลาส\" → คลาสที่ผู้ปกครองเลือกติ๊กไว้ให้แล้ว · Admin เลือกคอร์ส / แพ็กเกจที่ตกลงในแชท + วันเริ่ม", "สร้างครอบครัว + นักเรียน + Lead \"สมัครตรง\" (รอชำระ) + ร่างใบแจ้งหนี้ (รวมค่าแรกเข้า)", "ส่งใบ → จ่ายครบ = เข้าคลาส + เป็นนักเรียนอัตโนมัติ"],
  },
  {
    // owner 2026-11-30: the invoice is made first and travels WITH the form — nothing about class / start date to ask; the parent pays or sends it back
    key: "enroll-inv", name: "Enroll+INV", short: "ดูใบแจ้งหนี้ → จ่ายแล้วแนบสลิป หรือส่งกลับให้แก้",
    url: (lang, brand) => `/liff/form?preview=enroll&invoice=1&lang=${lang}&brand=${brand}`, brandMatters: true,
    who: "ครอบครัวที่แอดมินออกใบแจ้งหนี้ไว้แล้ว (ใบเดี่ยวหรือชุดครอบครัว) — ส่งใบสมัครไปพร้อมใบ", how: "ครอบครัว › ออกใบแจ้งหนี้ ⌄ › + Enroll Form → อนุมัติใบ + ออกเลข Official → ส่งลิงก์ฟอร์มในแชท",
    steps: [
      { title: "1 · ผู้ปกครอง", fields: ["เหมือนฟอร์มสอบ (ชื่อ เบอร์ ที่อยู่ ใบกำกับภาษี ฯลฯ)"] },
      { title: "2 · นักเรียน", fields: ["ข้อมูลน้องเท่านั้น (ชื่อ ระดับชั้น โรงเรียน ฯลฯ)", "ไม่ถามคลาส / วันเริ่มเรียน — แอดมินตั้งไว้ในใบแจ้งหนี้แล้ว"] },
      { title: "3 · ตรวจสอบ + ใบแจ้งหนี้", fields: ["เห็นใบแจ้งหนี้ (รายการ · ยอดที่ต้องชำระ · บัญชี + QR พร้อมเพย์)", "โอเค → โอนแล้วแนบสลิปได้หลายใบ แต่ละใบมี Ref ID ยอดรวมต้องเท่ายอดใบ → ยอมรับเงื่อนไข → ส่ง", "ไม่โอเค → กด \"ไม่โอเค ขอแก้ไข\" เลือกเหตุผล (แก้วันเริ่ม · วัน/เวลา · คอร์ส · ราคา · รถ · ขอเวลาตัดสินใจ · อื่นๆ) + หมายเหตุ (ไม่บังคับ) → ส่งกลับให้แอดมิน"] },
    ],
    lands: ["จ่ายแล้ว: CRM \"ใบสมัครเรียนรอจัดคลาส\" → สร้างนักเรียน + บันทึกสลิปลงใบ → ยืนยันยอดที่ Billing", "ไม่โอเค: Inbox ขึ้นข้อความ \"ผู้ปกครองไม่โอเคกับใบแจ้งหนี้\" + CRM กล่อง \"ผู้ปกครองส่งใบแจ้งหนี้กลับ\" + การ์ดฟอร์มของครอบครัว (ตรวจคำตอบ) → แอดมินดูเหตุผล เปิดใบแก้ แล้วส่งลิงก์ใหม่"],
  },
  {
    key: "exit", name: "Quit", short: "เมื่อนักเรียนจะออก",
    url: (lang) => `/liff/exit?preview=1&lang=${lang}`,
    who: "ผู้ปกครองของนักเรียนที่จะออก", how: "ผู้ปกครองบอก Admin → หน้านักเรียน กด \"แจ้งออก\" (ใส่วันเรียนวันสุดท้าย) → ส่งทาง LINE หรือคัดลอกลิงก์ · ลิงก์ใช้ได้ครั้งเดียว 14 วัน",
    steps: [
      { title: "หน้าเดียว", fields: ["ชื่อลูก + วันเรียนวันสุดท้าย (ระบบใส่ให้)", "เหตุผลหลัก * (เลือก 1) · เหตุผลอื่น (หลายข้อ) — รายการแก้ได้ใน Settings › ระบบ", "ให้ดาว 1–5: ครู · เนื้อหา · แอดมิน · ความคุ้มค่า", "จะกลับมาเรียนไหม * (กลับแน่นอน / อาจจะ / คงไม่) + ประมาณเดือนไหน", "แนะนำเพื่อนไหม 0–10", "อยากบอกอะไรเรา · ยินยอมให้ติดต่อเมื่อมีโปรโมชัน"] },
    ],
    lands: ["หน้านักเรียน: แผง \"แจ้งออก\" เห็นคำตอบ → \"ปิดการออก\" (เลือกคืนเงิน / เครดิต / ไม่มี)", "Archive + ออกจากคลาสหลังวันสุดท้าย · ตอบ \"กลับ / อาจจะ\" → Lead ไว้โทรหาเดือนนั้น", "Reports › นักเรียน: ทำไมนักเรียนออก + คะแนน"],
  },
  {
    key: "survey", name: "NPS", short: "ปีละครั้ง ก.ย.–ต.ค.",
    url: (lang) => `/liff/survey?preview=1&lang=${lang}`,
    who: "ทุกครอบครัวที่ลูกยังเรียนอยู่ (1 ฟอร์มต่อครอบครัว)", how: "Settings › ระบบ › \"แบบสอบถามความพึงพอใจประจำปี\" → ส่งปีนี้ (LINE หรือลิงก์) · เตือน 1 ครั้งหลัง 7 วัน",
    steps: [
      // owner 2026-10-21: the questions of the school's real form (Google Form, NockAcademy Bangna)
      { title: "หน้าเดียว (คำถามเดียวกับฟอร์มเดิมของโรงเรียน)", fields: ["วิชา / ระดับชั้น — ระบบใส่ให้จากการลงเรียน ไม่ต้องกรอก", "แนะนำ NockAcademy ให้ผู้อื่น: ไม่แนะนำ / อาจจะแนะนำ / แนะนำแน่นอน *", "เหตุผลที่ให้คะแนน (เลือกหลายข้อ + อื่นๆ) *", "ความพึงพอใจ 5 ระดับ: ครูผู้สอน · หลักสูตร / เนื้อหา · ระบบ Feedback · ความคุ้มค่า · ห้องเรียน / สถานที่ *", "อยากให้ปรับปรุงเรื่องใดมากที่สุด (เลือก 1 + อื่นๆ) *", "คอร์สที่อยากให้เปิดเพิ่ม", "ข้อความถึงครูและสถาบัน *"] },
    ],
    lands: ["ไม่แนะนำ (0–6) → CRM ให้ Admin / Manager โทรคุยใน 3 วัน", "Reports › ความพึงพอใจ: NPS เทียบปีก่อน · รายสาขา · หัวข้อ · คะแนนครู · ความเห็น"],
  },
]


const FULL: Record<string, string> = { test: "สอบวัดระดับ (Test)", trial: "ทดลองเรียน (Trial)", survey: "ความพึงพอใจประจำปี (NPS)" }

export default function FormsPage() {
  const [tab, setTab] = useState<"forms" | "line" | "cards" | "linemsg">("forms")
  const [key, setKey] = useState("enroll")
  const [lang, setLang] = useState<FormLang>("th")
  const [brand, setBrand] = useState<"nockacademy" | "liclass">("nockacademy")
  const [reload, setReload] = useState(0)
  const [branchId, setBranchId] = useState("")
  const branches = useStore((s) => s.branches)
  const brandBranches = branches.filter((b) => b.brand === brand && b.active !== false)
  const branch = brandBranches.find((b) => b.id === branchId) ?? brandBranches[0]
  const f = FORMS.find((x) => x.key === key)!
  // owner 2026-11-24: the preview shows the chosen branch's own "how did you hear about us" list (saved list, so edits show after Save)
  const branchQuery = f.brandMatters && branch ? `&branchName=${encodeURIComponent(branch.name)}${branch.sourceOptions?.length ? `&sources=${encodeURIComponent(branch.sourceOptions.join("|"))}` : ""}` : ""
  const url = f.url(lang, brand) + branchQuery
  return (
    <Page>
      <title>ฟอร์มผู้ปกครอง · NockERP</title>
            <Tabs value={tab} onChange={setTab} options={[{ value: "forms", label: "ฟอร์ม", icon: FileTextIcon }, { value: "line", label: "LINE OA Preview", icon: MessageCircleIcon }, { value: "cards", label: "การ์ดในแชท", icon: LayoutTemplateIcon }, { value: "linemsg", label: "ข้อความ LINE ที่ระบบส่ง", icon: SendIcon }]} />
      {tab === "cards" || tab === "linemsg" ? <CardsPreview view={tab === "cards" ? "cards" : "line"} /> : tab === "line" ? <LinePreview /> : (
        <PreviewLayout onRestart={() => setReload((n) => n + 1)}
          panel={{
            title: <div className="min-w-0"><h2 className="text-base font-semibold">{FULL[f.key] ?? f.name}</h2><p className="truncate text-sm text-muted-foreground">{f.short}</p></div>,
            footer: <p className="text-xs text-muted-foreground">เปิดดูทุกฟอร์มได้ทันที (โหมดตัวอย่าง — กดส่งได้ แต่ไม่มีข้อมูลไปจริง) · ดูว่าแต่ละฟอร์มถามอะไร และข้อมูลไปลงตรงไหนในระบบ</p>,
          }}
          picker={<Segmented value={key} onChange={setKey} label="ฟอร์ม" options={FORMS.map((x) => ({ value: x.key, label: nm(x.name) }))} />}
          controls={<>
            <NativeSelect className="w-[4.5rem]" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as FormLang)} options={[{ value: "th", label: "TH" }, { value: "en", label: "EN" }, { value: "ja", label: "JP" }]} />
            {f.brandMatters && <NativeSelect className="w-[4.75rem]" aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value as "nockacademy" | "liclass")} options={[{ value: "nockacademy", label: "NAS" }, { value: "liclass", label: "LIS" }]} />}
            {f.brandMatters && brandBranches.length > 0 && <NativeSelect className="w-[4.5rem]" aria-label="Branch" value={branch?.id ?? ""} onChange={(e) => setBranchId(e.target.value)} options={brandBranches.map((b) => ({ value: b.id, label: b.code }))} />}
            <Button size="icon-s" variant="ghost" aria-label="เปิดในแท็บใหม่" nativeButton={false} render={<a href={url} target="_blank" rel="noreferrer" />}><ExternalLinkIcon /></Button>
          </>}
          phone={<iframe key={`${url}-${reload}`} src={url} title={nm(f.name)} className="h-full w-full rounded-[1.9rem] bg-white" />}
          info={<>
            <div className="space-y-4">
              <Info icon={UserRoundIcon} title="ใครกรอก">{f.who}</Info>
              <Info icon={SendIcon} title="ส่งยังไง">{f.how}</Info>
            </div>
            <div className="space-y-3">
              <p className="text-sm font-semibold">ถามอะไรบ้าง <span className="font-normal text-muted-foreground">(* = ต้องกรอก)</span></p>
              {f.steps.map((s) => (
                <div key={s.title} className="border-t pt-3">
                  <p className="mb-1.5 text-sm font-medium">{s.title}</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm">{s.fields.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
              ))}
            </div>
            {f.brandMatters && branch && <SourceListCard key={branch.id} branch={branch} />}
            <div>
              <p className="mb-1.5 text-sm font-semibold">ส่งแล้วไปไหนในระบบ</p>
              <ol className="space-y-1.5">{f.lands.map((x, i) => (
                <li key={x} className="flex items-start gap-2 text-sm"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-2xs font-medium text-primary">{i + 1}</span>{x}</li>
              ))}</ol>
            </div>
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowRightIcon className="size-3" /> ทุกฟอร์มผู้ปกครองสลับภาษาไทย / English / 日本語 ได้เองที่หัวฟอร์ม</p>
          </>} />
      )}
    </Page>
  )
}

/** "How did you hear about us?" of ONE branch (owner 2026-11-24): each branch keeps its own list and edits it here, next to the preview. Empty = the 7 standard channels. */
function SourceListCard({ branch }: { branch: Branch }) {
  const { b, setB, dirty, reset, save } = useBranchDraft(branch, ["sourceOptions"])
  return (
    <div className="space-y-2 border-t pt-4">
      <p className="text-sm font-medium">{tx("ช่องทางที่รู้จักเรา")} · {nm(branch.name)}</p>
      <p className="text-xs text-muted-foreground">{tx("รายการให้ผู้ปกครองเลือกในช่อง \"รู้จักเราจากช่องทางไหน\" — แต่ละสาขามีของตัวเอง · ว่าง = ฟอร์มใช้ 7 ช่องทางมาตรฐาน · บันทึกแล้วกดเริ่มใหม่ที่ตัวอย่างเพื่อดู")}</p>
      <StringList values={b.sourceOptions ?? []} onChange={(sourceOptions) => setB({ ...b, sourceOptions })} placeholder={tx("เช่น ป้ายหน้าโรงเรียน")} addLabel={tx("เพิ่มช่องทาง")} />
      <SaveRow dirty={dirty} onSave={() => save()} onReset={reset} />
    </div>
  )
}

function Info({ icon: Icon, title, children }: { icon: typeof UserRoundIcon; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Icon className="size-3.5" />{title}</p>
      <p className="text-sm">{children}</p>
    </div>
  )
}
