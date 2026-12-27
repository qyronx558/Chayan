import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import type { IngestPost } from "../../src/lib/ingest/schema"
import type { RunSummary } from "./transport"

interface Contents {
  posts: IngestPost[]
  /** Reports of checks that found nothing; they are saved the next time the database is open. */
  reports: RunSummary[]
}

const DEFAULT_FILE = path.resolve(".ingest-memory/outbox.json")

/** Finished posts that are not in the database yet. Kept on disk, so a crash loses no work. */
export class Outbox {
  private constructor(
    private readonly file: string | null,
    private readonly contents: Contents,
  ) {}

  static load(file: string = DEFAULT_FILE): Outbox {
    return new Outbox(file, existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Contents) : { posts: [], reports: [] })
  }

  static inMemory(): Outbox {
    return new Outbox(null, { posts: [], reports: [] })
  }

  get posts(): readonly IngestPost[] {
    return this.contents.posts
  }

  get reports(): readonly RunSummary[] {
    return this.contents.reports
  }

  has(url: string): boolean {
    return this.contents.posts.some((post) => post.sourceUrl === url)
  }

  addPost(post: IngestPost): void {
    this.contents.posts.push(post)
    this.save()
  }

  addReport(report: RunSummary): void {
    this.contents.reports.push(report)
    this.save()
  }

  removePosts(urls: string[]): void {
    const saved = new Set(urls)
    this.contents.posts = this.contents.posts.filter((post) => !saved.has(post.sourceUrl))
    this.save()
  }

  removeReport(report: RunSummary): void {
    this.contents.reports = this.contents.reports.filter((waiting) => waiting !== report)
    this.save()
  }

  /** Written beside the old file and then swapped, so a power cut never leaves half a file. */
  private save(): void {
    if (!this.file) return
    mkdirSync(path.dirname(this.file), { recursive: true })
    writeFileSync(`${this.file}.new`, JSON.stringify(this.contents))
    renameSync(`${this.file}.new`, this.file)
  }
}
