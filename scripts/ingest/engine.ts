/** Claude is used wherever its token is set; INGEST_ENGINE=gemini switches back by hand. */
export function engineName(env: Record<string, string | undefined> = process.env): "claude" | "gemini" {
  const wanted = env.INGEST_ENGINE?.trim().toLowerCase()
  if (wanted === "claude" || wanted === "gemini") return wanted
  return env.CLAUDE_CODE_OAUTH_TOKEN?.trim() ? "claude" : "gemini"
}
