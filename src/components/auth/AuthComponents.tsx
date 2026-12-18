"use client"

import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from "react"
import Link from "next/link"
import { CircleAlert, Eye, EyeOff, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { LogoMark } from "@/components/layout/LogoSmall"
import "@/app/landing.css"

/*
 * Sign in, create account, forgot and reset password share one quiet layout:
 * a single card in the middle of the page with the brand mark, a heading, one
 * line of help, the form and one link out. Nothing else competes with the form.
 */

interface AuthLayoutProps {
  title: string
  subtitle?: ReactNode
  children: ReactNode
  /** Under the card, such as "Don't have an account? Create one". */
  footer?: ReactNode
  /** Replaces the brand mark, for example a success tick. */
  icon?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer, icon }: AuthLayoutProps) {
  return (
    <div className="cj-home cj-soft flex justify-center px-4 pb-16 pt-10 sm:pt-16">
      <div className="w-full max-w-[420px]">
        <div className="cj-card px-6 py-8 sm:px-9 sm:py-10">
          <div className="mb-7 text-center">
            <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--cj-surface-2)]" aria-hidden>
              {icon ?? <LogoMark className="h-7 w-7" />}
            </span>
            <h1 className="cj-h2">{title}</h1>
            {subtitle && <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
        <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
          By continuing, you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  )
}

/** A brand-coloured text link, for the one way out under the card. */
export function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-brick underline-offset-4 hover:underline">
      {children}
    </Link>
  )
}

/** One message for the whole form, shown above the fields. */
export function FormNotice({ tone = "error", children }: { tone?: "error" | "info" | "good"; children: ReactNode }) {
  const tones = {
    error: "bg-[var(--ap-bad-soft)] text-[var(--ap-bad)]",
    info: "bg-[var(--cj-surface-2)] text-foreground",
    good: "bg-[var(--ap-good-soft)] text-[var(--ap-good)]",
  }
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("mb-5 flex gap-2.5 rounded-[12px] px-4 py-3 text-sm font-medium leading-snug", tones[tone])}>
      {tone === "error" && <CircleAlert className="mt-px h-4 w-4 shrink-0" aria-hidden />}
      <div>{children}</div>
    </div>
  )
}

export function SubmitButton({ busy, busyLabel, children, disabled }: { busy: boolean; busyLabel: string; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="submit" disabled={busy || disabled} className="cj-btn cj-btn-primary h-12 w-full text-[0.9375rem] disabled:cursor-not-allowed disabled:opacity-60">
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {busy ? busyLabel : children}
    </button>
  )
}

export function GoogleButton({ onClick, disabled, loading }: { onClick: () => void; disabled?: boolean; loading?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || loading} className="cj-btn cj-btn-outline h-12 w-full text-[0.9375rem] disabled:cursor-not-allowed disabled:opacity-60">
      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      ) : (
        <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
        </svg>
      )}
      {loading ? "Opening Google…" : "Continue with Google"}
    </button>
  )
}

export function Divider({ children = "or" }: { children?: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground" role="separator">
      <span className="h-px flex-1 bg-[var(--cj-border-strong)]" />
      {children}
      <span className="h-px flex-1 bg-[var(--cj-border-strong)]" />
    </div>
  )
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 px-1 text-[0.8125rem] font-medium text-brick">
      <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  /** A link or hint on the right of the label, such as "Forgot password?". */
  aside?: ReactNode
  hint?: string
  /** A button inside the box on the right, such as show password. */
  trailing?: ReactNode
  ref?: Ref<HTMLInputElement>
}

export function TextField({ label, error, aside, hint, trailing, id, className, ...input }: FieldProps) {
  const autoId = useId()
  const fieldId = id ?? input.name ?? autoId
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 px-1">
        <label htmlFor={fieldId} className="text-sm font-semibold text-foreground">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input {...input} id={fieldId} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn("cj-field h-12", trailing && "pr-12", className)} />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
      {error ? <FieldError id={`${fieldId}-error`}>{error}</FieldError> : hint ? <p id={`${fieldId}-hint`} className="mt-1.5 px-1 text-[0.8125rem] text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function PasswordField({ show, onToggle, ...props }: FieldProps & { show: boolean; onToggle: () => void }) {
  return (
    <TextField
      {...props}
      type={show ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={onToggle}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--cj-surface-2)] hover:text-foreground"
        >
          {show ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
        </button>
      }
    />
  )
}

const STRENGTH = [
  { label: "Too weak", color: "var(--ap-bad)" },
  { label: "Weak", color: "var(--ap-bad)" },
  { label: "Fair", color: "var(--ap-warn)" },
  { label: "Good", color: "var(--ap-good)" },
  { label: "Strong", color: "var(--ap-good)" },
]

/** How hard the password is to guess, with what would make it stronger. */
export function StrengthMeter({ password }: { password: string }) {
  if (!password) return null
  const checks = [password.length >= 8, password.length >= 12, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)]
  const score = password.length < 8 ? 0 : Math.min(4, checks.filter(Boolean).length - 1)
  const level = STRENGTH[score]
  const tip = password.length < 8 ? "Use at least 8 characters." : score < 3 ? "Add a number, a symbol or more characters." : null
  return (
    <div className="-mt-1 px-1" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className="h-1 flex-1 rounded-full transition-colors" style={{ background: step <= score ? level.color : "var(--cj-border-strong)" }} />
        ))}
      </div>
      <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
        <span className="font-semibold" style={{ color: level.color }}>
          {level.label}
        </span>
        {tip && <> · {tip}</>}
      </p>
    </div>
  )
}
