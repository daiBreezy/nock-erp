"use client"

import { toast } from "@/lib/toast"
import { periodHours } from "./period-banner"
import { periodOn, brandUsesSummary } from "@/domain/rules/scheduling"
import { fmtDate, toDateStr } from "@/domain/dates"
import { useBranch, useNow } from "@/lib/hooks"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { usePublishParentViews, useSyncRichMenus } from "@/lib/parent-app"
import { usePublishDriverTrips } from "@/lib/driver"
import { useLineLinkSync } from "@/lib/line-links"
import { Fragment, useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { ArrowLeftRightIcon, BellIcon, CheckIcon, ChevronDownIcon, ChevronsUpDownIcon, GlobeIcon, LockIcon, MapPinIcon, PanelLeftIcon, SearchIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { branchShort, englishNameOf, nm, tx, UI_LANGS, useT, useUiLang } from "@/lib/i18n"
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarSeparator,
  SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, useSidebar,
} from "@/components/ui/sidebar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { navBadges } from "@/domain/rules/badges"
import { branchHasBus } from "@/domain/rules/settings"
import { GradeRolloverAuto } from "@/components/students/rollover-banner"
import { EnrollInvoiceSync } from "@/components/forms/enroll-invoice-sync"
import { checklistOpen } from "@/data/checklist"
import { isUnread, visibleTo } from "@/domain/rules/notifications"
import { can, inBranch, ROLE_LABEL, type Permission } from "@/domain/rules/permissions"
import { useStore } from "@/store/store"
import { cn } from "@/lib/utils"
import { LeadSheet } from "@/components/crm/lead-sheet"
import { BranchTitle } from "./branch-title"
import { Pill, ROLE_TONE } from "./badges"
import { CustomerPicker } from "./customer-picker"
import { StudentSheet } from "./student-sheet"
import { avatarTone, configureSubjectColors, initial } from "./subject-color"
import { NAV, navFor } from "./nav"
import { DemoPanel } from "./demo-panel"
import { NockWidget } from "@/components/nock/nock-widget"
import { NotiToaster } from "@/components/app/noti"
import { ExitAlert, NoteAlert, ParentRequestWatcher } from "@/components/app/exit-alert"
import { setNameResolver, startScreenTranslation } from "@/lib/screen-translate"
import { ThemeChip, useThemePrefs } from "./theme-settings"
import { FocusHighlight } from "./focus-banner"
import { NotificationPeek } from "./notification-peek"
import { peekClose, peekEnter, peekLeave } from "./noti-peek-state"
import { useIsPhone, useSidePanel } from "@/hooks/use-mobile"
import { MenuSheet, SheetRow, SheetSection } from "./menu-sheet"

const noopSubscribe = () => () => {}

/** keeps the parent app (LINE) up to date with this ERP's data — staff screens only */
/** owner 2026-10-14: every page follows the language chip — the screen is translated as it is shown */
function ScreenTranslator() {
  const lang = useUiLang((s) => s.lang)
  useEffect(() => { setNameResolver(englishNameOf); return startScreenTranslation(lang) }, [lang])
  return null
}

/** owner 2026-11-09: the company's "every year" holidays are set once and keep going — lay them out 5 years ahead whenever the app opens */
function useHolidayHorizon() {
  useEffect(() => { useStore.getState().extendHolidaySeries(new Date().getFullYear() + 5) }, [])
}

function ParentAppPublisher() {
  useHolidayHorizon()
  usePublishParentViews()
  useSyncRichMenus()
  // owner 2026-10-19: the approved bus trips for the drivers' app
  usePublishDriverTrips()
  // owner 2026-10-20: LINE ↔ family links survive a cleared browser
  useLineLinkSync()
  return null
}

// subject colours picked in Settings + names in the chosen language (subject-color.ts stays store-free for parents' pages)
configureSubjectColors({
  picked: (subject) => useStore.getState().system?.subjectColors?.[subject],
  spell: (name) => (useUiLang.getState().lang === "th" ? name : nm(name)),
})

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  // Persisted client-side store → render only after mount to avoid hydration mismatches.
  // (hook called unconditionally, before any early return, per the rules of hooks)
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  // /liff/* is the parent-facing form, opened inside LINE by people who have never seen this ERP and
  // have no staff/branch data of their own — it must never render the staff sidebar or touch the
  // zustand store (that store is this browser's *own* seed data, meaningless to a parent's device).
  if (pathname.startsWith("/liff")) return <>{children}</>
  // printable documents (invoice / receipt / credit note): just the paper, nothing around it
  if (pathname.startsWith("/print")) return <>{children}</>
  // /kit/preview is the component gallery's inner viewport, loaded inside a resizable iframe so the design system's
  // sm:/lg: breakpoints re-evaluate against the frame width — it must render bare, with no sidebar around it
  if (pathname.startsWith("/kit/preview")) return <>{children}</>
  if (!mounted)
    return (
      <div className="flex h-screen gap-4 p-4">
        <Skeleton className="h-full w-60" />
        <Skeleton className="h-full flex-1" />
      </div>
    )
  return <><ParentAppPublisher /><Shell>{children}</Shell></>
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const me = useStore((s) => s.me())
  const branch = useBranch()
  // owner 2026-10-15: off for everyone (Settings › System) or for this branch (Settings › branch)
  const [themePrefs] = useThemePrefs()
  const nockOn = useStore((s) => s.system.aiHelper !== false) && branch.aiHelper !== false
  const current = navFor(pathname)
  const allowed = !current || canAny(me, current.perm)
  const now = useNow(30_000)
  // owner 2026-11-26: a class that has ended → everyone nobody marked is present (no "save attendance" step)
  useEffect(() => { useStore.getState().settleAttendance() }, [now])
  const conversations = useStore((s) => s.conversations)
  const leads = useStore((s) => s.leads)
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const summaries = useStore((s) => s.summaries)
  const invoices = useStore((s) => s.invoices)
  // owner 2026-11-24: Checklist badge = how many items are still open (src/data/checklist.ts)
  const badges: Record<string, number> = { ...navBadges({ conversations, leads, sessions, attendance, summaries, invoices }, me, branch.id, now), "/checklist": checklistOpen() }
  const t = useT()
  const lang = useUiLang((s) => s.lang)
  // Design System › ธีมและแบรนด์ (2026-11-12): every business starts on Learno purple — no per-business colour is
  // pre-set; `data-brand` is only a hook for a business that later chooses its own colour.
  useEffect(() => {
    document.documentElement.setAttribute("data-brand", branch.brand)
  }, [branch.brand])

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        {/* top: logo, then search + notifications — always in sight (owner 2026-09-29) */}
        <SidebarHeader className="gap-2">
          <Link href="/" className="flex h-10 items-center px-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0" aria-label="Learno">
            {/* the ERP's own logo (owner 2026-11-05): black wordmark on light, white on dark; the icon alone when the menu is collapsed */}
            {/* eslint-disable @next/next/no-img-element -- static brand files */}
            <img src="/brand/learno-logo-light.png" alt="Learno" className="h-7 w-auto group-data-[collapsible=icon]:hidden dark:hidden" />
            <img src="/brand/learno-logo-dark.png" alt="Learno" className="hidden h-7 w-auto group-data-[collapsible=icon]:hidden dark:block dark:group-data-[collapsible=icon]:hidden" />
            <img src="/brand/learno-icon.png" alt="Learno" className="hidden size-8 group-data-[collapsible=icon]:block dark:group-data-[collapsible=icon]:hidden" />
            <img src="/brand/learno-icon-dark.png" alt="Learno" className="hidden size-8 dark:group-data-[collapsible=icon]:block" />
            {/* eslint-enable @next/next/no-img-element */}
          </Link>
          <SidebarToggle />
          <SmartSearch />
          <NotificationCard />
        </SidebarHeader>
        <SidebarContent>
          {NAV.map((g, gi) => {
            const items = g.items.filter((i) => canAny(me, i.perm) && (i.href !== "/transport" || branchHasBus(branch)) && (i.href !== "/summaries" || brandUsesSummary(branch.brand))) // G1: hide what the role can't use · no bus at this branch = no Bus menu (owner 2026-11-19)
            if (!items.length) return null
            return (
              <Fragment key={g.group}>
              {gi > 0 && <SidebarSeparator />}
              <SidebarGroup>
                <SidebarGroupLabel>{t(g.group)}</SidebarGroupLabel>
                <SidebarMenu>
                  {items.map((i) => {
                    const n = badges[i.href] ?? 0
                    return (
                      <SidebarMenuItem key={i.href}>
                        <SidebarMenuButton isActive={current?.href === i.href} tooltip={n ? `${t(i.label)} · ${n}` : t(i.label)} render={<Link href={i.href} />} className={cn(i.soon && "text-muted-foreground")}>
                          <span className="relative">
                            <i.icon className="size-4" />
                            {n > 0 && <span className="absolute -top-1 -right-1 hidden size-2 rounded-full bg-danger ring-2 ring-sidebar group-data-[collapsible=icon]:block" />}
                          </span>
                          <span>{t(i.label)}</span>
                          {i.soon && <Pill className="ml-auto px-1.5 py-0 text-2xs">{t("เร็วๆ นี้")}</Pill>}
                        </SidebarMenuButton>
                        {n > 0 && <SidebarMenuBadge className="rounded-full bg-danger text-white peer-hover/menu-button:text-white peer-data-active/menu-button:text-white">{n > 99 ? "99+" : n}</SidebarMenuBadge>}
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroup>
              </Fragment>
            )
          })}
        </SidebarContent>
        <SidebarFooter className="gap-2">
          {/* owner 2026-12-15: language + theme (what the top bar used to hold) sit inside โหมดสาธิต — the sidebar stays quiet */}
          <DemoPanel extra={<><LanguageChip /><ThemeChip /></>} />
          <CurrentPeriodChip />
          <UserCard />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        {/* owner 2026-12-15: no top bar — the sidebar carries the toggle, language, theme, period and branch; on a phone each page header starts with ☰ (MenuButton) */}
        {/* keyed on the language: switching it re-renders every page so all t() calls pick it up */}
        {/* owner 2026-10-15: Inbox runs edge to edge — no padding around it */}
        <main key={lang} className={cn("min-w-0 flex-1", pathname !== "/inbox" && "p-4 sm:p-6")}>{allowed ? <><FocusHighlight />{children}</> : <NoAccess />}</main>
        {/* owner 2026-10-13: Nock, the helper — on every page, for everyone */}
        {/* owner 2026-10-15: Settings › ระบบ › AI (Nock) can turn it off for everyone */}
        {nockOn && themePrefs.showNock && <NockWidget />}
        {/* owner 2026-10-15: Noti — notification popups top-right, on the Toast design */}
        <NotiToaster />
        <NotificationPeek />
        <ExitAlert />
        <GradeRolloverAuto />
        <EnrollInvoiceSync />
        <NoteAlert />
        <ParentRequestWatcher />
        <ScreenTranslator />
      </SidebarInset>
    </SidebarProvider>
  )
}

/** desktop: collapse / expand the sidebar (⌘B too). Sits at the top-right of the logo row; when the sidebar is collapsed it moves under the logo icon. Phones use the ☰ in each page header. */
function SidebarToggle() {
  const { toggleSidebar } = useSidebar()
  const t = useT()
  return (
    <Button variant="ghost" size="icon-sm" type="button" onClick={toggleSidebar} aria-label={t("เมนู")} data-sidebar="trigger"
      className="absolute top-3.5 right-2 hidden lg:inline-flex group-data-[collapsible=icon]:static group-data-[collapsible=icon]:mx-auto">
      <PanelLeftIcon />
    </Button>
  )
}

/** "Smart search" — one box for students, families and leads (same picker as everywhere else) */
function SmartSearch() {
  const [open, setOpen] = useState(false)
  const [studentId, setStudentId] = useState<string | null>(null)
  const [leadId, setLeadId] = useState<string | null>(null)
  const router = useRouter()
  const t = useT()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true) } }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  return (
    <>
      <Button variant="outline" size="inline" type="button" onClick={() => setOpen(true)} title={`${t("ค้นหา")} (⌘K)`}
        className="flex h-9 max-lg:h-12 w-full items-center gap-2 rounded-full border bg-card px-3 text-sm text-muted-foreground shadow-xs hover:bg-muted group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <SearchIcon className="size-4 shrink-0" />
        <span className="truncate group-data-[collapsible=icon]:hidden">{t("ค้นหานักเรียน / ครอบครัว / Lead")}</span>
        <kbd className="ml-auto rounded border px-1 text-2xs group-data-[collapsible=icon]:hidden">⌘K</kbd>
      </Button>
      {open && (
        <CustomerPicker kinds={["student", "family", "lead"]} title="ค้นหา" onClose={() => setOpen(false)}
          onConfirm={(r) => {
            setOpen(false)
            if (r.kind === "student") setStudentId(r.id)
            else if (r.kind === "lead") setLeadId(r.id)
            else router.push("/families")
          }} />
      )}
      <StudentSheet studentId={studentId} onClose={() => setStudentId(null)} />
      <LeadSheet leadId={leadId} onClose={() => setLeadId(null)} />
    </>
  )
}

/** แจ้งเตือน (owner 2026-10-07): a plain menu row like every other item — one line, no outline, red count badge.
 *  owner 2026-11-16: on a desktop screen, hovering it shows the latest notifications in the Noti column at the right of the screen. */
function NotificationCard() {
  const me = useStore((s) => s.me())
  const count = useStore((s) => s.notifications.filter((n) => visibleTo(n, me) && isUnread(n, me)).length)
  const pathname = usePathname()
  const t = useT()
  const desktop = useSidePanel()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton isActive={pathname === "/notifications"} tooltip={desktop ? undefined : count ? `${t("แจ้งเตือน")} · ${count}` : t("แจ้งเตือน")} render={<Link href="/notifications" />}
          onPointerEnter={desktop ? peekEnter : undefined} onPointerLeave={desktop ? () => peekLeave() : undefined} onClick={peekClose}>
          <span className="relative">
            <BellIcon className="size-4" />
            {count > 0 && <span className="absolute -top-1 -right-1 hidden size-2 rounded-full bg-danger ring-2 ring-sidebar group-data-[collapsible=icon]:block" />}
          </span>
          <span>{t("แจ้งเตือน")}</span>
        </SidebarMenuButton>
        {count > 0 && <SidebarMenuBadge className="rounded-full bg-danger text-white peer-hover/menu-button:text-white peer-data-active/menu-button:text-white">{count > 99 ? "99+" : count}</SidebarMenuBadge>}
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** bottom: who I am, my role, and — never cut off — which branch I'm working in (owner 2026-09-29) */
function UserCard() {
  const me = useStore((s) => s.me())
  const branches = useStore((s) => s.branches)
  const branchId = useStore((s) => s.branchId)
  const setBranch = useStore((s) => s.setBranch)
  const branch = useBranch()
  // Director / Super Admin / Area Manager: every branch · others: their own branches only (same rule as approvals)
  const mine = branches.filter((b) => inBranch(me, b.id) && (b.active || b.id === branchId)).sort((a, b) => a.name.localeCompare(b.name, "th"))
  const [open, setOpen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)
  const phone = useIsPhone()
  const staff = useStore((s) => s.staff)
  const setUser = useStore((s) => s.setUser)
  const t = useT()
  return (
    <div className="rounded-2xl border bg-background p-2.5 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0"
      title={`${nm(me.name)} · ${me.roles.map((r) => ROLE_LABEL[r]).join(", ")} · สาขา${nm(branch.name)}`}>
      {/* owner 2026-11-26: tap the person to switch role (the demo switch, one tap away — no need to open the demo panel) */}
      <MenuSheet open={roleOpen} onOpenChange={setRoleOpen} title="ใช้งานในฐานะ" side="right" align="start" className="w-72 p-1.5"
        trigger={(T) => (
          <T render={<Button variant="row" size="inline" type="button" className="flex w-full items-center rounded-xl text-left group-data-[collapsible=icon]:justify-center" aria-label="สลับผู้ใช้งาน / บทบาท" title="สลับผู้ใช้งาน / บทบาท" />}>
          <div className="flex w-full items-center gap-2.5">
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-full font-semibold group-data-[collapsible=icon]:size-8", avatarTone(me.id))}>{initial(me.nickname)}</span>
            <div className="min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
              <div className="text-sm font-semibold break-words">{nm(me.nickname)}</div>
              <div className="mt-0.5 flex flex-wrap gap-1">{me.roles.map((r) => <span key={r} className={cn("rounded-full px-1.5 text-2xs font-medium", ROLE_TONE[r])}>{ROLE_LABEL[r]}</span>)}</div>
            </div>
            <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
          </div>
          </T>
        )}>
        {phone ? (
          // owner 2026-12-15: on a phone the person list is a bottom sheet — taller rows, a line between them
          staff.filter((x) => x.active && x.canLogin).map((x) => (
            <SheetRow key={x.id} on={x.id === me.id} onClick={() => { setUser(x.id); setRoleOpen(false); toast.info(`สลับเป็น ${x.nickname} (${x.roles.map((r) => ROLE_LABEL[r]).join(", ")})`) }}>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold", avatarTone(x.id))}>{initial(x.nickname)}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="block truncate">{nm(x.nickname)}</span>
                <span className="flex flex-wrap gap-1">{x.roles.map((r) => <span key={r} className={cn("rounded-full px-1.5 text-2xs font-medium", ROLE_TONE[r])}>{ROLE_LABEL[r]}</span>)}</span>
              </span>
            </SheetRow>
          ))
        ) : (
          <>
            <p className="px-2 py-1 text-xs text-muted-foreground">ใช้งานในฐานะ</p>
            <ul className="max-h-96 overflow-y-auto">
              {staff.filter((x) => x.active && x.canLogin).map((x) => (
                <li key={x.id}>
                  <Button variant="row" size="inline" type="button"
                    onClick={() => { setUser(x.id); setRoleOpen(false); toast.info(`สลับเป็น ${x.nickname} (${x.roles.map((r) => ROLE_LABEL[r]).join(", ")})`) }}
                    className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted", x.id === me.id && "bg-primary/10 font-medium text-primary")}>
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold", avatarTone(x.id))}>{initial(x.nickname)}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="block truncate">{nm(x.nickname)}</span>
                      <span className="flex flex-wrap gap-1">{x.roles.map((r) => <span key={r} className={cn("rounded-full px-1.5 text-2xs font-medium", ROLE_TONE[r])}>{ROLE_LABEL[r]}</span>)}</span>
                    </span>
                    <CheckIcon className={cn("size-4 shrink-0", x.id !== me.id && "invisible")} />
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </MenuSheet>
      <div className="mt-2 space-y-1 group-data-[collapsible=icon]:hidden">
        {mine.length > 1 ? (
          <MenuSheet open={open} onOpenChange={setOpen} title={t("เลือกสาขา")} side="right" align="end" className="w-64 p-1.5"
            trigger={(T) => (
              <T render={<Button variant="row" size="inline" type="button" className="flex w-full items-start gap-1.5 rounded-xl px-1 py-0.5 text-left text-sm font-medium text-primary hover:bg-primary/10 max-lg:min-h-12 max-lg:items-center" />}>
              <MapPinIcon className="mt-0.5 size-4 shrink-0" /><span className="break-words">{branchShort(branch)}</span>
              <ArrowLeftRightIcon className="mt-0.5 ml-auto size-3.5 shrink-0" />
              </T>
            )}>
            {phone ? (
              [...new Set(mine.map((b) => b.province))].sort().map((r) => (
                <Fragment key={r}>
                  <SheetSection>{tx("สาขา {0}", [r])}</SheetSection>
                  {mine.filter((b) => b.province === r).sort((a, b) => a.brand.localeCompare(b.brand) || a.code.localeCompare(b.code)).map((b) => (
                    <SheetRow key={b.id} on={b.id === branchId} onClick={() => { setBranch(b.id); setOpen(false) }}>
                      <BranchTitle b={b} className="min-w-0 flex-1 break-words" />
                      {!b.active && <Pill className="px-1 py-0 text-2xs">{t("ปิด")}</Pill>}
                    </SheetRow>
                  ))}
                </Fragment>
              ))
            ) : (
              <>
              <p className="px-2 py-1 text-xs text-muted-foreground">{t("เลือกสาขา")} ({mine.length})</p>
              {/* owner 2026-10-12: same structure as the branch filter — grouped by region, "LIS · ทองหล่อ" + code */}
              <div className="max-h-80 overflow-y-auto">
                {[...new Set(mine.map((b) => b.province))].sort().map((r) => (
                  <div key={r}>
                    <p className="px-2 pt-2 pb-1 text-xs text-muted-foreground">{tx("สาขา {0}", [r])}</p>
                    <ul>
                      {mine.filter((b) => b.province === r).sort((a, b) => a.brand.localeCompare(b.brand) || a.code.localeCompare(b.code)).map((b) => (
                        <li key={b.id}>
                          <Button variant="row" size="inline" type="button" onClick={() => { setBranch(b.id); setOpen(false) }}
                            className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted", b.id === branchId && "bg-primary/10 font-medium text-primary")}>
                            <BranchTitle b={b} className="min-w-0 flex-1 break-words" />
                            {!b.active && <Pill className="px-1 py-0 text-2xs">{t("ปิด")}</Pill>}
                            <CheckIcon className={cn("size-4", b.id !== branchId && "invisible")} />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              </>
            )}
          </MenuSheet>
        ) : (
          <div className="flex items-start gap-1.5 text-sm font-medium text-primary"><MapPinIcon className="mt-0.5 size-4 shrink-0" /><span className="break-words">{branchShort(branch)}</span></div>
        )}
      </div>
    </div>
  )
}

function canAny(me: Parameters<typeof can>[0], perm: Permission | Permission[]) {
  return (Array.isArray(perm) ? perm : [perm]).some((p) => can(me, p))
}

/** Always-visible reminder that today falls in a special period (e.g. Summer) with different hours. */
function CurrentPeriodChip() {
  const branch = useBranch()
  const today = toDateStr(useNow())
  const p = periodOn(branch, today)
  const t = useT()
  if (!p) return null
  return (
    <Link href={`/settings/branches/${branch.id}`} title={`${nm(p.name)}: ${fmtDate(p.from)} – ${fmtDate(p.to, { year: true })} · ${periodHours(p)}`}
      className="flex items-center gap-1 rounded-full bg-warning-soft/60 px-2.5 py-1 text-xs font-medium text-warning-ink ring-1 ring-warning/30 group-data-[collapsible=icon]:hidden">
      <SunIcon className="size-3.5 text-warning" /> {t("ช่วง")} {nm(p.name)} · {t("ถึง")} {fmtDate(p.to)}
    </Link>
  )
}

function NoAccess() {
  const t = useT()
  return (
    <div className="mx-auto mt-20 max-w-sm text-center">
      <LockIcon className="mx-auto size-8 text-muted-foreground" />
      <h2 className="mt-3 font-semibold">{t("ไม่มีสิทธิ์เข้าหน้านี้")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("บทบาทของคุณไม่ได้รับสิทธิ์ใช้งานส่วนนี้ ติดต่อผู้จัดการสาขาถ้าต้องการสิทธิ์เพิ่ม")}</p>
    </div>
  )
}

/** owner 2026-10-07: language chip after the branch — English / ไทย / 日本語 (this person, this browser) */
function LanguageChip() {
  const { lang, setLang } = useUiLang()
  const t = useT()
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const cur = UI_LANGS.find((l) => l.key === lang)!
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="inline" type="button" aria-label={t("ภาษา")} className="flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted" />}>
        <GlobeIcon className="size-3.5 text-muted-foreground" />{cur.short}<ChevronDownIcon className="size-3 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("ภาษา")}</DropdownMenuLabel>
          {UI_LANGS.map((l) => (
            <DropdownMenuItem key={l.key} onClick={() => setLang(l.key)}>
              {l.label}{l.key === lang && <CheckIcon className="ml-auto size-4 text-primary" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
