"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { z } from "zod"
import { ArrowLeft, CheckCircle2, LinkIcon } from "lucide-react"
import { AuthLayout, AuthLink, FormNotice, PasswordField, StrengthMeter, SubmitButton } from "@/components/auth/AuthComponents"

const resetSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "The passwords do not match",
    path: ["confirmPassword"],
  })

type ResetInput = z.infer<typeof resetSchema>

const backToSignIn = (
  <AuthLink href="/login">
    <ArrowLeft className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden />
    Back to sign in
  </AuthLink>
)

export function ResetPasswordForm() {
  const searchParams = useSearchParams()
  const token = searchParams?.get("token") || ""

  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState("")

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetInput>({ resolver: zodResolver(resetSchema) })
  const password = watch("password", "")

  async function onSubmit(data: ResetInput) {
    setIsLoading(true)
    setError("")
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: data.password }),
      })
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string }
      if (json.success) setIsSuccess(true)
      else setError(json.error || "We could not change your password. Please try again.")
    } catch {
      setError("Something went wrong. Please check your connection and try again.")
    } finally {
      setIsLoading(false)
    }
  }

  if (isSuccess) {
    return (
      <AuthLayout
        title="Password changed"
        subtitle="Your new password works now. For your safety, you were signed out on all your devices."
        icon={<CheckCircle2 className="h-6 w-6 text-[var(--ap-good)]" />}
      >
        <Link href="/login" className="cj-btn cj-btn-primary h-12 w-full text-[0.9375rem]">
          Sign in
        </Link>
      </AuthLayout>
    )
  }

  if (!token) {
    return (
      <AuthLayout
        title="This link is not complete"
        subtitle="Open the link from your email again, or ask for a new one."
        icon={<LinkIcon className="h-6 w-6 text-foreground" />}
        footer={backToSignIn}
      >
        <Link href="/forgot-password" className="cj-btn cj-btn-primary h-12 w-full text-[0.9375rem]">
          Get a new link
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="Use one you do not use on any other site." footer={backToSignIn}>
      {error && (
        <FormNotice>
          {error}{" "}
          <Link href="/forgot-password" className="underline underline-offset-2">
            Get a new link
          </Link>
        </FormNotice>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <PasswordField
          label="New password"
          autoComplete="new-password"
          autoFocus
          {...register("password")}
          error={errors.password?.message}
          show={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
        />
        <StrengthMeter password={password} />
        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          {...register("confirmPassword")}
          error={errors.confirmPassword?.message}
          show={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
        />
        <div className="pt-1">
          <SubmitButton busy={isLoading} busyLabel="Saving…">
            Save new password
          </SubmitButton>
        </div>
      </form>
    </AuthLayout>
  )
}
