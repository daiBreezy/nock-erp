"use client"

import { Page, PageHeader, Tabs } from "@/components/app/page-layout"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { Building2Icon, CalendarCheck2Icon, CalendarClockIcon, CalendarRangeIcon, ChevronRightIcon, GraduationCapIcon, PlusIcon, SettingsIcon, UsersIcon, type LucideIcon } from "@/components/icons"
import { Pill } from "@/components/app/badges"
import { BranchLogo, BranchTitle } from "@/components/app/branch-title"
import { ProvinceField } from "@/components/settings/branch-basic"
import { NativeSelect } from "@/components/app/native-select"
import { Field } from "@/components/app/student-form"
import { SystemSettingsView } from "@/components/settings/system-settings"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { toDateStr } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import { can, inBranch } from "@/domain/rules/permissions"
import type { Branch } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useEntitlements, useNow } from "@/lib/hooks"
import { useStore } from "@/store/store"
import { nm, tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  )
}

/** Mirrors staging: Settings → General (branch list → per-branch tabs) | System (brand-wide). */
function Settings() {
  const me = useStore((s) => s.me())
  // Admin/Manager reach Settings only to manage their branch's holidays
  const full = can(me, "settings.manage")
  const wantsSystem = useSearchParams().get("view") === "system"
  const view = full && wantsSystem ? "system" : "general"
  const router = useRouter()
  return (
    <Page className="pb-16">
      <PageHeader title="Settings" description={tx("ตั้งค่าระบบ NockERP")} />
      <Tabs value={view} onChange={(v) => router.replace(v === "system" ? "/settings?view=system" : "/settings")}
        options={[{ value: "general", label: tx("สาขา (General)"), icon: Building2Icon }, ...(full ? [{ value: "system", label: tx("ระบบ (System)"), icon: SettingsIcon }] : [])]} />
      {view === "system" ? <SystemSettingsView /> : <BranchList />}
    </Page>
  )
}

function BranchList() {
  const me = useStore((s) => s.me())
  const full = can(me, "settings.manage")
  const branches = useStore((s) => s.branches).filter((b) => full || inBranch(me, b.id))
  const staff = useStore((s) => s.staff)
  const students = useStore((s) => s.students)
  const classes = useStore((s) => s.classes)
  const leaves = useStore((s) => s.leaves)
  const entitlements = useEntitlements()
  const today = toDateStr(useNow(60_000))
  const [adding, setAdding] = useState(false)
  const count = (b: Branch, role: string) => staff.filter((x) => x.active && x.branchIds.includes(b.id) && x.roles.includes(role as never)).length
  // owner 2026-12-08: the numbers that matter, as icons in fixed columns (every row lines up) — the words show on hover
  const statsOf = (b: Branch): { icon: LucideIcon; n: number; label: string; parts?: [string, number][] }[] => {
    const parts: [string, number][] = [["ครู", count(b, "teacher")], ["แอดมิน", count(b, "admin")], ["ผู้จัดการ (MGR)", count(b, "manager")], ["ผู้จัดการเขต (AMGR)", count(b, "area_manager")]]
    return [
      { icon: CalendarCheck2Icon, n: Object.values(b.hours).filter(Boolean).length, label: "วันที่เปิดทำการต่อสัปดาห์" },
      { icon: CalendarRangeIcon, n: b.specialPeriods.length, label: "ช่วงพิเศษ" },
      { icon: GraduationCapIcon, n: students.filter((x) => x.branchId === b.id && ["active", "renewal"].includes(Att.studentStatus(x, entitlements, leaves, today))).length, label: "นักเรียนที่กำลังเรียน" },
      { icon: UsersIcon, n: parts.reduce((a, [, n]) => a + n, 0), label: "พนักงาน", parts },
      { icon: CalendarClockIcon, n: classes.filter((c) => c.branchId === b.id && c.active).length, label: "คลาสต่อสัปดาห์" },
    ]
  }
  return (
    <div className="space-y-2">
      {/* owner 2026-10-13: grouped "สาขา BKK / CBR" · owner 2026-12-08: the provinces side by side (stacked on a narrow screen), the brand logo as the thumb, the counts as small faded icons on a second line */}
      <div className="grid items-start gap-x-4 gap-y-2 lg:grid-cols-2">
      {[...new Set(branches.map((b) => b.province))].sort().map((r) => (
        <section key={r} className="min-w-0 space-y-1.5">
          <h2 className="px-1 pt-2 text-sm font-medium text-muted-foreground">{tx("สาขา {0}", [r])} <span className="font-normal">({branches.filter((b) => b.province === r).length})</span></h2>
          <div className="divide-y overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/5">
            {branches.filter((b) => b.province === r).sort((a, b) => a.brand.localeCompare(b.brand) || a.code.localeCompare(b.code)).map((b) => (
              <Link key={b.id} href={`/settings/branches/${b.id}`} className={cn("grid grid-cols-[2.5rem_minmax(0,1fr)_1.25rem] items-center gap-x-3 p-4 hover:bg-muted/30", !b.active && "opacity-60")}>
                <BranchLogo brand={b.brand} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <BranchTitle b={b} className="font-semibold" />
                    {!b.active && <Pill tone="gray">{tx("ปิดแล้ว")}</Pill>}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">{b.address || tx("ยังไม่มีที่อยู่")}</span>
                  <span className="mt-1.5 grid max-w-xs grid-cols-5 gap-y-1 text-xs text-muted-foreground/70">
                    {statsOf(b).map((x) => (
                      <HoverCard key={x.label}>
                        <HoverCardTrigger render={<span className={cn("flex cursor-default items-center gap-1 tabular-nums", x.n === 0 && "text-muted-foreground/40")} />}>
                          <x.icon className="size-3.5 shrink-0" />{x.n}
                        </HoverCardTrigger>
                        <HoverCardContent side="top" className="w-auto min-w-36 px-3 py-2 text-xs">
                          <p className="font-medium">{tx(x.label)}: {x.n}</p>
                          {x.parts?.map(([l, n]) => <p key={l} className="mt-0.5 flex justify-between gap-4 text-muted-foreground"><span>{tx(l)}</span><span className="tabular-nums">{n}</span></p>)}
                        </HoverCardContent>
                      </HoverCard>
                    ))}
                  </span>
                </span>
                <ChevronRightIcon className="size-5 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </section>
      ))}
      </div>
      {full ? (
        <div className="flex justify-center pt-2">
          <Button variant="outline" onClick={() => setAdding(true)}><PlusIcon />  {tx("เพิ่มสาขา")}</Button>
        </div>
      ) : <p className="pt-2 text-center text-xs text-muted-foreground">{tx("บทบาทของคุณจัดการได้เฉพาะวันหยุดของสาขาตัวเอง — ตั้งค่าอื่นเป็นของ Director")}</p>}
      {adding && <AddBranchDialog onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddBranchDialog({ onClose }: { onClose: () => void }) {
  const add = useStore((s) => s.addBranch)
  const router = useRouter()
  const [f, setF] = useState<{ name: string; code: string; brand: Branch["brand"]; province: string }>({ name: "", code: "", brand: "nockacademy", province: "BKK" })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>{tx("เพิ่มสาขา")}</DialogTitle>
          <DialogDescription>{tx("ตั้งค่าที่เหลือ (เวลาเปิด วิชา ราคา ฯลฯ) ต่อได้ในหน้าสาขา — เวลาเปิดตั้งต้นคัดลอกจากสาขาปัจจุบัน")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tx("ชื่อสาขา *")} className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={tx("เช่น สีลม")} /></Field>
          <Field label={tx("รหัสสาขา * (ในเลขใบแจ้งหนี้)")}><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="SLM" /></Field>
          <Field label={tx("แบรนด์")}>
            <NativeSelect value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value as Branch["brand"] })} options={[{ value: "nockacademy", label: "Nockacademy" }, { value: "liclass", label: "Liclass" }]} />
          </Field>
          <ProvinceField value={f.province} onChange={(province) => setF({ ...f, province })} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{tx("ยกเลิก")}</Button>
          <Button onClick={() => { const r = add(f); if (report(r, tx("เพิ่มสาขา{0}แล้ว", [nm(f.name)]))) router.push(`/settings/branches/${r.value.id}`) }}>{tx("เพิ่มสาขา")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
