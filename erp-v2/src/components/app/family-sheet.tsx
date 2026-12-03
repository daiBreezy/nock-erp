"use client"

import { useState } from "react"
import { ContactJump } from "@/components/app/contact-jump"
import { ArchiveIcon, ArchiveRestoreIcon, CakeIcon, ChevronDownIcon, ReceiptIcon, SmartphoneIcon, Trash2Icon, UsersIcon, UsersRoundIcon, PencilIcon, UserPlusIcon, CreditCardIcon } from "lucide-react"
import { ParentPreview } from "@/components/parent/parent-preview"
import { tx } from "@/lib/i18n"
import { ActivityTab } from "@/components/dashboard/activity-box"
import { Pill } from "@/components/app/badges"
import { tagInk } from "@/components/app/tags"
import { avatarTone, initial } from "@/components/app/subject-color"
import { MathGate } from "@/components/app/math-gate"
import { ReasonChipsDialog } from "@/components/app/reason-chips-dialog"
import { reasonsForFamily } from "@/domain/rules/loss"
import { StudentPanelContent } from "@/components/app/student-sheet"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { startFamilySet } from "@/lib/family-set"
import { Tabs } from "@/components/app/page-layout"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { FamilyBillingTab, FamilyClassTab, FamilyOverview, FamilyNotesTab } from "@/components/app/family-tabs"
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { can } from "@/domain/rules/permissions"
import { creditCourseOn } from "@/domain/rules/credit"
import { CreditCourseDialog } from "@/components/billing/credit-course-dialog"
import { EntityPanel, PanelBody, PanelFooter, PanelForm, PanelMore } from "./form-shell"
import { FamilyForm, type FamilyFormOnly } from "./family-form"
import { FamilyEditItems, type EditTarget } from "./family-edit-menu"
import { FamilyForms } from "@/components/forms/family-forms"
import { StudentExams } from "@/components/exams/student-exams"
import { FamilyInfoTab } from "@/components/app/family-info-tab"
import { isNewcomer } from "@/domain/rules/form-hub"
import { InfoTip } from "@/components/app/info-tip"
import { toDateStr } from "@/domain/dates"
import { familyStatus } from "@/domain/rules/attendance"
import { birthdaysToday, mainLineAccount, familyDisplay, familyCore } from "@/domain/rules/people"
import { STATUS_PILL } from "@/components/app/student-status"
import { useEntitlements, useNow } from "@/lib/hooks"
import type { ID } from "@/domain/types"
import { report } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import * as Survey from "@/domain/rules/survey"

export type FamilyTab = "overview" | "info" | "billing" | "courses" | "exams" | "notes" | "activity" | "forms"

/**
 * Family detail panel: overview snapshot · family info (family / guardians / students) · billing · class · notes · forms.
 * LINE: no link code any more (owner 2026-11-20) — a LINE account the admin pulls into this family from the Inbox is linked at once.
 * Shared by /families and the Inbox side-panel button so a family's contact info lives in exactly one
 * place, never a second hand-rolled summary that can drift out of sync with it.
 */
export function FamilySheet({ id: target, onClose, initialTab }: { id: ID | "new" | null; onClose: () => void; /** which tab opens first — unset: ภาพรวม */ initialTab?: FamilyTab }) {
  // owner 2026-10-09: View → แก้ไข → back in the same panel; "new" opens the empty form and becomes the view once saved
  const [createdId, setCreatedId] = useState<ID | "new" | null>(null)
  const [editing, setEditing] = useState(target === "new")
  // owner 2026-11-25: edit ONE person / the family's own details (the “แก้ไข” menu asks who)
  const [editOnly, setEditOnly] = useState<FamilyFormOnly | undefined>()
  const [studentEdit, setStudentEdit] = useState(false)
  const id = target === "new" ? createdId : target
  const f = useStore((s) => s.families.find((x) => x.id === id))
  const kids = useStore((s) => s.students).filter((s) => s.familyId === id)
  // owner 2026-12-03: the guardian's latest NPS answer sits in the header — how they see us right now
  const npsAns = useStore((s) => s.surveyResponses).filter((r) => r.familyId === id && Survey.isCurrent(r) && r.answers.nps !== null).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0]
  const lineConvs = useStore((s) => s.conversations)
  // owner 2026-11-20: Inbox talks to ONE person — the chat button opens the main contact's chat (else any chat of the family)
  const mainAccount = f ? mainLineAccount(f) : undefined
  const conv = lineConvs.find((c) => c.familyId === id && !!mainAccount && c.id === `line_${mainAccount}`) ?? lineConvs.find((c) => c.familyId && c.familyId === id)
  const me = useStore((s) => s.me())
  const archive = useStore((s) => s.archiveFamily)
  const restore = useStore((s) => s.restoreFamily)
  const del = useStore((s) => s.deleteFamily)
  const [studentOpen, setStudentOpenRaw] = useState<ID | null>(null)
  const setStudentOpen = (v: ID | null) => { setStudentOpenRaw(v); if (!v) setStudentEdit(false) }
  const pick = (t: EditTarget) => {
    if (t.kind === "student") { setStudentEdit(true); setStudentOpenRaw(t.id); return }
    if (t.kind === "newStudent") { setStudentOpenRaw("new" as ID); return }
    setEditOnly(t.kind === "family" ? "family" : t.kind === "newParent" ? "newParent" : { parent: t.index }); setEditing(true)
  }
  // owner 2026-11-20: the family panel is a workplace, not a card — สมาชิก · ใบแจ้งหนี้ · คอร์ส · ฟอร์ม (it used to show only people, so the work on invoices disappeared)
  const [tab, setTab] = useState<FamilyTab>(initialTab ?? "overview")
  const [invoice, setInvoice] = useState<ID | "new" | null>(null)
  const [invoiceFor, setInvoiceFor] = useState<ID | undefined>()
  const allInvoices = useStore((s) => s.invoices)
  const setEnrollWaiting = useStore((s) => s.setEnrollWaiting)
  const formActions = { onGoBilling: () => setTab("billing"), onOpenInvoice: (iid: ID) => setInvoice(iid), onOpenStudent: (sid: ID) => setStudentOpen(sid) }
  // owner 2026-11-26: the Enroll Form is for a newcomer only (no paid invoice yet) — an existing customer's menu has no enroll option
  const newKids = kids.filter((k) => !k.archived && isNewcomer(k.id, allInvoices))
  const [parentApp, setParentApp] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [ccFor, setCcFor] = useState<ID | null>(null)
  const ccOn = creditCourseOn(useStore((s) => s.system.settings))
  const lossReasons = useStore((s) => s.system.lossReasons)
  const [deleting, setDeleting] = useState(false)
  const manage = can(me, "family.manage")
  // owner 2026-11-20: next to the name — "Active" while ANY child is still Active · a small cake on anyone's birthday (a guardian or a child)
  const ents = useEntitlements()
  const leaves = useStore((s) => s.leaves)
  const renewalDays = useStore((s) => s.system.settings.renewalDaysBefore)
  const today = toDateStr(useNow())
  const famStatus = f ? familyStatus(f, kids, ents, leaves, today, renewalDays) : "inactive"
  const bdayNames = f ? birthdaysToday(f, kids, today) : []
  return (
    <>
      {parentApp && f && <ParentPreview family={f} onClose={() => setParentApp(false)} />}
      <EntityPanel open={target !== null} onClose={onClose} wide={!!studentOpen}>
          {studentOpen ? (
            // owner 2026-11-20: a child opens IN PLACE — this same panel swaps to the student (Back returns here), no second sheet on top
            <StudentPanelContent studentId={studentOpen} familyId={f?.id} startEditing={studentEdit} onClose={() => setStudentOpen(null)} back={f ? { label: familyDisplay(f.name), onBack: () => setStudentOpen(null) } : undefined} />
          ) : editing ? (
            <PanelForm>
              <FamilyForm key={`${f?.id ?? "new"}-${JSON.stringify(editOnly ?? "all")}`} family={f} only={editOnly} onClose={() => { setEditOnly(undefined); if (f) setEditing(false); else onClose() }}
                onSaved={(saved) => { if (target === "new") setCreatedId(saved.id); setEditOnly(undefined); setEditing(false) }} />
            </PanelForm>
          ) : f && (
            <>
              <SheetHeader className="shrink-0 gap-3 border-b pb-0">
                {/* owner 2026-11-20: like the Inbox chat header — the type is a quiet grey word under the name, not a pill */}
                {/* owner 2026-11-20: the thumb belongs in the Header — like the student and the lead: thumb · name · one quiet line (type · children · main parent) */}
                <div className="flex items-center gap-3 pr-10">
                  <span className={cn("grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold", avatarTone(f.id))}>{initial(familyCore(f.name))}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <SheetTitle className="truncate text-lg">{/* owner 2026-11-24: always "[name] Family" — no Thai "ครอบครัว" prefix */}{familyDisplay(f.name)}{f.nameEn && <span className="ml-1.5 font-normal text-muted-foreground">({f.nameEn})</span>}</SheetTitle>
                      <Pill tone={STATUS_PILL[famStatus].tone}>{STATUS_PILL[famStatus].label}</Pill>
                      {bdayNames.length > 0 && <span title={`${tx("วันเกิดวันนี้")}: ${bdayNames.join(", ")}`} className={cn("inline-grid size-5 shrink-0 place-items-center opacity-70", tagInk("birthday", "today"))}><CakeIcon className="size-4" aria-label={tx("วันเกิดวันนี้")} /></span>}
                    </div>
                    {/* h-5 = the same line height as the student's (its status pills / ⓘ are 20px) — the two panel headers are the same height (owner 2026-11-20) */}
                    <SheetDescription className="mt-0.5 flex h-5 flex-wrap items-center gap-x-1.5 overflow-hidden text-xs">
                      <span className="inline-flex items-center gap-1"><UsersIcon className="size-3" /> {f.archived ? `เก็บเข้าคลัง · ${f.archived.reason}` : tx("ลูก {0} คน", [kids.length])}</span>
                      {npsAns && (() => {
                        const n = npsAns.answers.nps as number, g = Survey.npsGroup(n)
                        return <Pill tone={g === "promoter" ? "green" : g === "passive" ? "amber" : "red"} title={tx("คะแนนแนะนำ (NPS) จากผู้ปกครอง ปี {0} · {1}", [npsAns.year + 543, g === "promoter" ? tx("แนะนำ") : g === "passive" ? tx("เฉยๆ") : tx("ไม่แนะนำ")])}>NPS {n}</Pill>
                      })()}
                    </SheetDescription>
                  </div>
                </div>
                <Tabs className="-mx-4 border-b-0 px-3" value={tab} onChange={setTab} options={[
                  { value: "overview", label: tx("ภาพรวม") },
                  { value: "info", label: tx("ข้อมูลครอบครัว") },
                  { value: "billing", label: tx("การเงิน") },
                  { value: "courses", label: tx("คลาส") },
                  { value: "exams", label: tx("ผลสอบ") },
                  { value: "notes", label: tx("โน้ต") },
                  { value: "activity", label: tx("ความเคลื่อนไหว") },
                  { value: "forms", label: tx("ฟอร์มทั้งหมด") },
                ]} />
              </SheetHeader>
              <PanelBody>
                {tab === "overview" && <FamilyOverview family={f} kids={kids} onOpen={setStudentOpen} onGoBilling={() => setTab("billing")} onGoto={setTab} formActions={formActions} />}
                {tab === "info" && <FamilyInfoTab f={f} kids={kids} onOpenStudent={setStudentOpen} onAddParent={() => pick({ kind: "newParent" })} onGoBilling={() => setTab("billing")} />}
                {tab === "billing" && <FamilyBillingTab kids={kids} />}
                {tab === "courses" && <FamilyClassTab kids={kids} />}
                {tab === "exams" && <StudentExams students={kids} />}
                {tab === "notes" && <FamilyNotesTab kids={kids} />}
                {tab === "activity" && <ActivityTab scope={{ familyId: f.id }} />}
                {tab === "forms" && <FamilyForms family={f} actions={formActions} />}
              </PanelBody>
              {/* Bottom = actions (owner 2026-10-09) · NEGATIVE-ACTIONS.md §2–3: archive / restore / delete */}
              {/* owner 2026-11-20: Bottom = ⋯ on the left (view as parent · edit · archive · delete), the one main action on the right (new invoice → pick a child or the whole family) */}
              <PanelFooter>
                <PanelMore items={[
                  // owner 2026-11-25: “แก้ไข” lives in ⋯ and asks WHO (family details · a guardian · a child) before opening anything
                  { label: tx("แก้ไขข้อมูลครอบครัว"), icon: PencilIcon, onClick: () => undefined, sub: <FamilyEditItems family={f} kids={kids} onPick={pick} /> },
                  // CC: moved here from the overview (owner 2026-12-03: same as the student panel) — asks which child
                  manage && !f.archived && ccOn && kids.length > 0 && { label: "เพิ่มคอร์ส (Credit)", icon: CreditCardIcon, onClick: () => undefined, sub: <DropdownMenuGroup><DropdownMenuLabel>{tx("ให้ใคร?")}</DropdownMenuLabel>{kids.map((k) => <DropdownMenuItem key={k.id} onClick={() => setCcFor(k.id)}>{k.nickname} · {k.grade}</DropdownMenuItem>)}</DropdownMenuGroup> },
                  { label: "ดูแบบผู้ปกครอง", icon: SmartphoneIcon, onClick: () => setParentApp(true) },
                  manage && !f.archived && { label: "เก็บเข้าคลัง", icon: ArchiveIcon, destructive: true, onClick: () => setArchiving(true) },
                      manage && !f.archived && { label: "ลบถาวร", icon: Trash2Icon, destructive: true, disabled: kids.length > 0, title: kids.length > 0 ? "ครอบครัวนี้มีนักเรียนผูกอยู่ — เก็บเข้าคลังแทน" : undefined, onClick: () => setDeleting(true) },
                ]} />
                <ContactJump kind="family" id={f.id} conversationId={conv?.id} className="ml-auto rounded-full" />
                {manage && f.archived && <Button variant="outline" onClick={() => report(restore(f.id), "เอาครอบครัวกลับจากคลังแล้ว")}><ArchiveRestoreIcon /> เอากลับจากคลัง</Button>}
                {!f.archived && can(me, "billing.manage") && kids.length > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="outline" />}><ReceiptIcon /> {tx("ออกใบแจ้งหนี้")} <ChevronDownIcon /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="top" className="w-max min-w-64">
                      <DropdownMenuGroup>
                        <DropdownMenuLabel className="flex items-center gap-1.5">{tx("ออกใบแจ้งหนี้เท่านั้น")} <InfoTip title={tx("ออกใบแจ้งหนี้เท่านั้น")} text={tx("ส่งเฉพาะใบแจ้งหนี้ให้ผู้ปกครอง\nใช้กับลูกค้าเดิม · ต่ออายุ · ซื้อคอร์สเพิ่ม")} /></DropdownMenuLabel>
                      {kids.map((k) => <DropdownMenuItem key={k.id} onClick={() => { setInvoiceFor(k.id); setInvoice("new") }}>{k.nickname} · {k.grade}</DropdownMenuItem>)}
                        {kids.length > 1 && (
                          <DropdownMenuItem onClick={() => { const r = startFamilySet({ familyId: f.id }); if (report(r, "สร้างชุดครอบครัวแล้ว — เติมคอร์สให้ลูกแต่ละคน")) { setInvoiceFor(undefined); setInvoice(r.value.firstId) } }}><UsersRoundIcon /> {tx("ทั้งครอบครัว")} ({kids.length} {tx("คน")})</DropdownMenuItem>
                        )}
                      </DropdownMenuGroup>
                      {/* owner 2026-11-26: only a Lead / a newly enrolling child (no paid invoice yet) can have an Enroll Form */}
                      {newKids.length > 0 && <>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          <DropdownMenuLabel className="flex items-center gap-1.5">{tx("ออกใบแจ้งหนี้ + Enroll Form")} <InfoTip title={tx("ออกใบแจ้งหนี้ + Enroll Form")} text={tx("สำหรับ Lead และนักเรียนสมัครใหม่\nผู้ปกครองได้ลิงก์เดียว: กรอกใบสมัคร · ดูใบแจ้งหนี้ · แนบสลิป\nส่งได้เมื่อใบอนุมัติและออกเลข Official แล้ว")} /></DropdownMenuLabel>
                        {newKids.map((k) => <DropdownMenuItem key={`en-${k.id}`} onClick={() => { setEnrollWaiting(f.id, true); setInvoiceFor(k.id); setInvoice("new") }}><UserPlusIcon /> {k.nickname} · {k.grade}</DropdownMenuItem>)}
                          {newKids.length > 1 && (
                            <DropdownMenuItem onClick={() => { setEnrollWaiting(f.id, true); const r = startFamilySet({ familyId: f.id }); if (report(r, "สร้างชุดครอบครัวแล้ว — เติมคอร์สให้ลูกแต่ละคน")) { setInvoiceFor(undefined); setInvoice(r.value.firstId) } }}><UsersRoundIcon /> {tx("ทั้งครอบครัว")} ({newKids.length} {tx("คน")})</DropdownMenuItem>
                          )}
                        </DropdownMenuGroup>
                      </>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </PanelFooter>
              {ccFor && <CreditCourseDialog studentId={ccFor} onClose={() => setCcFor(null)} />}
              <ReasonChipsDialog open={archiving} title={`เก็บครอบครัว “${familyDisplay(f.name)}” เข้าคลัง`} description={tx("ครอบครัวจะหายจากลิสต์ปกติแต่ประวัติยังอยู่ — Inbox ยังคุยกับผู้ปกครองได้ · เอากลับมาได้")}
                options={reasonsForFamily(lossReasons).map((r) => ({ id: r.id, label: r.label }))} remarkRequiredFor={["lr_other"]} confirmLabel={tx("เก็บเข้าคลัง")} destructive
                onConfirm={(p) => report(archive(f.id, p.remark ? `${p.label} · ${p.remark}` : p.label), "เก็บครอบครัวเข้าคลังแล้ว")} onClose={() => setArchiving(false)} />
              <MathGate open={deleting} title={`ลบครอบครัว “${familyDisplay(f.name)}”`} warning="การลบนี้ย้อนกลับไม่ได้ — ครอบครัวนี้ยังไม่มีนักเรียนผูกอยู่" onConfirm={() => { if (report(del(f.id), "ลบครอบครัวแล้ว")) onClose() }} onClose={() => setDeleting(false)} />
            </>
          )}
      </EntityPanel>
      {invoice && <InvoiceSheet id={invoice} defaultStudentId={invoiceFor} onClose={() => { setInvoice(null); setInvoiceFor(undefined) }} />}
    </>
  )
}
