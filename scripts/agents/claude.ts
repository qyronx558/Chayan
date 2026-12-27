import { spawn } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { z } from "zod"
import { LlmUnavailableError } from "../../src/lib/ingest/extract"

/**
 * Runs one agent of .claude/agents through headless Claude Code. The agent gets the text of
 * one document and nothing else: no shell, no files, no MCP servers and none of our secrets.
 */

const AGENTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../.claude/agents")
const TIMEOUT_MS = 240_000
const PASSED_ENV = ["PATH", "Path", "PATHEXT", "HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "SystemRoot", "SYSTEMROOT", "ComSpec", "TEMP", "TMP", "TMPDIR", "LANG", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR"]
const USAGE_LIMIT = /usage limit|limit reached|hit your limit|rate.?limit|overloaded|not logged in|please run \/login|invalid api key|authentication|oauth token/i

export interface AgentDefinition {
  model: string
  tools: string
  prompt: string
}

export function parseAgent(markdown: string): AgentDefinition {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!match) throw new Error("Agent file has no front matter")
  const field = (name: string) => match[1].match(new RegExp(`^${name}:\\s*(.*)$`, "m"))?.[1].trim().replace(/^"(.*)"$/, "$1") ?? ""
  return { model: field("model"), tools: field("tools"), prompt: match[2].trim() }
}

export interface AgentCall<T extends z.ZodType> {
  agent: string
  prompt: string
  schema: T
  pdfBase64?: string | null
}

export type AskAgent = <T extends z.ZodType>(call: AgentCall<T>) => Promise<z.output<T>>

export const askAgent: AskAgent = async ({ agent, prompt, schema, pdfBase64 }) => {
  const definition = parseAgent(readFileSync(path.join(AGENTS_DIR, `${agent}.md`), "utf8"))
  const reply = await runClaude(definition, jsonSchemaOf(schema), userMessage(prompt, pdfBase64))
  const parsed = schema.safeParse(reply)
  if (!parsed.success) throw new Error(`${agent} answered in the wrong shape: ${parsed.error.issues[0].path.join(".")} ${parsed.error.issues[0].message}`)
  return parsed.data
}

/** The CLI rejects the "$schema" line that zod adds. */
function jsonSchemaOf(schema: z.ZodType): object {
  const { $schema: _dialect, ...body } = z.toJSONSchema(schema, { io: "output", unrepresentable: "any" })
  return body
}

function userMessage(prompt: string, pdfBase64?: string | null): string {
  const document = pdfBase64 ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdfBase64 } }] : []
  return `${JSON.stringify({ type: "user", message: { role: "user", content: [...document, { type: "text", text: prompt }] } })}\n`
}

function cliArguments({ model, tools, prompt }: AgentDefinition, jsonSchema: object): string[] {
  return [
    "-p", "--model", model, "--system-prompt", prompt, "--tools", tools, ...(tools ? ["--allowedTools", tools] : []),
    "--strict-mcp-config", "--permission-prompts", "none", "--no-session-persistence", "--setting-sources", "",
    "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(jsonSchema),
  ]
}

async function runClaude(definition: AgentDefinition, jsonSchema: object, message: string): Promise<unknown> {
  const emptyFolder = mkdtempSync(path.join(tmpdir(), "agent-"))
  try {
    return readReply(await collectOutput(cliArguments(definition, jsonSchema), message, emptyFolder))
  } finally {
    rmSync(emptyFolder, { recursive: true, force: true })
  }
}

function collectOutput(args: string[], message: string, cwd: string): Promise<string> {
  const env = Object.fromEntries(PASSED_ENV.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : []))) as unknown as NodeJS.ProcessEnv
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.CLAUDE_BIN || "claude", args, { cwd, env, windowsHide: true, timeout: TIMEOUT_MS })
    let output = ""
    let errors = ""
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (output += chunk))
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (errors += chunk))
    child.on("error", (error) => reject(new LlmUnavailableError(`Claude Code could not be started: ${error.message}`)))
    child.on("close", (code) => (output.includes('"type":"result"') ? resolve(output) : reject(failure(errors.trim() || `Claude Code stopped with code ${code}`))))
    child.stdin.on("error", () => {})
    child.stdin.end(message)
  })
}

export function readReply(output: string): unknown {
  const events = output.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line) as Record<string, unknown>)
  const result = events.findLast((event) => event.type === "result")
  if (!result) throw new Error("Claude Code gave no result")
  if (result.is_error || !result.structured_output) throw failure(String(result.result ?? result.subtype ?? "no answer"))
  return result.structured_output
}

function failure(message: string): Error {
  const short = message.slice(0, 300)
  return USAGE_LIMIT.test(message) ? new LlmUnavailableError(`Claude is not available: ${short}`) : new Error(`Claude failed: ${short}`)
}
