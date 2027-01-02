import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { UserFacingError } from "@/lib/user-facing-error"
import type { BlogTermInput } from "@/lib/validations"

const WITH_TARGET = {
  post: { select: { slug: true, title: true } },
  topic: { select: { name: true, parent: { select: { name: true } } } },
} as const satisfies Prisma.BlogTermInclude

function toRecord({ post, ...term }: Prisma.BlogTermGetPayload<{ include: typeof WITH_TARGET }>) {
  return { ...term, articleSlug: post?.slug ?? null, articleTitle: post?.title ?? null }
}

export async function listTerms() {
  const terms = await prisma.blogTerm.findMany({ orderBy: { term: "asc" }, include: WITH_TARGET })
  return terms.map(toRecord)
}

export async function findTerm(id: string) {
  const term = await prisma.blogTerm.findUnique({ where: { id }, include: WITH_TARGET })
  return term && toRecord(term)
}

async function toRow({ articleSlug, topicId, ...fields }: BlogTermInput) {
  const post = articleSlug ? await prisma.blogPost.findUnique({ where: { slug: articleSlug }, select: { id: true } }) : null
  if (articleSlug && !post) throw new UserFacingError(`There is no article with the address "${articleSlug}"`, 400)
  return { ...fields, postId: post?.id ?? null, topicId: topicId ?? null }
}

export async function createTerm(input: BlogTermInput) {
  return prisma.blogTerm.create({ data: await toRow(input) })
}

export async function updateTerm(id: string, input: BlogTermInput) {
  return prisma.blogTerm.update({ where: { id }, data: await toRow(input) })
}

export async function deleteTerm(id: string) {
  await prisma.blogTerm.delete({ where: { id } })
}
