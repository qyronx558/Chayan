import Link from "next/link"
import { TOOL_ICONS, TOOL_TINTS } from "@/components/tools/tool-icons"
import { DOWRY_PAGE, TOOL_GROUPS, toolsInGroup, type ALL_TOOL_PAGES } from "@/lib/tools/catalog"

type Tool = Pick<(typeof ALL_TOOL_PAGES)[number], "slug" | "title" | "description">

function ToolCard({ slug, title, description }: Tool) {
  const Icon = TOOL_ICONS[slug]
  return (
    <Link href={`/tools/${slug}`} data-tint={TOOL_TINTS[slug]} className="cj-card cj-card-link block h-full p-5">
      <span className="flex items-center gap-3">
        <span className="cj-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <span className="text-lg font-bold leading-snug text-foreground">{title}</span>
      </span>
      <span className="mt-3 block text-[0.9375rem] leading-relaxed text-muted-foreground">{description}</span>
    </Link>
  )
}

/** Every tool, in the same groups as the header menu. */
export function ToolGroups() {
  return (
    <div className="grid gap-x-8 gap-y-9 lg:grid-cols-2">
      {TOOL_GROUPS.map((group) => (
        <section key={group} aria-label={group}>
          <h2 className="cj-h3 mb-3 text-lg">{group}</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {toolsInGroup(group).map((tool) => (
              <li key={tool.slug} className="min-w-0">
                <ToolCard {...tool} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section aria-label="Know the law" className="lg:col-span-2">
        <h2 className="cj-h3 mb-3 text-lg">Know the law</h2>
        <ToolCard {...DOWRY_PAGE} />
      </section>
    </div>
  )
}
