import * as React from "react"
import { Award, Bell, BookOpen, Briefcase, Building2, Calculator, CreditCard, Factory, GraduationCap, KeyRound, LifeBuoy, Newspaper } from "lucide-react"
import type { SearchKind } from "@/lib/search-types"

/** Each section keeps the icon and colour it has everywhere else on the site. */
export const KIND_STYLE: Record<SearchKind, { icon: React.ElementType; tint: string }> = {
  job: { icon: Briefcase, tint: "blue" },
  private_job: { icon: Building2, tint: "violet" },
  result: { icon: Award, tint: "green" },
  admit_card: { icon: CreditCard, tint: "amber" },
  answer_key: { icon: KeyRound, tint: "teal" },
  syllabus: { icon: BookOpen, tint: "teal" },
  admission: { icon: GraduationCap, tint: "amber" },
  notification: { icon: Bell, tint: "rose" },
  blog: { icon: Newspaper, tint: "red" },
  company: { icon: Factory, tint: "violet" },
  guide: { icon: LifeBuoy, tint: "blue" },
  tool: { icon: Calculator, tint: "green" },
}

/** Marks the searched words inside a piece of text. */
export function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  const safe = tokens.filter((t) => t.length > 1).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  if (!safe.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${safe.join("|")})`, "ig"))
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-brick/12 px-0.5 font-semibold text-inherit">{p}</mark>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        )
      )}
    </>
  )
}
