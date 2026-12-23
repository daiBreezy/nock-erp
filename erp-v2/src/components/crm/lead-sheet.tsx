"use client"

import { tx, nm } from "@/lib/i18n"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import {EntityPanel, PanelForm, PanelHeader } from "@/components/app/form-shell"
import { CoursePicker } from "@/components/billing/course-picker"
import { LeadDialog } from "./lead-dialog"
import { ContactJump } from "@/components/app/contact-jump"
import { Fragment, useEffect, useState } from "react"
import { SchoolPicker } from "@/components/app/school-picker"
import { BookOpenIcon, CheckCircle2Icon, CircleDotIcon, CircleIcon, CalendarPlusIcon, ChevronDownIcon, ClipboardListIcon, PlusIcon, TargetIcon, XIcon, ArchiveIcon, GraduationCapIcon, MessageCircleIcon, PhoneIcon, ReceiptIcon, RotateCcwIcon, SendIcon, StickyNoteIcon, UserCheckIcon, UsersRoundIcon, PencilIcon, UserPlusIcon, UsersIcon } from "lucide-react"
import { AssessmentNote } from "@/components/app/assessment-note"
import { Pill } from "@/components/app/badges"
import { LeadChildDialog } from "@/components/crm/lead-child-dialog"
import { PanelFooter, PanelMore } from "@/components/app/form-shell"
import { Tabs } from "@/components/app/page-layout"
import { CourseWishEditor, LeadParentCard, SentForms, useSentForms } from "./lead-form-block"
import { decideSend, FORM_LABEL } from "@/domain/rules/form-send"
import { revokeFormLink } from "@/lib/forms"
import { ReasonChipsDialog, type ReasonPick } from "@/components/app/reason-chips-dialog"
import { CANCEL_REASONS } from "@/domain/rules/form-hub"
import { FamilyInfoTab } from "@/components/app/family-info-tab"
import { FamilyForm, type FamilyFormOnly } from "@/components/app/family-form"
import { FamilyEditItems, type EditTarget } from "@/components/app/family-edit-menu"
import { NativeSelect } from "@/components/app/native-select"
import { gradeTone, avatarTone, initial, subjectColor } from "@/components/app/subject-color"
import { StudentSheet } from "@/components/app/student-sheet"
import { SendFormDialog } from "@/components/inbox/send-form-dialog"
import { FollowUpSection, LeadLostDialog, LostSummary } from "@/components/crm/lead-followups"
import { Input } from "@/components/ui/input"
import { sendEnrollForm, sendEnrollToChat } from "@/lib/forms"
import { Checkbox } from "@/components/ui/checkbox"
import { tagChip } from "@/components/app/tags"
import { classesOfCourse } from "@/domain/rules/catalog"
import { enrollClassOffers } from "@/domain/rules/forms"
import { SubmissionReviewCard } from "@/components/inbox/submission-review-card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CHANNEL_LABEL, followUpState, REACHED, RESULT_LABEL } from "@/domain/rules/loss"
import { SheetHeader } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { weekdayShort, fmtDate, fmtDateTime, toDateStr } from "@/domain/dates"
import { InvoiceRows, INV_STATUS } from "@/components/billing/invoice-rows"
import { startFamilySet } from "@/lib/family-set"
import { flatFromKids, interestCourseIdsFor, leadKids, BOARD_GROUPS, daysAgoLabel, groupOf, LEAD_SOURCE_LABEL, scheduleInfo, STAGE_FOR_GROUP, stageGroupLabel } from "@/domain/rules/crm"
import { can, canEditLead } from "@/domain/rules/permissions"
import { catalogInterests } from "@/domain/rules/catalog"
import type { CourseWish, Assessment, FormSubmission, FormType, ID, Lead, LeadKid, TargetSchool } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { InfoTip } from "@/components/app/info-tip"
import { leadClosing, type ClosingLink, type ClosingState } from "@/domain/rules/lead-closing"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { SpanTip } from "@/components/app/span-tip"

/**
 * Every side panel in the app follows the same 3-part shell: SheetHeader (pinned) → scrolling body →
 * SheetFooter (pinned CTA row) — see src/components/ui/sheet.tsx. Keep new sections in the body; the
 * footer is reserved for the sheet's primary action(s) so it never has to be hunted for while scrolling.
 */
/** owner 2026-10-09: View → แก้ไข → back in the same panel; "new" = the empty form, then the new lead's view */
export function LeadSheet({ leadId: target, onClose }: { leadId: ID | "new" | null; onClose: () => void }) {
  const [createdId, setCreatedId] = useState<ID | null>(null)
  const [editing, setEditing] = useState(target === "new")
  const id = target === "new" ? createdId : target
  const lead = useStore((s) => (id ? s.leads.find((x) => x.id === id) : undefined))
  return (
    // owner 2026-12-15: on a phone / tablet-portrait every panel is a bottom sheet (EntityPanel decides), not a full-screen right panel
    <EntityPanel open={target !== null} onClose={onClose} className="data-[side=right]:sm:max-w-lg">
      <>
        {editing ? (
          <PanelForm>
            <LeadDialog key={lead?.id ?? "new"} lead={lead} onClose={() => (lead ? setEditing(false) : onClose())}
              onSaved={(l) => { if (target === "new") setCreatedId(l.id); setEditing(false) }} />
          </PanelForm>
        ) : id && <Body id={id} onEdit={() => setEditing(true)} />}
      </>
    </EntityPanel>
  )
}

function Body({ id, onEdit }: { id: ID; onEdit: () => void }) {
  const lead = useStore((s) => s.leads.find((x) => x.id === id))
  return lead ? <LeadBody lead={lead} onEdit={onEdit} /> : null
}

function LeadBody({ lead, onEdit }: { lead: Lead; onEdit: () => void }) {
  const id = lead.id
  const [invoice, setInvoice] = useState<ID | "new" | null>(null)
  /** owner 2026-11-30: the child the footer's "ออกใบแจ้งหนี้" menu picked (a Lead's children become Students the first time) */
  const [invoiceFor, setInvoiceFor] = useState<ID | undefined>(undefined)
  const staff = useStore((s) => s.staff)
  const students = useStore((s) => s.students)
  const families = useStore((s) => s.families)
  const conversations = useStore((s) => s.conversations)
  const me = useStore((s) => s.me())
  const moveStage = useStore((s) => s.moveLeadStage)
  const assignLead = useStore((s) => s.assignLead)
  const restore = useStore((s) => s.restoreLead)
  const addNote = useStore((s) => s.addLeadNote)
  const convert = useStore((s) => s.convertLeadToStudent)
  const now = useNow()
  const [note, setNote] = useState("")
  const [childDialog, setChildDialog] = useState(false)
  // owner 2026-11-18: one tab per kind of content — progress first (what staff need most), then who, then the log
  const [tab, setTab] = useState<"progress" | "info">("progress")
  // owner 2026-11-25: the “แก้ไข” menu asks WHO (family details · a guardian · a new guardian · a child) and opens just that
  const [familyEdit, setFamilyEdit] = useState<FamilyFormOnly | null>(null)
  const [studentEdit, setStudentEdit] = useState(false)
  // owner 2026-11-25: opening a Lead makes sure each named child is on file as a Student (Lead state) — older Leads get them the first time they are opened (silent; no-op without permission)
  useEffect(() => { useStore.getState().syncLeadRecords(id) }, [id])
  const [archiving, setArchiving] = useState(false)
  const [openStudentId, setOpenStudentId] = useState<ID | null>(null)
  // null until the first answer comes back — so a form that is really approved never flashes “waiting” while it loads
  const [submissions, setSubmissions] = useState<FormSubmission[] | null>(null)
  const [sendingFormOpen, setSendingFormOpen] = useState(false)
  // owner 2026-11-20: a form planned from courses ticked in the summary (type + the courses it opens on)
  const [formPlan, setFormPlan] = useState<{ type: FormType; courseIds: ID[]; kids?: LeadKid[] } | null>(null)
  const [followingUp, setFollowingUp] = useState(false)
  const [enrolling, setEnrolling] = useState(false)
  const assessments = useStore((s) => s.assessments)
  const messages = useStore((s) => s.messages)
  const allClasses = useStore((s) => s.classes)
  const allCourses = useStore((s) => s.courses)

  const pollSubmissions = () => fetch("/api/forms/submissions").then((r) => r.json()).then((d) => setSubmissions(d.submissions ?? [])).catch(() => {})
  useEffect(() => {
    let cancelled = false
    const poll = () => fetch("/api/forms/submissions").then((r) => r.json()).then((d) => { if (!cancelled) setSubmissions(d.submissions ?? []) }).catch(() => {})
    poll()
    const t = setInterval(poll, 5000)
    return () => { cancelled = true; clearInterval(t) }
  }, [])

  /** one child: the Lead's children become Students first (safe to repeat), then the invoice opens for that child (or the one it already has) — with the Enroll Form the family waits for the invoice, like in the family panel */
  const invoiceKid = (i: number, withEnroll: boolean, openId?: ID) => {
    const r = useStore.getState().ensureLeadKidStudents(lead.id)
    if (!r.ok) { report(r, ""); return } // only a failure speaks (the invoice sheet opens by itself on success)
    const sid = r.value.studentIds[i]
    if (!sid) return
    if (withEnroll) { const fid = useStore.getState().students.find((x) => x.id === sid)?.familyId; if (fid) useStore.getState().setEnrollWaiting(fid, true) }
    setInvoiceFor(sid); setInvoice(openId ?? "new")
  }
  /** 2+ children: one blank set first (a Draft per child), the courses go in after */
  const invoiceSet = (withEnroll: boolean) => {
    const r = startFamilySet({ leadId: lead.id })
    if (!report(r, "สร้างชุดครอบครัวแล้ว — เติมคอร์สให้ลูกแต่ละคน")) return
    if (withEnroll) { const fid = useStore.getState().students.find((x) => x.id === useStore.getState().invoices.find((v) => v.id === r.value.firstId)?.studentId)?.familyId; if (fid) useStore.getState().setEnrollWaiting(fid, true) }
    setInvoiceFor(undefined); setInvoice(r.value.firstId)
  }
  const invoiceMenu = (trigger: React.ReactElement) => <InvoiceMenu closing={closing} kids={kids} onKid={invoiceKid} onSet={invoiceSet} trigger={trigger} />
  const convertNow = () => { const r = convert(lead.id); if (report(r, "สร้างนักเรียน + ครอบครัวแล้ว — ออกใบแจ้งหนี้ได้เลย")) setOpenStudentId(r.ok ? r.value.studentId : null) }
  // owner 2026-11-19: what the parent tapped "interested" on in the catalog is data — grade · subject · course (kept in the chat, shown here)
  const convIds = new Set(conversations.filter((c) => c.leadId === lead.id || (lead.lineUserId && c.id === `line_${lead.lineUserId}`)).map((c) => c.id))
  const interests = catalogInterests(messages.filter((m) => convIds.has(m.conversationId)), { classes: allClasses, courses: allCourses })
  // owner 2026-11-20: a form with 2 children is 2 answer sheets in one group — the 2nd child has no Lead until it is approved, but belongs to this panel from the moment
  // the parent presses send (sheets are found by the group's first Lead); once approved, that child's results come along too
  const mySubmissions = (submissions ?? []).filter((s) => s.leadId === lead.id || s.primaryLeadId === lead.id).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  const groupSubIds = new Set(mySubmissions.map((s) => s.id))
  const myAssessments = assessments.filter((a) => a.leadId === lead.id || (!!a.submissionId && groupSubIds.has(a.submissionId))).sort((a, b) => a.date.localeCompare(b.date))

  // once a lead has a real Student record (trial or fully converted), its family — parents, siblings — is
  // the fuller, live contact record; show it here too so this panel never falls behind what Inbox knows
  const linkedStudent = students.find((s) => s.id === (lead.convertedStudentId ?? lead.trialStudentId))
  const linkedFamily = linkedStudent ? families.find((f) => f.id === linkedStudent.familyId) : undefined
  // owner 2026-11-25: the Lead's own family file (made on demand) wins; else the one its child already belongs to
  const ownFamily = families.find((f) => f.id === lead.familyId) ?? linkedFamily
  const ownKids = ownFamily ? students.filter((s) => s.familyId === ownFamily.id) : []
  const familyChildren = linkedFamily ? students.filter((s) => s.familyId === linkedFamily.id) : []
  // every child we know of: the children on the parent's forms (even before approval) + the family's children on file, one line each
  const children = (() => {
    const out: { key: string; name: string; grade: string }[] = []
    const seen = new Set<string>()
    const add = (key: string, name: string, grade: string, ...aliases: (string | undefined)[]) => {
      const ids = [key, ...aliases].filter((x): x is string => !!x).map((x) => x.trim().toLowerCase())
      if (ids.some((x) => seen.has(x))) return
      ids.forEach((x) => seen.add(x))
      out.push({ key, name, grade })
    }
    for (const sub of [...mySubmissions].reverse()) add(sub.studentName, sub.studentNickname || sub.studentName, sub.studentGrade, sub.studentNickname)
    for (const c of familyChildren) add(c.name, c.nickname || c.name, c.grade, c.nickname)
    return out
  })()
  const conversation = conversations.find((c) => c.leadId === lead.id)
  // each child with their own name · grade · interests · note — the children already on the parent's forms / the family file are folded in by name
  const kids = leadKids(lead, children.map((c) => ({ name: c.key, grade: c.grade, alias: c.name !== c.key ? c.name : undefined })))
  // owner 2026-12-15: the invoice starts with the courses staff marked for the child AND the ones the parent tapped in the Catalog (those wait un-assigned while the lead has
  // one child — with several children we cannot know whose they are, so they are not guessed)
  const catalogCourseIds = kids.length === 1 ? interests.map((i) => i.courseId).filter((x): x is ID => !!x) : []

  // owner 2026-11-30: who got what + the one next button — read by the footer menu AND the closing step, so they never disagree
  const allInvoices = useStore((st) => st.invoices)
  const sends = useStore((st) => st.formSends)
  // the enroll links sent from this Lead's chat, with the SERVER's word on each token (cancelled / expired = not live) — and who each one covers (the send log)
  const sentEnroll = useSentForms(lead, "enroll", mySubmissions, submissions !== null)
  const closingLinks: ClosingLink[] = sentEnroll.items.map((it) => {
    const log = (sends ?? []).find((x) => x.token === it.token)
    return { token: it.token, sendId: log?.id, sentAt: it.at, state: it.state === "waiting" ? "waiting" as const : it.state === "answered" && it.answer === "pending" ? "review" as const : "closed" as const, studentIds: log?.studentIds ?? [], invoiceIds: log?.invoiceIds ?? [] }
  })
  const closingKids = kids.map((k) => ({ key: k.id, nickname: k.name, grade: k.grade, studentId: k.studentId ?? students.find((x) => x.branchId === lead.branchId && !!k.name && (x.nickname.trim().toLowerCase() === k.name.trim().toLowerCase() || x.name.trim().toLowerCase() === k.name.trim().toLowerCase()))?.id }))
  const closing = leadClosing({ kids: closingKids, invoices: allInvoices, links: closingLinks })

  const canManage = canEditLead(me, lead) // owner 2026-11-25: the assigned person helps too, whatever their role
  const stageEditable = canManage && lead.stage !== "archived" && lead.stage !== "enrolled"

  const isOpen = lead.stage !== "archived" && lead.stage !== "enrolled"
  const quiet = followUpState(lead, now)
  // one timeline: notes + calls / LINE follow-ups, newest first (owner 2026-10-05: tidy, nothing scattered)
  const timeline = [
    ...lead.notes.map((n, i) => ({ key: `n${i}`, at: n.at, by: n.by, kind: "note" as const, text: n.text })),
    ...(lead.followUps ?? []).map((f) => ({ key: f.id, at: f.at, by: f.by, kind: "fu" as const, text: f.note ?? "", f })),
  ].sort((x, y) => y.at.localeCompare(x.at))

  const ensureFamily = useStore.getState().ensureLeadFamilyFile
  // the same family form the Customer's panel uses — one record, so editing here is editing the family
  if (familyEdit && ownFamily) {
    return (
      <PanelForm>
        <FamilyForm key={`${ownFamily.id}-${JSON.stringify(familyEdit)}`} family={ownFamily} only={familyEdit} onClose={() => setFamilyEdit(null)} onSaved={() => setFamilyEdit(null)} />
      </PanelForm>
    )
  }
  // the missing family-level things (address · home pin · PDPA …) are filled on the family file — start it first if there is none
  const openFamily = () => { if (!ownFamily && !ensureFamily(lead.id).ok) return; setTab("info"); setFamilyEdit("family") }
  const pickEdit = (t: EditTarget) => {
    if (t.kind === "student") { setStudentEdit(true); setOpenStudentId(t.id); return }
    if (t.kind === "newStudent") { setChildDialog(true); return }
    setFamilyEdit(t.kind === "family" ? "family" : t.kind === "newParent" ? "newParent" : { parent: t.index })
  }
  // owner 2026-11-25: ONE “แก้ไข” — in ⋯, like the family panel — asking WHO (family details · a guardian · a child · the Lead itself). No separate button.
  const editItem = canManage ? (ownFamily
    ? { label: "แก้ไข", icon: PencilIcon, onClick: () => undefined, sub: <FamilyEditItems family={ownFamily} kids={ownKids} onPick={pickEdit} /> }
    : { label: "แก้ไข", icon: PencilIcon, onClick: onEdit }) : false
  return (
    <>
      {/* owner 2026-11-20: same header as the Inbox chat — avatar · name · ONE quiet grey line (type · channel · age); the two dropdowns sit under it, side by side */}
      <PanelHeader
        leading={<span className={cn("grid size-12 shrink-0 place-items-center rounded-full text-lg font-semibold", avatarTone(lead.id))}>{initial(lead.name)}</span>}
        title={<>{nm(lead.name)} {lead.childGrade && <span className={cn("ml-1 rounded px-1.5 py-0.5 align-middle text-xs", gradeTone(lead.childGrade))}>{lead.childGrade}</span>}</>}
        descriptionClassName="flex flex-wrap items-center gap-x-1.5 text-xs"
        description={<>
          <span className="inline-flex items-center gap-1"><TargetIcon className="size-3" /> Lead</span>
          <span aria-hidden>·</span>
          <span>{LEAD_SOURCE_LABEL[lead.source]} · {daysAgoLabel(lead.createdAt, now)}</span>
          {lead.direct && <Pill tone="green">สมัครตรง</Pill>}
        </>}
        tabs={<Tabs className="shadow-none px-1" value={tab} onChange={setTab} options={[
          { value: "progress", label: "ภาพรวม" },
          { value: "info", label: "ข้อมูลครอบครัว" },
        ]} />}>
        <div className="flex items-center gap-2">
          {stageEditable ? (
            // 4 choices = the 4 board columns (owner 2026-10-05); the steps inside them move automatically
            <NativeSelect
              className="min-w-0 flex-1"
              aria-label="สถานะ Lead"
              value={groupOf(lead.stage).key}
              onChange={(e) => {
                const g = BOARD_GROUPS.find((x) => x.key === e.target.value)
                if (g && g.key !== groupOf(lead.stage).key) report(moveStage(lead.id, STAGE_FOR_GROUP[g.key]), `ย้ายไป "${g.label}" แล้ว`)
              }}
              options={BOARD_GROUPS.map((g) => ({ value: g.key, label: g.label }))}
            />
          ) : (
            <Pill tone={lead.stage === "archived" ? "gray" : lead.stage === "enrolled" ? "green" : "blue"}>{stageGroupLabel(lead.stage)}</Pill>
          )}
          <NativeSelect
            className="min-w-0 flex-1"
            aria-label="ผู้ดูแล Lead"
            disabled={!canManage}
            value={lead.assigneeId ?? ""}
            onChange={(e) => report(assignLead(lead.id, e.target.value || null), e.target.value ? "มอบหมายแล้ว" : "ยกเลิกมอบหมายแล้ว")}
            options={[
              { value: "", label: "ยังไม่มอบหมาย" },
              ...staff.filter((x) => (x.active && x.branchIds.includes(lead.branchId) && can(x, "lead.manage")) || x.id === lead.assigneeId).map((x) => ({ value: x.id, label: nm(x.nickname) })),
            ]}
          />
        </div>
        {canManage && isOpen && quiet.suggestClose && (
          <div className="flex items-center gap-2 rounded-xl bg-warning-soft/60 px-3 py-1.5 text-xs text-warning-ink">
            <span className="flex-1">{quiet.lastReach ? `ตอบล่าสุด ${quiet.silentDays} วันก่อน` : "ยังติดต่อไม่ได้"} · ติดต่อไม่ได้ติดกัน {quiet.tries} ครั้ง</span>
            <Button size="xs" variant="outline" onClick={() => setArchiving(true)}><ArchiveIcon /> ปิด Lead?</Button>
          </div>
        )}
      </PanelHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {tab === "info" && <>
        {/* owner 2026-11-25: Lead and Customer are one record — once there is a family file it is shown with the SAME body as the Customer's family panel */}
        {ownFamily && (
          <>
            <FamilyInfoTab f={ownFamily} kids={ownKids} onOpenStudent={(id) => (id === "new" ? setChildDialog(true) : setOpenStudentId(id))} onAddParent={() => pickEdit({ kind: "newParent" })} onGoBilling={() => undefined} />
          </>
        )}
        {/* contact always first (owner 2026-10-05) */}
        {!ownFamily && <Section title="ติดต่อ">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {lead.phone && <a href={`tel:${lead.phone.replace(/\D/g, "")}`} className="inline-flex items-center gap-1 text-info hover:underline"><PhoneIcon className="size-3.5" />{lead.phone}</a>}
            {lead.lineId && <span className="text-muted-foreground">LINE {lead.lineId}</span>}
            {!lead.phone && !lead.lineId && <span className="text-muted-foreground">ยังไม่มีช่องทางติดต่อ</span>}
          </div>
          {linkedFamily && (
            <div className="space-y-1.5 rounded-xl bg-muted/50 p-3">
              <p className="text-xs font-medium">{nm(linkedFamily.name)}</p>
              {linkedFamily.parents.map((p) => (
                <div key={p.name} className="flex flex-wrap items-center gap-1.5 text-xs">
                  <a href={`tel:${p.phone.replace(/\D/g, "")}`} className="text-info hover:underline">{nm(p.name)} · {p.phone}</a>
                  <Pill tone={p.lineLinked ? "green" : "amber"}>{p.lineLinked ? "LINE แล้ว" : "ยังไม่ผูก LINE"}</Pill>
                </div>
              ))}
            </div>
          )}
        </Section>}
        {!ownFamily && canManage && (
          <Button variant="outline" onClick={() => { const r = ensureFamily(lead.id); report(r, "เริ่มเก็บข้อมูลครอบครัวแล้ว — กรอกที่อยู่ ผู้ปกครอง ฯลฯ ได้เลย") }}><UsersIcon /> เริ่มเก็บข้อมูลครอบครัว</Button>
        )}

        {!ownFamily && familyChildren.length > 0 && (
          <Section title={`ลูก (${familyChildren.length})`}>
            <div className="flex flex-wrap items-center gap-1.5">
              {familyChildren.map((c) => (
                <Button variant="outline" size="inline" key={c.id} type="button" onClick={() => setOpenStudentId(c.id)} className="rounded-full border bg-background px-2 py-0.5 text-xs hover:bg-muted">{nm(c.nickname)} · {c.grade}</Button>
              ))}
            </div>
          </Section>
        )}

        </>}

        {tab === "progress" && <>
        {/* owner 2026-11-20: the summary + note box + contact history are the "ติดต่อ" step, the forms sit under สอบ / ทดลอง — one stepper, no separate boxes */}
        {/* owner 2026-11-20: no frame, no title — the stepper IS the panel */}
        <div>
          <LeadSteps onOpenInvoice={(id) => setInvoice(id)} closing={closing} invoiceMenu={invoiceMenu} lead={lead} assessments={myAssessments} canManage={canManage} now={now} subs={mySubmissions} subsReady={submissions !== null} onChanged={pollSubmissions}
            next={{
              kids, interests, canSend: !!lead.lineUserId,
              onSendForm: (type, courseIds, picked) => setFormPlan({ type, courseIds, kids: picked }),
              onEnroll: async (courseIds) => {
                if (!conversation) return
                const picked = allCourses.filter((c) => courseIds.includes(c.id))
                const classIds = new Set(picked.flatMap((c) => classesOfCourse(c, allClasses)))
                const offers = enrollClassOffers(allClasses, lead.branchId, (tid) => staff.find((x) => x.id === tid)?.nickname ?? "").filter((o) => classIds.has(o.id))
                report(await sendEnrollToChat(conversation.id, offers), tx("ส่งใบสมัครเรียน {0} คอร์สแล้ว", [courseIds.length]))
              },
              onInvoice: lead.trialStudentId && can(me, "billing.manage") ? () => setInvoice("new") : undefined,
            }}
            contact={{
              summary: [kids.map((k) => [k.name, k.grade].filter(Boolean).join(" ")).filter(Boolean).join(", ") || tx("{0} คน", [kids.length]), [...new Set(kids.flatMap((k) => k.subjects))].join(", "), timeline.length ? tx("โน้ต/ติดต่อ {0}", [timeline.length]) : ""].filter(Boolean).join(" · "),
              body: (
                <div className="space-y-4">
                  <LeadKids lead={lead} canManage={canManage} kids={kids} interests={interests} onOpenFamily={openFamily} />
                  {canManage && (
                    <div className="flex gap-2 border-t pt-4">
                      <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="จดโน้ต / ผลคุย" rows={1} className="min-h-9 flex-1" />
                      <Button size="s" disabled={!note.trim()} onClick={() => { if (report(addNote(lead.id, note), "บันทึกโน้ตแล้ว")) setNote("") }}>บันทึก</Button>
                    </div>
                  )}
                  {timeline.length > 0 && (
                    <ol className="space-y-2">
                      {timeline.map((x) => (
                        <li key={x.key} className="flex gap-2">
                          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                            {x.kind === "note" ? <StickyNoteIcon className="size-3.5" /> : x.f.channel === "call" ? <PhoneIcon className="size-3.5" /> : <MessageCircleIcon className="size-3.5" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            {x.kind === "fu" && <span className={cn("mr-1.5 font-medium", REACHED.includes(x.f.result) ? "text-success" : "text-danger")}>{CHANNEL_LABEL[x.f.channel]} · {RESULT_LABEL[x.f.result]}</span>}
                            {x.text && <span>{x.text}</span>}
                            <p className="text-xs text-muted-foreground">{nm(staff.find((st) => st.id === x.by)?.nickname ?? "—")} · {fmtDateTime(x.at)}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ),
            }} />
        </div>

        {lead.stage === "archived" && (lead.lost || lead.archiveReason) && (
          <Section title="ทำไมถึงปิด Lead"><LostSummary lead={lead} /></Section>
        )}

        </>}


      </div>

      {/* owner 2026-11-18: bottom bar = ⋯ on the left, แก้ไข on the right — every other action lives in ⋯ */}
      <PanelFooter>
        {!canManage ? (
          <>
            <p className="text-xs text-muted-foreground">ดูอย่างเดียว — ไม่มีสิทธิ์จัดการ Lead</p>
            <span className="ml-auto"><ContactJump kind="lead" id={lead.id} conversationId={conversation?.id} /></span>
          </>
        ) : (
          <>
            <PanelMore items={
              isOpen ? [
                editItem,
                { label: "บันทึกการติดตาม (โทร / LINE)", icon: PhoneIcon, onClick: () => setFollowingUp(true) },
                // owner 2026-11-18: no LINE / form needed — staff fill the child in (and book the test / trial) right here
                { label: lead.trialStudentId ? "นัดสอบ / ทดลองเรียน (กรอกเอง)" : "เพิ่มลูก / นัดสอบ-ทดลอง (กรอกเอง)", icon: UserPlusIcon, onClick: () => setChildDialog(true) },
                // owner 2026-11-20: the menu keeps only what has no button in its own step (forms + the single invoice live in the steps)
                // no LINE yet → the step button can't send the application; this makes the one-time link instead
                !lead.lineUserId && { label: "สร้างลิงก์ใบสมัครเรียน (ยังไม่มี LINE)", icon: UserPlusIcon, onClick: () => setEnrolling(true) },
                // owner 2026-10-12: the skip-ahead shortcut is not the next step
                // the child's real name is needed first — a child is added before the lead can be enrolled
                { label: "สร้างนักเรียนทันที (ข้ามสอบ/ทดลอง)", icon: UserCheckIcon, onClick: lead.trialStudentId ? convertNow : () => setChildDialog(true) },
                { label: "ปิด Lead", icon: ArchiveIcon, destructive: true, onClick: () => setArchiving(true) },
              ] : lead.stage === "archived" ? [
                { label: "กู้คืนจากคลัง", icon: RotateCcwIcon, onClick: () => report(restore(lead.id), "กู้คืนแล้ว") },
              ] : [
                editItem,
                !!lead.convertedStudentId && { label: "เปิดโปรไฟล์นักเรียน", icon: GraduationCapIcon, onClick: () => setOpenStudentId(lead.convertedStudentId!) },
              ]
            } />
            {/* owner 2026-12-15: the jump to the chat / CRM sits next to ⋯ on the left (the right side is only for the main action) */}
            <ContactJump kind="lead" id={lead.id} conversationId={conversation?.id} />
            <span className="ml-auto flex items-center gap-2">
              {/* owner 2026-11-30: the same "ออกใบแจ้งหนี้ ⌄" as the family panel, right here at the Lead stage — one child · the whole set · each with or without the Enroll Form */}
              {isOpen && can(me, "billing.manage") && kids.length > 0 && invoiceMenu(<Button variant="outline"><ReceiptIcon /> {tx("ออกใบแจ้งหนี้")} <ChevronDownIcon /></Button>)}
            </span>
          </>
        )}
      </PanelFooter>
      {invoice && <InvoiceSheet id={invoice} defaultStudentId={invoiceFor ?? lead.trialStudentId ?? undefined} defaultCourseIds={invoice === "new" ? [...new Set([...interestCourseIdsFor(lead, students.find((x) => x.id === (invoiceFor ?? lead.trialStudentId))), ...catalogCourseIds])] : undefined} onClose={() => { setInvoice(null); setInvoiceFor(undefined) }} />}

      {childDialog && <LeadChildDialog lead={lead} onClose={() => setChildDialog(false)} />}
      {archiving && <LeadLostDialog lead={lead} onClose={() => setArchiving(false)} />}
      {followingUp && (
        <Dialog open onOpenChange={(o) => !o && setFollowingUp(false)}>
          <DialogContent className="max-h-[85vh] overflow-y-auto lg:max-w-lg">
            <DialogHeader><DialogTitle>บันทึกการติดตาม · {nm(lead.name)}</DialogTitle><DialogDescription>โทร / ทัก LINE แล้วได้ผลยังไง — ใช้ตัดสินใจว่าควรปิด Lead ไหม</DialogDescription></DialogHeader>
            <FollowUpSection lead={lead} canManage={canManage} onClose={() => { setFollowingUp(false); setArchiving(true) }} />
          </DialogContent>
        </Dialog>
      )}
      {enrolling && (
        <Dialog open onOpenChange={(o) => !o && setEnrolling(false)}>
          <DialogContent className="lg:max-w-md">
            <DialogHeader><DialogTitle>ส่งใบสมัครเรียน · {nm(lead.name)}</DialogTitle><DialogDescription>สมัครทันที ไม่ต้องสอบ / ทดลองเรียน</DialogDescription></DialogHeader>
            <EnrollLinkButton lead={lead} />
          </DialogContent>
        </Dialog>
      )}
      {(sendingFormOpen || formPlan) && lead.lineUserId && (
        <SendFormDialog leadId={lead.id} branchId={lead.branchId} conversationId={`line_${lead.lineUserId}`} lineUserId={lead.lineUserId}
          initialType={formPlan?.type} initialCourseIds={formPlan?.courseIds} initialKids={formPlan?.kids} initialSubjects={formPlan?.kids ? [...new Set(formPlan.kids.flatMap((k) => k.subjects))] : undefined} onClose={() => { setSendingFormOpen(false); setFormPlan(null) }} />
      )}
      <StudentSheet studentId={openStudentId} startEditing={studentEdit} onClose={() => { setOpenStudentId(null); setStudentEdit(false) }} />
    </>
  )
}

/** Enroll-now form for this lead (owner 2026-10-05) — pushed in LINE when linked, otherwise a link to copy. */
function EnrollLinkButton({ lead }: { lead: Lead }) {
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState("")
  const send = async () => {
    setBusy(true)
    const r = await sendEnrollForm(lead)
    setBusy(false)
    if (report(r, (v) => (v.sent ? "ส่งใบสมัครเรียนทาง LINE แล้ว" : "สร้างลิงก์แล้ว — คัดลอกส่งให้ผู้ปกครอง")) && !r.value.sent) setUrl(r.value.url)
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <Button size="s" variant="outline" disabled={busy} onClick={send}><SendIcon /> {lead.lineUserId ? "ส่งใบสมัครเรียนทาง LINE" : "สร้างลิงก์ใบสมัครเรียน"}</Button>
        <InfoTip text="ผู้ปกครองกรอกข้อมูล · เลือกคอร์ส/เวลาที่สะดวก · ขึ้นที่หัวหน้า CRM ให้จัดคลาสและออกใบแจ้งหนี้" />
      </div>
      {url && <Input readOnly value={url} className="h-8 text-xs" onFocus={(e) => { e.target.select(); navigator.clipboard?.writeText(url) }} />}
    </div>
  )
}

/**
 * owner 2026-11-30: the "ออกใบแจ้งหนี้ ⌄" menu — the footer button AND the closing step's main button open this ONE menu, both read from `leadClosing`:
 * a child that already has an invoice opens it (never a second one), a paid child / a child on a live link cannot be picked (the reason is under it).
 */
function InvoiceMenu({ closing, kids, onKid, onSet, trigger }: { closing: ClosingState; kids: LeadKid[]; onKid: (i: number, withEnroll: boolean, openId?: ID) => void; onSet: (withEnroll: boolean) => void; trigger: React.ReactElement }) {
  const label = (k: LeadKid, i: number) => `${k.name || tx("ลูกคนที่ {0}", [i + 1])}${k.grade ? ` · ${k.grade}` : ""}`
  const group = (withEnroll: boolean) => {
    const g = withEnroll ? closing.withEnroll : closing.invoiceOnly
    return (
      <DropdownMenuGroup>
        <DropdownMenuLabel className="flex items-center gap-1.5">{withEnroll ? tx("ออกใบแจ้งหนี้ + Enroll Form") : tx("ออกใบแจ้งหนี้เท่านั้น")} <InfoTip title={withEnroll ? tx("ออกใบแจ้งหนี้ + Enroll Form") : tx("ออกใบแจ้งหนี้เท่านั้น")} text={withEnroll ? tx("สำหรับ Lead และนักเรียนสมัครใหม่\nผู้ปกครองได้ลิงก์เดียว: กรอกใบสมัคร · ดูใบแจ้งหนี้ · แนบสลิป\nส่งได้เมื่อใบอนุมัติและออกเลข Official แล้ว") : tx("ส่งเฉพาะใบแจ้งหนี้ให้ผู้ปกครอง\nใช้กับลูกค้าเดิม · ต่ออายุ · ซื้อคอร์สเพิ่ม")} /></DropdownMenuLabel>
        {kids.map((k, i) => {
          const e = g.byKid[k.id] ?? {}
          return (
            <DropdownMenuItem key={`${withEnroll ? "en" : "inv"}-${k.id}`} disabled={!!e.disabled} onClick={() => onKid(i, withEnroll, e.openInvoiceId)}>
              {withEnroll ? <UserPlusIcon /> : null}
              <span className="flex flex-col"><span>{label(k, i)}{e.openInvoiceId ? <span className="ml-1.5 text-2xs text-muted-foreground">· {tx("เปิดใบที่มี")}</span> : null}</span>{e.disabled && <span className="text-2xs text-muted-foreground">{tx(e.disabled, e.args)}</span>}</span>
            </DropdownMenuItem>
          )
        })}
        {kids.length > 1 && (
          <DropdownMenuItem disabled={!!g.set.disabled} onClick={() => onSet(withEnroll)}>
            <UsersRoundIcon />
            <span className="flex flex-col"><span>{tx("ทั้งครอบครัว")} ({kids.length} {tx("คน")})</span>{g.set.disabled && <span className="text-2xs text-muted-foreground">{tx(g.set.disabled)}</span>}</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuGroup>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent title="ออกใบแจ้งหนี้" align="end" side="top" className="w-max min-w-64">
        {group(false)}
        <DropdownMenuSeparator />
        {group(true)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * owner 2026-11-30: the closing step is a PATH, one thing at a time — issue → approve → send → wait for the parent → confirm the money. The current step is open with its ONE
 * button; done steps are a tick, steps ahead are faint. A link that was cancelled brings "send" back (never two sends at once). The rows say WHO each thing went to: a link sent to
 * several children is ONE send (the line says so), and children on one family set say their money is one block.
 */
function ClosingSummary({ closing, onOpenInvoice, menu, canAct, history }: { closing: ClosingState; onOpenInvoice: (id: ID) => void; menu: (trigger: React.ReactElement) => React.ReactNode; canAct: boolean; history: React.ReactNode }) {
  const { rows, live, flow } = closing
  if (!rows.length) return null
  const act = flow.action
  const button = act.kind === "issue" ? menu(<Button size="s"><ReceiptIcon /> {tx(act.label)} <ChevronDownIcon /></Button>)
    : act.kind === "open_invoice" ? <Button size="s" type="button" onClick={() => onOpenInvoice(act.invoiceId)}><ReceiptIcon /> {tx(act.label)}</Button>
    : act.kind === "review" ? <p className="text-xs text-muted-foreground">{tx("ผู้ปกครองตอบแล้ว — รอตรวจ")}</p>
    : null
  return (
    <div className="space-y-2.5">
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.key} className="rounded-xl bg-muted/40 px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <span className="font-semibold">{nm(r.nickname)}</span>
              {r.grade && <span className="text-xs text-muted-foreground">{r.grade}</span>}
              <span className="ml-auto text-xs">
                {r.invoice
                  ? <Button size="inline" variant="ghost" type="button" className="h-auto p-0 text-xs hover:underline" onClick={() => onOpenInvoice(r.invoice!.id)}>{r.invoice.number ?? tx("ร่าง")} · {tx(INV_STATUS[r.invoice.status])}</Button>
                  : <span className="text-muted-foreground">{tx("ยังไม่ออกใบแจ้งหนี้")}</span>}
              </span>
            </div>
            {r.link && <p className="text-2xs text-muted-foreground">{r.link.combined ? tx("ส่งพร้อม {0} (ลิงก์เดียวกัน)", [r.link.mates.join(", ")]) : tx("ส่งเฉพาะ {0}", [nm(r.nickname)])}</p>}
            {r.setWith.length > 0 && r.invoice && !r.paid && <p className="text-2xs text-muted-foreground">{tx("ชุดครอบครัวเดียวกับ {0} — ยอดชำระรวมกัน", [r.setWith.join(", ")])}</p>}
          </li>
        ))}
      </ul>
      <ol className="space-y-1.5">
        {flow.steps.map((st) => (
          <li key={st.key} className="flex items-start gap-2">
            {st.state === "done" ? <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-success" /> : st.state === "current" ? <CircleDotIcon className="mt-0.5 size-4 shrink-0 text-primary" /> : <CircleIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground/50" />}
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm", st.state === "todo" && "text-muted-foreground/70", st.state === "current" && "font-medium", st.state === "done" && "text-muted-foreground")}>{tx(st.label)}</p>
              {/* who the send went to — under the send step once it is out */}
              {st.key === "send" && st.state === "done" && live && (
                <p className="text-2xs text-muted-foreground">{live.sentAt ? `${fmtDateTime(live.sentAt)} · ` : ""}{live.combined ? tx("ส่งแบบรวม 1 ลิงก์ ให้ {0}", [live.names.join(" + ")]) : tx("ส่งให้ {0}", [live.names[0] ?? "—"])}</p>
              )}
              {st.state === "current" && (
                <div className="mt-1.5 space-y-1.5">
                  {canAct && button}
                  {/* the links that went out (cancelled ones as a quiet line) and — while one is live — the way to cancel it */}
                  {(st.key === "send" || st.key === "wait") && history}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

const STEP_KEYS = ["contact", "test", "trial", "closing"] as const

/**
 * owner 2026-11-20: ONE stepper holds the whole story of the lead — each step owns what belongs to it:
 *   ติดต่อ → the summary (what they want), the note box and the contact history · สอบ / ทดลอง → the forms (waiting + earlier) and the results · ปิดการขาย → the invoice.
 * Only the step the lead is on is open; finished steps fold to one line (tap to open), steps ahead are faint — so the panel stays short.
 */
function LeadSteps({ lead, assessments, canManage, now, contact, subs, subsReady, onChanged, next, onOpenInvoice, closing, invoiceMenu }: {
  /** owner 2026-11-30: who got what + the one main button (`leadClosing`) and the menu that makes an invoice (one menu for the footer and this step) */
  closing: ClosingState
  invoiceMenu: (trigger: React.ReactElement) => React.ReactNode
  /** the answer sheets have been fetched at least once */
  subsReady: boolean;
  /** owner 2026-11-20: tap an invoice in the closing step → its panel (progress) opens */
  onOpenInvoice: (id: ID) => void
  lead: Lead; assessments: Assessment[]; canManage: boolean; now: Date
  contact: { summary: string; body: React.ReactNode }
  subs: FormSubmission[]; onChanged: () => void
  /** owner 2026-11-20: what a step can DO — send its form to the family (the courses / subjects they like are listed right there) */
  next: Omit<NextStepProps, "lead" | "type">
}) {
  const leadOpen = lead.stage !== "archived" && lead.stage !== "enrolled"
  const invoices = useStore((s) => s.invoices)
  const allStudents = useStore((s) => s.students)
  // more than one child on these forms / results → say whose each result is
  const childCount = Math.max(new Set(subs.map((x) => x.studentName)).size, new Set(assessments.map((x) => x.studentId)).size)
  const studentId = lead.convertedStudentId ?? lead.trialStudentId
  const g = lead.stage === "archived" ? groupOf(lead.archivedFrom ?? "new").key : groupOf(lead.stage).key
  const upTo = lead.stage === "enrolled" ? 3 : STEP_KEYS.indexOf(g as (typeof STEP_KEYS)[number])
  // owner 2026-11-20: EVERY child's live invoices (a family set too), newest first — each opens its panel to follow the progress
  const convs = useStore((st) => st.conversations)
  // the family: through the child on file, else through this lead's chat (the chat is linked to the family once the child exists)
  const fams = useStore((st) => st.families)
  const famId = allStudents.find((x) => x.id === studentId)?.familyId ?? convs.find((c) => c.leadId === lead.id && c.familyId)?.familyId ?? (lead.lineUserId ? fams.find((f) => f.lineUserId === lead.lineUserId)?.id : undefined)
  // a child already on file under the name typed in the contact card counts too (the invoice may have been made before the card was linked)
  const kidNames = new Set((lead.kids ?? []).map((k) => k.name.trim().toLowerCase()).filter(Boolean))
  const byName = allStudents.filter((x) => x.branchId === lead.branchId && (kidNames.has(x.nickname.trim().toLowerCase()) || kidNames.has(x.name.trim().toLowerCase()))).map((x) => x.id)
  const kidStudentIds = new Set([...byName, studentId, ...(lead.kids ?? []).map((k) => k.studentId), ...(famId ? allStudents.filter((x) => x.familyId === famId).map((x) => x.id) : [])].filter((x): x is ID => !!x))
  const myInvoices = [...invoices].filter((i) => kidStudentIds.has(i.studentId) && i.status !== "void").sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const inv = myInvoices[0]
  const visible = STEP_KEYS.filter((k) => !(lead.direct && (k === "test" || k === "trial")))
  // a step is open when it is the current one or a form is waiting in it (a parent's new form shows at once, whatever step the lead is on) — unless the user folded / opened it
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const waiting = (k: string) => subs.some((x) => x.type === k && x.status === "pending")
  const label = { contact: "ติดต่อ", test: "สอบวัดระดับ", trial: "ทดลองเรียน", closing: "ปิดการขาย" } as const
  const step = (key: (typeof STEP_KEYS)[number]) => {
    const i = STEP_KEYS.indexOf(key), current = i === upTo, future = i > upTo, past = i < upTo
    const n = visible.indexOf(key) + 1
    let summary = "", body: React.ReactNode
    if (key === "contact") {
      summary = contact.summary
      body = contact.body
    } else if (key === "test" || key === "trial") {
      const mine = assessments.filter((x) => x.type === key)
      const pend = subs.filter((x) => x.type === key && x.status === "pending")
      const hist = subs.filter((x) => x.type === key && x.status !== "pending")
      const done = mine.filter((x) => x.result || x.note).length
      summary = [pend.length ? tx("ฟอร์มรอตรวจ {0}", [pend.length]) : "", mine.length ? `${[...new Set(mine.map((x) => x.subject))].join(", ")} · ${tx("บันทึกผล {0}/{1}", [done, mine.length])}` : "", !pend.length && !mine.length && lead.scheduledAt ? fmtDateTime(lead.scheduledAt) : ""].filter(Boolean).join(" · ")
      const none = !mine.length && !pend.length && !hist.length
      body = (
        <div className="space-y-2">
          {/* owner 2026-11-25: ONE card per form, the same one the chat shows — waiting for review (with the approve / reject buttons) → approved (with the result to record, Panel only) */}
          {subs.filter((x) => x.type === key).map((sub) => (
            <SubmissionReviewCard key={sub.id} submission={sub} onChanged={onChanged}
              groupMates={sub.status === "pending" && sub.groupId && key === "test" ? pend.filter((x) => x.id !== sub.id && x.groupId === sub.groupId) : undefined}
              results={{ assessments: mine.filter((a) => a.submissionId === sub.id), editable: canManage }} />
          ))}
          {/* a test / trial booked by hand (no form behind it) keeps its own small card */}
          {mine.filter((a) => !a.submissionId || !subs.some((x) => x.id === a.submissionId)).map((x) => (
            <AssessmentNote key={x.id} a={x} editable={canManage} compact showWhen child={childCount > 1 ? allStudents.find((st) => st.id === x.studentId)?.nickname : undefined} />
          ))}
          {canManage && leadOpen && !past && pend.length === 0 && <NextStepForm lead={lead} type={key} {...next} subs={subs} subsReady={subsReady} />}
          {none && (current && lead.scheduledAt ? (() => {
            const due = scheduleInfo(lead.scheduledAt, now)
            return <p className={cn(due.overdue ? "font-medium text-danger" : "")}>นัด {fmtDateTime(lead.scheduledAt)} · {due.overdue ? <SpanTip days={-due.daysLeft} phrase="เลยนัด {0}" /> : due.daysLeft === 0 ? "วันนี้" : due.daysLeft === 1 ? "พรุ่งนี้" : <SpanTip days={due.daysLeft} phrase="อีก {0}" />}</p>
          })() : <p className="text-muted-foreground">{current ? "ยังไม่ได้นัด — ส่งฟอร์มจากเมนู ⋯" : (key === "test" ? "ไม่ได้สอบวัดระดับ" : "ไม่ได้ทดลองเรียน")}</p>)}
        </div>
      )
    } else {
      summary = inv ? (myInvoices.length > 1 ? tx("ใบแจ้งหนี้ {0} ใบ", [myInvoices.length]) : `${tx("ใบแจ้งหนี้ {0}", [inv.number ?? "ร่าง"])} · ${INV_STATUS[inv.status]}`) : ""
      body = (
        <div className="space-y-2">
          <ClosingSummary closing={closing} onOpenInvoice={onOpenInvoice} menu={invoiceMenu} canAct={canManage && leadOpen}
            history={canManage && leadOpen ? <NextStepForm historyOnly lead={lead} type="enroll" {...next} subs={subs} subsReady={subsReady} /> : null} />
          {/* invoices that are not a child's current one (an older / extra one) stay listed */}
          {myInvoices.some((i) => !closing.rows.some((r) => r.invoice?.id === i.id)) && <InvoiceRows list={myInvoices.filter((i) => !closing.rows.some((r) => r.invoice?.id === i.id))} onOpen={onOpenInvoice} />}
        </div>
      )
    }
    const expandable = !future || (canManage && leadOpen) || waiting(key)
    const isOpen = expandable && (touched[key] ?? (current || waiting(key) || (future && i === upTo + 1 && canManage && leadOpen) || (key === "closing" && myInvoices.length > 0)))
    const hasContent = waiting(key) || (key === "closing" && myInvoices.length > 0) || (key !== "contact" && key !== "closing" && (assessments.some((x) => x.type === key) || subs.some((x) => x.type === key)))
    // (the closing step keeps its own body — who got what + the main button — even before anything was sent)
    if (future && !hasContent && key !== "closing") body = canManage && leadOpen ? <NextStepForm lead={lead} type={key === "test" || key === "trial" ? key : "enroll"} {...next} subs={subs} subsReady={subsReady} /> : null
    return (
      <li key={key} className="relative flex gap-3 pb-3 last:pb-0">
        {n < visible.length && <span className={cn("absolute top-6 left-2.75 h-[calc(100%-1.25rem)] w-px max-sm:top-8.5", future ? "border-l border-dashed border-border" : "bg-border")} />}
        <span className={cn("z-10 grid size-6 shrink-0 place-items-center rounded-full text-2xs font-semibold max-sm:mt-2.5", current ? "bg-primary text-primary-foreground" : future ? "border border-dashed bg-background text-muted-foreground" : "bg-muted text-muted-foreground")}>{n}</span>
        <div className="min-w-0 flex-1">
          {!expandable ? (
            <p className="py-0.5 text-sm text-muted-foreground max-sm:flex max-sm:min-h-11 max-sm:items-center max-sm:py-0">{label[key]}</p>
          ) : (
            <Button variant="ghost" size="inline" type="button" aria-expanded={isOpen} onClick={() => setTouched((t) => ({ ...t, [key]: !isOpen }))} className="flex w-full items-center gap-1.5 py-0.5 text-left hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent max-sm:min-h-11 max-sm:py-0">
              <span className={cn("text-sm font-medium", !current && "text-muted-foreground", future && "font-normal")}>{label[key]}</span>
              {current && <span className="text-xs font-normal text-primary">ขั้นปัจจุบัน</span>}
              {!isOpen && summary && <span className="min-w-0 flex-1 truncate text-xs font-normal text-muted-foreground">{summary}</span>}
              <ChevronDownIcon className={cn("ml-auto size-4 shrink-0 text-muted-foreground transition-transform max-sm:size-5", isOpen && "rotate-180")} />
            </Button>
          )}
          {isOpen && <div className="mt-2">{body}</div>}
        </div>
      </li>
    )
  }
  return <ol>{visible.map(step)}</ol>
}

interface NextStepProps {
  lead: Lead; type: "test" | "trial" | "enroll"; kids: LeadKid[]; interests: ReturnType<typeof catalogInterests>; canSend: boolean
  onSendForm: (type: FormType, courseIds: ID[], kids: LeadKid[]) => void; onEnroll: (courseIds: ID[]) => void; onInvoice?: () => void
}

/**
 * owner 2026-11-20: the next thing to do in a step — pick WHICH child (when there is more than one), see that child's courses of interest (ticked = all, untick the ones to leave out) or
 * their subjects, and ONE button that sends the form for that child.
 */
function NextStepForm({ lead, type, kids, interests, canSend, subs, subsReady, onSendForm, onEnroll, historyOnly }: NextStepProps & { subs: FormSubmission[]; subsReady: boolean; /** owner 2026-11-30: only the links that went out + the way to cancel a live one — no "send" buttons (the closing path owns those) */ historyOnly?: boolean }) {
  const courses = useStore((s) => s.courses)
  const saveLeadKids = useStore((s) => s.saveLead)
  // children are ticked: everyone by default (one form, one link, they come together) — untick to send to just one child
  const [offKids, setOffKids] = useState<string[]>([])
  const [off, setOff] = useState<ID[]>([])
  const sent = useSentForms(lead, type, subs, subsReady)
  // nothing sent yet → the send form is open straight away; something already out → it stays closed until “ส่งอีกครั้ง”
  const [composing, setComposing] = useState(false)
  const dead = sent.items.length > 0 && sent.items.every((i) => i.state === "cancelled" || i.state === "expired")
  const [cancelFor, setCancelFor] = useState<string | null>(null) // owner 2026-11-26: cancelling a link asks WHY (chips + Remark)
  const recordCancel = useStore((st) => st.recordFormCancel)
  // owner 2026-11-25: ONE live link per lead — a form waiting for the parent blocks every OTHER form; the same form again is “ส่งใหม่” (the old link is cancelled by the send)
  const decision = decideSend(type, sent.links)
  const open = decision.action !== "blocked" && (composing || !sent.everSent || decision.action === "resend" && composing)
  const cancelLink = async (token: string, why: ReasonPick) => { if (report(await revokeFormLink(token), tx("ยกเลิกลิงก์แล้ว"))) { recordCancel({ token, reasonId: why.reasonId, label: why.label, remark: why.remark }); sent.refresh() } }
  const picked = kids.filter((k) => !offKids.includes(k.id))
  if (!kids.length) return null
  // what they like: the ticked children's courses (a course two children share is listed once) — or, with none, their subjects
  const rows = [...new Map(picked.flatMap((k) => kidInterestRows(k, kids, interests, courses)).map((r) => [r.courseId ?? r.key, r])).values()]
  const selectable = [...new Set(rows.map((r) => r.courseId).filter((x): x is ID => !!x))]
  const ticked = selectable.filter((id) => !off.includes(id))
  const send = () => (type === "enroll" ? onEnroll(ticked) : onSendForm(type, ticked, picked))
  // owner 2026-12-15: the times the parent likes are told when we talk about the Test / Trial → entered HERE under each ticked course (a form shows them as the slots on offer), not up in the interest card
  // owner 2026-12-15: the wished times live under a different key per form —
  //  · Trial: PER COURSE (key = courseId — the parent picks among times for that course, whatever classes they tapped in the Catalog)
  //  · Test: ONE list for the whole child ("@test") — several subjects can be tested the same day at the same time
  //  · Enroll: per course (+ start day), as before
  const saveWish = (k: LeadKid, key: string, w: CourseWish) => report(saveLeadKids({ ...lead, ...flatFromKids(kids.map((x) => (x.id === k.id ? { ...x, wishes: { ...x.wishes, [key]: w } } : x))) }, { quick: true }), "บันทึกแล้ว")
  const wishFor = (k: LeadKid, r: InterestRow) => {
    if (type === "test" || !r.courseId || !ticked.includes(r.courseId)) return undefined
    const key = r.courseId
    // one child, one course → its pick button is on the send row; here only the times already chosen
    return <CourseWishEditor bare={type === "trial"} part={inlineKey === key ? "chips" : undefined} kid={k} courseId={key} disabled={!canSend} startDate={type === "enroll"} onChange={(w) => saveWish(k, key, w)} />
  }
  // owner 2026-12-15: ONE line per COURSE for Test and Trial — the classes the parent tapped in the Catalog are only listed (day + time); the times we ask the
  // parent to pick FROM are a separate thing (Test: one list for the child · Trial: one list per course). Enroll keeps one line per row
  const shown = (rows: InterestRow[]): InterestRow[] => (type === "enroll" ? rows : mergeCourseRows(rows))
  const testWish = (k: LeadKid) => type === "test" && ticked.length > 0 ? (
    <li className="rounded-xl bg-background/60 p-2"><CourseWishEditor kid={k} courseId="@test" disabled={!canSend} startDate={false} onChange={(w) => saveWish(k, "@test", w)} /></li>
  ) : null
  // one child + Test → the picker lives on the send row (see below); with several children each keeps its own box in the list
  // owner 2026-12-15: with ONE child and (Test: any courses · Trial: exactly one course) the pick button sits on the send row — Cancel far left, pick + Send far right
  const rows0 = kids.length === 1 ? shown(kidInterestRows(kids[0], kids, interests, courses)) : []
  // (the layout does not depend on the tick — an unticked course keeps the row, the pick button just goes grey)
  const inlineKey: string | null = kids.length !== 1 ? null : type === "test" ? "@test" : type === "trial" && rows0.length === 1 && rows0[0].courseId ? rows0[0].courseId : null
  const testInline = inlineKey !== null
  const noun = type === "test" ? "สร้างฟอร์ม Test" : type === "trial" ? "สร้างฟอร์ม Trial" : "สร้างใบสมัคร" // owner 2026-12-15: "create", not "send" — the form is made here, the message goes out from the chat
  // Test, one child: the times sit INSIDE the last course line, under its name (same left edge as the course text)
  const testBare = (k: LeadKid) => <CourseWishEditor bare part="chips" kid={k} courseId="@test" disabled={!canSend} startDate={false} onChange={(w) => saveWish(k, "@test", w)} />
  const sendBtn = (
    <Button size="s" variant="outline" disabled={!canSend} className={cn(testInline && "bg-transparent dark:bg-transparent")} onClick={() => { send(); setComposing(false) }}>{type === "trial" ? <CalendarPlusIcon /> : type === "test" ? <ClipboardListIcon /> : <UserPlusIcon />} {picked.length > 1 && type !== "enroll" ? tx("{0} ({1} คน)", [noun, picked.length]) : noun}</Button>
  )
  const toggleKid = (id: string) => setOffKids((o) => (o.includes(id) ? o.filter((x) => x !== id) : kids.length - o.length > 1 ? [...o, id] : o))
  return (
    <div className="space-y-2">
      {/* owner 2026-11-25: a form that is already out says so (and where it stands); a NEW one is one quiet step away */}
      <SentForms type={type} items={sent.items} onCancel={setCancelFor} />
      <ReasonChipsDialog open={!!cancelFor} title={tx("ยกเลิกลิงก์ฟอร์ม")} description={tx("ลิงก์เดิมจะใช้ไม่ได้ — ผู้ปกครองต้องใช้ลิงก์ใหม่ ถ้าจะส่งอีกครั้ง")} options={CANCEL_REASONS.map((r) => ({ id: r.id, label: tx(r.label) }))}
        confirmLabel={tx("ยกเลิกลิงก์")} destructive onConfirm={(why) => { if (cancelFor) void cancelLink(cancelFor, why) }} onClose={() => setCancelFor(null)} />
      {decision.action === "blocked" && (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl bg-muted/40 p-2.5 text-xs text-muted-foreground">
          <span>{tx("รอผู้ปกครองกรอก{0} — ส่งฟอร์มอื่นไม่ได้", [tx(FORM_LABEL[decision.blocking.kind])])} · {fmtDateTime(decision.blocking.sentAt)}</span>
          {/* the way out is right here: cancel that link (two taps), then this form can be sent */}
          {canSend && <Button size="xs" variant="ghost" type="button" onClick={() => setCancelFor(decision.blocking.token)}>{tx("ยกเลิกลิงก์{0}", [tx(FORM_LABEL[decision.blocking.kind])])}</Button>}
        </div>
      )}
      {historyOnly || !sent.ready ? null : decision.action === "blocked" ? null : !open ? (
        // owner 2026-11-26: a form that is already out never turns into a faint little link — the next step is a normal button. A dead link (cancelled / expired) with nobody answering: send again, or Archive the Lead
        // owner 2026-12-15: where the form is made from, the button that opens it sits at the same place as the "create" button inside (far right)
        <div className={cn("flex flex-wrap items-center gap-2", inlineKey !== null && "justify-end pr-2.5")}>
          <Button size="s" variant={dead ? "default" : "outline"} className={cn(inlineKey !== null && !dead && "bg-transparent dark:bg-transparent")} type="button" onClick={() => setComposing(true)}><SendIcon /> {decision.action === "resend" ? tx("{0} ใหม่ (ยกเลิกลิงก์เดิม)", [tx(noun)]) : sent.everSent ? tx("{0} อีกครั้ง", [tx(noun)]) : tx(noun)}</Button>
        </div>
      ) : (
        // owner 2026-11-25: the send form is a CARD like every other box in the steps
        <div className="space-y-2 rounded-xl bg-muted/40 p-2.5">
          {decision.action === "resend" && <p className="text-xs text-warning-ink">{tx("ลิงก์เดิมจะใช้ไม่ได้ — ผู้ปกครองต้องใช้ลิงก์ใหม่")}</p>}
          {/* who / what the form is for — a tick on each child (several children), the courses they like (what the parent picks times for) */}
          {kids.length === 1 && (() => {
            // one child: no card, no name — just what the form is for
            const mine = kidInterestRows(kids[0], kids, interests, courses)
            return (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">{type === "enroll" ? tx("คอร์สที่คุยกัน") : tx("ให้ผู้ปกครองเลือกเวลาสำหรับ")}</p>
                {mine.length > 0 ? (
                  <ul className="space-y-1.5">
                    {shown(mine).map((r, i) => <InterestItem key={r.key} r={r} ticked={ticked} extra={wishFor(kids[0], r) ?? (inlineKey === "@test" && ticked.length > 0 && i === shown(mine).length - 1 ? testBare(kids[0]) : undefined)} toggle={(id) => setOff((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))} />)}
                  </ul>
                ) : kids[0].subjects.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">{kids[0].subjects.map((x) => <span key={x} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", subjectColor(x).chip)}>{x}</span>)}</div>
                ) : <p className="text-xs text-muted-foreground">{tx("ยังไม่ได้ระบุวิชา / คอร์สที่สนใจ")}</p>}
              </div>
            )
          })()}
          {kids.length > 1 && kids.map((k, i) => {
            const on = !offKids.includes(k.id)
            const mine = kidInterestRows(k, kids, interests, courses)
            return (
              <div key={k.id} className={cn("space-y-1.5 rounded-xl bg-muted/40 p-2.5", !on && "opacity-60")}>
                <div className="flex items-center gap-2">
                  {kids.length > 1 && <Checkbox checked={on} aria-label={tx("ส่งให้ {0}", [k.name || tx("ลูกคนที่ {0}", [i + 1])])} onCheckedChange={() => toggleKid(k.id)} />}
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold">{k.name || tx("ลูกคนที่ {0}", [i + 1])}{k.grade && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{k.grade}</span>}</p>
                </div>
                {mine.length > 0 ? (
                  <ul className="space-y-1.5">
                    {shown(mine).map((r) => <InterestItem key={r.key} r={r} ticked={ticked} extra={on ? wishFor(k, r) : undefined} toggle={(id) => setOff((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))} />)}
                    {on && testWish(k)}
                  </ul>
                ) : k.subjects.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{tx("สนใจวิชา")} {k.subjects.map((x) => <span key={x} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", subjectColor(x).chip)}>{x}</span>)}</div>
                ) : <p className="text-xs text-muted-foreground">{tx("ยังไม่ได้ระบุวิชา / คอร์สที่สนใจ")}</p>}
              </div>
            )
          })}
          {/* owner 2026-12-15: Test with one child → the times (chips + tonal button) sit under the course, lined up with its name; this row is Cancel far LEFT · Send far RIGHT (outline, no white fill) */}
          {testInline ? (
            <>
            <div className="flex flex-nowrap items-center gap-2">
              {(sent.everSent || decision.action === "resend") && <Button size="s" variant="ghost" onClick={() => setComposing(false)}>{tx("ยกเลิก")}</Button>}
              <div className="ml-auto flex flex-nowrap items-end gap-2">
                <div className="flex h-8 items-center gap-2">
                  <CourseWishEditor bare part="button" kid={kids[0]} courseId={inlineKey!} disabled={!canSend || !ticked.length} startDate={false} onChange={(w) => saveWish(kids[0], inlineKey!, w)} />
                  {sendBtn}
                </div>
              </div>
            </div>
            {/* owner 2026-12-23 (phone): the hint had sat inside the no-wrap row and ran out of the card — it gets its own line under the buttons */}
            {!canSend && <p className="text-right text-2xs text-muted-foreground">ต้องผูก LINE ใน Inbox ก่อน</p>}
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {sendBtn}
              {(sent.everSent || decision.action === "resend") && <Button size="s" variant="ghost" onClick={() => setComposing(false)}>{tx("ยกเลิก")}</Button>}
              {!canSend && <span className="text-2xs text-muted-foreground">ต้องผูก LINE ใน Inbox ก่อน</span>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** One even block per topic — same title style and spacing everywhere in the sheet. */
/**
 * owner 2026-11-20: the Lead at a glance — subjects · courses · the child's grade · how many children. Everything saves the moment it is
 * changed (no edit button), so staff keep it current while they talk to the family.
 */
type InterestRow = { key: string; courseId: ID | null; classId?: string | null; when?: string; title: string; sub: string; grades: string[]; trial: boolean; at: string; manual: boolean }
/** owner 2026-12-15: ONE line per COURSE — the classes the parent tapped in the Catalog are listed on that line (day + time, joined with ・) */
function mergeCourseRows(rows: InterestRow[]): InterestRow[] {
  const by = new Map<string, InterestRow>()
  for (const r of rows) {
    const g = r.courseId ? by.get(r.courseId) : undefined
    if (g) by.set(r.courseId!, { ...g, sub: [g.sub, r.when || r.sub].filter(Boolean).join(" ・ ") })
    else by.set(r.courseId ?? r.key, { ...r, sub: r.when || r.sub })
  }
  return [...by.values()]
}
/** a child's courses of interest: the ones staff added to THIS child — plus, when the family has just one child, what the parent tapped in the catalog (it can only be theirs) */
function kidInterestRows(kid: LeadKid, kids: LeadKid[], interests: ReturnType<typeof catalogInterests>, courses: { id: ID; name: string }[]): InterestRow[] {
  const manual: InterestRow[] = kid.courseIds.map((cid) => ({ key: `m_${cid}`, courseId: cid, title: nm(courses.find((x) => x.id === cid)?.name ?? "—"), sub: "", grades: [], trial: false, at: "", manual: true }))
  return kids.length === 1 ? [...catalogRowsOf(kids, interests), ...manual] : manual
}
/** catalog taps no child has been given yet */
function catalogRowsOf(kids: LeadKid[], interests: ReturnType<typeof catalogInterests>): InterestRow[] {
  const assigned = new Set(kids.flatMap((k) => k.courseIds))
  return interests.filter((i) => !(i.courseId && assigned.has(i.courseId)))
    .map((i) => ({ key: i.id, courseId: i.courseId, classId: i.classId, when: i.when, title: i.course || i.className, sub: i.course && i.className ? `${i.className} · ${i.when}` : !i.className ? "ยังไม่มีรอบเรียน" : i.when, grades: i.grades, trial: i.action === "trial", at: i.at, manual: false }))
}

/**
 * owner 2026-11-20: every child has their own block — name · grade · subjects / courses of interest · note. Each field saves as soon as it is changed. With more than one
 * child, what the parent tapped in the catalog waits in its own list until it is given to a child.
 */
/** schools the family hopes to enter — chips (rank · name · ×) + one picker to add (owner 2026-11-23) */
function TargetSchools({ targets, canManage, province, onChange }: { targets: TargetSchool[]; canManage: boolean; province?: string; onChange: (t: TargetSchool[]) => void }) {
  if (!targets.length && !canManage) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {targets.map((t, i) => (
        <span key={`${t.school}-${i}`} className="inline-flex h-6 items-center gap-1 rounded-full bg-muted pl-2 pr-1 text-xs">
          <span className="tabular-nums text-muted-foreground">{i + 1}</span><span className="max-w-40 truncate" title={t.school}>{t.school}</span>
          {canManage && <Button size="icon-s" variant="ghost" type="button" className="size-4" aria-label={tx("เอาโรงเรียนนี้ออก")} onClick={() => onChange(targets.filter((_, j) => j !== i))}><XIcon className="size-3" /></Button>}
        </span>
      ))}
      {canManage && targets.length < 3 && (
        <SchoolPicker key={targets.length} className="h-7 w-52 max-sm:h-10 max-sm:w-full" province={province} onChange={(v) => v.school && onChange([...targets, { school: v.school, schoolId: v.schoolId }])} />
      )}
    </div>
  )
}

/** owner 2026-11-25: the child as a quiet summary — name · grade, subjects, each course with the days / start the parent chose, the schools they hope for, the note */
function KidPreview({ k, index, kids, interests, canManage, province, onEdit, onAddNote }: { k: LeadKid; index: number; kids: LeadKid[]; interests: ReturnType<typeof catalogInterests>; canManage: boolean; province?: string; onEdit: () => void; onAddNote: (text: string) => void }) {
  const courses = useStore((s) => s.courses)
  const students = useStore((s) => s.students)
  const rows = mergeCourseRows(kidInterestRows(k, kids, interests, courses))
  const schools = k.targetSchools ?? (k.studentId ? students.find((x) => x.id === k.studentId)?.targetSchools : undefined) ?? []
  const wishText = (cid?: ID) => {
    const w = cid ? k.wishes?.[cid] : undefined
    const parts = [w?.slots.length ? w.slots.map((x) => `${weekdayShort(x.weekday)} ${x.start}`).join(", ") : "", w?.startDate ? `${tx("เริ่ม")} ${fmtDate(w.startDate, { weekday: true })}` : ""].filter(Boolean)
    return parts.join(" · ")
  }
  void province
  const many = kids.length > 1
  return (
    <section className="space-y-1 rounded-xl bg-muted/40 p-2.5">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{many && <span className="mr-1.5 text-xs font-semibold text-muted-foreground">{index + 1}</span>}{k.name || tx("ลูกคนที่ {0}", [index + 1])}{k.grade && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{k.grade}</span>}</p>
        {/* the subjects only when no course is picked yet — a course already says its subject */}
        {rows.length === 0 && k.subjects.map((x) => <span key={x} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", subjectColor(x).chip)}>{x}</span>)}
        {canManage && <Button size="xs" variant="ghost" type="button" onClick={onEdit}><PencilIcon /> {tx("แก้ไข")}</Button>}
      </div>
      {rows.length > 0 ? (
        // owner 2026-12-15: crowded → the courses are ONE list inside the card (a hairline between them), each = name + its class time; the parent's wished times only if they exist
        <ul className="divide-y divide-foreground/5 pt-1">
          {rows.map((r) => (
            <li key={r.key} className="space-y-0.5 py-2 text-xs first:pt-1 last:pb-0">
              <p className="text-sm">{r.title}</p>
              {r.sub && <p className="text-muted-foreground">{r.sub}</p>}
              {r.courseId && wishText(r.courseId) && <p className="text-muted-foreground">{tx("เวลาที่ผู้ปกครองสนใจ")} · {wishText(r.courseId)}</p>}
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-muted-foreground">{tx("ยังไม่ได้เลือกคอร์ส")}</p>}
      {schools.length > 0 && <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground"><TargetIcon className="size-3.5" />{schools.map((t, j) => <span key={j}>{j + 1} {t.school}</span>)}</p>}
      <KidNotes k={k} canManage={canManage} onAdd={onAddNote} />
    </section>
  )
}

let x_seq = 0 // keeps two notes added in the same millisecond apart
/** a child's notes as a LOG: each one = text · who · when, and a field that adds the next (Enter adds, Shift+Enter = new line) */
function KidNotes({ k, canManage, onAdd }: { k: LeadKid; canManage: boolean; onAdd: (text: string) => void }) {
  const staff = useStore((s) => s.staff)
  const [text, setText] = useState("")
  const list = [...(k.note ? [{ id: "legacy", at: "", by: "", text: k.note }] : []), ...(k.notes ?? [])]
  const add = () => { const v = text.trim(); if (!v) return; onAdd(v); setText("") }
  return (
    <div className="space-y-1.5">
      {list.length > 0 && (
        <ul className="space-y-1.5">
          {list.map((n) => (
            <li key={n.id} className="rounded-xl bg-background/70 px-3 py-1.5">
              <p className="whitespace-pre-wrap text-xs">{n.text}</p>
              {n.at && <p className="text-2xs text-muted-foreground">{nm(staff.find((st) => st.id === n.by)?.nickname ?? "—")} · {fmtDateTime(n.at)}</p>}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <div className="flex items-end gap-2">
          <Textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("เพิ่มโน้ตเรื่องลูกคนนี้")} aria-label={tx("เพิ่มโน้ตเรื่องลูกคนนี้")} className="min-h-8 flex-1 py-1.5 max-sm:min-h-10"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); add() } }} />
          <Button size="s" type="button" variant="outline" className="max-sm:h-10" disabled={!text.trim()} onClick={add}>{tx("เพิ่ม")}</Button>
        </div>
      )}
    </div>
  )
}

/** one labelled line of the child edit form */
function KidField({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><p className="text-xs font-medium text-muted-foreground">{label}</p>{children}</div>
}

function LeadKids({ lead, canManage, kids, interests, onOpenFamily }: { lead: Lead; canManage: boolean; kids: LeadKid[]; interests: ReturnType<typeof catalogInterests>; onOpenFamily: () => void }) {
  const branch = useStore((s) => s.branches.find((b) => b.id === lead.branchId))
  const courses = useStore((s) => s.courses)
  const saveLead = useStore((s) => s.saveLead)
  const allStudents = useStore((s) => s.students)
  const me = useStore((s) => s.me())
  const now = useNow()
  const [pickingFor, setPickingFor] = useState<string | null>(null)
  // owner 2026-11-25: each child is a PREVIEW by default; “แก้ไข” opens the edit form on a draft, “บันทึก” writes it once and goes back to the preview (a child with no name yet starts in edit)
  const [drafts, setDrafts] = useState<Record<string, LeadKid>>({})
  if (!branch) return null
  const save = (next: LeadKid[]) => report(saveLead({ ...lead, ...flatFromKids(next) }, { quick: true }), "บันทึกแล้ว")
  const patch = (id: string, p: Partial<LeadKid>) => {
    if (id in drafts) setDrafts((d) => ({ ...d, [id]: { ...d[id], ...p } }))
    else save(kids.map((k) => (k.id === id ? { ...k, ...p } : k)))
  }
  const endEdit = (id: string) => setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([key]) => key !== id)))
  const saveKid = (id: string) => { if (drafts[id]) save(kids.map((k) => (k.id === id ? drafts[id] : k))); endEdit(id) }
  // owner 2026-12-15: a note is added the moment it is written (preview or edit) — never waits for “บันทึก”, never overwrites the others
  const addKidNote = (id: string, text: string) => {
    const entry = { id: `kn${now.getTime().toString(36)}${(x_seq++).toString(36)}`, at: now.toISOString(), by: me?.id ?? "", text }
    const add = (x: LeadKid) => (x.id === id ? { ...x, notes: [...(x.notes ?? []), entry] } : x)
    if (id in drafts) setDrafts((d) => ({ ...d, [id]: add(d[id]) }))
    save(kids.map(add))
  }
  const unassigned = kids.length > 1 ? catalogRowsOf(kids, interests) : []
  const picking = pickingFor ? (drafts[pickingFor] ?? kids.find((k) => k.id === pickingFor)) : undefined
  return (
    <div className="space-y-4">
      {/* owner 2026-11-25: the ONE place for what we know — the guardian first, then each child (grade · courses · wished days / times · start day) */}
      <LeadParentCard lead={lead} canEdit={canManage} onOpenFamily={onOpenFamily} />
      {kids.map((kid, i) => {
        const editing = kid.id in drafts
        const k = drafts[kid.id] ?? kid
        return (
        <Fragment key={kid.id}>
        {/* owner 2026-12-23: the sheet only PREVIEWS the child — “แก้ไข” opens the form in a modal (a bottom sheet on a phone) */}
        <KidPreview k={kid} index={i} kids={kids} interests={interests} canManage={canManage} province={branch.province} onEdit={() => setDrafts((d) => ({ ...d, [kid.id]: kid }))} onAddNote={(text) => addKidNote(kid.id, text)} />
        {/* always mounted, `open` flips — a dialog that mounts already open has no enter animation */}
        <Dialog open={editing} onOpenChange={(o) => { if (!o) endEdit(kid.id) }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto lg:max-w-md">
        <DialogHeader><DialogTitle>{tx("แก้ไขข้อมูลลูกคนที่ {0}", [i + 1])}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <KidField label={tx("ชื่อ")}>
              <Input key={`${k.id}-${nm(k.name)}`} className="h-9 max-sm:h-10" defaultValue={k.name} disabled={!canManage} placeholder={tx("ชื่อลูกคนที่ {0}", [i + 1])} aria-label={tx("ชื่อลูกคนที่ {0}", [i + 1])}
                onBlur={(e) => { const v = e.target.value.trim(); if (v !== k.name) patch(k.id, { name: v }) }} />
            </KidField>
            <KidField label={tx("ชั้น")}>
              <NativeSelect className="w-full" aria-label={tx("ชั้นของลูกคนที่ {0}", [i + 1])} disabled={!canManage} value={k.grade} placeholder="ชั้น"
                onChange={(e) => patch(k.id, { grade: e.target.value })} options={branch.grades.map((x) => ({ value: x, label: x }))} />
            </KidField>
          </div>
          <KidField label={tx("วิชาที่สนใจ")}>
            <div className="flex flex-wrap items-center gap-2">
              {branch.subjects.map((x) => {
                const on = k.subjects.includes(x)
                return (
                  <Button key={x} variant="ghost" size="inline" type="button" disabled={!canManage} aria-pressed={on} title="วิชาที่สนใจ" onClick={() => patch(k.id, { subjects: on ? k.subjects.filter((y) => y !== x) : [...k.subjects, x] })}
                    className={cn("rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset max-sm:min-h-9 max-sm:px-3.5 max-sm:text-sm", on ? cn(subjectColor(x).chip, "ring-transparent") : "text-muted-foreground ring-border hover:bg-muted")}>{x}</Button>
                )
              })}
            </div>
          </KidField>
          <KidField label={tx("คอร์สที่สนใจ")}>
            {(() => {
              const rows = mergeCourseRows(kidInterestRows(k, kids, interests, courses))
              return (
                <div className="space-y-2">
                  {rows.length > 0 && (
                    <ul className="divide-y rounded-xl border bg-background/60">
                      {rows.map((r) => (
                        <li key={r.key} className="px-3 py-2.5">
                          <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{r.title}{r.grades.length > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{r.grades.join(" · ")}</span>}</p>
                            {r.sub && <p className="text-xs text-muted-foreground">{r.sub}</p>}
                          </div>
                          {!r.manual && <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-2xs font-medium", tagChip("interest", "catalog"))} title="ผู้ปกครองกด สนใจ ใน Catalog"><BookOpenIcon className="size-2.5" /> Catalog</span>}
                          {r.trial && <Pill tone="amber">ขอนัดทดลองเรียน</Pill>}
                          {r.at && <span className="shrink-0 text-2xs text-muted-foreground">{fmtDate(r.at.slice(0, 10), { year: true })}</span>}
                          {r.manual && canManage && <Button variant="ghost" size="icon-s" type="button" className="max-sm:size-9" aria-label="เอาคอร์สนี้ออก" onClick={() => patch(k.id, { courseIds: k.courseIds.filter((x) => x !== r.courseId) })}><XIcon /></Button>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {canManage && <Button size="s" variant="outline" type="button" className="max-sm:h-10" onClick={() => setPickingFor(k.id)}><PlusIcon /> {k.courseIds.length ? tx("เพิ่มคอร์ส") : tx("เลือกคอร์ส")}</Button>}
                </div>
              )
            })()}
          </KidField>
          {/* owner 2026-11-23: the schools the family hopes to enter (max 3, best first) */}
          <KidField label={tx("โรงเรียนที่อยากสอบเข้า")}>
            <TargetSchools targets={k.targetSchools ?? (k.studentId ? allStudents.find((x) => x.id === k.studentId)?.targetSchools : undefined) ?? []} canManage={canManage} province={branch.province}
              onChange={(t) => patch(k.id, { targetSchools: t.length ? t : undefined })} />
          </KidField>
          <KidField label={tx("โน้ตเรื่องลูกคนนี้")}><KidNotes k={k} canManage={canManage} onAdd={(text) => addKidNote(k.id, text)} /></KidField>
        </div>
        <DialogFooter className="max-sm:flex-row max-sm:items-center">
          {canManage && kids.length > 1 && <Button size="s" variant="ghost" type="button" className="mr-auto text-destructive max-sm:h-10" onClick={() => { save(kids.filter((x) => x.id !== k.id)); endEdit(kid.id) }}>{tx("เอาลูกคนที่ {0} ออก", [i + 1])}</Button>}
          <Button size="s" variant="ghost" type="button" className="max-sm:h-10" onClick={() => endEdit(kid.id)}>{tx("ยกเลิก")}</Button>
          <Button size="s" type="button" className="max-sm:h-10 max-sm:px-5" onClick={() => saveKid(kid.id)}>{tx("บันทึก")}</Button>
        </DialogFooter>
        </DialogContent>
        </Dialog>
        </Fragment>
        )
      })}
      {canManage && kids.length < 6 && <Button size="s" variant="outline" type="button" onClick={() => { const nk: LeadKid = { id: `k${Date.now().toString(36)}`, name: "", grade: "", subjects: [], courseIds: [], note: "" }; save([...kids, nk]); setDrafts((d) => ({ ...d, [nk.id]: nk })) }}><PlusIcon /> เพิ่มลูก</Button>}
      {unassigned.length > 0 && (
        <div className="space-y-1.5 border-t pt-3">
          <p className="flex items-center gap-1 text-xs font-semibold"><BookOpenIcon className="size-3.5 text-muted-foreground" /> จาก Catalog — ยังไม่ได้เลือกว่าเป็นของลูกคนไหน</p>
          <ul className="divide-y rounded-xl border">
            {unassigned.map((r) => (
              <li key={r.key} className="flex items-center gap-2 px-2.5 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{r.title}</p>
                  {r.sub && <p className="text-xs text-muted-foreground">{r.sub}</p>}
                </div>
                {r.trial && <Pill tone="amber">ขอนัดทดลองเรียน</Pill>}
                {canManage && r.courseId && (
                  <NativeSelect className="w-36 shrink-0" aria-label="ให้ลูกคนไหน" value="" placeholder="ให้ลูกคนไหน"
                    onChange={(e) => { const kid = kids.find((x) => x.id === e.target.value); if (kid) patch(kid.id, { courseIds: [...new Set([...kid.courseIds, r.courseId!])] }) }}
                    options={kids.map((x, j) => ({ value: x.id, label: x.name || tx("ลูกคนที่ {0}", [j + 1]) }))} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {picking && (
        <CoursePicker forForm branch={branch} today={toDateStr(now)} studentGrade={picking.grade || undefined} onInvoice={picking.courseIds} interestedIds={interests.map((i) => i.courseId).filter((x): x is ID => !!x)} onClose={() => setPickingFor(null)}
          onConfirm={(picked) => { patch(picking.id, { courseIds: [...new Set([...picking.courseIds, ...picked.map((c) => c.id)])] }); setPickingFor(null) }} />
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-2xl border p-3">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

function InterestItem({ r, ticked, toggle, extra }: { r: InterestRow; ticked: ID[]; toggle: (courseId: ID) => void; extra?: React.ReactNode }) {
  return (
    <li className={cn(extra && "rounded-xl bg-background/60 p-2")}>
     <div className="flex items-start gap-2">
      <Checkbox className="mt-0.5" checked={!!r.courseId && ticked.includes(r.courseId)} disabled={!r.courseId} aria-label={`เลือก ${r.title}`} onCheckedChange={() => r.courseId && toggle(r.courseId)} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">{r.title}{r.grades.length > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{r.grades.join(" · ")}</span>}</p>
        {r.sub && <p className="whitespace-pre-line text-xs text-muted-foreground">{r.sub}</p>}
      </div>
      {!r.manual && <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-2xs font-medium", tagChip("interest", "catalog"))}><BookOpenIcon className="size-2.5" /> Catalog</span>}
     </div>
     {/* the courses' times sit UNDER the whole row (full width), lined up with the course name — not squeezed beside the Catalog tag */}
     {extra && <div className="mt-1.5 pl-6">{extra}</div>}
    </li>
  )
}
