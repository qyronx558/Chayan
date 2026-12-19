"use client"

import type { ReactNode } from "react"
import { Notice } from "@/components/admin/seo/autopilot/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { LIST_SPACING } from "@/lib/ads/inline"
import type { ListFrequency } from "@/lib/ads/settings"
import type { PanelProps } from "./AdsManager"

const FREQUENCY_LABEL: Record<ListFrequency, string> = { fewer: "Fewer", normal: "Normal", more: "More" }

export function GeneralPanel({ draft, onChange }: PanelProps) {
  const { first, every } = LIST_SPACING[draft.listFrequency]
  return (
    <section aria-label="General" className="divide-y divide-rule border border-rule bg-background">
      <Setting label="Show Adsterra ads" hint="Turns every Adsterra ad on the site on or off. Google AdSense is not affected.">
        <Switch checked={draft.enabled} onCheckedChange={(enabled) => onChange({ enabled })} aria-label="Show Adsterra ads" />
      </Setting>

      <Setting label="Ads between list items" hint={`First ad after ${first} items, then every ${every} items, up to 4 per list.`}>
        <Select value={draft.listFrequency} onValueChange={(value) => onChange({ listFrequency: value as ListFrequency })}>
          <SelectTrigger className="h-11 w-40" aria-label="Ads between list items">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(FREQUENCY_LABEL).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Setting>

      <div>
        <Setting label="Floating Social Bar" hint="A pop-up style ad that sits on top of the page, on every page that allows ads.">
          <Switch checked={draft.socialBar} onCheckedChange={(socialBar) => onChange({ socialBar })} aria-label="Floating Social Bar" />
        </Setting>
        {draft.socialBar && (
          <div className="px-4 pb-5 sm:px-5">
            <Notice tone="warn">This ad can cover buttons on phones and may hurt a pending AdSense review. Check the site on a phone after you save.</Notice>
          </div>
        )}
      </div>
    </section>
  )
}

function Setting({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 p-4 sm:p-5">
      <div className="min-w-0">
        <h3 className="font-semibold text-foreground">{label}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
