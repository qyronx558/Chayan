"use client"

import { Suspense, useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { signIn } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import { registerSchema, type RegisterInput } from "@/lib/validations"
import { captureReferralFromUrl } from "@/lib/referral-attribution"
import { AuthLayout, AuthLink, Divider, FormNotice, GoogleButton, PasswordField, StrengthMeter, SubmitButton, TextField } from "@/components/auth/AuthComponents"

function ReferralCaptureMount() {
  const params = useSearchParams()
  useEffect(() => {
    captureReferralFromUrl()
  }, [params])
  return null
}

/** Only pages of this site. */
function safePath(target: string | null): string | null {
  return target && /^\/(?![/\\])/.test(target) ? target : null
}

export default function RegisterPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedPath = safePath(searchParams.get("callbackUrl"))
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [termsError, setTermsError] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) })
  const password = watch("password", "")

  async function onSubmit(data: RegisterInput) {
    if (!acceptedTerms) return setTermsError(true)
    setIsLoading(true)
    setFormError(null)
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        return setFormError(err.error || "We could not create your account. Please try again.")
      }
      // Straight in: nobody should have to type the password they just chose a second time.
      const result = await signIn("credentials", { email: data.email, password: data.password, totpCode: "", redirect: false })
      if (result?.error) {
        router.push(`/login?registered=1${requestedPath ? `&callbackUrl=${encodeURIComponent(requestedPath)}` : ""}`)
        return
      }
      router.push(requestedPath ?? "/profile")
      router.refresh()
    } catch {
      setFormError("Something went wrong. Please check your connection and try again.")
    } finally {
      setIsLoading(false)
    }
  }

  async function handleGoogleSignIn() {
    setIsGoogleLoading(true)
    await signIn("google", { callbackUrl: requestedPath ?? "/" })
  }

  return (
    <>
      <Suspense fallback={null}>
        <ReferralCaptureMount />
      </Suspense>
      <AuthLayout
        title="Create your account"
        subtitle="Save jobs, track applications and get alerts. Free."
        footer={
          <>
            Already have an account? <AuthLink href={requestedPath ? `/login?callbackUrl=${encodeURIComponent(requestedPath)}` : "/login"}>Sign in</AuthLink>
          </>
        }
      >
        {formError && (
          <FormNotice>
            {formError}
            {/already registered/i.test(formError) && (
              <>
                {" "}
                <a href="/login" className="underline underline-offset-2">
                  Sign in instead
                </a>
              </>
            )}
          </FormNotice>
        )}
        <GoogleButton onClick={handleGoogleSignIn} loading={isGoogleLoading} />
        <Divider />

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <TextField label="Full name" autoComplete="name" autoFocus {...register("name")} error={errors.name?.message} />
          <TextField label="Email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} error={errors.email?.message} />
          <PasswordField
            label="Password"
            autoComplete="new-password"
            {...register("password")}
            error={errors.password?.message}
            show={showPassword}
            onToggle={() => setShowPassword((v) => !v)}
          />
          <StrengthMeter password={password} />
          <PasswordField
            label="Confirm password"
            autoComplete="new-password"
            {...register("confirmPassword")}
            error={errors.confirmPassword?.message}
            show={showPassword}
            onToggle={() => setShowPassword((v) => !v)}
          />

          <div>
            <label className="flex cursor-pointer items-start gap-3 px-1 py-1 text-sm leading-snug text-muted-foreground">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked)
                  if (e.target.checked) setTermsError(false)
                }}
                aria-invalid={termsError || undefined}
                aria-describedby={termsError ? "terms-error" : undefined}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--color-brick)]"
              />
              <span>
                I agree to the{" "}
                <a href="/terms" target="_blank" className="font-semibold text-foreground underline underline-offset-2">
                  Terms
                </a>{" "}
                and{" "}
                <a href="/privacy" target="_blank" className="font-semibold text-foreground underline underline-offset-2">
                  Privacy Policy
                </a>
              </span>
            </label>
            {termsError && (
              <p id="terms-error" className="mt-1 px-1 text-[0.8125rem] font-medium text-brick">
                Please agree to the terms to continue.
              </p>
            )}
          </div>

          <div className="pt-1">
            <SubmitButton busy={isLoading} busyLabel="Creating account…">
              Create account
            </SubmitButton>
          </div>
        </form>
      </AuthLayout>
    </>
  )
}
