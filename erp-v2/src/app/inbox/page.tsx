"use client"

import { familyDisplay } from "@/domain/rules/people"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { MenuButton, PageMoreSheet, SearchBox } from "@/components/app/page-layout"
import { ArrowLeftIcon, ListFilterIcon, FlagIcon, BookOpenIcon, CalendarSearchIcon, PlusIcon, RadioIcon, ArrowUpIcon, Loader2Icon, SparklesIcon, UserSearchIcon, UserCheckIcon, ChevronDownIcon, CheckIcon, ClipboardListIcon, FileTextIcon, GraduationCapIcon, HeartHandshakeIcon, ImageIcon, LogOutIcon, MegaphoneIcon, ReceiptIcon, SearchIcon, UserPlusIcon, XIcon, GripVerticalIcon, CheckCircle2Icon, UsersIcon, BadgeCheckIcon, TargetIcon, UserRoundIcon, UsersRoundIcon, UserXIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ExitRequestDialog } from "@/components/app/student-exit"
import { BroadcastDialog } from "@/components/inbox/broadcast-dialog"
import { formEnabled } from "@/domain/rules/forms"
import { sendCatalogToChat, sendCustomFormToChat, sendSurveyToChat } from "@/lib/forms"
import { useSendForm } from "@/components/forms/send-form"
import { CatalogRequestCard } from "@/components/inbox/catalog-request-card"
import { CalendarPanel } from "@/components/inbox/calendar-panel"
import { SendEnrollDialog } from "@/components/inbox/send-enroll-dialog"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { FamilyForm } from "@/components/app/family-form"
import { FamilySheet } from "@/components/app/family-sheet"
import { CustomerPicker } from "@/components/app/customer-picker"
import { StudentSheet } from "@/components/app/student-sheet"
import { avatarTone, initial } from "@/components/app/subject-color"
import { FOLLOW_UP_SOFT } from "@/components/app/tags"
import { FormLinkBubble, FormRequestBubble } from "@/components/inbox/form-request-bubble"
import { FormSubmissionBubble } from "@/components/inbox/form-submission-bubble"
import { AllMessagesChip, SuggestionChips } from "@/components/inbox/suggestion-chips"
import { MessageBubble } from "@/components/inbox/message-bubble"
import { ExitFormChatCard, isExitFormMessage, ParentRequestChatCard, EnrollSubmissionChatCard, isEnrollSubmissionMessage } from "@/components/inbox/parent-cards"
import { SendFormDialog } from "@/components/inbox/send-form-dialog"
import { GroupSheet } from "@/components/inbox/group-sheet"
import { PersonAvatar } from "@/components/app/photo-cell"
import { LinkLineBanner, LinkLineButton, type LinkTarget } from "@/components/inbox/link-line-banner"
import { groupMemberLabel } from "@/domain/rules/inbox"
import { LeadDialog } from "@/components/crm/lead-dialog"
import { LinkWhoDialog } from "@/components/inbox/link-who-dialog"
import { interestCourseIdsFor, leadKids } from "@/domain/rules/crm"
import { startFamilySet } from "@/lib/family-set"
import { LeadSheet } from "@/components/crm/lead-sheet"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Marker, MarkerContent } from "@/components/ui/marker"
import { fmtDate } from "@/domain/dates"
import { chatDayLabel, chatListTime, groupByDay, QUICK_REPLIES, CHANNEL_LABEL, CONVERSATION_TYPE_LABEL, conversationName, conversationType, type ConversationType, formLinkOf, SOURCE_OF_CHANNEL, unreadCount } from "@/domain/rules/inbox"
import { can } from "@/domain/rules/permissions"
import type { ChatMessage, Conversation, FormSubmission, FormType, ID, Student } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useBranch, useNow, useQueryState, useToday } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { Textarea } from "@/components/ui/textarea"
import { nm } from "@/lib/i18n"

const LIST_DEFAULT = 288
/** tablet: dragging the list narrower than this folds it */
const FOLD_AT = 170
const clampWidth = (w: number) => Math.min(480, Math.max(240, Math.round(w)))

export default function InboxPage() {
  const branch = useBranch()
  const families = useStore((s) => s.families)
  const leads = useStore((s) => s.leads)
  // the linked family's / lead's current name — never a stale copy
  const conversations = useStore((s) => s.conversations).filter((c) => c.branchId === branch.id).map((c) => ({ ...c, name: conversationName(c, families, leads) }))
  const messages = useStore((s) => s.messages)
  const staff = useStore((s) => s.staff)
  const students = useStore((s) => s.students)
  const openConversation = useStore((s) => s.openConversation)
  const assign = useStore((s) => s.assignConversation)
  const toggleFollowUp = useStore((s) => s.toggleFollowUp)
  const send = useStore((s) => s.sendChatMessage)
  const simulateReply = useStore((s) => s.simulateParentReply)
  const mergeLive = useStore((s) => s.mergeLiveConversations)
  const linkFamily = useStore((s) => s.linkConversationToFamily)
  const [whoFamily, setWhoFamily] = useState<ID | null>(null)
  const linkLead = useStore((s) => s.linkConversationToLead)

  const [selectedId, setSelectedId] = useState<ID | null>(conversations[0]?.id ?? null)
  // owner 2026-12-15 (phone, below sm): Inbox opens on the LIST alone; a tap opens that person's chat full screen, ← goes back to the list.
  // From sm up both sit side by side as before, so this flag only matters on a phone.
  const [chatOpen, setChatOpen] = useState(false)
  // deep link from the student modal's chat button: /inbox?conversation=<id>
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("conversation")
    if (wanted) { setSelectedId(wanted); setChatOpen(true) } // eslint-disable-line react-hooks/set-state-in-effect
  }, [])
  // owner 2026-12-15: /inbox?linkTo=<kind>:<id> — the chat button of a person with no LINE chat lands here with the “ผูก LINE” helper
  const [linkTarget, setLinkTarget] = useState<LinkTarget | null>(null)
  useEffect(() => {
    const [kind, ...rest] = (new URLSearchParams(window.location.search).get("linkTo") ?? "").split(":")
    const id = rest.join(":")
    if ((kind === "lead" || kind === "family" || kind === "student") && id) setLinkTarget({ kind, id }) // eslint-disable-line react-hooks/set-state-in-effect
  }, [])
  const [search, setSearch] = useState("")
  const [searching, setSearching] = useState(false)
  // owner 2026-10-06: filters sync to the URL (?type=&read=&assignee=) so a reload or shared link keeps them
  const [typeFilter, setTypeFilter] = useQueryState<"all" | "followup" | ConversationType>("type", "all")
  const [readFilter, setReadFilter] = useQueryState<"all" | "unread" | "read">("read", "all")
  const userId = useStore((s) => s.userId)
  const [assigneeFilter, setAssigneeFilter] = useQueryState<string>("assignee", "all")
  const assignees = [...new Set(conversations.map((c) => c.assigneeId).filter((x): x is string => !!x && x !== userId))]
  const assigneeChips = [
    { key: "all", label: "ทุกคน", count: conversations.length },
    { key: "me", label: "ของฉัน", count: conversations.filter((c) => c.assigneeId === userId).length },
    { key: "none", label: "ยังไม่มอบหมาย", count: conversations.filter((c) => !c.assigneeId).length },
    ...assignees.map((id) => ({ key: id, label: nm(staff.find((x) => x.id === id)?.nickname ?? "—"), count: conversations.filter((c) => c.assigneeId === id).length })),
  ]
  // list width: dragged on the divider, remembered on this device only
  const [listWidth, setListWidth] = useState(LIST_DEFAULT)
  useEffect(() => { try { const w = Number(localStorage.getItem("inbox.listWidth")); if (w) setListWidth(clampWidth(w)) } catch {} }, []) // eslint-disable-line react-hooks/set-state-in-effect
  // owner 2026-12-15: on a TABLET only (sm–lg; not phone, not desktop) the list can be folded away so the chat gets the whole width (remembered on this device)
  const [listHidden, setListHidden] = useState(false)
  useEffect(() => { try { if (localStorage.getItem("inbox.listHidden") === "1") setListHidden(true) } catch {} }, []) // eslint-disable-line react-hooks/set-state-in-effect
  const toggleList = (hide: boolean) => { setListHidden(hide); try { localStorage.setItem("inbox.listHidden", hide ? "1" : "0") } catch {} }
  const saveWidth = (w: number) => { const v = clampWidth(w); setListWidth(v); try { localStorage.setItem("inbox.listWidth", String(v)) } catch {} }
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    // owner 2026-12-15: DRAG only (no tap). On a tablet, dragging the list narrower than FOLD_AT folds it away; dragging the handle out from the edge opens it again
    const tablet = window.matchMedia("(min-width: 640px) and (max-width: 1023px)").matches
    const x0 = e.clientX, w0 = tablet && listHidden ? 0 : listWidth
    let last = listWidth, hide = tablet && listHidden
    const move = (ev: PointerEvent) => {
      const raw = w0 + ev.clientX - x0
      if (tablet) { hide = raw < FOLD_AT; setListHidden(hide) }
      if (!hide) { last = clampWidth(raw); setListWidth(last) }
    }
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); document.body.style.cursor = ""
      if (tablet) toggleList(hide)
      if (!hide) saveWidth(last)
    }
    document.body.style.cursor = "col-resize"
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }
  const [sendingEnroll, setSendingEnroll] = useState(false)
  // owner 2026-11-20: Enroll form travels with the invoice — after drafting one from the enroll dialog, come back to it with that invoice picked
  const [enrollBack, setEnrollBack] = useState(false)
  const [draft, setDraft] = useState("")
  /** the chip the draft came from — logged when the message is really sent */
  const [pendingSuggest, setPendingSuggest] = useState<{ key: string; kind: import("@/domain/rules/suggestions").SuggestKind; text: string }[]>([])
  const [chipsShrink, setChipsShrink] = useState(0)
  const logSuggested = useStore((s) => s.logSuggestedMessage)
  // owner 2026-12-15: a chip adds its text to the composer — the first fills it, the next ones go on the following lines; a used chip stays but is disabled
  const addToDraft = (text: string) => { setDraft((d) => (d.trim() ? `${d.replace(/\s+$/, "")}\n${text}` : text)); composer.current?.focus() }
  const fillFromSuggestion = (s: { key: string; kind: import("@/domain/rules/suggestions").SuggestKind; text: string }) => { setPendingSuggest((p) => [...(draft.trim() ? p : []), s]); addToDraft(s.text) }
  // owner 2026-10-19: another page prepared a message for this chat (e.g. "ขอหมุดบ้าน" on Transport › Zones) — it waits in
  // the box; the admin reads it and presses send. Kept out of the URL (it names the child).
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem("inbox-draft") ?? "null") as { conversationId: string; text: string } | null
      sessionStorage.removeItem("inbox-draft")
      if (d && d.conversationId === new URLSearchParams(window.location.search).get("conversation")) setDraft(d.text) // eslint-disable-line react-hooks/set-state-in-effect
    } catch { /* no storage — nothing to prefill */ }
  }, [])
  const [sending, setSending] = useState(false)
  const [openStudentId, setOpenStudentId] = useState<ID | null>(null)
  const [openLeadId, setOpenLeadId] = useState<ID | null>(null)
  const [openFamilyId, setOpenFamilyId] = useState<ID | null>(null)
  const [linking, setLinking] = useState(false)
  const now = useNow()
  const [groupInfo, setGroupInfo] = useState(false)
  const viaGroup = (fn: () => void) => (selected?.group ? setConfirmGroupSend(() => fn) : fn())
  // a LINE group: everyone in it sees what we send → ask once before any form / catalog goes in (owner 2026-11-12)
  const [confirmGroupSend, setConfirmGroupSend] = useState<(() => void) | null>(null)
  const [pickingLink, setPickingLink] = useState(false)
  const [creatingFamily, setCreatingFamily] = useState(false)
  const [creatingLead, setCreatingLead] = useState(false)
  const [sendingFormOpen, setSendingFormOpen] = useState(false)
  const [formType, setFormType] = useState<FormType | undefined>(undefined)
  const [formSubjects, setFormSubjects] = useState<string[] | undefined>(undefined)
  const [exitStudent, setExitStudent] = useState<Student | null>(null)
  const [broadcasting, setBroadcasting] = useState(false)
  const sendImage = useStore((s) => s.sendChatImage)
  const imageInput = useRef<HTMLInputElement>(null)
  const [submissions, setSubmissions] = useState<FormSubmission[]>([])

  // Polls the real LINE webhook's server-side store so messages a parent sends show up here without
  // a manual refresh. `/api/line/webhook` is the writer; this page is just a reader.
  const syncLive = useCallback(() => {
    fetch("/api/line/conversations")
      .then((r) => r.json())
      .then((data: { conversations: Conversation[]; messages: ChatMessage[] }) => mergeLive(data.conversations, data.messages))
      .catch(() => {})
  }, [mergeLive])
  useEffect(() => {
    syncLive()
    const t = setInterval(syncLive, 4000)
    return () => clearInterval(t)
  }, [syncLive])

  // Same live status source form_request/form_submission bubbles below read from — mergeLiveConversations
  // never patches an existing message, so status always comes from this poll, joined at render time.
  const pollSubmissions = useCallback(() => {
    fetch("/api/forms/submissions").then((r) => r.json()).then((d) => setSubmissions(d.submissions ?? [])).catch(() => {})
  }, [])
  useEffect(() => {
    pollSubmissions()
    const t = setInterval(pollSubmissions, 5000)
    return () => clearInterval(t)
  }, [pollSubmissions])

  const lastMessage = (id: ID) => [...messages].filter((m) => m.conversationId === id).sort((a, b) => b.at.localeCompare(a.at))[0]

  const filtered = conversations
    .filter((c) => typeFilter === "all" || (typeFilter === "followup" ? !!c.followUp : conversationType(c, leads) === typeFilter))
    .filter((c) => readFilter === "all" || (readFilter === "unread" ? c.unread : !c.unread))
    .filter((c) => assigneeFilter === "all" || (assigneeFilter === "none" ? !c.assigneeId : c.assigneeId === (assigneeFilter === "me" ? userId : assigneeFilter)))
    .filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))

  const selected = conversations.find((c) => c.id === selectedId) ?? null
  const today = useToday()
  const thread = selected ? messages.filter((m) => m.conversationId === selected.id).sort((a, b) => a.at.localeCompare(b.at)) : []
  // AI Elements "Message Scroller": open a chat at its latest message; a new one keeps you at the bottom
  // unless you scrolled up to read
  const scroller = useRef<HTMLDivElement>(null)
  const threadEnd = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  // owner 2026-10-22: Calendar Preview beside the chat (free times → reply text · the week's sessions)
  const [calOpen, setCalOpen] = useState(false)
  const atBottom = useRef(true)
  useLayoutEffect(() => { atBottom.current = true; threadEnd.current?.scrollIntoView({ block: "end" }) }, [selectedId])
  useLayoutEffect(() => { if (atBottom.current) threadEnd.current?.scrollIntoView({ block: "end" }) }, [thread.length])
  const family = selected?.familyId ? families.find((f) => f.id === selected.familyId) : null
  const lead = selected?.leadId ? leads.find((l) => l.id === selected.leadId) : null
  const isNote = draft.trim().startsWith("//")
  // the family's children still studying — "ลาออก" asks which one (a form already sent can be sent again)
  const kids = family ? students.filter((x) => x.familyId === family.id && !x.archived && x.exit?.status !== "closed") : []
  // owner 2026-10-05: which forms this chat already got (✓ + date in the "+" menu) — sending again is always allowed
  const surveyCamps = useStore((s) => s.surveyCampaigns)
  // owner 2026-10-22: the company's own forms (Settings › ระบบ › ฟอร์ม) are sent from here too
  const customForms = useStore((s) => s.formDefs).filter((f) => f.kind === "custom" && f.active)
  const formResponses = useStore((s) => s.formResponses)
  // a form with choices the admin offers (times / classes) asks for them first
  // owner 2026-12-08: Enroll / NPS follow the branch's Forms switches too
  const chatBranch = useStore((s) => s.branches.find((b) => b.id === selected?.branchId))
  const enrollOn = !chatBranch || formEnabled(chatBranch, "enroll")
  const surveyOn = !chatBranch || formEnabled(chatBranch, "survey")
  const formSender = useSendForm(students.find((x) => x.familyId === family?.id)?.branchId ?? branch.id, async (f, offers) => { if (selected) report(await sendCustomFormToChat(selected.id, f, offers), `ส่ง “${f.name}” แล้ว`) })
  const lastAt = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x).sort().at(-1)
  const linkSent = (prefix: string) => lastAt(thread.filter((m) => m.author === "staff" && m.text.includes(`token=${prefix}`)).map((m) => m.at))
  const sentAt = {
    test: lastAt(thread.filter((m) => m.kind === "form_request" && m.meta?.formKind === "form_request" && m.meta.type === "test").map((m) => m.at)),
    trial: lastAt(thread.filter((m) => m.kind === "form_request" && m.meta?.formKind === "form_request" && m.meta.type === "trial").map((m) => m.at)),
    enroll: linkSent("pe_"),
    exit: lastAt([linkSent("pf_"), ...kids.map((k) => k.exit?.sentAt)]),
    survey: lastAt([linkSent("ps_"), ...surveyCamps.filter((c) => family && c.recipients.some((r) => r.familyId === family.id)).map((c) => c.sentAt)]),
  }
  const uploadImage = async (file: File) => {
    if (!selected) return
    const body = new FormData()
    body.append("file", file)
    body.append("conversationId", selected.id)
    setSending(true)
    try {
      const r = await fetch("/api/line/media", { method: "POST", body }).then((x) => x.json())
      if (!r.ok) return report({ ok: false, error: r.error ?? "อัปโหลดรูปไม่สำเร็จ" }, "")
      if (isLive(selected.id)) { syncLive(); report({ ok: true, value: undefined }, r.pushed ? "ส่งรูปทาง LINE แล้ว" : (r.note ?? "บันทึกรูปแล้ว")) }
      else report(sendImage(selected.id, r.mediaId), "ส่งรูปแล้ว")
    } catch {
      report({ ok: false, error: "เรียก API ไม่ได้" }, "")
    } finally {
      setSending(false)
    }
  }
  const isLive = (id: ID) => id.startsWith("line_")

  // pay slip sent in LINE → open this family's unpaid invoice with the photo attached to "บันทึกรับเงิน"
  const invoices = useStore((s) => s.invoices)
  const useAsSlip = (mediaId: string) => {
    const famId = family?.id ?? (lead?.trialStudentId ? students.find((s) => s.id === lead.trialStudentId)?.familyId : null)
    const kids = new Set(students.filter((s) => s.familyId && s.familyId === famId).map((s) => s.id))
    const open = invoices.filter((i) => kids.has(i.studentId) && (i.status === "approved" || i.status === "sent")).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    if (!open.length) return report({ ok: false, error: "แชทนี้ยังไม่มีใบแจ้งหนี้ที่รอชำระ — ผูกแชทกับครอบครัว/Lead และส่งใบแจ้งหนี้ก่อน" }, "")
    // owner 2026-10-16: the invoice opens right here, the photo attached as the slip — no jump to Billing
    setInvoicePanel({ id: open[0].id, slip: mediaId })
  }
  // owner 2026-10-16: draft an invoice for this parent's child straight from the chat (same panel as Billing)
  const [invoicePanel, setInvoicePanel] = useState<{ id: ID | "new"; studentId?: ID; slip?: string } | null>(null)
  const panelStudent = students.find((x) => x.id === invoicePanel?.studentId)
  const leadStudentId = lead?.trialStudentId && students.some((x) => x.id === lead.trialStudentId) ? lead.trialStudentId : undefined
  // owner 2026-10-16: course + classes are agreed in the chat and picked on the invoice — a brand-new lead becomes a student first
  const openInvoice = (studentId?: ID) => {
    const sid = studentId ?? kids[0]?.id ?? leadStudentId
    if (sid || !lead) return setInvoicePanel({ id: "new", studentId: sid })
    const r = useStore.getState().convertLeadToStudent(lead.id)
    if (report(r, "สร้างนักเรียนจาก Lead แล้ว — เลือกคอร์ส + คลาสในใบแจ้งหนี้ได้เลย")) setInvoicePanel({ id: "new", studentId: r.value.studentId })
  }

  const leadKidCount = lead ? leadKids(lead).length : 0
  const openFamilySet = () => {
    const r = startFamilySet(kids.length > 1 && family ? { familyId: family.id } : lead ? { leadId: lead.id } : {})
    if (report(r, "สร้างชุดครอบครัวแล้ว — เติมคอร์สให้ลูกแต่ละคน")) setInvoicePanel({ id: r.value.firstId })
  }

  const select = (id: ID) => {
    setSelectedId(id)
    setChatOpen(true)
    openConversation(id)
    if (isLive(id)) fetch("/api/line/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: id }) }).catch(() => {})
  }

  const submit = async () => {
    if (!selected || !draft.trim()) return
    const text = draft
    // internal notes never leave the system, so live conversations use the same local-only path as mock ones
    if (isLive(selected.id) && !isNote) {
      setSending(true)
      try {
        const res = await fetch("/api/line/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: selected.id, text }) })
        const data = await res.json()
        if (!data.ok) { report({ ok: false, error: data.error ?? "ส่งไม่สำเร็จ" }, ""); return }
        setDraft("")
        for (const sg of pendingSuggest) if (text.includes(sg.text)) logSuggested({ conversationId: selected.id, ...sg })
        setPendingSuggest([])
        syncLive()
        report({ ok: true, value: undefined }, "ส่งข้อความแล้ว")
      } catch {
        report({ ok: false, error: "เรียก API ไม่ได้" }, "")
      } finally {
        setSending(false)
      }
      return
    }
    if (report(send(selected.id, text), isNote ? "บันทึกโน้ตแล้ว" : "ส่งข้อความแล้ว")) {
      setDraft("")
      if (!isNote) for (const sg of pendingSuggest) if (text.includes(sg.text)) logSuggested({ conversationId: selected.id, ...sg })
      setPendingSuggest([])
    }
  }

    const typeOptions = [{ value: "all", label: "ทุกประเภท", icon: ListFilterIcon }, { value: "followup", label: `Follow-up (${conversations.filter((c) => c.followUp).length})`, icon: FlagIcon }, ...(["customer", "lead", "contact"] as const).map((t) => ({ value: t, label: CONVERSATION_TYPE_LABEL[t], icon: TYPE_MARK[t].Icon }))]
    // owner 2026-12-23: a person is shown with their photo (the same avatar as the staff list), not just a name
    const assigneeOptions = assigneeChips.map((a) => {
      const who = a.key === "me" ? staff.find((x) => x.id === userId) : staff.find((x) => x.id === a.key)
      return { value: a.key, label: `${a.label} (${a.count})`, ...(who ? { thumb: <PersonAvatar person={who} className="size-7" /> } : a.key === "none" ? { icon: UserSearchIcon } : { icon: ListFilterIcon }) }
    })

  const linkPick = (c: (typeof conversations)[number], familyId: string | null) => {
    if (!linkTarget) return
    setSelectedId(c.id); setChatOpen(true)
    if (linkTarget.kind === "lead") { if (report(linkLead(c.id, linkTarget.id), "ผูก Lead แล้ว")) setLinkTarget(null) }
    else if (familyId) { setWhoFamily(familyId); setLinkTarget(null) }
  }

  return (
    // owner 2026-10-05: list + chat side by side, the divider between them drags to resize the list
    // owner 2026-10-15: no margin — fills the whole screen (the shell has no top bar since 2026-12-15)
    // overflow-clip, not -hidden: the phone chat pane waits off-screen to the right, and a hidden-overflow box can still be scrolled sideways (focus, scrollIntoView) — which pushed the list off the screen
    <div className="relative flex h-dvh overflow-clip bg-card">
      {formSender.dialog}
      {/* Conversation list */}
      <div className={cn("w-full shrink-0 flex-col sm:w-(--list-w)", "sm:flex", listHidden && "sm:max-lg:hidden", "flex",
        // owner 2026-12-23 (phone): the list stays under the chat; opening a chat slides it in from the right, Back slides it out (the list drifts a little the other way)
        "max-sm:transition-transform max-sm:duration-300 max-sm:ease-in-out", chatOpen && "max-sm:-translate-x-1/4")} style={{ "--list-w": `${listWidth}px` } as React.CSSProperties}>
        {/* owner 2026-12-15: the active tab's underline (2px, 5px below the tab) sits ON this section's bottom line — so the bottom padding is only what is left over */}
        <div className="space-y-2 border-b px-3 pt-3 pb-px max-sm:pr-4">
          <div className="flex items-center justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <MenuButton className="max-sm:ml-0" />
              <div className="min-w-0">
              <h2 className="font-semibold max-sm:text-xl">Inbox</h2>
              <p className="text-xs text-muted-foreground max-sm:mt-0.5 max-sm:truncate max-sm:text-sm">{unreadCount(conversations) > 0 ? `${unreadCount(conversations)} ยังไม่อ่าน` : "อ่านครบแล้ว"}</p>
              </div>
            </div>
            <div className="flex gap-1.5 max-sm:hidden">
              {/* owner 2026-10-09: search is an icon like Broadcast — opens the box only when needed */}
              <Button size="icon-s" className="relative max-sm:size-10 max-sm:after:absolute max-sm:after:-inset-1.25 max-sm:after:content-['']" variant={searching || search ? "default" : "outline"} aria-label="ค้นหา" title="ค้นหาชื่อ" onClick={() => { if (searching && !search) setSearching(false); else setSearching(true) }}><SearchIcon /></Button>
              <Button size="icon-s" className="relative max-sm:size-10 max-sm:after:absolute max-sm:after:-inset-1.25 max-sm:after:content-['']" variant="outline" aria-label="Broadcast" title="Broadcast — ส่งถึงทุกคน" onClick={() => setBroadcasting(true)}><MegaphoneIcon /></Button>
            </div>
            {/* owner 2026-12-23: on a phone search · Broadcast · the two filters live in the page's one ⋯ options sheet, like every other page */}
            <div className="flex items-center sm:hidden">
              {linkTarget && <LinkLineButton target={linkTarget} conversations={conversations} onClose={() => setLinkTarget(null)} onPick={linkPick} />}
              <PageMoreSheet badge={(typeFilter !== "all" ? 1 : 0) + (assigneeFilter !== "all" ? 1 : 0) + (search ? 1 : 0)}>
                <div className="grid gap-1 pt-3"><span className="text-sm text-muted-foreground">ประเภทแชท</span><NativeSelect aria-label="ประเภทแชท" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)} options={typeOptions} /></div>
                <div className="grid gap-1 pt-3"><span className="text-sm text-muted-foreground">ผู้ดูแล</span><NativeSelect aria-label="ผู้ดูแล" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} options={assigneeOptions} /></div>
                <Button type="button" variant="ghost" onClick={() => setBroadcasting(true)}><MegaphoneIcon /> Broadcast — ส่งถึงทุกคน</Button>
              </PageMoreSheet>
            </div>
          </div>
          {(searching || search) && (
            <div className="relative max-sm:hidden">
              <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาชื่อ…" className="pr-8" onKeyDown={(e) => { if (e.key === "Escape") { setSearch(""); setSearching(false) } }} />
              {search && <Button variant="ghost" size="inline" type="button" aria-label="ล้าง" className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => { setSearch(""); setSearching(false) }}><XIcon className="size-4" /></Button>}
            </div>
          )}
          <div className="pl-1 sm:hidden"><SearchBox block value={search} onChange={setSearch} placeholder="ค้นหาชื่อ…" /></div>
          {/* Conversation type and assignee selectors; read status as directly accessible chips. */}
          <div className="grid grid-cols-2 gap-1.5 max-sm:hidden">
            <NativeSelect aria-label="ประเภทแชท" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              options={typeOptions} />
            <NativeSelect value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} aria-label="ผู้ดูแล"
              options={assigneeOptions} />
          </div>
          {/* owner 2026-11-12: read status as tabs (pick one, the list changes); the unread count rides on its label */}
          <Tabs value={readFilter} onValueChange={(v) => setReadFilter(v as typeof readFilter)}>
            <TabsList variant="line" aria-label="สถานะการอ่าน" className="w-full">
              <TabsTrigger value="all" className="after:bg-foreground/50 group-data-horizontal/tabs:after:bottom-[-7.5px]">ทั้งหมด</TabsTrigger>
              <TabsTrigger value="unread" className="after:bg-foreground/50 group-data-horizontal/tabs:after:bottom-[-7.5px]">{unreadCount(conversations) > 0 ? `ยังไม่อ่าน ${unreadCount(conversations)}` : "ยังไม่อ่าน"}</TabsTrigger>
              <TabsTrigger value="read" className="after:bg-foreground/50 group-data-horizontal/tabs:after:bottom-[-7.5px]">อ่านแล้ว</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {linkTarget && (
            <LinkLineBanner target={linkTarget} conversations={conversations} onClose={() => setLinkTarget(null)}
              onPick={linkPick} />
          )}
          {filtered.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">ไม่พบบทสนทนา</p>}
          {filtered.map((c) => {
            const lm = lastMessage(c.id)
            const assignee = c.assigneeId ? staff.find((s) => s.id === c.assigneeId)?.nickname : undefined
            // owner 2026-11-12: a row is three lines — name … time / last message / status C·L · assignee · group
            return (
              <Button variant="row" size="inline" key={c.id} onClick={() => select(c.id)}
                className={cn("flex w-full items-start gap-2.5 rounded-2xl p-2.5 text-left hover:bg-muted/60", selected?.id === c.id && "bg-muted")}>
                <span className={cn("relative grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold", avatarTone(c.id))}>
                  {initial(c.name)}
                  {c.unread && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-primary" />}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={cn("truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>{nm(c.name)}</span>
                      {c.followUp && <span role="img" aria-label="Follow-up" title="Follow-up" className={cn("inline-grid size-4.5 shrink-0 place-items-center rounded-full", FOLLOW_UP_SOFT)}><FlagIcon className="size-2.5 fill-current" /></span>}
                    </span>
                    <span className="shrink-0 text-2xs text-muted-foreground">{lm ? chatListTime(lm.at, now) : ""}</span>
                  </div>
                  <div className={cn("truncate text-xs", c.unread ? "font-medium text-foreground" : "text-muted-foreground")}>{lm ? `${c.group && lm.sender ? `${nm(lm.sender.name)}: ` : ""}${lm.text}` : "—"}</div>
                  {/* owner 2026-11-12: chips were too busy → one quiet grey line, icon + word, separated by centre dots (no boxes). Type slot is fixed width so rows line up; empty ones are fainter */}
                  <div className="flex items-center gap-1.5 pt-0.5 text-2xs text-muted-foreground">
                    <TypeMark type={conversationType(c, leads)} />
                    <span aria-hidden>·</span>
                    <span className={cn("inline-flex min-w-0 items-center gap-1", !assignee && "opacity-60")}>
                      {assignee ? <UserCheckIcon className="size-3 shrink-0" /> : <UserXIcon className="size-3 shrink-0" />}
                      <span className="truncate">{assignee ?? "-"}</span>
                    </span>
                    {c.group && <><span aria-hidden>·</span><span className="inline-flex shrink-0 items-center gap-1"><UsersIcon className="size-3" /> กลุ่ม</span></>}
                  </div>
                </div>
              </Button>
            )
          })}
        </div>
      </div>

      <div role="separator" aria-orientation="vertical" aria-label="ลากเพื่อปรับความกว้างรายการแชท" title="ลากเพื่อปรับความกว้าง · แท็บเล็ต: ลากจนแคบสุดเพื่อหุบ / ลากออกมาเพื่อเปิด" tabIndex={0}
        onPointerDown={startResize} onDoubleClick={() => saveWidth(LIST_DEFAULT)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") saveWidth(listWidth - 16); if (e.key === "ArrowRight") saveWidth(listWidth + 16) }}
        className={"group relative z-10 hidden w-px shrink-0 cursor-col-resize touch-none bg-border outline-none hover:bg-primary/40 focus-visible:bg-primary sm:block"}>
        <span className="absolute inset-y-0 -right-1.5 -left-1.5" />
        <span className={cn("absolute top-1/2 left-1/2 grid h-8 w-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-background text-muted-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:max-lg:opacity-100", listHidden && "sm:max-lg:left-0 sm:max-lg:translate-x-0")}><GripVerticalIcon className="size-3.5" /></span>
      </div>

      {/* Chat area */}
      <div className={cn("min-w-0 flex-1 flex-col sm:flex", "flex max-sm:absolute max-sm:inset-0 max-sm:z-20 max-sm:bg-card max-sm:transition-[translate,visibility] max-sm:duration-300 max-sm:ease-in-out",
        chatOpen ? "max-sm:translate-x-0" : "max-sm:invisible max-sm:translate-x-full")}>
        {!selected ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
            <UserSearchIcon className="size-8 opacity-40" />
            <p className="text-sm">เลือกบทสนทนาทางซ้าย</p>
          </div>
        ) : (
          <>
            {/* owner 2026-10-15: like Claude / ChatGPT — no lines between header, chat and the type box */}
            <div className="flex items-center gap-2 pr-4 pl-0 max-sm:pt-1.25 max-sm:pl-3 sm:gap-3">
              <Button size="icon-s" variant="ghost" type="button" aria-label="กลับไปรายการแชท" className="ml-2 shrink-0 max-sm:-mr-2 max-sm:ml-0 sm:hidden" onClick={() => setChatOpen(false)}><ArrowLeftIcon /></Button>
              {/* owner 2026-12-15: like the phone — while the list is folded (tablet) the chat header starts with ← back to the list; the ☰ stays in the list header */}
              {listHidden && <Button size="icon-s" variant="ghost" type="button" aria-label="กลับไปรายการแชท" className="ml-2 hidden shrink-0 sm:max-lg:inline-flex" onClick={() => toggleList(false)}><ArrowLeftIcon /></Button>}
              {/* owner 2026-12-15: the name bar IS the way to the person's panel (no separate contact button): tap avatar / name → lead · family · group info · link LINE */}
              <Button variant="row" size="inline" type="button" aria-label="เปิดข้อมูลติดต่อ" title="เปิดข้อมูลติดต่อ"
                onClick={() => { if (selected.group) setGroupInfo(true); else if (lead && conversationType(selected, leads) === "lead") setOpenLeadId(lead.id); else if (family) setOpenFamilyId(family.id); else if (lead) setOpenLeadId(lead.id); else setLinking(true) }}
                className="flex min-w-0 flex-1 items-center justify-start gap-2 self-stretch rounded-none py-3 pl-2 text-left max-sm:pl-0 sm:gap-3 sm:pl-4">
              {/* owner 2026-12-15: the avatar stays on a phone too — the room comes from the icon-only assign button + the tighter gap */}
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold", avatarTone(selected.id))}>{initial(selected.name)}</span>
              <div className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-semibold">{nm(selected.name)}</span>
                {/* owner 2026-11-12: no chips in the header either — one quiet grey line like the list: channel · group · family · type */}
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 overflow-hidden text-xs whitespace-nowrap text-muted-foreground">
                  <TypeMark type={conversationType(selected, leads)} />
                  <span aria-hidden>·</span>
                  <span className="inline-flex shrink-0 items-center gap-1">{isLive(selected.id) && <RadioIcon className="size-3" aria-label="LIVE — LINE จริง" />}{CHANNEL_LABEL[selected.channel]}</span>
                  {selected.group && <><span aria-hidden>·</span><span className="inline-flex shrink-0 items-center gap-1"><UsersIcon className="size-3" /> แชทกลุ่ม</span></>}
                  {selected.group && family && <><span aria-hidden>·</span><span className="min-w-0 truncate">{familyDisplay(family.name)}</span></>}
                </div>
              </div>
              </Button>
              {/* owner 2026-11-17: someone who just added the school's LINE (still a Visitor — no Customer/Lead) gets "Add Lead" right here */}
              {!selected.group && !family && !lead && (
                <Button size="s" aria-label="Add Lead" className="max-sm:px-0 relative max-sm:size-10 max-sm:after:absolute max-sm:after:-inset-1.25 max-sm:after:content-['']" onClick={() => setCreatingLead(true)}><UserPlusIcon /> <span className="max-sm:hidden">Add Lead</span></Button>
              )}
              {/* owner 2026-11-20: flag the chat "Follow-up" — a loud tag in the list tells the others to come look; press again to clear */}
              <Button size="icon-s" variant="outline" aria-pressed={!!selected.followUp} aria-label="Follow-up" title={selected.followUp ? "เอา Follow-up ออก" : "ติดธง Follow-up ให้คนอื่นแวะมาดู"}
                className={cn("relative max-sm:size-10 max-sm:after:absolute max-sm:after:-inset-1.25 max-sm:after:content-['']", selected.followUp ? cn("border-transparent hover:opacity-90", FOLLOW_UP_SOFT) : "text-muted-foreground hover:text-foreground")}
                onClick={() => report(toggleFollowUp(selected.id), (v) => (v.on ? "ติด Follow-up แล้ว" : "เอา Follow-up ออกแล้ว"))}>
                <FlagIcon className={selected.followUp ? "fill-current" : undefined} />
              </Button>
              {/* owner 2026-10-05: assignee is an action next to the side-panel button, same size as the others */}
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="s" variant="outline" aria-label="มอบหมายผู้ดูแล" className={cn("max-sm:px-0 relative max-sm:size-10 max-sm:after:absolute max-sm:after:-inset-1.25 max-sm:after:content-['']", !selected.assigneeId && "text-muted-foreground")} />}>
                  <UserCheckIcon /> <span className="max-sm:hidden">{selected.assigneeId ? staff.find((s) => s.id === selected.assigneeId)?.nickname : <span className="hidden sm:inline">มอบหมาย</span>}</span> <ChevronDownIcon className="text-muted-foreground max-sm:hidden" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {staff.filter((s) => s.active && s.branchIds.includes(branch.id) && can(s, "inbox.manage")).map((s) => (
                    <DropdownMenuItem key={s.id} onClick={() => report(assign(selected.id, s.id), "มอบหมายแล้ว")}>
                      <PersonAvatar person={s} className="size-7" />{nm(s.nickname)} <CheckIcon className={cn("ml-auto", selected.assigneeId === s.id ? "opacity-100" : "opacity-0")} />
                    </DropdownMenuItem>
                  ))}
                  {selected.assigneeId && <><DropdownMenuSeparator /><DropdownMenuItem onClick={() => report(assign(selected.id, null), "ยกเลิกมอบหมายแล้ว")}>ยกเลิกมอบหมาย</DropdownMenuItem></>}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <div ref={scroller} data-no-pan onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }} className="flex-1 overflow-y-auto px-4 py-8 [mask-image:linear-gradient(to_bottom,transparent,black_2rem,black_calc(100%-2rem),transparent)] sm:px-10">
                {/* one centred column (max ~768 px) so long chats don't stretch across a wide screen */}
                <div className="mx-auto w-full max-w-3xl space-y-6">
                {thread.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">เริ่มบทสนทนา</p>}
                {/* owner 2026-10-15: the day is a separator (shadcn Marker) — bubbles carry no time, hover shows it */}
                {groupByDay(thread).map((g) => (
                  <Fragment key={g.day}>
                    <Marker variant="separator" className="py-1"><MarkerContent>{chatDayLabel(g.day, today)}</MarkerContent></Marker>
                    {g.items.map((m, i) => {
                      if (m.kind === "form_request") return <FormRequestBubble key={m.id} message={m} submissions={submissions} />
                      if (m.kind === "form_submission") return <FormSubmissionBubble key={m.id} message={m} submissions={submissions} onChanged={pollSubmissions} />
                      if (isExitFormMessage(m)) return <ExitFormChatCard key={m.id} message={m} conversation={selected} />
                      if (m.meta?.formKind === "parent_request") return <ParentRequestChatCard key={m.id} message={m} />
                      if (m.meta?.formKind === "catalog_request") return <CatalogRequestCard key={m.id} message={m} />
                      if (isEnrollSubmissionMessage(m)) return <EnrollSubmissionChatCard key={m.id} message={m} conversation={selected} />
                      const link = formLinkOf(m)
                      if (link) return <FormLinkBubble key={m.id} message={m} answered={link.form === "custom" ? formResponses.some((r) => r.token === link.token) : link.form === "exit" && thread.some((x) => isExitFormMessage(x) && (x.meta?.formKind === "exit_form" ? x.meta.token === link.token : x.at > m.at))} />
                      return <MessageBubble key={m.id} message={m} conversation={selected} staff={staff} onUseAsSlip={useAsSlip} continued={!!m.sender && g.items[i - 1]?.author === "parent" && g.items[i - 1]?.sender?.userId === m.sender.userId} memberLabel={selected.group && m.sender ? groupMemberLabel(selected, m.sender, family ?? undefined, kids) : undefined} />
                    })}
                  </Fragment>
                ))}
                <div ref={threadEnd} />
                </div>
              </div>
              <div className="mx-auto w-full max-w-3xl space-y-1.5 px-4 pb-4 sm:px-10">
                {/* AI Elements "Suggestion": one-click replies — fill the box, staff still press send */}
                {!isNote && (
                  <div className="flex items-center gap-1.5 pb-0.5">
                   <div onScroll={(e) => setChipsShrink(Math.min(1, e.currentTarget.scrollLeft / 120))} className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none]">
                    {/* owner 2026-12-15: case chips first (first class tomorrow · sessions low · holiday) — click fills the full text, staff send it; "ข้อความทั้งหมด" = every message + Log */}
                    {!selected.group && <SuggestionChips conversation={selected} kids={kids} branchId={selected.branchId} draft={draft} shrink={chipsShrink} onUse={fillFromSuggestion} />}
                    {QUICK_REPLIES.map((q) => (
                      <Button key={q} size="s" variant="ghost" disabled={draft.includes(q)} className="shrink-0 rounded-full bg-muted font-normal text-muted-foreground hover:bg-muted/70" onClick={() => addToDraft(q)}>{q}</Button>
                    ))}
                   </div>
                   {/* pinned at the end — icon only, the word slides out on hover */}
                   {!selected.group && <AllMessagesChip conversation={selected} kids={kids} branchId={selected.branchId} onUse={fillFromSuggestion} />}
                  </div>
                )}
                {/* one rounded box: + · text · send (Claude-style) */}
                <div className={cn("flex items-center gap-1.5 rounded-3xl border bg-background p-1.5 shadow-sm max-sm:rounded-[1.5625rem] transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30", isNote && "border-warning bg-warning-soft/60 focus-within:border-warning focus-within:ring-warning/30")}>
                  {/* owner 2026-10-05: "+" before the type bar — send a form or a photo into this chat */}
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button size="icon-s" variant="ghost" className="rounded-full text-muted-foreground" aria-label="แนบฟอร์ม / รูปภาพ" />}><PlusIcon /></DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" className="w-44">
                      {/* owner 2026-10-22: the branch's course catalog — the parent filters grade / subject and taps a class */}
                      {(!selected.group || family) && <DropdownMenuItem onClick={() => viaGroup(async () => report(await sendCatalogToChat(selected.id), "ส่ง Catalog แล้ว"))}><BookOpenIcon /> Catalog คอร์ส<Sent at={linkSent("pk_")} /></DropdownMenuItem>}
                      {/* a LINE group = everyone in it sees the message → family-private links (forms · catalog · invoice) are hidden there */}
                      {(!selected.group || family) && <DropdownMenuSub>
                        <DropdownMenuSubTrigger><FileTextIcon /> ฟอร์ม</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-80 whitespace-nowrap">
                          {/* owner 2026-10-19: existing families too (e.g. a second child) — the child gets its own lead on send */}
                          <DropdownMenuItem onClick={() => viaGroup(() => { setFormType("test"); setSendingFormOpen(true) })}><ClipboardListIcon /> Test Form<Sent at={sentAt.test} /></DropdownMenuItem>
                          <DropdownMenuItem onClick={() => viaGroup(() => { setFormType("trial"); setSendingFormOpen(true) })}><GraduationCapIcon /> Trial<Sent at={sentAt.trial} /></DropdownMenuItem>
                          <DropdownMenuItem disabled={(!lead && !family) || !enrollOn} onClick={() => viaGroup(() => setSendingEnroll(true))}><UserPlusIcon /> Enroll{!enrollOn ? <Hint>สาขาปิดฟอร์มนี้</Hint> : !lead && !family ? <Hint>ผูกแชทก่อน</Hint> : <Sent at={sentAt.enroll} />}</DropdownMenuItem>
                          {/* leaving is a private matter between us and the guardian — never in a group */}
                          {!selected.group && (kids.length > 1 ? (
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger><LogOutIcon /> ลาออก<Sent at={sentAt.exit} /></DropdownMenuSubTrigger>
                              <DropdownMenuSubContent>
                                <DropdownMenuGroup>
                                  <DropdownMenuLabel>ลูกคนไหน</DropdownMenuLabel>
                                  {kids.map((k) => <DropdownMenuItem key={k.id} onClick={() => setExitStudent(k)}>{nm(k.nickname)} · {k.grade}<Sent at={k.exit?.sentAt} /></DropdownMenuItem>)}
                                </DropdownMenuGroup>
                              </DropdownMenuSubContent>
                            </DropdownMenuSub>
                          ) : (
                            <DropdownMenuItem disabled={!kids.length} onClick={() => setExitStudent(kids[0])}><LogOutIcon /> ลาออก{!kids.length ? <Hint>เฉพาะลูกค้า</Hint> : <Sent at={sentAt.exit} />}</DropdownMenuItem>
                          ))}
                          <DropdownMenuItem disabled={!family || !surveyOn} onClick={() => viaGroup(async () => report(await sendSurveyToChat(selected.id), "ส่งแบบสอบถามความพึงพอใจแล้ว"))}><HeartHandshakeIcon /> ความพึงพอใจ{!surveyOn ? <Hint>สาขาปิดฟอร์มนี้</Hint> : !family ? <Hint>เฉพาะลูกค้า</Hint> : <Sent at={sentAt.survey} />}</DropdownMenuItem>
                          {customForms.length > 0 && (
                            <DropdownMenuGroup>
                              <DropdownMenuSeparator />
                              <DropdownMenuLabel>ฟอร์มที่สร้างเอง</DropdownMenuLabel>
                              {customForms.map((f) => (
                                <DropdownMenuItem key={f.id} disabled={!family} onClick={() => viaGroup(() => formSender.start(f))}>
                                  <ClipboardListIcon /><span className="truncate">{nm(f.name)}</span>{!family ? <Hint>เฉพาะลูกค้า</Hint> : <Sent at={lastAt(thread.filter((m) => m.author === "staff" && m.text.includes("token=pc_") && m.text.includes(`“${f.name}”`)).map((m) => m.at))} />}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuGroup>
                          )}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>}
                      {!selected.group && (kids.length > 1 || leadKidCount > 1 ? (
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger><ReceiptIcon /> ใบแจ้งหนี้</DropdownMenuSubTrigger>
                          <DropdownMenuSubContent>
                            <DropdownMenuGroup>
                              {/* owner 2026-11-20: a whole-family set starts as blank Drafts, the courses are filled in after */}
                              <DropdownMenuItem onClick={openFamilySet}><UsersRoundIcon /> ทั้งครอบครัว ({Math.max(kids.length, leadKidCount)} คน)</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuLabel>หรือใบเดียว — ลูกคนไหน</DropdownMenuLabel>
                              {kids.length > 1 ? kids.map((k) => <DropdownMenuItem key={k.id} onClick={() => openInvoice(k.id)}>{nm(k.nickname)} · {k.grade}</DropdownMenuItem>) : <DropdownMenuItem onClick={() => openInvoice()}>ลูกคนแรก</DropdownMenuItem>}
                            </DropdownMenuGroup>
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                      ) : (
                        <DropdownMenuItem disabled={!kids.length && !lead} onClick={() => openInvoice()}>
                          <ReceiptIcon /> ใบแจ้งหนี้{!kids.length && !lead ? <Hint>ผูกแชทก่อน</Hint> : null}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => imageInput.current?.click()}><ImageIcon /> รูปภาพ</DropdownMenuItem>
                      {/* owner 2026-11-12: the calendar helps WRITE a message (pick free times → "ใส่ในข้อความ"), so it lives with the other things that go into a message, not in the header */}
                      <DropdownMenuItem onClick={() => setCalOpen((o) => !o)}><CalendarSearchIcon /> ปฏิทิน / หาเวลาว่าง</DropdownMenuItem>
                      {/* owner 2026-12-23: the demo's "simulate a parent's reply" lives here (was a purple link under the box) — only for a chat that is not on live LINE */}
                      {!isLive(selected.id) && <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => { if (report(simulateReply(selected.id), "จำลองข้อความตอบกลับแล้ว")) openConversation(selected.id) }}><SparklesIcon /><span className="flex flex-col"><span>จำลองข้อความผู้ปกครอง</span><span className="text-xs text-muted-foreground">เฉพาะทดสอบบน Prototype เท่านั้น</span></span></DropdownMenuItem>
                      </>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Input ref={imageInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadImage(f) }} />
                  {/* grows with the text (times from the Calendar Preview come in several lines) · Enter sends, Shift+Enter = new line */}
                  <Textarea ref={composer} rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }}
                    placeholder="พิมพ์ตอบผู้ปกครอง… (// สำหรับโน้ตภายใน)" className={cn("max-h-40 min-h-9 flex-1", draft ? "field-sizing-content" : "h-9 overflow-hidden whitespace-nowrap", "resize-none rounded-none border-0 bg-transparent px-1 py-2 text-sm shadow-none outline-none placeholder:text-muted-foreground focus-visible:border-0 focus-visible:ring-0")} />
                  <Button size="icon-s" className="rounded-full" onClick={submit} disabled={!draft.trim() || sending} aria-label={sending ? "กำลังส่ง…" : "ส่ง"}>{sending ? <Loader2Icon className="animate-spin" /> : <ArrowUpIcon />}</Button>
                </div>
                {/* owner 2026-11-12: the line under the box was crowded (3 notes wrapping) → only what matters: a group warning, or the demo's "simulate" link. "//" is already in the placeholder; the LINE live note is the radio icon in the header */}
                {selected.group && (
                  <div className="flex min-w-0 items-center gap-2 px-3 text-2xs whitespace-nowrap text-muted-foreground">
                    <span className="inline-flex min-w-0 items-center gap-1 text-warning-ink"><UsersIcon className="size-3 shrink-0" /><span className="truncate">ส่งเข้ากลุ่ม · ทุกคนในกลุ่มเห็น</span></span>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {calOpen && selected && (
        <CalendarPanel key={selected.id} branchId={lead?.branchId ?? selected.branchId} subject={lead?.subject} onClose={() => setCalOpen(false)}
          onInsert={(text) => { setDraft((d) => (d.trim() ? `${d}\n${text}` : text)); composer.current?.focus() }} />
      )}
      {invoicePanel && <InvoiceSheet id={invoicePanel.id} defaultStudentId={invoicePanel.studentId} slipMediaId={invoicePanel.slip} defaultCourseIds={lead && invoicePanel.id === "new" ? interestCourseIdsFor(lead, panelStudent) : undefined} onClose={() => { setInvoicePanel(null); if (enrollBack) setSendingEnroll(true) }} />}
      {sendingEnroll && selected && <SendEnrollDialog conversationId={selected.id} onClose={() => { setSendingEnroll(false); setEnrollBack(false) }} onInvoice={() => { setEnrollBack(true); openInvoice() }} preferNewest={enrollBack || undefined} />}
      {sendingFormOpen && selected && (
        <SendFormDialog
          leadId={lead?.id ?? null} branchId={lead?.branchId ?? selected.branchId} conversationId={selected.id}
          lineUserId={selected.group ? selected.id.slice(5) : lead?.lineUserId ?? family?.lineUserId ?? (selected.id.startsWith("line_") ? selected.id.slice(5) : "")} initialType={formType} initialSubjects={formSubjects}
          onClose={() => { setSendingFormOpen(false); setFormType(undefined); setFormSubjects(undefined) }}
        />
      )}
      {groupInfo && selected?.group && <GroupSheet conversationId={selected.id} onClose={() => setGroupInfo(false)} />}
      {confirmGroupSend && (
        <Dialog open onOpenChange={(o) => !o && setConfirmGroupSend(null)}>
          <DialogContent className="lg:max-w-sm">
            <DialogHeader>
              <DialogTitle>ส่งเข้ากลุ่มนี้?</DialogTitle>
              <DialogDescription>ทุกคนในกลุ่ม “{nm(selected?.name)}” จะเห็นลิงก์นี้ รวมถึงญาติที่ไม่ได้เป็นสมาชิกครอบครัว — ส่งเฉพาะเรื่องที่ไม่เป็นส่วนตัว</DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmGroupSend(null)}>ยกเลิก</Button>
              <Button onClick={() => { const go = confirmGroupSend; setConfirmGroupSend(null); go() }}>ส่งเข้ากลุ่ม</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {linking && selected && (
        <Dialog open onOpenChange={(o) => !o && setLinking(false)}>
          <DialogContent className="lg:max-w-sm">
            <DialogHeader>
              <DialogTitle>เชื่อมโยงบทสนทนานี้</DialogTitle>
              <DialogDescription>ยังไม่ผูกกับครอบครัวหรือ Lead — บทสนทนานี้จะจำการผูกไว้ถาวร (แม้เป็นข้อความ LINE จริง)</DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Button className="w-full" onClick={() => { setLinking(false); setPickingLink(true) }}><UserSearchIcon /> ผูกกับลูกค้าเดิม / Lead</Button>
              <Button variant="outline" className="w-full" onClick={() => { setLinking(false); setCreatingLead(true) }}><PlusIcon /> สร้าง Lead ใหม่จากข้อความนี้</Button>
              <Button variant="outline" className="w-full" onClick={() => { setLinking(false); setCreatingFamily(true) }}><PlusIcon /> สร้างครอบครัวใหม่ (ลูกค้าเก่าที่ยังไม่มีในระบบ)</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {pickingLink && selected && (
        <CustomerPicker kinds={["student", "family", "lead"]} title="ผูกแชทนี้กับลูกค้า / Lead" onClose={() => setPickingLink(false)}
          onConfirm={(row) => {
            const familyId = row.kind === "family" ? row.id : row.kind === "student" ? row.familyId : null
            const ok = row.kind === "lead"
              ? report(linkLead(selected.id, row.id), `ผูก Lead "${row.title}" แล้ว`)
              : familyId ? (selected.id.startsWith("line_") && !selected.group ? (setWhoFamily(familyId), setPickingLink(false), false) : report(linkFamily(selected.id, familyId), "ผูกครอบครัวแล้ว")) : report({ ok: false, error: "นักเรียนคนนี้ยังไม่ผูกครอบครัว — ผูกครอบครัวในหน้านักเรียนก่อน" }, "")
            if (ok) setPickingLink(false)
          }} />
      )}
      {whoFamily && selected && families.find((f) => f.id === whoFamily) && (
        <LinkWhoDialog conversation={selected} family={families.find((f) => f.id === whoFamily)!} onClose={() => setWhoFamily(null)}
          onConfirm={(who) => { if (report(linkFamily(selected.id, whoFamily, who), "ผูกครอบครัวแล้ว")) setWhoFamily(null) }} />
      )}
      {creatingFamily && selected && (
        <FamilyForm
          initialName={`ครอบครัว${selected.name.replace(/^(คุณแม่|คุณพ่อ|คุณ)\s*/, "").split(/\s+/).pop() ?? ""}`}
          initialParent={{ name: nm(selected.name) }}
          onClose={() => setCreatingFamily(false)}
          onSaved={(newFamily) => report(linkFamily(selected.id, newFamily.id), `สร้างและผูก "${newFamily.name}" แล้ว — เพิ่มลูกได้ที่หน้าครอบครัว`)}
        />
      )}
      {creatingLead && selected && (
        <LeadDialog
          initialName={selected.name}
          initial={{ source: SOURCE_OF_CHANNEL[selected.channel], assigneeId: selected.assigneeId }}
          chat={{ lineLabel: selected.id.startsWith("line_") ? selected.id.slice(5) : selected.name, lineUserId: selected.id.startsWith("line_") ? selected.id.slice(5) : undefined }}
          onClose={() => setCreatingLead(false)}
          onSaved={(newLead) => report(linkLead(selected.id, newLead.id), `สร้างและผูก Lead "${newLead.name}" แล้ว`)}
        />
      )}
      {exitStudent && <ExitRequestDialog stu={exitStudent} onClose={() => setExitStudent(null)} onCloseNow={() => { setExitStudent(null); setOpenStudentId(exitStudent.id) }} />}
      {broadcasting && <BroadcastDialog conversations={conversations} onClose={() => { setBroadcasting(false); syncLive() }} />}
      <StudentSheet studentId={openStudentId} onClose={() => setOpenStudentId(null)} />
      <LeadSheet leadId={openLeadId} onClose={() => setOpenLeadId(null)} />
      <FamilySheet key={openFamilyId ?? "none"} id={openFamilyId} onClose={() => setOpenFamilyId(null)} />
    </div>
  )
}

/** why a menu item is greyed out — small, on the right, never wraps the label */
const TYPE_MARK = {
  customer: { Icon: BadgeCheckIcon, text: "Cust", label: "Customer · ลูกค้า", empty: false },
  lead: { Icon: TargetIcon, text: "Lead", label: "Lead · ลีด", empty: false },
  contact: { Icon: UserRoundIcon, text: "Vist", label: "Visitor · ยังไม่ผูกกับ Customer / Lead", empty: true },
} as const

/** status of a chat in the list: icon + a 4-letter word in a fixed-width slot (so every row lines up), grey; hover says what it means */
function TypeMark({ type }: { type: ConversationType }) {
  const { Icon, text, label, empty } = TYPE_MARK[type]
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className={cn("inline-flex w-11 shrink-0 items-center gap-1", empty && "opacity-60")} />}><Icon className="size-3 shrink-0" /> {text}</HoverCardTrigger>
      <HoverCardContent side="top" className="w-auto px-2.5 py-1.5 text-xs">{label}</HoverCardContent>
    </HoverCard>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return <span className="ml-auto pl-3 text-2xs font-normal">{children}</span>
}

/** ✓ the form already went to this chat — an icon only (owner 2026-11-06); the date on hover; the item stays clickable to send it again */
function Sent({ at }: { at?: string }) {
  if (!at) return null
  return (
    <HoverCard>
      <HoverCardTrigger render={<span role="img" aria-label="ส่งแล้ว" className="ml-auto grid size-5 shrink-0 place-items-center pl-3" />}><CheckCircle2Icon className="size-4 text-success" /></HoverCardTrigger>
      <HoverCardContent side="right" className="w-auto px-3 py-1.5 text-xs"><span className="block">ส่งแล้ว {fmtDate(at.slice(0, 10))}</span><span className="block text-muted-foreground">กดเพื่อส่งใหม่</span></HoverCardContent>
    </HoverCard>
  )
}
