"use client"

import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import type { ConsentState } from "@/app/(site)/connect/claude/actions"
import { FormNotice, SubmitButton, TextField } from "@/components/auth/AuthComponents"

interface ConsentFormProps {
  allow: (state: ConsentState, form: FormData) => Promise<ConsentState>
  refuse: () => Promise<void>
}

export function ConsentForm({ allow, refuse }: ConsentFormProps) {
  const [state, submit, isPending] = useActionState(allow, {})
  return (
    <>
      <form action={submit}>
        {state.error && <FormNotice>{state.error}</FormNotice>}
        <TextField
          name="code"
          label="Code from your authenticator app"
          hint="A backup code works too."
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          required
        />
        <div className="mt-6">
          <SubmitButton busy={isPending} busyLabel="Connecting…">
            Allow Claude
          </SubmitButton>
        </div>
      </form>
      <form action={refuse} className="mt-3">
        <CancelButton />
      </form>
    </>
  )
}

function CancelButton() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className="cj-btn cj-btn-outline h-12 w-full text-[0.9375rem] disabled:cursor-not-allowed disabled:opacity-60">
      Cancel
    </button>
  )
}
