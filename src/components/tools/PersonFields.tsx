"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { toast } from "@/components/ui/toast"
import { CheckRow, ChoiceGroup, DateInput, Field, ToolButton } from "@/components/tools/fields"
import { ageOn, formatDay, isIsoDay } from "@/lib/tools/age"
import { clearDetails, detailsFromProfile, rememberDetails, updateDetails, useToolDetails } from "@/lib/tools/device-details"
import { CATEGORIES, type Category } from "@/lib/tools/person"

const YOUNGEST = 10
const OLDEST = 90

/** What is wrong with a birth date, or undefined when it can be used. */
function birthError(birth: string, today: string): string | undefined {
  if (!birth || !today) return undefined
  const age = isIsoDay(birth) ? ageOn(birth, today) : null
  if (!age || age.years < YOUNGEST || age.years > OLDEST) return "Check the year of your birth date."
  return undefined
}

/** The birth date once it can be used, else empty. */
export function useBirth(today: string): string {
  const { birth } = useToolDetails().details
  return today && birth && !birthError(birth, today) ? birth : ""
}

export function BirthField({ today }: { today: string }) {
  const { birth } = useToolDetails().details
  const error = birthError(birth, today)
  const hint = birth && !error && isIsoDay(birth) ? `You entered ${formatDay(birth)}.` : "As printed on your Class 10 certificate."
  return (
    <Field label="Date of birth" hint={hint} error={error}>
      {(props) => <DateInput {...props} value={birth} onChange={(event) => updateDetails({ birth: event.target.value })} autoComplete="bday" />}
    </Field>
  )
}

export function GroupFields() {
  const { category, hasDisability, isExServiceman } = useToolDetails().details
  return (
    <>
      <ChoiceGroup<Category> label="Category" options={CATEGORIES} value={category} onChange={(value) => updateDetails({ category: value })} />
      <div>
        <CheckRow label="Person with disability (PwBD)" hint="40% or more, with a certificate" checked={hasDisability} onChange={(checked) => updateDetails({ hasDisability: checked })} />
        <CheckRow label="Ex-serviceman" checked={isExServiceman} onChange={(checked) => updateDetails({ isExServiceman: checked })} />
      </div>
    </>
  )
}

function ProfileButton() {
  const { status } = useSession()
  const [isLoading, setIsLoading] = useState(false)
  if (status !== "authenticated") return null

  async function fill() {
    setIsLoading(true)
    try {
      const response = await fetch("/api/users/me")
      const json = await response.json()
      const found = json.success ? detailsFromProfile(json.data) : {}
      if (Object.keys(found).length === 0) toast("Your profile has no birth date or qualification yet", "default")
      else updateDetails(found)
    } catch {
      toast("We couldn't read your profile. Enter your details here", "destructive")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <ToolButton look="outline" onClick={fill} disabled={isLoading}>
      {isLoading ? "Filling in…" : "Use my profile"}
    </ToolButton>
  )
}

/** Where the details stay, and the visitor's control over that. */
export function DetailsPrivacy() {
  const { details, isRemembered } = useToolDetails()
  return (
    <div className="border-t border-rule pt-3">
      <CheckRow label="Remember on this device" hint="Your details are not sent to us. Leave this off on a shared phone." checked={isRemembered} onChange={rememberDetails} />
      <div className="mt-2 flex flex-wrap gap-2">
        <ProfileButton />
        {(details.birth || details.study) && (
          <ToolButton look="ghost" className="-ml-5" onClick={clearDetails}>
            Clear my details
          </ToolButton>
        )}
      </div>
    </div>
  )
}
