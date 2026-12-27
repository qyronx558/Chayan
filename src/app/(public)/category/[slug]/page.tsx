import "@/app/landing.css"
import { cache } from "react"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { CategoryClient } from "./category-client"
import { ListingPage } from "@/components/listing/ListingPage"

const getCategory = cache((slug: string) =>
  prisma.category.findUnique({
    where: { slug },
    include: { _count: { select: { job: { where: { moderation: "APPROVED" } } } } },
  })
)

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const category = await getCategory(slug)
  if (!category) return { title: "Category Not Found" }
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://chayanjobs.com"
  return {
    title: `${category.name} Jobs`,
    description: `Browse latest ${category.name} government jobs. Find current openings, notifications, and application details for ${category.name} positions.`,
    alternates: { canonical: `${baseUrl}/category/${category.slug}` },
    // Nothing to show in search until the first job arrives; then this goes away by itself.
    ...(category._count.job === 0 ? { robots: { index: false, follow: true } } : {}),
    twitter: { card: "summary_large_image", title: `${category.name} Jobs | ChayanJobs`, description: `Browse latest ${category.name} government jobs across India.` },
  }
}

export const revalidate = 604800

export function generateStaticParams(): Record<string, string>[] {
  return []
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const category = await getCategory(slug)
  if (!category) notFound()

  const heading = `${category.name} jobs`
  return (
    <ListingPage kind="jobs" heading={heading} intro={category.description ?? undefined} filters={{ categoryId: category.id }}>
      <CategoryClient category={{ id: category.id, name: category.name, slug: category.slug }} />
    </ListingPage>
  )
}
