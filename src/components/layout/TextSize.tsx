"use client"

import { useEffect } from "react"
import { useDeviceValue } from "@/hooks/useDeviceValue"
import { TEXT_SIZE_KEY, textSizePx } from "@/lib/text-size"

/** Applies the reading size chosen in Settings on every page. */
export function TextSize() {
  const [size] = useDeviceValue(TEXT_SIZE_KEY)
  useEffect(() => {
    document.documentElement.style.fontSize = textSizePx(size)
  }, [size])
  return null
}
