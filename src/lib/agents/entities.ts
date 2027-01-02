import type { Prisma } from "@prisma/client"
import type { IngestKind } from "@/lib/ingest/types"

export const POST_ENTITIES = ["Job", "PrivateJob", "Result", "AdmitCard", "AnswerKey", "Admission", "Syllabus", "BlogPost"] as const
export type PostEntity = (typeof POST_ENTITIES)[number]

export const ENTITY_FOR_KIND: Record<IngestKind, Exclude<PostEntity, "PrivateJob" | "BlogPost">> = {
  jobs: "Job",
  results: "Result",
  "admit-cards": "AdmitCard",
  "answer-keys": "AnswerKey",
  admissions: "Admission",
  syllabus: "Syllabus",
}

export type PostRow = Record<string, unknown> & { id: string; slug: string }

export interface PostTable {
  findUnique(args: { where: { id: string } }): Promise<PostRow | null>
  update(args: { where: { id: string }; data: object }): Promise<PostRow>
  create(args: { data: object }): Promise<PostRow>
  delete(args: { where: { id: string } }): Promise<PostRow>
}

const DELEGATE = {
  Job: "job",
  PrivateJob: "privateJob",
  Result: "result",
  AdmitCard: "admitCard",
  AnswerKey: "answerKey",
  Admission: "admission",
  Syllabus: "syllabus",
  BlogPost: "blogPost",
} as const satisfies Record<PostEntity, string>

export function postTable(db: Prisma.TransactionClient, entity: PostEntity): PostTable {
  return db[DELEGATE[entity]] as unknown as PostTable
}
