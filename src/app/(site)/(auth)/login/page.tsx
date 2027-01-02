"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { signIn } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, ShieldCheck } from "lucide-react"
import { loginSchema, type LoginInput } from "@/lib/validations"
import { AuthLayout, AuthLink, Divider, FormNotice, GoogleButton, PasswordField, SubmitButton, TextField } from "@/components/auth/AuthComponents"

/** Only pages of this site: a link must not be able to send someone elsewhere after signing in. */
function safePath(target: string | null): string | null {
  return target && /^\/(?![/\\])/.test(target) ? target : null
}

const APP_CODE = /^\d{6}$/
const BACKUP_CODE = /^[A-Z0-9]{12}$/

const SIGN_IN_PROBLEM: Record<string, string> = {
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  two_factor_invalid: "That code is wrong or was already used. Please try again.",
  challenge_expired: "That took too long. Please continue with Google again.",
}

/** Errors Auth.js sends back in the address after Google. */
const GOOGLE_PROBLEM: Record<string, string> = {
  OAuthAccountNotLinked: "This email already has a password. Sign in with your email and password instead.",
  OAuthSignin: "Google sign-in did not start. Please try again.",
  OAuthCallback: "Google sign-in did not finish. Please try again.",
  OAuthCreateAccount: "We could not create your account with Google. Please try again.",
  AccessDenied: "Sign-in was cancelled or not allowed.",
  Configuration: "Sign-in is not available right now. Please try again later.",
  Verification: "This sign-in link is not valid or has expired.",
  Default: "Sign-in failed. Please try again.",
}

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  // Google sends accounts with two-step verification back here for their code.
  const googleStep = searchParams.get("step") === "two-factor"
  const [passwordStep, setTwoFactorStep] = useState(false)
  const twoFactorStep = passwordStep || googleStep
  const [useBackup, setUseBackup] = useState(false)
  const [totpCode, setTotpCode] = useState("")
  const [savedCredentials, setSavedCredentials] = useState<{ email: string; password: string } | null>(null)

  const initialMode = searchParams.get("mode") === "employer" ? "employer" : "seeker"
  const requestedPath = safePath(searchParams.get("callbackUrl"))
  const callbackUrl = requestedPath ?? "/"
  const [mode, setMode] = useState<"seeker" | "employer">(initialMode)
  const authError = searchParams.get("error")
  const googleError = authError ? GOOGLE_PROBLEM[authError] || GOOGLE_PROBLEM.Default : null
  const justRegistered = searchParams.get("registered") === "1"
  const destination = mode === "employer" && !requestedPath ? "/employer/jobs" : callbackUrl

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: searchParams.get("email") ?? "" },
  })

  const codeReady = (useBackup ? BACKUP_CODE : APP_CODE).test(totpCode.replace(/-/g, ""))

  function leaveTwoFactorStep() {
    setTwoFactorStep(false)
    setUseBackup(false)
    setSavedCredentials(null)
    setTotpCode("")
    setFormError(null)
    if (googleStep) router.replace(requestedPath ? `/login?callbackUrl=${encodeURIComponent(requestedPath)}` : "/login")
  }

  function finish() {
    router.push(destination)
    router.refresh()
  }

  async function onSubmit(data: LoginInput) {
    setIsLoading(true)
    setFormError(null)
    try {
      const askForCode = () => {
        setSavedCredentials({ email: data.email, password: data.password })
        setTwoFactorStep(true)
        setTotpCode("")
      }

      // Accounts with two-step verification are asked for their code before signing in.
      const checkRes = await fetch("/api/auth/two-factor-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email, password: data.password }),
      })
      if (checkRes.status === 429) return setFormError(SIGN_IN_PROBLEM.rate_limited)
      const checkJson = (await checkRes.json().catch(() => ({}))) as { requires2FA?: boolean }
      if (checkJson.requires2FA) return askForCode()

      const result = await signIn("credentials", { email: data.email, password: data.password, totpCode: "", redirect: false })
      // The check above can fail on its own; the sign-in itself has the last word.
      if (result?.code === "two_factor_invalid") return askForCode()
      if (result?.error) {
        return setFormError(result.code === "rate_limited" ? SIGN_IN_PROBLEM.rate_limited : "Wrong email or password. Please try again.")
      }
      finish()
    } catch {
      setFormError("Something went wrong. Please check your connection and try again.")
    } finally {
      setIsLoading(false)
    }
  }

  async function onSubmitTotp() {
    if (!codeReady || isLoading) return
    setIsLoading(true)
    setFormError(null)
    try {
      const result = savedCredentials
        ? await signIn("credentials", { ...savedCredentials, totpCode, redirect: false })
        : await signIn("two-factor", { code: totpCode, redirect: false })

      if (result?.error) {
        setTotpCode("")
        if (result.code === "challenge_expired") {
          leaveTwoFactorStep()
          setFormError(SIGN_IN_PROBLEM.challenge_expired)
          return
        }
        setFormError(SIGN_IN_PROBLEM[result.code ?? ""] ?? "The code was not accepted. Please try again.")
        return
      }
      finish()
    } catch {
      setFormError("Something went wrong. Please check your connection and try again.")
    } finally {
      setIsLoading(false)
    }
  }

  async function handleGoogleSignIn() {
    setIsGoogleLoading(true)
    await signIn("google", { callbackUrl: destination })
  }

  if (twoFactorStep) {
    return (
      <AuthLayout
        title="Two-step verification"
        subtitle={useBackup ? "Enter one of the backup codes you saved. Each one works once." : "Enter the 6-digit code from your authenticator app."}
        icon={<ShieldCheck className="h-6 w-6 text-foreground" />}
        footer={
          <button type="button" onClick={leaveTwoFactorStep} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-foreground hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to sign in
          </button>
        }
      >
        {formError && <FormNotice>{formError}</FormNotice>}
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            void onSubmitTotp()
          }}
        >
          <TextField
            id="totp-login"
            key={useBackup ? "backup" : "app"}
            label={useBackup ? "Backup code" : "Authentication code"}
            inputMode={useBackup ? "text" : "numeric"}
            autoComplete={useBackup ? "off" : "one-time-code"}
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
            maxLength={useBackup ? 14 : 6}
            value={totpCode}
            onChange={(e) => setTotpCode(useBackup ? e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") : e.target.value.replace(/\D/g, ""))}
            placeholder={useBackup ? "XXXX-XXXX-XXXX" : "000000"}
            className={`text-center text-lg font-semibold tabular-nums ${useBackup ? "tracking-[0.12em]" : "tracking-[0.4em]"}`}
          />
          <SubmitButton busy={isLoading} busyLabel="Checking…" disabled={!codeReady}>
            Verify
          </SubmitButton>
        </form>
        <button
          type="button"
          onClick={() => {
            setUseBackup((v) => !v)
            setTotpCode("")
            setFormError(null)
          }}
          className="mx-auto mt-3 flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline"
        >
          {useBackup ? "Use the authenticator app" : "Lost your phone? Use a backup code"}
        </button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Sign in to ChayanJobs"
      subtitle={mode === "employer" ? "Sign in, then confirm your work email to post jobs." : "Welcome back. Pick up where you left off."}
      footer={
        <>
          New to ChayanJobs? <AuthLink href={requestedPath ? `/register?callbackUrl=${encodeURIComponent(requestedPath)}` : "/register"}>Create an account</AuthLink>
        </>
      }
    >
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-[var(--cj-surface-2)] p-1" role="group" aria-label="I am signing in as">
        {(["seeker", "employer"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={`h-10 rounded-full text-sm font-semibold transition-colors ${mode === m ? "bg-[var(--cj-surface)] text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12)]" : "text-muted-foreground hover:text-foreground"}`}
          >
            {m === "seeker" ? "Job seeker" : "Employer"}
          </button>
        ))}
      </div>

      {justRegistered && !formError && <FormNotice tone="good">Your account is ready. Sign in to continue.</FormNotice>}
      {(formError || googleError) && <FormNotice>{formError ?? googleError}</FormNotice>}

      <GoogleButton onClick={handleGoogleSignIn} loading={isGoogleLoading} />
      <Divider />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField label="Email" type="email" placeholder="you@example.com" autoComplete="email" autoFocus {...register("email")} error={errors.email?.message} />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          {...register("password")}
          error={errors.password?.message}
          show={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
          aside={
            <Link href="/forgot-password" className="text-[0.8125rem] font-semibold text-muted-foreground hover:text-foreground hover:underline">
              Forgot password?
            </Link>
          }
        />
        <div className="pt-1">
          <SubmitButton busy={isLoading} busyLabel="Signing in…">
            {mode === "employer" ? "Sign in and continue" : "Sign in"}
          </SubmitButton>
        </div>
      </form>
    </AuthLayout>
  )
}
