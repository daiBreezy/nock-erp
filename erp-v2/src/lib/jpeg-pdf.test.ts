import { describe, expect, it } from "vitest"
import { dataUrlBytes, jpegToPdf } from "./jpeg-pdf"

const text = (b: Uint8Array) => new TextDecoder("latin1").decode(b)

describe("jpegToPdf — the parent saves the invoice as a PDF (2026-11-30)", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9])
  const pdf = jpegToPdf(jpeg, 1588, 2246)
  const s = text(pdf)
  it("is a one-page PDF that ends properly", () => {
    expect(s.startsWith("%PDF-1.4")).toBe(true)
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true)
    expect(s).toContain("/Count 1")
    expect(s).toContain("/Width 1588 /Height 2246")
  })
  it("keeps the JPEG bytes untouched inside the image stream", () => {
    const at = s.indexOf("stream\n", s.indexOf("/DCTDecode")) + "stream\n".length
    expect([...pdf.slice(at, at + jpeg.length)]).toEqual([...jpeg])
  })
  it("its cross-reference table points at every object (a viewer can open it)", () => {
    const start = Number(/startxref\n(\d+)/.exec(s)![1])
    expect(s.slice(start, start + 4)).toBe("xref")
    const offsets = [...s.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]))
    expect(offsets).toHaveLength(5)
    offsets.forEach((o, i) => expect(s.slice(o, o + 8)).toBe(`${i + 1} 0 obj\n`))
  })
  it("fits the page: an A4 ratio fills it, a long image is scaled down to the height", () => {
    expect(s).toMatch(/q 595\.\d+ 0 0 841\.\d+ [\d.]+ 0\.00 cm/)
    const tall = text(jpegToPdf(jpeg, 1000, 4000))
    expect(tall).toMatch(/q 210\.\d+ 0 0 841\.89/)
  })
  it("reads a data URL", () => {
    expect([...dataUrlBytes("data:image/jpeg;base64,/9j/")]).toEqual([0xff, 0xd8, 0xff])
  })
})
