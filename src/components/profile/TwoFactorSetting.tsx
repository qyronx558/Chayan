"use client"

import { useState } from "react"
import { Check, Copy, LifeBuoy, Smartphone } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ACCOUNT_DIALOG, AccountRow, Spinner } from "@/components/account/ui"

/** Changes that need a code first, with what to say about each. */
const CONFIRM = {
  disable: { title: "Turn off two-step verification?", text: "After this, your account is easier to break into.", button: "Turn off" },
  phone: { title: "Move to a new phone", text: "First confirm it is you. Your current app works until the new one is set up.", button: "Continue" },
  codes: { title: "Get new backup codes", text: "Your old backup codes stop working.", button: "Get codes" },
} as const

type Confirm = keyof typeof CONFIRM
type Step = "closed" | "scan" | "codes-shown" | Confirm

interface Setup {
  secret: string
  otpauthUrl: string
  /** Present when an existing setup moves to a new phone. */
  setupToken?: string
}

interface TwoFactorReply extends Partial<Setup> {
  backupCodes?: string[]
}

const LOW_ON_CODES = 3

async function twoFactorRequest(body: Record<string, string | undefined>): Promise<TwoFactorReply> {
  const res = await fetch("/api/users/me/two-factor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const json = await res.json()
  if (!res.ok) throw new Error(json.error || "Something went wrong. Please try again.")
  return json.data ?? {}
}

async function qrImage(url: string): Promise<string> {
  const QRCode = await import("qrcode")
  const toDataURL = QRCode.toDataURL ?? QRCode.default?.toDataURL
  return toDataURL(url, { width: 400, margin: 1, color: { dark: "#000000", light: "#ffffff" } })
}

function downloadCodes(codes: string[]) {
  const url = URL.createObjectURL(new Blob([["ChayanJobs backup codes. Each one works once.", "", ...codes].join("\n")], { type: "text/plain" }))
  const link = document.createElement("a")
  link.href = url
  link.download = "chayanjobs-backup-codes.txt"
  link.click()
  URL.revokeObjectURL(url)
}

function backupText(left: number | null): string {
  if (left === null) return "For signing in without your phone."
  if (left === 0) return "None left. Get new ones, or losing your phone locks you out."
  return `${left} left. Each one signs you in once without your phone.`
}

/** Two-step verification: setup, backup codes, moving to a new phone, and turning it off. */
export function TwoFactorSetting({ enabled, backupCodesLeft, admin, onChanged }: { enabled: boolean; backupCodesLeft: number | null; admin: boolean; onChanged: () => void }) {
  const [step, setStep] = useState<Step>("closed")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [setup, setSetup] = useState<Setup | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])

  function go(next: Step) {
    setStep(next)
    setCode("")
    setError("")
  }

  function close() {
    go("closed")
    setSetup(null)
    setQr(null)
    setBackupCodes([])
  }

  function showScan(reply: TwoFactorReply) {
    if (!reply.secret || !reply.otpauthUrl) throw new Error("The setup did not start. Please try again.")
    setSetup({ secret: reply.secret, otpauthUrl: reply.otpauthUrl, setupToken: reply.setupToken })
    setQr(null)
    go("scan")
    // The key below the picture still works when it cannot be drawn.
    qrImage(reply.otpauthUrl).then(setQr, () => undefined)
  }

  function showCodes(reply: TwoFactorReply) {
    onChanged()
    setBackupCodes(reply.backupCodes ?? [])
    go("codes-shown")
  }

  async function run(action: () => Promise<void>, onError: (message: string) => void) {
    setBusy(true)
    setError("")
    try {
      await action()
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const start = () => run(async () => showScan(await twoFactorRequest({ action: "setup" })), (message) => toast(message, "destructive"))

  const submit = () =>
    run(async () => {
      switch (step) {
        case "scan":
          showCodes(await twoFactorRequest({ action: "verify", token: code, setupToken: setup?.setupToken }))
          toast("Two-step verification is on", "success")
          break
        case "codes":
          showCodes(await twoFactorRequest({ action: "backup-codes", token: code }))
          break
        case "phone":
          showScan(await twoFactorRequest({ action: "setup", token: code }))
          break
        case "disable":
          await twoFactorRequest({ action: "disable", token: code })
          onChanged()
          close()
          toast("Two-step verification is off", "success")
      }
    }, setError)

  const confirm = step in CONFIRM ? CONFIRM[step as Confirm] : null

  return (
    <>
      <AccountRow
        icon={Smartphone}
        title="Two-step verification"
        text={enabled ? (admin ? "Required for admin accounts." : "We ask for a code from your app when you sign in.") : admin ? "Required for admin accounts. Set it up now." : "Ask for a code from your phone when you sign in."}
      >
        {enabled ? (
          <>
            <span className="cj-badge cj-badge-good">On</span>
            <button type="button" className="cj-btn cj-btn-outline" onClick={() => go("phone")}>
              Change phone
            </button>
            {!admin && (
              <button type="button" className="cj-btn cj-btn-outline" onClick={() => go("disable")}>
                Turn off
              </button>
            )}
          </>
        ) : (
          <button type="button" className="cj-btn cj-btn-primary" disabled={busy} onClick={start}>
            {busy && <Spinner />}
            Turn on
          </button>
        )}
      </AccountRow>

      {enabled && (
        <AccountRow icon={LifeBuoy} title="Backup codes" text={backupText(backupCodesLeft)}>
          <button type="button" className={`cj-btn ${backupCodesLeft !== null && backupCodesLeft < LOW_ON_CODES ? "cj-btn-primary" : "cj-btn-outline"}`} onClick={() => go("codes")}>
            Get new codes
          </button>
        </AccountRow>
      )}

      <Dialog open={step !== "closed"} onOpenChange={(next) => !next && !busy && close()}>
        <DialogContent
          className={ACCOUNT_DIALOG}
          // These codes are shown once: a stray click beside the box must not lose them.
          onInteractOutside={(e) => step === "codes-shown" && e.preventDefault()}
        >
          {step === "scan" && setup && (
            <>
              <DialogTitle className="cj-h3 !text-lg pr-8">{setup.setupToken ? "Set up your new phone" : "Turn on two-step verification"}</DialogTitle>
              <DialogDescription className="mt-1 text-sm text-muted-foreground">Scan this with Google Authenticator, Authy or a similar app.</DialogDescription>
              <div className="mx-auto mt-4 flex h-48 w-48 items-center justify-center rounded-[14px] border bg-white p-2 text-black">
                {/* eslint-disable-next-line @next/next/no-img-element -- drawn on this device */}
                {qr ? <img src={qr} alt="QR code for your authenticator app" className="h-full w-full" /> : <Spinner />}
              </div>
              <p className="mt-4 text-sm text-muted-foreground">Cannot scan? Type this key into the app.</p>
              <CopyKey value={setup.secret} />
              <CodeForm key="scan" appOnly value={code} onChange={setCode} error={error} busy={busy} submitLabel="Turn on" onSubmit={submit} onCancel={close} />
            </>
          )}

          {step === "codes-shown" && (
            <>
              <DialogTitle className="cj-h3 !text-lg pr-8">Save your backup codes</DialogTitle>
              <DialogDescription className="mt-1 text-sm text-muted-foreground">Each one signs you in once if you lose your phone. They are not shown again.</DialogDescription>
              <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 rounded-[14px] bg-[var(--cj-surface-2)] p-4 text-center">
                {backupCodes.map((c) => (
                  <li key={c}>
                    <code className="whitespace-nowrap text-[0.8125rem] font-semibold text-foreground sm:text-sm">{c}</code>
                  </li>
                ))}
              </ul>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button type="button" className="cj-btn cj-btn-outline" onClick={() => downloadCodes(backupCodes)}>
                  Download
                </button>
                <button type="button" className="cj-btn cj-btn-primary" onClick={close}>
                  I saved them
                </button>
              </div>
            </>
          )}

          {confirm && (
            <>
              <DialogTitle className="cj-h3 !text-lg pr-8">{confirm.title}</DialogTitle>
              <DialogDescription className="mt-1 text-sm text-muted-foreground">{confirm.text}</DialogDescription>
              <CodeForm key={step} value={code} onChange={setCode} error={error} busy={busy} submitLabel={confirm.button} onSubmit={submit} onCancel={close} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function CopyKey({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(value).then(
      () => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      },
      () => toast("The key was not copied. Select it and copy it by hand.", "destructive")
    )
  }

  return (
    <div className="mt-1.5 flex items-center gap-2 rounded-[12px] bg-[var(--cj-surface-2)] py-1 pl-4 pr-1">
      <code className="min-w-0 flex-1 break-all text-sm font-semibold text-foreground">{value}</code>
      <button type="button" onClick={copy} aria-label={copied ? "Key copied" : "Copy key"} className="cj-icon-btn">
        {copied ? <Check className="h-4 w-4 text-ap-good" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  )
}

interface CodeFormProps {
  value: string
  onChange: (v: string) => void
  error: string
  busy: boolean
  submitLabel: string
  onSubmit: () => void
  onCancel: () => void
  /** A new app has to prove itself, so a backup code will not do. */
  appOnly?: boolean
}

function CodeForm({ value, onChange, error, busy, submitLabel, onSubmit, onCancel, appOnly }: CodeFormProps) {
  const [backup, setBackup] = useState(false)
  const ready = value.replace(/-/g, "").length === (backup ? 12 : 6)
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready && !busy) onSubmit()
      }}
    >
      <label htmlFor="two-step-code" className="mb-1.5 block text-sm font-semibold text-foreground">
        {backup ? "Backup code" : "6-digit code from the app"}
      </label>
      <input
        id="two-step-code"
        className="cj-field text-center !text-lg font-semibold tabular-nums"
        inputMode={backup ? "text" : "numeric"}
        autoComplete={backup ? "off" : "one-time-code"}
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={backup ? "XXXX-XXXX-XXXX" : "000000"}
        maxLength={backup ? 14 : 6}
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? "two-step-error" : undefined}
        onChange={(e) => onChange(backup ? e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") : e.target.value.replace(/\D/g, ""))}
      />
      {error && (
        <p id="two-step-error" role="alert" className="mt-2 text-sm font-medium text-brick">
          {error}
        </p>
      )}
      {!appOnly && (
        <button
          type="button"
          className="cj-link mt-1 min-h-11"
          onClick={() => {
            setBackup((v) => !v)
            onChange("")
          }}
        >
          {backup ? "Use the app instead" : "Use a backup code instead"}
        </button>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="cj-btn cj-btn-primary disabled:opacity-50" disabled={busy || !ready}>
          {busy && <Spinner />}
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
