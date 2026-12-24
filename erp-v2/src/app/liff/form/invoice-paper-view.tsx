"use client"

// owner 2026-11-30: the parent sees the real A4 invoice paper (the same one the office prints) as a THUMB in a list — tap one to
// open it full screen: first FITTED to the screen, then the parent zooms / moves it, saves it as a PDF or shares it.
// Drawn from the copy that travels with the form (no ERP data on this page).

import { useLayoutEffect, useRef, useState } from "react"
import { toJpeg } from "html-to-image"
import { DownloadIcon, LoaderCircleIcon, Share2Icon, XIcon } from "@/components/icons"
import { DocumentPaper } from "@/components/billing/document-paper"
import { PAGE_W, ZoomButtons, ZoomPaper } from "@/components/billing/zoom-paper"
import { Button } from "@/components/ui/button"
import { DOC_LABELS } from "@/domain/rules/documents"
import type { InvoicePaperData } from "@/domain/types"
import { dataUrlBytes, jpegToPdf } from "@/lib/jpeg-pdf"

export interface PaperLabels { view: string; close: string; zoomOut: string; zoomIn: string; fit: string; save: string; share: string; fail: string }

function Paper({ p }: { p: InvoicePaperData }) {
  const L = DOC_LABELS[p.lang]
  return <DocumentPaper kind="invoice" embed lang={p.lang} company={p.company} titlePrimary={L.invoice} titleEn="INVOICE" number={p.number} date={p.date} customer={p.customer} lineUrl={p.lineUrl}
    items={p.items} total={p.total} bank={p.bank} memo={p.memo} dueBy={p.dueBy} signer={p.signer} authorizer={p.authorizer} />
}

/** owner 2026-11-30: a SQUARE thumb (1:1) — the paper shrunk to the width of the box, its top part (logo · number · customer), the rest cropped */
function Thumb({ p }: { p: InvoicePaperData }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.1)
  useLayoutEffect(() => {
    const measure = () => { if (box.current) setScale(box.current.clientWidth / PAGE_W) }
    measure()
    const ro = new ResizeObserver(measure)
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="relative aspect-square w-24 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-foreground/15">
      <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ width: PAGE_W, transform: `scale(${scale})` }}><Paper p={p} /></div>
    </div>
  )
}

/** full screen: the paper fitted to the screen first (ZoomPaper), then + / − / drag · Save as PDF · Share */
function FullScreen({ p, labels, onClose }: { p: InvoicePaperData; labels: PaperLabels; onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  // this only mounts after a tap (never on the server), so the browser can be asked straight away
  const canShare = typeof navigator.share === "function"
  /** the paper, drawn at full size off screen → JPEG → a one-page PDF */
  const makePdf = async () => {
    const node = sheet.current
    if (!node) throw new Error("no paper")
    const w = node.offsetWidth, h = node.offsetHeight
    const url = await toJpeg(node, { quality: 0.92, pixelRatio: 2, backgroundColor: "#ffffff", width: w, height: h })
    return new File([jpegToPdf(dataUrlBytes(url), w * 2, h * 2) as BlobPart], `${p.number}.pdf`, { type: "application/pdf" })
  }
  const run = async (what: "save" | "share") => {
    setBusy(true); setMsg("")
    try {
      const file = await makePdf()
      if (what === "save") {
        const href = URL.createObjectURL(file)
        const a = document.createElement("a")
        a.href = href; a.download = file.name
        document.body.appendChild(a); a.click(); a.remove()
        setTimeout(() => URL.revokeObjectURL(href), 10_000)
      } else if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: p.number })
      else await navigator.share({ title: p.number, text: `${p.number} · ${p.total.toLocaleString()}฿` })
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setMsg(labels.fail) // the parent closing the share sheet is not an error
    } finally { setBusy(false) }
  }
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-foreground">
      <ZoomPaper className="min-h-0 flex-1 overflow-auto" labels={{ out: labels.zoomOut, in: labels.zoomIn, fit: labels.fit }}
        bar={(c) => (
          <div className="flex shrink-0 items-center gap-1.5 px-2 pt-2">
            <Button type="button" size="icon-s" variant="secondary" aria-label={labels.close} title={labels.close} onClick={onClose}><XIcon /></Button>
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-background">{p.number}</span>
            {msg && <span className="hidden text-xs text-background sm:inline">{msg}</span>}
            <ZoomButtons c={c} onDark />
            <Button type="button" size="icon-s" variant="secondary" aria-label={labels.save} title={labels.save} disabled={busy} onClick={() => run("save")}>{busy ? <LoaderCircleIcon className="animate-spin" /> : <DownloadIcon />}</Button>
            {canShare && <Button type="button" size="icon-s" variant="secondary" aria-label={labels.share} title={labels.share} disabled={busy} onClick={() => run("share")}><Share2Icon /></Button>}
          </div>
        )}>
        <Paper p={p} />
      </ZoomPaper>
      {msg && <p className="px-3 pb-2 text-center text-xs text-background sm:hidden">{msg}</p>}
      {/* the same paper at its real size, off screen — what is saved / shared (the screen copy is scaled) */}
      <div aria-hidden className="pointer-events-none fixed top-0" style={{ left: -10000, width: PAGE_W }}><div ref={sheet} style={{ width: PAGE_W }}><Paper p={p} /></div></div>
    </div>
  )
}

/** a list of thumbs (number + total beside each); `open` = which one is full screen (null = none) */
export function InvoicePaperView({ papers, open, onOpen, labels, amounts }: { papers: InvoicePaperData[]; open: number | null; onOpen: (i: number | null) => void; labels: PaperLabels; /** what to show right of each thumb: a small label + the amount */ amounts: { label: string; value: number }[] }) {
  return (
    <div className="space-y-2">
      {papers.map((p, i) => (
        <Button key={i} type="button" variant="row" size="inline" onClick={() => onOpen(i)} aria-label={`${labels.view} ${p.number}`} className="flex h-auto w-full items-center gap-3 text-left">
          <Thumb p={p} />
          <span className="min-w-0 flex-1 space-y-0.5">
            {papers.length > 1 && <span className="block truncate text-sm font-medium">{p.customer.name}</span>}
            <span className="block truncate font-mono text-xs text-muted-foreground">{p.number}</span>
            <span className="block text-xs text-muted-foreground">{amounts[i]?.label}</span>
            <span className="block text-lg font-semibold tabular-nums">{amounts[i]?.value.toLocaleString()}฿</span>
          </span>
        </Button>
      ))}
      {open !== null && papers[open] && <FullScreen p={papers[open]} labels={labels} onClose={() => onOpen(null)} />}
    </div>
  )
}
