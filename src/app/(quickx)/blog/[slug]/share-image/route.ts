import { loadArticle } from "@/lib/quickx/stories"
import { shareImage } from "@/lib/quickx/share-image"

export const revalidate = 86400

export function generateStaticParams(): { slug: string }[] {
  return []
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const article = await loadArticle((await params).slug)
  if (!article) return new Response("No such article", { status: 404 })
  return shareImage({ title: article.title, topic: article.category?.name })
}
