"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { Button } from "@/components/admin/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { slugify } from "@/lib/utils"
import { blogTopicSchema, type BlogTopicInput } from "@/lib/validations"
import type { TopicRow } from "./types"

const NO_PARENT = "none"

interface TopicFormDialogProps {
  /** Null adds a new topic. */
  topic: TopicRow | null
  topics: TopicRow[]
  onClose: () => void
  onSaved: () => Promise<unknown>
}

function valuesOf(topic: TopicRow | null): BlogTopicInput {
  return { name: topic?.name ?? "", slug: topic?.slug ?? "", description: topic?.description ?? null, parentId: topic?.parentId ?? null }
}

export function TopicFormDialog({ topic, topics, onClose, onSaved }: TopicFormDialogProps) {
  const form = useForm<BlogTopicInput>({ resolver: zodResolver(blogTopicSchema) as never, defaultValues: valuesOf(topic) })
  const mainTopics = topics.filter(({ id, parentId }) => !parentId && id !== topic?.id)
  const mustStayMain = (topic?._count.children ?? 0) > 0

  const save = useMutation({
    mutationFn: (input: BlogTopicInput) => (topic ? api.put(`/api/blog-categories/${topic.id}`, input) : api.post("/api/blog-categories", input)),
    onSuccess: async () => {
      await onSaved()
      toast(topic ? "Topic saved" : "Topic added", "success")
      onClose()
    },
    onError: (error: Error) => toast(error.message, "destructive"),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{topic ? `Edit ${topic.name}` : "Add topic"}</DialogTitle>
          <DialogDescription>{topic ? "The address of a topic stays the same, because links already use it." : "The address is made from the name."}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((input) => save.mutate(input))} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      onChange={(event) => {
                        field.onChange(event)
                        if (!topic) form.setValue("slug", slugify(event.target.value))
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="slug"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Address</FormLabel>
                  <FormControl>
                    <Input {...field} disabled={topic !== null} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="parentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Main topic</FormLabel>
                  <Select value={field.value ?? NO_PARENT} disabled={mustStayMain} onValueChange={(value) => field.onChange(value === NO_PARENT ? null : value)}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NO_PARENT}>None, this is a main topic</SelectItem>
                      {mainTopics.map(({ id, name }) => (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value ?? ""} onChange={(event) => field.onChange(event.target.value || null)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {topic ? "Save topic" : "Add topic"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
