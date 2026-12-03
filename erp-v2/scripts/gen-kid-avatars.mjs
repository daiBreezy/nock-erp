// owner 2026-12-03 — cartoon avatars for ~60 % of the demo students (never photos of real children).
// Run: node scripts/gen-kid-avatars.mjs <students.json>   (a JSON list of [id, "male"|"female"]); writes public/avatars/kids/<id>.svg
// The same rule lives in src/data/photos.ts (`hasKidPhoto`) — keep the two hashes identical.
import { createAvatar } from "@dicebear/core"
import { adventurer } from "@dicebear/collection"
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"

const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const hasPhoto = (id) => hash(id) % 10 < 6
const BG = ["fde2e4", "e2ece9", "dfe7fd", "fff1c9", "e8def8", "d4f0f0", "ffe5d0"]
const SHORT = Array.from({ length: 19 }, (_, i) => `short${String(i + 1).padStart(2, "0")}`)
const LONG = Array.from({ length: 26 }, (_, i) => `long${String(i + 1).padStart(2, "0")}`)

const list = JSON.parse(readFileSync(process.argv[2], "utf8"))
mkdirSync("public/avatars/kids", { recursive: true })
let n = 0
for (const [id, gender] of list) {
  if (!hasPhoto(id)) continue
  const h = hash(id)
  const svg = createAvatar(adventurer, {
    seed: id, size: 128, radius: 50, backgroundColor: [BG[h % BG.length]],
    hair: gender === "female" ? [LONG[h % LONG.length]] : [SHORT[h % SHORT.length]],
    earringsProbability: gender === "female" ? 30 : 0, glassesProbability: 20, featuresProbability: 15,
  }).toString()
  writeFileSync(`public/avatars/kids/${id}.svg`, svg)
  n++
}
console.log("wrote", n)
