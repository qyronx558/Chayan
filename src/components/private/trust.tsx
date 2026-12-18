"use client"

import type { ReactNode } from "react"
import { AlertTriangle, Check, ExternalLink, Minus, ShieldAlert, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { computeTrustScore } from "@/lib/private-jobs-trust"
import { SmartExternalLink } from "@/components/shared/SmartExternalLink"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

/**
 * The trust check: every private job carries a score out of 100 and the plain
 * reasons behind it, so a candidate can judge a posting before applying.
 */

export interface TrustSource {
  trustScore?: number | null
  applicationUrl?: string | null
  applicationEmail?: string | null
  proofUrl?: string | null
  description?: string | null
  company: { website?: string | null; verifiedStatus?: string }
}

type TrustTone = "good" | "neutral" | "warn"

export function trustLevel(score: number): { label: string; tone: TrustTone } {
  if (score >= 75) return { label: "Strong proof", tone: "good" }
  if (score >= 50) return { label: "Good proof", tone: "good" }
  if (score >= 30) return { label: "Limited proof", tone: "neutral" }
  return { label: "Check before applying", tone: "warn" }
}

const CAUTION = /^(Warning:|Free email|No apply link)/

function trustReport(job: TrustSource) {
  const verified = job.company.verifiedStatus === "VERIFIED"
  const computed = computeTrustScore({
    applicationUrl: job.applicationUrl,
    applicationEmail: job.applicationEmail,
    proofUrl: job.proofUrl,
    companyWebsite: job.company.website,
    companyVerified: verified,
    description: job.description,
  })
  return {
    score: job.trustScore ?? computed.score,
    confirmed: computed.reasons.filter((r) => !CAUTION.test(r)),
    cautions: computed.reasons.filter((r) => CAUTION.test(r)).map((r) => r.replace(/^Warning: /, "")),
    missing: [!verified && "Employer not verified yet", !job.proofUrl && "No link to the original posting"].filter((m): m is string => Boolean(m)),
  }
}

/** Small "Trust 45" pill for list rows and headers. */
export function TrustPill({ score, className }: { score?: number | null; className?: string }) {
  if (score == null) return null
  const { label, tone } = trustLevel(score)
  const Icon = tone === "warn" ? ShieldAlert : ShieldCheck
  return (
    <span title={`Trust ${score} out of 100: ${label.toLowerCase()}`} className={cn("cj-badge gap-1", tone === "good" && "cj-badge-good", tone === "warn" && "cj-badge-warn", className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {tone === "warn" ? "Check first" : `Trust ${score}`}
      <span className="sr-only">{tone === "warn" ? `, trust ${score} out of 100` : ` out of 100, ${label.toLowerCase()}`}</span>
    </span>
  )
}

function Reason({ kind, children }: { kind: "ok" | "caution" | "missing"; children: ReactNode }) {
  const Icon = kind === "ok" ? Check : kind === "caution" ? AlertTriangle : Minus
  return (
    <li className={cn("flex items-start gap-2", kind === "missing" && "text-muted-foreground")}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", kind === "ok" && "text-ap-good", kind === "caution" && "text-ap-warn")} aria-hidden />
      <span>
        {kind !== "ok" && <span className="sr-only">{kind === "caution" ? "Be careful: " : "Not confirmed: "}</span>}
        {children}
      </span>
    </li>
  )
}

/** Score, what we confirmed, what we could not, and where the posting came from. */
export function TrustPanel({ job, company }: { job: TrustSource; company: string }) {
  const { score, confirmed, cautions, missing } = trustReport(job)
  const { label, tone } = trustLevel(score)
  const Icon = tone === "warn" ? ShieldAlert : ShieldCheck
  const ink = tone === "good" ? "text-ap-good" : tone === "warn" ? "text-ap-warn" : "text-muted-foreground"

  return (
    <div className="text-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="cj-h3 flex items-center gap-2 text-foreground">
          <Icon className={cn("h-5 w-5 shrink-0", ink)} aria-hidden />
          Trust check
        </h3>
        <p className="tabular-nums text-muted-foreground">
          <span className="text-base font-semibold text-foreground">{score}</span>/100
        </p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--cj-surface-2)]" role="meter" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-label="Trust score">
        <div className={cn("h-full rounded-full bg-current", ink)} style={{ width: `${score}%` }} />
      </div>
      <p className="mt-2 font-medium text-foreground">{label}</p>
      <ul className="mt-2.5 space-y-1.5 text-foreground">
        {cautions.map((r) => <Reason key={r} kind="caution">{r}</Reason>)}
        {confirmed.map((r) => <Reason key={r} kind="ok">{r}</Reason>)}
        {missing.map((r) => <Reason key={r} kind="missing">{r}</Reason>)}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {job.proofUrl ? (
          <SmartExternalLink href={job.proofUrl} linkTitle="Original posting" className="cj-link min-h-9 !text-[13px]">
            Original posting <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </SmartExternalLink>
        ) : null}
        {job.company.website ? (
          <SmartExternalLink href={job.company.website} linkTitle={`${company} website`} className="cj-link min-h-9 !text-[13px]">
            Company website <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </SmartExternalLink>
        ) : null}
        <TrustGuide>
          <button type="button" className="cj-link min-h-9 !text-[13px]">How this works</button>
        </TrustGuide>
      </div>
    </div>
  )
}

const RAISES = [
  "We have verified the employer",
  "There is a link to the original posting",
  "The apply link is on the company's own website",
  "Applications go to a company email address",
]
const LOWERS = [
  "The posting mentions a fee, deposit, OTP or bank details",
  "Applications go to a free email address such as Gmail",
  "There is no apply link or email",
]
const TIPS = [
  "A real employer never asks you to pay for a job.",
  "Find the same opening on the company's own careers page.",
  "Share ID or bank details only after a written offer.",
]

/** Side panel explaining the score. `children` is the trigger button. */
export function TrustGuide({ children }: { children: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent side="right" aria-describedby={undefined} className="cj-home cj-soft w-full overflow-y-auto border-[var(--cj-border)] p-6 sm:max-w-md">
        <SheetTitle className="cj-h2 pr-10">How we check jobs</SheetTitle>
        <p className="mt-2 text-muted-foreground">
          Every private job gets a trust score out of 100, based on what we can confirm. It is a guide, not a guarantee.
        </p>
        <GuideList title="What raises the score" kind="ok" items={RAISES} />
        <GuideList title="What lowers it" kind="caution" items={LOWERS} />
        <GuideList title="Before you apply" kind="ok" items={TIPS} />
        <p className="cj-card mt-6 p-4 text-sm text-muted-foreground">
          Something looks wrong? Open the job and choose <span className="font-semibold text-foreground">Report this job</span>. Our team reviews every report.
        </p>
      </SheetContent>
    </Sheet>
  )
}

function GuideList({ title, kind, items }: { title: string; kind: "ok" | "caution"; items: string[] }) {
  return (
    <section className="mt-6">
      <h3 className="cj-h3 text-foreground">{title}</h3>
      <ul className="mt-2 space-y-2 text-sm text-foreground">
        {items.map((t) => <Reason key={t} kind={kind}>{t}</Reason>)}
      </ul>
    </section>
  )
}
