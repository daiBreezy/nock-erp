// Saves colours, text sizes and Button sizes picked on /kit into app/globals.css — the one real source of the Design System (owner 2026-12-24).
// Only on this Mac while developing: the shared demo / production build and other devices can look, never write.
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { NextResponse } from "next/server"
import { EDITABLE_COLOURS, HIDDEN_TOKENS, ICON_TOKENS, SIZE_TOKENS } from "@/data/design-system"
import { applyTokenEdits, type TokenEdit } from "@/design/css-tokens"
import { commitDesign, newVersionId, VERSION_ID } from "@/server/design-git"
import { onlyHere } from "./guard"

const ALLOWED = new Set([...ICON_TOKENS, ...SIZE_TOKENS.map((t) => t.name), ...EDITABLE_COLOURS.map((c) => c.name), ...Object.keys(HIDDEN_TOKENS).filter((n) => n === "input" || n.startsWith("sidebar"))])

export async function POST(req: Request) {
  const no = onlyHere(req)
  if (no) return no
  const body = (await req.json().catch(() => null)) as { edits?: TokenEdit[]; version?: string } | null
  const edits = body?.edits
  const valid = Array.isArray(edits) && edits.length > 0 && edits.length <= 400 &&
    edits.every((e) => (ALLOWED.has(String(e?.name).split("@")[0]) || /^(?:look|ctl)-[a-z-]+@[a-z]+$/.test(String(e?.name))) && (e.mode === "light" || e.mode === "dark") && typeof e.value === "string")
  if (!valid) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 })
  const file = join(process.cwd(), "src/app/globals.css")
  try {
    await writeFile(file, applyTokenEdits(await readFile(file, "utf8"), edits))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" }, { status: 400 })
  }
  // one version per Confirm Change: committed (and pushed) now, so nothing can quietly write the old values back
  const names = [...new Set(edits.map((e) => e.name))]
  const git = await commitDesign(["app/globals.css"], `${names.slice(0, 6).join(", ")}${names.length > 6 ? ` +${names.length - 6}` : ""}`, VERSION_ID.test(String(body?.version)) ? body!.version! : newVersionId())
  return NextResponse.json({ ok: true, git })
}
