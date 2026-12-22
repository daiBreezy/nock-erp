"use client"

import { useState } from "react"
import { BellRingIcon, ChevronRightIcon, FlaskConicalIcon, RotateCcwIcon, UserRoundIcon } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { conversationType } from "@/domain/rules/inbox"
import { notify } from "./noti"
import { DEMO_NOTIS } from "@/data/demo-notis"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { MenuSheet } from "./menu-sheet"
import { parseDate, toDateStr } from "@/domain/dates"
import { ROLE_LABEL } from "@/domain/rules/permissions"
import { useNow } from "@/lib/hooks"
import { useStore } from "@/store/store"
import { NativeSelect } from "./native-select"
import { nm } from "@/lib/i18n"
import { StartDatePicker } from "./start-date-picker"
import { RangeStepper } from "./page-layout"
import { TimePicker } from "./time-picker"

const H = 3_600_000

/** Prototype-only controls: switch person/role and move the clock to demo time-based rules. */
/** `extra` = the person's own display controls (language · theme) that the shell hands in — they live in here so the sidebar stays quiet (owner 2026-12-15) */
export function DemoPanel({ extra, row }: { extra?: React.ReactNode; row?: boolean }) {
  const staff = useStore((s) => s.staff)
  const userId = useStore((s) => s.userId)
  const setUser = useStore((s) => s.setUser)
  const offset = useStore((s) => s.clockOffset)
  const setOffset = useStore((s) => s.setClockOffset)
  const reset = useStore((s) => s.resetData)
  const restart = useStore((s) => s.restartAsVisitor)
  const conversations = useStore((s) => s.conversations)
  const [clearChat, setClearChat] = useState(true)
  const [busy, setBusy] = useState("")
  const now = useNow(10_000)
  // real LINE chats of one person (not groups) — the owner's own test accounts
  const allLeads = useStore((st) => st.leads)
  const liveChats = conversations.filter((c) => c.id.startsWith("line_") && !c.group)
  // owner 2026-11-18: test a flow, then start the next one from zero — forget the link on the server, then reseed without it
  const startOver = async (id: string) => {
    setBusy(id)
    const r = await fetch("/api/line/reset-tester", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: id, clearChat }) })
      .then((x) => x.json()).catch(() => ({ ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้" }))
    setBusy("")
    if (!r.ok) { toast.error(r.error ?? "เริ่มใหม่ไม่สำเร็จ"); return }
    restart(id.slice(5))
    toast.success(clearChat ? "เริ่มใหม่แล้ว — กลับเป็น Visitor, ล้างแชทแล้ว, ข้อมูลตัวอย่างกลับเป็นค่าเริ่มต้น" : "เริ่มใหม่แล้ว — กลับเป็น Visitor, ข้อมูลตัวอย่างกลับเป็นค่าเริ่มต้น")
  }

  return (
    // owner 2026-12-15: a bottom sheet on a phone, the popover above the button from 640px up
    <MenuSheet picker={row} title="โหมดสาธิต" side="top" align="start" className="w-72 space-y-3" bodyClassName="gap-4"
      trigger={(T) => (
        row ? (
          // owner 2026-12-23: on a phone it hides inside the user sheet as a list row with an arrow
          <T render={<Button variant="outline" size="inline" type="button" className="flex h-auto min-h-14 w-full min-w-0 justify-between gap-3 rounded-none border-0 bg-transparent px-0 text-base font-normal hover:bg-transparent dark:bg-transparent" />}>
            <FlaskConicalIcon className="size-5 text-muted-foreground" /><span className="min-w-0 flex-1 truncate text-left">โหมดสาธิต</span><ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
          </T>
        ) : (
        <T render={<Button variant="outline" size="sm" className="w-full justify-start gap-2 max-lg:h-12 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0" />}>
        <FlaskConicalIcon />
        <span className="truncate group-data-[collapsible=icon]:hidden">โหมดสาธิต</span>
        </T>
        )
      )}>
        {extra && <div className="flex items-center gap-2">{extra}</div>}
        {/* owner 2026-12-23: inside the phone user sheet (row) the person switch already sits one level up — not repeated here */}
        {!row && <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground max-sm:mb-2 max-sm:text-sm">ใช้งานในฐานะ</div>
          <NativeSelect sheet aria-label="ใช้งานในฐานะ" className="max-sm:h-12"
            value={userId}
            onChange={(e) => {
              setUser(e.target.value)
              const u = staff.find((s) => s.id === e.target.value)!
              toast.info(`สลับเป็น ${u.nickname} (${u.roles.map((r) => ROLE_LABEL[r]).join(", ")})`)
            }}
            options={staff.filter((s) => s.active && s.canLogin).map((s) => ({ value: s.id, label: `${nm(s.nickname)} · ${s.roles.map((r) => ROLE_LABEL[r]).join(", ")}` }))}
          />
        </div>}
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground max-sm:mb-2 max-sm:text-sm">เวลาของระบบ</div>
          {/* owner 2026-12-23: the DS date stepper ( ‹ date › ) with the single-date picker in the middle — ‹ › move one day (so no -1/+1 day buttons), tap the date for the calendar; the time of day stays */}
          <RangeStepper full soft current={offset === 0} onToday={() => setOffset(0)}
            onPrev={() => setOffset(offset - 24 * H)} onNext={() => setOffset(offset + 24 * H)}
            label={null}
            field={<StartDatePicker centered className="h-full rounded-none border-0 bg-transparent px-1 hover:bg-muted" value={toDateStr(now)} today={toDateStr(new Date())} closed={[]}
              onChange={(d) => {
                const t = parseDate(d)
                setOffset(new Date(t.getFullYear(), t.getMonth(), t.getDate(), now.getHours(), now.getMinutes()).getTime() - Date.now())
              }} />} />
          {/* owner 2026-12-23: the time works like the date — ( ‹ 16:42 › ): ‹ › move one hour, tap the time for the DS TimePicker (so no ±1 ชม. buttons) */}
          <div className="mt-2 max-sm:mt-3">
            <RangeStepper full soft label={null} onPrev={() => setOffset(offset - H)} onNext={() => setOffset(offset + H)}
              field={<TimePicker noIcon className="h-full w-full justify-center rounded-none border-0 bg-transparent px-1 text-sm tabular-nums hover:bg-muted" step={5} aria-label="เวลาของระบบ"
                value={`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`}
                onChange={(v) => {
                  const [hh, mm] = v.split(":").map(Number)
                  setOffset(new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm).getTime() - Date.now())
                }} />} />
          </div>
          {offset !== 0 && (
            // owner 2026-12-23: "make it clear" — while the clock is moved, the way back is a real button (outlined, brand tone, with an icon)
            <Button size="xs" variant="outline" className="mt-2 w-full border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary max-sm:mt-3 max-sm:h-12 max-sm:text-base" onClick={() => setOffset(0)}>
              <RotateCcwIcon /> กลับเป็นเวลาจริง
            </Button>
          )}
        </div>
        {liveChats.length > 0 && (
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground max-sm:mb-2 max-sm:text-sm">ทดสอบกับ LINE จริง — เริ่มใหม่จาก 0</div>
            <div className="space-y-1 max-sm:space-y-2">
              {liveChats.map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-lg bg-muted px-2.5 py-1.5 text-sm max-sm:min-h-14 max-sm:gap-3 max-sm:rounded-2xl max-sm:px-4 max-sm:text-base">
                  <UserRoundIcon className="size-3.5 max-sm:size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{nm(c.name)}</span>
                  <span className="shrink-0 text-2xs text-muted-foreground max-sm:text-xs">{{ contact: "Visitor", lead: "Lead", customer: "Cust" }[conversationType(c, allLeads)] ?? ""}</span>
                  <Button size="xs" variant="outline" className="max-sm:h-10 max-sm:px-4 max-sm:text-sm" disabled={busy === c.id} onClick={() => startOver(c.id)}>เริ่มใหม่</Button>
                </div>
              ))}
            </div>
            <label className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground max-sm:mt-3 max-sm:min-h-11 max-sm:gap-3 max-sm:text-sm"><Checkbox checked={clearChat} onCheckedChange={(v) => setClearChat(!!v)} /> ล้างข้อความในแชทด้วย</label>
            <p className="mt-1 text-2xs text-muted-foreground max-sm:text-xs">ข้อมูลตัวอย่างทั้งหมดกลับเป็นค่าเริ่มต้นด้วย (เหมือนปุ่มรีเซ็ต) · LINE อื่นที่ผูกไว้ยังคงเดิม</p>
          </div>
        )}
        {/* owner 2026-12-23: not on a phone (the demo sheet keeps only what a phone tester needs) */}
        {!row && <Button size="sm" variant="outline" className="w-full max-sm:h-14 max-sm:justify-start max-sm:gap-3 max-sm:rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:border-t max-sm:border-border max-sm:bg-transparent max-sm:px-0 max-sm:text-base max-sm:font-normal max-sm:hover:bg-transparent max-sm:[&_svg]:size-5" onClick={() => DEMO_NOTIS.forEach((n) => notify({ kind: n.kind, title: n.title, body: n.body, action: n.action ? { label: n.action, onClick: () => toast.success(n.action!) } : undefined }))}><BellRingIcon /> จำลอง Noti หลายใบ</Button>}
        <Button
          size="sm"
          variant="destructive"
          className="w-full max-sm:h-14 max-sm:justify-start max-sm:gap-3 max-sm:rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:border-t max-sm:border-border max-sm:bg-transparent max-sm:px-0 max-sm:text-base max-sm:font-normal max-sm:hover:bg-transparent max-sm:[&_svg]:size-5 max-sm:text-danger max-sm:hover:text-danger"
          onClick={() => {
            reset()
            toast.success("รีเซ็ตข้อมูลตัวอย่างแล้ว")
          }}
        >
          <RotateCcwIcon /> รีเซ็ตข้อมูลตัวอย่าง
        </Button>
    </MenuSheet>
  )
}
