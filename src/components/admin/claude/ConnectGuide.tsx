"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/admin/button"
import { Section } from "@/components/admin/seo/autopilot/ui"
import { toast } from "@/components/ui/toast"

const COPIED_MS = 2000

export function ConnectGuide({ address }: { address: string }) {
  return (
    <Section title="Connect Claude" description="Do this once in a browser. It then works in the Claude web, desktop and mobile apps you use with the same Claude account.">
      <ol className="list-decimal space-y-4 pl-5 text-[15px] leading-relaxed text-foreground marker:font-bold">
        <li>
          Copy this address.
          <CopyableAddress address={address} />
        </li>
        <li>
          Open{" "}
          <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4 hover:text-brick">
            connectors in Claude
          </a>
          , choose Add custom connector and paste the address.
        </li>
        <li>Choose Connect, sign in here and enter your authenticator code.</li>
        <li>In a chat, ask “What needs review on ChayanJobs today?”</li>
      </ol>
      <p className="mt-5 text-[14.5px] leading-relaxed text-muted-foreground">
        Claude asks before it changes something. Keep it that way: don&apos;t choose “Always allow” for changing or deleting content.
      </p>
    </Section>
  )
}

function CopyableAddress({ address }: { address: string }) {
  const [isCopied, setIsCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(address)
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), COPIED_MS)
    } catch {
      toast("Could not copy. Select the address and copy it yourself.", "destructive")
    }
  }

  return (
    <span className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
      <code className="min-w-0 break-all border border-rule-2 bg-paper-2/70 px-3 py-2 text-[14px]">{address}</code>
      <Button size="sm" variant="outline" onClick={copy} className="self-start">
        {isCopied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{isCopied ? "Copied" : "Copy address"}</span>
      </Button>
    </span>
  )
}
