"use client"

import { useEffect, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { Button } from "@/components/admin/button"
import { Notice } from "@/components/admin/seo/autopilot/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { ADSTERRA_ENABLED } from "@/lib/ads/adsterra"
import { DEVICES, PAGE_TYPES } from "@/lib/ads/catalog"
import { nativeConflicts, type AdsSettings, type NativeConflict } from "@/lib/ads/settings"
import { api } from "@/lib/api"
import { GeneralPanel } from "./GeneralPanel"
import { PlacementsPanel } from "./PlacementsPanel"
import { UnitsPanel } from "./UnitsPanel"

export interface PanelProps {
  draft: AdsSettings
  onChange: (change: Partial<AdsSettings>) => void
}

function conflictText({ page, device, unit }: NativeConflict): string {
  const deviceLabel = DEVICES.find(({ id }) => id === device)!.label.toLowerCase()
  return `${PAGE_TYPES[page].label}, ${deviceLabel}: "${unit}" is used more than once.`
}

function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [active])
}

export function AdsManager({ initial }: { initial: AdsSettings }) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const hasChanges = JSON.stringify(draft) !== JSON.stringify(saved)
  const conflicts = nativeConflicts(draft)
  useLeaveWarning(hasChanges)

  const save = useMutation({
    mutationFn: () => api.put<{ settings: AdsSettings }>("/api/admin/ads", draft),
    onSuccess: ({ settings }) => {
      setSaved(settings)
      setDraft(settings)
      toast("Ad settings saved. The live site updates in about two minutes.", "success")
    },
    onError: (error: Error) => toast(error.message, "destructive"),
  })

  const panel: PanelProps = { draft, onChange: (change) => setDraft((current) => ({ ...current, ...change })) }

  return (
    <div className="space-y-5">
      {!ADSTERRA_ENABLED && (
        <Notice>Ads are switched off on this copy of the site, so you won&apos;t see them here. They show only on the live site.</Notice>
      )}
      {!draft.enabled && <Notice tone="warn">All Adsterra ads are turned off. Turn them on under General.</Notice>}

      <Tabs defaultValue="placements" className="space-y-5">
        <TabsList className="flex w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="placements">Placements</TabsTrigger>
          <TabsTrigger value="units">Your ads</TabsTrigger>
          <TabsTrigger value="general">General</TabsTrigger>
        </TabsList>
        <TabsContent value="placements"><PlacementsPanel {...panel} /></TabsContent>
        <TabsContent value="units"><UnitsPanel {...panel} /></TabsContent>
        <TabsContent value="general"><GeneralPanel {...panel} /></TabsContent>
      </Tabs>

      {conflicts.length > 0 && (
        <Notice tone="alert">
          <p className="font-semibold">A native ad can show only once per page. Choose another ad for one of these positions:</p>
          <ul className="mt-1 list-disc pl-5">
            {conflicts.slice(0, 5).map((conflict) => (
              <li key={`${conflict.page}-${conflict.device}-${conflict.unit}`}>{conflictText(conflict)}</li>
            ))}
          </ul>
        </Notice>
      )}

      {hasChanges && (
        <div role="region" aria-label="Unsaved changes" className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-2 border-foreground bg-background p-3 sm:px-5">
          <p className="text-sm font-semibold text-foreground">You have unsaved changes</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setDraft(saved)} disabled={save.isPending}>
              Discard
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || conflicts.length > 0}>
              {save.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
