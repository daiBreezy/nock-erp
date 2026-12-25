// Gives a part of a shared component another colour, corner or size, in the component's own file (owner 2026-12-24).
// { find } → where the clicked colour is written; { swaps } → writes the change. Only files listed on /kit, only on this Mac.
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { NextResponse } from "next/server"
import { COMPONENTS, PICK_GROUPS, type ComponentInfo } from "@/data/design-system"
import { applySwaps, findLiteral, type ClassSwap, type InkSource } from "@/design/class-swap"
import { commitDesign, newVersionId, VERSION_ID } from "@/server/design-git"
import { onlyHere } from "../design-tokens/guard"

const filesOf = (c: ComponentInfo) => [c.file, ...(c.also ?? [])]
const FILES = new Set(COMPONENTS.flatMap(filesOf))
const TOKENS = new Set(PICK_GROUPS.flatMap((g) => g.tokens).map((c) => c.name))
const path = (file: string) => join(process.cwd(), "src", file)

export async function POST(req: Request) {
  const no = onlyHere(req)
  if (no) return no
  const body = (await req.json().catch(() => null)) as { find?: InkSource; swaps?: ClassSwap[]; version?: string } | null
  try {
    if (body?.find) {
      const src = body.find
      const names = [...new Set(COMPONENTS.filter((c) => src.comps.includes(c.id)).flatMap(filesOf))]
      const files = await Promise.all(names.map(async (file) => ({ file, text: await readFile(path(file), "utf8") })))
      return NextResponse.json({ found: findLiteral(files, src) })
    }
    const swaps = body?.swaps
    if (!Array.isArray(swaps) || !swaps.length || swaps.length > 50 || !swaps.every((s) => FILES.has(s?.file))) return NextResponse.json({ error: "ข้อมูลสีไม่ถูกต้อง" }, { status: 400 })
    // all of it is worked out before anything is written
    const next = await Promise.all([...new Set(swaps.map((s) => s.file))].map(async (file) => ({ file, text: applySwaps(await readFile(path(file), "utf8"), swaps.filter((s) => s.file === file), TOKENS) })))
    for (const { file, text } of next) await writeFile(path(file), text)
    const files = next.map((n) => n.file)
    const git = await commitDesign(files, files.map((f) => f.split("/").pop()!.replace(/\.tsx$/, "")).join(", "), VERSION_ID.test(String(body?.version)) ? body!.version! : newVersionId())
    return NextResponse.json({ ok: true, git })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" }, { status: 400 })
  }
}
