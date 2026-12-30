import { CalendarDays, ClipboardCheck, FileText, ImageIcon, IndianRupee, Keyboard, ListChecks, Percent, Scale, type LucideIcon } from "lucide-react"
import type { ToolSlug } from "@/lib/tools/catalog"

export const TOOL_ICONS: Record<ToolSlug, LucideIcon> = {
  "eligibility-checker": ClipboardCheck,
  "age-calculator": CalendarDays,
  "photo-resizer": ImageIcon,
  "document-kit": FileText,
  "typing-test": Keyboard,
  "marks-calculator": ListChecks,
  "percentage-calculator": Percent,
  "salary-calculator": IndianRupee,
  "dowry-calculator": Scale,
}

/** Each tool keeps one colour wherever it appears. Values are the site's `data-tint` names. */
export const TOOL_TINTS: Record<ToolSlug, string> = {
  "eligibility-checker": "blue",
  "age-calculator": "violet",
  "photo-resizer": "rose",
  "document-kit": "amber",
  "typing-test": "teal",
  "marks-calculator": "indigo",
  "percentage-calculator": "olive",
  "salary-calculator": "green",
  "dowry-calculator": "red",
}
