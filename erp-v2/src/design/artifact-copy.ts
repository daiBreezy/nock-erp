// Is the Claude Artifact still the same as the code? A fingerprint of everything the copy is made from:
// globals.css, the list, the examples and the shared components. Server / script only (reads files).
import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const DIRS = ["components/app", "components/ui", "design/artifact"]
const FILES = ["app/globals.css", "data/design-system.ts", "components/kit/demos.tsx"]

export function designHash(src: string) {
  const files = [...FILES, ...DIRS.flatMap((d) => readdirSync(join(src, d), { encoding: "utf8" }).filter((f) => /\.(tsx?|md|html)$/.test(f) && !f.includes(".test.")).map((f) => `${d}/${f}`))].sort()
  const h = createHash("sha256")
  for (const f of files) h.update(f).update(readFileSync(join(src, f), "utf8").replace(/\r\n/g, "\n"))
  return h.digest("hex").slice(0, 16)
}
