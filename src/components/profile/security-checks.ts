import type { ProfileRecord } from "@/lib/profile"

export interface SecurityCheck {
  key: "sign-in" | "email" | "two-step"
  label: string
  done: boolean
}

/** What protects this account. */
export function securityChecks(profile: ProfileRecord, twoFactor: boolean): SecurityCheck[] {
  const google = profile.signInMethod === "Google"
  return [
    { key: "sign-in", label: google ? "Google sign-in" : "Password set", done: true },
    { key: "email", label: profile.emailVerifiedAt ? "Email verified" : "Verify your email", done: !!profile.emailVerifiedAt },
    { key: "two-step", label: twoFactor ? "Two-step verification on" : "Turn on two-step verification", done: twoFactor },
  ]
}
