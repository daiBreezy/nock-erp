"use client"

// /kit › Checkbox (owner 2026-12-24): Checkbox and Switch, one box each — the two sizes, then the states.
import { useState, type ReactNode } from "react"
import { Checkbox, checkboxClass } from "@/components/ui/checkbox"
import { Switch, switchClass } from "@/components/ui/switch"
import { StateList, useHeldStates, type StateInfo } from "./state-list"

const STATES: StateInfo[] = [
  { name: "Off", when: "ปิดอยู่", from: null, props: { defaultChecked: false } },
  { name: "On", when: "เปิดอยู่", from: "data-checked", props: { defaultChecked: true } },
  { name: "Focused", when: "เลื่อนมาด้วยปุ่ม Tab", from: "focus-visible", props: { defaultChecked: true, "data-show": "focus-visible" } },
  { name: "Disabled", when: "กดไม่ได้", from: "data-disabled", props: { defaultChecked: true, disabled: true } },
]
const SIZES = ["xs", "s"] as const

function Box({ title, use, children }: { title: string; use: string; children: ReactNode }) {
  return (
    <section data-kit-box="" className="rounded-card border p-5">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mb-4 text-sm text-muted-foreground">{use}</p>
      {children}
    </section>
  )
}
const SizeRow = ({ size, children }: { size: string; children: ReactNode }) => (
  <div className="grid min-h-10 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2"><span className="text-xs text-muted-foreground">{size}</span><label className="flex w-fit items-center gap-3 text-sm">{children}</label></div>
)

export function ToggleDemo() {
  const [a, setA] = useState(true)
  const [b, setB] = useState(true)
  useHeldStates()
  return (
    <div className="space-y-4">
      <Box title="Checkbox" use="มีผลตอนกดบันทึก">
        {SIZES.map((z) => <SizeRow key={z} size={z}><Checkbox size={z} checked={a} onCheckedChange={(v) => setA(!!v)} /> ส่งข้อความหาผู้ปกครอง</SizeRow>)}
        <StateList states={STATES} classes={checkboxClass("s")}>{(props) => <Checkbox size="s" aria-label="Checkbox" {...props} />}</StateList>
      </Box>
      <Box title="Switch" use="มีผลทันที">
        {SIZES.map((z) => <SizeRow key={z} size={z}><Switch size={z} checked={b} onCheckedChange={(v) => setB(!!v)} /> เปิดแจ้งเตือน</SizeRow>)}
        <StateList states={STATES} classes={switchClass}>{(props) => <Switch size="s" aria-label="Switch" {...props} />}</StateList>
      </Box>
    </div>
  )
}
