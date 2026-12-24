// What has been changed on /kit and not yet written into the code (owner 2026-12-24): each page saves its own changes into one list,
// the list can be opened and any one of them taken back, and only the list is written. `work` = what the examples show, `saved` = the list.
import type { ClassSwap } from "./class-swap"
import type { CssTokens, TokenEdit } from "./css-tokens"
import { isChanged, type VariantTry } from "./variant"

export interface Changes { edits: TokenEdit[]; swaps: ClassSwap[]; tries: VariantTry[] }
export const NONE: Changes = { edits: [], swaps: [], tries: [] }

/** one change = one token (both modes; the icon source's two flags count as one), one class swap, or one part's variant */
export const editId = (e: TokenEdit) => `t:${e.name === "icon-lucide" ? "icon-material" : e.name}`
export const swapId = (s: ClassSwap) => `s:${s.file}|${s.literal}|${s.prop}|${s.from}|${s.variant}`
export const tryId = (t: VariantTry) => `v:${t.kind}|${t.was}|${t.label}`

/** the changes there are to write: a token back at the code's own value, or a variant only the example can show, is none */
export function idsOf(c: Changes, tokens: CssTokens): string[] {
  return [...new Set([
    ...c.edits.filter((e) => e.value !== (e.name.includes("@") ? tokens.over?.[e.name] ?? "" : tokens[e.mode][e.name])).map(editId),
    ...c.swaps.map(swapId),
    ...c.tries.filter((t) => t.found && isChanged(t)).map(tryId),
  ])]
}
export const only = (c: Changes, ids: ReadonlySet<string>): Changes => ({ edits: c.edits.filter((e) => ids.has(editId(e))), swaps: c.swaps.filter((s) => ids.has(swapId(s))), tries: c.tries.filter((t) => ids.has(tryId(t))) })
const without = (c: Changes, ids: ReadonlySet<string>): Changes => ({ edits: c.edits.filter((e) => !ids.has(editId(e))), swaps: c.swaps.filter((s) => !ids.has(swapId(s))), tries: c.tries.filter((t) => !ids.has(tryId(t))) })
export const drop = without
/** `into`, with these changes as they are in `from` */
export function take(from: Changes, into: Changes, ids: ReadonlySet<string>): Changes {
  const a = without(into, ids), b = only(from, ids)
  return { edits: [...a.edits, ...b.edits], swaps: [...a.swaps, ...b.swaps], tries: [...a.tries, ...b.tries] }
}
const shape = (c: Changes, id: string) => { const o = only(c, new Set([id])); return JSON.stringify([o.edits.map((e) => `${e.mode} ${e.name} ${e.value}`).sort(), o.swaps.map((s) => s.to), o.tries.map((t) => t.to)]) }
export const same = (a: Changes, b: Changes, id: string) => shape(a, id) === shape(b, id)
/** changed since it was last saved into the list */
export const dirtyIds = (work: Changes, saved: Changes, tokens: CssTokens) => [...new Set([...idsOf(work, tokens), ...idsOf(saved, tokens)])].filter((id) => !same(work, saved, id))
