import Link from "next/link"
import { CalendarDays, ClipboardCheck, ImageIcon, IndianRupee, type LucideIcon } from "lucide-react"
import { SectionHeader } from "./shared"

const TOOLS: { title: string; copy: string; href: string; icon: LucideIcon }[] = [
  { title: "Eligibility checker", copy: "See which jobs you can apply for.", href: "/tools/eligibility-checker", icon: ClipboardCheck },
  { title: "Age calculator", copy: "Check your age on the cut-off date.", href: "/tools/age-calculator", icon: CalendarDays },
  { title: "Photo resizer", copy: "Resize photo and signature for forms.", href: "/tools/photo-resizer", icon: ImageIcon },
  { title: "Salary explorer", copy: "In-hand pay for every pay level.", href: "/tools/salary-calculator", icon: IndianRupee },
]

export function Tools() {
  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <SectionHeader title="Free tools for your application" href="/tools" linkLabel="All tools" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map(({ title, copy, href, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="cj-card cj-card-link flex h-full flex-col p-5">
                <span className="cj-tile h-11 w-11">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="cj-h3 mt-4 text-foreground">{title}</span>
                <span className="cj-small mt-1 text-muted-foreground">{copy}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
