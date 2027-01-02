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
import { TopicFormDialog } from "./TopicFormDialog"
import type { TopicRow } from "./types"

const TOPICS_KEY = ["admin-blog-topics"]
const LOOKUP_KEY = ["list-lookup"]

function useTopics(enabled: boolean) {
  return useQuery({ queryKey: TOPICS_KEY, queryFn: () => fetcher<{ data: TopicRow[] }>("/api/blog-categories"), enabled })
}

export default function AdminBlogTopics() {
  const { data: session, status } = useSession()
  const canManage = isSuperAdmin(session?.user?.role)
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useTopics(canManage)
  const [editing, setEditing] = useState<TopicRow | "new" | null>(null)
  const [deleting, setDeleting] = useState<TopicRow | null>(null)

  const refresh = () => Promise.all([TOPICS_KEY, LOOKUP_KEY].map((queryKey) => queryClient.invalidateQueries({ queryKey })))

  const remove = useMutation({
    mutationFn: (topic: TopicRow) => api.delete(`/api/blog-categories/${topic.id}`),
    onSuccess: async () => {
      await refresh()
      setDeleting(null)
      toast("Topic deleted", "success")
    },
    onError: (error: Error) => toast(error.message, "destructive"),
  })

  if (status === "loading" || (canManage && isLoading)) return <Skeleton className="h-96" />
  if (!canManage) return <p>Only super admins can manage blog topics.</p>
  const topics = data?.data ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Blog topics</h1>
          <p className="text-sm text-muted-foreground">A subtopic shows in the menus once it has 3 published posts.</p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus className="mr-1 h-4 w-4" /> Add topic
        </Button>
      </div>

      {isError && (
        <p role="alert">
          The topics could not be loaded. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
        </p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Topic</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Posts</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topics.map((topic) => (
                <TableRow key={topic.id}>
                  <TableCell className={topic.parentId ? "pl-10" : "font-semibold"}>{topic.name}</TableCell>
                  <TableCell className="max-w-sm text-muted-foreground">{topic.description}</TableCell>
                  <TableCell className="text-right tabular-nums">{topic._count.posts}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${topic.path}`} onClick={() => setEditing(topic)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${topic.path}`} onClick={() => setDeleting(topic)}>
                        <Trash2 className="h-4 w-4 text-brick" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {editing && <TopicFormDialog topic={editing === "new" ? null : editing} topics={topics} onClose={() => setEditing(null)} onSaved={refresh} />}

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>You can only delete a topic that has no posts and no subtopics. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep topic
            </Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting)}>
              Delete topic
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
