# กฎหน้าจอและด่านกันพลาด

ระบบนี้เลือกแนว **เข้มงวด**: หน้าประกอบจากสูตรและ component กลางเท่านั้น เพื่อให้แก้ที่เดียวแล้วทุกหน้าเปลี่ยนตาม

## 3 ชั้นของการประกอบหน้า

| ชั้น | อยู่ที่ | ใครใช้ |
|---|---|---|
| UI primitives | `components/ui/*` (shadcn) | ใช้ได้เฉพาะใน `components/app/*` |
| Component กลาง | `components/app/*` — `Kpi` `Pill` `SearchBox` `FilterBar` `Segmented` `DataTable` … | สูตรหน้า และ component ของโดเมน |
| สูตรหน้า (Page templates) | `ListPage` `DashboardPage` `DetailPanel` `FormPage` | `app/<route>/page.tsx` |

หน้า (`page.tsx`) **ส่งข้อมูลเข้าสูตรเท่านั้น** ไม่จัดตำแหน่ง ไม่กำหนดขนาด ไม่เขียน breakpoint

## สูตรหน้ารายการ (`ListPage`)

ลำดับตายตัว บนลงล่าง:

1. `PageHeader` — ชื่อหน้า + ปุ่มหลัก 1 ปุ่ม (ขวา)
2. `KpiRow` — 0, 2, 3, 4 หรือ 6 ใบ · คอลัมน์ตามจำนวนการ์ด (ดู `Kpi`) · มือถือย่อตัวเลขเป็น K/M
3. `FilterBar` — `SearchBox` ซ้าย (มือถือเต็มกว้าง · ≥ 640 กว้าง 260–400px) · ตัวกรองขวา · ช่อง `actions` สำหรับปุ่มเฉพาะหน้า
4. รายการ — `DataTable` (≥ `bp-sm`) / การ์ด (base)
5. `Empty` เมื่อไม่มีข้อมูล

## กฎของ component

- ห้ามรับ `className` จากหน้า (`Kpi`, `Pill`, `SearchBox`, `FilterBar`) — ความต่างทำผ่าน prop ที่กำหนดไว้ เช่น `tone`
- `Kpi`: ไอคอนบังคับ แสดงเมื่อ ≥ `bp-lg` เท่านั้น · label ตัด 2 บรรทัด + tooltip ข้อความเต็ม · ตัวเลขอยู่ระดับเดียวกันทุกใบ · ไม่มี `compact` (ความแน่นมาจากธีมของผู้ใช้)
- `SearchBox`: placeholder รูปแบบเดียว "ค้นหา{สิ่งที่ค้นหา}" เช่น "ค้นหานักเรียน / คอร์ส / ครู"
- Select ใช้ `NativeSelect` (ใช้บน iPad/มือถือดีกว่า)
- ช่องกรอกทุกชนิดตัวอักษร 16px บนมือถือ (กัน iPhone ซูม) · 14px ตั้งแต่ 640
- ใช้ `render` prop แทน `asChild` (Base UI)

## Negative actions (ลบ / archive)

- record ว่าง (ไม่มีประวัติ) → ลบจริงได้ ผ่าน `MathGate` (โจทย์บวก/ลบเลขหลักเดียว) ก่อน
- record มีประวัติ → Archive (ซ่อน + Restore ได้)
- ลบไม่ได้ → ห้ามเป็นปุ่มเทาเฉยๆ บอกเหตุผล + เสนอ Archive

## ด่านกันพลาด (lint)

กฎเหล่านี้ทำให้ Claude Code และ Dev รู้ตั้งแต่ตอนเขียน ไม่ต้องรอตรวจจาก screenshot:

**สถานะ (2026-11-11):** ไล่โค้ดเก่าเข้ากฎครบ 4 เรื่อง (สีสถานะ 694 · controls ดิบ 329 · px 44 · breakpoint 29 = 1,096 จุด) ทุกกฎเป็น `error` ถาวร — รัน `npx eslint src` ให้ 0 ก่อน commit

| กฎ | ห้าม | ใช้แทน |
|---|---|---|
| `no-raw-controls` | `<button>` `<input>` `<textarea>` `<select>` ใน `app/` และ `components/<domain>/` | `Button` `Input` `Textarea` `NativeSelect` |
| `no-ui-in-pages` | import `@/components/ui/*` จาก `app/**/page.tsx` | component กลาง / สูตรหน้า |
| `no-px-text` | `text-[Npx]` และขนาด `[Npx]` อื่นๆ | `text-2xs` `text-xs` … และ spacing scale |
| `no-adhoc-breakpoints` | `md:` `xl:` ทุกที่ · breakpoint ใดๆ ใน `page.tsx` | component กลางจัดการเอง |
| `no-hardcoded-status-color` | `bg-emerald-*` `bg-red-*` ฯลฯ นอก `tags.ts` / `badges.tsx` | `Pill tone=` / `tagChip()` |
| `no-search-icon` | วาง `SearchIcon` เองแบบ absolute | `SearchBox` |

### ข้อยกเว้น

หลุดสูตรได้เมื่อจำเป็นจริง ต้องเขียน `// ds-exception: <เหตุผล>` บนบรรทัดนั้น lint จึงยอมผ่าน ข้อยกเว้นทั้งหมดนับได้ด้วยการค้นหาคำนี้

**กฎ 3 ครั้ง**: ข้อยกเว้นแบบเดียวกันเกิด 3 หน้า → ยกขึ้นเป็นความสามารถของ component หรือสูตร แล้วลบข้อยกเว้นทิ้ง

## หลัก UX (สรุปจากที่เจ้าของแก้มาหลายเดือน)

1. หนึ่งหน้า = หนึ่งหน้าที่ — ภาพรวมแยกจากรายละเอียด แตะเพื่อเจาะลง
2. ลำดับความสำคัญบนลงล่าง: สิ่งที่ต้องรู้ตอนนี้ → KPI → รายการ → ประวัติ (พับไว้)
3. ข้อมูลรองซ่อนในการ์ดที่กาง — แถวย่อเหลือ เวลา · ชื่อ · ลูกศร; Pill อยู่ท้ายสุด
4. ปุ่มทำการไม่โชว์รอ — เลือกก่อนว่าจะทำอะไร แล้วค่อยเห็นฟอร์ม
5. น้อยเส้น — แยกด้วยระยะห่าง ไม่ใช้กรอบซ้อนกรอบ
6. Dashboard ตอบ 1 ใน 3: Action (ต้องลงมือ) · Alert (ต้องรู้) · Pulse (สถานะเป็นกราฟ) — ที่เหลือไม่อยู่ Dashboard
