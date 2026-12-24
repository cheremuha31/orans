// AI-Model: claude-opus-5-6, gemini-neon
/** Builds the website into dist/site: the monument with the engine inside the page, plain files for any static host. */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { stripTypeScriptTypes } from "node:module"
import { dirname, join } from "node:path"
import { root, supplicant } from "../server/config.ts"

const out = process.argv[2] ?? join(root, "dist/site")
const read = (path: string) => readFileSync(join(root, path), "utf8")

rmSync(out, { recursive: true, force: true })
cpSync(join(root, "web"), out, { recursive: true })

// the site may live in a folder: user.github.io/orans/
for (const page of ["index.html", "choir.html"]) {
  const path = join(out, page)
  if (existsSync(path)) writeFileSync(path, readFileSync(path, "utf8").replace(/\b(href|src)="\//g, '$1="./'))
}

const seen = new Set<string>()
/** The file and everything it imports. Type imports disappear with the types. */
function add(path: string): void {
  if (seen.has(path)) return
  seen.add(path)
  const code = stripTypeScriptTypes(read(path)).replace(/(\bfrom\s+")(\.[^"]+)\.ts"/g, (_, start: string, target: string) => {
    add(join(dirname(path), `${target}.ts`))
    return `${start}${target}.js"`
  })
  if (/\bfrom\s+"node:/.test(code)) throw new Error(`${path} needs Node and cannot run in a browser`)
  write(path.replace(/\.ts$/, ".js"), code)
}
function write(path: string, text: string): void {
  mkdirSync(dirname(join(out, "engine", path)), { recursive: true })
  writeFileSync(join(out, "engine", path), text)
}

add("browser/client.ts")
const data = { spheres: JSON.parse(read("data/spheres.json")) as unknown, supplicant: supplicant(), made: JSON.parse(read("ai/provenance.json")) as unknown }
write("browser/data.js", Object.entries(data).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}\n`).join(""))
writeFileSync(join(out, "client.js"), `export * from "./engine/browser/client.js"\n`)
writeFileSync(join(out, ".nojekyll"), "")
console.log(`Website: ${out}`)
