import { createAvatar } from "@dicebear/core"
import * as dylan from "@dicebear/dylan"
import * as micah from "@dicebear/micah"

/**
 * owner 2026-12-03 — the picture of someone who has NOT uploaded one (made here, offline, from the id — the same person always looks the same):
 *  · a student → DiceBear "dylan"  (https://www.dicebear.com/styles/dylan/)
 *  · a teacher / staff → DiceBear "micah"  (https://www.dicebear.com/styles/micah/)
 * Results are kept in a Map, so a long list draws each face once.
 */
const cache = new Map<string, string>()
const BG = ["ffd5dc", "d1d4f9", "c0aede", "b6e3f4", "ffdfbf", "d9f2d9", "fff2b3"]
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

const GIRL_HAIR = ["wavy", "longCurls", "buns", "bangs", "roundBob", "parting"] as const
const BOY_HAIR = ["plain", "shortCurls", "spiky", "fluffy", "flatTop", "shaggy"] as const

/** a student's cartoon (dylan); `gender` picks the hair family */
export function studentAvatar(id: string, gender?: "male" | "female"): string {
  const key = `s|${id}|${gender ?? ""}`
  let uri = cache.get(key)
  if (!uri) {
    const h = hash(id)
    const pool = gender === "female" ? GIRL_HAIR : gender === "male" ? BOY_HAIR : [...GIRL_HAIR, ...BOY_HAIR]
    uri = createAvatar(dylan, {
      seed: id, size: 128, backgroundColor: [BG[h % BG.length]], backgroundType: ["solid"], hair: [pool[h % pool.length]], skinColor: [h % 4 === 0 ? "c26450" : "ffd6c0"],
      hairColor: ["000000"], facialHairProbability: 0,
    }).toDataUri()
    cache.set(key, uri)
  }
  return uri
}

/** a teacher's / staff member's cartoon (micah) */
export function staffAvatar(id: string): string {
  const key = `t|${id}`
  let uri = cache.get(key)
  if (!uri) {
    const h = hash(id)
    uri = createAvatar(micah, { seed: id, size: 128, backgroundColor: [BG[(h >> 3) % BG.length]], backgroundType: ["solid"], baseColor: [h % 5 === 0 ? "ac6651" : "f9c9b6"] }).toDataUri()
    cache.set(key, uri)
  }
  return uri
}
