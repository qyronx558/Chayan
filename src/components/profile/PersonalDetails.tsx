"use client"

import { useState } from "react"
import type { UseFormReturn } from "react-hook-form"
import { BadgeCheck } from "lucide-react"
import { AccountSection, Field, SelectBox, Spinner } from "@/components/account/ui"
import { ProfilePhoto } from "@/components/profile/ProfilePhoto"
import { PROFILE_LANGUAGES, type ProfileRecord } from "@/lib/profile"
import { emailChangeSchema, type ProfileUpdateInput } from "@/lib/profile-schemas"

interface PersonalDetailsProps {
  form: UseFormReturn<ProfileUpdateInput>
  profile: ProfileRecord
  onPhotoChange: (url: string | null) => Promise<void>
  onRequestEmailVerify: () => Promise<void>
  onChangeEmail: (next: string) => Promise<boolean>
  onSendPhoneCode: () => Promise<{ sent: boolean; devCode: string | null }>
  onConfirmPhoneCode: (code: string) => Promise<boolean>
}

function Verified() {
  return (
    <span className="cj-badge cj-badge-good gap-1">
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
      Verified
    </span>
  )
}

export function PersonalDetails({ form, profile, onPhotoChange, ...contact }: PersonalDetailsProps) {
  const { register, formState } = form
  const nameError = formState.errors.name?.message

  return (
    <div className="space-y-5">
      <AccountSection title="About you">
        <div id="profile-avatar">
          <ProfilePhoto src={profile.avatarUrl} name={profile.name} email={profile.email} onChange={onPhotoChange} showLabel />
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field id="profile-name" label="Full name" error={nameError}>
            <input id="profile-name" className="cj-field" autoComplete="name" aria-invalid={!!nameError} aria-describedby={nameError ? "profile-name-note" : undefined} {...register("name")} />
          </Field>
          <Field id="profile-language" label="Preferred language">
            <SelectBox id="profile-language" {...register("language")}>
              {PROFILE_LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </SelectBox>
          </Field>
        </div>
      </AccountSection>

      <AccountSection title="Contact" text="Only you can see this.">
        <div className="space-y-6">
          <EmailField profile={profile} onVerify={contact.onRequestEmailVerify} onChange={contact.onChangeEmail} />
          <PhoneField form={form} profile={profile} onSendCode={contact.onSendPhoneCode} onConfirmCode={contact.onConfirmPhoneCode} />
        </div>
      </AccountSection>
    </div>
  )
}

function EmailField({ profile, onVerify, onChange }: { profile: ProfileRecord; onVerify: () => Promise<void>; onChange: (next: string) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [next, setNext] = useState("")
  const [error, setError] = useState("")

  async function verify() {
    setBusy(true)
    try {
      await onVerify()
    } finally {
      setBusy(false)
    }
  }

  async function sendLink() {
    const parsed = emailChangeSchema.safeParse({ newEmail: next.trim() })
    if (!parsed.success) return setError(parsed.error.issues[0].message)
    setError("")
    setBusy(true)
    try {
      if (await onChange(parsed.data.newEmail)) {
        setEditing(false)
        setNext("")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div id="profile-email">
      <p className="text-sm font-semibold text-foreground">Email</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 break-all text-foreground">{profile.email}</span>
        {profile.emailVerifiedAt ? (
          <Verified />
        ) : (
          <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={verify}>
            {busy && !editing && <Spinner />}
            Verify
          </button>
        )}
        {!editing && (
          <button type="button" className="cj-link min-h-11" onClick={() => setEditing(true)}>
            Change
          </button>
        )}
      </div>
      {editing && (
        <form
          className="mt-3 max-w-md"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            sendLink()
          }}
        >
          <Field id="new-email" label="New email" error={error} hint="Your email changes after you open the link we send there.">
            <input id="new-email" type="email" autoComplete="email" autoFocus className="cj-field" value={next} onChange={(e) => setNext(e.target.value)} aria-invalid={!!error} aria-describedby="new-email-note" />
          </Field>
          <div className="mt-3 flex gap-2">
            <button type="submit" className="cj-btn cj-btn-primary" disabled={busy}>
              {busy && <Spinner />}
              Send link
            </button>
            <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

function PhoneField({
  form,
  profile,
  onSendCode,
  onConfirmCode,
}: {
  form: UseFormReturn<ProfileUpdateInput>
  profile: ProfileRecord
  onSendCode: () => Promise<{ sent: boolean; devCode: string | null }>
  onConfirmCode: (code: string) => Promise<boolean>
}) {
  const [busy, setBusy] = useState(false)
  const [codeOpen, setCodeOpen] = useState(false)
  const [code, setCode] = useState("")
  const [devCode, setDevCode] = useState<string | null>(null)
  const phone = form.watch("phone") ?? ""
  const error = form.formState.errors.phone?.message
  // A number that was just edited is not the one that was verified.
  const verified = !!profile.phoneVerifiedAt && !!phone && phone === (profile.phone ?? "")

  async function sendCode() {
    setBusy(true)
    try {
      const result = await onSendCode()
      if (!result.sent) return
      setDevCode(result.devCode)
      setCode("")
      setCodeOpen(true)
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    setBusy(true)
    try {
      if (await onConfirmCode(code)) setCodeOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div id="profile-phone" className="max-w-md">
      <Field id="profile-phone-input" label="Mobile number" error={error} hint={verified ? "Changing the number means verifying it again." : undefined}>
        <div className="flex items-center gap-2">
          <input
            id="profile-phone-input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="10-digit mobile number"
            className="cj-field min-w-0 flex-1"
            aria-invalid={!!error}
            aria-describedby={error || verified ? "profile-phone-input-note" : undefined}
            {...form.register("phone")}
          />
          {verified ? (
            <Verified />
          ) : (
            <button type="button" className="cj-btn cj-btn-outline disabled:opacity-50" disabled={busy || !phone || !!error} onClick={sendCode}>
              {busy && !codeOpen && <Spinner />}
              {codeOpen ? "Send again" : "Verify"}
            </button>
          )}
        </div>
      </Field>
      {codeOpen && !verified && (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault()
            confirm()
          }}
        >
          <Field id="profile-phone-code" label="6-digit code" hint={devCode ? `Test mode, no SMS was sent. Your code is ${devCode}.` : "Sent by SMS. It works for 10 minutes."}>
            <div className="flex gap-2">
              <input
                id="profile-phone-code"
                className="cj-field max-w-40 text-center tabular-nums"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                aria-describedby="profile-phone-code-note"
              />
              <button type="submit" className="cj-btn cj-btn-primary disabled:opacity-50" disabled={busy || code.length !== 6}>
                {busy && <Spinner />}
                Confirm
              </button>
            </div>
          </Field>
        </form>
      )}
    </div>
  )
}
