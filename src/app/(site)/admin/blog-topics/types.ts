export interface TopicRow {
  id: string
  name: string
  slug: string
  description: string | null
  parentId: string | null
  /** The name together with that of its main topic. */
  path: string
  _count: { posts: number; children: number }
}
