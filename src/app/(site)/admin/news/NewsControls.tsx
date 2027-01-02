"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/admin/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toast"
import { api } from "@/lib/api"
import type { NewsSettings } from "@/lib/news/settings"

export function NewsControls({ settings, publishedToday }: { settings: NewsSettings; publishedToday: number }) {
  const queryClient = useQueryClient()
  const [maxPerDay, setMaxPerDay] = useState(String(settings.maxPerDay))
  const save = useMutation({
    mutationFn: (next: NewsSettings) => api.put("/api/admin/news", next),
    onSuccess: async (_, next) => {
      await queryClient.invalidateQueries({ queryKey: ["admin-news"] })
      if (next.enabled !== settings.enabled) toast(next.enabled ? "News started" : "News stopped", "success")
      else toast("Limit saved", "success")
    },
    onError: (error: Error) => toast(error.message, "destructive"),
  })

  return (
    <Card>
      <CardContent className="grid gap-6 p-4 sm:grid-cols-2 sm:p-6">
        <div className="space-y-3">
          <h2 className="text-lg font-bold">{settings.enabled ? "News is on" : "News is off"}</h2>
          <p className="text-sm text-muted-foreground">
            {settings.enabled ? `${publishedToday} of ${settings.maxPerDay} stories published today. Stories go live without your approval.` : "Nothing is published. Read the drafts of a dry run before you start news."}
          </p>
          <Button variant={settings.enabled ? "destructive" : "default"} disabled={save.isPending} onClick={() => save.mutate({ ...settings, enabled: !settings.enabled })}>
            {settings.enabled ? "Stop news" : "Start news"}
          </Button>
        </div>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate({ ...settings, maxPerDay: Number(maxPerDay) })
          }}
        >
          <Label htmlFor="max-per-day">New stories a day, at most</Label>
          <Input id="max-per-day" type="number" inputMode="numeric" min={1} max={20} required value={maxPerDay} onChange={(event) => setMaxPerDay(event.target.value)} className="max-w-32" />
          <Button type="submit" variant="outline" disabled={save.isPending || Number(maxPerDay) === settings.maxPerDay}>
            Save limit
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
