import type { ElementType } from "react"
import { Bell, BookOpen, Briefcase, Building2, CalendarDays, GraduationCap, Landmark, LifeBuoy, MapPin, Newspaper } from "lucide-react"
import { TOOL_ICONS, TOOL_TINTS } from "@/components/tools/tool-icons"
import { DOWRY_PAGE, TOOL_GROUPS, toolsInGroup } from "@/lib/tools/catalog"

export interface MenuLink {
  href: string
  label: string
  description?: string
  icon?: ElementType
  tint?: string
  newTab?: boolean
  /** Lets the product tour point at this link. */
  tour?: string
}

export interface NavMenu {
  label: string
  /** Paths that mark the menu as the current section. */
  paths: string[]
  /** Side by side columns. Keep the same number of links in each. */
  groups: { title: string; links: MenuLink[] }[]
  /** Links of equal width along the bottom of the panel. */
  footer?: { href: string; label: string }[]
}

export const NAV_MENUS = {
  jobs: {
    label: "Jobs",
    paths: ["/jobs", "/private-jobs"],
    groups: [
      {
        title: "Browse jobs",
        links: [
          { href: "/jobs", label: "Government jobs", icon: Landmark, tint: "blue", tour: "gov-jobs" },
          { href: "/private-jobs", label: "Private jobs", icon: Building2, tint: "violet", tour: "private-jobs" },
          { href: "/jobs/states", label: "Jobs by state", icon: MapPin, tint: "teal" },
          { href: "/employer", label: "Post a job", icon: Briefcase, tint: "amber", newTab: true },
        ],
      },
      {
        title: "By qualification",
        links: [
          { href: "/jobs?qualification=10th", label: "10th pass" },
          { href: "/jobs?qualification=12th", label: "12th pass" },
          { href: "/jobs?qualification=diploma", label: "Diploma" },
          { href: "/jobs?qualification=graduate", label: "Graduate" },
        ],
      },
      {
        title: "By sector",
        links: [
          { href: "/category/banking", label: "Banking" },
          { href: "/category/railway", label: "Railway" },
          { href: "/category/defence", label: "Defence" },
          { href: "/category/teaching", label: "Teaching" },
        ],
      },
    ],
  },
  tools: {
    label: "Tools",
    paths: ["/tools"],
    groups: TOOL_GROUPS.map((title) => ({
      title,
      links: toolsInGroup(title).map(({ slug, name, summary }) => ({ href: `/tools/${slug}`, label: name, description: summary, icon: TOOL_ICONS[slug], tint: TOOL_TINTS[slug] })),
    })),
    footer: [
      { href: `/tools/${DOWRY_PAGE.slug}`, label: "Dowry calculator" },
      { href: "/tools", label: "See all tools" },
    ],
  },
  more: {
    label: "More",
    paths: ["/syllabus", "/admissions", "/notifications", "/blog", "/exam-calendar", "/careers", "/docs"],
    groups: [
      {
        title: "Plan",
        links: [
          { href: "/exam-calendar", label: "Exam calendar", description: "Every important date", icon: CalendarDays, tint: "red", tour: "calendar" },
          { href: "/syllabus", label: "Syllabus", description: "Exam pattern and topics", icon: BookOpen, tint: "teal" },
        ],
      },
      {
        title: "New notices",
        links: [
          { href: "/notifications", label: "Notifications", description: "Latest official notices", icon: Bell, tint: "rose" },
          { href: "/admissions", label: "Admissions", description: "College and course forms", icon: GraduationCap, tint: "amber" },
        ],
      },
      {
        title: "Learn",
        links: [
          { href: "/blog", label: "Guides", description: "Tips for forms and exams", icon: Newspaper, tint: "violet" },
          { href: "/docs", label: "Help centre", description: "Common questions", icon: LifeBuoy, tint: "blue" },
        ],
      },
    ],
  },
} satisfies Record<string, NavMenu>
