import { STATUS, type Tone } from "@/components/app/badges"
import type { Invoice } from "@/domain/types"

/** an invoice's status colour — the language in badges.tsx › STATUS (owner 2026-12-01) */
export function invoiceTone(inv: Invoice): Tone {
  if (inv.status === "void") return STATUS.bad
  if (inv.status === "paid") return STATUS.done
  // we approve · we issue the number · we send it (approved + numbered = "รอส่ง")
  if (inv.status === "pending_approval" || inv.status === "approved") return STATUS.todo
  if (inv.status === "sent") return STATUS.waiting // waiting for the parent to pay
  return STATUS.idle
}
