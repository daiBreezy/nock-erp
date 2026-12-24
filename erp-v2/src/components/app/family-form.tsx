"use client"

import { useBranch } from "@/lib/hooks"
import { useState } from "react"
import { PlusIcon, TrashIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FormShell, useInPanel } from "./form-shell"
import { DICT } from "@/app/liff/form/i18n"
import { addressPartsOf, emptyFamilyDraft, emptyParentDraft, FamilyFields, ParentFields, parentDraftOf, parentInputOf, type FamilyDraft, type ParentDraft } from "@/components/people/person-fields"
import { familyNameFor, findFamilyDuplicates, validateFamily, type DuplicateHit, familyDisplay } from "@/domain/rules/people"
import { DuplicateDialog } from "./duplicate-dialog"
import type { Family, Parent } from "@/domain/types"
import { uid } from "@/data/seed"
import { report } from "@/lib/feedback"
import { useStore } from "@/store/store"
import { nm } from "@/lib/i18n"

const t = DICT.th

/** each parent being edited + the stored record it came from (keeps its LINE link when rows are removed / reordered) */
type Row = { draft: ParentDraft; stored?: Parent }

/**
 * Shared with families/page.tsx and the Inbox "create family from this conversation" flow.
 * owner 2026-10-15: exactly the fields of the parent's LINE form (components/people/person-fields) — what an admin
 * types for a walk-in lands where a form answer would. The family is named after the main parent's surname unless typed.
 */
export type FamilyFormOnly = "family" | "newParent" | { parent: number }

export function FamilyForm({ family, initialName, initialParent, only, onClose, onSaved }: { family?: Family; initialName?: string; initialParent?: { name: string; phone?: string }; /** owner 2026-11-25: edit ONE thing — the family's own fields, one guardian, or a new guardian (unset = everything, as when creating a family) */ only?: FamilyFormOnly; onClose: () => void; onSaved?: (f: Family) => void }) {
  const save = useStore((s) => s.saveFamily)
  // owner 2026-11-19: a Liclass branch writes names surname-first
  const branch = useBranch()
  const branchSf = branch.brand === "liclass"
  const families = useStore((s) => s.families)
  const students = useStore((s) => s.students)
  const [dupes, setDupes] = useState<DuplicateHit<Family>[] | null>(null)
  const [rows, setRows] = useState<Row[]>(() => {
    const base: Row[] = family?.parents.length
      ? family.parents.map((p) => ({ draft: parentDraftOf(p, branchSf), stored: p }))
      : [{ draft: { ...emptyParentDraft(initialParent?.name, branchSf), phones: [initialParent?.phone ?? ""] } }]
    return only === "newParent" ? [...base, { draft: emptyParentDraft("", branchSf) }] : base
  })
  // which guardians / sections this form shows (the rest are kept as they are and saved with it)
  const showParent = (i: number) => !only || only === "newParent" ? (only !== "newParent" || i === rows.length - 1) : only === "family" ? false : only.parent === i
  const showFamily = !only || only === "family"
  const [primaryIdx, setPrimaryIdx] = useState(() => Math.max(0, family?.parents.findIndex((p) => p.primary) ?? 0))
  const [fam, setFam] = useState<FamilyDraft>(() => family ? {
    ...emptyFamilyDraft(),
    name: nm(family.name), nameEn: family.nameEn ?? "", acquisitions: family.sources ?? [],
    address: family.address ?? "", parts: addressPartsOf(family.address, family.addressParts), province: family.province ?? "", postcode: family.postcode ?? "", location: family.location, addressNote: family.addressNote ?? "",
    wantTax: !!family.taxInfo, tax: family.taxInfo ?? { customerName: "", taxId: "", address: "" },
    referral: family.referralText ?? "", pdpa: family.pdpa ?? "",
  } : { ...emptyFamilyDraft(), name: initialName ?? "" })
  const [touched, setTouched] = useState(false)
  const [newId] = useState(() => uid("fa"))

  const built: Family = {
    ...(family ?? { id: newId }),
    name: familyNameFor(fam.name, rows[primaryIdx]?.draft.last),
    nameEn: fam.nameEn.trim() || undefined,
    parents: rows.map(({ draft, stored }, i) => {
      const p = parentInputOf(draft, i === primaryIdx)
      return { ...stored, name: nm(p.name), nameEn: p.nameEn, phone: p.phone, altPhones: p.altPhones?.length ? p.altPhones : undefined, email: p.email, relationship: p.relationship, birthDate: p.birthDate, primary: i === primaryIdx, lineLinked: stored?.lineLinked ?? false }
    }),
    sources: fam.acquisitions.length ? fam.acquisitions : undefined,
    address: fam.address.trim() || undefined, addressParts: fam.address.trim() ? fam.parts : undefined, province: fam.province.trim() || undefined, postcode: fam.postcode.trim() || undefined,
    location: fam.location, addressNote: fam.addressNote.trim() || undefined,
    taxInfo: fam.wantTax && (fam.tax.customerName.trim() || fam.tax.taxId.trim()) ? fam.tax : undefined,
  }
  const errs = validateFamily(built)
  const err = (field: string) => (touched && errs.find((e) => e.field === field)?.message) || undefined
  const setDraft = (i: number, patch: Partial<ParentDraft>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, draft: { ...r.draft, ...patch } } : r)))

  const inPanel = useInPanel()
  const finish = (r: ReturnType<typeof save>, msg: string) => {
    if (report(r, msg)) {
      onSaved?.(r.value)
      if (!inPanel) onClose()
    }
  }
  const submit = () => {
    setTouched(true)
    if (errs.length) { finish(save(built), ""); return }
    // owner 2026-10-29: a new family whose phone / LINE / address is already on file → the admin decides
    const hits = family ? [] : findFamilyDuplicates(built, families)
    if (hits.length) { setDupes(hits); return }
    finish(save(built), "บันทึกครอบครัวแล้ว")
  }
  /** รวม: keep the family on file — add the parents typed here that it doesn't have yet, fill in empty fields */
  const mergeInto = (old: Family) => {
    const digits = (x: string) => x.replace(/\D/g, "")
    const known = new Set(old.parents.flatMap((p) => [p.phone, ...(p.altPhones ?? [])]).map(digits))
    const extra = built.parents.filter((p) => !known.has(digits(p.phone))).map((p) => ({ ...p, primary: false }))
    finish(save({
      ...old, parents: [...old.parents, ...extra],
      address: old.address ?? built.address, addressParts: old.addressParts ?? built.addressParts, postcode: old.postcode ?? built.postcode, province: old.province ?? built.province,
      location: old.location ?? built.location, addressNote: old.addressNote ?? built.addressNote, taxInfo: old.taxInfo ?? built.taxInfo,
      sources: old.sources ?? built.sources,
    }), extra.length ? `ใช้ครอบครัวเดิม "${familyDisplay(old.name)}" · เพิ่มผู้ปกครอง ${extra.length} คน — ไม่ได้สร้างซ้ำ` : `ใช้ครอบครัวเดิม "${familyDisplay(old.name)}" — ไม่ได้สร้างซ้ำ`)
  }

  return (
    <FormShell className="max-h-[92vh] sm:max-w-xl" onClose={onClose} title={!family ? "เพิ่มครอบครัว" : only === "newParent" ? "เพิ่มผู้ปกครอง" : only && only !== "family" ? `แก้ไข ${rows[only.parent]?.stored?.name || "ผู้ปกครอง"}` : `แก้ไข ${familyDisplay(family.name)}`}
      description="ช่องเดียวกับฟอร์มที่ผู้ปกครองกรอกใน LINE — ข้อมูลเก็บที่เดียวกัน"
      footer={<><Button variant="ghost" onClick={onClose}>ยกเลิก</Button><Button onClick={submit}>{family ? "บันทึก" : "เพิ่มครอบครัว"}</Button></>}>
      {(!only || rows.some((_, i) => showParent(i))) && <section className="space-y-2">
        {!only && <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">{t.parentTitle}</p>
          <Button size="xs" variant="secondary" onClick={() => setRows((rs) => [...rs, { draft: emptyParentDraft("", branchSf) }])}><PlusIcon /> {t.addParent}</Button>
        </div>}
        {rows.map((r, i) => showParent(i) && (
          <div key={i} className="space-y-3 rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">{t.parentN(i + 1)}</p>
              <div className="flex items-center gap-2">
                {rows.length > 1 && <label className="flex items-center gap-1.5 text-xs"><Checkbox checked={primaryIdx === i} onCheckedChange={() => setPrimaryIdx(i)} /> {t.primaryParent}</label>}
                <Button size="icon-s" variant="ghost" className="text-danger" disabled={rows.length === 1} aria-label={t.remove}
                  onClick={() => { setRows((rs) => rs.filter((_, j) => j !== i)); setPrimaryIdx((p) => (p === i ? 0 : p > i ? p - 1 : p)) }}><TrashIcon /></Button>
              </div>
            </div>
            <ParentFields t={t} value={r.draft} onChange={(patch) => setDraft(i, patch)} linked={r.stored?.lineLinked ? r.stored.name : undefined}
              errors={{ name: err(`parent${i}.name`), phone: err(`parent${i}.phone`) }} />
          </div>
        ))}
        {err("parents") && <p className="text-xs text-danger">{err("parents")}</p>}
      </section>}

      {showFamily && <section className="space-y-2">
        <p className="text-sm font-semibold">{t.family}</p>
        <div className="rounded-2xl border p-3">
          <FamilyFields t={t} value={fam} onChange={(patch) => setFam((x) => ({ ...x, ...patch }))} parentLast={rows[primaryIdx]?.draft.last ?? ""}
            errors={{ name: err("name"), postcode: err("postcode") }} branchProvince={branch.province} />
        </div>
      </section>}
      {dupes && (
        <DuplicateDialog title="พบครอบครัวที่อาจซ้ำ" description="ระบบพบครอบครัวที่อาจเป็นครอบครัวเดียวกัน — ถ้าใช่ ให้รวมกับครอบครัวเดิม ถ้าไม่ใช่ ให้เพิ่มเป็นครอบครัวใหม่" hits={dupes} mergeLabel="รวม — ใช้ครอบครัวนี้" newLabel="ไม่ใช่ — เพิ่มเป็นครอบครัวใหม่"
          onClose={() => setDupes(null)} onNew={() => { setDupes(null); finish(save(built), "บันทึกครอบครัวแล้ว") }} onMerge={(old) => { setDupes(null); mergeInto(old) }}
          render={(x) => (
            <span className="flex flex-col">
              <span className="font-medium">{familyDisplay(x.name)} <span className="font-normal text-muted-foreground">· {x.parents.map((p) => `${p.name} ${p.phone}`).join(", ")}</span></span>
              <span className="text-xs text-muted-foreground">ลูก: {students.filter((y) => y.familyId === x.id).map((y) => y.nickname).join(", ") || "—"}</span>
            </span>
          )} />
      )}
    </FormShell>
  )
}
