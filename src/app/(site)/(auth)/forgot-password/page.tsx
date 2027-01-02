"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { ArrowLeft, MailCheck } from "lucide-react"
import { AuthLayout, AuthLink, FormNotice, SubmitButton, TextField } from "@/components/auth/AuthComponents"

const forgotPasswordSchema = z.object({
  email: z.string().email("Enter a valid email address"),
})

type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

const backToSignIn = (
  <AuthLink href="/login">
    <ArrowLeft className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden />
    Back to sign in
  </AuthLink>
)

export default function ForgotPasswordPage() {
  const [isLoading, setIsLoading] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) })

  async function onSubmit(data: ForgotPasswordInput) {
    setIsLoading(true)
    setFormError(null)
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email }),
      })
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string }
      if (json.success) setSentTo(data.email)
      else setFormError(json.error || "We could not send the email. Please try again.")
    } catch {
      setFormError("Something went wrong. Please check your connection and try again.")
    } finally {
      setIsLoading(false)
    }
  }

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={
          <>
            If an account exists for <strong className="break-all font-semibold text-foreground">{sentTo}</strong>, we have sent a link to reset the password.
          </>
        }
        icon={<MailCheck className="h-6 w-6 text-foreground" />}
        footer={backToSignIn}
      >
        <ul className="space-y-2 rounded-[12px] bg-[var(--cj-surface-2)] px-4 py-3.5 text-sm text-muted-foreground">
          <li>The link works once and expires in 1 hour.</li>
          <li>Nothing yet? Look in your spam or promotions folder.</li>
        </ul>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => void onSubmit({ email: getValues("email") })}
          className="cj-btn cj-btn-outline mt-5 h-12 w-full disabled:opacity-60"
        >
          {isLoading ? "Sending…" : "Send the email again"}
        </button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter the email you signed up with and we will send you a link to choose a new one." footer={backToSignIn}>
      {formError && <FormNotice>{formError}</FormNotice>}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <TextField label="Email" type="email" placeholder="you@example.com" autoComplete="email" autoFocus {...register("email")} error={errors.email?.message} />
        <SubmitButton busy={isLoading} busyLabel="Sending…">
          Send reset link
        </SubmitButton>
      </form>
    </AuthLayout>
  )
}
