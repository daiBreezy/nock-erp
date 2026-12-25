// The versions of the Design System, one per Confirm Change on /kit, and going back to one of them (owner 2026-12-25).
// { list: true } → the versions, newest first · { restore: n } → the files as they were at version n, saved as a new version.
// Only on this Mac while developing. See server/design-git.ts.
import { NextResponse } from "next/server"
import { listVersions, restoreVersion } from "@/server/design-git"
import { onlyHere } from "../design-tokens/guard"

export async function POST(req: Request) {
  const no = onlyHere(req)
  if (no) return no
  const body = (await req.json().catch(() => null)) as { list?: boolean; restore?: number } | null
  try {
    if (body?.list) return NextResponse.json({ versions: await listVersions() })
    if (Number.isInteger(body?.restore) && body!.restore! > 0) {
      const r = await restoreVersion(body!.restore!)
      return r.error ? NextResponse.json({ error: r.error }, { status: 400 }) : NextResponse.json({ ok: true, git: r })
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "อ่านประวัติไม่ได้" }, { status: 400 })
  }
  return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 })
}
