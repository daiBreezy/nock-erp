// One radius for both corners (owner 2026-12-25): the same 20px looks far less round as a squircle than as a plain corner, so a squircle
// gets a bigger radius inside, worked out so the middle of its curve sits exactly where the plain corner's does.
//
// A plain corner of radius r is a quarter circle: its middle (45°) is r·(1 − 1/√2) in from each edge.
// `corner-shape: squircle` = superellipse(2) = the curve |x|ⁿ + |y|ⁿ = 1 with n = 2² = 4, drawn in the R×R corner box: its middle is
// R·(1 − 2^(−1/4)) in from each edge. Same point ⇒ R = r · (1 − 1/√2) / (1 − 2^(−1/4)) ≈ r × 1.841.
export const SQUIRCLE_EXPONENT = 4
/** how far in from each edge the middle of the curve is, for a corner box of side 1 */
export const midInset = (n: number) => 1 - 2 ** (-1 / n)
export const SQUIRCLE_FACTOR = midInset(2) / midInset(SQUIRCLE_EXPONENT) // 1.8409…
/** the squircle radius that looks as round as a plain corner of `r` px */
export const squircleRadius = (r: number) => Math.round(r * SQUIRCLE_FACTOR * 100) / 100
/** a radius token as written in globals.css, without the squircle multiplier: "calc(1.75rem * var(--sq, 1))" → "1.75rem" */
export const plainRadius = (v: string) => v.replace(/^calc\((.*) \* var\(--sq, 1\)\)$/, "$1")
/** a radius bigger than half the short side is shrunk by the browser, so it no longer matches */
export const fits = (radius: number, short: number) => radius <= short / 2
