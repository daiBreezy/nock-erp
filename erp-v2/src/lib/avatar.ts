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

/** owner 2026-12-08: a student has only THREE faces, all smiling — a boy (blue), a girl (pink) and "not said" (purple, no hair). The same for everyone of that kind. */
const KIDS = {
  male: { bg: "b6e3f4", hair: "plain", hairColor: "000000" },
  female: { bg: "ffd5dc", hair: "buns", hairColor: "000000" },
  // no hair: the hair is painted in the skin colour so it disappears into the head
  other: { bg: "d1d4f9", hair: "plain", hairColor: "ffd6c0" },
} as const

/** a student's cartoon (dylan): by gender only — boy / girl / not said */
export function studentAvatar(_id: string, gender?: "male" | "female"): string {
  const kind = gender === "female" ? "female" : gender === "male" ? "male" : "other"
  const key = `s|${kind}`
  let uri = cache.get(key)
  if (!uri) {
    const k = KIDS[kind]
    uri = createAvatar(dylan, {
      seed: kind, size: 128, backgroundColor: [k.bg], backgroundType: ["solid"], hair: [k.hair], hairColor: [k.hairColor], skinColor: ["ffd6c0"],
      mood: ["happy"], facialHairProbability: 0,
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
