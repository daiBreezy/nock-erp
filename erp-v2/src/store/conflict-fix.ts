import { create } from "zustand"
import type { ID, Session } from "@/domain/types"

/**
 * owner 2026-12-21: on desktop the clash fixer is a floating panel over the Calendar (no overlay) and hovering a fix
 * previews the result right on the calendar. This tiny store links the panel, the calendar and the places that open it.
 */
export type SessionPatch = Partial<Pick<Session, "date" | "start" | "minutes" | "teacherId" | "roomId" | "cancelled" | "studentIds">>
interface ConflictFixState {
  /** sessions being fixed (panel open) */
  ids: ID[] | null
  /** the calendar is mounted and can host the panel */
  docked: boolean
  /** what the hovered fix would do, per session */
  preview: Record<ID, SessionPatch> | null
  open: (ids: ID[]) => void
  close: () => void
  setDocked: (v: boolean) => void
  setPreview: (p: Record<ID, SessionPatch> | null) => void
}
export const useConflictFix = create<ConflictFixState>((set) => ({
  ids: null,
  docked: false,
  preview: null,
  open: (ids) => set({ ids, preview: null }),
  close: () => set({ ids: null, preview: null }),
  setDocked: (docked) => set({ docked }),
  setPreview: (preview) => set({ preview }),
}))
