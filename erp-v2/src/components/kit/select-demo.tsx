"use client"

// /kit › NativeSelect (owner 2026-12-24): every size in one box, the list open on a computer and on a phone, then its states.
import { useState } from "react"
import { CheckIcon } from "@/components/icons"
import { NativeSelect, selectItemClass, selectTriggerClass } from "@/components/app/native-select"
import { OpenPair, SizeRows } from "./open-demo"
import { StateList, useHeldStates, type StateInfo } from "./state-list"

const OPTIONS = [{ value: "math", label: "คณิต" }, { value: "sci", label: "วิทย์" }, { value: "eng", label: "อังกฤษ" }]
const STATES: StateInfo[] = [
  { name: "Enabled", when: "ปกติ", from: null, props: {} },
  { name: "Focused", when: "เลื่อนมาด้วยปุ่ม Tab", from: "focus-visible", props: { "data-show": "focus-visible" } },
  { name: "Disabled", when: "กดไม่ได้", from: "disabled", props: { disabled: true } },
  { name: "Error", when: "ค่าไม่ถูกต้อง", from: "aria-invalid", props: { "aria-invalid": true } },
]

export function SelectDemo() {
  const [v, setV] = useState("math")
  useHeldStates()
  const pick = (e: { target: { value: string } }) => setV(e.target.value)
  return (
    <section data-kit-box="" className="rounded-card border p-5">
      <SizeRows>
        {(z) => (
          <>
            <NativeSelect size={z} className="w-40" options={OPTIONS} value={v} onChange={pick} aria-label={`วิชา ${z}`} />
            <NativeSelect size={z} className="w-40" options={OPTIONS} placeholder="ทุกวิชา" value="" onChange={pick} aria-label={`ทุกวิชา ${z}`} />
          </>
        )}
      </SizeRows>
      <OpenPair slot="select-content" rows={OPTIONS.map((o, i) => ({ label: o.label, on: i === 0 }))}>
        {OPTIONS.map((o, i) => <div key={o.value} data-slot="select-item" data-selected={i === 0 ? "" : undefined} className={selectItemClass}>{o.label}{i === 0 && <span className="absolute right-2"><CheckIcon /></span>}</div>)}
      </OpenPair>
      <StateList states={STATES} classes={selectTriggerClass("s")}>{(props) => <NativeSelect className="w-36 max-w-full" options={OPTIONS} value="math" aria-label="วิชา" {...props} />}</StateList>
    </section>
  )
}
