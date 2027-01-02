"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useSession } from "next-auth/react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/admin/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { api, fetcher } from "@/lib/api"
import { isSuperAdmin } from "@/lib/roles"
import { TermFormDialog } from "./TermFormDialog"
import type { TermRow } from "./types"

const TERMS_KEY = ["admin-blog-terms"]

function targetName({ articleTitle, topic }: TermRow): string {
  if (articleTitle) return articleTitle
  if (!topic) return "Nothing yet, so it is not linked"
  return topic.parent ? `${topic.parent.name} / ${topic.name}` : topic.name
}

export default function AdminBlogTerms() {
  const { data: session, status } = useSession()
  const canManage = isSuperAdmin(session?.user?.role)
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: TERMS_KEY, queryFn: () => fetcher<{ data: TermRow[] }>("/api/blog-terms"), enabled: canManage })
  const [editing, setEditing] = useState<TermRow | "new" | null>(null)
  const [deleting, setDeleting] = useState<TermRow | null>(null)
  const refresh = () => queryClient.invalidateQueries({ queryKey: TERMS_KEY })

  const remove = useMutation({
    mutationFn: (term: TermRow) => api.delete(`/api/blog-terms/${term.id}`),
    onSuccess: async () => {
      await refresh()
      setDeleting(null)
      toast("Link deleted", "success")
    },
    onError: (error: Error) => toast(error.message, "destructive"),
  })

  if (status === "loading" || (canManage && isLoading)) return <Skeleton className="h-96" />
  if (!canManage) return <p>Only super admins can manage blog links.</p>
  const terms = data?.data ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Blog links</h1>
          <p className="text-sm text-muted-foreground">Articles link the first mention of these terms, up to 8 links in each article.</p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus className="mr-1 h-4 w-4" /> Add link
        </Button>
      </div>

      {isError && (
        <p role="alert">
          The links could not be loaded. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
        </p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Term</TableHead>
                <TableHead>Meaning</TableHead>
                <TableHead>Leads to</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {terms.map((term) => (
                <TableRow key={term.id}>
                  <TableCell>
                    <p className="font-semibold">{term.term}</p>
                    <p className="text-sm text-muted-foreground">{term.aliases.join(", ")}</p>
                  </TableCell>
                  <TableCell className="max-w-sm text-muted-foreground">{term.meaning}</TableCell>
                  <TableCell className="max-w-xs">{targetName(term)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${term.term}`} onClick={() => setEditing(term)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${term.term}`} onClick={() => setDeleting(term)}>
                        <Trash2 className="h-4 w-4 text-brick" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {terms.length === 0 && !isError && (
                <TableRow>
                  <TableCell colSpan={4}>No links yet. Add a term that your articles use often.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {editing && <TermFormDialog term={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete the link for {deleting?.term}?</DialogTitle>
            <DialogDescription>Articles stop linking this term. Their text stays the same.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep link
            </Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting)}>
              Delete link
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
