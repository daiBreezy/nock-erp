// /kit: what else changes when a size is changed, said before it is changed (owner 2026-12-24).
// Checked against the code: what reads each token of globals.css.

/** the first that matches answers; null token = the number is written in the component itself */
const REACH: [RegExp, string][] = [
  [/@/, "เฉพาะแถวแบบนี้"],
  [/^button-h-/, "Button ขนาดนี้ ทุกปุ่ม"],
  [/^select-(h|icon)/, "ช่องเลือกขนาดนี้ ทุกช่อง"],
  [/^input-h$/, "ช่องกรอกทุกช่อง"],
  [/^search-/, "ช่องค้นหาทุกช่อง"],
  [/^button-(pl|pr)-/, "Button ขนาดนี้ ทุกปุ่ม"],
  [/^button-icon-(h|glyph|area-icon|tap)-/, "ปุ่มไอคอนขนาดนี้ ทุกปุ่ม"],
  [/^button-icon-area-/, "Button ขนาดนี้ที่มีไอคอน"],
  [/^button-icon-(xs|s|m)$/, "Button ขนาดนี้ ทุกปุ่ม"],
  [/^button-(icon|radius|weight)$/, "Button ทั้งแอป"],
  [/^select-/, "ช่องเลือกขนาดนี้ ทุกช่อง"],
  [/^icon-area$/, "แถวในเมนูและรายการเลือก ทั้งแอป"],
  [/^row-(h-nav|px-nav|lead-nav|area-nav)/, "เมนูด้านข้าง"],
  [/^row-/, "แถวในเมนูของ Select, Dropdown และรายการเลือก ทั้งแอป"],
  [/^field-icon$/, "ช่องค้นหาทุกช่อง"],
  [/^check-tap-/, "Checkbox และ Radio ขนาดนี้"],
  [/^switch-tap-/, "Switch ขนาดนี้"],
]
export const reachOf = (token: string | null) => (token === null ? "เฉพาะ component นี้ (ทุกจุดที่ใช้)" : REACH.find(([re]) => re.test(token))?.[1] ?? "ทุกจุดที่ใช้ค่านี้")
