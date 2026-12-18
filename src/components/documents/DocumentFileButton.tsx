import type { ReactNode } from "react"
import { FileText } from "lucide-react"
import { cn } from "@/lib/utils"

/** Opens the document: in our viewer when there is one, else the file itself. */
export function DocumentFileButton({ downloadUrl, viewerHref, className, children }: { downloadUrl: string; viewerHref?: string | null; className?: string; children: ReactNode }) {
  return (
    <a href={viewerHref ?? downloadUrl} target="_blank" rel="noopener noreferrer" className={cn("cj-btn cj-btn-primary", className)}>
      <FileText className="h-4 w-4" aria-hidden />
      {children}
    </a>
  )
}
