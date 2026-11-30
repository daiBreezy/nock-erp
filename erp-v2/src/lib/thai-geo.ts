"use client"

import { useEffect, useState } from "react"
import type { GeoDistrict } from "@/domain/rules/th-address"

// owner 2026-11-30: the address dropdowns read /api/geo/th — the provinces once (ordered for the branch), a province's districts when it is picked.
// Cached for the session; a failed request gives nothing (the address block then falls back to plain text fields).
const provinceCache = new Map<string, Promise<string[]>>()
const districtCache = new Map<string, Promise<GeoDistrict[]>>()

export const loadProvinces = (branch = ""): Promise<string[]> => {
  if (!provinceCache.has(branch)) provinceCache.set(branch, fetch(`/api/geo/th?branch=${encodeURIComponent(branch)}`).then((r) => r.json()).then((j: { provinces?: string[] }) => j.provinces ?? []).catch(() => { provinceCache.delete(branch); return [] }))
  return provinceCache.get(branch)!
}

export const loadDistricts = (province: string): Promise<GeoDistrict[]> => {
  if (!province) return Promise.resolve([])
  if (!districtCache.has(province)) districtCache.set(province, fetch(`/api/geo/th?province=${encodeURIComponent(province)}`).then((r) => r.json()).then((j: { districts?: GeoDistrict[] }) => j.districts ?? []).catch(() => { districtCache.delete(province); return [] }))
  return districtCache.get(province)!
}

/** the provinces (null until loaded) and the districts of the picked province */
export function useThaiGeo(province: string, branch?: string) {
  const [provinces, setProvinces] = useState<string[] | null>(null)
  const [loaded, setLoaded] = useState<{ province: string; districts: GeoDistrict[] }>({ province: "", districts: [] })
  useEffect(() => { let on = true; void loadProvinces(branch).then((p) => on && setProvinces(p)); return () => { on = false } }, [branch])
  useEffect(() => { let on = true; if (province) void loadDistricts(province).then((d) => on && setLoaded({ province, districts: d })); return () => { on = false } }, [province])
  return { provinces, districts: loaded.province === province ? loaded.districts : [] }
}
