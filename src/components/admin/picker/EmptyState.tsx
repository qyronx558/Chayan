"use client";

import { SearchX, Plus } from "lucide-react";
import { Button } from "@/components/admin/button";

interface EmptyStateProps {
  query: string;
  singular: string;
  onCreate: () => void;
}

export function EmptyState({ query, singular, onCreate }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-paper-3 text-muted-foreground dark:bg-background/10 dark:text-muted-foreground">
        <SearchX className="h-6 w-6" />
      </span>
      <p className="mt-3 max-w-full truncate text-sm font-semibold text-foreground dark:text-paper">
        No {singular.toLowerCase()} found for &lsquo;{query}&rsquo;
      </p>
      <Button type="button" onClick={onCreate} className="mt-4 max-w-full">
        <Plus className="mr-2 h-4 w-4 shrink-0" />
        <span className="truncate">Create &lsquo;{query}&rsquo;</span>
      </Button>
    </div>
  );
}
