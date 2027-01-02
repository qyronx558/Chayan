import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { NewsRow } from "@/lib/news/store"
import { articleUrl, quickxLinkProps } from "@/lib/quickx/brand"
import { formatDate } from "@/lib/utils"

function StoryTitle({ title, slug, isLive }: NewsRow) {
  if (!isLive) return <>{title} (taken down)</>
  const href = articleUrl(slug)
  return (
    <Link href={href} {...quickxLinkProps(href)} className="underline">
      {title}
    </Link>
  )
}

export function NewsList({ stories }: { stories: NewsRow[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">Latest stories</h2>
      <p className="text-sm text-muted-foreground">
        To change a story or take it down, open it in <Link href="/admin/blog" className="underline">Blog posts</Link>.
      </p>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Story</TableHead>
                <TableHead>Sources</TableHead>
                <TableHead>Published</TableHead>
                <TableHead className="text-right">Updates</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stories.map((story) => (
                <TableRow key={story.id}>
                  <TableCell className="min-w-56">
                    <StoryTitle {...story} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{story.sources.map(({ name }) => name).join(", ")}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(story.createdAt, "d MMM, h:mm a")}</TableCell>
                  <TableCell className="text-right">{story.updates}</TableCell>
                </TableRow>
              ))}
              {stories.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4}>No news stories yet.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </section>
  )
}
