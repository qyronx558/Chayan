import type { ReactNode } from "react"
import Link from "next/link"
import { ImageIcon } from "lucide-react"
import { ChecklistSheet } from "@/components/shared/ChecklistSheet"

const ITEMS = [
  { id: "age", label: "My age is within the limit, including relaxation" },
  { id: "qual", label: "My qualification matches exactly" },
  { id: "cert", label: "My category certificate is valid and recent" },
  { id: "docs", label: "Photo and signature are in the required size" },
  { id: "fee", label: "Fee is ready: UPI, card or challan" },
  { id: "mail", label: "I am using an email and phone number I will keep for years" },
]

/** Side panel with the checks worth doing before any application. `children` is the trigger button. */
export function BeforeYouApply({ children }: { children: ReactNode }) {
  return (
    <ChecklistSheet
      storageKey="ChayanJobs_before_apply_v1"
      title="Before you apply"
      items={ITEMS}
      doneText="All checked. You are ready to apply."
      footer={
        <Link href="/tools" className="cj-btn cj-btn-outline mt-6 w-full">
          <ImageIcon className="h-4 w-4" aria-hidden />
          Resize photo and signature
        </Link>
      }
    >
      {children}
    </ChecklistSheet>
  )
}
