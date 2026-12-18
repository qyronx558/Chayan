"use client"

import { useState } from "react"
import { signOut } from "next-auth/react"
import { useForm, type UseFormRegisterReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Check, Circle, Eye, EyeOff, KeyRound } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { cn, formatDate } from "@/lib/utils"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ACCOUNT_DIALOG, AccountRow, Field, Spinner } from "@/components/account/ui"
import { passwordUpdateSchema, type PasswordUpdateInput } from "@/lib/profile-schemas"

/** The rules of `passwordUpdateSchema`, ticked off as they are met. */
const RULES = [
  { label: "8 characters", test: (v: string) => v.length >= 8 },
  { label: "Uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { label: "Lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { label: "Number", test: (v: string) => /[0-9]/.test(v) },
]

export function PasswordSetting({ changedAt, hasPassword }: { changedAt: string | null; hasPassword: boolean }) {
  const [open, setOpen] = useState(false)

  if (!hasPassword) return <AccountRow icon={KeyRound} title="Google sign-in" text="You sign in with Google, so there is no password here." />

  return (
    <>
      <AccountRow icon={KeyRound} title="Password" text={changedAt ? `Last changed ${formatDate(changedAt)}` : "Use one you use nowhere else."}>
        <button type="button" className="cj-btn cj-btn-outline" onClick={() => setOpen(true)}>
          Change password
        </button>
      </AccountRow>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={ACCOUNT_DIALOG}>
          <DialogTitle className="cj-h3 !text-lg pr-8">Change password</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">This signs you out on every device, including this one.</DialogDescription>
          <PasswordForm onCancel={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function PasswordForm({ onCancel }: { onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState("")
  const { register, watch, formState, handleSubmit } = useForm<PasswordUpdateInput>({
    resolver: zodResolver(passwordUpdateSchema),
    mode: "onTouched",
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  })
  const { errors } = formState
  const next = watch("newPassword")

  async function onSubmit(data: PasswordUpdateInput) {
    setBusy(true)
    setFailure("")
    try {
      const res = await fetch("/api/users/me/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: data.currentPassword, newPassword: data.newPassword }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFailure(json.error || "The password was not changed. Please try again.")
        return
      }
      toast("Password changed. Please sign in again.", "success")
      // Every session issued before the change is now invalid, including this
      // one, so send the user to a clean sign-in instead of a broken page.
      await signOut({ callbackUrl: "/login" })
    } catch {
      setFailure("The password was not changed. Check your connection.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
      <Field id="pw-current" label="Current password" error={errors.currentPassword?.message}>
        <PasswordInput id="pw-current" autoComplete="current-password" invalid={!!errors.currentPassword} describedBy={errors.currentPassword && "pw-current-note"} field={register("currentPassword")} />
      </Field>
      <div>
        <Field id="pw-new" label="New password">
          <PasswordInput id="pw-new" autoComplete="new-password" invalid={!!errors.newPassword} describedBy="pw-rules" field={register("newPassword")} />
        </Field>
        <ul id="pw-rules" className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
          {RULES.map((rule) => (
            <RuleItem key={rule.label} label={rule.label} met={rule.test(next)} missed={!!errors.newPassword} />
          ))}
        </ul>
      </div>
      <Field id="pw-confirm" label="New password again" error={errors.confirmPassword?.message}>
        <PasswordInput id="pw-confirm" autoComplete="new-password" invalid={!!errors.confirmPassword} describedBy={errors.confirmPassword && "pw-confirm-note"} field={register("confirmPassword")} />
      </Field>
      {failure && (
        <p role="alert" className="text-sm font-medium text-brick">
          {failure}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="cj-btn cj-btn-primary" disabled={busy}>
          {busy && <Spinner />}
          Change
        </button>
      </div>
    </form>
  )
}

function PasswordInput({ id, autoComplete, invalid, describedBy, field }: { id: string; autoComplete: string; invalid: boolean; describedBy?: string; field: UseFormRegisterReturn }) {
  const [shown, setShown] = useState(false)
  return (
    <span className="relative block">
      <input id={id} type={shown ? "text" : "password"} autoComplete={autoComplete} className="cj-field !pr-12" aria-invalid={invalid} aria-describedby={describedBy} {...field} />
      <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide password" : "Show password"} className="cj-icon-btn absolute right-0 top-0">
        {shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </button>
    </span>
  )
}

function RuleItem({ label, met, missed }: { label: string; met: boolean; missed: boolean }) {
  return (
    <li className={cn("flex items-center gap-2 text-sm", met ? "font-medium text-ap-good" : missed ? "text-brick" : "text-muted-foreground")}>
      {met ? <Check className="h-4 w-4" aria-hidden /> : <Circle className="mx-1 h-2 w-2" aria-hidden />}
      {label}
      <span className="sr-only">{met ? "(done)" : "(missing)"}</span>
    </li>
  )
}
