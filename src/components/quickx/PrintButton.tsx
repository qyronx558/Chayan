"use client"

import { useCallback } from "react"
import { Printer } from "lucide-react"
import { QUICKX } from "@/lib/quickx/brand"

export function PrintButton({ title }: { title: string }) {
  const handlePrint = useCallback(() => {
    const prevTitle = document.title
    const safe = title.replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 120)
    document.title = `${safe} - ${QUICKX.name}`
    const restore = () => {
      document.title = prevTitle
      window.removeEventListener("afterprint", restore)
    }
    window.addEventListener("afterprint", restore)
    // Fallback restore in case afterprint does not fire
    setTimeout(restore, 3000)
    window.print()
  }, [title])

  return (
    <button
      type="button"
      onClick={handlePrint}
      aria-label="Print or save as PDF"
      className="qx-icon-btn max-sm:!hidden"
    >
      <Printer className="h-5 w-5" aria-hidden />
    </button>
  )
}
