/**
 * Keeps a separate copy of the released code for the newsroom, so unfinished work in the
 * project folder never reaches the live site. The copy always matches the newest release,
 * because the live database has the structure of that release.
 *
 *   npm run newsroom:update      in the project folder: creates or updates ../<project>-live
 *                                in the live folder: updates that folder
 */
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"

const RELEASE_TAG = /^v\d+\.\d+\.\d+$/
const LIVE_SUFFIX = "-live"
const REQUIRED_FILE = "scripts/agents/shift.ts"

const git = (args, cwd) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim()
/** npm is a command file on Windows, which only starts through a shell. */
const npm = (command, cwd) => execFileSync(command, { cwd, stdio: "inherit", shell: true })

const here = git(["rev-parse", "--show-toplevel"], process.cwd())
const live = here.endsWith(LIVE_SUFFIX) ? here : `${here}${LIVE_SUFFIX}`

git(["fetch", "--quiet", "--tags", "origin"], here)
const release = git(["tag", "--sort=-v:refname", "--merged", "origin/main"], here).split("\n").find((tag) => RELEASE_TAG.test(tag))
if (!release) throw new Error("No release was found")
if (!git(["ls-tree", "--name-only", release, REQUIRED_FILE], here)) throw new Error(`Release ${release} does not contain the newsroom yet: publish a new release first`)

const isNew = !existsSync(live)
if (isNew) git(["worktree", "add", "--detach", live, release], here)
const isCurrent = git(["rev-parse", "HEAD"], live) === git(["rev-parse", `${release}^{commit}`], live)
if (!isNew && !isCurrent) {
  if (git(["status", "--porcelain", "--untracked-files=no"], live)) throw new Error(`${live} has changed files. Nothing was updated; check them first`)
  git(["checkout", "--quiet", "--detach", release], live)
}
if (isNew || !isCurrent || !existsSync(path.join(live, "node_modules/.prisma/client"))) {
  npm("npm ci --no-audit --no-fund", live)
  npm("npx prisma generate", live)
}
console.log(`Newsroom folder: ${live} (release ${release})`)
if (!existsSync(path.join(live, ".env.newsroom"))) console.log("Still missing there: .env.newsroom (see docs/newsroom-schedule.md)")
