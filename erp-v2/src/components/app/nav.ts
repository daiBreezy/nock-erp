import {
  AwardIcon, BellIcon, BookOpenIcon, FileTextIcon, CalendarDaysIcon, ClipboardCheckIcon, ClockIcon, InboxIcon, LayoutDashboardIcon, NotebookPenIcon, ReceiptIcon,
  HistoryIcon, SettingsIcon, SquareLibraryIcon, ChartColumnIcon, ListTodoIcon, UserCogIcon, UserSearchIcon, SparklesIcon, UsersIcon, GraduationCapIcon, type LucideIcon, BusIcon, ListChecksIcon, PaletteIcon } from "@/components/icons"
import type { Permission } from "@/domain/rules/permissions"


export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** visible when the user has any of these */
  perm: Permission | Permission[]
  /** route is a Coming-soon placeholder — spec not agreed yet */
  soon?: boolean
  /** the page exists on a computer only — not in the menu on a tablet or phone */
  desktopOnly?: boolean
  /** opens beside the app, never in place of it (owner 2026-12-24) */
  newTab?: boolean
}

/** Order + grouping follow Dev staging's sidebar (owner 2026-09-29). Extra pages staging doesn't have yet
 *  (Dashboard, Inbox/CRM live) sit where staging will put them. Notifications moved up next to search. */
export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "หลัก",
    items: [
      // owner 2026-10-06: the old executive-only "/dashboard" and the universal "/" "วันนี้" merged into one
      // page — everyone lands here, with dashboard.view gating the KPI/week/month content inside it
      { href: "/", label: "Dashboard", icon: LayoutDashboardIcon, perm: "calendar.view" },
      { href: "/crm", label: "CRM (ลีด)", icon: UserSearchIcon, perm: "lead.manage" },
      { href: "/inbox", label: "Inbox", icon: InboxIcon, perm: "inbox.manage" },
      { href: "/calendar", label: "ปฏิทิน", icon: CalendarDaysIcon, perm: "calendar.view" },
      { href: "/forms", label: "ฟอร์มผู้ปกครอง", icon: FileTextIcon, perm: "lead.manage" },
    ],
  },
  {
    group: "คน",
    items: [
      { href: "/students", label: "นักเรียน", icon: GraduationCapIcon, perm: "student.view" },
      { href: "/families", label: "ครอบครัว", icon: UsersIcon, perm: "family.manage" },
      { href: "/staff", label: "บุคลากร", icon: UserCogIcon, perm: "staff.view" },
    ],
  },
  {
    group: "งานสอน",
    items: [
      { href: "/courses", label: "คอร์ส", icon: BookOpenIcon, perm: "course.manage" },
      { href: "/classes", label: "คลาส", icon: SquareLibraryIcon, perm: "class.manage" },
      { href: "/sessions", label: "คาบเรียน & เช็คชื่อ", icon: ClockIcon, perm: ["attendance.mark"] },
      { href: "/attendance", label: "รายงานเข้าเรียน", icon: ClipboardCheckIcon, perm: "session.manage" },
      { href: "/summaries", label: "สรุปการเรียน", icon: NotebookPenIcon, perm: ["summary.write", "summary.approve"] },
      // owner 2026-11-23 (Shibasan): the marks each student got at their own school — 4 exams a year, per subject
      { href: "/exams", label: "ผลสอบโรงเรียน", icon: AwardIcon, perm: "exam.record" },
      // owner 2026-10-19: Transport (from v1 Bus Route) — who rides which run is worked out; the admin sends the sheets
      { href: "/transport", label: "รถรับส่ง", icon: BusIcon, perm: "session.manage" },
    ],
  },
  {
    group: "การเงิน & แอดมิน",
    items: [
      { href: "/billing", label: "ใบแจ้งหนี้ & รับเงิน", icon: ReceiptIcon, perm: "billing.view" },
      { href: "/tasks", label: "Tasks", icon: ListTodoIcon, perm: "calendar.view", soon: true },
      { href: "/reports", label: "Reports", icon: ChartColumnIcon, perm: "reports.view" },
    ],
  },
  {
    group: "ระบบ",
    items: [
      { href: "/settings", label: "ตั้งค่า", icon: SettingsIcon, perm: ["settings.manage", "holiday.manage"] },
      // owner 2026-10-13: Nock's question bank — everyone sees their own questions, Manager+ answer the rest
      { href: "/nock", label: "คลังคำถาม Nock", icon: SparklesIcon, perm: "calendar.view" },
      { href: "/logs", label: "Logs & Timeline", icon: HistoryIcon, perm: "dashboard.view" },
      // owner 2026-11-24: what is done / still open / should be done next, in one list (src/data/checklist.ts) — the ERP map (/architecture) hangs off its header
      { href: "/checklist", label: "Checklist", icon: ListChecksIcon, perm: "calendar.view" },
      { href: "/kit", label: "Kit", icon: PaletteIcon, perm: "calendar.view", desktopOnly: true, newTab: true }, // the Design System (owner 2026-12-24)
      // owner 2026-12-14: Visualize (top-down classrooms per class, src/app/visualize) is HIDDEN from the menu until the look is right — the page + code stay, add this line back to show it:
      // { href: "/visualize", label: "Visualize", icon: BoxIcon, perm: "calendar.view" },
    ],
  },
]

/** not in the menu body (it lives at the top of the sidebar) but still a titled route */
export const NOTIFICATIONS_NAV: NavItem = { href: "/notifications", label: "แจ้งเตือน", icon: BellIcon, perm: "calendar.view" }

export const ALL_NAV = [...NAV.flatMap((g) => g.items), NOTIFICATIONS_NAV]

export function navFor(pathname: string) {
  return [...ALL_NAV].sort((a, b) => b.href.length - a.href.length).find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)))
}
