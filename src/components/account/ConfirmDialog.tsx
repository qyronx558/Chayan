"use client"

import { useState, type ReactNode } from "react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ACCOUNT_DIALOG, Spinner } from "@/components/account/ui"

/** Asks before something that cannot be taken back. Closes when `onConfirm` resolves to true. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  text,
  confirmLabel,
  disabled,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  text: string
  confirmLabel: string
  disabled?: boolean
  onConfirm: () => Promise<boolean>
  children?: ReactNode
}) {
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    try {
      if (await onConfirm()) onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className={ACCOUNT_DIALOG}>
        <DialogTitle className="cj-h3 !text-lg pr-8">{title}</DialogTitle>
        <DialogDescription className="mt-1.5 text-muted-foreground">{text}</DialogDescription>
        {children && <div className="mt-5">{children}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="cj-btn cj-btn-outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="button" className="cj-btn cj-btn-primary disabled:opacity-50" disabled={busy || disabled} onClick={confirm}>
            {busy && <Spinner />}
            {confirmLabel}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
