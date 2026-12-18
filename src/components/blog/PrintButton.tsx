"use client"

import { useCallback } from "react"
import { Printer } from "lucide-react"

export function PrintButton({ title }: { title?: string }) {
  const handlePrint = useCallback(() => {
    const prevTitle = document.title
    if (title) {
      const safe = title.replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 120)
      if (safe) document.title = `${safe} - ChayanJobs Blog`
    }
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
      className="cj-btn cj-btn-outline max-sm:!hidden print:hidden"
    >
      <Printer className="h-4 w-4" aria-hidden /> Print or PDF
    </button>
  )
}
