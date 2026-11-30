/**
 * One JPEG → a one-page A4 PDF, no library (owner 2026-11-30: the parent can save / share the invoice as a PDF from the full-screen paper).
 * The paper is drawn to an image in the browser; this wraps that image in the smallest valid PDF (a DCT image on an A4 page, fitted to the width).
 */
const enc = new TextEncoder()

export function jpegToPdf(jpeg: Uint8Array, imgW: number, imgH: number): Uint8Array {
  const PW = 595.28, PH = 841.89 // A4 in points
  let w = PW, h = (PW * imgH) / imgW
  if (h > PH) { h = PH; w = (PH * imgW) / imgH }
  const x = (PW - w) / 2, y = PH - h
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let len = 0
  const push = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc.encode(b) : b; chunks.push(u); len += u.length }
  const obj = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = len
    push(`${n} 0 obj\n${body}`)
    if (stream) { push("\nstream\n"); push(stream); push("\nendstream") }
    push("\nendobj\n")
  }
  push("%PDF-1.4\n")
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>")
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>")
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>`)
  const content = enc.encode(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`)
  obj(4, `<< /Length ${content.length} >>`, content)
  obj(5, `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg)
  const xref = len
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, "0")} 00000 n \n`).join("")}`)
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  const out = new Uint8Array(len)
  let at = 0
  for (const c of chunks) { out.set(c, at); at += c.length }
  return out
}

/** "data:image/jpeg;base64,…" → bytes */
export function dataUrlBytes(url: string): Uint8Array {
  const bin = atob(url.slice(url.indexOf(",") + 1))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
