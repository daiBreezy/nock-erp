// THE list of what the Design System holds (owner 2026-12-24): what each token / component is for and when to use it.
// One list, two readers: /kit (the page Dai manages it on) and scripts/design-export.mjs (the Claude Artifact copy).
// Values never live here — colours, radius and shadow come from app/globals.css, text, button and list-row sizes too.
// A new shared component = one entry here + one demo in components/kit/demos.tsx (design.test.ts fails until both exist).

export interface ColourInfo { name: string; label: string; use: string; /** the text that sits on it — /kit checks it can be read */ text?: string; /** or: the surface this text sits on */ on?: string; /** icons, dots and charts: must stand out from the page (3:1) */ mark?: boolean }
export interface ColourGroup { id: string; title: string; hint: string; tokens: ColourInfo[] }

/** the colours that only tell subjects and tags apart */
const HUE_LABELS = [["rose", "Rose"], ["orange", "Orange"], ["lime", "Lime"], ["teal", "Teal"], ["indigo", "Indigo"], ["pink", "Pink"], ["slate", "Slate"]] as const
const extra = (name: string, label: string): ColourInfo[] => [
  { name: `${name}-strong`, label: `${label} Strong`, use: "การ์ดคาบที่กำลังเรียน ตัวหนังสือขาว" },
  { name: `${name}-line`, label: `${label} Outline`, use: "ขอบการ์ดวิชา" },
]

/** labels are Material Design 3's names (owner 2026-12-24: the ones Dai knows from Figma); `name` stays the code's own (shadcn) name */
export const COLOUR_GROUPS: ColourGroup[] = [
  { id: "brand", title: "Primary", hint: "สิ่งที่กดได้หรือเลือกอยู่เท่านั้น ห้ามทาพื้นใหญ่", tokens: [
    { name: "primary", label: "Primary", use: "ปุ่มหลัก แท็บที่เลือก ลิงก์", text: "primary-foreground" },
    { name: "primary-foreground", label: "On Primary", use: "ข้อความและไอคอนบนปุ่มหลัก", on: "primary" },
    { name: "primary-soft", label: "Primary Container", use: "พื้นอ่อนของสิ่งที่เลือกอยู่หรือเด่นรองจากปุ่มหลัก", text: "primary-ink" },
    { name: "primary-ink", label: "On Primary Container", use: "ข้อความและไอคอนบน Primary Container", on: "primary-soft" },
  ] },
  { id: "secondary", title: "Secondary", hint: "สีรองของสีหลัก: ตัวเลือกที่กดเปิด/ปิด และปุ่มรอง", tokens: [
    { name: "secondary-solid", label: "Secondary", use: "ตัวเลือกที่เปิดอยู่", text: "secondary-solid-foreground" },
    { name: "secondary-solid-foreground", label: "On Secondary", use: "ข้อความบน Secondary", on: "secondary-solid" },
    { name: "secondary", label: "Secondary Container", use: "พื้นปุ่ม secondary และตัวเลือกที่ปิดอยู่", text: "secondary-foreground" },
    { name: "secondary-foreground", label: "On Secondary Container", use: "ข้อความบนปุ่ม secondary", on: "secondary" },
  ] },
  { id: "tertiary", title: "Tertiary", hint: "สีข้างเคียง ไว้เน้นบางจุดให้ต่างจากสีหลัก", tokens: [
    { name: "tertiary", label: "Tertiary", use: "จุดเน้นที่ไม่ใช่สีหลัก", text: "tertiary-foreground" },
    { name: "tertiary-foreground", label: "On Tertiary", use: "ข้อความบน Tertiary", on: "tertiary" },
    { name: "tertiary-soft", label: "Tertiary Container", use: "พื้นอ่อนของจุดเน้น", text: "tertiary-ink" },
    { name: "tertiary-ink", label: "On Tertiary Container", use: "ข้อความบน Tertiary Container", on: "tertiary-soft" },
  ] },
  { id: "surface", title: "Surface", hint: "ราว 80% ของจอเป็นกลุ่มนี้", tokens: [
    { name: "background", label: "Surface", use: "พื้นหลังของทุกหน้า", text: "foreground" },
    { name: "sidebar", label: "Surface Container Low", use: "แถบเมนูหลัก", text: "foreground" },
    { name: "card", label: "Surface Container", use: "พื้นการ์ดและตาราง", text: "foreground" },
    { name: "popover", label: "Surface Container High", use: "Popup เมนู และแผงข้าง", text: "foreground" },
    { name: "muted", label: "Surface Container Highest", use: "พื้นรอง ป้ายเทา ราง Segmented", text: "muted-foreground" },
    { name: "foreground", label: "On Surface", use: "ข้อความทั่วไปทั้งแอป", on: "background" },
    { name: "muted-foreground", label: "On Surface Variant", use: "คำอธิบาย ชื่อฟิลด์ เวลา", on: "background" },
    { name: "ring", label: "Outline", use: "ขอบของช่องที่กำลังพิมพ์ เป็นเทาเสมอ" },
    { name: "border", label: "Outline Variant", use: "เส้นคั่นและขอบ" },
  ] },
  { id: "status", title: "Error และ Extended", hint: "มีความหมายตายตัว ไม่เปลี่ยนตามแบรนด์", tokens: [
    { name: "danger", label: "Error", use: "จุด กราฟ ไอคอน: ขาด ด่วน", mark: true },
    { name: "danger-soft", label: "Error Container", use: "พื้นป้ายแดง", text: "danger-ink" },
    { name: "danger-ink", label: "On Error Container", use: "ข้อความบนพื้นแดงจาง", on: "danger-soft" },
    { name: "destructive", label: "Error (Delete)", use: "ปุ่มลบ และช่องที่กรอกผิด" },
    { name: "success", label: "Success", use: "จุด กราฟ ไอคอน: สำเร็จ มาเรียน", mark: true },
    { name: "success-soft", label: "Success Container", use: "พื้นป้ายเขียว", text: "success-ink" },
    { name: "success-ink", label: "On Success Container", use: "ข้อความบนพื้นเขียวจาง", on: "success-soft" }, ...extra("success", "Success"),
    { name: "warning", label: "Warning", use: "จุด กราฟ ไอคอน: รอ ต้องตาม (ใช้คู่กับตัวหนังสือเสมอ)" },
    { name: "warning-soft", label: "Warning Container", use: "พื้นป้ายเหลือง", text: "warning-ink" },
    { name: "warning-ink", label: "On Warning Container", use: "ข้อความบนพื้นเหลืองจาง", on: "warning-soft" }, ...extra("warning", "Warning"),
    { name: "info", label: "Info", use: "จุด กราฟ ไอคอน: ใหม่ ยังไม่ถึง และ AI", mark: true },
    { name: "info-soft", label: "Info Container", use: "พื้นป้ายฟ้า", text: "info-ink" },
    { name: "info-ink", label: "On Info Container", use: "ข้อความบนพื้นฟ้าจาง", on: "info-soft" }, ...extra("info", "Info"),
    { name: "special", label: "Special", use: "เครดิต ส่วนลด โน้ต (ไม่ใช่สถานะ)", mark: true },
    { name: "special-soft", label: "Special Container", use: "พื้นป้ายม่วง", text: "special-ink" },
    { name: "special-ink", label: "On Special Container", use: "ข้อความบนพื้นม่วงจาง", on: "special-soft" }, ...extra("special", "Special"),
  ] },
  { id: "hues", title: "วิชาและแท็ก", hint: "ใช้แยกประเภท ไม่ใช่บอกสถานะ", tokens: HUE_LABELS.flatMap(([name, label]) => [
    { name, label, use: "จุด แถบข้าง และกราฟ", mark: name !== "lime" },
    { name: `${name}-soft`, label: `${label} Container`, use: "พื้นแท็กและการ์ดวิชา", text: `${name}-ink` },
    { name: `${name}-ink`, label: `On ${label} Container`, use: "ข้อความบนพื้นแท็กและการ์ดวิชา", on: `${name}-soft` },
    ...extra(name, label),
  ]) },
  { id: "custom", title: "ของ ERP เอง", hint: "ไม่มีใน MD3", tokens: [
    { name: "brand", label: "Brand", use: "จุดโลโก้และชิปธุรกิจ ห้ามวางตัวหนังสือทับ" },
    { name: "today-soft", label: "Today", use: "คอลัมน์วันนี้ในปฏิทิน", text: "foreground" },
  ] },
]
/** names in the code that share another colour: what MD3 would call them */
const ALSO: Record<string, string> = {
  accent: "Secondary Container", "accent-foreground": "On Secondary Container", input: "Outline Variant",
  "card-foreground": "On Surface", "popover-foreground": "On Surface", "sidebar-foreground": "On Surface", "sidebar-border": "Outline Variant",
  "sidebar-accent": "Sidebar Selected", "sidebar-accent-foreground": "On Sidebar Selected",
}
/** a token's MD3 name; one without keeps its own */
export const colourName = (token: string) => EDITABLE_COLOURS.find((c) => c.name === token)?.label ?? ALSO[token] ?? token

/** the colour board of /kit, laid out like MD3's own scheme table: a filled colour, what sits on it, its container, what sits on that */
export const SCHEME: { id: string; cells: string[] }[][] = [
  [{ id: "primary", cells: ["primary", "primary-foreground", "primary-soft", "primary-ink"] }, { id: "secondary", cells: ["secondary-solid", "secondary-solid-foreground", "secondary", "secondary-foreground"] }, { id: "tertiary", cells: ["tertiary", "tertiary-foreground", "tertiary-soft", "tertiary-ink"] }, { id: "error", cells: ["danger", "destructive", "danger-soft", "danger-ink"] }],
  [{ id: "success", cells: ["success", "success-soft", "success-ink", "success-strong", "success-line"] }, { id: "warning", cells: ["warning", "warning-soft", "warning-ink", "warning-strong", "warning-line"] }, { id: "info", cells: ["info", "info-soft", "info-ink", "info-strong", "info-line"] }, { id: "special", cells: ["special", "special-soft", "special-ink", "special-strong", "special-line"] }],
  ...[HUE_LABELS.slice(0, 4), HUE_LABELS.slice(4)].map((row) => row.map(([id]) => ({ id, cells: [id, `${id}-soft`, `${id}-ink`, `${id}-strong`, `${id}-line`] }))),
]
export const SCHEME_ROWS: string[][] = [
  ["background", "sidebar", "card"], ["popover", "muted"], ["foreground", "muted-foreground"], ["ring", "border"],
]
export const SCHEME_CUSTOM: string[][] = [["brand", "today-soft"]]

/** each colour and what it is read against: 4.5 for text, 3 for marks */
export const COLOUR_PAIRS = COLOUR_GROUPS.flatMap((g) => g.tokens).flatMap((t) => { const against = t.text ?? t.on ?? (t.mark ? "background" : null); return against ? [{ name: t.name, against, min: t.mark ? 3 : 4.5 }] : [] })
export const EDITABLE_COLOURS = COLOUR_GROUPS.flatMap((g) => g.tokens)

/** what a part can be given on /kit: every colour */
export const PICK_GROUPS: ColourGroup[] = COLOUR_GROUPS
/** the colours whose name, code name, value or use holds every word typed; spaces and dashes count the same */
export function searchColours(q: string, hexOf: (name: string) => string): ColourGroup[] {
  const plain = (s: string) => s.toLowerCase().replace(/[-_\s]+/g, " ").trim(), words = plain(q).split(" ").filter(Boolean)
  return PICK_GROUPS.map((g) => ({ ...g, tokens: g.tokens.filter((t) => { const all = plain(`${t.label} ${t.name} ${hexOf(t.name)} ${t.use}`); return words.every((w) => all.includes(w)) }) })).filter((g) => g.tokens.length)
}

/** in globals.css but not on the colour page, and why */
export const HIDDEN_TOKENS: Record<string, string> = {
  "card-foreground": "ตาม foreground", "popover-foreground": "ตาม foreground", "sidebar-foreground": "ตาม foreground",
  accent: "ตาม muted", "accent-foreground": "ตาม secondary-foreground", input: "ตาม border",
  "sidebar-primary": "ตาม primary", "sidebar-primary-foreground": "ตาม primary-foreground", "sidebar-ring": "ตาม ring", "sidebar-border": "ตาม border",
  "sidebar-accent": "คำนวณจาก primary", "sidebar-accent-foreground": "คำนวณจาก primary",
  "chart-1": "เทาสำรองของ shadcn", "chart-2": "เทาสำรองของ shadcn", "chart-3": "เทาสำรองของ shadcn", "chart-4": "เทาสำรองของ shadcn", "chart-5": "เทาสำรองของ shadcn",
  radius: "อยู่หน้ามุมโค้ง", "shadow-color": "อยู่หน้าเงา",
  "icon-area": "0 = สูงเท่าบรรทัด", "search-icon-area": "0 = สูงเท่าบรรทัด", "select-icon-area-xs": "0 = สูงเท่าบรรทัด", "select-icon-area-s": "0 = สูงเท่าบรรทัด", "select-icon-area-m": "0 = สูงเท่าบรรทัด",
}

/** sizes that can be changed on /kit (px there, rem in globals.css): text steps and the Button */
export interface SizeInfo { name: string; label: string; min: number; max: number; /** a number, not a length */ weight?: true }
export const TYPE_STEPS: { step: string; use: string }[] = [
  { step: "2xl", use: "ตัวเลข KPI" }, { step: "xl", use: "ชื่อหน้า" }, { step: "lg", use: "ชื่อคนที่เด่นสุด หัวแผงและ Popup" }, { step: "base", use: "หัวกลุ่ม และปุ่ม m" },
  { step: "sm", use: "ข้อความหลัก ปุ่ม แท็บ ชื่อฟิลด์" }, { step: "xs", use: "ข้อความรอง ป้าย" }, { step: "2xs", use: "เล็กที่สุดที่อนุญาต" },
]
export const BUTTON_SIZES = ["xs", "s", "m"] as const
export const ROW_SIZES = ["xs", "s", "m", "media", "media-xs", "media-m"] as const
export const SIZE_TOKENS: SizeInfo[] = [
  ...ROW_SIZES.map((z) => ({ name: `row-h-${z}`, label: `List row ${z} · Height`, min: 24, max: 72 })),
  ...ROW_SIZES.flatMap((z) => [
    { name: `row-pl-${z}`, label: `List row ${z} · Padding left`, min: 0, max: 40 }, { name: `row-pr-${z}`, label: `List row ${z} · Padding right`, min: 0, max: 40 },
    { name: `row-lead-${z}`, label: `List row ${z} · Icon to text`, min: 0, max: 40 }, { name: `row-trail-${z}`, label: `List row ${z} · Text to end`, min: 0, max: 40 },
  ]),
  ...(["xs", "s", "m"] as const).flatMap((z) => [{ name: `button-icon-h-${z}`, label: `Button icon-${z} · Height`, min: 24, max: 72 }, { name: `button-icon-glyph-${z}`, label: `Button icon-${z} · Icon`, min: 12, max: 32 }]),
  { name: "button-icon-area-icon-xs", label: "Button icon-xs · Icon Area", min: 16, max: 24 },
  { name: "button-icon-area-icon-s", label: "Button icon-s · Icon Area", min: 16, max: 24 },
  { name: "button-icon-area-icon-m", label: "Button icon-m · Icon Area", min: 16, max: 24 },
  { name: "button-icon-tap-xs", label: "ปุ่มไอคอน xs · Tap area", min: 24, max: 48 },
  { name: "check-tap-xs", label: "Checkbox / Radio xs · Tap area", min: 24, max: 48 }, { name: "check-tap-s", label: "Checkbox / Radio s · Tap area", min: 32, max: 56 },
  { name: "switch-tap-xs", label: "Switch xs · Tap area", min: 24, max: 48 }, { name: "switch-tap-s", label: "Switch s · Tap area", min: 32, max: 56 },
  { name: "button-icon-tap-s", label: "ปุ่มไอคอน s · Tap area", min: 40, max: 56 },
  ...(["xs", "s", "m"] as const).map((z) => ({ name: `select-h-${z}`, label: `ช่องเลือก ${z} · Height`, min: 24, max: 72 })),
  ...(["xs", "s", "m"] as const).flatMap((z) => [{ name: `select-icon-${z}`, label: `ช่องเลือก ${z} · Icon`, min: 12, max: 32 }]),
  { name: "input-h", label: "ช่องกรอก · Height", min: 24, max: 72 },
  { name: "search-h", label: "ช่องค้นหา · Height", min: 24, max: 72 },
  { name: "field-icon", label: "ช่องค้นหา · Icon (หน้า-หลัง)", min: 12, max: 24 },
  { name: "row-icon", label: "List row · Icon", min: 12, max: 28 }, { name: "row-switch-pr", label: "List row · หลัง Switch", min: 0, max: 40 }, { name: "row-picture", label: "List row media · Picture", min: 24, max: 56 }, { name: "row-picture-xs", label: "List row media xs · Picture", min: 16, max: 48 }, { name: "row-picture-m", label: "List row media m · Picture", min: 32, max: 72 },
  { name: "row-h-nav", label: "List row nav · Height", min: 32, max: 56 }, { name: "row-h-nav-m", label: "List row nav m · Height", min: 40, max: 72 }, { name: "row-px-nav", label: "List row nav · Padding", min: 0, max: 32 }, { name: "row-lead-nav", label: "List row nav · Icon to text", min: 0, max: 24 }, { name: "row-area-nav", label: "List row nav · Icon Area", min: 16, max: 32 },
  ...TYPE_STEPS.flatMap(({ step }) => [{ name: `type-${step}`, label: `Text ${step} · Size`, min: 11, max: 40 }, { name: `type-${step}-line`, label: `Text ${step} · Line height`, min: 12, max: 56 }]),
  ...BUTTON_SIZES.flatMap((z) => [{ name: `button-h-${z}`, label: `Button ${z} · Height`, min: 24, max: 72 }, { name: `button-pl-${z}`, label: `Button ${z} · Padding left`, min: 0, max: 40 }, { name: `button-pr-${z}`, label: `Button ${z} · Padding right`, min: 0, max: 40 }]),
  ...BUTTON_SIZES.flatMap((z) => [{ name: `select-pl-${z}`, label: `Select ${z} · Padding left`, min: 0, max: 40 }, { name: `select-pr-${z}`, label: `Select ${z} · Padding right`, min: 0, max: 40 }]),
  ...(["xs", "s", "m"] as const).flatMap((z) => [{ name: `button-pl-icon-${z}`, label: `Button ${z} · Padding left (icon)`, min: 0, max: 40 }, { name: `button-pr-icon-${z}`, label: `Button ${z} · Padding right (icon)`, min: 0, max: 40 }]),
  { name: "button-icon", label: "Button · Icon", min: 12, max: 32 },
  ...(["xs", "s", "m"] as const).map((z) => ({ name: `button-icon-${z}`, label: `Button ${z} · Icon`, min: 12, max: 32 })),
  { name: "button-radius", label: "Button · Corner", min: 0, max: 1000 },
  { name: "button-icon-radius", label: "Button icon · Corner", min: 0, max: 1000 },
  { name: "button-weight", label: "Button · Weight", min: 400, max: 700, weight: true },
]
export const isSizeValue = (name: string, v: string) => {
  const t = SIZE_TOKENS.find((x) => x.name === name)
  if (!t || !(t.weight ? /^[4-7]00$/ : /^\d{1,2}(\.\d{1,4})?rem$/).test(v)) return false
  const n = parseFloat(v) * (t.weight ? 1 : 16)
  return n >= t.min && n <= t.max
}

/** icons on /kit: the source (two names, one shown and one not) and Material Symbols' four axes */
export const ICON_FONTS = ["Outlined", "Rounded", "Sharp"] as const
export const ICON_AXES = [
  { name: "icon-weight", label: "Weight", min: 100, max: 700, step: 100, base: 400 },
  { name: "icon-grade", label: "Grade", min: -25, max: 200, step: 25, base: 0 },
  { name: "icon-optical", label: "Optical Size", min: 20, max: 48, step: 4, base: 24 },
]
export const ICON_TOKENS = ["icon-lucide", "icon-material", "icon-font", "icon-fill", ...ICON_AXES.map((a) => a.name)]
export const iconFont = (style: string) => `"Material Symbols ${style}"`
export const isIconValue = (name: string, v: string) => {
  const axis = ICON_AXES.find((a) => a.name === name)
  if (axis) return /^-?\d{1,3}$/.test(v) && Number(v) >= axis.min && Number(v) <= axis.max
  if (name === "icon-font") return ICON_FONTS.some((f) => iconFont(f) === v)
  return name === "icon-fill" ? v === "0" || v === "1" : ICON_TOKENS.includes(name) && (v === "inline" || v === "none")
}

export const TYPE_SCALE = [
  { name: "kpi-value", cls: "text-2xl font-semibold", step: "2xl", weight: 600, use: "ตัวเลข KPI", sample: "1,248" },
  { name: "page-title", cls: "text-xl font-semibold", step: "xl", weight: 600, use: "ชื่อหน้า หนึ่งต่อหน้า", sample: "นักเรียนทั้งหมด" },
  { name: "person-name", cls: "text-lg font-semibold", step: "lg", weight: 600, use: "ชื่อคนที่เด่นสุดในแผง", sample: "ด.ช. ภูมิ ใจดี" },
  { name: "section-title", cls: "text-base font-semibold", step: "base", weight: 600, use: "หัวกลุ่ม ชื่อคอร์ส", sample: "คณิต ป.4 เสาร์เช้า" },
  { name: "body", cls: "text-sm", step: "sm", weight: 400, use: "ข้อความหลักของทั้งระบบ", sample: "เรียนวันเสาร์ 09:00–10:30 ห้อง A2" },
  { name: "label", cls: "text-sm font-medium", step: "sm", weight: 500, use: "ปุ่ม แท็บ ชื่อฟิลด์", sample: "บันทึก" },
  { name: "small", cls: "text-xs", step: "xs", weight: 400, use: "ข้อความรอง ป้าย", sample: "อัปเดต 24 ธ.ค. 2569" },
  { name: "micro", cls: "text-2xs", step: "2xs", weight: 400, use: "เล็กที่สุดที่อนุญาต", sample: "ใหม่" },
] as const

export const RADIUS_INFO = [
  { name: "radius-lg", cls: "rounded-lg", use: "รูปคอร์ส กล่องเล็ก" },
  { name: "radius-2xl", cls: "rounded-2xl", use: "กล่องย่อยในการ์ด กล่องว่าง" },
  { name: "radius-3xl", cls: "rounded-3xl", use: "ช่องกรอก เมนู" },
  { name: "radius-card-sm", cls: "rounded-card-sm", use: "การ์ดเตี้ย เช่น KPI" },
  { name: "radius-card", cls: "rounded-card", use: "การ์ดมาตรฐาน" },
  { name: "radius-5xl", cls: "rounded-5xl", use: "การ์ดใหญ่ (ใหม่)" },
  { name: "radius-6xl", cls: "rounded-6xl", use: "การ์ดใหญ่ (ใหม่)" },
  { name: "radius-7xl", cls: "rounded-7xl", use: "การ์ดใหญ่ (ใหม่)" },
  { name: "radius-dialog", cls: "rounded-dialog", use: "Popup กลางจอ" },
] as const
export const SHADOW_INFO = [
  { name: "shadow-sm", cls: "shadow-sm", use: "การ์ด" },
  { name: "shadow-md", cls: "shadow-md", use: "ปุ่มลอย" },
  { name: "shadow-lg", cls: "shadow-lg", use: "เมนูและ Popover" },
  { name: "shadow-xl", cls: "shadow-xl", use: "Popup และแผง" },
] as const
export const SPACING_INFO = [
  { name: "space-1", px: 4, use: "ไอคอนกับข้อความในป้าย" },
  { name: "space-2", px: 8, use: "ระหว่างปุ่ม ระหว่างตัวกรอง" },
  { name: "space-3", px: 12, use: "ขอบในการ์ดเล็ก ระหว่าง KPI" },
  { name: "space-4", px: 16, use: "ระหว่างบล็อกในหน้า ขอบจอมือถือ" },
  { name: "space-6", px: 24, use: "ระหว่างกลุ่มใหญ่" },
] as const

/** an icon you can press is never bare (owner 2026-12-24): icon → ghost area (the button body) → tap area. Read by /kit and the Artifact's README. */
/** how big an icon should be, by what it is for (owner 2026-12-24, first draft: the app is not moved onto it yet) */
export const ICON_SIZES = [
  { px: 12, cls: "size-3", name: "เล็กมาก", use: "ในป้าย และข้างข้อความ 11–12px", press: null },
  { px: 16, cls: "size-4", name: "เล็ก", use: "ในเมนู ช่องกรอก ชิป หัวตาราง และข้างข้อความ 14px", press: "Ghost Area 24 (icon-xs)" },
  { px: 20, cls: "size-5", name: "มาตรฐาน", use: "ในปุ่มทุกแบบ และปุ่มไอคอนล้วน", press: "Ghost Area 40 (icon-s)" },
  { px: 24, cls: "size-6", name: "เด่น", use: "วงกลมหมุนตอนหน้าของผู้ปกครองหรือคนขับกำลังโหลด และรูปแทนในช่องที่ยังว่าง เช่น QR", press: null },
  { px: 40, cls: "size-10", name: "ภาพประกอบ", use: "หน้าเต็มจอของผู้ปกครองใน LINE เช่น ลิงก์ใช้ไม่ได้ หรือส่งฟอร์มแล้ว ไม่ใช้ในหน้าของทีมงาน", press: null },
]
export const ICON_RULES = {
  use: [
    "ไอคอนที่กดได้ใช้ Button size icon-s ทุกครั้ง จะได้ Ghost Area และพื้นที่กดมาครบ",
    "ที่แคบ เช่น ในชิป ในช่องกรอก หรือหัวตาราง ใช้ icon-xs: ไอคอน 16 Ghost Area 24",
    "Ghost Area โปร่งใสตอนปกติ และขึ้นพื้นเทาตอนชี้หรือตอนเมนูของปุ่มเปิดอยู่",
    "ไอคอนอยู่กลาง Ghost Area เสมอ และทุกปุ่มมี aria-label บอกว่ากดแล้วเกิดอะไร",
    "ไอคอนที่แค่ประกอบข้อความและกดไม่ได้ ไม่ต้องมี Ghost Area",
  ],
  avoid: [
    "ใส่ onClick ที่ตัวไอคอนโดยตรง",
    "ย่อ Ghost Area หรือไอคอนเองในหน้า",
  ],
}

export interface ComponentInfo {
  /** also the name in the code and in the Artifact */
  id: string
  /** one line: what it is */
  what: string
  use: string[]
  avoid: string[]
  file: string
  /** other files its look is written in */
  also?: string[]
  /** the tag(s) to look for when counting where it is used (default: id) */
  tags?: string[]
  /** a rule book in erp-v2/ that travels with the Artifact copy */
  doc?: string
  tall?: boolean
}
export interface ComponentGroup { id: string; title: string; items: ComponentInfo[] }

const APP = "components/app/", UI = "components/ui/"
export const COMPONENT_GROUPS: ComponentGroup[] = [
  { id: "actions", title: "ปุ่มและคำสั่ง", items: [
    { id: "Button", what: "ปุ่มทุกปุ่มของระบบ", tall: true, file: UI + "button.tsx",
      use: ["default = สิ่งหลักของพื้นที่นั้น หนึ่งปุ่มต่อพื้นที่", "outline / secondary = ทำรองลงมา หรือยกเลิก", "ghost = ปุ่มเบาในแถวและแถบเครื่องมือ", "destructive = ลบ หรือ Archive", "toggle = ตัวเลือกที่กดเปิด/ปิดได้ เช่น ตัวกรอง", "option = การ์ดให้เลือกหนึ่งอย่าง"],
      avoid: ["ปุ่ม default สองปุ่มติดกัน", "ปุ่มไอคอนที่ไม่มี aria-label"] },
    { id: "DropdownMenu", what: "เมนูคำสั่งจากปุ่ม ⋯ หรือปุ่มที่มีลูกศร", tall: true, file: UI + "dropdown-menu.tsx", also: [APP + "list-row.tsx"],
      use: ["คำสั่งรองของรายการ เช่น แก้ไข ย้าย", "คำสั่งลบอยู่ล่างสุดเสมอ", "ปุ่มที่กดเปิดมี xs, s, m เท่ากับ NativeSelect"],
      avoid: ["ใช้เลือกค่าในฟอร์ม ให้ใช้ NativeSelect"] },
  ] },
  { id: "inputs", title: "ช่องกรอกและตัวเลือก", items: [
    { id: "Input", what: "ช่องกรอกข้อความ บรรทัดเดียวและหลายบรรทัด", file: UI + "input.tsx", tags: ["Input", "Textarea"],
      use: ["มีชื่อฟิลด์อยู่เหนือช่องเสมอ", "คำอธิบายยาวใส่ InfoTip ข้างชื่อ"], avoid: ["ใช้ placeholder แทนชื่อฟิลด์"] },
    { id: "NativeSelect", what: "ช่องเลือกหนึ่งค่าจากรายการ และแถวตัวกรอง", tall: true, file: APP + "native-select.tsx", also: [UI + "select.tsx", APP + "filter-chip-group.tsx", APP + "list-row.tsx"], tags: ["NativeSelect", "FilterChipGroup"],
      use: ["ตัวเลือกเกิน 4 ตัว", "s = ขนาดมาตรฐานของฟอร์มและตัวกรอง", "xs = ที่แคบ เช่น ในตารางหรือแผงข้าง · m = ช่องเด่นบนมือถือ", "บนมือถือเปิดเป็นรายการจากล่างจอให้เอง", "ตัวกรองที่ต้องเห็นจำนวนของแต่ละตัว ใช้ FilterChipGroup"], avoid: ["เรียก ui/select ตรงๆ", "FilterChipGroup ที่ไม่มีจำนวนและมีไม่เกิน 4 ตัว ให้ใช้ Segmented"] },
    { id: "SearchBox", what: "ช่องค้นหาของทุกหน้า", file: APP + "page-layout.tsx",
      use: ["วางใน FilterBar หรือ ListPage", "placeholder บอกว่าค้นอะไรได้ เช่น ค้นหาชื่อ / เบอร์โทร"], avoid: ["วางไอคอนแว่นขยายเอง"] },
    { id: "Checkbox", what: "ติ๊กเลือก และสวิตช์เปิด/ปิด", tall: true, file: UI + "checkbox.tsx", tags: ["Checkbox", "Switch"],
      use: ["Checkbox = มีผลตอนกดบันทึก", "Switch = มีผลทันที"], avoid: ["ใช้ Switch ในฟอร์มที่ต้องกดบันทึก"] },
    { id: "DateRangePicker", what: "เลือกช่วงวันที่ และเลือกเวลา", file: APP + "date-range-picker.tsx", tags: ["DateRangePicker", "TimePicker"],
      use: ["กดวันแรกแล้วกดวันสุดท้าย ปิดเอง", "เวลาใช้ TimePicker"], avoid: ["ช่องวันที่ของเบราว์เซอร์ (type=date)"] },
    { id: "Segmented", what: "สลับมุมมอง 2–4 แบบ", file: APP + "page-layout.tsx",
      use: ["สลับมุมมองของข้อมูลชุดเดียวกัน เช่น ตาราง / บอร์ด"], avoid: ["ตัวเลือกเกิน 4", "เปลี่ยนหัวข้อเนื้อหา ให้ใช้ Tabs"] },
    { id: "RangeStepper", what: "เลื่อนช่วงเวลา ‹ ช่วง ›", file: APP + "page-layout.tsx",
      use: ["เลื่อนวัน สัปดาห์ เดือน ปี", "ปุ่มวันนี้มีที่จองไว้ ตัวเลื่อนจึงไม่ขยับ"], avoid: ["ทำปุ่มลูกศรซ้าย-ขวาเอง"] },
  ] },
  { id: "labels", title: "ป้ายและแท็ก", items: [
    { id: "Pill", what: "ป้ายสถานะ บอกว่าดี รอ หรือมีปัญหา", file: APP + "badges.tsx",
      use: ["เขียว = เรียบร้อย · เหลือง = ต้องตาม · แดง = ปัญหา · ฟ้า = รอ/ใหม่ · เทา = ปกติ", "มีคำกำกับเสมอ ไม่ใช้สีอย่างเดียว"],
      avoid: ["ใช้แยกประเภท ให้ใช้ TagChip", "คำเดียวกันแต่คนละสีในแต่ละหน้า"] },
    { id: "TagChip", what: "ป้ายแยกประเภท เช่น บทบาท ขั้น CRM", file: APP + "tags.ts", tags: ["RoleChip", "EntityTag"],
      use: ["สีของแต่ละแท็กกำหนดที่ tags.ts ที่เดียว", "กราฟใช้สีเดียวกับแท็ก"], avoid: ["ใช้แดง เหลือง เขียวกับสิ่งที่ไม่ใช่สถานะ"] },
    { id: "Badge", what: "ป้ายพื้นฐานของ shadcn สำหรับตัวนับและคำสั้น", file: UI + "badge.tsx",
      use: ["ตัวเลขนับ หรือคำสั้นที่ไม่ใช่สถานะ"], avoid: ["ใช้บอกสถานะ ให้ใช้ Pill"] },
    { id: "GradeChips", what: "ระดับชั้นที่อยู่ในคาบ", file: APP + "grade-chips.tsx",
      use: ["เส้นประ = ชั้นที่วางแผนไว้ ยังไม่มีคนจอง"], avoid: ["ใส่สีตามชั้น"] },
    { id: "PackageBadge", what: "ประเภทและขนาดแพ็กเกจ H / W / M", file: APP + "package-badge.tsx",
      use: ["ในตาราง คู่กับ ⓘ ที่หัวคอลัมน์"], avoid: ["เขียนคำว่าชั่วโมง/สัปดาห์ซ้ำข้างป้าย"] },
  ] },
  { id: "display", title: "แสดงข้อมูล", items: [
    { id: "SessionCard", what: "กล่องคาบในปฏิทิน", file: "components/calendar/session-card.tsx", also: ["components/calendar/session-meta.tsx"], tags: ["SessionCard", "SessionBlock"], use: ["สีตามวิชา · เข้ม = ยังไม่จบ · จาง = จบแล้ว", "ป้าย Test / ทดลอง ใช้ KindMark ตัวเดียวกันทุกมุมมอง"], avoid: ["วาดกล่องคาบเอง"] },
    { id: "Card", what: "กล่องหลักของเนื้อหา", file: UI + "card.tsx", also: ["components/reports/charts.tsx"], tags: ["Card", "Panel"], use: ["หนึ่งเรื่องต่อหนึ่งการ์ด", "หน้า Reports ใช้ Panel", "การ์ดที่วางคู่กันสูงเท่ากัน"], avoid: ["การ์ดซ้อนในการ์ด"] },
    { id: "Kpi", what: "การ์ดตัวเลขสรุป", file: APP + "kpi.tsx", also: ["components/dashboard/finance-kpi.tsx", "components/dashboard/stat-kpi.tsx", "components/dashboard/trend-card.tsx", "components/dashboard/my-performance.tsx", "components/reports/charts.tsx"], tags: ["Kpi", "FinanceKpi", "StatKpi", "TrendCard", "MyPerformance", "StatTile"], use: ["วางใน KpiRow", "กดแล้วกรองรายการข้างล่างได้", "บน Dashboard: FinanceKpi และ StatKpi แสดงยอดจริง · TrendCard แสดงแนวโน้ม"], avoid: ["ใส่กราฟเล็กที่ไม่มีแกน", "เกิน 4 ใบโดยไม่จำเป็น"] },
    { id: "DataTable", doc: "TABLE-RULES.md", what: "ตารางของทุกหน้ารายการ", tall: true, file: APP + "data-grid.tsx",
      use: ["เรียง ปักหมุด ลากปรับกว้าง และซ่อนคอลัมน์ได้", "แคบแล้วเลื่อนข้าง ไม่ซ่อนข้อมูล", "กฎเต็มอยู่ใน TABLE-RULES.md"], avoid: ["เปลี่ยน id ของตาราง (ผู้ใช้จะเสียการจัดคอลัมน์)", "เขียน <table> เองในหน้า"] },
    { id: "ListRow", what: "แถวรายการในเมนูและแผง", file: APP + "list-row.tsx", tags: ["ListRow", "ListItemContent", "PopupRow"], use: ["ทุกแถวเริ่มที่แนวเดียวกัน", "ไอคอนมีช่องคงที่ ข้อความจึงไม่เหลื่อม"], avoid: ["กำหนดความสูงแถวเอง"] },
    { id: "EditCell", what: "แก้ค่าในตารางได้ทันที", file: APP + "inline-edit.tsx", use: ["เฉพาะคอลัมน์ที่เลือกไว้", "Enter = บันทึก · Esc = ยกเลิก"], avoid: ["ค่าที่ต้องยืนยันก่อนเปลี่ยน"] },
    { id: "Avatar", what: "รูปคน ถ้าไม่มีรูปใช้อักษรย่อ", file: UI + "avatar.tsx", use: ["ข้างชื่อคน"], avoid: ["ใส่สีตามเพศหรือตามชื่อ"] },
    { id: "Progress", what: "แถบความคืบหน้า", file: UI + "progress.tsx", use: ["มีตัวเลขกำกับเสมอ"], avoid: ["ใช้แทนสถานะ"] },
  ] },
  { id: "feedback", title: "บอกผลและแจ้งเตือน", items: [
    { id: "Toast", what: "บอกผลหลังกด มุมขวาล่าง หายเอง", file: "lib/feedback.ts", tags: ["report"], use: ["ทุกการกระทำต้องมีผลตอบ ผ่าน report()", "ผิดพลาดต้องบอกเหตุผล"], avoid: ["เรื่องที่ต้องตัดสินใจ ให้ใช้ Noti"] },
    { id: "Noti", what: "แจ้งเตือนที่ต้องเห็น มุมขวาบน ค้างจนกดปิด", file: APP + "noti.tsx", tags: ["notify"], use: ["แจ้งออก แจ้งลา ข้อความจากผู้ปกครอง"], avoid: ["บอกว่าบันทึกสำเร็จ ให้ใช้ Toast"] },
    { id: "Alert", what: "ข้อความที่ค้างอยู่ในหน้า", file: UI + "alert.tsx", use: ["บอกบริบทของสิ่งตรงหน้า เช่น ใบนี้ถูกล็อก"], avoid: ["บอกว่าช่องไหนกรอกผิด ให้บอกใต้ช่องนั้น"] },
    { id: "Empty", what: "กล่องบอกว่ายังไม่มีข้อมูล", file: APP + "empty.tsx", use: ["บอกเหตุผลสั้นๆ หนึ่งบรรทัด", "มีปุ่มต่อได้หนึ่งปุ่ม"], avoid: ["ปล่อยพื้นที่ว่างโดยไม่บอกอะไร"] },
    { id: "InfoTip", what: "ⓘ คำอธิบายที่เปิดดูเมื่อต้องการ", file: APP + "info-tip.tsx", use: ["แทนบรรทัดเทาใต้ช่องหรือใต้หัวข้อ", "ตัวเลขหลายส่วนใช้ TipFacts"], avoid: ["ซ่อนเรื่องที่ต้องรู้ก่อนกด"] },
  ] },
  { id: "overlays", title: "Popup และแผง", items: [
    { id: "FormShell", what: "ฟอร์มสร้าง/แก้ไข เปิดเป็น Popup หรืออยู่ในแผง", file: APP + "form-shell.tsx", use: ["ฟอร์มสั้นที่จบในครั้งเดียว", "ปุ่มใช้คำกริยาของสิ่งที่ทำ เช่น สร้างคลาส"], avoid: ["Popup ซ้อน Popup"] },
    { id: "DetailPanel", what: "แผงรายละเอียด เปิดจากการกดแถว", tall: true, file: APP + "form-shell.tsx", tags: ["EntityPanel"], use: ["หัว · เนื้อหาเลื่อนได้ · ปุ่มอยู่แถบล่าง", "จอกว้างอยู่ขวา จอแคบเด้งจากล่าง"], avoid: ["ปุ่มลบในแถบล่าง ให้อยู่ใน ⋯"] },
    { id: "MathGate", what: "ด่านตอบเลขก่อนลบถาวร", file: APP + "math-gate.tsx", use: ["ลบถาวรทุกจุด และต้องบอกชื่อสิ่งที่จะลบ"], avoid: ["รายการที่มีประวัติ ให้ Archive แทน"] },
  ] },
  { id: "layout", title: "โครงหน้า", items: [
    { id: "PageHeader", what: "หัวของทุกหน้า", file: APP + "page-layout.tsx", use: ["ชื่อหน้า และปุ่มหลักหนึ่งปุ่มด้านขวา"], avoid: ["ใส่ตัวกรองในหัว"] },
    { id: "FilterBar", what: "แถบค้นหาและตัวกรอง", file: APP + "page-layout.tsx", tags: ["FilterBar", "ListBar"], use: ["ค้นหาซ้าย ตัวกรองขวา", "หน้ารายการใช้ผ่าน ListPage"], avoid: ["จัดตำแหน่งตัวกรองเองในหน้า"] },
    { id: "Tabs", what: "แบ่งหัวข้อเนื้อหาในหน้าหรือแผง", file: APP + "page-layout.tsx", use: ["เปลี่ยนหัวข้อ เช่น ภาพรวม / การเงิน"], avoid: ["สลับมุมมองของข้อมูลเดิม ให้ใช้ Segmented"] },
    { id: "ListPage", what: "สูตรหน้ารายการ ประกอบให้ครบ", tall: true, file: APP + "page-layout.tsx", use: ["หัว → KPI → ค้นหา/ตัวกรอง → ตาราง ลำดับนี้ทุกหน้า"], avoid: ["ย้ายลำดับบล็อกเฉพาะหน้า"] },
  ] },
]
export const COMPONENTS = COMPONENT_GROUPS.flatMap((g) => g.items)

/** the five rules everything else follows from (also the top of the Artifact's README) */
export const PRINCIPLES = [
  { title: "ใช้ของกลางก่อนเสมอ", body: "หน้าไม่วาดปุ่ม ป้าย หรือตารางเอง แก้ที่ของกลางแล้วทุกหน้าเปลี่ยนตาม" },
  { title: "80% ของจอเป็นเทา", body: "สีหลักใช้กับสิ่งที่กดได้ สีสถานะใช้กับเรื่องที่ต้องรู้หรือต้องทำ" },
  { title: "หนึ่งความหมาย หนึ่งสี", body: "คำเดียวกันใช้สีเดียวกันทุกหน้า และป้ายแยกประเภทไม่ใช้แดง เหลือง เขียว" },
  { title: "จอมี 3 ขนาด", body: "มือถือต่ำกว่า 640 · แท็บเล็ต 640 ขึ้นไป · คอม 1024 ขึ้นไป ของกลางจัดการให้เอง" },
  { title: "กดแล้วต้องมีผลตอบ", body: "สำเร็จหรือผิดพลาดต้องบอก และที่ว่างต้องบอกว่าทำไมถึงว่าง" },
] as const
