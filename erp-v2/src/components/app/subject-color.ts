// owner 2026-10-19: no store / dictionary import here — parents' pages (LINE) use these colours too and must stay light.
// The staff shell plugs in Settings' picked colours and the name speller (components/app/app-shell.tsx).
let pickedColor: (subject: string) => string | undefined = () => undefined
let spellName: (name: string) => string = (n) => n
export function configureSubjectColors(o: { picked: typeof pickedColor; spell: typeof spellName }) { pickedColor = o.picked; spellName = o.spell }
// One colour per subject so a day can be scanned at a glance.
// Class strings are written out in full so Tailwind can see them.

export interface SubjectColor {
  soft: string // card background + border
  bar: string // left accent / dot
  text: string // title colour on soft background
  strong: string // live card (filled)
  chip: string
}

/** owner 2026-10-12: every subject gets a colour picked in Settings → System (`system.subjectColors`) */
export const SUBJECT_PALETTE: Record<string, SubjectColor & { label: string; swatch: string }> = {
  rose: { label: "แดง", swatch: "bg-rose-500", soft: "bg-rose-50 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/45 dark:border-rose-900/70 dark:hover:bg-rose-950/65", bar: "bg-rose-500", text: "text-rose-900 dark:text-rose-200", strong: "bg-rose-700 border-rose-800 text-white hover:bg-rose-800 hover:text-white", chip: "bg-rose-100 text-rose-800" },
  orange: { label: "ส้ม", swatch: "bg-orange-500", soft: "bg-orange-50 border-orange-200 hover:bg-orange-100 dark:bg-orange-950/45 dark:border-orange-900/70 dark:hover:bg-orange-950/65", bar: "bg-orange-500", text: "text-orange-900 dark:text-orange-200", strong: "bg-orange-700 border-orange-800 text-white hover:bg-orange-800 hover:text-white", chip: "bg-orange-100 text-orange-800" },
  amber: { label: "เหลือง", swatch: "bg-amber-500", soft: "bg-amber-50 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/45 dark:border-amber-900/70 dark:hover:bg-amber-950/65", bar: "bg-amber-500", text: "text-amber-900 dark:text-amber-200", strong: "bg-amber-700 border-amber-800 text-white hover:bg-amber-800 hover:text-white", chip: "bg-amber-100 text-amber-900" },
  lime: { label: "เขียวอ่อน", swatch: "bg-lime-500", soft: "bg-lime-50 border-lime-200 hover:bg-lime-100 dark:bg-lime-950/45 dark:border-lime-900/70 dark:hover:bg-lime-950/65", bar: "bg-lime-500", text: "text-lime-900 dark:text-lime-200", strong: "bg-lime-700 border-lime-800 text-white hover:bg-lime-800 hover:text-white", chip: "bg-lime-100 text-lime-900" },
  emerald: { label: "เขียว", swatch: "bg-emerald-500", soft: "bg-emerald-50 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/45 dark:border-emerald-900/70 dark:hover:bg-emerald-950/65", bar: "bg-emerald-500", text: "text-emerald-900 dark:text-emerald-200", strong: "bg-emerald-700 border-emerald-800 text-white hover:bg-emerald-800 hover:text-white", chip: "bg-emerald-100 text-emerald-800" },
  teal: { label: "เขียวน้ำทะเล", swatch: "bg-teal-500", soft: "bg-teal-50 border-teal-200 hover:bg-teal-100 dark:bg-teal-950/45 dark:border-teal-900/70 dark:hover:bg-teal-950/65", bar: "bg-teal-500", text: "text-teal-900 dark:text-teal-200", strong: "bg-teal-700 border-teal-800 text-white hover:bg-teal-800 hover:text-white", chip: "bg-teal-100 text-teal-800" },
  sky: { label: "ฟ้า", swatch: "bg-sky-500", soft: "bg-sky-50 border-sky-200 hover:bg-sky-100 dark:bg-sky-950/45 dark:border-sky-900/70 dark:hover:bg-sky-950/65", bar: "bg-sky-500", text: "text-sky-900 dark:text-sky-200", strong: "bg-sky-700 border-sky-800 text-white hover:bg-sky-800 hover:text-white", chip: "bg-sky-100 text-sky-800" },
  indigo: { label: "คราม", swatch: "bg-indigo-500", soft: "bg-indigo-50 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/45 dark:border-indigo-900/70 dark:hover:bg-indigo-950/65", bar: "bg-indigo-500", text: "text-indigo-900 dark:text-indigo-200", strong: "bg-indigo-700 border-indigo-800 text-white hover:bg-indigo-800 hover:text-white", chip: "bg-indigo-100 text-indigo-800" },
  violet: { label: "ม่วง", swatch: "bg-violet-500", soft: "bg-violet-50 border-violet-200 hover:bg-violet-100 dark:bg-violet-950/45 dark:border-violet-900/70 dark:hover:bg-violet-950/65", bar: "bg-violet-500", text: "text-violet-900 dark:text-violet-200", strong: "bg-violet-700 border-violet-800 text-white hover:bg-violet-800 hover:text-white", chip: "bg-violet-100 text-violet-800" },
  pink: { label: "ชมพู", swatch: "bg-pink-500", soft: "bg-pink-50 border-pink-200 hover:bg-pink-100 dark:bg-pink-950/45 dark:border-pink-900/70 dark:hover:bg-pink-950/65", bar: "bg-pink-500", text: "text-pink-900 dark:text-pink-200", strong: "bg-pink-700 border-pink-800 text-white hover:bg-pink-800 hover:text-white", chip: "bg-pink-100 text-pink-800" },
  slate: { label: "เทา", swatch: "bg-slate-500", soft: "bg-slate-50 border-slate-200 hover:bg-slate-100 dark:bg-slate-950/45 dark:border-slate-900/70 dark:hover:bg-slate-950/65", bar: "bg-slate-500", text: "text-slate-900 dark:text-slate-200", strong: "bg-slate-700 border-slate-800 text-white hover:bg-slate-800 hover:text-white", chip: "bg-slate-100 text-slate-800" },
}
const KEYS = Object.keys(SUBJECT_PALETTE)
const FIXED: Record<string, string> = { คณิต: "rose", อังกฤษ: "sky", วิทย์: "emerald", ไทย: "amber", สังคม: "violet" }

/** the colour key for a subject: the one picked in Settings, else a fixed / hashed default */
export function subjectColorKey(subject: string): string {
  const picked = pickedColor(subject)
  if (picked && picked in SUBJECT_PALETTE) return picked
  if (subject in FIXED) return FIXED[subject]
  let h = 0
  for (const ch of subject) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return KEYS[h % KEYS.length]
}

export function subjectColor(subject: string): SubjectColor {
  return SUBJECT_PALETTE[subjectColorKey(subject)]
}

/** the subject's solid colour for chart marks (owner 2026-10-21: a subject is the same colour in Reports as on the calendar) */
const SUBJECT_HEX: Record<string, string> = { rose: "#f43f5e", orange: "#f97316", amber: "#f59e0b", lime: "#84cc16", emerald: "#10b981", teal: "#14b8a6", sky: "#0ea5e9", indigo: "#6366f1", violet: "#8b5cf6", pink: "#ec4899", slate: "#64748b" }
export const subjectHex = (subject: string) => SUBJECT_HEX[subjectColorKey(subject)] ?? "#64748b"

/** Grade chip colour by school level */
export function gradeTone(grade: string) {
  void grade
  // grey for everyone (owner 2026-11-12, 80% grey rule): the text already says the level — subject colour lives only in the calendar
  return "bg-muted text-muted-foreground"
}

/** First visible letter of a Thai/English name (skips "ครู" and leading vowels เ แ โ ใ ไ) */
export function initial(name: string) {
  // English / Japanese UI: the first letter of the romanized name (owner 2026-10-07)
  const n = spellName(name.replace(/^ครู/, "")).trim()
  return /^[เแโใไ]/.test(n) ? n.slice(1, 2) : n.slice(0, 1)
}

/** grey for everyone (owner 2026-11-12) — `key` kept so callers don't change */
export function avatarTone(key?: string) {
  void key
  return "bg-muted text-muted-foreground"
}
