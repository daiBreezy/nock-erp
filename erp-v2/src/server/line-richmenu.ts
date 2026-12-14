import { RICH_MENU, RICH_MENU_ORDER, type RichMenuKey } from "@/domain/rules/rich-menu"

// LINE Rich Menu per person (owner 2026-12-14). The four menus are created once by `scripts/richmenu-setup.mjs`
// (on the OA by the owner, named "NA 1 · …", "NA 2 · …", "NA 3-1 · …", "NA 3-2 · …"); the default menu is the Lead menu, so a Lead needs no link at all. Everyone else is linked to
// theirs here. Menu ids are looked up by name from LINE itself — nothing to keep on disk (Vercel's disk is wiped).

const API = "https://api.line.me/v2/bot"

let cache: { at: number; ids: Partial<Record<RichMenuKey, string>> } | null = null

async function call(path: string, init?: RequestInit) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN
  if (!token) throw new Error("LINE_CHANNEL_ACCESS_TOKEN not configured")
  return fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers }, signal: AbortSignal.timeout(8000) })
}

async function menuIds(): Promise<Partial<Record<RichMenuKey, string>>> {
  if (cache && Date.now() - cache.at < 60_000) return cache.ids
  const res = await call("/richmenu/list")
  if (!res.ok) throw new Error(`richmenu/list ${res.status}`)
  const list = ((await res.json()) as { richmenus?: { richMenuId: string; name: string }[] }).richmenus ?? []
  const ids: Partial<Record<RichMenuKey, string>> = {}
  for (const k of RICH_MENU_ORDER) ids[k] = list.find((m) => m.name.startsWith(`${RICH_MENU[k].lineName} `) || m.name === RICH_MENU[k].lineName)?.richMenuId
  cache = { at: Date.now(), ids }
  return ids
}

export interface RichMenuAssignment { lineUserId: string; menu: RichMenuKey }

/** Link each person to their menu. A Lead is unlinked so the default (Lead) menu shows. Returns how many changed / failed. */
export async function applyRichMenus(assign: RichMenuAssignment[]): Promise<{ done: number; failed: number; missing: RichMenuKey[] }> {
  const ids = await menuIds()
  const missing = RICH_MENU_ORDER.filter((k) => !ids[k])
  let done = 0, failed = 0
  for (const a of assign) {
    const id = ids[a.menu]
    if (a.menu === "lead") {
      const res = await call(`/user/${encodeURIComponent(a.lineUserId)}/richmenu`, { method: "DELETE" })
      res.ok || res.status === 404 ? done++ : failed++
    } else if (id) {
      const res = await call(`/user/${encodeURIComponent(a.lineUserId)}/richmenu/${id}`, { method: "POST" })
      res.ok ? done++ : failed++
    } else failed++
  }
  return { done, failed, missing }
}
