import { CommunityLinks } from "@/components/shared/CommunityLinks"
import { ShareRow } from "@/components/shared/ShareRow"

/** Share and community links for the side rail. Both are shared with other pages; they are fitted to this design here. */
export function ShareCard({ title }: { title: string }) {
  return (
    <div className="cj-card px-5 py-3">
      <div className="[&_:is(a,button)]:h-11 [&_:is(a,button)]:w-11 [&_:is(a,button)]:rounded-full [&_:is(a,button)]:border-0">
        <ShareRow title={title} />
      </div>
      <CommunityLinks variant="rail" className="mt-1 !border-0 !border-t !border-[var(--cj-border)] !rounded-none !px-0" />
    </div>
  )
}
