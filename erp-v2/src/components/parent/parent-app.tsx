"use client"

// Parent app v1 (owner 2026-10-09) — what a parent sees inside LINE. Pure view of a ParentView: no store, no staff data,
// so the same screen runs on the parent's phone (/liff/parent) and in the staff preview (Family › ดูแบบผู้ปกครอง).
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { AI_TONE, AiIcon } from "@/components/app/ai"
import { DICT as FORM_DICT } from "@/app/liff/form/i18n"
import { addressPartsOf } from "@/domain/rules/address"
import type { AddressDraft } from "@/components/people/person-fields"
import type { HomePin } from "@/domain/types"
import { ArrowLeftIcon, SendIcon, BookOpenIcon, SunIcon, EllipsisIcon, LayoutDashboardIcon, ChevronDownIcon, CalendarOffIcon, LoaderCircleIcon, BusIcon, MapPinHouseIcon, CalendarDaysIcon, CalendarCheckIcon, TargetIcon, ThumbsUpIcon, ChevronRightIcon, DoorOpenIcon, UserIcon } from "lucide-react"
import type { ParentChild, ParentCourseSummary, ParentPeriod, ParentView } from "@/domain/rules/parent-view"
import { HUE } from "@/components/app/tags"
import { progressForSubject } from "@/domain/rules/summaries"
import { InfoTip } from "@/components/app/info-tip"
import { FilterChipGroup } from "@/components/app/filter-chip-group"
import { NativeSelect } from "@/components/app/native-select"
import { Segmented, Tabs } from "@/components/app/page-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Pill } from "@/components/app/badges"
import { subjectColor } from "@/components/app/subject-color"
import type { CatalogToken, FormLang, ParentRequest } from "@/domain/types"
import { cn } from "@/lib/utils"
import { useUiLang } from "@/lib/i18n"
import { Empty } from "@/components/app/empty"

// the map loads only when a parent opens "ปักหมุดบ้าน" (Leaflet is big — the rest of the app stays light in LINE)
import type { DetailInfo } from "@/app/liff/catalog/catalog-app"
const CatalogApp = dynamic(() => import("@/app/liff/catalog/catalog-app").then((m) => m.CatalogApp), { ssr: false, loading: () => <div className="h-40 animate-pulse rounded-lg bg-muted" /> })
// the SAME address block as the LINE form / family panel (owner 2026-11-09: pin home = the parent's address, one thing)
const AddressFields = dynamic(() => import("@/components/people/person-fields").then((m) => m.AddressFields), { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-2xl bg-muted" /> })

const DICT = {
  th: {
    hello: "สวัสดีค่ะ", schedule: "ตารางเรียน", summaries: "สรุปการเรียน", attendance: "การเข้าเรียน", bus: "รถรับส่ง",
    next: "คาบถัดไป", noClass: "ยังไม่มีคาบเรียนใน 30 วันข้างหน้า", packages: "คอร์สที่เรียนอยู่", left: (n: number, t: number) => `เหลือ ${n} / ${t} คาบ`, until: "ถึง",
    teacher: "ครู", room: "ห้อง", cancelled: "งดเรียน", pickup: "รถรับ", dropoff: "รถส่ง", busNote: "เวลารถรับ-ส่งแอดมินจะแจ้งทาง LINE",
    noSummary: "ยังไม่มีสรุปการเรียน", noAttendance: "ยังไม่มีประวัติการเข้าเรียน", noBus: "ไม่ได้ใช้รถรับส่ง", present: "มาเรียน", absent: "ขาด", leave: "ลา",
    rate: "มาเรียน", updated: "อัปเดต", today: "วันนี้", tomorrow: "พรุ่งนี้",
    courseEnd: "สรุปจบคอร์ส", newTag: "ใหม่", attendanceLabel: "การเข้าเรียน", showSessions: (n: number) => `ดูสรุปทุกคาบ (${n} คาบ)`, hideSessions: "ซ่อนสรุปทุกคาบ", readAll: "...อ่านทั้งหมด", lessText: "...ย่อข้อความ", noSessions: "ยังไม่มีสรุปรายคาบ", sessionN: (n: number) => `คาบที่ ${n}`, nextClasses: "คาบเรียนถัดไป", allCourses: "คอร์สเรียนทั้งหมด", noCourseEnd: "ยังไม่มีสรุปจบคอร์ส", lessonNotes: "สรุปรายคาบ", view: "ดูสรุปและพัฒนาการ", back: "กลับ", whole: "ทั้งคอร์ส",
    overall: "ภาพรวมพัฒนาการ", strengths: "จุดแข็ง", improve: "สิ่งที่ควรฝึกเพิ่ม", progress: "พัฒนาการ", by: "สรุปโดย",
    request: "แจ้งเรื่อง", leaveReq: "แจ้งลาหยุด", leaveReqSub: "เลือกคาบที่จะไม่มาเรียน", exitReq: "แจ้งลาออก", exitReqSub: "แจ้งหยุดเรียน · แอดมินจะติดต่อกลับ",
    pickClasses: "เลือกคาบที่จะลา", noUpcoming: "ไม่มีคาบเรียนใน 30 วันข้างหน้า", noteLabel: "หมายเหตุถึงแอดมิน (ไม่บังคับ)", send: "ส่ง", sending: "กำลังส่ง…",
    lastDay: "วันเรียนวันสุดท้าย", whyLeave: "เหตุผลที่หยุดเรียน (เลือกได้หลายข้อ)", sent: "ส่งเรื่องแล้ว — แอดมินจะยืนยันกลับทาง LINE", myRequests: "เรื่องที่แจ้งไว้",
    st_new: "รอแอดมิน", st_done: "ดำเนินการแล้ว", st_declined: "ไม่ได้ดำเนินการ", preview: "ตัวอย่าง — ไม่ได้ส่งจริง", classes: (n: number) => `${n} คาบ`,
    returnReq: "ต้องการกลับมาเรียน", returnSub: "แอดมินจะติดต่อกลับเพื่อจัดคลาสให้", startFrom: "อยากเริ่มเรียนประมาณวันที่ (ไม่บังคับ)", leftTag: "หยุดเรียน",
    leftSince: (d: string) => `หยุดเรียนตั้งแต่ ${d}`, leftNote: "ยังดูประวัติการเข้าเรียนและสรุปการเรียนได้ตามเดิม",
    homeReq: "ปักหมุดบ้าน (รถรับส่ง)", homeReqSub: "บอกตำแหน่งบ้านให้รถไปรับ-ส่งได้ถูกที่", homePick: "แตะแผนที่เพื่อปักหมุดบ้าน ลากหมุดเพื่อขยับ หรือใช้ตำแหน่งปัจจุบัน", homeNote: "จุดสังเกต / ทางเข้า", homeNotePh: "เช่น ซอย 2 บ้านหลังที่ 3 ประตูสีขาว", homeBanner: "ยังไม่มีตำแหน่งบ้านสำหรับรถรับส่ง — ช่วยปักหมุดให้หน่อยนะคะ", homeBannerBtn: "ปักหมุดบ้าน", locate: "ใช้ตำแหน่งปัจจุบัน", homeHave: "มีหมุดบ้านแล้ว — ย้ายหมุดได้ถ้าไม่ตรง",
    busReq: "ขอ / ยกเลิกรอบรถ", busReqSub: "ขอรถรับ-ส่งเพิ่ม หรือยกเลิกรอบที่ไม่ใช้", busPick: "แตะ รับ / ส่ง ของแต่ละวัน เพื่อขอเพิ่มหรือยกเลิก",
    busAdd: "ขอเพิ่ม", busCancel: "ยกเลิก", busCost: "รอบที่ขอเพิ่มคิดค่ารถในใบแจ้งหนี้รอบถัดไป · ยกเลิกรอบที่จ่ายแล้วไม่คืนเงิน", trips: (n: number) => `${n} เที่ยว`,
    adult: "ผู้ปกครอง", adultGo: "ผู้ปกครองไปด้วย", adultNote: "ผู้ปกครองนั่งรถไปด้วยได้ ไม่คิดค่ารถ (ใช้ 1 ที่นั่ง)",
    hours: (m: number) => `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60} ชม.`, more: "อื่นๆ", language: "ภาษา", statDone: "เรียนแล้ว", statPresent: "มา", statLeave: "ลา", statLeft: "เหลือ", overview: "ภาพรวม", classesHeld: "คลาสที่เรียนอยู่", everyDay: (d: string) => `ทุก ${d}`, openSchedule: "ดูตารางเรียน", noCourses: "ยังไม่มีคอร์สที่เรียนอยู่", students: (n: number) => `${n} คน`, nextShort: "ถัดไป",
    periodTitle: "ช่วงพิเศษ", periodRule: "คลาสปกติหยุดในช่วงนี้", periodSoon: (d: number) => `เริ่มอีก ${d} วัน`, periodNow: "กำลังอยู่ในช่วงนี้", periodPaused: (n: number) => `คาบที่หยุด ${n} คาบ`, periodRow: "หยุดช่วงพิเศษ",
    doneOf: "เรียนแล้ว / ทั้งหมด", leftN: (n: number) => `เหลือ ${n} คาบ`, catalog: "Catalog", catalogOff: "ยังไม่มีแคตตาล็อกของสาขานี้ — ถามแอดมินได้เลยค่ะ", pastTab: "ผ่านไปแล้ว", seq: (n: number, t: number) => `คาบที่ ${n}/${t}`, noSummaryYet: "ครูยังไม่ได้ส่งสรุปของคาบนี้", chipLeave: "แจ้งลา", chipBus: "ขอรถรับ-ส่ง",
    study: "การเรียน", all: "ทั้งหมด", upcomingH: "คาบที่จะถึง", pastH: "คาบที่ผ่านมา", manage: "แจ้งลา / รถรับ-ส่ง", leaveThis: "แจ้งลาคาบนี้", waiting: "รอแอดมิน", leaveSent: "แจ้งลาแล้ว", busSent: "ขอรถแล้ว", ridesOf: "รถรับ-ส่งของวันนั้น", pickAny: "เลือกสิ่งที่ต้องการแจ้ง", showAll: "ดูทั้งหมด", hide: "ซ่อน",
  },
  en: {
    hello: "Hello", schedule: "Schedule", summaries: "Summaries", attendance: "Attendance", bus: "School bus",
    next: "Next class", noClass: "No classes in the next 30 days", packages: "Current courses", left: (n: number, t: number) => `${n} of ${t} classes left`, until: "until",
    teacher: "Teacher", room: "Room", cancelled: "No class", pickup: "Pick-up", dropoff: "Drop-off", busNote: "Bus times will be sent on LINE by our staff",
    noSummary: "No lesson summaries yet", noAttendance: "No attendance yet", noBus: "Not using the school bus", present: "Present", absent: "Absent", leave: "Leave",
    rate: "Attended", updated: "Updated", today: "Today", tomorrow: "Tomorrow",
    courseEnd: "Course summaries", newTag: "New", attendanceLabel: "Attendance", showSessions: (n: number) => `Show every session summary (${n})`, hideSessions: "Hide session summaries", readAll: "...Read all", lessText: "...Show less", noSessions: "No session summaries yet", sessionN: (n: number) => `Session ${n}`, nextClasses: "Next classes", allCourses: "All courses", noCourseEnd: "No course summary yet", lessonNotes: "Lesson notes", view: "View summary & progress", back: "Back", whole: "Whole course",
    overall: "Overall progress", strengths: "Strengths", improve: "To improve", progress: "Progress", by: "By",
    request: "Requests", leaveReq: "Report an absence", leaveReqSub: "Pick the classes your child will miss", exitReq: "Stop studying", exitReqSub: "Let us know · our staff will call you",
    pickClasses: "Classes to miss", noUpcoming: "No classes in the next 30 days", noteLabel: "Note to our staff (optional)", send: "Send", sending: "Sending…",
    lastDay: "Last day of class", whyLeave: "Why is your child stopping? (pick any)", sent: "Sent — our staff will confirm on LINE", myRequests: "Your requests",
    st_new: "Waiting", st_done: "Done", st_declined: "Not done", preview: "Preview — nothing is sent", classes: (n: number) => `${n} class${n > 1 ? "es" : ""}`,
    returnReq: "Come back to study", returnSub: "Our staff will call to arrange a class", startFrom: "Would like to start around (optional)", leftTag: "Stopped",
    leftSince: (d: string) => `Stopped studying since ${d}`, leftNote: "Attendance and lesson summaries are still here",
    homeReq: "Pin your home (school bus)", homeReqSub: "Show the bus where your home is", homePick: "Tap the map to pin your home, drag the pin to adjust, or use your current location", homeNote: "Landmark / way in", homeNotePh: "e.g. Soi 2, 3rd house, white gate", homeBanner: "We don't have your home location for the bus yet — please pin it", homeBannerBtn: "Pin home", locate: "Use my location", homeHave: "Your home is pinned — move the pin if it's off",
    busReq: "Add / cancel bus rides", busReqSub: "Ask for extra pick-ups / drop-offs, or cancel ones you don't need", busPick: "Tap Pick-up / Drop-off on a day to add or cancel it",
    busAdd: "Add", busCancel: "Cancel", busCost: "Extra rides are charged on the next invoice · paid rides you cancel aren't refunded", trips: (n: number) => `${n} ride${n > 1 ? "s" : ""}`,
    adult: "Parent", adultGo: "Parent rides along", adultNote: "A parent can ride along for free (takes 1 seat)",
    hours: (m: number) => `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60} h`, more: "More", language: "Language", statDone: "Done", statPresent: "Present", statLeave: "Leave", statLeft: "Left", overview: "Overview", classesHeld: "Weekly classes", everyDay: (d: string) => `Every ${d}`, openSchedule: "Open schedule", noCourses: "No courses yet", students: (n: number) => `${n} children`, nextShort: "Next",
    periodTitle: "Special period", periodRule: "Regular classes pause in this period", periodSoon: (d: number) => `Starts in ${d} days`, periodNow: "Happening now", periodPaused: (n: number) => `${n} classes paused`, periodRow: "Paused · special period",
    doneOf: "Done / total classes", leftN: (n: number) => `${n} left`, catalog: "Catalog", catalogOff: "No catalog for this branch yet — please ask our staff", pastTab: "Past", seq: (n: number, t: number) => `Class ${n}/${t}`, noSummaryYet: "No summary sent for this class yet", chipLeave: "Absence", chipBus: "Bus",
    study: "Learning", all: "All", upcomingH: "Upcoming classes", pastH: "Past classes", manage: "Absence / bus", leaveThis: "Report absence for this class", waiting: "Waiting", leaveSent: "Absence sent", busSent: "Bus asked", ridesOf: "Bus on that day", pickAny: "Pick what to send", showAll: "Show all", hide: "Hide",
  },
  ja: {
    hello: "こんにちは", schedule: "時間割", summaries: "授業レポート", attendance: "出欠", bus: "送迎バス",
    next: "次の授業", noClass: "30日以内の授業はありません", packages: "受講中のコース", left: (n: number, t: number) => `残り ${n} / ${t} 回`, until: "まで",
    teacher: "講師", room: "教室", cancelled: "休講", pickup: "お迎え", dropoff: "お送り", busNote: "送迎時間はスタッフからLINEでお知らせします",
    noSummary: "授業レポートはまだありません", noAttendance: "出欠の記録はまだありません", noBus: "送迎バスの利用なし", present: "出席", absent: "欠席", leave: "お休み",
    rate: "出席率", updated: "更新", today: "今日", tomorrow: "明日",
    courseEnd: "コース修了レポート", newTag: "新着", attendanceLabel: "出席状況", showSessions: (n: number) => `各回のまとめを見る（${n}回分）`, hideSessions: "各回のまとめを閉じる", readAll: "…すべて読む", lessText: "…閉じる", noSessions: "授業ごとのまとめはまだありません", sessionN: (n: number) => `第${n}回`, nextClasses: "次の授業", allCourses: "受講中のコース", noCourseEnd: "コース修了レポートはまだありません", lessonNotes: "授業レポート", view: "レポートと成長を見る", back: "戻る", whole: "コース全体",
    overall: "全体の成長", strengths: "得意なところ", improve: "練習したいところ", progress: "成長の記録", by: "担当",
    request: "連絡", leaveReq: "お休みの連絡", leaveReqSub: "お休みする授業を選んでください", exitReq: "退会の連絡", exitReqSub: "スタッフからご連絡します",
    pickClasses: "お休みする授業", noUpcoming: "30日以内の授業はありません", noteLabel: "スタッフへのメモ（任意）", send: "送信", sending: "送信中…",
    lastDay: "最後の授業日", whyLeave: "退会の理由（複数選択可）", sent: "送信しました — スタッフがLINEでご連絡します", myRequests: "送信した連絡",
    st_new: "確認待ち", st_done: "対応済み", st_declined: "対応なし", preview: "プレビュー（送信されません）", classes: (n: number) => `${n}回`,
    returnReq: "再入会したい", returnSub: "スタッフからクラスのご相談のご連絡をします", startFrom: "再開希望日（任意）", leftTag: "退会",
    leftSince: (d: string) => `${d}から休会中`, leftNote: "出欠と授業レポートは引き続きご覧いただけます",
    homeReq: "自宅の位置（送迎）", homeReqSub: "送迎車が迷わないよう自宅の位置を送る", homePick: "地図をタップして自宅にピン、ドラッグで調整、または現在地を使用", homeNote: "目印／入り口", homeNotePh: "例：ソイ2、3軒目、白い門", homeBanner: "送迎用の自宅の位置がまだありません — ピンを立ててください", homeBannerBtn: "自宅にピン", locate: "現在地を使う", homeHave: "自宅のピンは登録済み — ずれていれば動かせます",
    busReq: "送迎の追加／キャンセル", busReqSub: "送迎の追加依頼、または不要な便のキャンセル", busPick: "日ごとに「お迎え／お送り」をタップして追加・キャンセル",
    busAdd: "追加", busCancel: "キャンセル", busCost: "追加分は次回の請求書に加算・支払い済みの便のキャンセルは返金なし", trips: (n: number) => `${n}便`,
    adult: "保護者", adultGo: "保護者も同乗", adultNote: "保護者の同乗は無料です（1席使用）",
    hours: (m: number) => `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60}時間`, more: "その他", language: "言語", statDone: "受講", statPresent: "出席", statLeave: "欠席", statLeft: "残り", overview: "概要", classesHeld: "通っているクラス", everyDay: (d: string) => `毎週${d}`, openSchedule: "時間割を見る", noCourses: "受講中のコースはありません", students: (n: number) => `${n}名`, nextShort: "次回",
    periodTitle: "特別期間", periodRule: "この期間は通常クラスが休止します", periodSoon: (d: number) => `あと${d}日で開始`, periodNow: "実施中", periodPaused: (n: number) => `休止中の授業 ${n}回`, periodRow: "休止・特別期間",
    doneOf: "受講済み / 全体", leftN: (n: number) => `残り${n}回`, catalog: "Catalog", catalogOff: "この校舎のカタログはまだありません — スタッフにお尋ねください", pastTab: "終了", seq: (n: number, t: number) => `第${n}回/${t}`, noSummaryYet: "この授業のレポートはまだ送られていません", chipLeave: "欠席", chipBus: "送迎",
    study: "学習", all: "すべて", upcomingH: "これからの授業", pastH: "これまでの授業", manage: "欠席／送迎", leaveThis: "この授業を欠席する", waiting: "確認待ち", leaveSent: "欠席連絡済み", busSent: "送迎依頼済み", ridesOf: "その日の送迎", pickAny: "連絡する内容を選択", showAll: "すべて表示", hide: "閉じる",
  },
}

const DAYS = { th: ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], ja: ["日", "月", "火", "水", "木", "金", "土"] }
const MONTHS = { th: ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."], en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] }

function fmtDay(date: string, lang: FormLang) {
  const [y, m, d] = date.split("-").map(Number)
  const w = new Date(y, m - 1, d).getDay()
  if (lang === "ja") return `${m}月${d}日(${DAYS.ja[w]})`
  return `${DAYS[lang][w]} ${d} ${MONTHS[lang as "th" | "en"][m - 1]}`
}

type Tab = "overview" | "study" | "catalog" | "request"

/** what the parent sends — the LIFF page posts it with LINE's proof of who they are */
export type BusAsk = { date: string; pickup?: "add" | "cancel"; dropoff?: "add" | "cancel"; adult?: boolean }
export type ParentRequestInput = { kind: "leave"; studentId: string; sessionIds: string[]; note?: string } | { kind: "exit"; studentId: string; lastDate: string; reasonIds: string[]; note?: string }
  | { kind: "bus"; studentId: string; bus: BusAsk[]; note?: string }
  | { kind: "return"; studentId: string; startDate?: string; note?: string }
  | { kind: "home"; studentId: string; home: Pick<HomePin, "lat" | "lng"> & Partial<HomePin>; note?: string }

/** `framed` = inside the staff preview's phone frame: the tab bar sticks to the frame, not the browser window */
export function ParentApp({ view, lang: initialLang, today, framed, openCourseSummary, onRequest, requests, openAction, catalogPreview }: { view: ParentView; lang?: FormLang; today: string; framed?: boolean
  /** staff preview: the branch catalog built from this browser's data (a parent's phone uses view.catalogToken) */
  catalogPreview?: CatalogToken
  /** opened from the สรุปจบคอร์ส LINE message (…&cs=<id>) — go straight to it */
  openCourseSummary?: string
  /** แจ้งลา / แจ้งลาออก (owner 2026-10-14) — unset in the staff preview (the forms show, nothing is sent) */
  onRequest?: (input: ParentRequestInput) => Promise<{ ok: boolean; error?: string }>
  requests?: ParentRequest[]
  /** rich menu deep link (…&act=leave|exit|bus|home) */
  openAction?: "leave" | "exit" | "bus" | "home" }) {
  const brand = view.children[0]?.brand ?? "nockacademy"
  // Japanese families at Liclass open in Japanese, everyone else in Thai — the chip switches any time
  const [lang, setLang] = useState<FormLang>(initialLang ?? (brand === "liclass" && /[\u3040-\u30ff\u4e00-\u9fff]/.test(view.familyName) ? "ja" : "th"))
  const opened = openCourseSummary ? view.children.find((c) => c.courseSummaries?.some((x) => x.id === openCourseSummary)) : undefined
  const [childId, setChildId] = useState(opened?.id ?? (view.children.length > 1 ? "" : view.children[0]?.id ?? ""))
  const paid = view.paid !== false
  const [tab, setTab] = useState<Tab>(!paid ? "catalog" : opened || openAction === "leave" || openAction === "bus" ? "study" : openAction === "exit" || openAction === "home" ? "request" : "overview")
  const [ask, setAsk] = useState(paid ? openAction : undefined)
  // an unpaid family only sees Catalog + อื่นๆ — whatever tab state says
  const cur: Tab = paid || tab === "catalog" || tab === "request" ? tab : "catalog"
  // the catalog speaks the parent app's language
  useEffect(() => { useUiLang.getState().setLang(lang) }, [lang])
  // owner 2026-11-06: Overview = every child · course · weekly class; tapping one drills into ตารางเรียน (child → course → class)
  const [course, setCourse] = useState("")
  const drill = (childId: string, courseId = "") => { setChildId(childId); setCourse(courseId); setTab("study"); setCsId(null) }
  const [csId, setCsId] = useState<string | null>(opened ? openCourseSummary! : null)
  const t = DICT[lang]
  const child = view.children.find((c) => c.id === childId) ?? view.children[0]
  // ตารางเรียน can show every child at once (childId "")
  const kids = childId === "" && tab === "study" ? view.children : child ? [child] : []
  const latin = lang !== "th" && !(lang === "ja" && brand === "liclass")
  const nick = (c: ParentChild) => (latin && c.nicknameEn) || c.nickname
  const family = (latin && view.familyNameEn) || view.familyName
  const tomorrow = (() => { const [y, m, d] = today.split("-").map(Number); const x = new Date(y, m - 1, d + 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}` })()
  const dayLabel = (d: string) => (d === today ? t.today : d === tomorrow ? t.tomorrow : fmtDay(d, lang))
  const usesBus = view.children.some((c) => c.busDays.length > 0)
  // owner 2026-11-06: schedule + attendance + summaries + bus are ONE page; absences and bus asks live on each class row
  // a course summary belongs to ONE child — no child tabs above it (owner 2026-11-09)
  const showChildTabs = view.children.length > 1 && !(cur === "study" && csId) && (cur === "study" || cur === "overview")
  const childTabs = showChildTabs ? (
    <Tabs className="border-b-0" value={childId} onChange={(id) => { setChildId(id); setCourse("") }} options={[{ value: "", label: t.all }, ...view.children.map((c) => ({ value: c.id, label: nick(c) }))]} />
  ) : null
  // a course summary belongs to ONE child: the header's name BECOMES the child's name with a back arrow in front (owner 2026-11-09)
  // an open Catalog course carries its back arrow on this header too (same as the course summary)
  const [catalogBack, setCatalogBack] = useState<{ back: () => void; info?: DetailInfo } | null>(null)
  const catalogOpen = cur === "catalog" || cur === "request" ? catalogBack : null // an open request form (pin home / return / exit) carries its back arrow here too
  const summaryKid = cur === "study" && csId ? view.children.find((c) => (c.courseSummaries ?? []).some((x) => x.id === csId)) : undefined
  const barBody = childTabs
  // owner 2026-11-09: the header shrinks WITH the scroll, no jump. It is sticky with a negative `top` equal to its big block, so the
  // family name + branch scroll away smoothly and the bar (small name + child tabs) stays. --p (0→1) is the scroll progress; it
  // only fades the small name in. The header's flow height never changes → no layout shift, no scroll ping-pong.
  const headerRef = useRef<HTMLElement>(null)
  const bigRef = useRef<HTMLDivElement>(null)
  const [bigH, setBigH] = useState(60)
  useEffect(() => {
    const el = headerRef.current, big = bigRef.current
    if (!el || !big) return
    const h = big.offsetHeight
    setBigH(h)
    // scroll box: the nearest scrolling ancestor (the framed preview scrolls an inner div; the real LINE page scrolls the window)
    let box: HTMLElement | null = el.parentElement
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
    let raf = 0
    const update = () => {
      raf = 0
      const top = box ? box.scrollTop : window.scrollY
      const p = Math.min(1, Math.max(0, top / Math.max(1, h)))
      el.style.setProperty("--p", String(p))
      el.dataset.stuck = p > 0.6 ? "true" : "false"
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    const target: HTMLElement | Window = box ?? window
    target.addEventListener("scroll", onScroll, { passive: true })
    return () => { target.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [])
  const tabs: { key: Tab; label: string; icon: typeof CalendarDaysIcon }[] = [
    ...(paid ? [{ key: "overview" as Tab, label: t.overview, icon: LayoutDashboardIcon }, { key: "study" as Tab, label: t.schedule, icon: CalendarDaysIcon }] : []),
    { key: "catalog", label: t.catalog, icon: BookOpenIcon },
    { key: "request", label: t.more, icon: EllipsisIcon },
  ]

  return (
    <div className={cn("mx-auto flex max-w-lg flex-col bg-background", framed ? "min-h-full" : "min-h-dvh")}>
      {/* owner 2026-11-06: no blue band, no greeting — a quiet line of who/where; the child switcher only where a child is the subject */}
      <header ref={headerRef} style={{ top: -bigH }} className="group sticky z-20 bg-background [--p:0]">
        <div ref={bigRef} className="px-4 pb-2.5 pt-4">
          {summaryKid ? (
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="icon-md" type="button" aria-label={t.back} onClick={() => setCsId(null)} className="-ml-1.5 shrink-0 rounded-full text-muted-foreground hover:bg-muted"><ArrowLeftIcon className="size-5" /></Button>
              {/* the child's name, then the family — small and light (owner 2026-11-09) */}
              <p className="min-w-0 flex-1 truncate"><span className="text-lg font-semibold">{nick(summaryKid)}</span><span className="ml-2 text-xs text-muted-foreground/70">{family}</span></p>
              <Pill tone="blue">{summaryKid.grade}</Pill>
            </div>
          ) : catalogOpen ? (
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="icon-lg" type="button" aria-label={t.back} onClick={catalogOpen.back} className="-ml-2.5 shrink-0 rounded-full text-muted-foreground hover:bg-muted"><ArrowLeftIcon className="size-5" /></Button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold">{catalogOpen.info?.title ?? family}</p>
                <p className="truncate text-xs leading-4 text-muted-foreground">{catalogOpen.info?.sub ?? `${brand === "liclass" ? "Liclass" : "NockAcademy"} · ${child?.branchName ?? ""}`}</p>
              </div>
              {catalogOpen.info && catalogOpen.info.sent > 0 && (
                <Button type="button" variant="outline" aria-expanded={catalogOpen.info.sentOpen} onClick={catalogOpen.info.toggleSent} className="h-9 shrink-0 gap-1.5 rounded-full px-3 text-xs text-success"><SendIcon className="size-3.5" />{catalogOpen.info.sentLabel} {catalogOpen.info.sent}</Button>
              )}
            </div>
          ) : <p className="truncate text-lg font-semibold">{family}</p>}
          {!catalogOpen && <p className={cn("truncate text-xs leading-4 text-muted-foreground", summaryKid && "pl-8.5")}>{brand === "liclass" ? "Liclass" : "NockAcademy"} · {child?.branchName}</p>}
        </div>
        {/* the bar that stays: small name (slides in as you scroll) + the child tabs. No tabs → the bar just hangs under the header */}
        <div className={cn("flex items-center gap-2 border-b bg-background/95 px-4 backdrop-blur", !barBody && "pointer-events-none absolute inset-x-0 top-full py-2.5 group-data-[stuck=true]:pointer-events-auto")} style={!barBody ? { opacity: "var(--p)" } : undefined}>
          {summaryKid ? (
            <Button variant="ghost" size="inline" type="button" aria-label={t.back} onClick={() => setCsId(null)} className="flex min-w-0 items-center gap-1 text-sm font-semibold"><ArrowLeftIcon className="size-4 shrink-0" /><span className="truncate">{nick(summaryKid)}</span></Button>
          ) : catalogOpen ? (
            <Button variant="ghost" size="inline" type="button" aria-label={t.back} onClick={catalogOpen.back} className="flex min-w-0 items-center gap-1 text-sm font-semibold"><ArrowLeftIcon className="size-4 shrink-0" /><span className="truncate">{catalogOpen.info?.title ?? family}</span></Button>
          ) : (
            <p className="truncate text-sm font-semibold" style={{ maxWidth: "calc(var(--p) * 34%)", opacity: "var(--p)", flexShrink: 0 }}>{family}</p>
          )}
          {barBody && <div className="min-w-0 flex-1">{barBody}</div>}
        </div>
      </header>
      {/* owner 2026-12-08: a Special Period is a slim announcement bar under the header — tap it for the details in a popup */}
      {paid && !csId && !summaryKid && !catalogOpen && <PeriodBar periods={(childId ? child?.periods : view.periods) ?? []} kids={view.children} t={t} lang={lang} today={today} nick={nick} />}

      <main className={cn("flex-1 space-y-4 p-3", catalogOpen ? "flex flex-col pb-0" : framed ? "pb-3" : "pb-24")}>
        {/* owner 2026-10-19: a family on the bus without a home pin is asked for it, wherever they are in the app */}
        {paid && usesBus && !view.home && !(cur === "request" && ask === "home") && (
          <Button variant="row" size="inline" type="button" onClick={() => { setAsk("home"); setTab("request") }} className="flex w-full items-center gap-3 rounded-lg bg-warning-soft/60 p-3 text-left text-sm text-warning-ink ring-1 ring-warning/30">
            <MapPinHouseIcon className="size-5 shrink-0" /><span className="min-w-0 flex-1">{t.homeBanner}</span>
            <span className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">{t.homeBannerBtn}</span>
          </Button>
        )}
        {!child ? null : cur === "overview" ? <Overview view={childId ? { ...view, children: view.children.filter((c) => c.id === childId) } : view} t={t} lang={lang} today={today} dayLabel={dayLabel} nick={nick} onDrill={drill} />
          : cur === "study"
          ? <Study key={childId} today={today} course={course} setCourse={setCourse} kids={kids} nick={nick} t={t} lang={lang} dayLabel={dayLabel} csId={csId} setCsId={setCsId} onRequest={onRequest} requests={requests} onReturn={() => setTab("request")} />
          : cur === "catalog" ? (view.catalogToken || catalogPreview ? <Catalog token={view.catalogToken ?? ""} preview={catalogPreview} onDetail={(b, info) => setCatalogBack(b ? { back: b, info } : null)} /> : <Empty text={t.catalogOff} />)
          : <RequestTab paid={paid} key={`${child.id}|${ask ?? ""}`} lang={lang} setLang={setLang} updatedAt={view.generatedAt} view={view} child={child} t={t} today={today} onRequest={onRequest} requests={requests} initial={ask} onDetail={(b) => setCatalogBack(b ? { back: b } : null)} />}
      </main>

      {/* owner 2026-12-08: a page you dug into carries its own CTA at the bottom — no tab bar under it */}
      {!catalogOpen && <nav className={cn("z-10 mx-auto flex w-full max-w-lg border-t bg-background/95 backdrop-blur", framed ? "sticky bottom-0" : "fixed inset-x-0 bottom-0")}>
        {tabs.map((x) => (
          <Button variant="ghost" size="inline" key={x.key} type="button" onClick={() => { setTab(x.key); setCsId(null) }} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-2xs", cur === x.key ? "font-medium text-primary" : "text-muted-foreground")}>
            <x.icon className="size-5" />{x.label}
          </Button>
        ))}
      </nav>}
    </div>
  )
}

const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000)

type T = (typeof DICT)["th"]

/** one chip look for every pick-one / toggle in the parent app — same as ShowChip / FilterChipGroup in the ERP (h-9 · pill · picked = pink outline) */
function Chip({ on, onClick, children, disabled, state }: { on?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; state?: "add" | "cancel" | "booked" }) {
  return (
    <Button variant="ghost" size="inline" type="button" aria-pressed={!!on} disabled={disabled} onClick={onClick}
      className={cn("inline-flex h-9 items-center gap-1.5 rounded-3xl border px-3 text-sm whitespace-nowrap transition-colors disabled:opacity-40",
        state === "add" ? "border-success/50 bg-success-soft font-medium text-success-ink" : state === "cancel" ? "border-danger/40 bg-danger-soft/50 text-danger line-through" : state === "booked" ? "border-info/40 bg-info-soft text-info-ink"
          : on ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted/50")}>
      {children}
    </Button>
  )
}

/** owner 2026-12-08: Special Period announcement bar — one quiet line under the header (the current / next period, +N when more), tap → a popup with every period touching the family and how many classes it stops per child */
function PeriodBar({ periods, kids, t, lang, today, nick }: { periods: ParentPeriod[]; kids: ParentChild[]; t: T; lang: FormLang; today: string; nick: (c: ParentChild) => string }) {
  const [open, setOpen] = useState(false)
  if (periods.length === 0) return null
  const days = (d: string) => Math.max(0, Math.round((Date.parse(d) - Date.parse(today)) / 86_400_000))
  const status = (p: ParentPeriod) => (p.from > today ? t.periodSoon(days(p.from)) : t.periodNow)
  const first = [...periods].sort((a, b) => a.from.localeCompare(b.from))[0]
  return (
    <>
      <Button variant="row" size="inline" type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 border-b bg-muted/50 px-4 py-1.5 text-left text-xs text-muted-foreground">
        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", HUE.teal.chip)}><SunIcon className="size-3" /></span>
        <span className="min-w-0 flex-1 truncate"><span className="font-medium text-foreground">{first.name}</span> · {fmtDay(first.from, lang)} – {fmtDay(first.to, lang)} · {status(first)}</span>
        {periods.length > 1 && <span className="shrink-0 tabular-nums">+{periods.length - 1}</span>}
        <ChevronRightIcon className="size-3.5 shrink-0" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t.periodTitle}</DialogTitle></DialogHeader>
          <div className="divide-y text-sm">
            {periods.map((p) => (
              <div key={p.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <p className="font-semibold">{p.name}</p>
                <p className="text-xs text-muted-foreground">{fmtDay(p.from, lang)} – {fmtDay(p.to, lang)} · {status(p)}</p>
                <p className="text-xs">{t.periodRule}</p>
                {kids.map((c) => { const n = c.periods.find((x) => x.id === p.id)?.paused ?? 0; return n > 0 ? <p key={c.id} className="text-xs text-muted-foreground">{nick(c)} · {t.periodPaused(n)}</p> : null })}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** owner 2026-11-06: the whole family at a glance — every child, every course (KPI card), every weekly class; each one opens ตารางเรียน on that child / course */
function Overview({ view, t, lang, today, dayLabel, nick, onDrill }: { view: ParentView; t: T; lang: FormLang; today: string; dayLabel: (d: string) => string; nick: (c: ParentChild) => string; onDrill: (childId: string, courseId?: string) => void }) {
  return (
    // owner 2026-11-06: no cards — children are told apart by ONE divider; name (big) > next classes (small nested card) > courses (name, days, 4 numbers)
    <div className="divide-y">
      {view.children.map((c) => {
        const next = c.upcoming.filter((x) => !x.cancelled).slice(0, 2)
        return (
          <section key={c.id} className="space-y-4 py-5 first:pt-1 last:pb-1">
            <Button variant="row" size="inline" type="button" onClick={() => onDrill(c.id)} className="flex w-full items-center gap-3 text-left">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-base font-semibold text-muted-foreground">{nick(c).slice(0, 1)}</span>
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{nick(c)}</span>
              <Pill tone={c.left ? "gray" : "blue"}>{c.left ? t.leftTag : c.grade}</Pill>
            </Button>
            {next.length > 0 && (
              <div className="space-y-1.5">
              <p className="px-1 text-xs font-semibold text-muted-foreground">{t.nextClasses}</p>
              <div className="overflow-hidden rounded-lg bg-card text-sm ring-1 ring-foreground/5">
                {next.map((x) => (
                  <Button variant="row" size="inline" key={x.sessionId} type="button" onClick={() => onDrill(c.id, x.courseId)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left">
                    <span className={cn("w-14 shrink-0 text-xs", x.date === today ? "font-medium text-danger" : "text-muted-foreground")}>{dayLabel(x.date)}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{x.start}</span>
                    <span className="min-w-0 flex-1 truncate">{x.subjects.join(" + ")}</span>
                  </Button>
                ))}
              </div>
              </div>
            )}
            {c.left ? <p className="text-xs text-muted-foreground">{t.leftSince(fmtDay(c.left.since, lang))}</p>
              : c.packages.length === 0 ? <p className="text-sm text-muted-foreground">{t.noCourses}</p>
              : (
                <div className="space-y-1.5">
                  <p className="px-1 text-xs font-semibold text-muted-foreground">{t.allCourses}</p>
                  <CourseRows pkgs={c.packages} t={t} lang={lang} onPick={(courseId) => onDrill(c.id, courseId)} />
                </div>
              )}
          </section>
        )
      })}
    </div>
  )
}

/**
 * owner 2026-11-06: a course is a ROW, not a KPI card — name (+ until) · its weekly days right under the name · four EQUAL stats
 * (done / present / leave / left) filling the width with hairline dividers, no colour. Same rows in Overview and ตารางเรียน.
 */
function CourseRows({ pkgs, t, lang, onPick }: { child?: ParentChild; pkgs: ParentChild["packages"]; t: T; lang: FormLang; onPick?: (courseId?: string) => void }) {
  return (
    <div className="space-y-3">
      {pkgs.map((p, i) => {
        const stats = [[t.statDone, `${p.done}/${p.sessions}`], [t.statPresent, `${p.present}`], [t.statLeave, `${p.leaves}/${p.leaveQuota}`], [t.statLeft, p.remaining != null ? `${p.remaining}` : "–"]]
        return (
          // owner ref 2026-11-06: subject tile · name + dates · link · 4 equal numbers in one outlined pill · one line per weekly class with its own progress
          // owner 2026-11-09: each course card carries its subject's light colour (the same one as the calendar) so the courses tell apart at a glance
          <section key={i} className={cn("space-y-3 rounded-2xl border p-4 shadow-sm", subjectColor(p.subject ?? "").soft)}>
            <div className="flex items-center gap-3">
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-lg text-sm font-semibold", subjectColor(p.subject ?? "").chip)}>{(p.subject ?? "?").slice(0, 2)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold">{p.course}</span>
                <span className="block truncate text-xs text-muted-foreground">{fmtDay(p.from, lang)} → {fmtDay(p.until, lang)}</span>
              </span>
              {onPick && <Button variant="link" size="inline" type="button" onClick={() => onPick(p.courseId)} className="flex shrink-0 items-center gap-0.5 text-xs text-primary">{t.openSchedule}<ChevronRightIcon className="size-3.5" /></Button>}
            </div>
            <div className="grid grid-cols-4 divide-x rounded-lg border bg-background/70 py-2 text-center">
              {stats.map(([label, value]) => (
                <div key={label}><p className="text-lg leading-tight font-semibold tabular-nums">{value}</p><p className="text-2xs text-muted-foreground">{label}</p></div>
              ))}
            </div>
            {p.slots.length > 0 && (
              <ul className="space-y-1 text-sm">
                {p.slots.map((x) => (
                  <li key={`${x.weekday}${x.start}`} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate"><span className="font-medium">{t.everyDay(DAYS[lang][x.weekday])}</span> <span className="text-muted-foreground">{x.start} · {t.hours(x.minutes)}</span></span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{x.done}/{x.total}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** owner 2026-11-06: ตารางเรียน + การเข้าเรียน + สรุปการเรียน + รถรับส่ง in one page — all children or one, all courses or one; absence / bus asks sit on each class.
 *  No KPI / course card here (that is the Overview's job); the day sits IN the row so there are no day headings (owner: "กินพื้นที่มากเกินไป"). */
function Study({ today, course, setCourse, kids, nick, t, lang, dayLabel, csId, setCsId, onRequest, requests, onReturn }: {
  today: string; course: string; setCourse: (id: string) => void; kids: ParentChild[]; nick: (c: ParentChild) => string; t: T; lang: FormLang; dayLabel: (d: string) => string; csId: string | null; setCsId: (id: string | null) => void
  onRequest?: (input: ParentRequestInput) => Promise<{ ok: boolean; error?: string }>; requests?: ParentRequest[]; onReturn: () => void
}) {
  // owner 2026-11-09: the course summaries have their own segment (ทั้งหมด · ผ่านไปแล้ว · สรุปจบคอร์ส) — not on the Overview, not at the foot of the schedule
  const [view, setView] = useState<"all" | "past" | "ends">(csId ? "ends" : "all")
  const open = csId ? kids.flatMap((k) => k.courseSummaries ?? []).find((x) => x.id === csId) : undefined
  if (open) return <CourseEnd cs={open} t={t} lang={lang} />
  const multi = kids.length > 1
  const courses = [...new Map(kids.flatMap((k) => k.courses).map((c) => [c.id, c])).values()]
  const many = courses.length > 1
  const inC = (x: { courseId?: string }) => !course || x.courseId === course
  const courseName = (id?: string) => courses.find((c) => c.id === id)?.name
  const tagOf = (k: ParentChild, courseId?: string) => [multi ? nick(k) : "", many && !course ? courseName(courseId) ?? "" : ""].filter(Boolean).join(" · ") || undefined
  const hasBusOf = (k: ParentChild) => k.bus || k.busDays.length > 0
  const upcoming = kids.filter((k) => !k.left).flatMap((k) => k.upcoming.filter(inC).map((c) => ({ k, c }))).sort((a, b) => (a.c.date + a.c.start).localeCompare(b.c.date + b.c.start))
  const firstOfDay = new Set<string>()
  const ends = kids.flatMap((k) => (k.courseSummaries ?? []).filter(inC))
  const key = (x: { date: string; subjects: string[] }) => `${x.date}|${x.subjects.join("+")}`
  const past = kids.flatMap((k) => {
    const sums = new Map(k.summaries.filter(inC).map((x) => [key(x), x]))
    const rows: { k: ParentChild; date: string; start: string; subjects: string[]; courseId?: string; status?: "present" | "absent" | "leave"; sum?: ParentChild["summaries"][number] }[] = k.attendance.filter(inC).map((a) => ({ ...a, k, sum: sums.get(key(a)) }))
    const used = new Set(rows.map((r) => (r.sum ? key(r.sum) : "")))
    k.summaries.filter(inC).filter((x) => !used.has(key(x))).forEach((x) => rows.push({ k, date: x.date, start: "", subjects: x.subjects, courseId: x.courseId, sum: x }))
    return rows
  }).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))
  const only = kids.length === 1 ? kids[0] : undefined
  return (
    <>
      {only?.left && (
        // owner 2026-10-14: a child who left — history stays, and the family can ask to come back
        <section className="space-y-2 rounded-lg bg-card ring-1 ring-foreground/5 p-4 text-center shadow-sm">
          <p className="font-medium">{t.leftSince(fmtDay(only.left.since, lang))}</p>
          <p className="text-sm text-muted-foreground">{t.leftNote}</p>
          <Button className="mx-auto mt-1" onClick={onReturn}>{t.returnReq}</Button>
        </section>
      )}
      {many && <FilterChipGroup layout="scroll" value={course} onChange={setCourse} options={[{ value: "", label: t.all }, ...courses.map((c) => ({ value: c.id, label: c.name }))]} />}
      <Segmented className="w-full [&>button]:flex-1" label={t.schedule} value={view} onChange={setView} options={[{ value: "all", label: t.all }, { value: "past", label: `${t.pastTab} ${past.length}` }, { value: "ends", label: `${t.courseEnd} ${ends.length}` }]} />
      {view === "all" && (
        <>
          {upcoming.length === 0 ? <Empty text={t.noClass} /> : (
            <div className="space-y-1.5">
              {upcoming.map(({ k, c }) => {
                const d = `${k.id}|${c.date}`
                const first = !firstOfDay.has(d)
                firstOfDay.add(d)
                return <ClassCard key={`${k.id}${c.sessionId}`} isToday={c.date === today} dayText={dayLabel(c.date)} c={c} first={first} child={k} t={t} hasBus={hasBusOf(k)} tag={tagOf(k, c.courseId)} onRequest={onRequest} requests={requests} />
              })}
            </div>
          )}
        </>
      )}
      {view === "past" && (past.length === 0 ? <Empty text={t.noAttendance} /> : (
        <ul className="space-y-1.5">
          {past.map((r, i) => <PastRow key={`${r.k.id}${r.date}${r.start}${i}`} r={r} t={t} lang={lang} tag={tagOf(r.k, r.courseId)} />)}
        </ul>
      ))}
      {view === "ends" && (ends.length === 0 ? <Empty text={t.noCourseEnd} /> : (
        <div className="space-y-2.5">
          {[...ends].sort((a, b) => (b.sentAt ?? b.to).localeCompare(a.sentAt ?? a.to)).map((x) => {
            const owner = kids.find((k) => (k.courseSummaries ?? []).some((c) => c.id === x.id))
            const fresh = daysBetween(x.sentAt?.slice(0, 10) ?? x.to, today) <= 30
            return (
              <CourseSummaryCard key={x.id} cs={x} t={t} lang={lang} prefix={multi && owner ? `${nick(owner)} · ` : undefined} fresh={fresh} onOpen={() => setCsId(x.id)}>
                {/* the reading drops under the title — full width — 3 lines only */}
                <span className="mt-3 line-clamp-3 text-sm text-muted-foreground">{x.overallProgress.replace(/\s*\n\s*/g, " ")}</span>
                <span className="mt-2 flex items-center gap-0.5 text-xs font-medium text-primary">{t.view}<ChevronRightIcon className="size-3.5" /></span>
              </CourseSummaryCard>
            )
          })}
        </div>
      ))}
    </>
  )
}

function PastRow({ r, t, lang, tag }: { r: { date: string; start: string; subjects: string[]; status?: "present" | "absent" | "leave"; sum?: { teacher: string; text: string; detail?: string } }; t: T; lang: FormLang; tag?: string }) {
  const [open, setOpen] = useState(false)
  const tone = { present: "green", absent: "red", leave: "amber" } as const
  return (
    // owner 2026-11-09: collapsed = the quiet grey "past" row; OPEN = it turns into a white card with a coloured ring and a filled chevron — the
    // two states must be told apart at a glance
    <li className={cn("overflow-hidden rounded-2xl transition-colors", open ? "bg-card text-foreground shadow-sm ring-1 ring-primary/30" : "bg-muted/70 text-muted-foreground")}>
      <Button variant="row" size="inline" type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
        <span className="w-24 shrink-0">
          <span className="block truncate text-xs">{fmtDay(r.date, lang)}</span>
          <span className="block whitespace-nowrap text-sm font-semibold tabular-nums">{r.start || "–"}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-medium break-words">{r.subjects.join(" + ")}</span>
          {tag && <span className="block truncate text-xs">{tag}</span>}
        </span>
        {r.status && <Pill tone={tone[r.status]}>{t[r.status]}</Pill>}
        <span className={cn("grid size-7 shrink-0 place-items-center self-center rounded-full", open ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground")}>
          <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
        </span>
      </Button>
      {open && (
        <div className="space-y-2.5 border-t px-4 pb-4 pt-3">
          {/* no icons — one meta line, then the summary: a written one is a soft block (long text cut at 10 lines with an inline "...อ่านทั้งหมด"),
              a missing one a dashed, quiet line — the two must not look alike */}
          {(r.sum?.teacher || tag) && <p className="text-xs text-muted-foreground">{[r.sum?.teacher && `${t.teacher} ${r.sum.teacher}`, tag].filter(Boolean).join(" · ")}</p>}
          {r.sum ? (
            <div className="rounded-xl bg-muted/50">
              {r.sum.detail && <p className="px-3 pt-3 text-xs font-semibold text-foreground">{r.sum.detail}</p>}
              <ClampedParagraphs className="p-3" paras={r.sum.text.split("\n").map((x) => x.trim()).filter(Boolean).map((text) => ({ subject: "", text }))} showSubject={false} readAll={t.readAll} less={t.lessText} />
            </div>
          ) : <p className="rounded-xl border border-dashed px-3 py-2 text-xs italic text-muted-foreground">{t.noSummaryYet}</p>}
        </div>
      )}
    </li>
  )
}

type Ride = { pickup?: "add" | "cancel"; dropoff?: "add" | "cancel"; adult?: boolean }

/** one class ahead — and the two things a parent does with it: report an absence, ask for / cancel its bus ride */
function ClassCard({ dayText, isToday, c, first, child, t, hasBus, tag, onRequest, requests }: {
  dayText: string; isToday: boolean; c: ParentChild["upcoming"][number]; first: boolean; child: ParentChild; t: T; hasBus: boolean; tag?: string
  onRequest?: (input: ParentRequestInput) => Promise<{ ok: boolean; error?: string }>; requests?: ParentRequest[]
}) {
  const [open, setOpen] = useState(false)
  const [act, setAct] = useState<"leave" | "bus" | null>(null)
  const [leave, setLeave] = useState(false)
  const [ride, setRide] = useState<Ride>({})
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const mine = (requests ?? []).filter((r) => r.studentId === child.id && r.status === "new")
  const leaveWaiting = mine.some((r) => r.kind === "leave" && r.sessions?.some((x) => x.date === c.date && x.start === c.start))
  const busWaiting = mine.some((r) => r.kind === "bus" && r.bus?.some((x) => x.date === c.date))
  const booked: { pickup: boolean; dropoff: boolean; adult?: boolean } = child.busDays.find((b) => b.date === c.date) ?? { pickup: false, dropoff: false }
  const rides = (leg: "pickup" | "dropoff") => (ride[leg] === "add" ? true : ride[leg] === "cancel" ? false : booked[leg])
  const toggle = (leg: "pickup" | "dropoff") => setRide((r) => ({ ...r, [leg]: r[leg] ? undefined : booked[leg] ? "cancel" : "add" }))
  const canAdult = rides("pickup") || rides("dropoff")
  const rideChanged = !!(ride.pickup || ride.dropoff || (ride.adult && canAdult))
  const ready = (leave && !leaveWaiting) || rideChanged
  const canAct = !c.cancelled
  const courseLabel = child.courses.find((x) => x.id === c.courseId)?.name
  const send = async () => {
    if (!onRequest) return
    setBusy(true)
    let r: { ok: boolean; error?: string } = { ok: true }
    if (leave && !leaveWaiting) r = await onRequest({ kind: "leave", studentId: child.id, sessionIds: [c.sessionId], note })
    if (r.ok && rideChanged) r = await onRequest({ kind: "bus", studentId: child.id, bus: [{ date: c.date, ...ride, adult: canAdult ? ride.adult : undefined }], note })
    setBusy(false)
    setMsg(r.ok ? { ok: true, text: t.sent } : { ok: false, text: r.error ?? "ส่งไม่สำเร็จ" })
    if (r.ok) { setLeave(false); setRide({}); setNote(""); setAct(null); setOpen(false) }
  }
  return (
    <article className={cn("rounded-lg bg-card shadow-sm ring-1 ring-foreground/5", c.cancelled && "opacity-60")}>
      {/* owner 2026-11-06: day over time on the left (fixed column) · subject (may wrap to 2 lines) with who / which course under it · the card grows with long text */}
      <Button variant="row" size="inline" type="button" aria-expanded={open} onClick={() => { setOpen(!open); setMsg(null) }} className="flex w-full items-start gap-3 px-3 py-2.5 text-left">
        <span className="w-24 shrink-0">
          <span className={cn("block truncate text-sm font-semibold", isToday && "text-danger")}>{dayText}</span>
          <span className="block whitespace-nowrap text-xs tabular-nums text-muted-foreground">{c.start}–{c.end}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("line-clamp-2 text-sm font-medium break-words", c.cancelled && "line-through")}>{c.subjects.join(" + ")}</span>
          {tag && <span className="block truncate text-xs text-muted-foreground">{tag}</span>}
          {c.cancelled && (c.period !== undefined
            ? <span className="block text-xs font-medium text-muted-foreground">{t.periodRow}{c.period ? ` · ${c.period}` : ""}</span>
            : <span className="block text-xs font-medium text-danger">{t.cancelled}{c.cancelReason ? ` · ${c.cancelReason}` : ""}</span>)}
          {leaveWaiting || busWaiting ? (
            <span className="mt-1 flex flex-wrap gap-1">
              {leaveWaiting && <Pill tone="amber">{t.leaveSent} · {t.waiting}</Pill>}
              {busWaiting && <Pill tone="blue">{t.busSent} · {t.waiting}</Pill>}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon className={cn("size-4 shrink-0 self-center text-muted-foreground transition-transform", open && "rotate-180")} />
      </Button>
      {msg && <p className={cn("mx-3 mb-2 rounded-lg p-2 text-xs", msg.ok ? "bg-success-soft/60 text-success-ink" : "bg-danger-soft/60 text-danger-ink")}>{msg.text}</p>}
      {open && (
        <div className="space-y-2.5 border-t px-3 pt-2.5 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            {(courseLabel || c.seq) && <Pill tone="gray" className="max-w-full"><BookOpenIcon className="size-3 shrink-0" /><span className="truncate">{[courseLabel, c.seq && t.seq(c.seq.n, c.seq.total)].filter(Boolean).join(" · ")}</span></Pill>}
            <span className="flex flex-wrap gap-1.5">
              {c.teachers.length > 0 && <Pill tone="gray" className="max-w-full"><UserIcon className="size-3 shrink-0" /><span className="truncate">{c.teachers.join(", ")}</span></Pill>}
              {c.room && <Pill tone="gray" className="max-w-full"><DoorOpenIcon className="size-3 shrink-0" /><span className="truncate">{c.room}</span></Pill>}
            </span>
          </div>
          {!c.cancelled && c.bus && <BusChips bus={c.bus} t={t} />}
          {canAct && (
            <>
          <div className="flex gap-1.5">
            {([["leave", t.chipLeave, CalendarOffIcon], ...(hasBus && first ? [["bus", t.chipBus, BusIcon]] as const : [])] as const).map(([k, label, Icon]) => (
              <Chip key={k} on={act === k} onClick={() => setAct(act === k ? null : k)}><Icon className="size-4" />{label}</Chip>
            ))}
          </div>
          {act === "leave" && (
            <label className={cn("flex w-full items-center gap-2.5 rounded-lg border p-3 text-sm", leaveWaiting ? "opacity-50" : "cursor-pointer", leave && "border-primary bg-primary/5")}>
              <Checkbox checked={leave} disabled={leaveWaiting} onCheckedChange={(v) => setLeave(!!v)} />{t.leaveThis}
            </label>
          )}
          {act === "bus" && hasBus && first && (
            <div className="space-y-2">
              <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">{t.ridesOf}<InfoTip text={`${t.busCost} · ${t.adultNote}`} /></p>
              <div className="flex flex-wrap items-center gap-2">
                {(["pickup", "dropoff"] as const).map((leg) => {
                  const want = ride[leg], on = booked[leg]
                  return (
                    <Chip key={leg} onClick={() => toggle(leg)} state={want === "add" ? "add" : want === "cancel" ? "cancel" : on ? "booked" : undefined}>
                      {want === "add" ? `+ ${t.busAdd} ` : want === "cancel" ? `${t.busCancel} ` : ""}{leg === "pickup" ? t.pickup : t.dropoff}
                    </Chip>
                  )
                })}
                {booked.adult ? <Pill tone="special">{t.adultGo}</Pill> : (
                  <Chip on={!!ride.adult && canAdult} disabled={!canAdult} onClick={() => setRide((r) => ({ ...r, adult: !r.adult }))}><UserIcon className="size-4" />{ride.adult && canAdult ? `+ ${t.adult}` : t.adult}</Chip>
                )}
              </div>
            </div>
          )}
          {act && <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.noteLabel} />}
          {act && (
            <Button className="w-full" size="lg" disabled={!ready || busy || !onRequest} onClick={send}>
              {busy && <LoaderCircleIcon className="animate-spin" />}{!onRequest ? t.preview : busy ? t.sending : t.send}
            </Button>
          )}
            </>
          )}
        </div>
      )}
    </article>
  )
}

function BusChips({ bus, t }: { bus: { pickup: boolean; dropoff: boolean; adult?: boolean }; t: T }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {bus.pickup && <Pill tone="amber"><BusIcon className="size-3" />{t.pickup}</Pill>}
      {bus.dropoff && <Pill tone="amber"><BusIcon className="size-3" />{t.dropoff}</Pill>}
      {bus.adult && <Pill tone="special"><UserIcon className="size-3" />{t.adultGo}</Pill>}
    </span>
  )
}

/** one สรุปจบคอร์ส — the summary (a Bundle per subject too) and the progress charts */
/** a section of the course summary: a small icon tile + its name (no frame around the section) */
function SectionHead({ icon: Icon, tone, text, label }: { icon: typeof TargetIcon; tone: string; text: string; label: string }) {
  // same size as the blue reading's heading (icon tile 24px + name) — the text sits UNDER it, from the card's left edge
  return <p className="flex items-center gap-2"><span className={cn("grid size-6 shrink-0 place-items-center rounded-xl", tone)}><Icon className="size-4" /></span><span className={cn("text-sm font-semibold", text)}>{label}</span></p>
}

function CourseEnd({ cs, t, lang }: { cs: ParentCourseSummary; t: T; lang: FormLang }) {
  const [only, setOnly] = useState("")
  const rows = only ? progressForSubject(cs.progress, only, cs.subjects) : cs.progress
  // simple numbers (no chart) + the week-by-week digest of the summaries the parent received
  const done = rows.filter((r) => r.attended)
  const present = done.filter((r) => r.attended === "present").length
  const leave = done.filter((r) => r.attended === "leave").length
  const absent = done.filter((r) => r.attended === "absent").length
  const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean)
    .map((l) => { const m = l.match(/^([^:：]{1,20})[:：]\s*(.*)$/); return m && cs.subjects.includes(m[1].trim()) ? { subject: m[1].trim(), text: m[2], heading: false } : { subject: "", text: l, heading: /[:：]$/.test(l) && l.length <= 40 } })
    .filter((l) => !only || l.subject === only)
  // owner 2026-11-09: each section is its own coloured card (blue reading · green strengths · amber to-improve · grey attendance), an icon tile + its name on top
  const block = (label: string, v: string, icon: typeof TargetIcon, tone: string, text: string, card: string) => {
    const ls = lines(v)
    return ls.length ? (
      <section className={cn("space-y-2 rounded-2xl px-3 pb-3 pt-3", card)}>
        <SectionHead icon={icon} tone={tone} text={text} label={label} />
        <div className="space-y-2 text-sm leading-relaxed">{ls.map((l, i) => <p key={i} className={cn(l.heading && "pt-1 font-semibold")}>{l.subject && !only && <span className={cn("mr-1.5 inline-block rounded-full px-1.5 py-0.5 align-middle text-2xs leading-none", subjectColor(l.subject).chip)}>{l.subject}</span>}{l.text}</p>)}</div>
      </section>
    ) : null
  }
  return (
    <div className="space-y-5">
      <CourseSummaryCard cs={cs} t={t} lang={lang} framed={false}>
        {cs.bundle && (
          <FilterChipGroup className="mt-2.5" layout="scroll" value={only} onChange={setOnly} options={["", ...cs.subjects].map((x) => ({ value: x, label: x || t.whole }))} />
        )}
      </CourseSummaryCard>
      {/* owner 2026-11-09: ภาพรวมพัฒนาการ = the whole course in words, in the AI blue. (The per-session summaries live in ตารางเรียน › ผ่านไปแล้ว — not repeated here.) */}
      <section className={cn("overflow-hidden rounded-2xl", AI_TONE.surface)}>
        <p className="flex items-center gap-2 px-3 pb-1 pt-3"><AiIcon className="size-6" /><span className={cn("text-sm font-semibold", AI_TONE.text)}>{t.overall}{only && ` · ${only}`}</span></p>
        {lines(cs.overallProgress).length > 0 && (
          <ClampedParagraphs className="px-3 pb-3" paras={lines(cs.overallProgress)} showSubject={!only} readAll={t.readAll} less={t.lessText} />
        )}
      </section>
      {block(t.strengths, cs.strengths, ThumbsUpIcon, "bg-success-soft text-success-ink", "text-success-ink", "bg-success-soft/60 ring-1 ring-success/30")}
      {block(t.improve, cs.toImprove, TargetIcon, "bg-warning-soft text-warning-ink", "text-warning-ink", "bg-warning-soft/60 ring-1 ring-warning/30")}
      {/* owner 2026-11-09: attendance is a plain row of numbers at the very bottom */}
      <section className="space-y-2.5 rounded-2xl bg-muted/60 px-3 pb-3 pt-3 ring-1 ring-foreground/5">
        <SectionHead icon={CalendarCheckIcon} tone="bg-background text-muted-foreground" text="text-foreground" label={t.attendanceLabel} />
        <div className="grid grid-cols-4 divide-x pl-0 text-center">
          {[[t.statDone, `${done.length}`], [t.statPresent, `${present}`], [t.statLeave, `${leave}`], [t.absent, `${absent}`]].map(([label, value]) => (
            <div key={label}><p className="text-lg leading-tight font-semibold tabular-nums">{value}</p><p className="text-2xs text-muted-foreground">{label}</p></div>
          ))}
        </div>
      </section>
    </div>
  )
}

/**
 * A long text cut at `maxLines` lines with the action INLINE at the very end of the last visible line ("…ข้อความ ...อ่านทั้งหมด") —
 * black, bold (owner 2026-11-09). The cut point is measured with a hidden copy of the text (binary search on characters), so the
 * link never drops onto a line of its own. Short texts show in full with no link.
 */
function ClampedParagraphs({ paras, showSubject, readAll, less, maxLines = 10, className }: { paras: { subject: string; text: string; heading?: boolean }[]; showSubject: boolean; readAll: string; less: string; maxLines?: number; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [cut, setCut] = useState<number | null>(null) // null = it fits, no link
  const sig = paras.map((x) => x.text).join("\u0001")
  useLayoutEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const LH = 22
    const measure = () => {
      const w = wrap.clientWidth
      if (!w) return
      const probe = document.createElement("div")
      probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${w}px;font-size:14px;line-height:${LH}px`
      wrap.parentElement?.appendChild(probe)
      const total = paras.reduce((a, x) => a + x.text.length, 0)
      const linesFor = (n: number, suffix = true) => {
        probe.replaceChildren()
        let left = n
        paras.forEach((x, i) => {
          if (left <= 0 && i > 0) return
          const part = x.text.slice(0, Math.max(0, left))
          left -= x.text.length
          const el = document.createElement("p")
          el.style.cssText = `margin:${i ? 8 : 0}px 0 0;line-height:${LH}px;font-weight:${x.heading ? 600 : 400}`
          el.textContent = part
          if (suffix && n < total && left <= 0) { el.append(" "); const b = document.createElement("span"); b.style.cssText = "font-weight:700;display:inline-block;white-space:nowrap"; b.textContent = readAll; el.append(b) }
          probe.appendChild(el)
        })
        return [...probe.children].reduce((a, c) => a + Math.round(c.getBoundingClientRect().height / LH), 0)
      }
      if (linesFor(total, false) <= maxLines) setCut(null)
      else {
        // the cut must keep the link on the SAME line as the last words: adding it may not add a line
        const ok = (n: number) => { const withLink = linesFor(n); return withLink <= maxLines && withLink === linesFor(n, false) }
        let lo = 0, hi = total - 1
        while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (linesFor(mid) <= maxLines) lo = mid; else hi = mid - 1 }
        while (lo > 0 && !ok(lo)) lo--
        setCut(lo)
      }
      probe.remove()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [sig, readAll, maxLines]) // eslint-disable-line react-hooks/exhaustive-deps
  const collapsed = cut !== null && !expanded
  // which characters of each paragraph are shown (pure — no mutation while rendering)
  const view = paras.map((x, i) => {
    const start = paras.slice(0, i).reduce((acc, y) => acc + y.text.length, 0)
    const take = collapsed ? Math.max(0, Math.min(x.text.length, cut! - start)) : x.text.length
    return { ...x, shown: x.text.slice(0, take), visible: !collapsed || i === 0 || start < cut!, last: collapsed ? start + x.text.length >= cut! && start <= cut! : i === paras.length - 1 }
  })
  const lastIdx = collapsed ? view.findIndex((v) => v.visible && v.last) : paras.length - 1
  const link = (label: string) => <Button variant="ghost" size="inline" type="button" onClick={() => setExpanded((v) => !v)} className="inline-block whitespace-nowrap font-bold text-foreground">{label}</Button>
  return (
    <div className={className}>
      <div ref={wrapRef} className="space-y-2 text-sm" style={{ lineHeight: "22px" }}>
        {view.map((x, i) => !x.visible ? null : (
          <p key={i} className={cn(x.heading && "pt-1 font-semibold")}>
            {x.subject && showSubject && <span className={cn("mr-1.5 inline-block rounded-full px-1.5 py-0.5 align-middle text-2xs leading-none", subjectColor(x.subject).chip)}>{x.subject}</span>}
            {x.shown}{i === lastIdx && cut !== null && <> {link(collapsed ? readAll : less)}</>}
          </p>
        ))}
      </div>
    </div>
  )
}

/** The course-summary card — the SAME look on the list (ตารางเรียน › สรุปจบคอร์ส) and at the top of the summary page (owner 2026-11-09):
 *  small caption, big course name, dates · teacher. The list adds the 3-line reading + link as children. No icon in front. */
function CourseSummaryCard({ cs, t, lang, prefix, fresh, onOpen, framed = true, children }: { cs: ParentCourseSummary; t: T; lang: FormLang; prefix?: string; fresh?: boolean; onOpen?: () => void; framed?: boolean; children?: React.ReactNode }) {
  const inner = (
    <>
      <span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="flex-1">{t.courseEnd}</span>{fresh && <Pill tone="red">{t.newTag}</Pill>}</span>
      <span className="mt-0.5 block text-lg font-semibold">{prefix}{cs.course}</span>
      <span className="block text-xs text-muted-foreground">{fmtDay(cs.from, lang)} – {fmtDay(cs.to, lang)}{cs.teacher && ` · ${t.by} ${cs.teacher}`}</span>
      {children}
    </>
  )
  const cls = framed ? "block w-full rounded-2xl bg-card p-4 text-left shadow-sm ring-1 ring-foreground/5" : "block w-full px-1 text-left"
  return onOpen ? <Button variant="ghost" size="inline" type="button" onClick={onOpen} className={cls}>{inner}</Button> : <section className={cls}>{inner}</section>
}

/** แจ้งลาหยุด / แจ้งลาออก (owner 2026-10-14) — goes to the office team in the ERP; the parent is told on LINE */
function RequestTab({ paid, setLang, updatedAt, view, child, t, lang, today, onRequest, requests, initial, onDetail }: {
  onDetail: (back: (() => void) | null) => void
  paid: boolean; setLang: (l: FormLang) => void; updatedAt: string
  view: ParentView; child: ParentChild; t: T; lang: FormLang; today: string
  onRequest?: (input: ParentRequestInput) => Promise<{ ok: boolean; error?: string }>; requests?: ParentRequest[]; initial?: "leave" | "exit" | "bus" | "home"
}) {
  // owner 2026-10-19: bus rides can be asked for / cancelled where the school runs a bus (Liclass, or already riding)
  const hasBus = child.bus || child.busDays.length > 0
  const [mode, setMode] = useState<"exit" | "return" | "home" | null>(child.left ? "return" : initial === "home" && !hasBus ? null : initial === "home" ? initial : null)
  // the header carries the back arrow while a form is open (owner 2026-11-09)
  useEffect(() => {
    onDetail(mode ? () => setMode(null) : null)
    return () => onDetail(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])
  // owner 2026-10-19: the house pin for the bus — starts where the school has it (if anywhere)
  const [addr, setAddr] = useState<AddressDraft>(() => ({
    location: view.home ? { lat: view.home.lat, lng: view.home.lng } : undefined, addressNote: view.home?.addressNote ?? "", address: view.home?.address ?? "",
    parts: addressPartsOf(view.home?.address, view.home?.addressParts), province: view.home?.province ?? "", postcode: view.home?.postcode ?? "",
  }))
  const homeLoc = addr.location
  const [startDate, setStartDate] = useState("")
  const [lastDate, setLastDate] = useState(child.packages.map((p) => p.until).sort().at(-1) ?? today)
  const [reasons, setReasons] = useState<string[]>([])
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const mine = (requests ?? []).filter((r) => r.studentId === child.id)
  const label = (r: { label: string; en?: string; ja?: string }) => (lang === "en" && r.en) || (lang === "ja" && r.ja) || r.label
  const submit = async () => {
    if (!onRequest || !mode) return
    setBusy(true)
    const r = await onRequest(mode === "home" ? { kind: "home", studentId: child.id, home: { ...homeLoc!, addressNote: addr.addressNote.trim() || undefined, address: addr.address.trim() || undefined, addressParts: addr.address.trim() ? addr.parts : undefined, province: addr.province.trim() || undefined, postcode: addr.postcode.trim() || undefined }, note }
      : mode === "return" ? { kind: "return", studentId: child.id, startDate: startDate || undefined, note }
      : { kind: "exit", studentId: child.id, lastDate, reasonIds: reasons, note })
    setBusy(false)
    setMsg(r.ok ? { ok: true, text: t.sent } : { ok: false, text: r.error ?? "ส่งไม่สำเร็จ" })
    if (r.ok) { setMode(null); setReasons([]); setNote(""); setStartDate("") }
  }
  const actions: (readonly ["return" | "home", string, string])[] = child.left ? [["return", t.returnReq, t.returnSub]] : hasBus ? [["home", t.homeReq, t.homeReqSub]] : []
  const ready = mode === "exit" ? !!lastDate : mode === "home" ? !!homeLoc : mode === "return"
  return (
    <div className="space-y-3">
      {msg && <p className={cn("rounded-lg p-3 text-sm", msg.ok ? "bg-success-soft/60 text-success-ink" : "bg-danger-soft/60 text-danger-ink")}>{msg.text}</p>}
      {/* owner 2026-11-06: อื่นๆ is a LIST of what you can do — language (dropdown at the right) for everyone; the rest once the family has paid */}
      {!mode && (
        <div className="divide-y overflow-hidden rounded-lg bg-card ring-1 ring-foreground/5">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="min-w-0 flex-1 font-medium">{t.language}</span>
            <NativeSelect className="w-32 shrink-0" value={lang} onChange={(e) => setLang(e.target.value as FormLang)} options={[{ value: "th", label: "ไทย" }, { value: "en", label: "English" }, { value: "ja", label: "日本語" }]} />
          </div>
          {/* owner 2026-11-16: parents can NOT stop studying from the app — they talk to the admin in the chat */}
          {paid && actions.map(([k, title, sub]) => (
            <Button variant="row" size="inline" key={k} type="button" onClick={() => { setMode(k); setMsg(null) }} className="flex w-full items-center gap-3 px-3 py-3 text-left">
              <span className="min-w-0 flex-1"><span className="block font-medium">{title}</span><span className="block truncate text-xs text-muted-foreground">{sub}</span></span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Button>
          ))}
        </div>
      )}
      {!mode ? null : (
        <section className="space-y-3">
          <p className="text-lg font-semibold">{mode === "return" ? t.returnReq : mode === "home" ? t.homeReq : t.exitReq}</p>
          {mode === "home" ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{view.home ? t.homeHave : t.homePick}</p>
              <AddressFields t={FORM_DICT[lang]} value={addr} onChange={(patch) => setAddr((x) => ({ ...x, ...patch }))} />
            </div>
          ) : mode === "return" ? (
            <div className="space-y-1.5"><Label>{t.startFrom}</Label>
              <Input type="date" min={today} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5"><Label>{t.lastDay}</Label>
                <Input type="date" min={today} value={lastDate} onChange={(e) => setLastDate(e.target.value)} />
              </div>
              {!!view.exitReasons?.length && (
                <div className="space-y-1.5"><p className="text-xs font-medium text-muted-foreground">{t.whyLeave}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {view.exitReasons.map((r) => {
                      const on = reasons.includes(r.id)
                      return <Chip key={r.id} on={on} onClick={() => setReasons(on ? reasons.filter((x) => x !== r.id) : [...reasons, r.id])}>{label(r)}</Chip>
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="space-y-1.5"><Label>{t.noteLabel}</Label>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button className="w-full" size="lg" disabled={!ready || busy || !onRequest} onClick={submit}>
            {busy && <LoaderCircleIcon className="animate-spin" />}{!onRequest ? t.preview : busy ? t.sending : t.send}
          </Button>
        </section>
      )}
      {paid && mine.length > 0 && (
        <section className="space-y-1.5">
          <p className="px-1 text-xs font-semibold text-muted-foreground">{t.myRequests}</p>
          {mine.map((r) => (
            <article key={r.id} className="rounded-lg bg-card ring-1 ring-foreground/5 p-3 text-sm shadow-sm">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 font-medium">{r.kind === "leave" ? `${t.leaveReq} · ${t.classes(r.sessions?.length ?? 0)}` : r.kind === "return" ? t.returnReq : r.kind === "bus" ? t.busReq : r.kind === "home" ? t.homeReq : `${t.exitReq} · ${fmtDay(r.lastDate!, lang)}`}</span>
<Pill tone={r.status === "new" ? "amber" : r.status === "done" ? "green" : "gray"}>{t[`st_${r.status}`]}</Pill>
              </div>
              {r.kind === "leave" && <p className="text-xs text-muted-foreground">{r.sessions?.map((x) => `${fmtDay(x.date, lang)} ${x.start}`).join(" · ")}</p>}
              {r.kind === "bus" && <p className="text-xs text-muted-foreground">{r.bus?.map((x) => `${fmtDay(x.date, lang)} ${[x.pickup && `${t.pickup} ${x.pickup === "add" ? "+" : "✕"}`, x.dropoff && `${t.dropoff} ${x.dropoff === "add" ? "+" : "✕"}`, x.adult && `+ ${t.adult}`].filter(Boolean).join(", ")}`).join(" · ")}</p>}
              {r.result && <p className="mt-1 text-xs">{r.result}</p>}
            </article>
          ))}
        </section>
      )}
      {!mode && <p className="pt-2 text-center text-2xs text-muted-foreground">{t.updated} {(() => { const g = new Date(updatedAt); return `${fmtDay(`${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, "0")}-${String(g.getDate()).padStart(2, "0")}`, lang)} ${String(g.getHours()).padStart(2, "0")}:${String(g.getMinutes()).padStart(2, "0")}` })()}</p>}
    </div>
  )
}

function Catalog({ token, preview, onDetail }: { token: string; preview?: CatalogToken; onDetail: (back: (() => void) | null, info?: DetailInfo) => void }) {
  return <div className="-mx-3 -mt-4 flex flex-1 flex-col"><CatalogApp embedded token={token} preview={preview} onDetail={onDetail} /></div>
}

