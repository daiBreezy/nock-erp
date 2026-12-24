"use client"

import { BoxIcon, LayersIcon } from "@/components/icons"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import type { Course } from "@/domain/types"
import { cn } from "@/lib/utils"

/**
 * Single / Bundle for a table cell (owner 2026-12-08): no frame — it is low-importance, so just an icon + word, no pill while the column has room, the icon alone once it is narrow (the word opens on hover).
 * Single = one box, Bundle = stacked layers. Icon alone is centred, icon + word is left-aligned (header does the same via `leftWhenWide`). Needs a column that is as wide as its cell (the container query reads the cell).
 */
export function CourseKindTag({ kind }: { kind: Course["kind"] }) {
  const bundle = kind === "bundle"
  const Icon = bundle ? LayersIcon : BoxIcon
  const name = bundle ? "Bundle" : "Single"
  return (
    <span className="@container/k block w-full">
      <span className="mx-auto flex w-fit max-w-full justify-center @min-[4.5rem]/k:mx-0 @min-[4.5rem]/k:w-full @min-[4.5rem]/k:justify-start">
        <HoverCard>
          <HoverCardTrigger render={<span className="inline-flex max-w-full cursor-default" />}>
            <span className={cn("inline-flex items-center gap-1.5 text-xs", bundle ? "text-special-ink" : "text-muted-foreground")}><Icon className="size-4 shrink-0" /><span className="hidden @min-[4.5rem]/k:inline">{name}</span></span>
          </HoverCardTrigger>
          <HoverCardContent className="w-auto px-3 py-2 text-xs">{name}</HoverCardContent>
        </HoverCard>
      </span>
    </span>
  )
}
