"use client"

// /kit's menu (owner 2026-12-24: "a side bar menu list") — the app's own Sidebar parts, so it looks and behaves like the ERP's menu.
import { Fragment, useEffect, useRef } from "react"
import { AlignLeftIcon, AwardIcon, BellIcon, BellRingIcon, CalendarRangeIcon, ChartColumnIcon, CheckSquareIcon, ChevronsUpDownIcon, CircleDashedIcon, Columns3Icon, FunnelIcon, GraduationCapIcon, HeadingIcon, InfoIcon, LayersIcon, LayoutGridIcon, LayoutTemplateIcon, ListIcon, ListFilterIcon, LoaderIcon, LockIcon, MenuIcon, MessageSquareIcon, MousePointer2Icon, PackageIcon, PaletteIcon, PanelLeftIcon, PencilLineIcon, PencilRulerIcon, SearchIcon, ShapesIcon, SlidersHorizontalIcon, SparklesIcon, StickyNoteIcon, TableIcon, TagIcon, TriangleAlertIcon, TypeIcon, UserRoundIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarSeparator, useSidebar } from "@/components/ui/sidebar"
import { COMPONENT_GROUPS } from "@/data/design-system"

export const BASICS = [
  { id: "start", label: "เริ่มที่นี่" }, { id: "colour", label: "สี" }, { id: "type", label: "ตัวอักษร" },
  { id: "size", label: "ขนาดและระยะ" }, { id: "shape", label: "มุมโค้งและเงา" }, { id: "icon", label: "ไอคอน" },
]
const GROUPS = [{ id: "basics", title: "พื้นฐาน", items: BASICS }, ...COMPONENT_GROUPS.map((g) => ({ id: g.id, title: g.title, items: g.items.map((c) => ({ id: c.id, label: c.id })) }))]
const ICONS: Record<string, typeof BellIcon> = {
  start: SparklesIcon, colour: PaletteIcon, type: TypeIcon, size: PencilRulerIcon, shape: LayersIcon, icon: ShapesIcon,
  Button: MousePointer2Icon, DropdownMenu: MenuIcon,
  Input: PencilLineIcon, NativeSelect: ChevronsUpDownIcon, SearchBox: SearchIcon, Checkbox: CheckSquareIcon, DateRangePicker: CalendarRangeIcon, Segmented: Columns3Icon, RangeStepper: SlidersHorizontalIcon, FilterChipGroup: ListFilterIcon,
  Pill: CircleDashedIcon, TagChip: TagIcon, Badge: AwardIcon, GradeChips: GraduationCapIcon, PackageBadge: PackageIcon,
  Card: StickyNoteIcon, Kpi: ChartColumnIcon, DataTable: TableIcon, ListRow: ListIcon, EditCell: PencilLineIcon, Avatar: UserRoundIcon, Progress: LoaderIcon,
  Toast: MessageSquareIcon, Noti: BellRingIcon, Alert: TriangleAlertIcon, Empty: CircleDashedIcon, InfoTip: InfoIcon,
  FormShell: AlignLeftIcon, DetailPanel: PanelLeftIcon, MathGate: LockIcon,
  PageHeader: HeadingIcon, FilterBar: FunnelIcon, Tabs: LayoutTemplateIcon, ListPage: LayoutGridIcon,
}

export function KitMenu({ at, onPick }: { at: string; onPick: (id: string) => void }) {
  const { open, setOpen } = useSidebar()
  const list = useRef<HTMLDivElement>(null)
  // opened by a link: the chosen row may be below the fold. Only this list scrolls, never the page
  useEffect(() => {
    const box = list.current, row = box?.querySelector("[aria-current=page]")
    if (!box || !row) return
    const b = box.getBoundingClientRect(), r = row.getBoundingClientRect()
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 2
  }, [at])
  return (
    // the full height of the window, its own scroll: the menu and the content never move each other; the name stays above the list
    <Sidebar collapsible="none" role="navigation" aria-label="หัวข้อ" className="sticky top-0 h-dvh w-full">
      <SidebarHeader className="h-14 flex-row items-center justify-between pt-4 pl-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <p className="truncate text-lg font-semibold group-data-[collapsible=icon]:hidden">Design System</p>
        <Button variant="ghost" size="icon-s" type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "ย่อเมนู" : "ขยายเมนู"} title={open ? "ย่อเมนู" : "ขยายเมนู"} className="shrink-0"><PanelLeftIcon /></Button>
      </SidebarHeader>
      <SidebarContent ref={list} className="overscroll-contain">
        {GROUPS.map((g, i) => (
          <Fragment key={g.id}>
            {i > 0 && <SidebarSeparator />}
            <SidebarGroup>
              <SidebarGroupLabel>{g.title}</SidebarGroupLabel>
              <SidebarMenu>
                {g.items.map((it) => {
                  const Icon = ICONS[it.id] ?? ShapesIcon
                  return (
                    <SidebarMenuItem key={it.id}>
                      <SidebarMenuButton tooltip={it.label} isActive={it.id === at} aria-current={it.id === at ? "page" : undefined} onClick={() => onPick(it.id)}><Icon /><span>{it.label}</span></SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroup>
          </Fragment>
        ))}
      </SidebarContent>
    </Sidebar>
  )
}
