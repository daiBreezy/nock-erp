"use client"

// Nock (owner 2026-10-13): a floating helper on every page. Answers by the asker's own permissions; every question is
// kept (see /nock) — what Nock can't answer goes to the team, and their answers become knowledge Nock uses next time.
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ArrowLeftIcon, ArrowRightIcon, EllipsisIcon, LibraryBigIcon, EyeOffIcon, SearchIcon, Loader2Icon, ArrowUpIcon, CheckIcon, CodeXmlIcon, MapPinIcon, SendIcon, ThumbsDownIcon, ThumbsUpIcon, UserRoundCheckIcon, XIcon } from "lucide-react"
import { AiAvatar } from "@/components/ui/ai-avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import * as Nock from "@/domain/rules/nock"
import type { DevTicketKind, NockQuestion, Result } from "@/domain/types"
import { DEV_KIND_LABEL } from "@/domain/rules/dev-tickets"
import { DEV_KIND_ICON } from "./dev-kind-icon"
import { ROLE_LABEL } from "@/domain/rules/permissions"
import { report } from "@/lib/feedback"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { useThemePrefs } from "@/components/app/theme-settings"
import { MenuSheet } from "@/components/app/menu-sheet"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { nm } from "@/lib/i18n"

const PAGE_TOPICS: [string, string[]][] = [
  ["/billing", ["invoice_create", "invoice_approve", "invoice_memo"]],
  ["/settings", ["subject_add", "holiday", "special_period"]],
  ["/students", ["student_add", "long_leave", "student_exit"]],
  ["/families", ["line_link", "student_add"]],
  ["/classes", ["class_add", "holiday"]],
  ["/calendar", ["class_add", "holiday", "special_period"]],
  ["/courses", ["course_add", "invoice_create"]],
  ["/sessions", ["attendance", "summary_write"]],
  ["/attendance", ["attendance", "long_leave"]],
  ["/summaries", ["summary_write", "summary_approve"]],
  ["/crm", ["lead", "line_link"]],
  ["/inbox", ["line_link", "lead"]],
  ["/staff", ["staff_add"]],
  ["/reports", ["reports"]],
]

/** the conversation itself is the feedback — only failures need a toast */
const quiet = (r: Result<unknown>) => { if (!r.ok) toast.error(r.error) }

/** starter questions for this page — each already knows which part of the system it is about */
function suggestionsFor(path: string): { text: string; locations: string[] }[] {
  const ids = PAGE_TOPICS.find(([p]) => path.startsWith(p))?.[1] ?? ["switch_branch", "student_add", "invoice_create"]
  return ids.map((id) => Nock.NOCK_GUIDE.find((g) => g.id === id)!).filter(Boolean).map((g) => ({ text: `${g.title} ทำยังไง?`, locations: g.locations }))
}

type Corner = "br" | "bl" | "tr" | "tl"
const CORNER_KEY = "nockerp-nock-corner"
const readCorner = (): Corner => { try { const v = localStorage.getItem(CORNER_KEY); return v === "bl" || v === "tr" || v === "tl" ? v : "br" } catch { return "br" } }

export function NockWidget() {
  const [open, setOpen] = useState(false)
  // owner 2026-10-14: drag Nock to any corner — left or right, top or bottom; it snaps there and stays (this browser)
  // the shell renders only after mount, so the saved corner can be read right away
  const [corner, setCorner] = useState<Corner>(readCorner)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  // a drag ends with a click event — that one must not open the chat
  const dragged = useRef(false)
  // owner 2026-10-15: on release Nock glides from where it was dropped to its corner (ease-in-out, 400 ms), it doesn't jump
  const btn = useRef<HTMLButtonElement>(null)
  const dropAt = useRef<{ cx: number; cy: number; rotate: string; scale: string } | null>(null)
  useLayoutEffect(() => {
    const el = btn.current, from = dropAt.current
    dropAt.current = null
    if (!el || !from || drag) return
    // jump to the resting pose, measure it, then play from the drop pose back to it
    // (Web Animations on translate / rotate / scale — a plain transform would be applied inside the -45° tilt)
    const cs = getComputedStyle(el)
    const fromPose = { rotate: from.rotate, scale: from.scale }
    el.style.transition = "none"
    const to = el.getBoundingClientRect()
    const [tx = "0px", ty = "0px"] = cs.translate === "none" ? [] : cs.translate.split(" ")
    const rest = { translate: `${tx} ${ty}`, rotate: cs.rotate, scale: cs.scale }
    void el.offsetWidth
    el.style.transition = ""
    const dx = from.cx - (to.left + to.width / 2), dy = from.cy - (to.top + to.height / 2)
    // owner 2026-10-15: it doesn't stop at the edge — it keeps going, tucks in and peeks, all one motion
    el.animate([
      { translate: `calc(${tx} + ${dx}px) calc(${ty} + ${dy}px)`, ...fromPose },
      { translate: `0px ${ty}`, rotate: "0deg", scale: "1", offset: 0.75 },
      rest,
    ], { duration: 400, easing: "cubic-bezier(0.65, 0, 0.35, 1)" })
  }, [drag, corner])
  // owner 2026-12-23: on a phone the orb is hidden; the menu row "ถาม Nock" opens the chat through this event
  useEffect(() => {
    const openIt = () => setOpen(true)
    window.addEventListener("nock:open", openIt)
    return () => window.removeEventListener("nock:open", openIt)
  }, [])
  const left = corner[1] === "l", top = corner[0] === "t"
  // owner 2026-12-08: the hover frame never moves — it hugs the screen edge (orb pops 16px in from it) so the pointer can't slip out while Nock slides; while it is tucked in, only the visible orb itself reacts (frame is pointer-events-none)
  const [near, setNear] = useState(false)

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    start.current = { x: e.clientX, y: e.clientY, moved: false }
    dragged.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const st = start.current
    if (!st) return
    if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 6) return
    st.moved = true
    setDrag({ x: e.clientX, y: e.clientY })
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const st = start.current
    start.current = null
    if (!st?.moved) return
    dragged.current = true
    const r = e.currentTarget.getBoundingClientRect(), cs = getComputedStyle(e.currentTarget)
    dropAt.current = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, rotate: cs.rotate, scale: cs.scale }
    const next: Corner = `${e.clientY < window.innerHeight / 2 ? "t" : "b"}${e.clientX < window.innerWidth / 2 ? "l" : "r"}`
    setCorner(next)
    setDrag(null)
    try { localStorage.setItem(CORNER_KEY, next) } catch { /* private mode — just this visit */ }
  }

  return (
    <>
      {/* owner 2026-10-13: click anywhere outside the panel to close it */}
      {/* owner 2026-12-23: on a phone the page behind is dimmed, like every bottom sheet */}
      {open && <div aria-hidden className="fixed inset-0 z-30 animate-in fade-in-0 duration-150 max-sm:bg-black/40" onClick={() => setOpen(false)} />}
      {open && <NockPanel corner={corner} onClose={() => setOpen(false)} />}
      {/* owner 2026-10-13: Nock's face — the blinking orb */}
      {/* owner 2026-10-13: Nock hides at the screen edge, tilted 45° and peeking with its eyes — hover (or keyboard focus)
          and it slides out; mouse leaves and it slides back. Stays out while the chat is open.
          owner 2026-12-08: peeks small (65%) at the edge; when it pops out (hover/focus/open) it is full size and sits 16px from the screen edge.
          owner 2026-10-15: it went back too fast — ease-in-out (no overshoot), 400 ms */}
      <div onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)}
        className={cn("fixed z-40 h-16.5 w-20.5 max-sm:hidden print:hidden", left ? "left-0" : "right-0", top ? "top-20" : "bottom-6", !near && "pointer-events-none")}>
      <Button variant="ghost" size="inline" ref={btn} type="button" aria-label={open ? "ปิด Nock" : "ถาม Nock"} title="ถาม Nock — ผู้ช่วยของ NockERP · ลากไปวางมุมไหนของจอก็ได้"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onClick={() => { if (dragged.current) { dragged.current = false; return } setOpen((o) => !o) }}
        style={drag ? { left: drag.x - 32, top: drag.y - 32, right: "auto", bottom: "auto" } : undefined}
        className={cn("pointer-events-auto fixed z-40 touch-none rounded-full focus-visible:outline-none print:hidden",
          "max-sm:hidden", drag ? "cursor-grabbing transition-none" : "cursor-grab transition-transform duration-400 ease-[cubic-bezier(0.65,0,0.35,1)]",
          !drag && (left ? "left-0 origin-left" : "right-0 origin-right"), !drag && (top ? "top-20" : "bottom-6"),
          drag ? "scale-110" : (open || near) ? (left ? "translate-x-4" : "-translate-x-4") + " rotate-0 scale-100"
            : left ? "-translate-x-[25%] rotate-45 scale-65 focus-visible:translate-x-4 focus-visible:rotate-0 focus-visible:scale-100"
            : "translate-x-[25%] -rotate-45 scale-65 focus-visible:-translate-x-4 focus-visible:rotate-0 focus-visible:scale-100")}>
        <AiAvatar size="lg" followMouse />
        {open && <span className={cn("absolute -top-1 grid size-5 place-items-center rounded-full bg-background text-foreground shadow ring-1 ring-foreground/10", left ? "-left-1" : "-right-1")}><XIcon className="size-3" /></span>}
      </Button>
      </div>
    </>
  )
}

type Pending = { question: string } | null

function NockPanel({ onClose, corner }: { onClose: () => void; corner: Corner }) {
  const [, setPrefs] = useThemePrefs()
  const me = useStore((s) => s.me())
  const branch = useStore((s) => s.branches.find((b) => b.id === s.branchId))
  const all = useStore((s) => s.nockQuestions)
  const log = useStore((s) => s.logNockQuestion)
  const rate = useStore((s) => s.rateNockAnswer)
  const pathname = usePathname()
  // owner 2026-10-13: the asker says which part of the system the question is about (one or more) — not taken from the page
  const [locs, setLocs] = useState<string[]>([])
  // owner 2026-10-13: "ส่งถึง Dev" — a bug / help / suggestion / question straight to the developers
  const [view, setView] = useState<"chat" | "dev">("chat")
  // "สร้างคำถามถึง Dev" from a Nock answer's ⋯ menu opens the Dev form with that question already in it
  const [devFrom, setDevFrom] = useState<NockQuestion | null>(null)
  const [text, setText] = useState("")
  const [pending, setPending] = useState<Pending>(null)
  const [model, setModel] = useState<string | null | undefined>(undefined)
  const end = useRef<HTMLDivElement>(null)
  // my conversation = my questions, oldest first (a team answer shows up here when it arrives)
  const mine = useMemo(() => all.filter((q) => q.askedBy === me.id).slice(0, 30).reverse(), [all, me.id])

  useEffect(() => {
    fetch("/api/nock").then((r) => r.json()).then((j) => setModel(j.provider ? `${j.provider === "gemini" ? "Gemini" : "OpenAI"} · ${j.model}` : null)).catch(() => setModel(null))
  }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }) }, [mine.length, pending])

  async function ask(raw: string, locations = locs) {
    const question = raw.trim()
    if (!question || pending) return
    setText("")
    setPending({ question })
    const local = Nock.localAnswer(question, all, me.roles, locations)
    let ai: { answer: string; confident: boolean; links: { label: string; href: string }[] } | null = null
    if (model) {
      try {
        const system = Nock.nockSystemPrompt({ name: nm(me.nickname), roles: me.roles, branch: branch?.name ?? "", locations, knowledge: all, question })
        const history = mine.slice(-3).flatMap((q) => [{ role: "user" as const, text: q.question }, ...(Nock.bestAnswer(q, me.roles)?.text || q.aiAnswer ? [{ role: "assistant" as const, text: Nock.bestAnswer(q, me.roles)?.text ?? q.aiAnswer! }] : [])])
        const r = await fetch("/api/nock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system, question, history }) })
        const j = await r.json()
        if (j.ok) ai = j
      } catch { /* fall back to the handbook */ }
    }
    const top = Nock.matchKnowledge(question, all, me.roles, locations, 1)[0]
    const used = top && top.score >= Nock.KNOWLEDGE_SURE ? top : undefined
    if (ai) quiet(log({ locations, question, aiAnswer: ai.answer, aiSource: "ai", links: ai.links, status: ai.confident ? "ai" : "unanswered", fromKnowledgeId: used?.item.id, fromAnswerId: used?.answer.id }))
    else if (local) quiet(log({ locations, question, aiAnswer: local.text, aiSource: local.source, links: local.links, status: "ai", fromKnowledgeId: local.knowledgeId, fromAnswerId: local.answerId }))
    else quiet(log({ locations, question, status: "unanswered" }))
    setPending(null)
  }

  // owner 2026-10-13: smaller, no divider lines, a calm chat like Claude / ChatGPT — Nock speaks as plain text next to its
  // face, your messages are soft grey bubbles, the composer is one rounded box with the send button inside
  return (
    <div role="dialog" aria-label="Nock" className={cn("fixed z-40 flex", corner[1] === "l" ? "left-5" : "right-5", corner[0] === "t" ? "top-40 h-[min(520px,calc(100vh-12rem))]" : "bottom-24 h-[min(520px,calc(100vh-8rem))]", "w-[min(360px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl bg-background shadow-2xl ring-1 ring-foreground/8 print:hidden",
      // owner 2026-12-23: on a phone the chat is a bottom sheet (full width, attached to the bottom, rounded top), not a floating popup
      "max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:h-[85dvh] max-sm:w-full max-sm:rounded-b-none max-sm:ring-0 max-sm:pb-[env(safe-area-inset-bottom)]")}>
      <span aria-hidden className="mx-auto mt-2 hidden h-1.5 w-10 shrink-0 rounded-full bg-muted max-sm:block" />
      <div className="flex shrink-0 items-center gap-2.5 px-4 pt-3.5 pb-2">
        <AiAvatar size="xs" />
        {/* owner 2026-10-14: header kept quiet — no subtext; ส่งถึง Dev + คลังคำถาม live in the ⋯ next to close */}
        <p className="min-w-0 flex-1 text-sm font-semibold">{view === "dev" ? "ส่งถึง Dev" : "Nock"}</p>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" className="text-muted-foreground data-[popup-open]:bg-muted" aria-label="เมนู" title="เมนู" />}>
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="z-[60] w-60">
            {view === "dev"
              ? <DropdownMenuItem onClick={() => setView("chat")}><ArrowLeftIcon /> กลับไปคุยกับ Nock</DropdownMenuItem>
              : <DropdownMenuItem onClick={() => { setDevFrom(null); setView("dev") }}><CodeXmlIcon /><span className="flex flex-col"><span>ส่งถึง Dev</span><span className="text-xs text-muted-foreground">แจ้งปัญหา ขอความช่วยเหลือ เสนอแนะ</span></span></DropdownMenuItem>}
            <DropdownMenuItem render={<Link href="/nock" onClick={onClose} />}><LibraryBigIcon /> คลังคำถาม Nock</DropdownMenuItem>
            {/* owner 2026-12-15: hide Nock for ME — nothing floats over the page; turn it back on in ธีม › แสดงผู้ช่วย Nock */}
            <DropdownMenuItem onClick={() => { setPrefs({ showNock: false }); onClose(); toast.info("ซ่อน Nock แล้ว — เปิดกลับได้ที่ ธีม › แสดงผู้ช่วย Nock") }}><EyeOffIcon /> ซ่อน Nock</DropdownMenuItem>
            <p className="px-2 pt-1.5 pb-1 text-2xs text-muted-foreground">{model === undefined ? "…" : model ? `ตอบด้วย ${model}` : "ตอบจากคู่มือ + คำตอบของทีม"}</p>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="icon-sm" variant="ghost" className="text-muted-foreground" aria-label="ปิด" onClick={onClose}><XIcon /></Button>
      </div>

      {view === "dev" ? <DevTicketForm key={devFrom?.id ?? "new"} from={devFrom} onDone={() => setView("chat")} onLink={onClose} /> : <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pt-2 pb-3">
        {!mine.length && !pending ? (
          <div className="flex h-full flex-col justify-end gap-4 pb-1">
            <div className="flex flex-col items-start gap-2">
              <AiAvatar size="md" followMouse />
              <p className="text-lg font-semibold">สวัสดีครับ {nm(me.nickname)}</p>
              <p className="text-sm text-muted-foreground">ถามเรื่องการใช้ระบบได้เลย — Nock ตอบตามสิทธิ์ของคุณ ถ้ายังไม่รู้ จะส่งให้ทีมตอบ แล้วคำตอบจะกลับมาที่นี่</p>
            </div>
            <div className="flex flex-col gap-1.5">
              {suggestionsFor(pathname).map((x) => (
                <Button variant="ghost" size="inline" key={x.text} type="button" onClick={() => { setLocs(x.locations); ask(x.text, x.locations) }} className="rounded-2xl bg-muted/60 px-3 py-2 text-left text-sm hover:bg-muted">{x.text}</Button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {mine.map((q) => <Exchange key={q.id} q={q} onRate={(h) => quiet(rate(q.id, h))} onLink={onClose} onDev={() => { setDevFrom(q); setView("dev") }} />)}
            {pending && <><Bubble from="me">{pending.question}</Bubble><Bubble from="nock"><span className="inline-flex items-center gap-1.5 text-muted-foreground"><Loader2Icon className="size-3.5 animate-spin" /> กำลังคิด…</span></Bubble></>}
          </>
        )}
        <div ref={end} />
      </div>

      <form className="shrink-0 px-3 pb-3" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
        <div className={cn("rounded-3xl bg-muted/60 px-1.5 pt-1.5 pb-1.5 focus-within:bg-muted focus-within:ring-2 focus-within:ring-ring/20")}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="ถาม Nock…" aria-label="คำถามถึง Nock"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text) } }}
            className="block max-h-28 min-h-8 w-full resize-none bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground" />
          <div className="flex items-center gap-1">
            <LocationPicker value={locs} onChange={setLocs} />
            <Button type="submit" size="icon-sm" className="ml-auto rounded-full" disabled={!text.trim() || !!pending} aria-label="ส่ง"><ArrowUpIcon /></Button>
          </div>
        </div>
        {mine.length > 0 && <p className="pt-1.5 text-center text-2xs text-muted-foreground">Nock อาจตอบผิดได้</p>}
      </form>
      </>}
    </div>
  )
}

/** ส่งถึง Dev (owner 2026-10-13): kind · title · detail · Location — the page, branch and role are attached automatically */
function DevTicketForm({ from, onDone, onLink }: { from?: NockQuestion | null; onDone: () => void; onLink: () => void }) {
  const me = useStore((s) => s.me())
  const branch = useStore((s) => s.branches.find((b) => b.id === s.branchId))
  const send = useStore((s) => s.sendDevTicket)
  const pathname = usePathname()
  const [kind, setKind] = useState<DevTicketKind>(from ? "question" : "bug")
  const [title, setTitle] = useState(from?.question.slice(0, 120) ?? "")
  const [detail, setDetail] = useState(from ? `ถาม Nock ว่า: ${from.question}\nNock ตอบ: ${from.aiAnswer ?? "ยังไม่รู้คำตอบ"}\n\n` : "")
  const [locs, setLocs] = useState<string[]>(from?.locations ?? [])
  const [sent, setSent] = useState<string | null>(null)
  const pageUrl = typeof window === "undefined" ? pathname : `${pathname}${window.location.search}`
  if (sent) return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-success-soft text-success-ink"><CheckIcon className="size-6" /></span>
      <p className="font-semibold">ส่งถึง Dev แล้ว · {sent}</p>
      <p className="text-sm text-muted-foreground">ทีมพัฒนาจะตอบกลับในเรื่องนี้ — คุณจะได้แจ้งเตือนทุกครั้งที่มีความคืบหน้า</p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/nock?tab=dev" onClick={onLink} />}>ดูเรื่องที่ส่ง</Button>
        <Button size="sm" onClick={onDone}>กลับไปคุยกับ Nock</Button>
      </div>
    </div>
  )
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pt-1 pb-3">
      <p className="text-xs text-muted-foreground">เห็นเฉพาะคุณกับ Dev · Dev ตอบกลับในระบบ</p>
      <div className="grid grid-cols-2 gap-1.5">
        {(Object.keys(DEV_KIND_LABEL) as DevTicketKind[]).map((k) => {
          const Icon = DEV_KIND_ICON[k]
          return <Button variant="ghost" size="inline" key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn("flex items-center gap-1.5 rounded-2xl border px-2.5 py-2 text-left text-xs", kind === k ? "border-primary bg-primary/5 font-medium text-primary" : "hover:bg-muted")}><Icon className="size-4 shrink-0" />{DEV_KIND_LABEL[k]}</Button>
        })}
      </div>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="หัวเรื่องสั้นๆ" className="h-9 w-full rounded-2xl bg-muted/60 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/20" />
      <Textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={5} placeholder={kind === "bug" ? "ทำอะไรอยู่ แล้วเกิดอะไรขึ้น (ควรเป็นอย่างไร)" : kind === "idea" ? "อยากให้ระบบมีอะไร ช่วยงานแบบไหน" : "เล่ารายละเอียด"} className="w-full resize-none rounded-2xl bg-muted/60 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/20" />
      <LocationPicker value={locs} onChange={setLocs} placeholder="เลือก Part ของระบบ (จำเป็น)" />
      <p className="text-2xs text-muted-foreground">แนบให้อัตโนมัติ: หน้า {pageUrl} · สาขา{nm(branch?.name)} · {me.roles.map((r) => ROLE_LABEL[r]).join(", ")}</p>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onDone}>ยกเลิก</Button>
        <Button size="sm" disabled={!title.trim() || !detail.trim() || !locs.length} onClick={() => { const r = send({ kind, title, detail, locations: locs, pageUrl }); if (r.ok) setSent(r.value.number); else toast.error(r.error) }}><SendIcon /> ส่งถึง Dev</Button>
      </div>
    </div>
  )
}

/** 📍 which part(s) of the system the question is about */
function LocationPicker({ value, onChange, placeholder = "Part (ไม่บังคับ)" }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const label = value.length ? value.map(Nock.locationLabel).join(", ") : placeholder
  return (
    // owner 2026-12-23: a bottom sheet on a phone (a popover on a wide screen)
    <MenuSheet picker title="Part ที่เกี่ยวข้อง" hint="เลือกได้หลายส่วน" align="start" side="top" className="w-64 p-2" bodyClassName="pb-8"
      trigger={(T) => (
        <T render={<Button variant="ghost" size="inline" type="button" className={cn("flex max-w-57.5 items-center gap-1 rounded-full px-2.5 py-1 text-xs", value.length ? "bg-background font-medium ring-1 ring-foreground/10" : "text-muted-foreground hover:bg-background")} />}>
          <MapPinIcon className="size-3.5 shrink-0" /><span className="truncate">{label}</span>
        </T>
      )}>
      <p className="px-1.5 pb-1.5 text-xs text-muted-foreground sm:block max-sm:hidden">Part ของระบบที่เกี่ยวข้อง (เลือกได้หลายส่วน)</p>
      <div className="flex flex-wrap gap-1 max-sm:gap-2">
        {Nock.NOCK_LOCATIONS.map((l) => {
          const on = value.includes(l.id)
          return <Button variant="chip" size="inline" key={l.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== l.id) : [...value, l.id])}
            className="px-2.5 py-1 text-xs max-sm:h-9 max-sm:px-3.5 max-sm:text-sm">{l.label}</Button>
        })}
      </div>
    </MenuSheet>
  )
}

function Bubble({ from, children }: { from: "me" | "nock" | "team"; children: React.ReactNode }) {
  if (from === "me") return <div className="ml-auto w-fit max-w-[85%] rounded-3xl bg-muted px-3.5 py-2 text-sm whitespace-pre-line">{children}</div>
  return (
    <div className="flex gap-2.5">
      {from === "nock" ? <AiAvatar size="xs" blinking={false} className="mt-0.5" /> : <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success-soft text-success-ink"><UserRoundCheckIcon className="size-3.5" /></span>}
      <div className="min-w-0 flex-1 text-sm leading-relaxed whitespace-pre-line">{children}</div>
    </div>
  )
}

function Exchange({ q, onRate, onLink, onDev }: { q: NockQuestion; onRate: (helpful: boolean) => void; onLink: () => void; onDev: () => void }) {
  const staff = useStore((s) => s.staff)
  const me = useStore((s) => s.me())
  const all = useStore((s) => s.nockQuestions)
  // owner 2026-10-14: no card pushed at every answer — a ⋯ after Nock's answer holds สร้างคลังความรู้ / ถึง Dev / ค้นหาใกล้เคียง
  const [open, setOpen] = useState<"bank" | "similar" | null>(null)
  const best = Nock.bestAnswer(q, me.roles)
  const inBank = q.inBank !== false
  const similar = open === "similar" ? Nock.similarKnowledge(q, all, me.roles) : []
  return (
    <div className="space-y-3">
      <div>
        <Bubble from="me">{q.question}</Bubble>
        {!!q.locations?.length && <p className="mt-1 flex items-center justify-end gap-1 text-2xs text-muted-foreground"><MapPinIcon className="size-3" />{(q.locations ?? []).map(Nock.locationLabel).join(", ")}</p>}
      </div>
      {q.aiAnswer ? (
        <Bubble from="nock">
          {q.aiAnswer}
          {!!q.links?.length && (
            <span className="mt-2 flex flex-wrap gap-1.5">
              {q.links.map((l) => <Link key={l.href} href={l.href} onClick={onLink} className="inline-flex items-center gap-1 rounded-full bg-muted/70 px-2.5 py-1 text-xs font-medium hover:bg-muted">{l.label} <ArrowRightIcon className="size-3" /></Link>)}
            </span>
          )}
        </Bubble>
      ) : (
        <Bubble from="nock">Nock ยังไม่รู้คำตอบเรื่องนี้</Bubble>
      )}
      <div className="flex items-center gap-0.5 pl-8 text-xs text-muted-foreground">
        {q.aiAnswer && !inBank && (q.helpful === undefined ? <>
          <Button variant="ghost" size="icon-xs" type="button" aria-label="ตอบตรง" title="ตอบตรง" onClick={() => onRate(true)} className="rounded-full hover:bg-muted"><ThumbsUpIcon className="size-3.5 text-success" /></Button>
          <Button variant="ghost" size="icon-xs" type="button" aria-label="ไม่ตรง" title="ไม่ตรง" onClick={() => onRate(false)} className="rounded-full hover:bg-muted"><ThumbsDownIcon className="size-3.5 text-danger" /></Button>
        </> : <span className="px-1">ขอบคุณที่บอก</span>)}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" type="button" aria-label="เพิ่มเติม" title="เพิ่มเติม" className="rounded-full hover:bg-muted data-[popup-open]:bg-muted" />}>
            <EllipsisIcon className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-[60] w-72">
            <DropdownMenuItem disabled={inBank} onClick={() => setOpen("bank")}>
              <LibraryBigIcon /><span className="flex flex-col"><span>สร้างคลังความรู้</span><span className="text-xs text-muted-foreground">{inBank ? "อยู่ในคลังคำถามแล้ว" : "ให้ผู้รู้มาช่วยตอบ · คำตอบกลับมาที่นี่"}</span></span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDev}>
              <CodeXmlIcon /><span className="flex flex-col"><span>สร้างคำถามถึง Dev</span><span className="text-xs text-muted-foreground">ส่งเรื่องนี้ถึงทีมพัฒนา</span></span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setOpen("similar")}>
              <SearchIcon /><span className="flex flex-col"><span>ค้นหาคำตอบใกล้เคียง</span><span className="text-xs text-muted-foreground">จากคลังความรู้</span></span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {open === "bank" && !inBank && <BankOffer q={q} onClose={() => setOpen(null)} />}
      {open === "similar" && (
        <div className="ml-8 space-y-1.5 rounded-2xl bg-muted/50 p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">คำตอบใกล้เคียงจากคลังความรู้</p>
            <Button variant="link" size="inline" type="button" aria-label="ปิด" onClick={() => setOpen(null)} className="text-muted-foreground hover:text-foreground"><XIcon className="size-3.5" /></Button>
          </div>
          {similar.length ? similar.map(({ item, answer }) => (
            <details key={item.id} className="rounded-xl bg-background px-2.5 py-1.5">
              <summary className="cursor-pointer font-medium">{item.question}</summary>
              <p className="mt-1 text-muted-foreground">{answer.text}</p>
            </details>
          )) : <p className="text-muted-foreground">ไม่พบเรื่องใกล้เคียง — ลองสร้างคลังความรู้ให้ผู้รู้ช่วยตอบ</p>}
        </div>
      )}
      {inBank && q.status === "unanswered" && <p className="pl-8 text-xs text-warning">อยู่ในคลังคำถามแล้ว · รอผู้รู้ตอบ — คำตอบจะกลับมาที่นี่</p>}
      {q.status === "answered" && best && (
        <Bubble from="team">
          <span className="mb-0.5 block text-xs font-medium text-success">ตอบโดย {nm(staff.find((s) => s.id === best.by)?.nickname ?? "ทีม")}{(q.answers?.length ?? 0) > 1 && ` · คำตอบที่โหวตดีที่สุดจาก ${q.answers!.length} คำตอบ`}</span>
          {best.text}
        </Bubble>
      )}
    </div>
  )
}

/** "สร้างเป็นคำถามในคลังความรู้ ให้ผู้รู้ช่วยตอบไหม?" — the asker picks the Part and chooses สร้าง / ไม่สร้าง */
function BankOffer({ q, onClose }: { q: NockQuestion; onClose: () => void }) {
  const promote = useStore((s) => s.promoteNockQuestion)
  const [locs, setLocs] = useState<string[]>(q.locations ?? [])
  return (
    <div className="ml-8 space-y-2 rounded-2xl bg-info-soft/50 p-3 text-sm ring-1 ring-info/30">
      <p>สร้างเป็นคำถามในคลังความรู้ ให้ผู้รู้ช่วยตอบ <span className="text-xs text-muted-foreground">(คำตอบจะกลับมาที่นี่ และ Nock จะจำไว้ตอบคนต่อไป)</span></p>
      <LocationPicker value={locs} onChange={setLocs} placeholder="เลือก Part ของระบบ (จำเป็น)" />
      <div className="flex justify-end gap-1.5">
        <Button size="xs" variant="ghost" onClick={onClose}>ยกเลิก</Button>
        <Button size="xs" disabled={!locs.length} title={locs.length ? undefined : "เลือก Part ของระบบก่อน"} onClick={() => report(promote(q.id, locs), "สร้างในคลังความรู้แล้ว — ผู้รู้จะช่วยตอบ")}>สร้าง</Button>
      </div>
    </div>
  )
}
