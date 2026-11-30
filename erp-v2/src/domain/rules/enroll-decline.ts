/**
 * owner 2026-11-30 — the parent opens an Enroll Form that carries an invoice. OK → pay + attach the slip + submit.
 * Not OK → "send back" from the form itself with chip reasons + an optional note; staff see it at once and fix the invoice.
 * Pure data (no UI): the parent's page words them in TH / EN / JA, staff read the Thai label.
 */
import type { FormLang } from "../types"

export interface DeclineReason { id: string; th: string; en: string; ja: string }

export const ENROLL_DECLINE_REASONS: DeclineReason[] = [
  { id: "start", th: "ต้องการแก้วันเริ่มเรียน", en: "Change the start date", ja: "開始日を変更したい" },
  { id: "days", th: "ต้องการแก้วัน/เวลาเรียน", en: "Change the class day / time", ja: "曜日・時間を変更したい" },
  { id: "course", th: "ต้องการแก้คอร์สเรียน", en: "Change the course", ja: "コースを変更したい" },
  { id: "price", th: "ราคา / ส่วนลด ไม่ตรงที่คุยกัน", en: "Price / discount is not what we discussed", ja: "料金・割引が話と違う" },
  { id: "bus", th: "ต้องการแก้รถรับส่ง", en: "Change the school bus", ja: "送迎バスを変更したい" },
  { id: "think", th: "ขอเวลาตัดสินใจก่อน", en: "I need more time to decide", ja: "もう少し検討したい" },
  { id: "other", th: "อื่นๆ", en: "Other", ja: "その他" },
]

export const declineLabel = (id: string, lang: FormLang = "th") => { const r = ENROLL_DECLINE_REASONS.find((x) => x.id === id); return r ? r[lang] : id }

/** one short Thai line for staff: "ต้องการแก้วันเริ่มเรียน, ต้องการแก้คอร์สเรียน — "หมายเหตุ"" */
export const declineSummary = (d: { reasons: string[]; note?: string }) =>
  [d.reasons.map((id) => declineLabel(id)).join(", "), d.note?.trim() ? `"${d.note.trim()}"` : ""].filter(Boolean).join(" — ")

/** "other" with no note says nothing → staff would have to guess; every other chip is enough on its own */
export const canDecline = (d: { reasons: string[]; note?: string }) => d.reasons.length > 0 && (!d.reasons.includes("other") || !!d.note?.trim())
