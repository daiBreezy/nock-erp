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
import { ArrowLeftIcon, BookOpenIcon, SunIcon, EllipsisIcon, LayoutDashboardIcon, ChevronDownIcon, CalendarOffIcon, LoaderCircleIcon, BusIcon, MapPinHouseIcon, CalendarDaysIcon, CalendarCheckIcon, TargetIcon, ThumbsUpIcon, ChevronRightIcon, ChevronUpIcon, UserIcon, XIcon, CalendarClockIcon, ClockIcon, PencilIcon, PlusIcon, CheckIcon } from "lucide-react"
import { WORK_ICON, WORK_ICON_TONE } from "@/components/app/work-state"
import type { ParentChild, ParentClassInfo, ParentCourseSummary, ParentPeriod, ParentView } from "@/domain/rules/parent-view"
import { HUE } from "@/components/app/tags"
import { progressForSubject } from "@/domain/rules/summaries"
import { InfoTip } from "@/components/app/info-tip"
import { FilterChipGroup } from "@/components/app/filter-chip-group"
import { NativeSelect } from "@/components/app/native-select"
import { RangeStepper, Tabs } from "@/components/app/page-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Pill } from "@/components/app/badges"
import { subjectColor } from "@/components/app/subject-color"
import { courseThumb } from "@/data/photos"
import type { CatalogToken, FormLang, ParentRequest } from "@/domain/types"
import { addDays } from "@/domain/dates"
import { mondayOf } from "@/domain/rules/scheduling"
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
    courseEnd: "สรุปจบคอร์ส", newTag: "ใหม่", attendanceLabel: "การเข้าเรียน", showSessions: (n: number) => `ดูสรุปทุกคาบ (${n} คาบ)`, hideSessions: "ซ่อนสรุปทุกคาบ", readAll: "...อ่านทั้งหมด", lessText: "...ย่อข้อความ", noSessions: "ยังไม่มีสรุปรายคาบ", sessionN: (n: number) => `คาบที่ ${n}`, nextClasses: "คาบเรียนถัดไป", thisWeek: "สัปดาห์นี้", weekClasses: "คาบเรียนในสัปดาห์", prevWeek: "สัปดาห์ก่อน", nextWeek: "สัปดาห์ถัดไป", noClassWeek: "ไม่มีคาบเรียนในสัปดาห์นี้", classesN: (n: number) => `${n} คาบ`, showMore: (n: number) => `ดูเพิ่มเติม (${n})`, showLess: "ย่อ", perDayHours: "ชม./วัน", allCourses: "คอร์สเรียนทั้งหมด", noCourseEnd: "ยังไม่มีสรุปจบคอร์ส", lessonNotes: "สรุปรายคาบ", view: "ดูสรุปและพัฒนาการ", back: "กลับ", whole: "ทั้งคอร์ส",
    overall: "ภาพรวมพัฒนาการ", strengths: "จุดแข็ง", improve: "สิ่งที่ควรฝึกเพิ่ม", progress: "พัฒนาการ", by: "สรุปโดย",
    request: "แจ้งเรื่อง", leaveReq: "แจ้งลาหยุด", leaveReqSub: "เลือกคาบที่จะไม่มาเรียน", exitReq: "แจ้งลาออก", exitReqSub: "แจ้งหยุดเรียน · แอดมินจะติดต่อกลับ",
    pickClasses: "เลือกคาบที่จะลา", noUpcoming: "ไม่มีคาบเรียนใน 30 วันข้างหน้า", noteLabel: "หมายเหตุถึงแอดมิน (ไม่บังคับ)", send: "ส่ง", homeSave: "บันทึกหมุดบ้าน", sending: "กำลังส่ง…",
    lastDay: "วันเรียนวันสุดท้าย", whyLeave: "เหตุผลที่หยุดเรียน (เลือกได้หลายข้อ)", sent: "ส่งเรื่องแล้ว — แอดมินจะยืนยันกลับทาง LINE", myRequests: "เรื่องที่แจ้งไว้",
    st_new: "รอแอดมิน", st_done: "ดำเนินการแล้ว", st_declined: "ไม่ได้ดำเนินการ", preview: "ตัวอย่าง — ไม่ได้ส่งจริง", classes: (n: number) => `${n} คาบ`,
    returnReq: "ต้องการกลับมาเรียน", returnSub: "แอดมินจะติดต่อกลับเพื่อจัดคลาสให้", startFrom: "อยากเริ่มเรียนประมาณวันที่ (ไม่บังคับ)", leftTag: "หยุดเรียน",
    leftSince: (d: string) => `หยุดเรียนตั้งแต่ ${d}`, leftNote: "ยังดูประวัติการเข้าเรียนและสรุปการเรียนได้ตามเดิม",
    homeReq: "ปักหมุดบ้าน (รถรับส่ง)", homeReqSub: "บอกตำแหน่งบ้านให้รถไปรับ-ส่งได้ถูกที่", homePick: "แตะแผนที่เพื่อปักหมุดบ้าน ลากหมุดเพื่อขยับ หรือใช้ตำแหน่งปัจจุบัน", homeNote: "จุดสังเกต / ทางเข้า", homeNotePh: "เช่น ซอย 2 บ้านหลังที่ 3 ประตูสีขาว", homeBanner: "ยังไม่มีตำแหน่งบ้านสำหรับรถรับส่ง — ช่วยปักหมุดให้หน่อยนะคะ", homeBannerBtn: "ปักหมุดบ้าน", locate: "ใช้ตำแหน่งปัจจุบัน", homeHave: "มีหมุดบ้านแล้ว — ย้ายหมุดได้ถ้าไม่ตรง", homeEdit: "แก้ไขหมุดบ้าน", homeAdd: "เพิ่มที่อยู่", homeUse: "ใช้อยู่", homePickHint: "แตะที่อยู่ที่ต้องการให้รถรับส่งใช้", homeName: "ชื่อที่อยู่", homeNamePh: "เช่น บ้าน, บ้านคุณยาย", homeLocalOnly: "บันทึกแล้ว — แตะที่อยู่นี้เมื่อต้องการให้รถรับส่งใช้", homeCancel: "ยกเลิก", homeWait: "รอแอดมินยืนยัน", homeNoAddr: "ยังไม่ได้ใส่ที่อยู่",
    busReq: "ขอ / ยกเลิกรอบรถ", busReqSub: "ขอรถรับ-ส่งเพิ่ม หรือยกเลิกรอบที่ไม่ใช้", busPick: "แตะ รับ / ส่ง ของแต่ละวัน เพื่อขอเพิ่มหรือยกเลิก",
    busAdd: "ขอเพิ่ม", busCancel: "ยกเลิก", busCost: "รอบที่ขอเพิ่มคิดค่ารถในใบแจ้งหนี้รอบถัดไป · ยกเลิกรอบที่จ่ายแล้วไม่คืนเงิน", trips: (n: number) => `${n} เที่ยว`,
    adult: "ผู้ปกครอง", adultGo: "ผู้ปกครองไปด้วย", adultNote: "ผู้ปกครองนั่งรถไปด้วยได้ ไม่คิดค่ารถ (ใช้ 1 ที่นั่ง)",
    hours: (m: number) => `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60} ชม.`, more: "อื่นๆ", language: "ภาษา", statDone: "เรียนแล้ว", statPresent: "มา", statLeave: "ลา", statLeft: "เหลือ", overview: "ภาพรวม", classesHeld: "คลาสที่เรียนอยู่", everyDay: (d: string) => `ทุก${d}`, openSchedule: "ดูตารางเรียน", noCourses: "ยังไม่มีคอร์สที่เรียนอยู่", students: (n: number) => `${n} คน`, nextShort: "ถัดไป",
    periodTitle: "ช่วงพิเศษ", periodRule: "คลาสปกติหยุดในช่วงนี้", periodSoon: (d: number) => `เริ่มอีก ${d} วัน`, periodNow: "กำลังอยู่ในช่วงนี้", periodPaused: (n: number) => `คาบที่หยุด ${n} คาบ`, periodRow: "หยุดช่วงพิเศษ",
    upcomingS: "กำลังจะมาถึง", liveNow: "กำลังเรียน", weekThis: "คาบเรียนสัปดาห์นี้", weekOther: "คาบเรียน",  notChecked: "ยังไม่เช็คชื่อ", hasSummaryN: "มีสรุป", noSummaryN: "ยังไม่มีสรุป", doneOf: "เรียนแล้ว / ทั้งหมด", leftN: (n: number) => `เหลือ ${n} คาบ`, catalog: "Catalog", catalogOff: "ยังไม่มีแคตตาล็อกของสาขานี้ — ถามแอดมินได้เลยค่ะ", pastTab: "ผ่านไปแล้ว", seq: (n: number, t: number) => `คาบที่ ${n}/${t}`, noSummaryYet: "ครูยังไม่ได้ส่งสรุปของคาบนี้", chipLeave: "แจ้งลา", chipBus: "ขอรถรับ-ส่ง",
    study: "การเรียน", all: "ทั้งหมด", upcomingH: "คาบที่จะถึง", pastH: "คาบที่ผ่านมา", manage: "แจ้งลา / รถรับ-ส่ง", leaveThis: "แจ้งลาคาบนี้", waiting: "รอแอดมิน", leaveSent: "แจ้งลาแล้ว", busSent: "ขอรถแล้ว", ridesOf: "รถรับ-ส่งของวันนั้น", pickAny: "เลือกสิ่งที่ต้องการแจ้ง", showAll: "ดูทั้งหมด", hide: "ซ่อน",
  },
  en: {
    hello: "Hello", schedule: "Schedule", summaries: "Summaries", attendance: "Attendance", bus: "School bus",
    next: "Next class", noClass: "No classes in the next 30 days", packages: "Current courses", left: (n: number, t: number) => `${n} of ${t} classes left`, until: "until",
    teacher: "Teacher", room: "Room", cancelled: "No class", pickup: "Pick-up", dropoff: "Drop-off", busNote: "Bus times will be sent on LINE by our staff",
    noSummary: "No lesson summaries yet", noAttendance: "No attendance yet", noBus: "Not using the school bus", present: "Present", absent: "Absent", leave: "Leave",
    rate: "Attended", updated: "Updated", today: "Today", tomorrow: "Tomorrow",
    courseEnd: "Course summaries", newTag: "New", attendanceLabel: "Attendance", showSessions: (n: number) => `Show every session summary (${n})`, hideSessions: "Hide session summaries", readAll: "...Read all", lessText: "...Show less", noSessions: "No session summaries yet", sessionN: (n: number) => `Session ${n}`, nextClasses: "Next classes", thisWeek: "This week", weekClasses: "Classes this week", prevWeek: "Previous week", nextWeek: "Next week", noClassWeek: "No classes this week", classesN: (n: number) => `${n} ${n === 1 ? "class" : "classes"}`, showMore: (n: number) => `Show more (${n})`, showLess: "Show less", perDayHours: "h/day", allCourses: "All courses", noCourseEnd: "No course summary yet", lessonNotes: "Lesson notes", view: "View summary & progress", back: "Back", whole: "Whole course",
    overall: "Overall progress", strengths: "Strengths", improve: "To improve", progress: "Progress", by: "By",
    request: "Requests", leaveReq: "Report an absence", leaveReqSub: "Pick the classes your child will miss", exitReq: "Stop studying", exitReqSub: "Let us know · our staff will call you",
    pickClasses: "Classes to miss", noUpcoming: "No classes in the next 30 days", noteLabel: "Note to our staff (optional)", send: "Send", homeSave: "Save home pin", sending: "Sending…",
    lastDay: "Last day of class", whyLeave: "Why is your child stopping? (pick any)", sent: "Sent — our staff will confirm on LINE", myRequests: "Your requests",
    st_new: "Waiting", st_done: "Done", st_declined: "Not done", preview: "Preview — nothing is sent", classes: (n: number) => `${n} class${n > 1 ? "es" : ""}`,
    returnReq: "Come back to study", returnSub: "Our staff will call to arrange a class", startFrom: "Would like to start around (optional)", leftTag: "Stopped",
    leftSince: (d: string) => `Stopped studying since ${d}`, leftNote: "Attendance and lesson summaries are still here",
    homeReq: "Pin your home (school bus)", homeReqSub: "Show the bus where your home is", homePick: "Tap the map to pin your home, drag the pin to adjust, or use your current location", homeNote: "Landmark / way in", homeNotePh: "e.g. Soi 2, 3rd house, white gate", homeBanner: "We don't have your home location for the bus yet — please pin it", homeBannerBtn: "Pin home", locate: "Use my location", homeHave: "Your home is pinned — move the pin if it's off", homeEdit: "Edit home pin", homeAdd: "Add address", homeUse: "In use", homePickHint: "Tap the address the bus should use", homeName: "Address name", homeNamePh: "e.g. Home, Grandma's", homeLocalOnly: "Saved — tap it when you want the bus to use this one", homeCancel: "Cancel", homeWait: "Waiting for admin", homeNoAddr: "No address yet",
    busReq: "Add / cancel bus rides", busReqSub: "Ask for extra pick-ups / drop-offs, or cancel ones you don't need", busPick: "Tap Pick-up / Drop-off on a day to add or cancel it",
    busAdd: "Add", busCancel: "Cancel", busCost: "Extra rides are charged on the next invoice · paid rides you cancel aren't refunded", trips: (n: number) => `${n} ride${n > 1 ? "s" : ""}`,
    adult: "Parent", adultGo: "Parent rides along", adultNote: "A parent can ride along for free (takes 1 seat)",
    hours: (m: number) => `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60} h`, more: "More", language: "Language", statDone: "Done", statPresent: "Present", statLeave: "Leave", statLeft: "Left", overview: "Overview", classesHeld: "Weekly classes", everyDay: (d: string) => `Every ${d}`, openSchedule: "Open schedule", noCourses: "No courses yet", students: (n: number) => `${n} children`, nextShort: "Next",
    periodTitle: "Special period", periodRule: "Regular classes pause in this period", periodSoon: (d: number) => `Starts in ${d} days`, periodNow: "Happening now", periodPaused: (n: number) => `${n} classes paused`, periodRow: "Paused · special period",
    upcomingS: "Upcoming", liveNow: "In class now", weekThis: "classes this week", weekOther: "classes",  notChecked: "Not checked yet", hasSummaryN: "Summary", noSummaryN: "No summary", doneOf: "Done / total classes", leftN: (n: number) => `${n} left`, catalog: "Catalog", catalogOff: "No catalog for this branch yet — please ask our staff", pastTab: "Past", seq: (n: number, t: number) => `Class ${n}/${t}`, noSummaryYet: "No summary sent for this class yet", chipLeave: "Absence", chipBus: "Bus",
    study: "Learning", all: "All", upcomingH: "Upcoming classes", pastH: "Past classes", manage: "Absence / bus", leaveThis: "Report absence for this class", waiting: "Waiting", leaveSent: "Absence sent", busSent: "Bus asked", ridesOf: "Bus on that day", pickAny: "Pick what to send", showAll: "Show all", hide: "Hide",
  },
  ja: {
    hello: "こんにちは", schedule: "時間割", summaries: "授業レポート", attendance: "出欠", bus: "送迎バス",
    next: "次の授業", noClass: "30日以内の授業はありません", packages: "受講中のコース", left: (n: number, t: number) => `残り ${n} / ${t} 回`, until: "まで",
    teacher: "講師", room: "教室", cancelled: "休講", pickup: "お迎え", dropoff: "お送り", busNote: "送迎時間はスタッフからLINEでお知らせします",
    noSummary: "授業レポートはまだありません", noAttendance: "出欠の記録はまだありません", noBus: "送迎バスの利用なし", present: "出席", absent: "欠席", leave: "お休み",
    rate: "出席率", updated: "更新", today: "今日", tomorrow: "明日",
    courseEnd: "コース修了レポート", newTag: "新着", attendanceLabel: "出席状況", showSessions: (n: number) => `各回のまとめを見る（${n}回分）`, hideSessions: "各回のまとめを閉じる", readAll: "…すべて読む", lessText: "…閉じる", noSessions: "授業ごとのまとめはまだありません", sessionN: (n: number) => `第${n}回`, nextClasses: "次の授業", thisWeek: "今週", weekClasses: "今週の授業", prevWeek: "前の週", nextWeek: "次の週", noClassWeek: "今週の授業はありません", classesN: (n: number) => `${n}コマ`, showMore: (n: number) => `もっと見る (${n})`, showLess: "閉じる", perDayHours: "時間/日", allCourses: "受講中のコース", noCourseEnd: "コース修了レポートはまだありません", lessonNotes: "授業レポート", view: "レポートと成長を見る", back: "戻る", whole: "コース全体",
    overall: "全体の成長", strengths: "得意なところ", improve: "練習したいところ", progress: "成長の記録", by: "担当",
    request: "連絡", leaveReq: "お休みの連絡", leaveReqSub: "お休みする授業を選んでください", exitReq: "退会の連絡", exitReqSub: "スタッフからご連絡します",
    pickClasses: "お休みする授業", noUpcoming: "30日以内の授業はありません", noteLabel: "スタッフへのメモ（任意）", send: "送信", homeSave: "自宅ピンを保存", sending: "送信中…",
    lastDay: "最後の授業日", whyLeave: "退会の理由（複数選択可）", sent: "送信しました — スタッフがLINEでご連絡します", myRequests: "送信した連絡",
    st_new: "確認待ち", st_done: "対応済み", st_declined: "対応なし", preview: "プレビュー（送信されません）", classes: (n: number) => `${n}回`,
    returnReq: "再入会したい", returnSub: "スタッフからクラスのご相談のご連絡をします", startFrom: "再開希望日（任意）", leftTag: "退会",
    leftSince: (d: string) => `${d}から休会中`, leftNote: "出欠と授業レポートは引き続きご覧いただけます",
    homeReq: "自宅の位置（送迎）", homeReqSub: "送迎車が迷わないよう自宅の位置を送る", homePick: "地図をタップして自宅にピン、ドラッグで調整、または現在地を使用", homeNote: "目印／入り口", homeNotePh: "例：ソイ2、3軒目、白い門", homeBanner: "送迎用の自宅の位置がまだありません — ピンを立ててください", homeBannerBtn: "自宅にピン", locate: "現在地を使う", homeHave: "自宅のピンは登録済み — ずれていれば動かせます", homeEdit: "自宅ピンを編集", homeAdd: "住所を追加", homeUse: "使用中", homePickHint: "送迎で使う住所をタップ", homeName: "住所の名前", homeNamePh: "例：自宅、祖母の家", homeLocalOnly: "保存しました — 送迎で使うときはこの住所をタップ", homeCancel: "キャンセル", homeWait: "スタッフ確認待ち", homeNoAddr: "住所は未入力です",
    busReq: "送迎の追加／キャンセル", busReqSub: "送迎の追加依頼、または不要な便のキャンセル", busPick: "日ごとに「お迎え／お送り」をタップして追加・キャンセル",
    busAdd: "追加", busCancel: "キャンセル", busCost: "追加分は次回の請求書に加算・支払い済みの便のキャンセルは返金なし", trips: (n: number) => `${n}便`,
    adult: "保護者", adultGo: "保護者も同乗", adultNote: "保護者の同乗は無料です（1席使用）",
    hours: (m: number) => `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60}時間`, more: "その他", language: "言語", statDone: "受講", statPresent: "出席", statLeave: "欠席", statLeft: "残り", overview: "概要", classesHeld: "通っているクラス", everyDay: (d: string) => `毎週${d}`, openSchedule: "時間割を見る", noCourses: "受講中のコースはありません", students: (n: number) => `${n}名`, nextShort: "次回",
    periodTitle: "特別期間", periodRule: "この期間は通常クラスが休止します", periodSoon: (d: number) => `あと${d}日で開始`, periodNow: "実施中", periodPaused: (n: number) => `休止中の授業 ${n}回`, periodRow: "休止・特別期間",
    upcomingS: "これから", liveNow: "授業中", weekThis: "今週の授業", weekOther: "授業",  notChecked: "出欠未確認", hasSummaryN: "レポートあり", noSummaryN: "レポートなし", doneOf: "受講済み / 全体", leftN: (n: number) => `残り${n}回`, catalog: "Catalog", catalogOff: "この校舎のカタログはまだありません — スタッフにお尋ねください", pastTab: "終了", seq: (n: number, t: number) => `第${n}回/${t}`, noSummaryYet: "この授業のレポートはまだ送られていません", chipLeave: "欠席", chipBus: "送迎",
    study: "学習", all: "すべて", upcomingH: "これからの授業", pastH: "これまでの授業", manage: "欠席／送迎", leaveThis: "この授業を欠席する", waiting: "確認待ち", leaveSent: "欠席連絡済み", busSent: "送迎依頼済み", ridesOf: "その日の送迎", pickAny: "連絡する内容を選択", showAll: "すべて表示", hide: "閉じる",
  },
}

const DAYS = { th: ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], ja: ["日", "月", "火", "水", "木", "金", "土"] }
/** owner 2026-12-09: whole weekday names (the course card spells the day out) */
const DAYS_FULL = { th: ["วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์"], en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], ja: ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"] }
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
  const [tab, setTab] = useState<Tab>(!paid ? "catalog" : opened ? "study" : openAction === "exit" || openAction === "home" ? "request" : "overview")
  const [ask, setAsk] = useState(paid ? openAction : undefined)
  // an unpaid family only sees Catalog + อื่นๆ — whatever tab state says
  const cur: Tab = paid || tab === "catalog" || tab === "request" ? tab : "catalog"
  // the catalog speaks the parent app's language
  useEffect(() => { useUiLang.getState().setLang(lang) }, [lang])
  // owner 2026-11-06: Overview = every child · course · weekly class; tapping one drills into ตารางเรียน (child → course → class)
  const [course, setCourse] = useState("")
  const [hl, setHl] = useState<HitClass | null>(null)
  const drill = (childId: string, courseId = "", hit?: HitClass) => { setChildId(childId); setCourse(courseId); setHl(hit ?? null); setTab("study"); setCsId(null) }
  const [csId, setCsId] = useState<string | null>(opened ? openCourseSummary! : null)
  const openCs = csId ? view.children.flatMap((k) => k.courseSummaries ?? []).find((x) => x.id === csId) : undefined
  const t = DICT[lang]
  const child = view.children.find((c) => c.id === childId) ?? view.children[0]
  const latin = lang !== "th" && !(lang === "ja" && brand === "liclass")
  const nick = (c: ParentChild) => (latin && c.nicknameEn) || c.nickname
  const family = (latin && view.familyNameEn) || view.familyName
  const tomorrow = (() => { const [y, m, d] = today.split("-").map(Number); const x = new Date(y, m - 1, d + 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}` })()
  const dayLabel = (d: string) => (d === today ? t.today : d === tomorrow ? t.tomorrow : fmtDay(d, lang))
  const usesBus = view.children.some((c) => c.busDays.length > 0)
  // owner 2026-11-06: schedule + attendance + summaries + bus are ONE page; absences and bus asks live on each class row
  // a course summary belongs to ONE child — no child tabs above it (owner 2026-11-09)
  const showChildTabs = view.children.length > 1 && cur === "overview"
  const childTabs = showChildTabs ? (
    <Tabs className="shadow-none" value={childId} onChange={(id) => { setChildId(id); setCourse("") }} options={[{ value: "", label: t.all }, ...view.children.map((c) => ({ value: c.id, label: nick(c) }))]} />
  ) : null
  // a course summary belongs to ONE child: the header's name BECOMES the child's name with a back arrow in front (owner 2026-11-09)
  // an open Catalog course carries its back arrow on this header too (same as the course summary)
  const [catalogBack, setCatalogBack] = useState<{ back: () => void; info?: DetailInfo } | null>(null)
  const catalogOpen = cur === "catalog" || cur === "request" ? catalogBack : null // an open request form (pin home / return / exit) carries its back arrow here too
  // owner 2026-12-09: a course page AND a course summary both carry the child's name with a back arrow (summary → its course page, course page → Overview)
  const summaryKid = cur === "study" && csId ? view.children.find((c) => (c.courseSummaries ?? []).some((x) => x.id === csId)) : undefined
  // owner 2026-12-09: a course page is headed like a Catalog course — back arrow · course name · who (it does not collapse, so the cover can pin right under it)
  const courseView = cur === "study" && !csId && !!child
  // owner 2026-12-09: a course page AND an open Catalog course share one header: it stays, and only shrinks (sub line goes, title smaller)
  const shrinkView = courseView || !!catalogOpen
  const goBack = () => { if (csId) setCsId(null); else setTab("overview") }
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
    const dist = shrinkView ? 40 : h // a course page's / an open Catalog course's header shrinks over its first 40px of scroll
    // scroll box: the nearest scrolling ancestor (the framed preview scrolls an inner div; the real LINE page scrolls the window)
    let box: HTMLElement | null = el.parentElement
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
    let raf = 0
    const update = () => {
      raf = 0
      const top = box ? box.scrollTop : window.scrollY
      const p = Math.min(1, Math.max(0, top / Math.max(1, dist)))
      el.style.setProperty("--p", String(p))
      el.parentElement?.style.setProperty("--p", String(p)) // the page below (a course cover) grows from a card to full width with the same progress
      el.dataset.stuck = p > 0.6 ? "true" : "false"
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    const target: HTMLElement | Window = box ?? window
    target.addEventListener("scroll", onScroll, { passive: true })
    return () => { target.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [shrinkView])
  // the page below a header that does not collapse (a course's pinned cover) sticks right under it: --hdr = the header's height
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    const root = el.parentElement
    const set = () => root?.style.setProperty("--hdr", `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // the bottom tab bar's height → --nav, so a page's own call-to-action can pin itself right above it
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = navRef.current
    const root = headerRef.current?.parentElement
    if (!root) return
    if (!el) { root.style.removeProperty("--nav"); return }
    const set = () => root.style.setProperty("--nav", `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [catalogOpen, cur])
  const tabs: { key: Tab; label: string; icon: typeof CalendarDaysIcon }[] = [
    ...(paid ? [{ key: "overview" as Tab, label: t.overview, icon: LayoutDashboardIcon }] : []),
    { key: "catalog", label: t.catalog, icon: BookOpenIcon },
    { key: "request", label: t.more, icon: EllipsisIcon },
  ]

  return (
    <div className={cn("mx-auto flex max-w-lg flex-col bg-background", framed ? "min-h-full" : "min-h-dvh")}>
      {/* owner 2026-11-06: no blue band, no greeting — a quiet line of who/where; the child switcher only where a child is the subject */}
      <header ref={headerRef} style={{ top: shrinkView ? 0 : -bigH, marginBottom: shrinkView ? "calc(var(--p) * 0.875rem)" : undefined }} className="group sticky z-20 bg-background [--p:0]">
        <div ref={bigRef} className="px-4 pb-2.5 pt-4" style={shrinkView ? { paddingTop: "calc(1rem - var(--p) * 0.5rem)", paddingBottom: "calc(0.625rem - var(--p) * 0.125rem)" } : undefined}>
          {courseView ? (
            <div className="flex items-center gap-1.5" style={{ height: "calc(2.75rem - var(--p) * 0.25rem)" }}>
              {/* scrolls → the sub line goes and the title gets smaller; the arrow keeps its size (the header keeps only what it needs) */}
              <Button variant="ghost" size="icon-lg" type="button" aria-label={t.back} onClick={goBack} className="-ml-2.5 shrink-0 rounded-full text-muted-foreground hover:bg-muted"><ArrowLeftIcon className="size-5" /></Button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold" style={{ fontSize: "calc(1.125rem - var(--p) * 0.25rem)", lineHeight: "calc(1.75rem - var(--p) * 0.5rem)" }}>{t.schedule}</p>
                <p className="truncate overflow-hidden text-xs leading-4 text-muted-foreground" style={{ maxHeight: "calc((1 - var(--p)) * 1rem)", opacity: "calc(1 - var(--p) * 1.5)" }}>{nick(child)} · {family}</p>
              </div>
            </div>
          ) : summaryKid ? (
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="icon-md" type="button" aria-label={t.back} onClick={goBack} className="-ml-1.5 shrink-0 rounded-full text-muted-foreground hover:bg-muted"><ArrowLeftIcon className="size-5" /></Button>
              {/* the child's name; the family sits on the line under it (owner 2026-12-09) */}
              <p className="min-w-0 flex-1 truncate"><span className="text-lg font-semibold">{nick(summaryKid)}</span></p>
              <Pill tone="blue">{summaryKid.grade}</Pill>
            </div>
          ) : catalogOpen ? (
            <div className="flex items-center gap-1.5" style={{ height: "calc(2.75rem - var(--p) * 0.25rem)" }}>
              <Button variant="ghost" size="icon-lg" type="button" aria-label={t.back} onClick={catalogOpen.back} className="-ml-2.5 shrink-0 rounded-full text-muted-foreground hover:bg-muted"><ArrowLeftIcon className="size-5" /></Button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold" style={{ fontSize: "calc(1.125rem - var(--p) * 0.25rem)", lineHeight: "calc(1.75rem - var(--p) * 0.5rem)" }}>{catalogOpen.info?.title ?? family}</p>
                {catalogOpen.info?.sub !== "" && <p className="truncate overflow-hidden text-xs leading-4 text-muted-foreground" style={{ maxHeight: "calc((1 - var(--p)) * 1rem)", opacity: "calc(1 - var(--p) * 1.5)" }}>{catalogOpen.info?.sub ?? `${brand === "liclass" ? "Liclass" : "NockAcademy"} · ${child?.branchName ?? ""}`}</p>}
              </div>
            </div>
          ) : <p className="truncate text-lg font-semibold">{family}</p>}
          {!catalogOpen && !courseView && <p className={cn("truncate text-xs leading-4 text-muted-foreground", summaryKid && "pl-15.5")}>{summaryKid ? family : `${brand === "liclass" ? "Liclass" : "NockAcademy"} · ${child?.branchName}`}</p>}
        </div>
        {/* the bar that stays: small name (slides in as you scroll) + the child tabs. No tabs → the bar just hangs under the header */}
        <div className={cn("flex items-center gap-2 border-b bg-background/95 px-4 backdrop-blur", shrinkView && "hidden", !barBody && "pointer-events-none absolute inset-x-0 top-full py-2.5 group-data-[stuck=true]:pointer-events-auto")} style={!barBody ? { opacity: "var(--p)" } : undefined}>
          {summaryKid ? (
            <Button variant="ghost" size="inline" type="button" aria-label={t.back} onClick={goBack} className="flex min-w-0 items-center gap-1 text-sm font-semibold"><ArrowLeftIcon className="size-4 shrink-0" /><span className="truncate">{nick(summaryKid)}</span></Button>
          ) : catalogOpen ? (
            <Button variant="ghost" size="inline" type="button" aria-label={t.back} onClick={catalogOpen.back} className="flex min-w-0 items-center gap-1 text-sm font-semibold"><ArrowLeftIcon className="size-4 shrink-0" /><span className="truncate">{catalogOpen.info?.title ?? family}</span></Button>
          ) : (
            <p className="truncate text-sm font-semibold" style={{ maxWidth: "calc(var(--p) * 34%)", opacity: "var(--p)", flexShrink: 0 }}>{family}</p>
          )}
          {/* owner 2026-12-09: the first tab's TEXT lines up with the title above (the tab's own padding + the gap are pulled back while the small name is still hidden) */}
          {barBody && <div className="min-w-0 flex-1" style={{ marginLeft: "calc((1 - var(--p)) * -1.25rem)" }}>{barBody}</div>}
        </div>
      </header>
      {/* owner 2026-12-08: a Special Period is a slim announcement bar under the header — tap it for the details in a popup */}
      {paid && cur !== "study" && !catalogOpen && <PeriodBar periods={(childId ? child?.periods : view.periods) ?? []} kids={view.children} t={t} lang={lang} today={today} nick={nick} />}

      <main className={cn("flex-1 space-y-4 p-3", catalogOpen ? "flex flex-col pb-0" : framed ? "pb-3" : "pb-24")}>
        {/* owner 2026-10-19: a family on the bus without a home pin is asked for it, wherever they are in the app */}
        {paid && usesBus && !view.home && !(cur === "request" && ask === "home") && (
          <Button variant="row" size="inline" type="button" onClick={() => { setAsk("home"); setTab("request") }} className="flex w-full items-center gap-3 rounded-lg bg-warning-soft/60 p-3 text-left text-sm text-warning-ink ring-1 ring-warning/30">
            <MapPinHouseIcon className="size-5 shrink-0" /><span className="min-w-0 flex-1">{t.homeBanner}</span>
            <span className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">{t.homeBannerBtn}</span>
          </Button>
        )}
        {!child ? null : cur === "overview" ? <Overview view={childId ? { ...view, children: view.children.filter((c) => c.id === childId) } : view} t={t} lang={lang} today={today} dayLabel={dayLabel} nick={nick} onDrill={drill} onReturn={() => setTab("request")} />
          : cur === "study"
          ? (openCs ? <CourseEnd cs={openCs} t={t} lang={lang} /> : <CourseDetail key={child.id} kid={child} courseId={course} onCourse={setCourse} hl={hl} today={today} t={t} lang={lang} dayLabel={dayLabel} onRequest={onRequest} requests={requests} setCsId={setCsId} />)
          : cur === "catalog" ? (view.catalogToken || catalogPreview ? <Catalog token={view.catalogToken ?? ""} preview={catalogPreview} onDetail={(b, info) => setCatalogBack(b ? { back: b, info } : null)} /> : <Empty text={t.catalogOff} />)
          : <RequestTab paid={paid} key={`${child.id}|${ask ?? ""}`} lang={lang} setLang={setLang} updatedAt={view.generatedAt} view={view} child={child} t={t} today={today} onRequest={onRequest} requests={requests} initial={ask} onDetail={(b) => setCatalogBack(b ? { back: b } : null)} />}
      </main>

      {/* owner 2026-12-08: a page you dug into carries its own CTA at the bottom — no tab bar under it */}
      {!catalogOpen && cur !== "study" && <nav ref={navRef} className={cn("z-10 mx-auto flex w-full max-w-lg border-t bg-background/95 backdrop-blur", framed ? "sticky bottom-0" : "fixed inset-x-0 bottom-0")}>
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
      <Button variant="row" size="inline" type="button" onClick={() => setOpen(true)} className={cn("flex w-full items-center gap-2 rounded-none border-0 px-4 py-1.5 text-left text-xs", HUE.teal.chip)}>
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-current/15"><SunIcon className="size-3" /></span>
        <span className="min-w-0 flex-1 truncate"><span className="font-semibold">{first.name}</span> · {fmtDay(first.from, lang)} – {fmtDay(first.to, lang)} · {status(first)}</span>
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
/** owner 2026-12-09: what a tapped class asks the schedule page to show — that class flashes (held ones open the "past" list) */
type HitClass = { childId: string; sessionId: string; date: string; start: string; held: boolean }

function Overview({ view, t, lang, today, dayLabel, nick, onDrill, onReturn }: { onReturn: () => void; view: ParentView; t: T; lang: FormLang; today: string; dayLabel: (d: string) => string; nick: (c: ParentChild) => string; onDrill: (childId: string, courseId?: string, hit?: HitClass) => void }) {
  return (
    // owner 2026-12-09: ONE job per block — (1) the week: how many classes each child has, tap one → the schedule flashes it · (2) what each child studies:
    // courses with done / leave and the days + hours. No cards around children; they are told apart by one divider.
    <div className="space-y-6">
      <div className="divide-y">
        {view.children.map((c) => (
          <section key={c.id} className="space-y-3 py-5 first:pt-1 last:pb-1">
            <div className="flex w-full items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-base font-semibold text-muted-foreground">{nick(c).slice(0, 1)}</span>
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{nick(c)}</span>
              <Pill tone={c.left ? "gray" : "blue"}>{c.left ? t.leftTag : c.grade}</Pill>
            </div>
            {c.left ? (
              // a child who left — the history stays, and the family can ask to come back (owner 2026-10-14)
              <div className="space-y-1.5 text-center">
                <p className="text-sm font-medium">{t.leftSince(fmtDay(c.left.since, lang))}</p>
                <p className="text-xs text-muted-foreground">{t.leftNote}</p>
                <Button className="mx-auto mt-1" onClick={onReturn}>{t.returnReq}</Button>
              </div>
            )
              : c.packages.length === 0 ? <p className="text-sm text-muted-foreground">{t.noCourses}</p>
              : (
                <div className="space-y-5">
                  {/* owner 2026-12-09: each child carries HER OWN week, then her courses — nothing mixed between children */}
                  <WeekList kids={[c]} t={t} lang={lang} today={today} dayLabel={dayLabel} nick={nick} onDrill={onDrill} />
                  <div className="space-y-1.5">
                  <p className="px-1 text-xs font-semibold text-muted-foreground">{t.allCourses}</p>
                  <CourseRows pkgs={c.packages} t={t} lang={lang} onPick={(courseId) => onDrill(c.id, courseId)} />
                  </div>
                </div>
              )}
          </section>
        ))}
      </div>
    </div>
  )
}

/**
 * owner 2026-12-09: the week at a glance — big number = classes held / all of the week (Mon–Sun), one chip per child with HER count, then the classes in day order
 * (held ones faded). ‹ › moves through the weeks we have data for (2 weeks back … 4 ahead). Tapping a class opens the schedule on it and it flashes.
 */
function WeekList({ kids, t, lang, today, dayLabel, nick, onDrill }: { kids: ParentChild[]; t: T; lang: FormLang; today: string; dayLabel: (d: string) => string; nick: (c: ParentChild) => string; onDrill: (childId: string, courseId?: string, hit?: HitClass) => void }) {
  const [off, setOff] = useState(0)
  const [who, setWho] = useState("")
  const [open, setOpen] = useState(false)
  const multi = kids.length > 1
  const monday = addDays(mondayOf(today), off * 7)
  const sunday = addDays(monday, 6)
  const all = kids.flatMap((k) => k.week.filter((c) => c.date >= monday && c.date <= sunday).map((c) => ({ k, c }))).sort((a, b) => (a.c.date + a.c.start).localeCompare(b.c.date + b.c.start))
  const rows = who ? all.filter((r) => r.k.id === who) : all
  const held = rows.filter((r) => r.c.held).length
  // owner 2026-12-09: this week shows at most 3 rows — what matters right now. ONE class today → the one that just ended · today's · the next.
  // SEVERAL today → all of today's + the next. "ดูทั้งหมด" opens the whole week (and folds back). Another week = its first 3.
  const CAP = 3
  const pool = kids.flatMap((k) => k.week.map((c) => ({ k, c }))).filter((r) => !who || r.k.id === who).sort((a, b) => (a.c.date + a.c.start).localeCompare(b.c.date + b.c.start))
  const todayRows = pool.filter((r) => r.c.date === today)
  const pastRows = pool.filter((r) => r.c.date < today && r.c.held)
  const nextRows = pool.filter((r) => r.c.date > today)
  const focus = off !== 0 ? rows.slice(0, CAP) : (todayRows.length >= 2 ? [...todayRows, ...nextRows.slice(0, 1)] : [...pastRows.slice(-1), ...todayRows, ...nextRows]).slice(0, CAP)
  const idOf = (r: (typeof rows)[number]) => `${r.k.id}${r.c.sessionId}`
  const everything = off !== 0 ? rows : [...rows, ...focus.filter((f) => !rows.some((r) => idOf(r) === idOf(f)))].sort((a, b) => (a.c.date + a.c.start).localeCompare(b.c.date + b.c.start))
  const shown = open ? everything : focus
  return (
    <section className="space-y-3">
      {/* owner 2026-12-09: the ERP's own date stepper — ‹ range › with the calendar popup on the date text and "วันนี้" when off this week */}
      <RangeStepper todaySide="right" current={off === 0} label={`${fmtDay(monday, lang)} – ${fmtDay(sunday, lang)}`}
        onPrev={() => { setOff(off - 1); setOpen(false) }} onNext={() => { setOff(off + 1); setOpen(false) }} onToday={() => { setOff(0); setOpen(false) }}
        pick={{ week: true, from: monday, to: sunday, onPick: (r) => { setOff(Math.round((Date.parse(mondayOf(r.from)) - Date.parse(mondayOf(today))) / (7 * 86400000))); setOpen(false) } }} />
      <p className="flex items-baseline gap-2"><span className="text-5xl leading-none font-light tabular-nums">{held}/{rows.length}</span><span className="text-sm text-muted-foreground">{off === 0 ? t.weekThis : t.weekOther}</span></p>
      {multi && <FilterChipGroup layout="scroll" value={who} onChange={(v) => { setWho(v); setOpen(false) }} options={[{ value: "", label: `${t.all} ${all.length}` }, ...kids.map((k) => ({ value: k.id, label: `${nick(k)} ${all.filter((r) => r.k.id === k.id).length}` }))]} />}
      {rows.length === 0 ? <p className="py-1 text-sm text-muted-foreground">{t.noClassWeek}</p> : (
        <>
          <ul className="divide-y text-sm">
            {shown.map(({ k, c }) => (
              <li key={`${k.id}${c.sessionId}`} className={cn(c.held && !c.live && "opacity-55")}>
                {/* a list lines up in columns: state icon · day over time · subject over child · chevron. owner 2026-12-09: the same icons/colours as a course page — grey upcoming, brand = today / in class (the day text says "กำลังเรียน" while it is on) */}
                {/* owner 2026-12-09: the SAME row as a course page's upcoming list (ClassLead + subject), only the arrow points right — it opens the course */}
                <Button variant="row" size="inline" type="button" onClick={() => onDrill(k.id, c.courseId, { childId: k.id, sessionId: c.sessionId, date: c.date, start: c.start, held: c.held })}
                  className="flex w-full items-center gap-3 px-3 py-1 text-left">
                  {(() => {
                    const hot = !!c.live || (c.date === today && !c.held)
                    const I = c.live ? WORK_ICON.live : c.held ? WORK_ICON.done : WORK_ICON.scheduled
                    return <ClassLead icon={<I className={cn("size-4", hot ? "text-primary" : c.held ? WORK_ICON_TONE.done : cn("opacity-60", WORK_ICON_TONE.scheduled), c.live && "animate-pulse")} aria-label={c.live ? t.liveNow : c.held ? t.statDone : t.upcomingS} />} day={c.live ? t.liveNow : dayLabel(c.date)} hot={hot} time={`${c.start}–${c.end}`} />
                  })()}
                  <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-medium break-words">{c.subjects.join(" + ")}</span>{multi && <span className="block truncate text-xs text-muted-foreground">{nick(k)}</span>}</span>
                  <ChevronRightIcon className="size-4 shrink-0 self-center text-muted-foreground" />
                </Button>
              </li>
            ))}
          </ul>
          {everything.length > focus.length && (
            <Button variant="ghost" size="inline" type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-mt-1 flex items-center gap-1 self-start rounded-md px-1 py-0.5 text-xs text-muted-foreground hover:text-foreground">
              {open ? <ChevronUpIcon className="size-3.5" /> : <ChevronDownIcon className="size-3.5" />}{open ? t.showLess : t.showMore(everything.length - focus.length)}
            </Button>
          )}
        </>
      )}
    </section>
  )
}

/**
 * owner 2026-11-06: a course is a ROW, not a KPI card — name (+ until) · its weekly days right under the name · four EQUAL stats
 * (done / present / leave / left) filling the width with hairline dividers, no colour. Same rows in Overview and ตารางเรียน.
 */
/** owner 2026-12-09: one COURSE = one card — packages of the same course (renewals, an extra day, a credit top-up) are added together */
function mergeByCourse(pkgs: ParentChild["packages"]): ParentChild["packages"] {
  const by = new Map<string, ParentChild["packages"][number]>()
  for (const p of pkgs) {
    const key = p.courseId ?? p.course, m = by.get(key)
    if (!m) { by.set(key, { ...p, slots: [...p.slots] }); continue }
    m.done += p.done; m.sessions += p.sessions; m.present += p.present; m.leaves += p.leaves; m.leaveQuota += p.leaveQuota
    m.remaining = m.remaining == null && p.remaining == null ? null : (m.remaining ?? 0) + (p.remaining ?? 0)
    m.total = m.total == null && p.total == null ? null : (m.total ?? 0) + (p.total ?? 0)
    if (p.from < m.from) m.from = p.from
    if (p.until > m.until) m.until = p.until
    for (const x of p.slots) { const y = m.slots.find((z) => z.weekday === x.weekday && z.start === x.start); if (y) { y.done += x.done; y.total += x.total } else m.slots.push({ ...x }) }
  }
  return [...by.values()]
}

function CourseRows({ pkgs: all, t, lang, onPick, bare }: { child?: ParentChild; pkgs: ParentChild["packages"]; t: T; lang: FormLang; onPick?: (courseId?: string) => void; bare?: boolean }) {
  const pkgs = mergeByCourse(all)
  return (
    <div className="space-y-3">
      {pkgs.map((p, i) => {
        return (
          // owner ref 2026-11-06: subject tile · name + dates · link · 4 equal numbers in one outlined pill · one line per weekly class with its own progress
          // owner 2026-11-09: each course card carries its subject's light colour (the same one as the calendar) so the courses tell apart at a glance
          // owner 2026-12-09: left = the course's thumbnail, flush with the card edge (no frame, full height) · right = ALL the information
          <section key={i} role={onPick ? "button" : undefined} tabIndex={onPick ? 0 : undefined} onClick={onPick ? () => onPick(p.courseId) : undefined} onKeyDown={onPick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(p.courseId) } } : undefined}
            className={cn("flex gap-3 overflow-hidden bg-card", bare ? "rounded-none" : "rounded-2xl shadow-sm ring-1 ring-foreground/10", onPick && "cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/30")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL */}
            <img src={courseThumb({ id: p.courseId ?? p.course, subjects: p.subjects ?? [], thumb: p.thumb })} alt="" aria-hidden className="w-24 shrink-0 self-stretch object-cover" />
            <div className="min-w-0 flex-1 space-y-1.5 py-3 pr-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{p.course}</span>
                  <span className="block truncate text-xs text-muted-foreground">{fmtDay(p.from, lang)} → {fmtDay(p.until, lang)}</span>
                </span>
                {onPick && <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />}
              </div>
              {/* only the two numbers that matter — classes done / all, leaves used / quota */}
              {/* number above, label below, a divider between the two */}
              <div className="grid grid-cols-2 divide-x text-left">
                {[[t.statDone, `${p.done}/${p.sessions}`], [t.statLeave, `${p.leaves}/${p.leaveQuota}`]].map(([label, value]) => (
                  <div key={label} className="pl-3 first:pl-0"><p className="text-lg leading-tight font-semibold tabular-nums">{value}</p><p className="text-2xs text-muted-foreground">{label}</p></div>
                ))}
              </div>
              {p.slots.length > 0 && (
                // owner 2026-12-09: one line per DAY — its times, and the hours of that day on the right (Mon first)
                // owner 2026-12-09: per day — done / all classes of that weekday (like the 6/18 of the whole course), then the hours. Fixed columns: day · time · progress — the times start at the same x on every row
                <ul className="space-y-1 border-t pt-2 text-sm">
                  {[...p.slots.reduce((m, x) => { const g = m.get(x.weekday) ?? { times: [] as string[], minutes: 0, done: 0, total: 0 }; g.times.push(x.start); g.minutes += x.minutes; g.done += x.done; g.total += x.total; return m.set(x.weekday, g) }, new Map<number, { times: string[]; minutes: number; done: number; total: number }>()).entries()]
                    .sort(([a], [b]) => (a + 6) % 7 - (b + 6) % 7)
                    .map(([weekday, g]) => (
                      <li key={weekday} className="grid grid-cols-[6.5rem_auto_minmax(0,1fr)] items-center gap-2">
                        <span className="truncate font-medium">{t.everyDay(DAYS_FULL[lang][weekday])}</span>
                        <span className="whitespace-nowrap text-muted-foreground tabular-nums">{g.times.join(" · ")} · {t.hours(g.minutes)}</span>
                        <span className="justify-self-end whitespace-nowrap text-xs font-semibold tabular-nums text-muted-foreground">{g.done}/{g.total}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/** owner 2026-11-06: ตารางเรียน + การเข้าเรียน + สรุปการเรียน + รถรับส่ง in one page — all children or one, all courses or one; absence / bus asks sit on each class.
 *  No KPI / course card here (that is the Overview's job); the day sits IN the row so there are no day headings (owner: "กินพื้นที่มากเกินไป"). */
/**
 * owner 2026-12-09: a course's own page (opened by tapping its card) — the course's cover picture, then its sessions in time order: the past ones ABOVE the
 * cover (scroll up to see them), the next ones right under it. The page opens on the cover, so "what is next" is always the first thing you see.
 */
function CourseDetail({ kid, courseId, onCourse, hl, today, t, lang, dayLabel, onRequest, requests, setCsId }: {
  kid: ParentChild; courseId: string; onCourse: (id: string) => void; hl?: HitClass | null; today: string; t: T; lang: FormLang; dayLabel: (d: string) => string
  onRequest?: (input: ParentRequestInput) => Promise<{ ok: boolean; error?: string }>; requests?: ParentRequest[]; setCsId: (id: string | null) => void
}) {
  const inC = (x: { courseId?: string }) => !courseId || x.courseId === courseId
  const pkg = courseId ? mergeByCourse(kid.packages).find((p) => p.courseId === courseId) : undefined
  const title = pkg?.course ?? kid.courses.find((c) => c.id === courseId)?.name ?? t.schedule
  const hasBus = kid.bus || kid.busDays.length > 0
  const upcoming = kid.left ? [] : kid.upcoming.filter(inC).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const key = (x: { date: string; subjects: string[] }) => `${x.date}|${x.subjects.join("+")}`
  const past = (() => {
    const sums = new Map(kid.summaries.filter(inC).map((x) => [key(x), x]))
    const rows: (ParentClassInfo & { date: string; start: string; subjects: string[]; courseId?: string; status?: "present" | "absent" | "leave"; sum?: ParentChild["summaries"][number] })[] = kid.attendance.filter(inC).map((a) => ({ ...a, sum: sums.get(key(a)) }))
    const used = new Set(rows.map((r) => (r.sum ? key(r.sum) : "")))
    kid.summaries.filter(inC).filter((x) => !used.has(key(x))).forEach((x) => rows.push({ date: x.date, start: "", subjects: x.subjects, courseId: x.courseId, sum: x }))
    // a class that was held but is not checked yet still shows (the Overview's week list counts it)
    kid.week.filter((w) => w.held && inC(w) && !rows.some((r) => r.date === w.date && r.start === w.start)).forEach((w) => rows.push({ date: w.date, start: w.start, end: w.end, subjects: w.subjects, courseId: w.courseId, teachers: w.teachers, room: w.room, seq: w.seq }))
    return rows.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)) // oldest first → the newest sits next to the cover
  })()
  const ends = (kid.courseSummaries ?? []).filter(inC)
  const nextRef = useRef<HTMLDivElement>(null)
  // the pinned cover's height (it changes as it grows from a card to full width) → --cov on the page, so "next class" always parks right under it
  const coverRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = coverRef.current
    if (!el) return
    const set = () => el.parentElement?.style.setProperty("--cov", `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // owner 2026-12-09: one row open at a time across both lists — opening one closes the others
  const [openKey, setOpenKey] = useState<string | null>(null)
  const openK = (k: string) => `${courseId}|${k}` // an open row belongs to its course — swipe to another and they are all closed
  const toggle = (k: string) => (o: boolean) => setOpenKey(o ? openK(k) : null)
  // open with the NEXT class right under the cover (the past ones are above it — scroll up) — unless a tapped class is going to scroll itself into view
  useLayoutEffect(() => {
    const el = nextRef.current
    if (!el || hl || past.length === 0) return
    // the next classes may be few — give the block enough height that the page CAN scroll until they sit right under the cover
    let box: HTMLElement | null = el.parentElement
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
    el.style.minHeight = `calc(${box ? box.clientHeight : window.innerHeight}px - var(--hdr, 0px) - var(--cov, 8rem))`
    el.scrollIntoView({ block: "start" })
  }, [hl, past.length, courseId])
  const firstOfDay = new Set<string>()
  return (
    <>
      {/* owner 2026-12-09: the cover is ALWAYS on top — pinned right under the (non-collapsing) header, rounded like a Catalog cover — while the sessions scroll beneath it */}
      <div ref={coverRef} className="sticky top-[var(--hdr,0px)] z-10 -mx-3 -mt-3 bg-background pb-2 pt-3">
        <CourseCovers pkgs={mergeByCourse(kid.packages).filter((p) => !!p.courseId)} courseId={courseId} onCourse={onCourse} t={t} lang={lang} />
      </div>
      {past.length > 0 && (
        <div>
          <p className="px-1 pb-1 text-xs font-semibold text-muted-foreground">{t.pastTab} {past.length}</p>
          <ul className="divide-y overflow-hidden rounded-2xl bg-muted/50">
            {past.map((r, i) => <PastRow key={`${r.date}${r.start}${i}`} hit={!!hl && hl.date === r.date && hl.start === r.start} r={r} t={t} lang={lang} course={title} open={openKey === openK(`p${i}`)} onOpenChange={toggle(`p${i}`)} />)}
          </ul>
        </div>
      )}
      {ends.map((x) => <CourseSummaryCard key={x.id} cs={x} t={t} lang={lang} fresh={daysBetween(x.sentAt?.slice(0, 10) ?? x.to, today) <= 30} onOpen={() => setCsId(x.id)}>
        <span className="mt-3 line-clamp-3 text-sm text-muted-foreground">{x.overallProgress.replace(/\s*\n\s*/g, " ")}</span>
        <span className="mt-2 flex items-center gap-0.5 text-xs font-medium text-primary">{t.view}<ChevronRightIcon className="size-3.5" /></span>
      </CourseSummaryCard>)}
      <div ref={nextRef} className="scroll-mt-[calc(var(--hdr,0px)+var(--cov,8rem))]">
      {upcoming.length === 0 ? <Empty text={t.noClass} /> : (
        <div>
          <p className="px-1 pb-1 text-xs font-semibold text-muted-foreground">{t.nextClasses}</p>
          <div className="divide-y">
          {upcoming.map((c) => {
            const d = c.date
            const first = !firstOfDay.has(d)
            firstOfDay.add(d)
            return <ClassCard key={c.sessionId} hit={hl?.sessionId === c.sessionId} isToday={c.date === today} dayText={dayLabel(c.date)} c={c} first={first} child={kid} t={t} hasBus={hasBus} onRequest={onRequest} requests={requests} open={openKey === openK(`u${c.sessionId}`)} onOpenChange={toggle(`u${c.sessionId}`)} />
          })}
          </div>
        </div>
      )}
      </div>
    </>
  )
}

// owner 2026-12-09: the course cards sit side by side — swipe to the next course and the page below follows it
function CourseCovers({ pkgs, courseId, onCourse, t, lang }: { pkgs: ParentChild["packages"]; courseId: string; onCourse: (id: string) => void; t: T; lang: FormLang }) {
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const idx = Math.max(0, pkgs.findIndex((p) => p.courseId === courseId))
  // open on the course that was tapped
  useLayoutEffect(() => {
    const el = box.current, card = el?.children[idx] as HTMLElement | undefined
    if (el && card) el.scrollLeft = card.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the strip first appears
  }, [])
  const onScroll = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const el = box.current
      if (!el) return
      const cards = [...el.children] as HTMLElement[]
      const at = el.scrollLeft + el.offsetLeft + parseFloat(getComputedStyle(el).paddingLeft)
      const best = cards.reduce((bi, c, i) => (Math.abs(c.offsetLeft - at) < Math.abs(cards[bi].offsetLeft - at) ? i : bi), 0)
      const id = pkgs[best]?.courseId
      if (id && id !== courseId) onCourse(id)
    }, 120)
  }
  return (
    <>
      <div ref={box} onScroll={onScroll} className="flex snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {pkgs.map((pkg) => (
          <section key={pkg.courseId} className={cn("relative h-32 shrink-0 snap-start overflow-hidden rounded-2xl bg-muted", pkgs.length > 1 ? "w-[calc(100%-0.625rem)]" : "w-full")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL */}
            <img src={courseThumb({ id: pkg.courseId!, subjects: pkg.subjects ?? [], thumb: pkg.thumb })} alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 space-y-1.5 px-4 pb-3 text-white">
              <div>
                <p className="truncate text-lg font-semibold">{pkg.course}</p>
                <p className="truncate text-xs text-white/80">{fmtDay(pkg.from, lang)} → {fmtDay(pkg.until, lang)}</p>
              </div>
              {/* the same two numbers as the Overview card: number above, label below, a divider between */}
              <div className="grid w-fit grid-cols-2 divide-x divide-white/30 text-left">
                {[[t.statDone, `${pkg.done}/${pkg.sessions}`], [t.statLeave, `${pkg.leaves}/${pkg.leaveQuota}`]].map(([label, value]) => (
                  <div key={label} className="pr-6 pl-3 first:pl-0 last:pr-0"><p className="text-lg leading-tight font-semibold tabular-nums">{value}</p><p className="text-2xs text-white/80">{label}</p></div>
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>
      {pkgs.length > 1 && (
        <div className="flex justify-center gap-1.5 pt-2" aria-hidden>
          {pkgs.map((p, i) => <span key={p.courseId} className={cn("size-1.5 rounded-full", i === idx ? "bg-foreground/60" : "bg-foreground/15")} />)}
        </div>
      )}
    </>
  )
}

// owner 2026-12-09: the front of every class row (Overview week list AND a course's upcoming list) — state icon · day over time. One component so the two never drift apart
function ClassLead({ icon, day, hot, time }: { icon: React.ReactNode; day: string; hot?: boolean; time: string }) {
  return (
    <>
      <span className="grid w-5 shrink-0 place-items-center">{icon}</span>
      <span className="w-24 shrink-0">
        <span className={cn("block truncate text-sm font-semibold", hot && "text-primary")}>{day}</span>
        <span className="block whitespace-nowrap text-xs tabular-nums text-muted-foreground">{time}</span>
      </span>
    </>
  )
}

function PastRow({ hit, r, t, lang, tag, course, open, onOpenChange }: { hit?: boolean; r: ParentClassInfo & { date: string; start: string; subjects: string[]; status?: "present" | "absent" | "leave"; sum?: { teacher: string; text: string; detail?: string } }; t: T; lang: FormLang; tag?: string; course?: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const box = useHit<HTMLLIElement>(hit)
  const setOpen = onOpenChange
  // the state in front — the ERP's own icons (WORK_ICON: done = ✓), small and faded so they do not pull the eye; every other state has its own icon too
  const DoneIcon = WORK_ICON.done
  const att = r.status === "absent" ? { Icon: XIcon, tone: "text-danger/70", label: t.absent }
    : r.status === "leave" ? { Icon: CalendarOffIcon, tone: "text-warning/80", label: t.leave }
    : r.status === "present" ? { Icon: DoneIcon, tone: cn("opacity-60", WORK_ICON_TONE.done), label: t.present }
    : { Icon: DoneIcon, tone: cn("opacity-40", WORK_ICON_TONE.done), label: t.notChecked }
  const mark = <att.Icon aria-label={att.label} className={cn("size-4", att.tone)} />
  return (
    // owner 2026-12-09: a plain list row (no card) — rows are told apart by a divider; past = muted text, open = normal text
    <li ref={box} className={cn("transition-colors", hit && "focus-hit", open ? "text-foreground" : "text-muted-foreground")}>
      <Button variant="row" size="inline" type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
        <span className="grid w-5 shrink-0 place-items-center">{mark}</span>
        <span className="w-24 shrink-0">
          <span className="block truncate text-xs">{fmtDay(r.date, lang)}</span>
          <span className="block whitespace-nowrap text-sm font-semibold tabular-nums">{r.start || "–"}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-medium break-words">{r.subjects.join(" + ")}</span>
          {tag && <span className="block truncate text-xs">{tag}</span>}
        </span>
        <span className={cn("whitespace-nowrap text-xs", r.sum ? "text-foreground" : "text-muted-foreground")}>{r.sum ? t.hasSummaryN : t.noSummaryN}</span>
        <ChevronDownIcon className={cn("size-4 shrink-0 self-center text-muted-foreground transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <div className="space-y-2.5 px-3 pb-4">
          {/* no icons — one meta line, then the summary: a written one is a soft block (long text cut at 10 lines with an inline "...อ่านทั้งหมด"),
              a missing one a dashed, quiet line — the two must not look alike */}
          {/* the class's info + the attendance — the same plain icon list as an upcoming class */}
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {(course || r.seq) && <li className="flex items-center gap-2"><BookOpenIcon className="size-4 shrink-0" /><span className="min-w-0 truncate">{[course, r.seq && t.seq(r.seq.n, r.seq.total)].filter(Boolean).join(" · ")}</span></li>}
            {r.end && <li className="flex items-center gap-2"><ClockIcon className="size-4 shrink-0" /><span className="tabular-nums">{r.start}–{r.end}</span></li>}
            {((r.teachers?.length ?? 0) > 0 || r.sum?.teacher || r.room) && <li className="flex items-center gap-2"><UserIcon className="size-4 shrink-0" /><span className="min-w-0 truncate">{[(r.teachers?.length ? r.teachers.join(", ") : r.sum?.teacher), r.room].filter(Boolean).join(" · ")}</span></li>}
            <li className={cn("flex items-center gap-2", att.tone)}><att.Icon className="size-4 shrink-0" /><span className="font-medium">{att.label}</span></li>
          </ul>
          {tag && <p className="text-xs text-muted-foreground">{tag}</p>}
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
/** owner 2026-12-09: the class the Overview sent you to — scrolled into view, and it flashes 5 times (the same `focus-hit` flash the ERP uses) */
function useHit<E extends HTMLElement>(hit?: boolean) {
  const ref = useRef<E>(null)
  useEffect(() => { if (hit) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" }) }, [hit])
  return ref
}

function ClassCard({ hit, dayText, isToday, c, first, child, t, hasBus, tag, onRequest, requests, open, onOpenChange }: {
  open: boolean; onOpenChange: (o: boolean) => void; hit?: boolean; dayText: string; isToday: boolean; c: ParentChild["upcoming"][number]; first: boolean; child: ParentChild; t: T; hasBus: boolean; tag?: string
  onRequest?: (input: ParentRequestInput) => Promise<{ ok: boolean; error?: string }>; requests?: ParentRequest[]
}) {
  const box = useHit<HTMLElement>(hit)
  const setOpen = onOpenChange
  const [act, setAct] = useState<"leave" | "bus" | null>(null)
  // upcoming = the ERP's "รอเริ่ม" calendar · a class stopped by a Special Period (moved) = calendar-clock · cancelled = the ERP's ban icon
  const UpIcon = c.cancelled ? (c.period !== undefined ? CalendarClockIcon : WORK_ICON.cancelled) : c.live ? WORK_ICON.live : WORK_ICON.scheduled
  // owner 2026-12-09: upcoming = grey; today and in-class = the brand colour, icon AND the day text the same one
  const hot = !c.cancelled && (isToday || !!c.live)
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
    <article ref={box} className={cn(c.cancelled && "opacity-60", hit && "focus-hit")}>
      {/* owner 2026-11-06: day over time on the left (fixed column) · subject (may wrap to 2 lines) with who / which course under it · the card grows with long text */}
      <Button variant="row" size="inline" type="button" aria-expanded={open} onClick={() => { setOpen(!open); setMsg(null); if (open) setAct(null) }} className="flex w-full items-center gap-3 px-3 py-3 text-left">
        <ClassLead icon={<UpIcon aria-label={c.cancelled ? (c.period !== undefined ? t.periodRow : t.cancelled) : c.live ? t.liveNow : t.upcomingS} className={cn("size-4", hot ? "text-primary" : "opacity-60", !hot && (c.cancelled && c.period === undefined ? "text-danger" : WORK_ICON_TONE.scheduled), c.live && !c.cancelled && "animate-pulse")} />} day={c.live && !c.cancelled ? t.liveNow : dayText} hot={hot} time={`${c.start}–${c.end}`} />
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
        <div className="space-y-3 px-3 pb-4">
          {/* owner 2026-12-09: the facts as a plain list — icon · text, one per line (no pills) */}
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {(courseLabel || c.seq) && <li className="flex items-center gap-2"><BookOpenIcon className="size-4 shrink-0" /><span className="min-w-0 truncate">{[courseLabel, c.seq && t.seq(c.seq.n, c.seq.total)].filter(Boolean).join(" · ")}</span></li>}
            {(c.teachers.length > 0 || c.room) && <li className="flex items-center gap-2"><UserIcon className="size-4 shrink-0" /><span className="min-w-0 truncate">{[c.teachers.join(", "), c.room].filter(Boolean).join(" · ")}</span></li>}
            {!c.cancelled && c.bus && (c.bus.pickup || c.bus.dropoff) && <li className="flex items-center gap-2"><BusIcon className="size-4 shrink-0" /><span className="min-w-0 truncate">{[c.bus.pickup && t.pickup, c.bus.dropoff && t.dropoff].filter(Boolean).join(" · ")}</span></li>}
          </ul>
          {canAct && (
            <>
          <div className={cn("grid gap-2", hasBus && first ? "grid-cols-2" : "grid-cols-1")}>
            {([["leave", t.chipLeave, CalendarOffIcon], ...(hasBus && first ? [["bus", t.chipBus, BusIcon]] as const : [])] as const).map(([k, label, Icon]) => (
              <Button key={k} type="button" variant={act === k ? "default" : "outline"} size="lg" aria-pressed={act === k} onClick={() => setAct(act === k ? null : k)} className="w-full"><Icon className="size-4" />{label}</Button>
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
  // owner 2026-12-09: a family keeps as many addresses as it likes — add one, edit an old one, and TAP the one the bus should use
  const [homes, setHomes] = useState<{ id: string; name: string; addr: AddressDraft }[]>(() => (addr.location ? [{ id: "h1", name: "", addr }] : []))
  const [activeId, setActiveId] = useState(() => (addr.location ? "h1" : ""))
  const [editId, setEditId] = useState<string | null>(null) // "new" | an id | null = the list
  const [homeName, setHomeName] = useState("")
  const [sentId, setSentId] = useState<string | null>(null) // the address last sent to the admin (the request list may not have refreshed yet)
  const [startDate, setStartDate] = useState("")
  const [lastDate, setLastDate] = useState(child.packages.map((p) => p.until).sort().at(-1) ?? today)
  const [reasons, setReasons] = useState<string[]>([])
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const mine = (requests ?? []).filter((r) => r.studentId === child.id)
  const homeWaiting = mine.some((r) => r.kind === "home" && r.status === "new")
  const homeEditing = mode === "home" && (editId !== null || homes.length === 0)
  const homeSummary = mode === "home" && !homeEditing
  const pending = (id: string) => id === sentId || (id === activeId && sentId === null && homeWaiting)
  const openHome = (id: string) => {
    const h = homes.find((x) => x.id === id)
    setAddr(h ? h.addr : { location: undefined, addressNote: "", address: "", parts: addressPartsOf(undefined, undefined), province: "", postcode: "" })
    setHomeName(h?.name ?? ""); setEditId(id); setMsg(null)
  }
  const homeBody = (a: AddressDraft) => ({ ...a.location!, addressNote: a.addressNote.trim() || undefined, address: a.address.trim() || undefined, addressParts: a.address.trim() ? a.parts : undefined, province: a.province.trim() || undefined, postcode: a.postcode.trim() || undefined })
  const sendHome = async (id: string, a: AddressDraft, extra = "") => {
    if (!a.location) return
    if (!onRequest) { setSentId(id); setMsg({ ok: true, text: t.sent }); return } // the preview has no server — it only remembers, so the list can be seen
    setBusy(true)
    const r = await onRequest({ kind: "home", studentId: child.id, home: homeBody(a), note: extra })
    setBusy(false)
    setMsg(r.ok ? { ok: true, text: t.sent } : { ok: false, text: r.error ?? "ส่งไม่สำเร็จ" })
    if (r.ok) setSentId(id)
  }
  const pickHome = (id: string) => { if (id === activeId && pending(id)) return; const h = homes.find((x) => x.id === id); if (!h) return; setActiveId(id); void sendHome(id, h.addr) }
  const label = (r: { label: string; en?: string; ja?: string }) => (lang === "en" && r.en) || (lang === "ja" && r.ja) || r.label
  const submit = async () => {
    if (!mode) return
    if (mode === "home") {
      const id = editId && editId !== "new" ? editId : `h${Date.now()}`
      const entry = { id, name: homeName.trim(), addr }
      const first = homes.length === 0
      setHomes((hs) => (hs.some((h) => h.id === id) ? hs.map((h) => (h.id === id ? entry : h)) : [...hs, entry]))
      setEditId(null)
      if (first) setActiveId(id)
      if (first || id === activeId) await sendHome(id, addr, note)
      else setMsg({ ok: true, text: t.homeLocalOnly })
      setNote("")
      return
    }
    if (!onRequest) return
    setBusy(true)
    const r = await onRequest(mode === "return" ? { kind: "return", studentId: child.id, startDate: startDate || undefined, note }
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
          {mode !== "home" && <p className="text-lg font-semibold">{mode === "return" ? t.returnReq : t.exitReq}</p>}
          {mode === "home" ? (
            // the title + its sub-line + the "use my location" Button share one heading line (owner 2026-12-09)
            homeSummary ? (
              <section className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{t.homeReq}</p><p className="text-xs text-muted-foreground">{t.homePickHint}</p></div>
                  <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => openHome("new")}><PlusIcon /> {t.homeAdd}</Button>
                </div>
                <div className="space-y-2">
                  {homes.map((h) => {
                    const on = h.id === activeId
                    return (
                      <div key={h.id} className={cn("flex items-stretch rounded-2xl ring-1", on ? "bg-primary/5 ring-primary" : "bg-card ring-foreground/10")}>
                        <Button variant="row" size="inline" type="button" onClick={() => pickHome(h.id)} className="flex min-w-0 flex-1 items-start gap-3 p-3 text-left">
                          <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>{on && <CheckIcon className="size-3.5" />}</span>
                          <span className="min-w-0 flex-1 space-y-0.5 text-sm">
                            <span className="flex flex-wrap items-center gap-1.5">
                              {h.name && <span className="font-semibold">{h.name}</span>}
                              {on && <Pill tone="green">{t.homeUse}</Pill>}
                              {pending(h.id) && <Pill tone="amber">{t.homeWait}</Pill>}
                            </span>
                            <span className="block font-medium">{h.addr.address.trim() || t.homeNoAddr}</span>
                            {(h.addr.province || h.addr.postcode) && <span className="block text-xs text-muted-foreground">{[h.addr.province, h.addr.postcode].filter(Boolean).join(" ")}</span>}
                            {h.addr.addressNote.trim() && <span className="block text-xs text-muted-foreground">{h.addr.addressNote}</span>}
                          </span>
                        </Button>
                        <Button type="button" variant="ghost" size="icon" aria-label={t.homeEdit} onClick={() => openHome(h.id)} className="m-1 shrink-0 self-start rounded-full text-muted-foreground"><PencilIcon /></Button>
                      </div>
                    )
                  })}
                </div>
              </section>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5"><Label>{t.homeName}</Label><Input value={homeName} placeholder={t.homeNamePh} onChange={(e) => setHomeName(e.target.value)} /></div>
                <AddressFields first title={t.homeReq} sub={homes.some((h) => h.id === editId) ? t.homeHave : t.homePick} t={FORM_DICT[lang]} value={addr} onChange={(patch) => setAddr((x) => ({ ...x, ...patch }))} />
              </div>
            )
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
          {!homeSummary && <div className="space-y-1.5"><Label>{t.noteLabel}</Label>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>}
          {/* owner 2026-12-09: the call-to-action never scrolls away — pinned right above the tab bar */}
          {!homeSummary && <div className="sticky bottom-[var(--nav,0px)] z-[5] -mx-3 border-t bg-background/95 px-3 py-3 backdrop-blur">
<div className="flex gap-2">
              {mode === "home" && homes.length > 0 && <Button size="lg" variant="outline" disabled={busy} onClick={() => setEditId(null)}>{t.homeCancel}</Button>}
                          <Button className="flex-1" size="lg" disabled={!ready || busy || (!onRequest && mode !== "home")} onClick={submit}>
              {busy && <LoaderCircleIcon className="animate-spin" />}{mode === "home" ? (busy ? t.sending : t.homeSave) : !onRequest ? t.preview : busy ? t.sending : t.send}
            </Button>
            </div>
          </div>}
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
  return <div className="-mx-3 -mt-3 flex flex-1 flex-col"><CatalogApp embedded token={token} preview={preview} onDetail={onDetail} /></div>
}

