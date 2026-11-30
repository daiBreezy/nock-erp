import { NextResponse } from "next/server"
import data from "@riz007/thai-address-data/data.json"
import { groupProvince, orderProvinces, type GeoRow } from "@/domain/rules/th-address"

// Thailand's provinces / districts / sub-districts / post codes (owner 2026-11-30). Served from the server so the parent's page never
// carries the 1 MB list: the provinces first, then one province's districts when it is picked. Public data, cacheable.
const rows = data as GeoRow[]
const provinces = [...new Set(rows.map((r) => r.province))]
const CACHE = { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }

export async function GET(req: Request) {
  const u = new URL(req.url)
  const province = u.searchParams.get("province")
  if (!province) return NextResponse.json({ provinces: orderProvinces(provinces, u.searchParams.get("branch") ?? undefined) }, { headers: CACHE })
  if (!provinces.includes(province)) return NextResponse.json({ districts: [] }, { headers: CACHE })
  return NextResponse.json({ districts: groupProvince(rows, province) }, { headers: CACHE })
}
