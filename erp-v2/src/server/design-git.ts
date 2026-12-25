// Every Confirm Change on /kit is one version of the Design System (owner 2026-12-25): its files are committed right away,
// so later work can't write the old values back over them unnoticed, and any version can be brought back from /kit › ประวัติเวอร์ชัน.
// A version = the commits carrying the same "Design-Kit: <id>" trailer (one Confirm Change can write globals.css and component files).
// Going back = undoing only what /kit changed after it, as a NEW version: other work in the same files stays, later versions stay in the list.
// Only on this Mac while developing (the routes check onlyHere). Commit only, on this Mac (owner 2026-12-25: "keep it on the machine first"):
// a push to main deploys the live site on Vercel. DESIGN_KIT_PUSH=on in .env.local = push each version to GitHub too.
import { execFile } from "node:child_process"
import { readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { promisify } from "node:util"
import { applyTokenEdits, parseTokens, type CssTokens, type Mode, type TokenEdit } from "@/design/css-tokens"

const run = promisify(execFile)
const SRC = join(process.cwd(), "src")
export const TRAILER = "Design-Kit"
/** the only files /kit writes: globals.css and the shared components */
export const DESIGN_FILE = /^(?:app\/globals\.css|components\/(?:app|ui)\/[\w.-]+\.tsx)$/
export const VERSION_ID = /^[a-z0-9]{4,20}$/

export interface GitResult { committed: boolean; pushed: boolean; note?: string }
export interface Version { id: string; n: number; at: string; subjects: string[]; shas: string[]; restoreOf?: number }

const git = async (...args: string[]) => (await run("git", args, { cwd: SRC, timeout: 30_000, maxBuffer: 8 << 20 })).stdout
const msgOf = (e: unknown) => (e as { stderr?: string })?.stderr?.trim() || (e instanceof Error ? e.message : String(e))
export const newVersionId = () => Date.now().toString(36)

async function push(): Promise<Pick<GitResult, "pushed" | "note">> {
  if (process.env.DESIGN_KIT_PUSH !== "on") return { pushed: false }
  try {
    await git("push")
    return { pushed: true }
  } catch (e) {
    const why = msgOf(e)
    return { pushed: false, note: /rejected|fetch first|non-fast-forward/.test(why)
      ? "บันทึกเวอร์ชันในเครื่องแล้ว แต่ push ขึ้น GitHub ไม่ได้ เพราะบน GitHub มีงานใหม่กว่า ต้อง git pull ก่อนแล้วค่อย push"
      : "บันทึกเวอร์ชันในเครื่องแล้ว แต่ push ขึ้น GitHub ไม่ได้ (ลอง git push เองอีกครั้ง)" }
  }
}

/** commits what /kit just wrote, as part of version `id`; never throws (the files are already written) */
export async function commitDesign(files: string[], what: string, id: string): Promise<GitResult> {
  const paths = [...new Set(files)].filter((f) => DESIGN_FILE.test(f))
  if (!paths.length) return { committed: false, pushed: false }
  try {
    const changed = (await git("status", "--porcelain", "--", ...paths)).trim()
    if (!changed) return { committed: false, pushed: false }
    // with paths, git commits exactly these files as they are now — anything else staged stays staged and out of this version
    await git("commit", "-m", `design(erp-v2): Confirm Change จาก /kit — ${what}`.slice(0, 200), "-m", `${TRAILER}: ${id}`, "--", ...paths)
    return { committed: true, ...(await push()) }
  } catch (e) {
    return { committed: false, pushed: false, note: `เขียนไฟล์แล้ว แต่บันทึกเวอร์ชัน (git commit) ไม่ได้: ${msgOf(e).slice(0, 160)}` }
  }
}

/** reads `git log` output (newest first) into versions; numbers start at 1 for the oldest */
export function parseVersions(log: string): Version[] {
  const groups: Omit<Version, "n">[] = []
  for (const rec of log.split("\x1e")) {
    const [sha, at, subject, trailers] = rec.trim().split("\x1f")
    if (!sha || !trailers) continue
    const [id, restore] = [trailers.match(new RegExp(`${TRAILER}: (\\S+)`))?.[1], trailers.match(new RegExp(`${TRAILER}-Restore: (\\S+)`))?.[1]]
    if (!id) continue
    const g = groups.find((x) => x.id === id)
    if (g) { g.shas.push(sha); g.subjects.push(subject) } else groups.push({ id, at, subjects: [subject], shas: [sha], ...(restore ? { restoreOf: Number(restore) } : {}) })
  }
  return groups.map((g, i) => ({ ...g, n: groups.length - i }))
}

export async function listVersions(): Promise<Version[]> {
  const log = await git("log", "-n", "500", `--grep=^${TRAILER}: `, `--format=%H%x1f%aI%x1f%s%x1f%(trailers:key=${TRAILER},key=${TRAILER}-Restore)%x1e`)
  return parseVersions(log)
}

/** the tokens /kit changed in one commit: name + mode, and the `@` ones (unlinked row values) */
export function changedTokens(before: CssTokens, after: CssTokens): { name: string; mode: Mode }[] {
  const out: { name: string; mode: Mode }[] = []
  for (const mode of ["light", "dark"] as const) for (const name of new Set([...Object.keys(before[mode]), ...Object.keys(after[mode])])) if (before[mode][name] !== after[mode][name]) out.push({ name, mode })
  for (const name of new Set([...Object.keys(before.over ?? {}), ...Object.keys(after.over ?? {})])) if (before.over?.[name] !== after.over?.[name]) out.push({ name, mode: "light" })
  return out
}
/** the edits that put those tokens back to what they were at the version (a token that did not exist then is left as it is) */
export function restoreEdits(changed: { name: string; mode: Mode }[], at: CssTokens, now: CssTokens): TokenEdit[] {
  const seen = new Set<string>(), out: TokenEdit[] = []
  for (const { name, mode } of changed) {
    const key = `${mode} ${name}`
    if (seen.has(key)) continue
    seen.add(key)
    const value = name.includes("@") ? at.over?.[name] ?? "" : at[mode][name]
    const current = name.includes("@") ? now.over?.[name] ?? "" : now[mode][name]
    if (value !== undefined && value !== current && (name.includes("@") || name in now.light)) out.push({ name, mode, value })
  }
  return out
}

/**
 * The Design System as it was at version `n`, saved as a new version. Only what /kit changed after it goes back:
 * in globals.css token by token (other work in the same lines stays), in a component file by taking those commits' changes out again.
 */
export async function restoreVersion(n: number): Promise<GitResult & { error?: string }> {
  const all = await listVersions()
  const target = all.find((v) => v.n === n)
  if (!target) return { committed: false, pushed: false, error: "ไม่พบเวอร์ชันนี้" }
  const later = all.filter((v) => v.n > n) // newest first
  if (!later.length) return { committed: false, pushed: false, error: "เวอร์ชันนี้คือเวอร์ชันล่าสุดอยู่แล้ว" }
  const shas = later.flatMap((v) => v.shas)
  const top = (await git("rev-parse", "--show-toplevel")).trim(), CSS = relative(top, join(SRC, "app/globals.css"))
  const at = (...args: string[]) => run("git", ["-C", top, ...args], { cwd: top, timeout: 30_000, maxBuffer: 8 << 20 }).then((r) => r.stdout)
  const filesOf = async (sha: string) => (await at("show", "--name-only", "--format=", sha)).split("\n").filter(Boolean)
  const files = [...new Set((await Promise.all(shas.map(filesOf))).flat())]
  if ((await at("diff", "--cached", "--name-only")).trim()) return { committed: false, pushed: false, error: "มีไฟล์ที่ stage ค้างไว้ใน git อยู่ ย้อนเวอร์ชันตอนนี้ไม่ได้ (commit หรือ unstage ก่อน)" }
  const dirty = (await at("status", "--porcelain", "--", ...files)).trim()
  if (dirty) return { committed: false, pushed: false, error: `มีงานที่ยังไม่ได้ commit ค้างอยู่ในไฟล์ดีไซน์ (${dirty.split("\n").map((l) => l.slice(3).split("/").pop()).join(", ")}) ย้อนเวอร์ชันตอนนี้แล้วงานนั้นอาจหาย` }
  const undo = async () => { await at("checkout", "HEAD", "--", ...files).catch(() => {}) } // they were clean: back to exactly the last commit
  try {
    // globals.css: token by token
    if (files.includes(CSS)) {
      const show = (sha: string) => at("show", `${sha}:${CSS}`).then(parseTokens).catch(() => null)
      const changed: { name: string; mode: Mode }[] = []
      for (const sha of shas) { const [b, a] = await Promise.all([show(`${sha}^`), show(sha)]); if (b && a) changed.push(...changedTokens(b, a)) }
      const then = await show(target.shas[0])
      const path = join(top, CSS), source = await readFile(path, "utf8")
      if (then) { const edits = restoreEdits(changed, then, parseTokens(source)); if (edits.length) await writeFile(path, applyTokenEdits(source, edits)) }
    }
    // component files: each later commit's change taken out again, newest first
    const others = files.filter((f) => f !== CSS)
    for (const sha of shas) {
      const mine = (await filesOf(sha)).filter((f) => others.includes(f))
      if (!mine.length) continue
      const patch = join(tmpdir(), `design-${sha.slice(0, 12)}.patch`)
      await writeFile(patch, await at("diff", "--binary", `${sha}^`, sha, "--", ...mine))
      try { await at("apply", "-R", patch) } catch {
        await undo()
        return { committed: false, pushed: false, error: `ย้อนไม่ได้ เพราะหลังเวอร์ชัน ${n} มีงานอื่นแก้ ${mine.map((f) => f.split("/").pop()).join(", ")} ตรงที่เดียวกันไว้` }
      } finally { await rm(patch, { force: true }) }
    }
    if (!(await at("status", "--porcelain", "--", ...files)).trim()) return { committed: false, pushed: false, error: `ค่าตอนนี้ตรงกับเวอร์ชัน ${n} อยู่แล้ว` }
    await at("add", "--", ...files)
    await at("commit", "-m", `design(erp-v2): กลับไปเวอร์ชัน ${n} จาก /kit`, "-m", `${TRAILER}: ${newVersionId()}\n${TRAILER}-Restore: ${n}`, "--", ...files)
    return { committed: true, ...(await push()) }
  } catch (e) {
    await undo()
    return { committed: false, pushed: false, error: `ย้อนเวอร์ชันไม่สำเร็จ: ${msgOf(e).slice(0, 160)}` }
  }
}
