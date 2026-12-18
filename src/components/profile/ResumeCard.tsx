"use client"

import { useEffect, useRef, useState } from "react"
import { FileText, Upload } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { cn, formatDate } from "@/lib/utils"
import { AccountRow, AccountSection, Spinner } from "@/components/account/ui"
import { ConfirmDialog } from "@/components/account/ConfirmDialog"

export interface ResumeState {
  fileName: string
  fileType: string
  fileSize: number
  updatedAt: string
}

interface ResumeCardProps {
  resume: ResumeState | null
  onChanged: (next: ResumeState | null) => void
  /** Copies the skills we read into the profile. Left out when there is nowhere to put them. */
  onUseSkills?: (skills: string[]) => void
}

const ALLOWED = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]
const MAX_SIZE = 5 * 1024 * 1024

const sizeLabel = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

export function ResumeCard({ resume, onChanged, onUseSkills }: ResumeCardProps) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function upload(file: File | undefined) {
    if (!file || busy) return
    if (!ALLOWED.includes(file.type) && !/\.(pdf|docx)$/i.test(file.name)) return void toast("Use a PDF or DOCX file.", "destructive")
    if (file.size > MAX_SIZE) return void toast("This file is over 5 MB. Choose a smaller one.", "destructive")
    setBusy(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await fetch("/api/user/resume", { method: "POST", body: form })
      const json = await res.json()
      if (!res.ok) return void toast(json.error || "The resume was not uploaded.", "destructive")
      onChanged({
        fileName: json.data.fileName,
        fileType: json.data.fileType ?? file.type,
        fileSize: json.data.fileSize ?? file.size,
        updatedAt: json.data.updatedAt ?? new Date().toISOString(),
      })
      toast("Resume uploaded", "success")
    } catch {
      toast("The resume was not uploaded. Check your connection.", "destructive")
    } finally {
      setBusy(false)
    }
  }

  async function remove(): Promise<boolean> {
    try {
      const res = await fetch("/api/user/resume", { method: "DELETE" })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        toast((json as { error?: string }).error || "The resume was not removed.", "destructive")
        return false
      }
      onChanged(null)
      toast("Resume removed", "success")
      return true
    } catch {
      toast("The resume was not removed. Check your connection.", "destructive")
      return false
    }
  }

  return (
    <div className="space-y-5">
      <AccountSection id="resume-card" title="Your resume" text="PDF or DOCX, up to 5 MB.">
        <input
          ref={input}
          type="file"
          accept={[".pdf", ".docx", ...ALLOWED].join(",")}
          className="hidden"
          tabIndex={-1}
          aria-label="Choose a resume file"
          onChange={(e) => {
            upload(e.target.files?.[0])
            e.target.value = ""
          }}
        />
        {resume ? (
          <AccountRow icon={FileText} title={resume.fileName} text={`${sizeLabel(resume.fileSize)}, updated ${formatDate(resume.updatedAt)}`}>
            <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={() => input.current?.click()}>
              {busy && <Spinner />}
              Replace
            </button>
            <button type="button" className="cj-btn cj-btn-outline !text-brick" disabled={busy} onClick={() => setRemoving(true)}>
              Remove
            </button>
          </AccountRow>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              upload(e.dataTransfer.files?.[0])
            }}
            className={cn("flex w-full flex-col items-center rounded-[14px] border border-dashed px-4 py-10 text-center transition-colors hover:bg-[var(--cj-surface-2)]", dragging && "bg-[var(--cj-surface-2)]")}
          >
            <span className="cj-tile h-12 w-12" aria-hidden>
              {busy ? <Spinner /> : <Upload className="h-5 w-5" />}
            </span>
            <span className="mt-3 font-semibold text-foreground">{busy ? "Reading your resume" : "Upload resume"}</span>
            <span className="text-sm text-muted-foreground">
              Choose a file<span className="hidden lg:inline"> or drop it here</span>
            </span>
          </button>
        )}
      </AccountSection>

      {resume && <ResumeFindings key={resume.updatedAt} onUseSkills={onUseSkills} />}

      <ConfirmDialog open={removing} onOpenChange={setRemoving} title="Remove your resume?" text="You can upload it again at any time." confirmLabel="Remove" onConfirm={remove} />
    </div>
  )
}

/** What we read in the resume, so nobody has to guess what is used for matching. */
function ResumeFindings({ onUseSkills }: { onUseSkills?: (skills: string[]) => void }) {
  const [skills, setSkills] = useState<string[] | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/user/resume")
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success && Array.isArray(json.data?.skills)) setSkills(json.data.skills)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  if (!skills?.length) return null
  return (
    <AccountSection
      title="Skills we found"
      action={
        onUseSkills && (
          <button type="button" className="cj-btn cj-btn-outline" onClick={() => onUseSkills(skills)}>
            Add to my profile
          </button>
        )
      }
    >
      <ul className="flex flex-wrap gap-2">
        {skills.map((s) => (
          <li key={s} className="cj-badge !h-8 !px-3 !text-sm !font-medium !text-foreground">
            {s}
          </li>
        ))}
      </ul>
    </AccountSection>
  )
}
