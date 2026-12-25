"use client"

import { BUTTON_H, FIELD_GLYPH, FIELD_PAD_ICON, FIELD_TEXT, type FieldSize } from "@/components/app/sizes"
import { useState } from "react"
import { createPortal } from "react-dom"
import { CalendarRangeIcon, ChevronRightIcon } from "@/components/icons"
import { listItemClass, ListItemContent, RowSlot } from "./list-row"
import type { DateRange } from "react-day-picker"
import { enUS, ja, th } from "react-day-picker/locale"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useIsMobile } from "@/hooks/use-mobile"
import { addDays, fmtDate, parseDate, toDateStr } from "@/domain/dates"
import { mondayOf } from "@/domain/rules/scheduling"
import type { DateStr } from "@/domain/types"
import { tx, useUiLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const LOCALES = { th, en: enUS, ja } as const

/**
 * shadcn date-range picker (owner 2026-10-07): one chip that opens a two-month calendar — pick the first day, then
 * the last. Days after `max` can't be picked. Closes once both ends are chosen.
 */
export function DateRangePicker({ from, to, min, max, active, onChange, className, segment, plain, labelOnly, week, row, size = "s" }: {
  /** the chip's size: xs 32 · s 40 (standard) · m 56 */
  size?: FieldSize
  /** a phone menu list: drawn as ONE list row (icon · label · ›) of the shared ListItem, not a chip — on desktop it stays the chip */
  row?: boolean
  from: DateStr; to: DateStr; min?: DateStr; max?: DateStr; active?: boolean
  /** owner 2026-12-09: pick ONE day → the whole week (Mon–Sun) around it is chosen · one month shown (the parent app's week stepper) */
  week?: boolean
  /** owner 2026-10-22: one neutral chip always showing the range (e.g. the Test / Trial send dialog) */
  plain?: boolean
  onChange: (r: { from: DateStr; to: DateStr }) => void
  className?: string
  /** drawn as one segment of the period switch (PeriodControl) — always reads "กำหนดเอง" */
  segment?: boolean
  /** the picker is the date text itself (RangeStepper): shows this label, no icon / chip — click opens the calendar */
  labelOnly?: React.ReactNode
}) {
  const lang = useUiLang((s) => s.lang)
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  // while picking, the half-chosen range lives here (the page only hears about complete ranges)
  const [draft, setDraft] = useState<DateRange | undefined>(undefined)
  const selected: DateRange = draft ?? { from: parseDate(from), to: parseDate(to) }
  const close = () => { setOpen(false); setDraft(undefined) }
  const onDayClick = (day: Date) => {
    if (week) { const m = mondayOf(toDateStr(day)); onChange({ from: m, to: addDays(m, 6) }); close(); return }
    if (!draft?.from || draft.to || day < draft.from) { setDraft({ from: day, to: undefined }); return }
    onChange({ from: toDateStr(draft.from), to: toDateStr(day) })
    close()
  }
  const disabled = [...(max ? [{ after: parseDate(max) }] : []), ...(min ? [{ before: parseDate(min) }] : [])]
  const triggerClass = labelOnly
    ? cn("h-full min-w-36 justify-center rounded-none px-1 max-sm:min-w-0 max-sm:flex-1 text-sm font-medium whitespace-nowrap tabular-nums hover:bg-muted", className)
    : segment
    ? cn("flex h-7 items-center gap-1.5 rounded-full px-3 text-sm", active ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground", className)
    : cn("flex items-center rounded-full border tabular-nums", BUTTON_H[size], FIELD_PAD_ICON[size], FIELD_TEXT[size], plain ? "bg-background font-medium hover:bg-muted" : active ? "border-primary bg-primary-soft font-medium text-primary" : "bg-card hover:bg-muted", className)
  const triggerInner = labelOnly ? <>{labelOnly}</> : <><RowSlot><CalendarRangeIcon className={FIELD_GLYPH[size]} /></RowSlot>{segment ? tx("กำหนดเอง") : active || plain ? `${fmtDate(from, { year: from.slice(0, 4) !== to.slice(0, 4) })} – ${fmtDate(to, { year: true })}` : tx("กำหนดเอง")}</>

  // phones: a single month centred on the screen, 24px gutter each side, cells filling the full width, no footer
  if (isMobile) {
    return (
      <>
        {row
          ? <Button variant="ghost" size="inline" type="button" aria-pressed={!!active} className={cn(listItemClass(), active && "font-medium text-primary")} onClick={() => setOpen(true)}>
              <ListItemContent icon={CalendarRangeIcon} iconClass={active ? "text-primary" : undefined} label={active ? `${fmtDate(from, { year: from.slice(0, 4) !== to.slice(0, 4) })} – ${fmtDate(to, { year: true })}` : tx("กำหนดเอง")} trailing={<RowSlot><ChevronRightIcon className="size-(--row-icon) text-muted-foreground" /></RowSlot>} />
            </Button>
          : <Button variant="ghost" size="inline" type="button" aria-pressed={!!active} className={triggerClass} onClick={() => setOpen(true)}>{triggerInner}</Button>}
        {open && createPortal(
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6" onClick={close}>
            <div className="w-full rounded-3xl bg-popover p-2 shadow-xl ring-1 ring-foreground/10" onClick={(e) => e.stopPropagation()}>
              <Calendar mode="range" numberOfMonths={1} locale={LOCALES[lang]} defaultMonth={parseDate(from)} selected={selected} disabled={disabled}
                className="w-full" classNames={{ root: "w-full" }} onSelect={() => {}} onDayClick={onDayClick} />
            </div>
          </div>, document.body)}
      </>
    )
  }
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setDraft(undefined) }}>
      <PopoverTrigger render={<Button variant="ghost" size="inline" type="button" aria-pressed={!!active} className={triggerClass} />}>{triggerInner}</PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <Calendar mode="range" numberOfMonths={week ? 1 : 2} locale={LOCALES[lang]} defaultMonth={parseDate(from)} selected={selected} disabled={disabled} onSelect={() => {}} onDayClick={onDayClick} />
        <p className="border-t px-3 py-2 text-2xs text-muted-foreground">{week ? tx("เลือกวันใดก็ได้ แล้วจะแสดงทั้งสัปดาห์ของวันนั้น") : draft?.from ? tx("เลือกวันสุดท้าย") : tx("เลือกวันแรก แล้วเลือกวันสุดท้าย · เทียบกับช่วงก่อนหน้าที่ยาวเท่ากัน")}</p>
      </PopoverContent>
    </Popover>
  )
}
