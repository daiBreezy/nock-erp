"use client"

// /kit › Button (owner 2026-12-24): one box per look — every size of it together, then its states side by side.
import { useState } from "react"
import { OptionCard } from "@/components/app/option-card"
import { Chip } from "@/components/app/chip"
import { ChevronDownIcon, PlusIcon, CheckIcon, XIcon } from "@/components/icons"
import { Button, buttonVariants } from "@/components/ui/button"
import { StateList, useHeldStates, type StateInfo } from "./state-list"

const LOOKS = [
  { v: "default", use: "สิ่งหลักของพื้นที่นั้น ปุ่มเดียวต่อพื้นที่" },
  { v: "tonal", use: "ขั้นระหว่างทาง เด่นรองจาก default" },
  { v: "outline", use: "ทำรองลงมา หรือยกเลิก" },
  { v: "secondary", use: "ทำรองลงมา แบบมีพื้น" },
  { v: "ghost", use: "ปุ่มเบาในแถวและแถบเครื่องมือ" },
  { v: "elevated", use: "ปุ่มที่ลอยอยู่บนพื้นที่มีสี" },
  { v: "destructive", use: "ลบ หรือ Archive" },
  { v: "link", use: "กดได้แบบลิงก์ในข้อความ" },
] as const
const SIZES = [{ z: "xs", icon: "icon-xs" }, { z: "s", icon: "icon-s" }, { z: "m", icon: "icon-m" }] as const
/** `show` = the state it is held in; a pressed button has the pointer on it too */
const STATES: StateInfo[] = [
  { name: "Enabled", when: "ปกติ", from: null, props: {} },
  { name: "Hovered", when: "เมาส์ชี้อยู่", from: "hover", props: { "data-show": "hover" } },
  { name: "Pressed", when: "กำลังกด", from: "active", props: { "data-show": "hover active" } },
  { name: "Focused", when: "เลื่อนมาด้วยปุ่ม Tab", from: "focus-visible", props: { "data-show": "focus-visible" } },
  { name: "Disabled", when: "กดไม่ได้", from: "disabled", props: { disabled: true } },
]

/** the toggle button (filters, options): press one to turn it on */
function Toggles() {
  const [on, setOn] = useState<string[]>(["s-a", "xs-a"])
  const t = (k: string) => setOn((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))
  return (
    <section data-kit-box="" className="rounded-card border p-5">
      <h3 className="text-base font-semibold">toggle</h3>
      <p className="text-sm text-muted-foreground">ตัวเลือกที่กดเปิด/ปิดได้ เช่น ตัวกรอง</p>
      <div className="mt-4 space-y-3">
        {(["xs", "s"] as const).map((z) => (
          <div key={z} className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2">
            <span className="text-xs text-muted-foreground">{z}</span>
            <div className="flex flex-wrap items-center gap-3">
              <Chip size={z} on={on.includes(`${z}-a`)} onClick={() => t(`${z}-a`)}>เปิดอยู่</Chip>
              <Chip size={z} on={on.includes(`${z}-b`)} onClick={() => t(`${z}-b`)}>ปิดอยู่</Chip>
              <Chip size={z} check on={on.includes(`${z}-c`)} onClick={() => t(`${z}-c`)}>มีเครื่องหมาย</Chip>
              <Chip size={z} disabled onClick={() => {}}>กดไม่ได้</Chip>
            </div>
          </div>
        ))}
        <div className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2">
          <span />
          <div className="flex flex-wrap items-center gap-3">
            <Chip on icon={CheckIcon} onClick={() => {}}>คำตอบดี</Chip>
            <Chip on icon={XIcon} error onClick={() => {}}>คำตอบไม่ดี</Chip>
            <Chip on icon={PlusIcon} onClick={() => {}}>ขอเพิ่ม</Chip>
            <Chip on icon={XIcon} error onClick={() => {}}>ยกเลิก</Chip>
            <Chip on icon={CheckIcon} onClick={() => {}}>จองแล้ว</Chip>
          </div>
        </div>
      </div>
    </section>
  )
}

/** the pick card: one of several boxes, press to choose */
function Options() {
  const [on, setOn] = useState("a")
  return (
    <section data-kit-box="" className="rounded-card border p-5">
      <h3 className="text-base font-semibold">option</h3>
      <p className="text-sm text-muted-foreground">การ์ดให้เลือก มี Radio หรือช่องติ๊กข้างหน้า</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {(["a", "b", "c"] as const).map((k) => (
          <OptionCard key={k} on={on === k} disabled={k === "c"} onClick={() => setOn(k)}>
            <span className="block font-medium">{k === "c" ? "กดไม่ได้" : on === k ? "เลือกอยู่" : "ยังไม่เลือก"}</span>
            <span className="block text-xs text-muted-foreground">คำอธิบายสั้นๆ</span>
          </OptionCard>
        ))}
      </div>
    </section>
  )
}

export function ButtonsDemo() {
  useHeldStates()
  return (
    <div className="space-y-4">
      {LOOKS.map(({ v, use }) => {
        return (
          <section key={v} data-kit-box="" className="rounded-card border p-5">
            <h3 className="text-base font-semibold">{v}</h3>
            <p className="text-sm text-muted-foreground">{use}</p>
            <div className="mt-4 space-y-3">
              {SIZES.map(({ z, icon }) => (
                <div key={z} className="grid grid-cols-[2rem_minmax(0,1fr)] items-baseline gap-2">
                  <span className="text-xs text-muted-foreground">{z}</span>
                  {/* the same columns in every row, so the three sizes can be compared; a phone lets them wrap */}
                  <div className="flex flex-wrap items-center gap-3 sm:grid sm:grid-cols-[8rem_9rem_9rem_4rem] sm:justify-items-start">
                    <Button variant={v} size={z}>Button</Button>
                    <Button variant={v} size={z}><PlusIcon data-icon="inline-start" />Button</Button>
                    <Button variant={v} size={z}>Button<ChevronDownIcon data-icon="inline-end" /></Button>
                    <Button variant={v} size={icon} aria-label={`${v} ${icon}`}><PlusIcon /></Button>
                  </div>
                </div>
              ))}
            </div>
            <StateList states={STATES} classes={buttonVariants({ variant: v })}>{(props) => <Button variant={v} {...props}>Button</Button>}</StateList>
          </section>
        )
      })}
      <Toggles />
      <Options />
    </div>
  )
}
