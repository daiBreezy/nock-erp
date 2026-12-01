/** Any CSS colour (hex, rgb, oklch, a var()-resolved value …) → [r, g, b] in 0‒1, by painting one pixel — the browser does the parsing. Falls back to a mid grey. */
let probe: CanvasRenderingContext2D | null | undefined
export function cssColorToRgb(css: string): [number, number, number] {
  if (probe === undefined) probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
  if (!probe) return [0.5, 0.5, 0.5]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = "#808080"
  probe.fillStyle = css // an unparsable value leaves the grey
  probe.fillRect(0, 0, 1, 1)
  const d = probe.getImageData(0, 0, 1, 1).data
  return [d[0] / 255, d[1] / 255, d[2] / 255]
}

/** the theme's primary colour right now (it changes with the theme tuner), as [r, g, b] 0‒1 */
export function themePrimaryRgb(el: HTMLElement): [number, number, number] {
  return cssColorToRgb(getComputedStyle(el).getPropertyValue("--color-primary").trim() || "#808080")
}
