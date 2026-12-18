"use client"

import { useState } from "react"
import Link from "next/link"
import { signOut } from "next-auth/react"
import { useTheme } from "next-themes"
import { Download, Laptop, Moon, Sun } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { useDeviceValue } from "@/hooks/useDeviceValue"
import { TEXT_SIZE_KEY, TEXT_SIZES } from "@/lib/text-size"
import { AccountRow, AccountSection, Field, Spinner } from "@/components/account/ui"
import { ConfirmDialog } from "@/components/account/ConfirmDialog"

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Same as device", icon: Laptop },
] as const

const POLICIES = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookie-policy", label: "Cookies" },
  { href: "/disclaimer", label: "Disclaimer" },
]

const DELETE_WORD = "DELETE"

/** Looks, personal data and, apart from the rest, deleting the account. */
export function SettingsPanel({ admin }: { admin: boolean }) {
  const { theme, setTheme } = useTheme()
  const [textSize, setTextSize] = useDeviceValue(TEXT_SIZE_KEY)

  return (
    <div className="space-y-5">
      <AccountSection title="Appearance" text="Saved on this device.">
        <ChoiceGroup label="Theme" options={THEMES} value={theme ?? "light"} onChange={setTheme} />
        <div className="mt-5">
          <ChoiceGroup label="Text size" options={TEXT_SIZES} value={textSize || "base"} onChange={setTextSize} />
        </div>
      </AccountSection>

      <AccountSection title="Your data">
        <ExportRow />
        <AccountRow title="Policies">
          <span className="flex flex-wrap gap-x-5">
            {POLICIES.map((p) => (
              <Link key={p.href} href={p.href} className="cj-link min-h-11">
                {p.label}
              </Link>
            ))}
          </span>
        </AccountRow>
      </AccountSection>

      <DeleteAccount admin={admin} />
    </div>
  )
}

function ChoiceGroup({ label, options, value, onChange }: { label: string; options: readonly { value: string; label: string; icon?: typeof Sun }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="text-sm font-semibold text-foreground">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(({ value: option, label: text, icon: Icon }) => (
          <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)} className="cj-chip !h-11 !px-4 !text-sm">
            {Icon && <Icon className="h-4 w-4" aria-hidden />}
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function ExportRow() {
  const [busy, setBusy] = useState(false)

  async function exportData() {
    setBusy(true)
    try {
      const res = await fetch("/api/users/me/export")
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        toast((json as { error?: string }).error || "The download failed. Please try again.", "destructive")
        return
      }
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement("a")
      link.href = url
      link.download = `chayanjobs-data-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
      toast("Your data was downloaded", "success")
    } catch {
      toast("The download failed. Check your connection.", "destructive")
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountRow title="Download your data" text="Everything in your account, in one file.">
      <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={exportData}>
        {busy ? <Spinner /> : <Download className="h-4 w-4" aria-hidden />}
        Download
      </button>
    </AccountRow>
  )
}

function DeleteAccount({ admin }: { admin: boolean }) {
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState("")
  const [error, setError] = useState("")

  async function remove(): Promise<boolean> {
    setError("")
    try {
      const res = await fetch("/api/users/me", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: DELETE_WORD }) })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        setError((json as { error?: string }).error || "Your account was not deleted. Please try again.")
        return false
      }
      await signOut({ callbackUrl: "/" })
      return true
    } catch {
      setError("Your account was not deleted. Check your connection.")
      return false
    }
  }

  if (admin) return <AccountSection title="Delete account" text="Only a super admin can remove an admin account." />

  return (
    <>
    <AccountSection
      title="Delete account"
      text="Removes your profile, resume, applications and saved items for good."
      action={
        <button type="button" className="cj-btn cj-btn-outline !text-brick" onClick={() => setOpen(true)}>
          Delete account
        </button>
      }
    />
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          setWord("")
          setError("")
        }}
        title="Delete your account?"
        text="This cannot be undone. Download your data first if you want to keep it."
        confirmLabel="Delete for good"
        disabled={word !== DELETE_WORD}
        onConfirm={remove}
      >
        <Field id="delete-word" label={`Type ${DELETE_WORD} to confirm`} error={error}>
          <input id="delete-word" className="cj-field" autoComplete="off" autoCapitalize="characters" value={word} onChange={(e) => setWord(e.target.value)} aria-describedby={error ? "delete-word-note" : undefined} />
        </Field>
      </ConfirmDialog>
    </>
  )
}
