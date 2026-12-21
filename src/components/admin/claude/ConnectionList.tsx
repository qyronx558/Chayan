"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/admin/button"
import { AP_PORTAL, Empty, Section } from "@/components/admin/seo/autopilot/ui"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { api } from "@/lib/api"
import type { ClaudeConnection } from "./types"

const formatTime = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
const formatDay = (value: string) => new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" })

export function ConnectionList({ connections, queryKey }: { connections: ClaudeConnection[]; queryKey: string[] }) {
  const queryClient = useQueryClient()
  const [ending, setEnding] = useState<ClaudeConnection | null>(null)
  const disconnect = useMutation({
    mutationFn: (id: string) => api.delete(`/api/admin/claude?id=${encodeURIComponent(id)}`),
    onSuccess: () => {
      toast("Claude is disconnected", "success")
      setEnding(null)
    },
    onError: (error) => toast(error.message, "destructive"),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })

  return (
    <Section title="Your connections" description="Each one can manage content as you. Changing your password or turning off two-factor sign-in ends them all.">
      {connections.length === 0 ? (
        <Empty title="Claude is not connected">Follow the steps above to connect it.</Empty>
      ) : (
        <ul className="divide-y divide-rule-2 border-y border-rule-2">
          {connections.map((connection) => (
            <li key={connection.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-foreground">{connection.clientName}</p>
                <p className="mt-0.5 text-[14px] leading-relaxed text-muted-foreground">
                  {connection.lastUsedAt ? `Last used ${formatTime(connection.lastUsedAt)}` : "Not used yet"} · Connected {formatDay(connection.createdAt)} · Ends{" "}
                  {formatDay(connection.expiresAt)}
                </p>
              </div>
              <Button size="sm" variant="outline" className="self-start sm:self-auto" onClick={() => setEnding(connection)}>
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}
      <DisconnectDialog connection={ending} isBusy={disconnect.isPending} onCancel={() => setEnding(null)} onConfirm={(id) => disconnect.mutate(id)} />
    </Section>
  )
}

interface DisconnectDialogProps {
  connection: ClaudeConnection | null
  isBusy: boolean
  onCancel: () => void
  onConfirm: (id: string) => void
}

function DisconnectDialog({ connection, isBusy, onCancel, onConfirm }: DisconnectDialogProps) {
  return (
    <Dialog open={connection !== null} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <DialogContent className={`${AP_PORTAL} max-w-md`}>
        <DialogHeader>
          <DialogTitle className="font-display text-[21px] font-bold">Disconnect {connection?.clientName}?</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed">It loses access to the site at once. You can connect it again later.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            Keep connected
          </Button>
          <Button variant="destructive" disabled={isBusy} onClick={() => connection && onConfirm(connection.id)}>
            {isBusy ? "Disconnecting…" : "Disconnect"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
