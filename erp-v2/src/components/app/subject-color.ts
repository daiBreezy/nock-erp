// owner 2026-10-19: no store / dictionary import here — parents' pages (LINE) use these colours too and must stay light.
// The staff shell plugs in Settings' picked colours and the name speller (components/app/app-shell.tsx).
let pickedColor: (subject: string) => string | undefined = () => undefined
let spellName: (name: string) => string = (n) => n
export function configureSubjectColors(o: { picked: typeof pickedColor; spell: typeof spellName }) { pickedColor = o.picked; spellName = o.spell }
// One colour per subject so a day can be scanned at a glance.
// Class strings are written out in full so Tailwind can see them.
// The colours are the Theme's (globals.css, edited on /kit › สี). A key keeps its old name because Settings saves it: amber = warning, emerald = success, sky = info, violet = special.

export interface SubjectColor {
  soft: string // card background + border
  bar: string // left accent / dot
  text: string // title colour on soft background
  strong: string // live card (filled)
  chip: string
}

/** owner 2026-10-12: every subject gets a colour picked in Settings → System (`system.subjectColors`) */
export const SUBJECT_PALETTE: Record<string, SubjectColor & { label: string; swatch: string }> = {
  rose: { label: "แดง", swatch: "bg-rose", soft: "bg-rose-soft border-rose-line hover:bg-rose-line", bar: "bg-rose", text: "text-rose-ink", strong: "bg-rose-strong border-rose-strong text-white hover:bg-rose-strong/90 hover:text-white", chip: "bg-rose-soft text-rose-ink" },
  orange: { label: "ส้ม", swatch: "bg-orange", soft: "bg-orange-soft border-orange-line hover:bg-orange-line", bar: "bg-orange", text: "text-orange-ink", strong: "bg-orange-strong border-orange-strong text-white hover:bg-orange-strong/90 hover:text-white", chip: "bg-orange-soft text-orange-ink" },
  amber: { label: "เหลือง", swatch: "bg-warning", soft: "bg-warning-soft border-warning-line hover:bg-warning-line", bar: "bg-warning", text: "text-warning-ink", strong: "bg-warning-strong border-warning-strong text-white hover:bg-warning-strong/90 hover:text-white", chip: "bg-warning-soft text-warning-ink" },
  lime: { label: "เขียวอ่อน", swatch: "bg-lime", soft: "bg-lime-soft border-lime-line hover:bg-lime-line", bar: "bg-lime", text: "text-lime-ink", strong: "bg-lime-strong border-lime-strong text-white hover:bg-lime-strong/90 hover:text-white", chip: "bg-lime-soft text-lime-ink" },
  emerald: { label: "เขียว", swatch: "bg-success", soft: "bg-success-soft border-success-line hover:bg-success-line", bar: "bg-success", text: "text-success-ink", strong: "bg-success-strong border-success-strong text-white hover:bg-success-strong/90 hover:text-white", chip: "bg-success-soft text-success-ink" },
  teal: { label: "เขียวน้ำทะเล", swatch: "bg-teal", soft: "bg-teal-soft border-teal-line hover:bg-teal-line", bar: "bg-teal", text: "text-teal-ink", strong: "bg-teal-strong border-teal-strong text-white hover:bg-teal-strong/90 hover:text-white", chip: "bg-teal-soft text-teal-ink" },
  sky: { label: "ฟ้า", swatch: "bg-info", soft: "bg-info-soft border-info-line hover:bg-info-line", bar: "bg-info", text: "text-info-ink", strong: "bg-info-strong border-info-strong text-white hover:bg-info-strong/90 hover:text-white", chip: "bg-info-soft text-info-ink" },
  indigo: { label: "คราม", swatch: "bg-indigo", soft: "bg-indigo-soft border-indigo-line hover:bg-indigo-line", bar: "bg-indigo", text: "text-indigo-ink", strong: "bg-indigo-strong border-indigo-strong text-white hover:bg-indigo-strong/90 hover:text-white", chip: "bg-indigo-soft text-indigo-ink" },
  violet: { label: "ม่วง", swatch: "bg-special", soft: "bg-special-soft border-special-line hover:bg-special-line", bar: "bg-special", text: "text-special-ink", strong: "bg-special-strong border-special-strong text-white hover:bg-special-strong/90 hover:text-white", chip: "bg-special-soft text-special-ink" },
  pink: { label: "ชมพู", swatch: "bg-pink", soft: "bg-pink-soft border-pink-line hover:bg-pink-line", bar: "bg-pink", text: "text-pink-ink", strong: "bg-pink-strong border-pink-strong text-white hover:bg-pink-strong/90 hover:text-white", chip: "bg-pink-soft text-pink-ink" },
  slate: { label: "เทา", swatch: "bg-slate", soft: "bg-slate-soft border-slate-line hover:bg-slate-line", bar: "bg-slate", text: "text-slate-ink", strong: "bg-slate-strong border-slate-strong text-white hover:bg-slate-strong/90 hover:text-white", chip: "bg-slate-soft text-slate-ink" },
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
const SUBJECT_SOLID: Record<string, string> = { rose: "var(--color-rose)", orange: "var(--color-orange)", amber: "var(--color-warning)", lime: "var(--color-lime)", emerald: "var(--color-success)", teal: "var(--color-teal)", sky: "var(--color-info)", indigo: "var(--color-indigo)", violet: "var(--color-special)", pink: "var(--color-pink)", slate: "var(--color-slate)" }
export const subjectHex = (subject: string) => SUBJECT_SOLID[subjectColorKey(subject)] ?? "var(--color-slate)"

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
