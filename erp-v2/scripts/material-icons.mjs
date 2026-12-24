// Material Symbols (Rounded) for the app's icons (owner 2026-12-24). Run after adding a name to src/components/icons/material.json:
//   npm i --no-save material-symbols subset-font && node scripts/material-icons.mjs
// Writes the small fonts (only the icons we use, all four axes kept) and src/components/icons/index.tsx.
import { readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import subsetFont from "subset-font"

const DIR = join(dirname(fileURLToPath(import.meta.url)), "../src/components/icons")
const LIST = "https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsRounded%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints"
const map = JSON.parse(readFileSync(join(DIR, "material.json"), "utf8"))
const codes = Object.fromEntries((await (await fetch(LIST)).text()).trim().split("\n").map((l) => l.split(" ")))
const missing = Object.entries(map).filter(([, m]) => !codes[m])
if (missing.length) throw new Error(`No such Material Symbol: ${missing.map((m) => m.join(" = ")).join(", ")}`)

const text = [...new Set(Object.values(map))].map((m) => String.fromCodePoint(parseInt(codes[m], 16))).join("")
const axes = { GRAD: { min: -25, max: 200 }, opsz: { min: 20, max: 48 }, FILL: { min: 0, max: 1 }, wght: { min: 100, max: 700 } }
for (const style of ["outlined", "rounded", "sharp"]) {
  const full = readFileSync(createRequire(import.meta.url).resolve(`material-symbols/material-symbols-${style}.woff2`))
  writeFileSync(join(DIR, `material-${style}.woff2`), await subsetFont(full, text, { targetFormat: "woff2", noLayoutClosure: true, variationAxes: axes }))
}

const names = Object.keys(map).sort()
writeFileSync(join(DIR, "index.tsx"), `// Written by scripts/material-icons.mjs — add an icon in material.json, not here.
// Every icon of the app: Lucide's drawing and the Material Symbol, one of them shown (--icon-* in globals.css, chosen on /kit › ไอคอน).
// eslint-disable-next-line no-restricted-imports -- the one place that reaches the library
import * as L from "lucide-react"
import { withSymbol } from "./symbol"

// eslint-disable-next-line no-restricted-imports -- types of the library itself
export type { LucideIcon, LucideProps } from "lucide-react"
${names.map((n) => `export const ${n} = withSymbol(L.${n}, "${map[n]}", "\\u${codes[map[n]]}")`).join("\n")}
`)
console.log(`${names.length} icons, ${new Set(Object.values(map)).size} symbols`)
