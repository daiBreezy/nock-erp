// owner 2026-10-21: a tag is one component with one colour wherever it shows up — a Trial is amber on the CRM board,
// in a lead's panel and in Reports' charts alike. Every tag family names its colour here (a Tailwind hue); chips take
// the hue's classes, charts take the hue's solid colour. Change a tag's colour here and it changes everywhere.
// The hues themselves are the Theme's colours (globals.css, edited on /kit › สี); amber / emerald / sky / violet / red are warning / success / info / special / danger.

/** the hues tags use — chip classes (light + dark) and the solid colour for chart marks */
export const HUE = {
  gray: { chip: "bg-muted text-muted-foreground", hex: "color-mix(in oklab, var(--color-muted-foreground) 60%, transparent)" },
  slate: { chip: "bg-slate-soft text-slate-ink", hex: "var(--color-slate)" },
  sky: { chip: "bg-info-soft text-info-ink", hex: "var(--color-info)" },
  indigo: { chip: "bg-indigo-soft text-indigo-ink", hex: "var(--color-indigo)" },
  violet: { chip: "bg-special-soft text-special-ink", hex: "var(--color-special)" },
  pink: { chip: "bg-pink-soft text-pink-ink", hex: "var(--color-pink)" },
  rose: { chip: "bg-rose-soft text-rose-ink", hex: "var(--color-rose)" },
  red: { chip: "bg-danger-soft text-danger-ink", hex: "var(--color-danger)" },
  orange: { chip: "bg-orange-soft text-orange-ink", hex: "var(--color-orange)" },
  amber: { chip: "bg-warning-soft text-warning-ink", hex: "var(--color-warning)" },
  lime: { chip: "bg-lime-soft text-lime-ink", hex: "var(--color-lime)" },
  emerald: { chip: "bg-success-soft text-success-ink", hex: "var(--color-success)" },
  teal: { chip: "bg-teal-soft text-teal-ink", hex: "var(--color-teal)" },
} as const
export type Hue = keyof typeof HUE

/** every tag family and the hue of each of its tags */
export const TAG_HUE = {
  /** CRM stage groups (board columns / stage chips) */
  leadStage: { contact: "sky", test: "violet", trial: "amber", closing: "orange", enrolled: "emerald", archived: "gray" },
  /** staff roles */
  role: { super_admin: "slate", director: "pink", area_manager: "indigo", manager: "violet", admin: "teal", teacher: "sky", developer: "gray", driver: "slate" },
  /** a student's status (students list) */
  studentStatus: { active: "emerald", renewal: "amber", inactive: "gray", archived: "red" },
  /** a session by time */
  sessionState: { upcoming: "sky", live: "emerald", ended: "gray", closed: "gray", cancelled: "red" },
  /** a check-in */
  attendance: { present: "emerald", absent: "red", leave: "amber" },
  /** how a student / course moves (Reports) — the student-status hues: studying emerald, waiting to renew amber, on a
   *  long break gray, gone red; new = the students page's "new this month" sky */
  /** an NPS answer's group (0–6 / 7–8 / 9–10) */
  npsGroup: { promoter: "emerald", passive: "amber", detractor: "red" },
  /** whom a company holiday closes (owner 2026-11-09): NockAcademy only · Liclass only · both brands */
  holidayBrand: { na: "sky", li: "violet", both: "indigo" },
  /** a 1–5 satisfaction answer (parent survey) — unsatisfied red → very satisfied emerald */
  satisfaction: { l1: "red", l2: "orange", l3: "amber", l4: "lime", l5: "emerald" },
  /** a bus leg (owner 2026-11-11): none of the system colours red / yellow / green — pickup sky · drop-off violet · both slate; a guardian riding along teal */
  busLeg: { pickup: "sky", dropoff: "violet", both: "slate", adult: "teal" },
  /** what a side panel is about (owner 2026-11-18): Lead · family · student — none of the system colours red / yellow / green */
  entity: { lead: "indigo", family: "teal", student: "slate" },
  /** a student who studies on credit — the course is added, the invoice is still to come (owner 2026-11-19) */
  studentCredit: { credit: "rose" },
  /** Credit Session (CS, owner 2026-12-02): sessions the school owes the student — CC rose, CS violet (the colour alone tells them apart; both are shown as the icon only) */
  sessionCredit: { credit: "violet" },
  /** the course a parent tapped "interested" on in the catalog (owner 2026-11-20) — indigo, the Lead's colour */
  interest: { catalog: "indigo" },
  /** a chat flagged "Follow-up" (owner 2026-11-20) — orange, none of the system colours; drawn as the soft chip (FOLLOW_UP_SOFT) with a filled flag */
  chatFlag: { followUp: "orange" },
  /** someone in the family has a birthday today (owner 2026-11-20) — pink, none of the system colours */
  birthday: { today: "pink" },
  /** what an invoice is about (owner 2026-11-30): the icons in the Billing list — none of the system colours red / yellow / green; credit = the Credit tag's rose */
  invoiceFacet: { period: "indigo", bus: "sky", book: "violet", exam: "teal", discount: "pink", concession: "orange", credit: "rose" },
  studentFlow: { start: "emerald", new: "sky", returning: "violet", active: "emerald", paused: "gray", grace: "amber", future: "indigo", lost: "red" },
} as const satisfies Record<string, Record<string, Hue>>
export type TagFamily = keyof typeof TAG_HUE

const hueOf = <F extends TagFamily>(family: F, key: keyof (typeof TAG_HUE)[F] & string): Hue => (TAG_HUE[family] as Record<string, Hue>)[key] ?? "gray"
/** the Follow-up flag (owner 2026-11-20): the SOFT orange chip — a pale orange fill with a filled flag in the deeper orange; it keeps its colour on hover (the plain button would turn its text dark) */
export const FOLLOW_UP_SOFT = `${HUE.orange.chip} hover:bg-orange-soft hover:text-orange-ink dark:hover:bg-orange-soft dark:hover:text-orange-ink aria-pressed:bg-orange-soft dark:aria-pressed:bg-orange-soft`
/** a tag's chip classes */
/** families whose chips are CLASSIFICATION, not status — grey (owner 2026-11-12, "80% grey" rule). Their hue still colours chart marks (`tagHex`). */
const GREY_CHIP_FAMILIES: readonly TagFamily[] = ["role", "leadStage"]
export const tagChip = <F extends TagFamily>(family: F, key: keyof (typeof TAG_HUE)[F] & string) => {
  if (family === "role" && key === "super_admin") return "bg-foreground text-background"
  return HUE[GREY_CHIP_FAMILIES.includes(family) ? "gray" : hueOf(family, key)].chip
}
/** a tag's TEXT colour only (no background) — for an icon that stands for the tag */
export const tagInk = <F extends TagFamily>(family: F, key: keyof (typeof TAG_HUE)[F] & string) => HUE[hueOf(family, key)].chip.split(" ").filter((c) => c.startsWith("text-") || c.startsWith("dark:text-")).join(" ")
/** a tag's solid colour — for chart marks that stand for that tag */
export const tagHex = <F extends TagFamily>(family: F, key: keyof (typeof TAG_HUE)[F] & string) => HUE[hueOf(family, key)].hex

// ── identity palettes (DS round 16) ─ colours that tell things apart (which van · which bundle · which weekday ·
// whose brand), not status. They live here, next to the tag families, so no page needs a `ds-exception` for them.

/** a solid dot / bar per hue — zone dots, legend swatches */
export const HUE_DOT: Record<Hue, string> = {
  gray: "bg-muted-foreground/60", rose: "bg-rose", orange: "bg-orange", amber: "bg-warning", lime: "bg-lime", emerald: "bg-success", teal: "bg-teal", sky: "bg-info", indigo: "bg-indigo", violet: "bg-special", pink: "bg-pink", slate: "bg-slate", red: "bg-danger",
}

/** "one colour each" cycle for things that have no meaning of their own (vans, sibling invoice bundles) */
const CYCLE: Hue[] = ["sky", "violet", "emerald", "amber", "rose", "teal"]
/** the n-th item's chip classes (wraps around) */
export const cycleChip = (n: number) => HUE[CYCLE[((n % CYCLE.length) + CYCLE.length) % CYCLE.length]].chip
/** a stable colour for an id — the same id is always the same chip */
export const idChip = (id: string) => cycleChip([...id].reduce((a, c) => a + c.charCodeAt(0), 0))

/** how a holiday shows on the calendar, by whom it closes (tags.ts `holidayBrand` hues; slate = one branch only) */
export const HOLIDAY_TONE = {
  na: { text: "text-info-ink", bg: "bg-info-soft", bar: "bg-info", swatch: "bg-info-line" },
  li: { text: "text-special-ink", bg: "bg-special-soft", bar: "bg-special", swatch: "bg-special-line" },
  both: { text: "text-indigo-ink", bg: "bg-indigo-soft", bar: "bg-indigo", swatch: "bg-indigo-line" },
  branch: { text: "text-slate-ink", bg: "bg-slate-soft", bar: "bg-slate", swatch: "bg-indigo-line" },
} as const

/** Thai weekday colours, Sunday first (อา. แดง · จ. เหลือง · อ. ชมพู · พ. เขียว · พฤ. ส้ม · ศ. ฟ้า · ส. ม่วง) — light normally,
 *  strong for today, lighter still once the day has passed (owner 2026-09-30) */
export const WEEKDAY_TONE: { soft: string; strong: string; faded: string }[] = [
  { soft: "bg-danger-soft text-danger-ink", strong: "bg-destructive text-white dark:bg-danger", faded: "bg-[color-mix(in_oklab,var(--danger-soft)_45%,var(--background))] text-danger-ink/60" },
  { soft: "bg-warning-soft text-warning-ink", strong: "bg-warning text-black", faded: "bg-[color-mix(in_oklab,var(--warning-soft)_45%,var(--background))] text-warning-ink/60" },
  { soft: "bg-pink-soft text-pink-ink", strong: "bg-pink-strong text-white", faded: "bg-[color-mix(in_oklab,var(--pink-soft)_45%,var(--background))] text-pink-ink/60" },
  { soft: "bg-success-soft text-success-ink", strong: "bg-success-strong text-white", faded: "bg-[color-mix(in_oklab,var(--success-soft)_45%,var(--background))] text-success-ink/60" },
  { soft: "bg-orange-soft text-orange-ink", strong: "bg-orange text-black", faded: "bg-[color-mix(in_oklab,var(--orange-soft)_45%,var(--background))] text-orange-ink/60" },
  { soft: "bg-info-soft text-info-ink", strong: "bg-info-strong text-white", faded: "bg-[color-mix(in_oklab,var(--info-soft)_45%,var(--background))] text-info-ink/60" },
  { soft: "bg-special-soft text-special-ink", strong: "bg-special-strong text-white", faded: "bg-[color-mix(in_oklab,var(--special-soft)_45%,var(--background))] text-special-ink/60" },
]
