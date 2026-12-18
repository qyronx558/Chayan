"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Check, FileText } from "lucide-react"
import { cn } from "@/lib/utils"

interface Match {
  matchScore: number
  matchedSkills: string[]
  improvementTips: string[]
}

/** How well the reader's resume fits this job, or a prompt to add one. */
export function MatchScoreBar({ privateJobId }: { privateJobId: string }) {
  const [match, setMatch] = useState<Match | null>(null)
  const [hasResume, setHasResume] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch("/api/private-jobs/recommendations")
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return
        const all = [...(json.data?.topMatches || []), ...(json.data?.otherJobs || [])]
        const found = all.find((j: { id: string }) => j.id === privateJobId)
        if (found) setMatch({ matchScore: found.matchScore, matchedSkills: found.matchedSkills ?? [], improvementTips: found.improvementTips ?? [] })
        setHasResume(Boolean(found || json.data?.topMatches))
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [privateJobId])

  if (!loaded) return <div className="cj-skel h-20 !rounded-[16px]" aria-hidden />
  if (!hasResume) {
    return (
      <div className="cj-card flex flex-wrap items-center justify-between gap-3 p-5 print:hidden sm:px-7">
        <p className="flex items-center gap-3">
          <span className="cj-tile h-10 w-10"><FileText className="h-5 w-5" aria-hidden /></span>
          <span className="font-semibold text-foreground">See how well you match this job</span>
        </p>
        <Link href="/profile" className="cj-btn cj-btn-outline max-sm:w-full">Add your resume</Link>
      </div>
    )
  }
  if (!match) return null

  const tone = match.matchScore >= 70 ? "text-ap-good" : match.matchScore >= 40 ? "text-ap-warn" : "text-brick"
  return (
    <section aria-label="Resume match" className="cj-card p-5 print:hidden sm:px-7">
      <div className="flex items-center justify-between gap-3">
        <h2 className="cj-h3 text-foreground">Your resume match</h2>
        <span className="text-lg font-bold tabular-nums text-foreground">{match.matchScore}%</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--cj-surface-2)]">
        <div className={cn("h-full rounded-full bg-current", tone)} style={{ width: `${match.matchScore}%` }} />
      </div>
      {match.matchedSkills.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills you already have">
          {match.matchedSkills.slice(0, 6).map((s) => (
            <li key={s} className="cj-badge gap-1">
              <Check className="h-3.5 w-3.5 text-ap-good" aria-hidden /> {s}
            </li>
          ))}
        </ul>
      )}
      {match.improvementTips[0] && <p className="mt-3 text-sm text-muted-foreground">{match.improvementTips[0]}</p>}
    </section>
  )
}
