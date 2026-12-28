import Link from "next/link"
import {
  Landmark,
  Building2,
  Award,
  IdCard,
  KeyRound,
  BookOpen,
  GraduationCap,
  CalendarDays,
  type LucideIcon,
} from "lucide-react"
import { SectionHeader } from "./shared"

const CATEGORIES: { title: string; copy: string; href: string; icon: LucideIcon }[] = [
  { title: "Government jobs", copy: "Central and state vacancies", href: "/jobs", icon: Landmark },
  { title: "Private jobs", copy: "Verified companies hiring", href: "/private-jobs", icon: Building2 },
  { title: "Results", copy: "Results and merit lists", href: "/results", icon: Award },
  { title: "Admit cards", copy: "Download hall tickets", href: "/admit-cards", icon: IdCard },
  { title: "Answer keys", copy: "Check your score", href: "/answer-keys", icon: KeyRound },
  { title: "Syllabus", copy: "Exam pattern and topics", href: "/syllabus", icon: BookOpen },
  { title: "Admissions", copy: "College and course forms", href: "/admissions", icon: GraduationCap },
  { title: "Exam calendar", copy: "Every important date", href: "/exam-calendar", icon: CalendarDays },
]

/** The site map in one glance: what you can find here. */
export function Categories() {
  return (
    <section className="cj-section" data-tour="quicklinks">
      <div className="cj-container">
        <SectionHeader title="Browse by category" subtitle="Everything an aspirant needs, from notification to result." />
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {CATEGORIES.map(({ title, copy, href, icon: Icon }, i) => (
            <li key={href}>
              <Link prefetch={false} href={href} data-tour={i === 0 ? "quicklink-jobs" : undefined} className="cj-card cj-card-link flex h-full items-center gap-3 p-4 sm:gap-4 sm:p-5">
                <span className="cj-tile h-11 w-11">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="cj-h3 block text-foreground">{title}</span>
                  <span className="cj-small mt-0.5 block truncate text-muted-foreground max-sm:hidden">{copy}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
