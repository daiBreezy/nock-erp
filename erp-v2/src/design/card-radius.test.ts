import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Card corner rule (owner 2026-12-25): a box that paints itself as a card uses one of two tokens, so nobody has to fix corners one by one.
 * short box (< 125px: KPI, tile, alert, one row) → rounded-card-sm (17) · anything taller, and popups → rounded-card (28)
 * Staff app only: the parent / LIFF phone screens and the /kit page draw their own.
 */
const root = join(process.cwd(), "src")
const files = (readdirSync(root, { recursive: true }) as string[])
  .filter((f) => f.endsWith(".tsx") && !/(^|\/)(liff|parent|kit)\//.test(f))

describe("card corners", () => {
  it("a bg-card box never picks its own radius", () => {
    const off = files.flatMap((f) => readFileSync(join(root, f), "utf8").split("\n").flatMap((line, i) =>
      (line.match(/"[^"]*"|`[^`]*`/g) ?? []).some((s) => /(?<![\w:-])bg-card(?![\w-])/.test(s) && /(?<![\w:-])rounded-(2xl|3xl|4xl|5xl|6xl|7xl|\[\d[^\]]*(rem|px)\])(?![\w-])/.test(s))
        ? [`${f}:${i + 1}`] : []))
    expect(off).toEqual([])
  })
})
