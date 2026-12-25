// Gives a Button / Pill / Badge inside a shared component another variant, in that component's own file (owner 2026-12-24).
// { find } → the tag that draws the clicked part; { changes } → writes. Only the shared components, only on this Mac.
import { readdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { NextResponse } from "next/server"
import { applyVariants, type Kind, type Part, type Props } from "@/design/variant"
import { commitDesign, newVersionId, VERSION_ID } from "@/server/design-git"
import { onlyHere } from "../design-tokens/guard"

const SRC = join(process.cwd(), "src")
const shared = async () => (await Promise.all(["components/app", "components/ui"].map(async (d) => (await readdir(join(SRC, d))).filter((f) => f.endsWith(".tsx") && !f.includes(".test.")).map((f) => `${d}/${f}`)))).flat()
interface Change { kind: Kind; file: string; tag: string; props: Props }

export async function POST(req: Request) {
  const no = onlyHere(req)
  if (no) return no
  const body = (await req.json().catch(() => null)) as { find?: Part; changes?: Change[]; version?: string } | null
  try {
    const names = await shared()
    const read = (f: string) => readFile(join(SRC, f), "utf8")
    if (body?.find) {
      const { findTag } = await import("@/design/variant-find")
      return NextResponse.json({ found: findTag(await Promise.all(names.map(async (file) => ({ file, text: await read(file) }))), await read("components/kit/demos.tsx"), body.find) })
    }
    const changes = body?.changes
    if (!Array.isArray(changes) || !changes.length || changes.length > 50 || !changes.every((c) => names.includes(c?.file))) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 })
    // all of it is worked out before anything is written
    const next = await Promise.all([...new Set(changes.map((c) => c.file))].map(async (file) => ({ file, text: applyVariants(await read(file), changes.filter((c) => c.file === file)) })))
    for (const { file, text } of next) await writeFile(join(SRC, file), text)
    const files = next.map((n) => n.file)
    const git = await commitDesign(files, `Variant ${files.map((f) => f.split("/").pop()!.replace(/\.tsx$/, "")).join(", ")}`, VERSION_ID.test(String(body?.version)) ? body!.version! : newVersionId())
    return NextResponse.json({ ok: true, git })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" }, { status: 400 })
  }
}
