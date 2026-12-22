"use client"

import { createContext, useContext } from "react"

/**
 * owner 2026-12-23: inside the phone "ตัวเลือกของหน้านี้" sheet a dropdown / select is not a button that opens ANOTHER sheet — its choices are listed right there, as rows.
 * The sheet turns this on for everything it holds; <DropdownMenu> and <NativeSelect> read it on a phone.
 */
export const InlineMenusCtx = createContext<{ inline: boolean; close: () => void }>({ inline: false, close: () => {} })
export const useInlineMenus = () => useContext(InlineMenusCtx)
