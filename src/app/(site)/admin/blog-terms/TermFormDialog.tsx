"use client"

import { useState, type FormEvent } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Button } from "@/components/admin/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { api, fetcher } from "@/lib/api"
import { blogTermSchema, type BlogTermInput } from "@/lib/validations"
import type { TermRow } from "./types"

interface TermFormDialogProps {
  /** Null adds a new term. */
  term: TermRow | null
  onClose: () => void
  onSaved: () => Promise<unknown>
}

interface TopicOption {
  id: string
  path: string
}

/** Accepts a pasted link as well as the address on its own. */
const slugOf = (address: string) => address.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop() || null

function readForm(form: FormData): unknown {
  const text = (name: string) => String(form.get(name) ?? "")
  return {
    term: text("term"),
    aliases: text("aliases").split(",").map((alias) => alias.trim()).filter(Boolean),
    meaning: text("meaning"),
    articleSlug: slugOf(text("article")),
    topicId: text("topicId") || null,
  }
}

export function TermFormDialog({ term, onClose, onSaved }: TermFormDialogProps) {
  const [problem, setProblem] = useState<string | null>(null)
  const topics = useQuery({ queryKey: ["admin-blog-topics"], queryFn: () => fetcher<{ data: TopicOption[] }>("/api/blog-categories") })

  const save = useMutation({
    mutationFn: (input: BlogTermInput) => (term ? api.put(`/api/blog-terms/${term.id}`, input) : api.post("/api/blog-terms", input)),
    onSuccess: async () => {
      await onSaved()
      toast(term ? "Link saved" : "Link added", "success")
      onClose()
    },
    onError: (error: Error) => setProblem(error.message),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const input = blogTermSchema.safeParse(readForm(new FormData(event.currentTarget)))
    setProblem(input.success ? null : input.error.issues[0].message)
    if (input.success) save.mutate(input.data)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{term ? `Edit ${term.term}` : "Add link"}</DialogTitle>
          <DialogDescription>Articles link their first mention of the term.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="term">Term</Label>
            <Input id="term" name="term" defaultValue={term?.term} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="aliases">Other spellings</Label>
            <Input id="aliases" name="aliases" defaultValue={term?.aliases.join(", ")} placeholder="Separate them with commas" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meaning">Meaning</Label>
            <Textarea id="meaning" name="meaning" defaultValue={term?.meaning} required maxLength={200} rows={3} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="article">Address of the article that explains it</Label>
            <Input id="article" name="article" defaultValue={term?.articleSlug ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="topicId">Topic, used while there is no article</Label>
            <select key={topics.data ? "loaded" : "loading"} id="topicId" name="topicId" defaultValue={term?.topicId ?? ""} className="h-11 w-full border border-rule-strong bg-paper px-3">
              <option value="">None</option>
              {topics.data?.data.map(({ id, path }) => (
                <option key={id} value={id}>
                  {path}
                </option>
              ))}
            </select>
          </div>
          {problem && (
            <p role="alert" className="text-sm text-brick">
              {problem}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {term ? "Save link" : "Add link"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
