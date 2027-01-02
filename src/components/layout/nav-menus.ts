import type { ElementType } from "react"
import {
  Bell, BellRing, Bookmark, BookOpen, Building2, CalendarDays, CalendarPlus, CircleHelp, ClipboardList, Clock, FileText, Flag, GraduationCap, Hourglass,
  House, Info, Landmark, LifeBuoy, ListChecks, Mail, MapPin, Newspaper, Rocket, ShieldCheck, Sprout, Users,
} from "lucide-react"
import { TOOL_ICONS } from "@/components/tools/tool-icons"
import { countryJobsUrl } from "@/lib/job-map/links"
import { POPULAR_COUNTRIES } from "@/lib/private-jobs/popular-countries"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"
import { DOWRY_PAGE, TOOL_GROUPS, toolsInGroup } from "@/lib/tools/catalog"

export interface MenuLink {
  href: string
  label: string
  icon?: ElementType
  /** Lets the product tour point at this link. */
  tour?: string
}

export interface NavMenu {
  label: string
  /** Paths that mark the menu as the current section. */
  paths: string[]
  /** Four columns side by side. Keep the same number of links in each. */
  groups: { title: string; links: MenuLink[] }[]
  /** A wide block of short links under the columns. */
  places?: { title: string; links: { href: string; label: string }[]; all: { href: string; label: string } }
  /** Links of equal width along the bottom of the panel. */
  footer?: { href: string; label: string; newTab?: boolean }[]
}

/** Shorter names for tools whose title does not fit on one line of the menu. */
const SHORT_TOOL_NAMES: Record<string, string> = {
  "photo-resizer": "Photo resizer",
  "percentage-calculator": "Percentage and CGPA",
}

export const NAV_MENUS = {
  jobs: {
    label: "Jobs",
    paths: ["/jobs", "/private-jobs"],
    groups: [
      {
        title: "Government jobs",
        links: [
          { href: "/jobs", label: "All government jobs", icon: Landmark, tour: "gov-jobs" },
          { href: "/jobs?level=central", label: "Central jobs", icon: Flag },
          { href: "/jobs/states", label: "Jobs by state", icon: MapPin },
          { href: "/jobs?closingSoon=1", label: "Closing this week", icon: Clock },
          { href: "/category/ssc", label: "SSC", icon: FileText },
          { href: "/jobs?postedWithin=7", label: "New this week", icon: CalendarPlus },
        ],
      },
      {
        title: "Private jobs",
        links: [
          { href: "/private-jobs", label: "All private jobs", icon: Building2, tour: "private-jobs" },
          { href: countryJobsUrl("IN"), label: "Jobs in India", icon: MapPin },
          { href: "/private-jobs/remote", label: "Work from home", icon: House },
          { href: "/private-jobs/freshers", label: "Freshers", icon: Sprout },
          { href: "/private-jobs?type=INTERNSHIP", label: "Internships", icon: GraduationCap },
          { href: "/private-jobs?type=PART_TIME", label: "Part-time", icon: Hourglass },
        ],
      },
      {
        title: "By qualification",
        links: [
          { href: "/jobs?qualification=10th", label: "10th pass" },
          { href: "/jobs?qualification=12th", label: "12th pass" },
          { href: "/jobs?qualification=iti", label: "ITI" },
          { href: "/jobs?qualification=diploma", label: "Diploma" },
          { href: "/jobs?qualification=graduate", label: "Graduate" },
          { href: "/jobs?qualification=post_graduate", label: "Post graduate" },
        ],
      },
      {
        title: "By sector",
        links: [
          { href: "/category/banking", label: "Banking" },
          { href: "/category/railway", label: "Railway" },
          { href: "/category/defence", label: "Defence" },
          { href: "/category/teaching", label: "Teaching" },
          { href: "/category/police", label: "Police" },
          { href: "/category/medical", label: "Medical" },
        ],
      },
    ],
    places: { title: "Private jobs in other countries", links: POPULAR_COUNTRIES, all: { href: "/private-jobs", label: "All countries" } },
    footer: [
      { href: "/tools/eligibility-checker", label: "Check which jobs I can apply for" },
      { href: "/exam-calendar", label: "Exam calendar" },
      { href: "/employer", label: "Post a job", newTab: true },
    ],
  },
  tools: {
    label: "Tools",
    paths: ["/tools"],
    groups: TOOL_GROUPS.map((title) => ({
      title,
      links: toolsInGroup(title).map(({ slug, title: label }) => ({ href: `/tools/${slug}`, label: SHORT_TOOL_NAMES[slug] ?? label, icon: TOOL_ICONS[slug] })),
    })),
    places: {
      title: "Help with your application",
      links: [
        { href: "/docs/documents-for-government-job-applications", label: "Documents you need" },
        { href: "/docs/how-to-read-a-recruitment-notification", label: "How to read a notice" },
        { href: "/docs/age-relaxation-and-reservation", label: "Age relaxation" },
        { href: "/docs/spot-fake-government-job-offers", label: "Spot fake job offers" },
        { href: "/docs/exam-day-checklist", label: "Exam day checklist" },
        { href: "/docs/after-the-exam-answer-key-cut-off-merit-list", label: "Cut-off and merit list" },
        { href: "/docs/government-salary-pay-level-in-hand", label: "Pay levels explained" },
        { href: "/docs/glossary", label: "Exam words explained" },
      ],
      all: { href: "/docs", label: "All help pages" },
    },
    footer: [
      { href: `/tools/${DOWRY_PAGE.slug}`, label: "Dowry calculator" },
      { href: "/tools", label: "See all tools" },
    ],
  },
  more: {
    label: "More",
    paths: ["/syllabus", "/admissions", "/notifications", "/exam-calendar", "/exams", "/following", "/careers", "/docs", "/about", "/contact"],
    groups: [
      {
        title: "Plan",
        links: [
          { href: "/exam-calendar", label: "Exam calendar", icon: CalendarDays, tour: "calendar" },
          { href: "/exams", label: "Exams by name", icon: ListChecks },
          { href: "/syllabus", label: "Syllabus", icon: BookOpen },
          { href: "/admissions", label: "Admissions", icon: GraduationCap },
        ],
      },
      {
        title: "Stay updated",
        links: [
          { href: "/notifications", label: "Notifications", icon: Bell },
          { href: "/following", label: "Following", icon: BellRing },
          { href: "/bookmarks", label: "Saved jobs", icon: Bookmark },
          { href: "/applications", label: "My applications", icon: ClipboardList },
        ],
      },
      {
        title: "Learn",
        links: [
          { href: blogUrl(), label: QUICKX.menuLabel, icon: Newspaper },
          { href: "/docs/quick-start", label: "Quick start", icon: Rocket },
          { href: "/docs/faq", label: "Common questions", icon: CircleHelp },
          { href: "/docs", label: "Help centre", icon: LifeBuoy },
        ],
      },
      {
        title: "ChayanJobs",
        links: [
          { href: "/about", label: "About us", icon: Info },
          { href: "/contact", label: "Contact us", icon: Mail },
          { href: "/editorial-policy", label: "How we check jobs", icon: ShieldCheck },
          { href: "/careers", label: "Work with us", icon: Users },
        ],
      },
    ],
  },
} satisfies Record<string, NavMenu>
