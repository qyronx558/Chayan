import { prisma } from "@/lib/prisma"
import { UserFacingError } from "@/lib/user-facing-error"
import type { BlogTopicInput } from "@/lib/validations"

const PATH_SEPARATOR = " / "

/** Every topic, each main topic followed by its subtopics. */
export async function listTopics() {
  const topics = await prisma.blogCategory.findMany({
    orderBy: { name: "asc" },
    include: { parent: { select: { name: true } }, _count: { select: { posts: true, children: true } } },
  })
  return topics
    .map(({ parent, ...topic }) => ({ ...topic, path: parent ? `${parent.name}${PATH_SEPARATOR}${topic.name}` : topic.name }))
    .sort((a, b) => a.path.localeCompare(b.path, "en"))
}

async function assertParentAllowed(parentId: string | null | undefined, topicId?: string) {
  if (!parentId) return
  const parent = await prisma.blogCategory.findUnique({ where: { id: parentId }, select: { parentId: true } })
  if (!parent) throw new UserFacingError("The main topic was not found", 400)
  if (parentId === topicId || parent.parentId) throw new UserFacingError("Choose a main topic. A subtopic cannot hold other topics", 400)
  const subtopics = topicId ? await prisma.blogCategory.count({ where: { parentId: topicId } }) : 0
  if (subtopics > 0) throw new UserFacingError("This topic has subtopics, so it must stay a main topic", 409)
}

export async function createTopic(input: BlogTopicInput) {
  await assertParentAllowed(input.parentId)
  return prisma.blogCategory.create({ data: input })
}

/** The slug stays, because links to the topic already use it. */
export async function updateTopic(id: string, { name, description, parentId }: BlogTopicInput) {
  await assertParentAllowed(parentId, id)
  return prisma.blogCategory.update({ where: { id }, data: { name, description, parentId: parentId ?? null } })
}

export async function deleteTopic(id: string) {
  const topic = await prisma.blogCategory.findUnique({ where: { id }, select: { _count: { select: { posts: true, children: true } } } })
  if (!topic) throw new UserFacingError("Topic not found", 404)
  if (topic._count.children > 0) throw new UserFacingError("Move or delete its subtopics first", 409)
  if (topic._count.posts > 0) throw new UserFacingError("Move its posts to another topic first", 409)
  await prisma.blogCategory.delete({ where: { id } })
}
