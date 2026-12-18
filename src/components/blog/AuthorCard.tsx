import { CompanyLogo } from "@/components/private/CompanyLogo"

/** Who wrote the article. */
export function AuthorCard({ name, bio }: { name: string; bio?: string }) {
  return (
    <div className="mt-8 flex items-start gap-4 rounded-[14px] bg-[var(--cj-surface-2)] p-5">
      <CompanyLogo name={name} className="!rounded-full" />
      <div className="min-w-0">
        <p className="font-semibold text-foreground">{name}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{bio || "Writes practical guides on careers, skills and money for ChayanJobs."}</p>
      </div>
    </div>
  )
}
