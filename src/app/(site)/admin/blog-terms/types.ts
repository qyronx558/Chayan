export interface TermRow {
  id: string
  term: string
  aliases: string[]
  meaning: string
  articleSlug: string | null
  articleTitle: string | null
  topicId: string | null
  topic: { name: string; parent: { name: string } | null } | null
}
