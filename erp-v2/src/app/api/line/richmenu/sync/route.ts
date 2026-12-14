import { NextResponse } from "next/server"
import { RICH_MENU_ORDER, type RichMenuKey } from "@/domain/rules/rich-menu"
import { applyRichMenus } from "@/server/line-richmenu"

// Staff side (behind the demo password): the ERP says which Rich Menu each LINE-linked person should see.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { assign?: { lineUserId?: string; menu?: string }[] }
  if (!Array.isArray(body.assign)) return NextResponse.json({ ok: false, error: "no data" }, { status: 400 })
  const assign = body.assign.filter((a): a is { lineUserId: string; menu: RichMenuKey } => typeof a?.lineUserId === "string" && RICH_MENU_ORDER.includes(a.menu as RichMenuKey))
  try {
    return NextResponse.json({ ok: true, ...(await applyRichMenus(assign)) })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "LINE error" }, { status: 502 })
  }
}
