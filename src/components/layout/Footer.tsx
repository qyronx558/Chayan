import Link from "next/link"
import { blogUrl, QUICKX, quickxLinkProps } from "@/lib/quickx/brand"
import { Mail } from "lucide-react"
import { Newsletter } from "@/components/layout/Newsletter"
import { BackToTop } from "@/components/layout/BackToTop"
import { LogoMark } from "@/components/layout/LogoSmall"
import { CommunityLinks } from "@/components/shared/CommunityLinks"
import { TourReplayButton } from "@/components/onboarding/TourReplayButton"
import { siteConfig } from "@/lib/constants"
import { cn } from "@/lib/utils"

/*
 * Deep blue-black in both themes: calm, reads as a solid base for the page,
 * and the brick logo sits well on it. The paper/ink tokens are re-pointed
 * inside the footer so shared pieces (newsletter, community links) that use
 * `text-paper` stay light on the dark ground in light and dark mode alike.
 */
const FOOTER_THEME = cn(
 "[--color-paper:oklch(96%_0.006_250)] [--color-paper-2:oklch(30%_0.02_255)] [--color-paper-3:oklch(34%_0.02_255)]",
 "[--color-ink:oklch(21%_0.02_255)] [--color-rule:oklch(36%_0.02_255)] [--color-brick:oklch(66%_0.13_34)] [--color-brick-ink:oklch(16%_0.012_60)]",
 "[--muted-foreground:oklch(74%_0.012_250)] [--background:oklch(21%_0.02_255)] [--foreground:oklch(96%_0.006_250)]"
)

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
 {
  title: "Jobs",
  links: [
   { label: "Government jobs", href: "/jobs" },
   { label: "Private jobs", href: "/private-jobs" },
   { label: "Jobs by state", href: "/jobs/states" },
   { label: "Bank jobs", href: "/category/banking" },
   { label: "Railway jobs", href: "/category/railway" },
   { label: "Defence jobs", href: "/category/defence" },
  ],
 },
 {
  title: "Exam updates",
  links: [
   { label: "Results", href: "/results" },
   { label: "Admit cards", href: "/admit-cards" },
   { label: "Answer keys", href: "/answer-keys" },
   { label: "Syllabus", href: "/syllabus" },
   { label: "Admissions", href: "/admissions" },
   { label: "Exam calendar", href: "/exam-calendar" },
   { label: "Exam dates", href: "/exams" },
  ],
 },
 {
  title: "Free tools",
  links: [
   { label: "Eligibility checker", href: "/tools/eligibility-checker" },
   { label: "Age calculator", href: "/tools/age-calculator" },
   { label: "Photo resizer", href: "/tools/photo-resizer" },
   { label: "PDF maker", href: "/tools/document-kit" },
   { label: "Typing test", href: "/tools/typing-test" },
   { label: "Exam marks calculator", href: "/tools/marks-calculator" },
   { label: "Percentage and CGPA", href: "/tools/percentage-calculator" },
   { label: "Salary explorer", href: "/tools/salary-calculator" },
   { label: "Dowry law and help", href: "/tools/dowry-calculator" },
   { label: "All tools", href: "/tools" },
  ],
 },
 {
  title: "Company",
  links: [
   { label: "About us", href: "/about" },
   { label: "Contact us", href: "/contact" },
   { label: QUICKX.menuLabel, href: blogUrl() },
   { label: "Help centre", href: "/docs" },
   { label: "Careers", href: "/careers" },
   { label: "For employers", href: "/employer" },
  ],
 },
]

const LEGAL = [
 { label: "Privacy", href: "/privacy" },
 { label: "Terms", href: "/terms" },
 { label: "Disclaimer", href: "/disclaimer" },
 { label: "Cookies", href: "/cookie-policy" },
 { label: "Editorial policy", href: "/editorial-policy" },
 { label: "Copyright", href: "/copyright" },
 { label: "DMCA", href: "/dmca" },
 { label: "Sitemap", href: "/sitemap" },
 { label: "RSS", href: "/rss" },
]

export function Footer({ className }: { className?: string }) {
 const year = new Date().getFullYear()

 return (
  <footer
   className={cn(
    FOOTER_THEME,
    "mt-20 w-full max-w-[100vw] overflow-x-clip bg-[oklch(21%_0.02_255)] font-[family-name:var(--font-outlier)] text-[oklch(96%_0.006_250)]",
    className
   )}
  >
   <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
    {/* brand + alerts */}
    <div className="grid gap-10 border-b border-white/10 py-12 lg:grid-cols-12 lg:gap-12">
     <div className="lg:col-span-5">
      <Link href="/" className="inline-flex items-center gap-1.5" aria-label="ChayanJobs home">
       <LogoMark className="h-12 w-12" />
       <span className="text-[2rem] font-bold leading-none tracking-[-0.03em]">
        Chayan<span className="text-brick">Jobs</span>
       </span>
      </Link>
      <p className="mt-4 max-w-sm text-[0.9375rem] leading-relaxed text-white/70">
       Government and private jobs, results, admit cards and answer keys from official sources. Free for every aspirant.
      </p>
      <a href="mailto:contact@chayanjobs.com" className="mt-4 inline-flex items-center gap-2 text-[0.875rem] text-white/70 hover:text-white">
       <Mail className="h-4 w-4" aria-hidden />
       contact@chayanjobs.com
      </a>
     </div>
     <div className="grid gap-8 sm:grid-cols-2 lg:col-span-7">
      <CommunityLinks variant="footer" />
      <Newsletter variant="footer" />
     </div>
    </div>

    {/* links */}
    <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 md:grid-cols-4">
     {COLUMNS.map((col) => (
      <div key={col.title} className="min-w-0">
       <h3 className="font-[family-name:var(--font-outlier)] text-[0.875rem] font-semibold tracking-normal text-white">{col.title}</h3>
       <ul className="mt-4 space-y-3">
        {col.links.map((link) => (
         <li key={link.href}>
          <Link href={link.href} {...quickxLinkProps(link.href)} className="text-[0.875rem] text-white/65 transition-colors hover:text-white">
           {link.label}
          </Link>
         </li>
        ))}
       </ul>
      </div>
     ))}
    </nav>

    {/* legal */}
    <div className="flex flex-col gap-5 border-t border-white/10 py-8 md:flex-row md:items-center md:justify-between">
     <p className="text-[0.8125rem] text-white/55">
      &copy; {year} {siteConfig.name}. Made in India.
     </p>
     <ul className="flex flex-wrap gap-x-5 gap-y-2">
      {LEGAL.map((link) => (
       <li key={link.href}>
        <Link href={link.href} className="text-[0.8125rem] text-white/55 transition-colors hover:text-white">
         {link.label}
        </Link>
       </li>
      ))}
     </ul>
     <div className="flex items-center gap-3">
      <TourReplayButton />
      <BackToTop />
     </div>
    </div>
   </div>
  </footer>
 )
}
