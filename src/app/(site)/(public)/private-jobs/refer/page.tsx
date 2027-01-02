"use client"

import "@/app/landing.css"
import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useForm, type UseFormRegisterReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowLeft, CheckCircle2 } from "lucide-react"
import { jobReferralSchema, type JobReferralInput } from "@/lib/validations"

const EMPTY: JobReferralInput = { title: "", companyName: "", url: "", proofUrl: "", location: "", note: "" }

export default function ReferJobPage() {
  const [done, setDone] = useState(false)
  const [failure, setFailure] = useState("")
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<JobReferralInput>({ resolver: zodResolver(jobReferralSchema) as never, defaultValues: EMPTY })

  const onSubmit = async (data: JobReferralInput) => {
    setFailure("")
    try {
      const res = await fetch("/api/private-jobs/refer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      const json = await res.json()
      if (json.success) {
        setDone(true)
        reset()
      } else setFailure(json.error || "Your referral was not sent. Try again.")
    } catch {
      setFailure("Your referral was not sent. Check your connection and try again.")
    }
  }

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container !max-w-2xl pb-16 pt-4 sm:pt-8">
        <Link href="/private-jobs" className="cj-link min-h-11">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Private jobs
        </Link>
        <h1 className="cj-title mt-3">Refer a job</h1>
        <p className="mt-1.5 text-muted-foreground">Know of a genuine opening? Share the official link. We check it before it goes live.</p>

        {done ? (
          <div role="status" className="cj-card mt-6 flex flex-col items-center px-6 py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-ap-good" aria-hidden />
            <h2 className="cj-h3 mt-4">Thank you, we have your referral</h2>
            <p className="mt-1 max-w-sm text-muted-foreground">Our team will check it and publish it if it is genuine.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => setDone(false)} className="cj-btn cj-btn-outline">Refer another</button>
              <Link href="/private-jobs" className="cj-btn cj-btn-primary">Back to jobs</Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="cj-card mt-6 space-y-5 p-5 sm:p-7">
            <Field id="title" label="Job title" placeholder="Frontend developer" error={errors.title?.message} input={register("title")} />
            <Field id="companyName" label="Company" placeholder="Acme Pvt Ltd" error={errors.companyName?.message} input={register("companyName")} />
            <Field id="url" label="Official apply link" type="url" placeholder="https://company.com/careers" error={errors.url?.message} input={register("url")} />
            <Field id="proofUrl" label="Link to the announcement" optional type="url" placeholder="https://" error={errors.proofUrl?.message && "Enter a full link that starts with https://"} input={register("proofUrl")} />
            <Field id="location" label="Location" optional placeholder="Bengaluru or remote" error={errors.location?.message} input={register("location")} />
            <Field id="note" label="Anything we should know" optional error={errors.note?.message}>
              <textarea id="note" rows={3} placeholder="Where did you find it?" aria-invalid={Boolean(errors.note)} className="cj-field" {...register("note")} />
            </Field>
            {failure && <p role="alert" className="text-sm text-brick">{failure}</p>}
            <button type="submit" disabled={isSubmitting} className="cj-btn cj-btn-primary w-full disabled:opacity-60 sm:w-auto">
              {isSubmitting ? "Sending" : "Send referral"}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

function Field({
  id,
  label,
  optional,
  type = "text",
  placeholder,
  error,
  input,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  type?: string
  placeholder?: string
  error?: string
  input?: UseFormRegisterReturn
  children?: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {children ?? (
        <input id={id} type={type} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className="cj-field" {...input} />
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-brick">
          {error}
        </p>
      )}
    </div>
  )
}
