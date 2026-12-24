"use client"

import Link from "next/link"
import { PROVINCE_OF_CODE, provinceCodeOf } from "@/domain/rules/th-address"
import { DICT } from "@/app/liff/form/i18n"
import { AddressFields, addressPartsOf, type AddressDraft } from "@/components/people/person-fields"
import { InfoGrid, NotSet } from "@/components/app/family-tabs"
import { formEnabled } from "@/domain/rules/forms"
import { useEffect, useState } from "react"
import { AtSignIcon, BookOpenIcon, ClockIcon, FileTextIcon, GraduationCapIcon, LandmarkIcon, LinkIcon, MegaphoneIcon, MessageCircleIcon, PackageIcon, SunIcon, TagIcon, UserRoundIcon, UsersIcon, WalletIcon, CheckCircle2Icon, CopyIcon, DoorOpenIcon, ExternalLinkIcon, GlobeIcon, HashIcon, LoaderCircleIcon, MailIcon, MapPinIcon, PhoneIcon, StoreIcon, PencilIcon, PlusIcon, ShieldAlertIcon, TrashIcon, UploadIcon, XIcon } from "@/components/icons"
import { Pill } from "@/components/app/badges"
import { NativeSelect } from "@/components/app/native-select"
import { Field } from "@/components/app/student-form"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { useNow } from "@/lib/hooks"
import { SpanTip } from "@/components/app/span-tip"
import { fmtSpan } from "@/lib/span"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { ROLE_LABEL, staffInBranch } from "@/domain/rules/permissions"
import { fmtMoney, TH_DAYS_FULL, toDateStr, fmtDate, daysBetween } from "@/domain/dates"
import { branchHasBus, KNOWN_PROVINCES } from "@/domain/rules/settings"
import type { Branch } from "@/domain/types"
import { uid } from "@/data/seed"
import { report } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { InfoRow, SaveRow, SettingsCard, useBranchDraft, ViewportPanel } from "./common"
import { romanizeName } from "@/domain/rules/romanize"
import { RichMenuCard } from "./rich-menu"
import { tx, nm } from "@/lib/i18n"

const BRAND_LABEL: Record<Branch["brand"], string> = { nockacademy: "Nockacademy", liclass: "Liclass" }

/** A small editable list of strings (phones, social links). */
export function StringList({ values, onChange, placeholder, addLabel }: { values: string[]; onChange: (v: string[]) => void; placeholder: string; addLabel: string }) {
  return (
    <div className="space-y-1.5">
      {values.map((v, i) => (
        <div key={i} className="flex gap-1.5">
          <Input value={v} placeholder={placeholder} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button size="icon-s" variant="ghost" aria-label={tx("ลบ")} onClick={() => onChange(values.filter((_, j) => j !== i))}><TrashIcon /></Button>
        </div>
      ))}
      <Button size="xs" variant="outline" onClick={() => onChange([...values, ""])}><PlusIcon /> {addLabel}</Button>
    </div>
  )
}

/** A titled group of fields, split from the next by a line (not a card) — so the long form reads as a few topics. */
function FormGroup({ title, hint, first, children }: { title: string; hint: string; first?: boolean; children: React.ReactNode }) {
  return (
    <section className={first ? "" : "mt-5 border-t pt-4"}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mb-3 text-xs text-muted-foreground">{hint}</p>
      <div className="max-w-xl space-y-3">{children}</div>
    </section>
  )
}

function BranchInfoForm({ branch, onDone }: { branch: Branch; onDone: () => void }) {
  const { b, setB, dirty, reset, save } = useBranchDraft(branch, ["brand", "code", "branchNo", "name", "nameEn", "province", "email", "address", "phones", "socials", "rooms", "location", "addressParts", "addressProvince", "postcode", "addressNote", "busEnabled", "gradeRolloverMode"])
  const hasInvoices = useStore((s) => s.invoices.some((i) => i.branchId === branch.id && i.number))
  // the address is edited with the same block as the parent form (map pin or typed); it is saved on the branch under these names
  const addr: AddressDraft = { address: b.address ?? "", parts: addressPartsOf(b.address, b.addressParts), province: b.addressProvince ?? PROVINCE_OF_CODE[b.province ?? ""] ?? "", postcode: b.postcode ?? "", location: b.location, addressNote: b.addressNote ?? "" }
  const putAddr = (patch: Partial<AddressDraft>) => setB({
    ...b,
    ...("address" in patch ? { address: patch.address } : {}), ...("parts" in patch ? { addressParts: patch.parts } : {}),
    ...("province" in patch ? { addressProvince: patch.province, province: provinceCodeOf(patch.province) ?? b.province } : {}), ...("postcode" in patch ? { postcode: patch.postcode } : {}),
    ...("location" in patch ? { location: patch.location } : {}), ...("addressNote" in patch ? { addressNote: patch.addressNote } : {}),
  })
  return (
    <ViewportPanel
      header={<><h2 className="font-semibold">{tx("แก้ไขข้อมูลสาขา")}</h2><p className="text-xs text-muted-foreground">{tx("ข้อมูลทั่วไปของสาขา — รหัสสาขาใช้ในเลขใบแจ้งหนี้/ใบเสร็จ")}</p></>}
      footer={<div className="flex items-center justify-end gap-2">
        {dirty && <span className="mr-auto text-xs text-warning">{tx("มีการแก้ไขที่ยังไม่บันทึก")}</span>}
        <Button variant="ghost" size="s" onClick={() => { reset(); onDone() }}>{tx("ยกเลิก")}</Button>
        <Button size="s" disabled={!dirty} onClick={() => { if (save(tx("บันทึกข้อมูลสาขาแล้ว"))) onDone() }}>{tx("บันทึก")}</Button>
      </div>}>
      <FormGroup title={tx("ข้อมูลสาขา")} hint={tx("แบรนด์ ชื่อ และรหัสที่ใช้ในเลขเอกสาร")} first>
        <Field label={tx("แบรนด์ (School type)")}>
          <NativeSelect value={b.brand} onChange={(e) => setB({ ...b, brand: e.target.value as Branch["brand"] })} options={Object.entries(BRAND_LABEL).map(([value, label]) => ({ value, label }))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
        <Field label={tx("ชื่อสาขา *")}><Input value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></Field>
        {/* owner 2026-10-07: shown when the UI is English / Japanese — empty = the standard spelling of the place (placeholder) */}
        <Field label={tx("ชื่อภาษาอังกฤษ")}><Input value={b.nameEn ?? ""} placeholder={romanizeName(b.name)} onChange={(e) => setB({ ...b, nameEn: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
        <Field label={tx("รหัสสาขา (Branch ID)")} error={hasInvoices && tx("ออกใบแจ้งหนี้ไปแล้ว — เปลี่ยนรหัสไม่ได้")}>
          <Input value={b.code} disabled={hasInvoices} onChange={(e) => setB({ ...b, code: e.target.value.toUpperCase() })} />
        </Field>
        <Field label={tx("เลขสาขา (ในเลขเอกสาร 690930-01-001-0001)")} error={hasInvoices && tx("ออกเอกสารไปแล้ว — เปลี่ยนเลขไม่ได้")}>
          <Input value={b.branchNo} disabled={hasInvoices} maxLength={3} onChange={(e) => setB({ ...b, branchNo: e.target.value.replace(/\D/g, "") })} placeholder="001" />
        </Field>
        </div>
      </FormGroup>
      <div className="mt-5 max-w-xl">
        <AddressFields t={DICT.th} value={addr} onChange={putAddr} pairs title={tx("ที่ตั้ง")} sub={tx("เลือกบนแผนที่หรือพิมพ์เอง — หมุดนี้ใช้วัดระยะทางไปบ้านนักเรียน")} />
        {/* the province code is not typed — it follows the province chosen above (owner 2026-12-08) */}
          <p className="mt-2 text-xs text-muted-foreground">{provinceCodeOf(addr.province) ? tx("รหัสจังหวัดของสาขา: {0} (ได้จากที่ตั้ง)", [b.province ?? ""]) : addr.province ? tx("จังหวัดนี้ยังไม่มีรหัสในระบบ — ใช้รหัสเดิม {0} ไปก่อน", [b.province ?? "—"]) : tx("เลือกจังหวัดแล้วระบบจะตั้งรหัสจังหวัดให้")}</p>
      </div>
      <FormGroup title={tx("ติดต่อ")} hint={tx("เบอร์โทร ช่องทางโซเชียล และอีเมลของสาขา")}>
        <Field label={tx("เบอร์โทร")}><StringList values={b.phones} onChange={(phones) => setB({ ...b, phones })} placeholder="02-xxx-xxxx" addLabel={tx("เพิ่มเบอร์")} /></Field>
        <Field label="Social media"><StringList values={b.socials} onChange={(socials) => setB({ ...b, socials })} placeholder="https://facebook.com/…" addLabel={tx("เพิ่มลิงก์")} /></Field>
        <Field label={tx("อีเมล")}><Input type="email" value={b.email ?? ""} onChange={(e) => setB({ ...b, email: e.target.value })} /></Field>
      </FormGroup>
      <FormGroup title={tx("ห้องเรียน & การเรียนการสอน")} hint={tx("ห้องที่มีในสาขา และการเลื่อนชั้นประจำปี")}>
        <Field label={tx("ห้องเรียน ({0} ห้อง) — ลบห้องที่ยังมีคาบในอนาคตไม่ได้", [b.rooms.length])}>
          <div className="flex flex-wrap gap-1.5">
            {b.rooms.map((r, i) => (
              <div key={r.id} className="flex items-center gap-1">
                <Input className="w-32" value={r.name} onChange={(e) => setB({ ...b, rooms: b.rooms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <Button size="icon-s" variant="ghost" aria-label={tx("ลบห้อง")} onClick={() => setB({ ...b, rooms: b.rooms.filter((_, j) => j !== i) })}><TrashIcon /></Button>
              </div>
            ))}
            <Button size="s" variant="outline" onClick={() => setB({ ...b, rooms: [...b.rooms, { id: uid("rm"), name: tx("ห้อง {0}", [b.rooms.length + 1]) }] })}><PlusIcon />  {tx("เพิ่มห้อง")}</Button>
          </div>
        </Field>
        {/* owner 2026-11-19: the yearly grade change — Manual (the Admin approves, default) or Auto (the system does it on the day the Director set) */}
        <Field label={tx("เลื่อนชั้นประจำปี")}>
          <NativeSelect value={b.gradeRolloverMode ?? "manual"} onChange={(e) => setB({ ...b, gradeRolloverMode: e.target.value as "manual" | "auto" })}
            options={[{ value: "manual", label: tx("Manual — Admin กดอนุมัติทุกปี") }, { value: "auto", label: tx("Auto — ระบบเลื่อนให้เองในวันที่ตั้งไว้") }]} />
        </Field>
      </FormGroup>
      <FormGroup title={tx("รถรับส่ง (School Bus)")} hint={tx("เปิดแล้วจะมีเมนูรถรับส่ง ค่ารถ และรอบรถ")}>
        {/* owner 2026-11-19: the branch decides whether it runs a school bus — off hides every bus field, column, fee and the Bus menu */}
        <Field label={tx("รถรับส่ง (School Bus)")}>
          <label className="flex items-center gap-2 text-sm"><Switch checked={branchHasBus(b)} onCheckedChange={(v) => setB({ ...b, busEnabled: v })} aria-label={tx("สาขานี้มีรถรับส่ง")} />{branchHasBus(b) ? tx("สาขานี้มีรถรับส่ง") : tx("สาขานี้ไม่มีรถรับส่ง — ซ่อนทุกอย่างที่เกี่ยวกับรถ")}</label>
        </Field>
      </FormGroup>
    </ViewportPanel>
  )
}

/**
 * Owner 2026-10-13: ข้อมูลสาขา opens as information — everything about the branch from every tab at a glance.
 * แก้ไข switches the branch details to the form; บันทึก brings the information back. The other tabs' summaries
 * jump to their own tab to edit.
 */
export function BranchInfoTab({ branch, onJump }: { branch: Branch; onJump: (tab: string) => void }) {
  const [editing, setEditing] = useState(false)
  const now = useNow()
  const staff = useStore((s) => s.staff)
  // owner 2026-12-08: the LINE card here shows the live OA status, not the last one saved from the LINE tab
  const setLineConnected = useStore((s) => s.setLineOaConnected)
  useEffect(() => {
    fetch("/api/line/status").then((r) => r.json()).then((d: { connected?: boolean }) => setLineConnected(branch.id, !!d.connected)).catch(() => {})
  }, [branch.id, setLineConnected])
  if (editing) return <BranchInfoForm branch={branch} onDone={() => setEditing(false)} />
  const b = branch
  const people = staff.filter((x) => x.active && staffInBranch(x, b.id))
  const mapUrl = b.location ? `https://www.google.com/maps/search/?api=1&query=${b.location.lat},${b.location.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address ?? "")}`
  const bankText = [[b.bankAccount.bank, b.bankAccount.branchName].filter(Boolean).join(" · "), b.bankAccount.number, b.bankAccount.name].filter(Boolean).join("\n")
  // owner 2026-12-08: only the periods in use are named; the switched-off ones fold into "ปิดใช้อีก N ช่วง"
  // owner 2026-12-08: sorted by date only (owner: nearest first, switched on or off): running → next coming → latest past; the first one is named on the card; the rest fold into a hover
  const todayS = toDateStr(now)
  const rank = (p: Branch["specialPeriods"][number]) => (p.from <= todayS && todayS <= p.to ? 0 : p.from > todayS ? 1 : 2)
  const sortedPeriods = [...b.specialPeriods].sort((x, y) => rank(x) - rank(y) || (rank(x) === 2 ? y.to.localeCompare(x.to) : x.from.localeCompare(y.from)))
  // plain (non-hover) countdown for the popup rows — a hover card inside a hover card gets messy
  const countdownText = (p: Branch["specialPeriods"][number]) => (p.to < todayS ? "" : p.from <= todayS ? tx("กำลังอยู่ในช่วงนี้") : tx("เริ่มอีก {0}", [fmtSpan(daysBetween(todayS, p.from))]))
  const headPeriod = sortedPeriods[0]
  const restPeriods = sortedPeriods.slice(1)
  // consecutive days with the same hours read as one line: "จันทร์–ศุกร์ 10:00–19:00" (owner 2026-12-08)
  const hourRuns = ([1, 2, 3, 4, 5, 6, 0] as const).reduce<{ days: number[]; text: string | null }[]>((acc, d) => {
    const h = b.hours[d]
    const text = h ? `${h.open}–${h.close}` : null
    const last = acc[acc.length - 1]
    if (last && last.text === text) last.days.push(d)
    else acc.push({ days: [d], text })
    return acc
  }, []).map((r) => ({ text: r.text, label: r.days.length > 1 ? `${tx(TH_DAYS_FULL[r.days[0]])}–${tx(TH_DAYS_FULL[r.days[r.days.length - 1]])}` : tx(TH_DAYS_FULL[r.days[0]]) }))
  const edit = (tab: string) => <Button size="xs" variant="outline" onClick={() => onJump(tab)}><PencilIcon /> {tx("แก้ไข")}</Button>
  return (
    <div className="space-y-4">
      <SettingsCard title={tx("ข้อมูลสาขา")} hint={tx("ข้อมูลทั่วไปของสาขา — รหัสสาขาใช้ในเลขใบแจ้งหนี้/ใบเสร็จ")}
        action={<Button size="s" variant="outline" onClick={() => setEditing(true)}><PencilIcon /> {tx("แก้ไข")}</Button>}>
        {/* owner 2026-12-08: a page you skim — the Family / Student panel facts (icon + value, label on hover), one size up */}
        <p className="mb-3 text-base font-medium">{nm(b.name)}{(b.nameEn || romanizeName(b.name)) && <span className="ml-1.5 font-normal text-muted-foreground">({b.nameEn || romanizeName(b.name)})</span>}</p>
        <InfoGrid lg rows={[
          { icon: StoreIcon, label: tx("แบรนด์ (School type)"), value: BRAND_LABEL[b.brand] },
          { icon: HashIcon, label: tx("รหัสสาขา (Branch ID)") + " · " + tx("เลขสาขา"), value: `${b.code} · ${b.branchNo}` },
          { icon: MapPinIcon, label: tx("จังหวัด"), value: b.province || <NotSet what="จังหวัด" /> },
          { icon: DoorOpenIcon, label: tx("ห้องเรียน ({0} ห้อง)", [b.rooms.length]), value: b.rooms.length ? `${b.rooms.map((r) => r.name).join(", ")} (${b.rooms.length})` : <NotSet what="ห้องเรียน" /> },
          { icon: MailIcon, label: tx("อีเมล"), value: b.email || <NotSet what="อีเมล" />, action: b.email ? { kind: "copy", text: b.email } : undefined },
          { icon: PhoneIcon, label: tx("เบอร์โทร"), value: b.phones.filter(Boolean).join(", ") || <NotSet what="เบอร์โทร" />, action: b.phones.filter(Boolean).length ? { kind: "copy", text: b.phones.filter(Boolean).join(", ") } : undefined },
          { icon: GlobeIcon, label: "Social media", value: b.socials.filter(Boolean).length ? b.socials.filter(Boolean).map((x) => <a key={x} href={x} target="_blank" rel="noreferrer" className="mr-2 text-primary hover:underline">{x.replace(/^https?:\/\/(www\.)?/, "")}</a>) : <NotSet what="Social media" /> },
        ]} />
        <InfoGrid lg one className="mt-2.5" rows={[{ icon: MapPinIcon, label: tx("ที่อยู่"), value: <span className="whitespace-normal">{b.address || <NotSet what="ที่อยู่" />}</span>, action: b.address || b.location ? { kind: "map", url: mapUrl, text: b.address } : undefined }]} />
      </SettingsCard>

      <div className="grid gap-4 sm:grid-cols-2">
        <SettingsCard title={tx("บัญชีธนาคาร")} action={<span className="flex items-center gap-1">
          {/* owner 2026-12-08: ONE copy button for the whole account (bank · number · name) */}
          {bankText && <Button size="icon-s" variant="ghost" aria-label={tx("คัดลอกข้อมูลบัญชีทั้งชุด")} title={tx("คัดลอกทั้งชุด")} onClick={() => { navigator.clipboard?.writeText(bankText).catch(() => undefined); report({ ok: true, value: undefined }, tx("คัดลอกแล้ว")) }}><CopyIcon /></Button>}
          {edit("bank")}
        </span>}>
          <div className="flex items-start gap-4">
            <QrThumb src={b.bankAccount.qrImage} alt="Bank QR" />
            <InfoGrid lg one className="min-w-0 flex-1" rows={[
              { icon: LandmarkIcon, label: tx("ธนาคาร"), value: [b.bankAccount.bank, b.bankAccount.branchName].filter(Boolean).join(" · ") || <NotSet what="ธนาคาร" />, action: bankText ? { kind: "copy", text: bankText, noIcon: true } : undefined },
              { icon: HashIcon, label: tx("เลขบัญชี"), value: <span className="tabular-nums">{b.bankAccount.number || <NotSet what="เลขบัญชี" />}</span>, action: bankText ? { kind: "copy", text: bankText, noIcon: true } : undefined },
              { icon: UserRoundIcon, label: tx("ชื่อบัญชี"), value: b.bankAccount.name || <NotSet what="ชื่อบัญชี" />, action: bankText ? { kind: "copy", text: bankText, noIcon: true } : undefined },
            ]} />
          </div>
        </SettingsCard>
        <SettingsCard title="LINE Integration" action={edit("line")}>
          <div className="flex items-start gap-4">
            <QrThumb src={b.lineOa.qrImageDataUrl} alt="LINE QR" />
            <InfoGrid lg one className="min-w-0 flex-1" rows={[
              { icon: MessageCircleIcon, label: tx("สถานะ"), value: <Pill tone={b.lineOaConnected ? "green" : "gray"}>{b.lineOaConnected ? tx("เชื่อมต่อแล้ว") : tx("ยังไม่เชื่อมต่อ")}</Pill> },
              { icon: AtSignIcon, label: "Basic ID", value: b.lineOa.botBasicId || <NotSet what="Basic ID" />, action: b.lineOa.botBasicId ? { kind: "copy", text: b.lineOa.botBasicId } : undefined },
              { icon: LinkIcon, label: tx("ลิงก์เพิ่มเพื่อน"), value: b.lineOa.addFriendUrl || <NotSet what="ลิงก์เพิ่มเพื่อน" />, action: b.lineOa.addFriendUrl ? { kind: "copy", text: b.lineOa.addFriendUrl } : undefined },
            ]} />
          </div>
        </SettingsCard>
        <SettingsCard title={tx("เวลาเปิด-ปิด & วันหยุด")} action={edit("scheduling")}>
          <InfoGrid lg one rows={[
            ...hourRuns.map((r) => ({ icon: ClockIcon, label: tx("เวลาเปิด-ปิด"), value: <span className="flex justify-between gap-3"><span>{r.label}</span><span className={cn("tabular-nums", !r.text && "text-muted-foreground")}>{r.text ?? tx("ปิด")}</span></span> })),
            ...(headPeriod ? [{ icon: SunIcon, label: tx("ช่วงเวลาพิเศษ ({0})", [b.specialPeriods.length]), value: (
              <span className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  <span>{nm(headPeriod.name)}</span>
                  {restPeriods.length > 0 && (
                    <HoverCard>
                      <HoverCardTrigger render={<span className="ml-2 cursor-default text-muted-foreground underline decoration-dotted underline-offset-4" />}>{tx("+อีก {0} ช่วง", [restPeriods.length])}</HoverCardTrigger>
                      <HoverCardContent align="start" className="grid w-max max-w-[min(34rem,90vw)] grid-cols-[minmax(7rem,auto)_auto_auto_auto_auto_3.5rem] items-center gap-x-2.5 gap-y-1.5 px-4 py-3 text-sm">
                        {sortedPeriods.map((p) => (
                          <span key={p.id} className="col-span-6 grid grid-cols-subgrid items-center">
                            <span className="mr-2.5 truncate font-medium">{nm(p.name)}</span>
                            <span className="text-right tabular-nums">{fmtDate(p.from, { year: true })}</span>
                            <span className="text-center">–</span>
                            <span className="text-right tabular-nums">{fmtDate(p.to, { year: true })}</span>
                            <span className="ml-2.5 text-xs tabular-nums">{countdownText(p)}</span>
                            <span className="ml-2.5 text-right text-xs text-muted-foreground">{!p.active && tx("ปิดอยู่")}</span>
                          </span>
                        ))}
                      </HoverCardContent>
                    </HoverCard>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {headPeriod.to >= todayS && <span className="text-xs text-muted-foreground">{headPeriod.from <= todayS ? tx("กำลังอยู่ในช่วงนี้") : <SpanTip days={daysBetween(todayS, headPeriod.from)} phrase="เริ่มอีก {0}" date={headPeriod.from} />}</span>}
                  {!headPeriod.active && <span className="text-xs text-muted-foreground">{tx("ปิดอยู่")}</span>}
                  <span>{fmtDate(headPeriod.from, { year: true })} – {fmtDate(headPeriod.to, { year: true })}</span>
                </span>
              </span>) }] : []),
          ]} />
        </SettingsCard>
        <SettingsCard title={tx("วิชา ระดับชั้น & แพ็กเกจ")} action={edit("catalog")}>
          <InfoGrid lg one rows={[
            { icon: BookOpenIcon, label: tx("วิชา ({0})", [b.subjects.length]), value: <span className="whitespace-normal">{b.subjects.join(", ") || <NotSet what="วิชา" />}</span> },
            { icon: GraduationCapIcon, label: tx("ระดับชั้น ({0})", [b.grades.length]), value: <span className="whitespace-normal">{b.grades.join(", ") || <NotSet what="ระดับชั้น" />}</span> },
            { icon: PackageIcon, label: tx("แพ็กเกจ"), value: <span className="whitespace-normal">{[...b.packageDurations.hour.map((h) => `${h} ชม.`), ...b.packageDurations.week.map((w) => `${w} สัปดาห์`), tx("รายเดือน")].join(", ")}</span> },
          ]} />
        </SettingsCard>
        <SettingsCard title={tx("ค่าธรรมเนียม & โปรโมชัน")} action={edit("fees")}>
          <InfoGrid lg one rows={[
            ...b.fees.map((f) => ({ icon: WalletIcon, label: tx("ค่าธรรมเนียม"), value: <span className="flex justify-between gap-3"><span>{nm(f.name)}</span><span className="tabular-nums">{fmtMoney(f.price)}</span></span> })),
            ...(b.fees.length ? [] : [{ icon: WalletIcon, label: tx("ค่าธรรมเนียม"), value: <NotSet what="ค่าธรรมเนียม" /> }]),
            { icon: TagIcon, label: tx("โปรโมชันที่เปิดอยู่"), value: <span className="whitespace-normal">{b.promotions.filter((p) => p.active).map((p) => `${p.name} · ${p.type === "pct" ? `${p.value}%` : p.type === "bonus_hours" ? `+${p.value} ${tx("ชม.")}` : fmtMoney(p.value)}`).join(", ") || <NotSet what="โปรโมชัน" />}</span> },
          ]} />
        </SettingsCard>
        <SettingsCard title={tx("ฟอร์ม")} action={edit("forms")}>
          <InfoGrid lg one rows={[
            { icon: FileTextIcon, label: tx("ฟอร์มที่เปิดใช้"), value: [["test", "Test"], ["trial", "Trial"], ["enroll", "Enroll"], ["exit", "Quit"], ["survey", "NPS"]].filter(([k]) => formEnabled(b, k)).map(([, n]) => n).join(" · ") || <NotSet what="ฟอร์ม" /> },
            { icon: MegaphoneIcon, label: tx("รู้จักเราจากช่องทางไหน"), value: <span className="whitespace-normal">{b.sourceOptions?.length ? b.sourceOptions.join(", ") : <span className="text-muted-foreground">{tx("ใช้ 7 ช่องทางมาตรฐาน")}</span>}</span> },
          ]} />
        </SettingsCard>
        <SettingsCard title={tx("บุคลากร ({0} คน)", [people.length])} action={<Button size="xs" variant="outline" nativeButton={false} render={<Link href="/staff" />}><ExternalLinkIcon /> {tx("ไปที่บุคลากร")}</Button>}>
          <InfoGrid lg one rows={[{ icon: UsersIcon, label: tx("บุคลากร"), value: <span className="line-clamp-3 whitespace-normal">{people.map((x) => x.nickname).join(", ") || <NotSet what="บุคลากร" />}</span> }]} />
        </SettingsCard>
        <BranchAiHelper branch={b} />
      </div>
    </div>
  )
}

export function BankTab({ branch }: { branch: Branch }) {
  // owner 2026-11-24: bank accounts are managed in ONE place — Settings › System › การเงิน (Director). This tab only shows what this branch uses.
  const memo = useStore((s) => s.system.invoiceMemos[branch.brand])
  const ba = branch.bankAccount
  return (
    <div className="space-y-4">
      <SettingsCard title={tx("บัญชีธนาคาร")} hint={tx("บัญชีที่สาขานี้ใช้บนใบแจ้งหนี้ — จัดการที่ Settings → System → การเงิน (Bank Account) ที่เดียว")}
        action={<Button size="xs" variant="outline" nativeButton={false} render={<Link href="/settings?view=system" />}>{tx("แก้ที่ Settings → System")}</Button>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <InfoRow label={tx("ธนาคาร")}>{[ba.bank, ba.branchName].filter(Boolean).join(" · ") || "—"}</InfoRow>
          <InfoRow label={tx("เลขบัญชี")}>{ba.number || "—"}</InfoRow>
          <InfoRow label={tx("ชื่อบัญชี")}>{ba.name || "—"}</InfoRow>
          <InfoRow label="QR">{ba.qrImage ? tx("QR ที่อัปโหลด") : ba.promptPayId ? tx("QR จาก PromptPay ID") : tx("ไม่มี QR บนใบแจ้งหนี้")}</InfoRow>
        </div>
        {ba.qrImage && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL
          <img src={ba.qrImage} alt="QR" className="mt-3 size-28 rounded-xl border bg-white object-contain" />
        )}
      </SettingsCard>
      <SettingsCard title="Invoice Memo" hint={tx("ใช้ร่วมกันทุกสาขาของแบรนด์ {0} — พิมพ์ในช่อง Memo ของใบแจ้งหนี้ใหม่ทุกใบ (แก้เฉพาะใบได้)", [tx(BRAND_LABEL[branch.brand])])}
        action={<Button size="xs" variant="outline" nativeButton={false} render={<Link href="/settings?view=system" />}>{tx("แก้ที่ Settings → System")}</Button>}>
        <p className="rounded-lg bg-muted/50 p-3 text-sm whitespace-pre-wrap">{memo || <span className="text-muted-foreground">{tx("ยังไม่ได้ตั้ง Memo ของแบรนด์นี้")}</span>}</p>
      </SettingsCard>
    </div>
  )
}

interface LineStatus {
  configured: boolean
  connected?: boolean
  displayName?: string
  basicId?: string
  maskedToken?: string
  error?: string
  /** where LINE sends events right now + whether "Use webhook" is on (owner 2026-10-15) */
  webhook?: string | null
  webhookActive?: boolean
  publicUrl?: string | null
}

/** Non-secret identity lives in branch settings; Channel Secret / Access Token stay server-side (.env.local)
 *  and this tab only reads back a status summary from GET /api/line/status. */
export function LineTab({ branch }: { branch: Branch }) {
  const { b, setB, dirty, reset, save } = useBranchDraft(branch, ["lineOa"])
  const [status, setStatus] = useState<LineStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const setConnected = useStore((s) => s.setLineOaConnected)
  // owner 2026-10-15: `npm run line` sets the webhook by itself — this shows the one LINE really uses
  const webhookUrl = status?.webhook ?? (status?.publicUrl ? `${status.publicUrl}/api/line/webhook` : typeof window !== "undefined" ? `${window.location.origin}/api/line/webhook` : "/api/line/webhook")
  const lo = b.lineOa
  const setLo = (patch: Partial<Branch["lineOa"]>) => setB({ ...b, lineOa: { ...lo, ...patch } })

  const fetchStatus = () =>
    fetch("/api/line/status")
      .then((r) => r.json())
      .then((data: LineStatus) => { setStatus(data); setConnected(b.id, !!data.connected) })
      .catch(() => setStatus({ configured: false, error: tx("เรียก /api/line/status ไม่ได้") }))
      .finally(() => setLoading(false))
  useEffect(() => { fetchStatus() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
    <SettingsCard title="LINE Integration" hint={tx("LINE OA ของสาขานี้ — ใช้ส่งสรุปการเรียน/ใบแจ้งหนี้/ใบเสร็จถึงผู้ปกครอง และผูกผู้ปกครองด้วย link code · 1 Messaging API channel ต่อสาขา")}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {loading ? (
          <Pill tone="gray"><LoaderCircleIcon className="size-3 animate-spin" />  {tx("กำลังตรวจสอบ...")}</Pill>
        ) : status?.connected ? (
          <Pill tone="green"><CheckCircle2Icon className="size-3" />  {tx("เชื่อมต่อแล้ว —")} {status.displayName} ({status.basicId})</Pill>
        ) : status?.configured ? (
          <Pill tone="red">{tx("ตั้งค่าไว้แต่เชื่อมไม่สำเร็จ —")} {status.error}</Pill>
        ) : (
          <Pill tone="gray">{tx("ยังไม่ได้ตั้งค่าฝั่ง Server")}</Pill>
        )}
        {status?.maskedToken && <span className="text-xs text-muted-foreground">Token {status.maskedToken}</span>}
        <Button size="xs" variant="ghost" onClick={() => { setLoading(true); fetchStatus() }} disabled={loading}>{tx("Verify อีกครั้ง")}</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Channel ID"><Input value={lo.channelId} onChange={(e) => setLo({ channelId: e.target.value })} placeholder={tx("จาก LINE Developers console")} /></Field>
        <Field label={tx("Basic ID (ผู้ปกครองเห็น)")}><Input value={lo.botBasicId} onChange={(e) => setLo({ botBasicId: e.target.value })} placeholder="@abcplex" /></Field>
        <Field label={tx("Add-friend URL (QR/ลิงก์สำหรับผู้ปกครอง)")} className="sm:col-span-2"><Input value={lo.addFriendUrl} onChange={(e) => setLo({ addFriendUrl: e.target.value })} placeholder="https://line.me/R/ti/p/@xxxx" /></Field>
        <Field label={tx("รูป QR (พิมพ์บนใบแจ้งหนี้ — เว้นว่าง = ไม่แสดง QR)")} className="sm:col-span-2">
          <div className="flex items-center gap-3">
            {lo.qrImageDataUrl ? (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={lo.qrImageDataUrl} alt="LINE QR" className="size-20 rounded-lg border object-contain" />
                <Button size="icon-s" variant="destructive" className="absolute -top-1.5 -right-1.5 rounded-full" aria-label={tx("ลบ QR")} onClick={() => setLo({ qrImageDataUrl: undefined })}><XIcon /></Button>
              </div>
            ) : (
              <label className="flex size-20 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-muted-foreground hover:bg-muted/50">
                <UploadIcon className="size-4" /><span className="text-2xs">{tx("อัปโหลด")}</span>
                <Input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  if (file.size > 5 * 1024 * 1024) return report({ ok: false, error: tx("ไฟล์ต้องไม่เกิน 5 MB") }, "")
                  const reader = new FileReader()
                  reader.onload = () => setLo({ qrImageDataUrl: reader.result as string })
                  reader.readAsDataURL(file)
                }} />
              </label>
            )}
            <p className="text-xs text-muted-foreground">{tx("PNG/JPG/WEBP/GIF ไม่เกิน 5 MB")}</p>
          </div>
        </Field>
        <Field label={tx("Webhook URL — ตั้งให้อัตโนมัติเมื่อรัน npm run line")} className="sm:col-span-2">
          <div className="flex gap-1.5">
            <Input value={webhookUrl} readOnly className="font-mono text-muted-foreground" />
            <Button size="icon-s" variant="outline" aria-label={tx("คัดลอก")} onClick={() => { navigator.clipboard.writeText(webhookUrl); report({ ok: true, value: undefined }, tx("คัดลอกแล้ว")) }}><CopyIcon /></Button>
          </div>
          {status?.webhook && <p className={cn("mt-1 text-xs", status.webhookActive ? "text-success" : "text-warning")}>{status.webhookActive ? tx("LINE ส่งข้อความเข้ามาที่นี่อยู่") : tx("ยังไม่ได้เปิด Use webhook ใน LINE Developers")}</p>}
        </Field>
      </div>
      <Alert className="mt-4">
        <ShieldAlertIcon />
        <AlertTitle>{tx("Channel Secret / Access Token ตั้งที่ไฟล์ .env.local ฝั่ง Server เท่านั้น")}</AlertTitle>
        <AlertDescription>{tx("ค่านี้ส่งข้อความแทน OA ได้ จึงไม่เก็บในเบราว์เซอร์ — ใน Staging ช่องนี้เป็น \"•••• saved\" ที่ Dev เก็บฝั่ง Server เช่นกัน")}</AlertDescription>
      </Alert>
      <SaveRow dirty={dirty} onReset={reset} onSave={() => save(tx("บันทึก LINE Integration แล้ว"))} />
    </SettingsCard>
    <RichMenuCard branch={branch} />
    </div>
  )
}

export function StaffTab({ branch }: { branch: Branch }) {
  const staff = useStore((s) => s.staff).filter((x) => x.active && x.branchIds.includes(branch.id))
  return (
    <SettingsCard title={tx("บุคลากร ({0})", [staff.length])} hint={tx("ครู แอดมิน และผู้จัดการที่ประจำสาขานี้ — แก้ไข/เพิ่มคนที่เมนูบุคลากร")}
      action={<Button size="xs" variant="outline" nativeButton={false} render={<Link href="/staff" />}><ExternalLinkIcon />  {tx("ไปที่บุคลากร")}</Button>}>
      <div className="divide-y rounded-2xl border">
        {staff.map((x) => (
          <div key={x.id} className="flex flex-wrap items-center gap-2 p-2.5 text-sm">
            <span className="font-medium">{nm(x.name)}</span>
            <span className="text-muted-foreground">&quot;{nm(x.nickname)}&quot;</span>
            {x.email && <span className="text-xs text-muted-foreground">{x.email}</span>}
            <span className="ml-auto flex flex-wrap gap-1">
              {x.roles.map((r) => <Pill key={r} tone="blue">{ROLE_LABEL[r]}</Pill>)}
              {x.subjects.map((s) => <Pill key={s}>{s}</Pill>)}
            </span>
          </div>
        ))}
      </div>
    </SettingsCard>
  )
}

/** จังหวัดของสาขา — shown with the branch name everywhere ("ทองหล่อ · BKK"), owner 2026-09-30 */
export function ProvinceField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label={tx("จังหวัด * (รหัส)")}>
      <Input list="province-codes" value={value} maxLength={4} onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} placeholder="BKK" />
      <p className="mt-1 text-xs text-muted-foreground">{nm(KNOWN_PROVINCES[value]) || tx("BKK = กรุงเทพฯ · CBR = ชลบุรี · จังหวัดใหม่พิมพ์รหัสเองได้")}</p>
      <datalist id="province-codes">{Object.entries(KNOWN_PROVINCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</datalist>
    </Field>
  )
}

/** owner 2026-10-15: each branch chooses whether it uses Nock (the AI helper) — switching saves right away */
/** A 64px QR thumbnail, or a plain "not uploaded yet" so the admin sees what is missing (owner 2026-12-08) */
function QrThumb({ src, alt }: { src?: string; alt: string }) {
  return src
    ? <img src={src} alt={alt} className="size-16 shrink-0 rounded-lg border bg-white object-contain" />
    : <span className="grid size-16 shrink-0 place-items-center rounded-lg border border-dashed px-1 text-center text-2xs leading-tight text-muted-foreground">{tx("ยังไม่ได้อัปโหลด")}</span>
}

function BranchAiHelper({ branch }: { branch: Branch }) {
  const saveBranch = useStore((s) => s.saveBranch)
  const systemOn = useStore((s) => s.system.aiHelper !== false)
  const on = branch.aiHelper !== false
  return (
    <SettingsCard title={tx("AI Helper (Nock)")}
      hint={systemOn ? tx("ผู้ช่วย Nock ที่มุมจอ — เลือกได้ว่าสาขานี้จะใช้หรือไม่ใช้ · ปิดแล้วทุกคนที่ทำงานในสาขานี้จะไม่เห็นปุ่ม Nock") : tx("ปิดทั้งระบบอยู่ที่ Settings › ระบบ › AI (Nock) — เปิดที่นั่นก่อน สาขานี้จึงจะใช้ได้")}
      action={<Switch checked={on && systemOn} disabled={!systemOn} aria-label={tx("เปิด/ปิด AI Helper ของสาขานี้")}
        onCheckedChange={(v) => report(saveBranch({ ...branch, aiHelper: v }), v ? tx("เปิด AI Helper ของสาขานี้แล้ว") : tx("ปิด AI Helper ของสาขานี้แล้ว"))} />}>
      <p className="text-sm text-muted-foreground">{!systemOn ? tx("ปิดทั้งระบบ") : on ? tx("เปิดอยู่ — คนในสาขานี้เห็น Nock ที่มุมจอ") : tx("ปิดอยู่ — คนในสาขานี้ไม่เห็น Nock")}</p>
    </SettingsCard>
  )
}
