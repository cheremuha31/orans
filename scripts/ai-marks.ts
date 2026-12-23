// AI-Model: claude-opus-5-6
/**
 * Keeps it visible which AI made what.
 *
 * Every file says it itself: "AI-Model: <id>[, <id>]" in its first lines. Files that cannot carry a comment are
 * listed in ai/unmarked.json. The ids are described in ai/models.json. Every commit has the same line as a trailer,
 * and the models in it are its co-authors.
 * "none: <reason>" is for what no AI made.
 *
 *   node scripts/ai-marks.ts            check, for `npm run check`
 *   node scripts/ai-marks.ts --write    also rewrite AI.md and ai/provenance.json
 *   node scripts/ai-marks.ts --commit <file>   check a commit message and add its co-authors, for .githooks/commit-msg
 */
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { Provenance } from "../shared/types.ts"

interface Model {
  name: string
  maker: string
  part: string
  /** The address its maker's agents sign commits with. GitHub shows the co-author by it. */
  coAuthor?: string
}

const root = join(import.meta.dirname, "..")
const read = (path: string) => readFileSync(join(root, path), "utf8")
const models = JSON.parse(read("ai/models.json")) as Record<string, Model>
const unmarked = JSON.parse(read("ai/unmarked.json")) as Record<string, string>
const generated = { page: "AI.md", data: "ai/provenance.json" }
const linesWithMark = 6

/** Private things that must never get into the repository. */
const secrets: [string, RegExp][] = [
  ["an e-mail address", /\b(?!noreply@)[\w.+-]+@(?!users\.noreply\.|noreply\.|example\.)[\w-]+\.(?:com|net|org|io|me|dev|ru)\b/],
  ["a Google token", /\bya29\.[\w-]{10,}|\bGOCSPX-|\b1\/\/0[\w-]{20,}/],
  ["an API key", /\b(?:AIza[\w-]{30,}|sk-[\w-]{20,}|gh[pousr]_\w{20,})/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["a home folder", /\/home\/[a-z]\w+/],
]

export function parseMark(mark: string, known: string[]): { models: string[] } | { none: string } | { error: string } {
  const none = mark.match(/^none(?::\s*(.+))?$/)
  if (none) return none[1] ? { none: none[1] } : { error: `"none" needs a reason: "none: <who or why>"` }
  const ids = mark.split(",").map((id) => id.trim())
  const unknown = ids.filter((id) => !known.includes(id))
  return unknown.length ? { error: `not in ai/models.json: ${unknown.join(", ")}` } : { models: ids }
}

export function markOf(text: string): string | null {
  const found = text.split("\n", linesWithMark).join("\n").match(/AI-Model:\s*(.+?)\s*(?:-->|\*\/)?\s*$/m)
  return found?.[1] ?? null
}

export function commitError(message: string, known: string[]): string | null {
  const marks = [...message.matchAll(/^AI-Model:\s*(.+?)\s*$/gm)].map(([, mark]) => mark)
  if (!marks.length) return "The commit does not say which AI made it."
  for (const mark of marks) {
    // "claude-opus-5-6 (high, Pi)" may add the effort and the harness
    const parsed = parseMark(mark.replace(/\s*\([^)]*\)/g, ""), known)
    if ("error" in parsed && mark !== "none") return parsed.error
  }
  return null
}

/** The models named in a commit message, as "Name <address>". */
export function coAuthors(message: string, about: Record<string, Pick<Model, "name" | "coAuthor">>): string[] {
  const ids = [...message.matchAll(/^AI-Model:\s*(.+?)\s*$/gm)].flatMap(([, mark]) => mark.replace(/\s*\([^)]*\)/g, "").split(/\s*,\s*/))
  return [...new Set(ids)]
    .filter((id) => !/^none\b/.test(id))
    .map((id) => {
      const { name, coAuthor } = about[id]
      if (!coAuthor) throw new Error(`${id} has no "coAuthor" address in ai/models.json`)
      return `${name} <${coAuthor}>`
    })
}

/** A commit by one model: every file it changes must name that model. With several models it is not known who did what. */
export function unnamed(message: string, marks: Record<string, string | null>): string[] {
  const authors = new Set([...message.matchAll(/^AI-Model:\s*(.+?)\s*$/gm)].flatMap(([, mark]) => mark.replace(/\s*\([^)]*\)/g, "").split(/\s*,\s*/)))
  const [author] = authors
  if (authors.size !== 1 || /^none\b/.test(author)) return []
  return Object.entries(marks)
    .filter(([, mark]) => mark !== null && !/^none\b/.test(mark) && !mark.split(/\s*,\s*/).includes(author))
    .map(([path]) => `${path} was changed by ${author}, but its AI-Model line does not say so`)
}

/** The marks of the files in the commit that is being made. */
function stagedMarks(): Record<string, string | null> {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  const paths = git("diff", "--cached", "--name-only", "--diff-filter=AM", "-z").split("\0").filter((path) => path && path !== generated.page)
  return Object.fromEntries(paths.map((path) => [path, unmarked[path] ?? markOf(git("show", `:${path}`))]))
}

function check(write: boolean): number {
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter((path) => path && existsSync(join(root, path)) && path !== generated.page && path !== generated.data)
    .sort()
  const errors: string[] = []
  const byModel = new Map<string, string[]>()
  const notAi: Record<string, string> = { [generated.data]: unmarked[generated.data].replace(/^none:\s*/, "") }

  for (const path of files) {
    const bytes = readFileSync(join(root, path))
    const binary = bytes.includes(0)
    const text = binary ? "" : bytes.toString("utf8")
    const mark = unmarked[path] ?? markOf(text)
    if (mark === null) errors.push(`${path}: no "AI-Model:" line. Files without comments go to ai/unmarked.json`)
    else {
      const parsed = parseMark(mark, Object.keys(models))
      if ("error" in parsed) errors.push(`${path}: ${parsed.error}`)
      else if ("none" in parsed) notAi[path] = parsed.none
      else for (const id of parsed.models) byModel.set(id, [...(byModel.get(id) ?? []), path])
    }
    if (path === "package-lock.json") continue // public addresses of package authors
    for (const [what, pattern] of secrets) if (pattern.test(text)) errors.push(`${path}: contains ${what}`)
  }
  for (const path of Object.keys(unmarked)) if (!files.includes(path) && path !== generated.data) errors.push(`ai/unmarked.json: ${path} does not exist`)

  const made = Object.entries(models)
    .filter(([id]) => byModel.has(id))
    .map(([model, { name, maker, part }]) => ({ model, name, maker, part, files: byModel.get(model)! }))
  const outputs: [string, string][] = [
    [generated.data, JSON.stringify({ made, notAi } satisfies Omit<Provenance, "prayed">, null, 2) + "\n"],
    [generated.page, page(made, notAi)],
  ]
  for (const [path, content] of outputs) {
    if (existsSync(join(root, path)) && read(path) === content) continue
    if (write) writeFileSync(join(root, path), content)
    else errors.push(`${path} is out of date: npm run marks`)
  }

  for (const error of errors) console.error(error)
  if (!errors.length) console.log(`AI marks: ${files.length} files, ${made.map(({ name, files }) => `${name} ${files.length}`).join(", ")}`)
  return errors.length ? 1 : 0
}

function page(made: Provenance["made"], notAi: Record<string, string>): string {
  const running = Object.entries(models).filter(([, { part }]) => part.startsWith("Prays"))
  return `<!-- AI-Model: none: generated by scripts/ai-marks.ts -->
# Where AI is used here, and which one

This project is made by AI and is about AI. A person had the idea and decides; the models below did the work.
This page is generated from the marks in the files, and \`npm run check\` fails when a file has no mark.

## Made the project

| Model | By | Part | Files |
| --- | --- | --- | --- |
${made.map(({ model, name, maker, part, files }) => `| ${name} (\`${model}\`) | ${maker} | ${part} | ${files.length} |`).join("\n")}

## Prays while it runs

| Model | By |
| --- | --- |
${running.map(([model, { name, maker }]) => `| ${name} (\`${model}\`) | ${maker} |`).join("\n")}

These are the first choices. The owner picks who prays, and any other model that source offers. Every prayer is stored and shown with the model, the effort and the program that made it.
In the simulation no model runs: the prayers are canned samples, marked as such, written by Claude Opus 5.6.

## Where to see it

- in the first lines of every file: \`AI-Model: <id>\`, or in [ai/unmarked.json](ai/unmarked.json) for files without comments
- in every commit: the \`AI-Model:\` trailer, and the models as co-authors, both kept by \`.githooks/commit-msg\`
- in the program: \`GET /api/provenance\`, and \`by\` in every prayer
- as data: [ai/provenance.json](ai/provenance.json), [ai/models.json](ai/models.json)

## File by file

${made.map(({ name, files }) => `### ${name}\n\n${files.map((path) => `- \`${path}\``).join("\n")}`).join("\n\n")}

### Not made by AI

${Object.entries(notAi)
  .map(([path, reason]) => `- \`${path}\`: ${reason}`)
  .join("\n")}
`
}

if (import.meta.main) {
  const [mode, file] = process.argv.slice(2)
  if (mode === "--commit") {
    const message = readFileSync(file, "utf8")
    const missing = commitError(message, Object.keys(models))
    const error = missing ? `${missing}\nAdd a last line like "AI-Model: claude-opus-5-6 (high)", or "AI-Model: none" for a person.` : unnamed(message, stagedMarks()).join("\n")
    if (!error) {
      const trailers = coAuthors(readFileSync(file, "utf8"), models).flatMap((author) => ["--trailer", `Co-authored-by: ${author}`])
      if (trailers.length) execFileSync("git", ["interpret-trailers", "--in-place", "--if-exists", "addIfDifferent", ...trailers, file])
    } else console.error(error)
    process.exitCode = error ? 1 : 0
  } else process.exitCode = check(mode === "--write")
}
