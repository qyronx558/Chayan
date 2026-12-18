"use client"

import { BellOff } from "lucide-react"
import { AccountSection, AccountSwitch } from "@/components/account/ui"
import { ListMessage } from "@/components/listing/ListMessage"
import type { JobSide } from "@/components/account/sides"

export type Preferences = Record<string, boolean | string>

interface AlertGroup {
  title: string
  side?: JobSide
  alerts: { key: string; label: string }[]
}

/*
 * Only alerts the site really sends (see `prefWhere` in lib/notifications).
 * They show up in the bell at the top of every page.
 */
const GOVERNMENT: AlertGroup = {
  title: "Government jobs",
  side: "government",
  alerts: [
    { key: "jobAlerts", label: "New government jobs" },
    { key: "admitCardAlerts", label: "Admit cards" },
    { key: "answerKeyAlerts", label: "Answer keys" },
    { key: "resultAlerts", label: "Results" },
    { key: "admissionAlerts", label: "Admissions" },
    { key: "syllabusAlerts", label: "Syllabus" },
  ],
}
const PRIVATE: AlertGroup = { title: "Private jobs", side: "private", alerts: [{ key: "privateJobAlerts", label: "New private jobs" }] }
const GENERAL: AlertGroup = {
  title: "From ChayanJobs",
  alerts: [
    { key: "generalAlerts", label: "Announcements" },
    { key: "blogAlerts", label: "New guides" },
  ],
}

interface NotificationSettingsProps {
  prefs: Preferences | null
  loading: boolean
  /** Kinds of job the member looks for, most wanted first. */
  sides: JobSide[]
  onChange: (patch: Preferences) => void
  onRetry: () => void
}

export function NotificationSettings({ prefs, loading, sides, onChange, onRetry }: NotificationSettingsProps) {
  if (loading) return <div className="cj-skel h-96 !rounded-[16px]" role="status" aria-label="Loading" />
  if (!prefs) {
    return (
      <ListMessage icon={BellOff} title="Could not load your alerts" text="Check your connection and try again.">
        <button type="button" className="cj-btn cj-btn-primary" onClick={onRetry}>
          Try again
        </button>
      </ListMessage>
    )
  }

  const groups = sides[0] === "private" ? [PRIVATE, GOVERNMENT, GENERAL] : [GOVERNMENT, PRIVATE, GENERAL]
  return (
    <div className="space-y-5">
      <p className="-mt-3 text-muted-foreground">Alerts appear in the bell at the top of the page. Changes save by themselves.</p>
      {groups.map((group) => {
        const anyOn = group.alerts.some((a) => prefs[a.key] === true)
        const unwanted = !!group.side && !sides.includes(group.side)
        return (
          <AccountSection
            key={group.title}
            side={group.side}
            title={group.title}
            text={unwanted ? "Not in your job preferences." : undefined}
            action={
              group.alerts.length > 1 && (
                <button type="button" className="cj-btn cj-btn-outline" onClick={() => onChange(Object.fromEntries(group.alerts.map((a) => [a.key, !anyOn])))}>
                  {anyOn ? "Turn all off" : "Turn all on"}
                </button>
              )
            }
          >
            {group.alerts.map((a) => (
              <div key={a.key} className="flex items-center justify-between gap-4 border-t py-1 first:border-t-0">
                <label htmlFor={`alert-${a.key}`} className="flex min-h-11 flex-1 cursor-pointer items-center font-medium text-foreground">
                  {a.label}
                </label>
                <AccountSwitch id={`alert-${a.key}`} checked={prefs[a.key] === true} onCheckedChange={(on) => onChange({ [a.key]: on })} />
              </div>
            ))}
          </AccountSection>
        )
      })}
    </div>
  )
}
