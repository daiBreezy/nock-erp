# DESIGN-SYSTEM

> **ของจริงมีที่เดียวคือโค้ด** (ตั้งแต่ 2026-12-24) อีกสองที่อ่านจากโค้ด: · บันทึกการตัดสินใจ 25 ธ.ค. (เวอร์ชัน, squircle, หลักดีไซน์, audit): `docs/design-system-notes.md`

| ที่ | คืออะไร | แก้ได้ไหม |
|---|---|---|
| โค้ด | ตัวจริง: สี `src/app/globals.css` · ขนาดตัวอักษร ปุ่ม และแถวรายการ (List row) `globals.css` · สีแท็ก `src/components/app/tags.ts` · component `src/components/{app,ui}` | ได้ |
| `/kit` | หน้าดูและแก้ (Desktop เท่านั้น): อ่านโค้ดสดๆ ลองสีแล้วกดบันทึก = เขียนลง `globals.css` · คลิกชิ้นในตัวอย่างแล้วเลือกสีอื่น = เขียนลงไฟล์ component (เฉพาะเครื่องที่รันโปรเจกต์) | แก้สีได้ |
| Artifact "Learno ERP" ใน Claude | สำเนาที่สร้างจากโค้ด ใช้ component จริง: https://claude.ai/artifact/9khkNAcrfizXmDx9EcCktD | ไม่ ถูกเขียนทับทุกรอบ |

**เพิ่ม component กลาง** = 1 รายการใน `src/data/design-system.ts` + 1 ตัวอย่างใน `src/components/kit/demos.tsx` (ข้อมูลสมมติเท่านั้น) · `src/design/design.test.ts` จะไม่ผ่านจนกว่าจะครบทั้งคู่
**ชื่อสี** Kit แสดงชื่อ MD3 โค้ดใช้ชื่อเดิม: Primary = `primary` · On Primary = `primary-foreground` · X Container = `x-soft` · On X Container = `x-ink` · Error = `danger` · Surface = `background` · Surface Container Low / (กลาง) / High / Highest = `sidebar` / `card` / `popover` / `muted` · On Surface = `foreground` · On Surface Variant = `muted-foreground` · Outline = `ring` · Outline Variant = `border` (ที่เหลือดู `colourName()`)
**พื้นสีหลักอ่อน** (เลือกอยู่ เด่นรอง) = `bg-primary-soft` เท่านั้น ห้าม `bg-primary/10` · ตอนชี้ (hover) ยังใช้แบบโปร่งได้ · ของที่ซ้อนอยู่ข้างในใช้ `bg-card`
**แก้จริงจาก `/kit`** (สี · ตัวอักษร · Button): แก้ → **Save** → ดูรายการใน **Confirm Change** → ยืนยันแล้วจึงเขียนลงโค้ด หน้าที่เปิดอยู่เปลี่ยนทันที · ขนาดตัวอักษร = `--type-*` · ปุ่ม = `--button-*` (ช่องกรอก ชิป และตัวกรองสูงเท่าปุ่ม s) ทั้งหมดอยู่ใน `globals.css` · ห้ามเขียนความสูงปุ่มเองในหน้า
**เวอร์ชัน** (เจ้าของ 2026-12-25): กด Confirm Change หนึ่งครั้ง = หนึ่งเวอร์ชัน ไฟล์ที่ Kit เขียนถูก commit ในเครื่องทันที (ไม่ push — push ขึ้น main = Vercel deploy เว็บจริง) (`src/server/design-git.ts`, trailer `Design-Kit: <id>`) ไม่ต้องจำ commit เอง และงานอื่นเขียนทับเงียบๆ ไม่ได้ · ปุ่มนาฬิกาในหัว `/kit` = ประวัติเวอร์ชัน เลือกกลับไปเวอร์ชันไหนก็ได้ (`/api/design-versions`): ย้อนเฉพาะค่าที่ Kit แก้หลังเวอร์ชันนั้น (globals.css ทีละ token, ไฟล์ component ถอด commit ของ Kit ออก) แล้วบันทึกเป็นเวอร์ชันใหม่ เวอร์ชันหลังจากนั้นยังอยู่ · ย้อนไม่ได้ถ้ามีงานค้างไม่ได้ commit ในไฟล์ดีไซน์ หรืองานอื่นแก้บรรทัดเดียวกันใน component · `DESIGN_KIT_PUSH=on` ใน `.env.local` = push ทุกเวอร์ชันขึ้น GitHub ด้วย (deploy ทุกครั้ง)
**ทดสอบมุมโค้ง** (`/kit` › มุมโค้ง, `components/kit/radius-test.tsx`): ลากรัศมีดูมุมมนธรรมดา (ม่วง เส้นประ) เทียบ Squircle (ชมพู เส้นทึบ) วางซ้อน + ขยาย 4 เท่า · Squircle ที่มนเท่ามุมธรรมดา = รัศมี × 1.841 (`src/design/squircle.ts`: จุดกลางโค้ง r(1−1/√2) = R(1−2^(−1/4))) · ดูอย่างเดียว ยังไม่เปลี่ยนการ์ดจริง (การ์ดจริงยังใช้ Squircle ค่าเดียวกับรัศมี)
**ดูแต่ละจอ / ลอง Variant** = หัวของแต่ละหน้าใน `/kit` (ตรึงไว้ ไม่เลื่อนตาม): Mobile 375 · Tablet 768 · Desktop · คลิกชิ้นในตัวอย่างแล้วเลือก Size / Variant / Tone ในแผงขวา (Button · Badge · Pill · Chip) · Save ได้เฉพาะชิ้นที่เขียนอยู่ใน component กลาง ชิ้นที่แต่ละหน้าใส่เองลองดูได้อย่างเดียว
**ไอคอน** = `/kit?s=icon` เลือกแหล่ง (Lucide / Material Symbols) · Style · Fill · Weight · Grade · Optical Size แล้ว Save = ทั้งแอป (ค่า `--icon-*` ใน globals.css)
- เมนูซ้ายของ `/kit` ใช้ `Sidebar` ตัวเดียวกับแอป (`components/kit/kit-menu.tsx`) · กดพื้นที่ว่าง = ปิด Panel ขวา (`isEmptyAt` ใน `design/inspect.ts`)
- เมนูเลือกสีใน Panel ค้นหาได้ (ชื่อ MD3 / ชื่อในโค้ด / รหัสสี) · รายการมาจาก `PICK_GROUPS` ซึ่งมี Secondary Container เพิ่มจากกระดานสี (ค่าตาม Surface Container Highest)
- สีใน Theme = ช่องของแถบ Core Color ตรงๆ (เลือกได้แค่ Tone ห้ามลดหรือเพิ่มความอมสี) · Tone ของแต่ละบทบาทอยู่ที่ `ROLES` ใน `src/design/colour-engine.ts` · ช่องที่ขึ้นรหัสสี = ยังไม่ได้มาจากแถบ · แถบในหน้าสีเป็นตัวอย่าง 13 ช่องเท่ากันทุกสี (`STRIP`) บทบาทอยู่ระหว่างช่องได้
- **Core → Theme → ทุกส่วนในระบบ** (เจ้าของ 2026-12-24): สีวิชา (`subject-color.ts`) แท็ก (`tags.ts`) AI กราฟ แผนที่ ป้ายแพ็กเกจ ใช้ token ใน Theme ทั้งหมด · Core เพิ่ม Rose Orange Lime Teal Indigo Pink Slate (`HUES`) แต่ละสีมี `-soft` `-ink` `-strong` (พื้นทึบตัวหนังสือขาว) `-line` (ขอบ) · ชื่อ amber/emerald/sky/violet/red ในโค้ด = warning/success/info/special/danger
- ที่ยังใช้สีคงที่ตั้งใจ: เอกสารพิมพ์ · ภาพห้องใน Visualize · รูปปกคอร์สที่ระบบวาด · avatar · กรอบมือถือ · สีแบรนด์ของแต่ละธุรกิจ
- เกณฑ์ขนาด (ร่างแรก): 12 ป้าย · 16 เมนู/ช่องกรอก/ที่แคบ · 20 ปุ่ม · 24 จุดเด่น · 40 หน้าว่าง/สำเร็จ (`ICON_SIZES`) หน้าจริงยังไม่ได้ปรับตาม
- ทุกไฟล์ import จาก `@/components/icons` เท่านั้น ห้าม `lucide-react` ตรง (eslint เตือน)
- เพิ่มไอคอนใหม่: ใส่ชื่อ Lucide = ชื่อ Material ใน `src/components/icons/material.json` แล้วรัน `npm i --no-save material-symbols subset-font && node scripts/material-icons.mjs`
**ปรับสีทั้งชุด** = `/kit` › สี: เลือกสีตั้งต้นหรือกด "ใช้สีจาก Core Color" แล้วบันทึก (`src/design/colour-engine.ts` หลัก Tone ของ Material Design 3 บน OKLCH · test กันทุกคู่สีให้อ่านออก)

**เพิ่มสี** = `globals.css` + ใส่ใน `COLOUR_GROUPS` (หรือ `HIDDEN_TOKENS` พร้อมเหตุผล)

**อัปเดต Artifact** (เจ้าของสั่ง "อัปเดต Artifact Design System"):
1. `npm run design:export` → ได้ `design-system/project/` (ไม่เข้า git)
2. ส่งไฟล์ใน `design-system/project/` ขึ้น Artifact ด้วย `publish_files` (path ขึ้นต้น `project/` ส่งเฉพาะไฟล์ที่เปลี่ยน เทียบ sha256 กับ `list_files`) แล้วส่ง `project/design-system.json` เป็นไฟล์สุดท้าย: อ่านตัวล่าสุดก่อน แก้เฉพาะ `lastChange`
3. `npm run design:published` → `/kit` จะขึ้นว่า "ตรงกับโค้ด" (ถ้าโค้ดเปลี่ยนหลังจากนั้นจะขึ้น "เก่ากว่าโค้ด" เอง)

ข้อความใน Artifact (README / กฎ / ธีม / หน้าปก) อยู่ที่ `src/design/artifact/` · ตัวเลขใน `{{…}}` เติมจากโค้ด · ตัวสร้าง (`scripts/design-export.mjs`) หยุดเองถ้ามีไฟล์จาก `src/data` หรือ `src/store` จะติดไปด้วย

---

# บันทึกเก่า: แผนไล่เก็บ guard rails (รอบ 6+)

> Design System วางรากครบแล้ว 5 รอบ (tokens · brand theme · shared components · ListPage · eslint guard rails · ThemeSettings)
> **รอบนี้ = ไล่โค้ดเก่าให้เข้า DS จริง** จนกฎ eslint ทุกข้อเหลือ 0 แล้วเลื่อนจาก `warn` → `error` (ล็อกถาวร)
> วิธีดูเลขสด: `npx eslint src` · ไฟล์นี้อัปเดตทุกครั้งที่ปิดรอบย่อย

## ภาพรวม — มี **4 เรื่อง** รวม **~1,097 จุด** (ทำครบทั้ง 4 เรื่อง (1,096 จุด) → ทุกกฎเป็น `error` แล้ว)

| เรื่อง | กฎ eslint | จุดทั้งหมด | เหลือ | สถานะ |
|---|---|---:|---:|---|
| 1. สีสถานะ → token | no-hardcoded-status-color | 694 | **0** | ✅ ครบ 2026-11-11 (กฎยังเป็น `warn` — ดูหมายเหตุท้ายเรื่องที่ 1) |
| 2. controls ดิบ → Button/Input/NativeSelect | no-raw-controls | 329 | **0** | ✅ ครบ 2026-11-11 (รอบ 9a–9c) |
| 3. px → text token / spacing scale | no-px-text | 44 | **0** | ✅ ครบ 2026-11-11 |
| 4. breakpoint `md:`/`xl:` → base/sm/lg | no-adhoc-breakpoints | 29 | **0** | ✅ ครบ 2026-11-11 (md→sm · xl→lg) |

> ทำ **เรื่องละรอบ ไล่ตามลำดับ** (สีสถานะก่อน เพราะเห็นผลชัดสุด) · เรื่องใหญ่แบ่งเป็นรอบย่อยตาม "พื้นที่ของแอป" รอบละ ~60–80 จุด จะได้รีวิวทีละหน้าจอทัน

---

## เรื่องที่ 1 — สีสถานะ → token (เหลือ 633)

**กลไก:** สีสถานะมาจาก token กลางที่ `globals.css` ที่เดียว — แก้ทีเดียวเปลี่ยนทั้งแอป
- map: `emerald→success` · `amber→warning` · `red/rose→danger` · `sky→info` (indigo/violet/primary = ไม่ใช่สถานะ คงไว้)
- ป้าย/ชิป → `bg-{t}-soft text-{t}-ink` (dark-aware เอง ตัด `dark:` ทิ้ง) · แถบ/จุด/ไอคอนทึบ → `bg-{t}` · ตัวเลข/ไอคอนบนพื้นขาว → `text-{t}`

| รอบ | พื้นที่ | ไฟล์หลัก | จุด | สถานะ |
|---|---|---|---:|---|
| 6.1 | Dashboard + เข้าเรียน + แจ้งเตือน | attendance, course-progress, noti, notifications, work-boxes, stat-card | 61 | ✅ เสร็จ (86e9496) |
| 6.2 | ใบแจ้งหนี้ / ใบเสร็จ | invoice-editor (34), invoice-sheet (12), renewal-drafts, bundle, course-picker, credit-notes, sales-tax | 61 | ✅ เสร็จ |
| 6.3 | ปฏิทิน | week-teacher-board (25), calendar/page (12), summary-panel (10), class-card (9), move/blocks/meta | 63 | ✅ เสร็จ |
| 6.4 | คาบ / เช็คชื่อ / สรุป | session-sheet (30), work-state, class-dialog, summaries, force-approve, period-banner | 68 | ✅ เสร็จ |
| 6.5 | Reports | reports/page (66), summary-tab, charts, attention-dialog | 82 | ✅ เสร็จ |
| 6.6 | รถรับส่ง / คนขับ | driver-app (32), labels (18), trip-row (13), zone-analysis, zone-map, trip-sheet | 79 | ✅ เสร็จ |
| 6.7 | CRM / นักเรียน / บุคลากร | staff-panel (18), lead-sheet (10), student-exit, renewal-followup, lead-followups, survey-calls, student-sheet + ปลีกย่อย | 97 | ✅ เสร็จ |
| 6.8 | ผู้ปกครอง / LIFF ฟอร์ม | parent-app (17), liff/form (13), liff/exit (11), liff/survey (9), catalog, form-renderer, form-builder, person-fields, parent-requests | 76 | ✅ เสร็จ |
| 6.9 | ตั้งค่า / Nock / Inbox / แอปเชลล์ + เก็บตก | holiday-planner (16), nock/page (14), nock-widget, app-shell, ai, confirmation, day/week-sessions + ไฟล์ปลีกย่อย | 107 | ✅ เสร็จ |

**ล็อกครบแล้ว (2026-11-11):** `no-restricted-syntax` (สีสถานะ · px · breakpoint · search icon) และ `react/forbid-elements` (controls ดิบ) เป็น **`error`** ถาวร · eslint ทั้ง src = 0 warning — เช็ค `npx eslint src` ก่อน commit
**ข้อที่ใช้ token `info` แทน AI_TONE (เพราะสีเดียวกัน = sky):** กล่องคำตอบ Nock (`nock/page`, `nock-widget`), การ์ดตัวอย่าง AI ใน `theme-tuner` — ถ้าวันหนึ่ง AI เปลี่ยนสีให้ย้าย 3 จุดนี้ไป `AI_TONE`
**"วันนี้" ในปฏิทินสัปดาห์** (`week-sessions`) ใช้ token `today-soft` ที่รอบ 1 เตรียมไว้

---

## เรื่องที่ 2 — controls ดิบ → Button / Input / Textarea / NativeSelect (329)

**รอบ 9a/9b (2026-11-11):** ไฟล์ละ 1–3 จุดทำแล้ว (~100 จุด) · `Button` มี variant ใหม่ `chip` (ชิปเลือกได้ — เลือกผ่าน `aria-pressed`/`aria-checked`) · `row` (ปุ่มทั้งแถว/การ์ดตัวเลือก ชิดซ้าย) · size `inline` (ไม่บังคับสูง/padding) · ปุ่มตกแต่งเองที่ไม่เข้า chip/row ใช้ `ghost`+`inline` คง className เดิม — ถ้าจะรวมให้เป็นหน้าตาเดียวค่อยไล่ทีหลัง · ⚠ ชิปที่เคยเลือกแล้วพื้นทึบ (liff/exit, notifications, seat-hours, bundle, issue-receipt) เปลี่ยนเป็นพื้นอ่อน `bg-primary/10` ตามมาตรฐานเดียว · `<select>` ใน `inline-edit` คงดิบ = ds-exception (ต้องใช้ native picker)

แทน `<button>/<input>/<textarea>/<select>` ดิบ + Tailwind ด้วย component กลาง (ได้ focus/ปุ่ม/ช่องกรอกเหมือนกันทั้งแอป)
ไฟล์หนาสุด: session-sheet (25), reports (17), parent-app (15), nock-widget (12), week-teacher-board (11), class-dialog (8), student-sheet (8), invoice-editor (8), driver-app (8)
→ แบ่งรอบย่อยตามพื้นที่เหมือนเรื่องที่ 1 (แตกละเอียดตอนเริ่มทำ)

> หมายเหตุ: หลายไฟล์ซ้ำกับเรื่องที่ 1 (session-sheet, invoice-editor, reports, parent-app, driver-app) — ถ้าอยากรีวิว "ทีละหน้าจนจบ" แทนที่จะ "ทีละเรื่อง" บอกได้ จะสลับไปทำครบทุกกฎในไฟล์เดียวต่อรอบ

## เรื่องที่ 3 — px → text token (44) ✅ เสร็จ

ส่วนใหญ่เป็นขนาด layout/radius ไม่ใช่ตัวอักษร → แปลงเป็น spacing scale (n×4px เช่น `min-w-190`) · `rounded-lg/xl/2xl/3xl` (ผูก --radius) · `text-xl/2xl`

`text-[13px]` ฯลฯ → `text-2xs` / `text-xs` / `text-sm` + spacing scale
หนาสุด: parent-app (21) · ที่เหลือกระจาย 1–3 จุดต่อไฟล์ → จบได้ใน 1–2 รอบ

## เรื่องที่ 4 — breakpoint `md:`/`xl:` → base/sm/lg (29) ✅ เสร็จ

md→sm · xl→lg · max-md→max-sm · ⚠ reports/page ที่ xl→lg อาจแน่นที่ 1024px — ถ้าเห็นให้ปรับคอลัมน์

เหลือ 3 ระดับตาม RESPONSIVE.md
หนาสุด: reports/page (21) · ที่เหลือ app-shell, inbox, form-builder, branch-basic → จบได้ใน 1 รอบ

---

**รอบ 9c (2026-11-11):** ไฟล์หนาที่เหลือแปลงหมด · checkbox → `Checkbox` · color/range/time/file → `Input` · textarea → `Textarea` · select → `NativeSelect` · เก็บ warning ที่ไม่ใช่ DS ด้วย (unused imports, deps ของ useMemo) · ⚠ ปุ่มตกแต่งเอง ~190 จุดเป็น `ghost`+`inline` คง className เดิม — เปิดดูหน้าจอแล้วค่อยรวมเป็น chip/row เพิ่ม

## ข้อยกเว้นที่ตั้งใจ (ds-exception — ไม่ใช่สถานะ)

- **ข้อยกเว้นเชิงเทคนิค:** `inline-edit` `<select>` (native picker) · `native-select.tsx` import `ui/select` (ตัว wrapper เอง) · `transport/labels.tsx` `<img>` รูปคนขับเป็น data URL
- **สีประจำวันของไทย** (`week-teacher-board.tsx` `DAY_TONE`: อา.แดง จ.เหลือง อ.ชมพู พ.เขียว พฤ.ส้ม ศ.ฟ้า ส.ม่วง) — เป็นจานสี identity ไม่ใช่ success/danger → ครอบด้วย `/* eslint-disable … ds-exception */` คงสีเดิมไว้ (รอบ 6.3)
- **ไอคอนหัวใจวิชาโปรด** (`form-app.tsx`) — เก็บ `fill-red-500` (fill ไม่โดนกฎ หัวใจคงแดงเสมอ) · ส่วน `text-*` ใช้ danger · สเกลหน้า NPS/ความพอใจ (แดง/ส้ม/เขียว) map danger/·/success, ส้มกลางสเกลคงไว้ (รอบ 6.8)
- **แท็กสายรถ P/D/B** (`student-sheet.tsx` `BUS_TAG`: รับ ฟ้า · ส่ง ม่วง · ทั้งคู่ เขียว) — identity ของประเภทรับส่ง ไม่ใช่สถานะ → ds-exception (รอบ 6.7)
- **ป้ายรับ/ส่ง ฝั่งรถ** (`transport/labels.tsx` LegTag, `trip-sheet.tsx`, `driver-app.tsx` tile P/D/P+D) — ตระกูลเดียวกับ BUS_TAG → ds-exception (รอบ 6.6) · ⚠ ปัจจุบัน "ส่ง" เป็น**ม่วง**ใน student-sheet แต่**เหลือง**ฝั่งรถ — ควรรวมเป็นสีเดียวใน tags.ts
- **สีประจำคัน** (`labels.tsx` `VAN_TONES`) · **สีโซนรับส่ง** (`zone-map.tsx` `ZONE_DOT`) · **สีต่อ bundle พี่น้อง** (`billing/page.tsx` `BUNDLE_TONES`) — identity cycle → ds-exception (รอบ 6.6 / 6.9)
- **สีแบรนด์ที่วันหยุดปิด** (`holiday-planner.tsx` `SCOPE_TEXT/BG/BAR` + legend = tag `holidayBrand` na ฟ้า · li ม่วง · both ชมพู) → ds-exception (รอบ 6.9)
- **AI_TONE ทั้งไฟล์** (`components/app/ai.tsx`) — AI = ฟ้า ตามกฎเจ้าของ เป็น identity palette → ds-exception ระดับไฟล์ (รอบ 6.9)

## รอบ 10 — ผลสำรวจ (2026-11-11) — ยังไม่แก้โค้ด

**หลักการ (เจ้าของยืนยัน):** ทุกหน้าต้องเรียก component กลางจาก DS เพื่อให้แก้ที่ DS ที่เดียวแล้วทั้งแอปเปลี่ยนตาม — ไม่เขียนสี/ปุ่ม/ระยะห่างเองในหน้า

### B. สีนอกชุดสถานะ — ~295 จุด

| กลุ่ม | จุด | ไฟล์หลัก | แนวทาง |
|---|---:|---|---|
| **มีที่รวมศูนย์แล้ว (ปล่อย)** | ~100 | `subject-color.ts` (71) · `tags.ts` (28) | เป็นจานสี identity ที่ตั้งใจ |
| **identity ที่ตั้ง `ds-exception` แล้ว** | ~65 | `week-teacher-board` DAY_TONE (33) · `holiday-planner` (12) · `transport/labels` VAN_TONES (9) · `billing/page` BUNDLE_TONES · `zone-map` | ย้ายเข้า `tags.ts` แล้ว (รอบ 16) |
| **กระดาษพิมพ์/กรอบเครื่อง (ปล่อย)** | ~25 | `print-document` · `print/bundle` · `preview-layout` (กรอบมือถือ) · `doc-thumbs` | พื้นขาว/เทากลาง ไม่ผูกธีม |
| **หลุดมาเอง ต้องแปลงเป็น token** | ~100 | ดูหัวข้อถัดไป | รอบ 12 |

**ข้อสังเกตสำคัญ:** `violet` ถูกใช้เป็น "สีที่ห้าไม่เป็นทางการ" ในความหมายเดียวกันหลายที่ — **เครดิต/ส่วนลด** (`invoice-editor` · `invoice-sheet` · `credit-notes`) · **โน้ต/ประเมิน** (`noti` note · `assessment-note` · `blocks-dialog`) · **คาบพิเศษ/สอบวัดระดับ** (`session-meta` test · `session-sheet` partial · `class-card` ลาพักยาว) · **รอดำเนินการ/รอยืนยัน** (`summaries` draft · `notifications` pay · `reports` part-time · `kpi`) · **ตัวเลือกที่เลือกในตัวเลือกลูกค้า** (`customer-picker` — ควรเป็น `primary` ตามกฎ "ตัวเลือกที่เลือก")
→ เสนอ: เพิ่ม semantic token `special-soft/-ink` (ม่วง) ใน `globals.css` แล้วย้ายความหมายพวกนี้เข้า token เดียว

อีกกลุ่ม: `work-state` · `badges` (super_admin) ใช้ `slate` = สถานะกลาง/ยกเลิก → ควรเป็น `muted`/token เป็นกลาง · `dev-tickets-view` ฟ้า/teal = ฝั่ง Dev/ฝั่งเรา · `send-form-dialog` ม่วง = "คลาสจริง" vs slot ว่าง (identity)

### E. หน้าที่ใช้ layout กลาง (นับคร่าวๆ จากโค้ด)

| กลุ่ม | หน้า | สถานะ |
|---|---|---|
| ใช้ `ListPage` | students · classes · courses · families · staff · crm | ✅ |
| ใช้ `Page`/`PageHeader`/`KpiRow` | attendance · sessions · summaries · transport · reports · nock · notifications · dashboard · settings | ✅ ต้องไล่ดู KPI/toolbar/empty ว่าตรงมาตรฐาน |
| ใช้ `Page` + `PageHeader` | billing (ใช้อยู่แล้ว ผ่าน alias `PageShell`) · calendar (รอบ 14b — `<Page className="max-w-none">` คงความกว้างเต็มจอของบอร์ด) | ✅ |
| layout เฉพาะ (ตั้งใจ) | inbox (แชท) · calendar (บอร์ด) · `/liff/*` (ฟอร์มผู้ปกครอง ใช้ "มาตรฐานฟอร์ม" ใน CLAUDE.md) · print | ตรวจกับมาตรฐานของตัวเอง |
| ว่าง (Coming soon) | logs · tasks | ไม่ต้องทำ |
| `Empty` ใช้จริง | ทุกหน้า/แผงที่แสดงสถานะว่างเป็นกล่องเส้นประ (รอบ 14a) · `DataTable` (รอบ 14c) | ✅ เหลือ `inbox/cards` Outcome (ไม่ใช่สถานะว่าง) · parent-app ย่อหน้าเล็ก |

### เจ้าของตัดสินแล้ว / ยังรอ
1. ✅ **เพิ่ม token `special` (ม่วง) — ตัดสินแล้ว 2026-11-11 (รอบ 11)** ดูหัวข้อ "รอบ 11" ด้านล่าง
2. **สีบทบาทพนักงาน** (`tags.ts` `role`): admin amber · driver lime · director rose ใกล้สีระบบ — เลือกสีใหม่
3. **`customer-picker` เลือกแล้วเป็นม่วง** → เปลี่ยนเป็น primary (ตามกฎ "ตัวเลือกที่เลือก") โอเคไหม

## รอบ 17 — เมนูงานสอน + ปฏิทิน: FilterMenu, ListBar, KpiRow, สถานะเป็นปุ่ม (2026-11-13)

> เซสชันนี้แก้หลายจุดผ่านฟีดแบ็กเจ้าของทีละรอบ — สรุปเฉพาะที่เป็น **component กลาง** (กระทบหลายหน้า) ไว้ที่นี่ ส่วนที่เป็นกฎธุรกิจเฉพาะหน้า (เช่น "เก็บเป็น History ไม่ส่งผู้ปกครอง", ใบแจ้งหนี้ไม่ถึงผู้ปกครองแจ้ง Admin) ไม่ใช่ DS ไม่ได้ลงไว้ที่นี่

- **`FilterMenu`** (ใหม่ — `components/app/filter-menu.tsx`): รวม dropdown 3–5 ตัวที่กระจายอยู่ท้ายแถวกรองของแต่ละหน้า เป็นปุ่ม "ตัวกรอง" ปุ่มเดียว + popover ตัวเลข badge บอกจำนวนที่เลือกไว้ รับ `fields` (select) และ `checks` (แถว Checkbox จริง เช่น "ปิดแล้ว"/"Archived" — ไม่ใช่ `ShowChip`) · ใช้แล้ว: courses · classes · sessions · attendance · summaries · calendar · students · families · crm · nock
  - **ยังไม่ย้ายมาใช้ `checks`:** billing ("Done"/"Void") ยังเป็น `ShowMenu` (dropdown ของมันเอง) แยกปุ่มต่างหาก — ถ้าจะให้ตรงกันทั้งแอป ควรย้ายเข้า `FilterMenu checks` ด้วย (ตอนนี้ไม่สม่ำเสมอ 2 แบบ)
- **`ListBar`** (`page-layout.tsx`) — จัดแถวควบคุมใหม่ให้เหมือนกันทุกหน้า: แถวบน = `period` (ช่วงเวลา) เดี่ยวๆ ถ้ามี · แถวล่าง = `status` (เช่น All/Pending/Done) → `view` (สลับมุมมอง) → `search` ซ้ายไปขวา แล้วตามด้วยปุ่ม "ตัวกรอง"/คอลัมน์/สาขาชิดขวา — เดิม `status` เคยอยู่แถวของตัวเอง, `view` เคยอยู่แถว `period`, ย้ายตามฟีดแบ็กให้รวมเป็นแถวเดียวกับ search
  - **ลาย sticky bar ที่ถูกต้อง:** ถ้าจะทำแถบ sticky ภายในกล่อง scroll ที่มี padding ห้ามหักล้าง padding ด้วย negative margin/`top` ลบ (พัง ชั่วคราวได้ผลแค่บางกรณี) — ให้ย้าย padding ของกล่องไปไว้ "กล่องชั้นใน" แทน แล้วกล่อง scroll เองไม่มี padding `sticky top-0` จะชิดขอบจริงเสมอ (ใช้ในแผงคาบ `session-sheet.tsx` แถบ "เลือกสรุปหลายคนพร้อมกัน")
- **`KpiRow`** (`page-layout.tsx`) — แก้บั๊กนับใบ KPI ผิดเมื่อหน้าส่ง `kpis={<>...</>}` มาเป็น Fragment (นับเป็น 1 ใบ ตกไปใช้เลย์เอาต์ผิด) → ใช้ `Children` ไล่เข้าไปใน Fragment ก่อนนับจริง · เลย์เอาต์ 4 ใบ = `grid-cols-2 lg:grid-cols-4` แบ่งเท่ากันเป๊ะ (เดิมกว้างไม่เท่ากันข้ามหน้า)
- **`Kpi`** — ตัด `max-w-72` ออก (ใบแบ่งความกว้างเท่ากันตามคอลัมน์ ไม่ใช่ความกว้างตายตัว) · เพิ่ม prop `info` (ไอคอน ⓘ มุมขวาบนใบ) แทนแถบเตือนเหนือลิสต์ที่เขียนเองแต่ละหน้า (ตัวอย่าง: "นักเรียน N คนยังไม่ผูกครอบครัว" ย้ายจากแถบสีเหลืองเข้าไปในใบ KPI แรก)
- **`Button`** — เพิ่ม `variant="tonal"` (พื้น Primary Container `bg-primary-soft` ไม่มีกรอบ) สำหรับ action ที่ "เป็นขั้นตอนระหว่างทาง ไม่ใช่ขั้นสุดท้าย" (เช่น "อนุมัติ" ก่อนจะ "ส่งผู้ปกครอง" ที่เป็น `default` เต็ม) — ใช้สูตรเดียวกับ `destructive` เดิม (พื้นอ่อนไม่มีกรอบ) แค่เปลี่ยนสีหลัก
- **`Checkbox`** — สถานะ `disabled` เปลี่ยนจากจางแบบเดิม (`opacity-50` โปร่งแสง มองไม่ออกว่ากดไม่ได้) เป็นพื้นเทาทึบชัดเจน + รองรับ `indeterminate` (ขีด "–") สำหรับ "แถวที่เลือกไม่ได้" (ไม่ใช่แค่จาง — ต้องรู้ว่าทำไมกดไม่ได้)
- **สถานะที่เป็นปุ่มได้ (Pill vs Button ในสล็อตเดียว)** — บทเรียนจากหน้าสรุปการเรียน: เดิมมี Pill สถานะ ("รอส่งไป Approve") คู่กับปุ่ม Action ("อนุมัติ") พูดเรื่องเดียวกันซ้ำ 2 ชิ้น + Action ลอยกลางแถวเพราะ `SessionLine` เป็น `items-center` → **อย่าทำให้ Pill "แปลงร่าง" เป็นปุ่มเอง (มองไม่ออกว่ากดได้)** ให้ใช้สล็อตเดียว เลือกเรนเดอร์ **`Pill` จริง (อ่านอย่างเดียว) หรือ `Button` จริง (กดได้ หน้าตาปุ่มชัดเจน)** อย่างใดอย่างหนึ่งตามสิทธิ์ของผู้ดู ไม่มีจุดกึ่งกลางที่ทำให้งงว่าเป็น tag หรือปุ่ม
- **แท็กตัวนับ (มา/ขาด/ลา/ยังไม่เช็ค ฯลฯ)** — หลักที่ใช้แล้วได้ผลดี: **โชว์ครบทุกแท็กเสมอ ไม่ซ่อนแท็กที่เป็น 0** (ซ่อนแบบมีเงื่อนไขทำให้จำนวนแท็ก/ความกว้างขยับไปมาระหว่างแถว, พังการจัดวางของ `SessionLine`) · ค่าเริ่มต้นเป็นสีเทา ตัวเลข 0 โชว์เป็น "–" · มีค่า > 0 ค่อยติดสีความหมาย (เขียว/แดง/เหลือง) · แท็กที่เป็นข้อมูลอย่างเดียวไม่ใช่สถานะเตือน (เช่น "ยังไม่เช็ค") ใช้เทาเข้มตลอด ไม่ติดสีเตือน
- **`SidebarMenuBadge`** (`ui/sidebar.tsx`) — ตำแหน่งแนวตั้งเดิมกะเอาไม่ตรงกึ่งกลางจริง (คลาดจากสูตร (ความสูงปุ่ม−ความสูงป้าย)/2 ไปหลายพิกเซล) → คำนวณใหม่ตามสูตรสำหรับ 3 ขนาดปุ่ม เลื่อนเข้ามาจากขอบมนอีกนิด

## รอบ 14a — สถานะว่างกลาง `Empty` (2026-11-11)

- ย้ายกล่องเส้นประ `<p className="… border-dashed … text-center">` ที่เขียนเองทุกหน้า (~35 จุด: attendance · sessions · summaries · notifications · crm · transport · settings · calendar summary · session/student sheet · liff ฯลฯ) เป็น `<Empty>` เดียว → ระยะ/ขอบ/สีตัวอักษรเหมือนกันทั้งแอป · ตัดไอคอนเล็กในกล่องว่างของ settings/transport ออก
- ยังไม่แตะ: `DataTable empty=` (อยู่ในเซลล์ตาราง) · `Outcome` ใน inbox/cards (ไม่ใช่สถานะว่าง) · ข้อความว่างบรรทัดเดียวไม่มีกล่อง (เช่น `py-6 text-center`)

## รอบ 14b — billing/calendar ใช้ `Page` (2026-11-11)

- ตรวจแล้ว **billing ใช้ `Page` อยู่แล้ว** (import เป็น `PageShell` เพราะชื่อ `Page` ชนกับ default export) — ตารางสถานะในเอกสารล้าสมัย · calendar เปลี่ยน `div.space-y-4` → `Page` + `className="max-w-none"` (บอร์ดต้องเต็มความกว้าง ตามข้อ "layout เฉพาะ") · ระยะห่างเท่าเดิม (`space-y-4`)

## รอบ 16 — จานสี identity ย้ายเข้า `tags.ts` (2026-11-11)

- เพิ่มใน `tags.ts`: `HUE_DOT` (จุด/แถบทึบต่อ hue) · `cycleChip(n)` / `idChip(id)` (วนสีให้ของที่ไม่มีความหมายในตัว) · `HOLIDAY_TONE` (วันหยุดตามแบรนด์: text/bg/bar/swatch) · `WEEKDAY_TONE` (สีวัน อา.–ส.)
- ใช้แทนของเดิม + **ตัด `ds-exception` ออก 4 กลุ่ม:** `BUNDLE_TONES` (billing) · `VAN_TONES` (transport/labels) · `ZONE_DOT` (zone-map) · `SCOPE_*` + legend (holiday-planner, 5 จุด) · `DAY_TONE` (week-teacher-board)
- ⚠ **สีรถเปลี่ยนเล็กน้อย:** รถใช้วงจรเดียวกับ bundle (ฟ้า ม่วง เขียว เหลือง กุหลาบ teal) แทนวงจรเดิมที่เรียงต่างกัน + ได้ dark mode จาก chip กลาง
- **ยังเป็น `ds-exception` (ตั้งใจ):** กระดาษพิมพ์ · กรอบมือถือ · doc-thumbs · `ai.tsx` (AI = ฟ้า) · noti · start-date-picker (ส้มตามเจ้าของ) · ไอคอนผู้ปกครองของคนขับ

## รอบ 15 — ปุ่มไอคอนล้วน → `size="icon-*"` (2026-11-11) — **ทำบางส่วน**

- แปลง 8 จุดที่ขนาดตรงกับ token ปุ่ม: ย้อนกลับ driver-app (`icon-lg`) · ตอบตรง/ไม่ตรง/เพิ่มเติม ใน nock-widget (`icon-xs`) · จัดการคอลัมน์ data-grid · เลื่อนรูป images ×2 · ปุ่มสนใจใน liff/catalog (`icon`) — ตัด `grid size-N place-items-center` ออกจาก className
- **รอบ 15b (ต่อทันที):** เพิ่ม size `icon-2xs` (20px) และ `icon-md` (28px) ใน `Button` แล้วแปลงปุ่มไอคอนล้วน size-5/7/8 อีก 8 จุด (โน้ตในปฏิทิน ×2 · ลบรูป · ปิด focus-banner · ย้อนกลับ parent-app ×2 · สีวิชา) · กลุ่มสลับแท็บแบบแคปซูลที่เขียนเอง 6 จุด (branch-catalog ราคา · branch-schedule · calendar summary · inbox calendar-panel · reports ×2) → `Segmented` · ชิปตัวเลือก 5 จุด (enroll · branch-catalog · student-sheet · session-sheet ×2) → `Button variant="chip"` + `aria-pressed`
- **ตั้งใจคงไว้:** ปุ่ม X เล็กในชิป (`p-0.5` ใน class-dialog/student-search) · การ์ดเลือกได้ (send-form-dialog, session-sheet ฯลฯ) · แท็บขีดเส้นใต้ · ปุ่มสีทึบเฉพาะกิจ (ปุ่มบันทึก Note, สวอตช์สี, อวาตาร์)

## รอบ 14c — `DataTable` แสดงว่างด้วย `Empty` (2026-11-11)

- แถวว่างของ `DataTable` (`empty=` หรือ "ไม่มีข้อมูล") ห่อด้วย `<Empty>` ใน cell → ทุกตารางหน้าตาเดียวกับกล่องว่างอื่น · `summaries` เลิกส่ง `<p>` เอง ส่งข้อความล้วน

## รอบ 13 — รวมปุ่ม ghost เข้า variant กลาง (2026-11-11) — **ทำบางส่วน**

- เพิ่ม `Button variant="dashed"` (ปุ่ม "เพิ่ม/ใหม่" เส้นประ) · ย้ายปุ่มที่เคยเป็น `ghost`+`inline` เข้า variant กลางตามรูปแบบ: ลิงก์ข้อความ → `link` (37) · เส้นประ → `dashed` (8) · ปุ่มพิลเส้นขอบ (ไม่ใช่ตัวเลือก) → `outline` (11)
- **ตัวเลขตอนนี้:** `chip` 30 · `row` 56 · `link` 50 · `dashed` 8 · `outline+inline` 11 · **`ghost+inline` ที่ยังตกแต่งเองเหลือ 141** (ไอคอนล้วน ~47 · พิลที่ไม่มี `aria-pressed` ~50 · ปุ่มเฉพาะกิจ: หัวใจ/สวอตช์สี/บล็อกในปฏิทิน/trigger ของ popover ~44)
- **เหตุที่ยังไม่หมด:** `ghost+inline` ตรวจด้วย eslint ไม่ได้ (เป็นแค่ className ของ `Button`) การแปลงต้องดูทีละจุดว่าเป็นตัวเลือก/ไอคอน/ปุ่มเฉพาะ — ยังเหลือทำ: ไอคอนล้วน → `size="icon-*"` · พิลตัวเลือกที่ขาด `aria-pressed` → `chip`

## รอบ 12 — Pill/KPI ผูก token สถานะ + กฎ no-raw-palette (2026-11-11)

- `HUE.red/amber/emerald.chip` (tags.ts → `Pill` + แท็กทั้งหมด) และ `KPI_TONE` (red/amber/emerald/sky) **ดึงจาก token** `danger-/warning-/success-/info-soft/-ink` แล้ว → แก้สีสถานะที่ `globals.css` ที่เดียว ป้ายและ KPI ตามทั้งแอป (ส่วน `hex` ของกราฟยังเป็นสีตรง — ค้างไว้)
- **สีบทบาทพนักงาน (ผมเลือกเอง ตามกฎ "ไม่ชน system colour"):** super_admin เทาเข้มทึบ · director ชมพู · area_manager คราม · manager ม่วง · admin teal · teacher ฟ้า · developer เทา · driver slate (เดิม admin amber / driver lime / director rose / area_manager orange)
- **`customer-picker`:** ตัวเลือกที่เลือก = สีหลัก (primary) ตามกฎ "ตัวเลือกที่เลือก" (เดิมม่วง) · ชิปประเภทลูกค้าใช้ `Button variant="chip"`
- **กฎ eslint ใหม่ `no-raw-palette`** (ใน `no-restricted-syntax` = `error`): ห้าม violet/indigo/purple/pink/orange/lime/teal/cyan/fuchsia/neutral/slate/gray/zinc/stone แบบดิบใน `app/**/*.tsx` + `components/**/*.tsx` — ใช้ token (`primary`/`special`/`muted`/สถานะ) หรือแท็กใน `tags.ts` · identity จริงต้อง `ds-exception`
- แปลง: slate/zinc → `muted` (work-state · session-meta · week-teacher-board · zone dots · reports) · ช่วงพิเศษ/นาฬิกา → `special` · ฝั่ง Dev ใน tickets → `info` · ดาวกลางสเกล → `warning` · อวาตาร์คนขับ → `muted`
- **ds-exception เพิ่ม:** กระดาษพิมพ์ (`print-document`, `print/bundle`) · กรอบมือถือ (`preview-layout`) · `doc-thumbs` · `noti` (ชนิดแจ้งเตือน) · `start-date-picker` (วันที่ผ่านไปแล้ว = ส้ม ตามเจ้าของ 2026-11-09) · ไอคอนผู้ปกครองของคนขับ · สัญลักษณ์วันหยุดแบรนด์
- **ไม่ถูกตรวจ:** ไฟล์ `.ts` (`tags.ts` · `subject-color.ts` · `transport/zone-map` ฯลฯ — เป็นจานสี identity ตั้งใจ) และ `components/ui/**`

## รอบ 11 — token `special` (2026-11-11)

- `globals.css`: `--special` / `--special-soft` / `--special-ink` (ม่วง) + `bg-/text-/border-special…` ใน `@theme` · light `#ede9fe`/`#5b21b6` · dark `#2e1065`/`#ddd6fe` (ตรวจ computed style ทั้งสองธีมแล้ว)
- ความหมาย = **เครดิต/ส่วนลด · โน้ต/ประเมิน · คาบพิเศษ/สอบวัดระดับ/ลาพักยาว · รอดำเนินการ/รอยืนยัน · Bundle/แพ็กพิเศษ · ถึงแล้ว (คนขับ)**
- ย้ายเข้า token แล้ว: `Pill`/`Kpi` tone `violet` → **`special`** (เปลี่ยนชื่อที่ผู้เรียก 22 ไฟล์) · noti (โน้ต) · assessment-note · blocks-dialog · session-meta · session-sheet · class-card · invoice-editor/sheet · credit-notes · summaries · notifications · reports · dev-tickets · driver-app/labels (ถึงแล้ว) · ป้ายผู้ปกครองนั่งไปด้วยใน parent-requests → `busLeg.adult`
- **ยังคง violet ตั้งใจ (identity):** `tags.ts` · `subject-color.ts` · `week-teacher-board` DAY_TONE · `holiday-planner` · `labels` VAN_TONES · `billing/page` BUNDLE_TONES · `zone-map` · `send-form-dialog` (คลาสจริง) · `customer-picker` (รอเจ้าของตัดสินข้อ 3)
- **ยังไม่ขยายกฎ eslint** (จะทำรอบ 12 พร้อม palette อื่น เพราะต้องใส่ `ds-exception` ให้กลุ่ม identity ก่อน)

### ข้อค้นพบใหม่ (ยังไม่แก้)
`Pill` / `KPI_TONE` / `HUE.*.chip` สำหรับ **แดง/เหลือง/เขียว/ฟ้า ยังใช้สี Tailwind ตรงๆ** (`bg-red-100 text-red-800` …) ไม่ได้ดึงจาก token `danger-soft` / `warning-soft` / `success-soft` / `info-soft` — ต่างจาก `special` ที่ผูก token แล้ว ผลคือถ้าแก้สีสถานะใน `globals.css` ป้าย Pill และ KPI จะไม่เปลี่ยนตาม → ควรให้ `Pill`/`KPI_TONE` derive จาก token (รอบ 12)

## เจ้าของตัดสินแล้ว (2026-11-11) — ปิดข้อ F ทั้ง 3

- **F1 สีวันหยุดบริษัท = เหลือง (`warning`) ทั้งแอป** — `start-date-picker` เปลี่ยนจากแดงเป็นเหลือง ตรงกับปฏิทิน
- **F2 สีลา = เหลือง (`warning`)** — "ลา" เป็น negative แบบ warning · `tags.ts` `attendance.leave` เปลี่ยนจาก `sky` เป็น `amber` (หน้าจริงใช้เหลืองอยู่แล้ว)
- **F3 ป้ายรับ/ส่งรถ = ห้ามชน system colour (แดง/เหลือง/เขียว)** — ใหม่: tag family `busLeg` ใน `tags.ts`: รับ=ฟ้า (sky) · ส่ง=ม่วง (violet) · ทั้งคู่=เทาเข้ม (slate) · ผู้ปกครองนั่งไปด้วย=teal · ใช้ร่วมกันที่ student-sheet, transport/labels, trip-sheet, driver-app (ตัด ds-exception ของ BUS_TAG/LegTag ออกหมดแล้ว) · เหตุที่ตัด "เขียว" ของ ทั้งคู่: ชน success
- **ผลข้างเคียง:** ป้ายวันหยุด "ทั้งสองแบรนด์" (`holidayBrand.both`) จากกุหลาบ (ใกล้แดง) → คราม (indigo)

## ยังต้องทบทวน (พบตอนทำ F3 — ยังไม่ได้แก้)

`tags.ts` `role` ใช้สีที่ใกล้ system colour: `admin`=amber (ใกล้เหลือง) · `driver`=lime (ใกล้เขียว) · `director`=rose (ใกล้แดง) · `area_manager`=orange — ถ้าจะใช้กฎ "ไม่ชน system colour" กับป้ายบทบาทด้วย ต้องให้เจ้าของเลือกสีใหม่

## KPI card with a visual — `KpiV` (owner 2026-11-27)
- `Kpi` (no chart) is the card for every page. **`KpiV` = `Kpi` + a visual under it, used ONLY by the Dashboard and Reports** (`components/app/kpi-v.tsx`, visuals in `components/app/kpi-visuals.tsx`).
- A visual carries NO words — its figures live in a hover card (`TipRows`). One hue (the primary at different strengths; red only for a problem). It must answer "better or worse than what?" by drawing the comparison.
- Visuals: `PaceLines` (revenue: running total vs the previous period, faint, + optional dashed forecast) · `PlanBar` / `ShareBar` / `StageBar` (one bar split into parts — students, classes, leads; the bar is 8px with no grey track). One hue, red only for a problem. The hover card is the legend (with colour swatches). (Tried 2026-11-27 and rejected by the owner: net-change columns, funnel columns, half-ring gauge — "not pretty".)
- Order of the cards (same on both pages): รายรับ · นักเรียน · Lead · คาบ — 4 cards each. Dashboard = this month. Reports = the chosen period vs the compared one. Need Attention is NOT a card: on Reports it is an icon button (⚠ + count badge) in the page header (`AttentionButton`).
- "คาบ": Dashboard = done / total + problems (no teacher, clash) · Reports = "คาบเป็นไปตามแผน" (`domain/rules/plan-fit.ts`: leave · moved · shifted per student-seat).

## กฎมุมโค้งของการ์ด (owner 2026-12-25)

| กล่อง | token | ค่า | บนจอ (Squircle × 1.841) |
|---|---|---|---|
| เตี้ยกว่า ~125px: KPI, ช่องตัวเลข, Alert, แถวเดี่ยว | `rounded-card-sm` | 17 | ~31px |
| สูงกว่านั้น และป๊อปอัป: การ์ด, กราฟ, การ์ด Dashboard, ลิสต์ | `rounded-card` | 28 | ~52px |

- ที่มา: ด้านสั้น × 22.37% บีบในช่วง 12–28px (`radiusFor()` ใน `components/app/sizes.ts`)
- กล่องย่อยมีขอบ *ข้างใน* การ์ด ไม่ใช่การ์ด ใช้ `rounded-2xl` (18, มุมธรรมดา)
- `src/design/card-radius.test.ts` จะตกถ้ากล่อง `bg-card` เลือกรัศมีเอง
- ไม่ครอบคลุมจอผู้ปกครอง / LIFF และหน้า /kit

- เมนูป๊อปอัป (`POPUP_BOX`): เพดาน 22 และไม่เกิน 22.37% ของด้านสั้น (`popupRadius` ใน `components/app/list-row.tsx`)

- ช่องและตัวเลือกใช้ระยะชุดเดียวกับ Button (owner 2026-12-25): Select / NativeSelect / SearchBox / DateRangePicker / Segmented XS / S / M = สูง 32 / 40 / 56 · ฝั่งตัวหนังสือ 12 / 16 / 24 · ฝั่งไอคอนแคบกว่า 4 (8 / 12 / 20) · ช่องว่าง 4 / 8 / 8 · แคปซูล
- Button ทำเครื่องหมายไอคอนที่อยู่ข้างคำให้เอง (ไม่ต้องใส่ `data-icon`) · ปุ่มที่ตั้ง px/pl/pr เองใช้ค่าของตัวเอง
- ปุ่ม ✕ ของช่องค้นหา = ช่องไอคอนและระยะจากขอบเดียวกับแว่นขยาย · RangeStepper ใช้สูตรเดียวกัน (ลูกศร: ฝั่งไอคอนด้านนอก + ช่องว่างด้านใน)
