"use client"

import { useMemo, useState, type ReactNode } from "react"
import { Check, ChevronDown, Copy, Mail } from "lucide-react"
import { buildEmailApplyTemplate, buildPrepKit } from "@/lib/private-jobs-trust"
import { toast } from "@/components/ui/toast"

interface Props {
  title: string
  company: string
  description?: string | null
  skills?: string[] | null
  category?: string | null
  experience?: string | null
  applicationEmail?: string | null
  applicantName?: string | null
}

/** Likely interview questions, a checklist and a ready email, each opened on demand. */
export function PrepKit(p: Props) {
  const kit = useMemo(
    () => buildPrepKit({ title: p.title, description: p.description, skills: p.skills, category: p.category, experience: p.experience }),
    [p.title, p.description, p.skills, p.category, p.experience]
  )
  const email = useMemo(
    () => buildEmailApplyTemplate({ jobTitle: p.title, company: p.company, applicantName: p.applicantName, skills: p.skills || [] }),
    [p.title, p.company, p.applicantName, p.skills]
  )
  const [copied, setCopied] = useState(false)

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${email.subject}\n\n${email.body}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast("Could not copy. Select the text and copy it yourself.", "destructive")
    }
  }

  return (
    <div className="divide-y divide-[var(--cj-border)] border-y border-[var(--cj-border)]">
      <Panel title="Questions you may be asked" count={kit.questions.length} open>
        <ol className="space-y-4">
          {kit.questions.map((q) => (
            <li key={q.q}>
              <p className="font-medium text-foreground">{q.q}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{q.hint}</p>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Before you apply" count={kit.checklist.length}>
        <ul className="space-y-2">
          {kit.checklist.map((c) => (
            <li key={c} className="flex gap-2.5 text-foreground">
              <Check className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              {c}
            </li>
          ))}
        </ul>
        {kit.docs.length > 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">Keep ready:</span> {kit.docs.join(", ")}
          </p>
        )}
      </Panel>
      <Panel title="Email you can send">
        <div className="rounded-[14px] bg-[var(--cj-surface-2)] p-4 text-sm">
          <p className="break-words font-semibold text-foreground">{email.subject}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">{email.body}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={copyEmail} className="cj-btn cj-btn-outline">
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
            <span aria-live="polite">{copied ? "Copied" : "Copy email"}</span>
          </button>
          {p.applicationEmail && (
            <a href={`mailto:${p.applicationEmail}?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`} className="cj-btn cj-btn-outline">
              <Mail className="h-4 w-4" aria-hidden /> Open in mail
            </a>
          )}
        </div>
      </Panel>
    </div>
  )
}

function Panel({ title, count, open, children }: { title: string; count?: number; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        <span>
          {title}
          {count ? <span className="ml-2 font-normal tabular-nums text-muted-foreground">{count}</span> : null}
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  )
}
