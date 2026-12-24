import Link from "next/link"
import { SectionHeader } from "./shared"

const GROUPS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "By qualification",
    links: [
      { label: "10th pass", href: "/jobs?qualification=10th" },
      { label: "12th pass", href: "/jobs?qualification=12th" },
      { label: "ITI", href: "/jobs?qualification=iti" },
      { label: "Diploma", href: "/jobs?qualification=diploma" },
      { label: "Graduate", href: "/jobs?qualification=graduate" },
      { label: "Post graduate", href: "/jobs?qualification=post_graduate" },
    ],
  },
  {
    title: "By sector",
    links: [
      { label: "Central govt", href: "/category/central-government" },
      { label: "State govt", href: "/category/state-government" },
      { label: "Banking", href: "/category/banking" },
      { label: "Railway", href: "/category/railway" },
      { label: "Defence", href: "/category/defence" },
      { label: "Teaching", href: "/category/teaching" },
      { label: "Police", href: "/category/police" },
    ],
  },
  {
    title: "Popular exams",
    links: [
      { label: "UPSC", href: "/jobs?search=UPSC" },
      { label: "SSC CGL", href: "/jobs?search=SSC+CGL" },
      { label: "SSC GD", href: "/jobs?search=SSC+GD" },
      { label: "IBPS PO", href: "/jobs?search=IBPS" },
      { label: "RRB NTPC", href: "/jobs?search=RRB" },
      { label: "All states", href: "/jobs/states" },
    ],
  },
]

/** Shortcuts into the job listings, grouped the way people search. */
export function Explore() {
  return (
    <section className="cj-section pt-0 sm:pt-0">
      <div className="cj-container">
        <SectionHeader title="Find jobs that fit you" />
        <div className="cj-card grid gap-6 p-5 sm:p-6 lg:grid-cols-3 lg:gap-8">
          {GROUPS.map((g) => (
            <div key={g.title} className="min-w-0">
              <h3 className="cj-h3 text-foreground">{g.title}</h3>
              <ul className="mt-3 flex flex-wrap gap-2" data-tour={g.title === "By qualification" ? "qualification-pills" : undefined}>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="cj-chip">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
