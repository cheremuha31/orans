// AI-Model: claude-opus-5-6
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { delimiter, isAbsolute, join } from "node:path"
import type { SourceConfig } from "./house.ts"

export const root = join(import.meta.dirname, "..")

const home = homedir()
/** Private: never inside the repository. */
export const configDir = process.env.ORANS_CONFIG ?? join(process.env.XDG_CONFIG_HOME ?? join(home, ".config"), "orans")
export const dataDir = process.env.ORANS_DATA ?? join(process.env.XDG_DATA_HOME ?? join(home, ".local/share"), "orans")

export interface PrivateConfig {
  /** The Google account that prays. The engine refuses to run on another one. */
  account: string | null
  /** The official Antigravity CLI. */
  agy: string
  /** Claude Code and Codex. */
  claude: string
  codex: string
  /** Models with these words in the id must not be offered, or this is the wrong account. */
  neverOffered: string[]
  port: number
}

const defaults: PrivateConfig = { account: null, agy: "agy", claude: "claude", codex: "codex", neverOffered: [], port: 47840 }

export function readConfig(): PrivateConfig {
  const path = join(configDir, "config.json")
  if (!existsSync(path)) return defaults
  return { ...defaults, ...(JSON.parse(readFileSync(path, "utf8")) as Partial<PrivateConfig>) }
}

const sourcePath = join(configDir, "source.json")

/** What the owner chose in the interface. Before that: Antigravity for those who already set it up, a simulation for the new. */
export function readSource(): SourceConfig {
  if (existsSync(sourcePath)) return JSON.parse(readFileSync(sourcePath, "utf8")) as SourceConfig
  const used = existsSync(join(configDir, "config.json")) || existsSync(join(dataDir, "agy-home"))
  return { kind: used ? "antigravity" : "simulation" }
}

/** Has keys in it: only the owner may read the file. */
export function saveSource(config: SourceConfig): void {
  mkdirSync(configDir, { recursive: true, mode: 0o700 })
  writeFileSync(sourcePath + ".new", JSON.stringify(config, null, 2) + "\n", { mode: 0o600 })
  renameSync(sourcePath + ".new", sourcePath)
}

/** What an agent is told, without the header for Antigravity CLI. */
export const supplicant = () => readFileSync(join(root, "agents/supplicant.md"), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim()

export function isInstalled(program: string): boolean {
  if (isAbsolute(program)) return existsSync(program)
  const endings = process.platform === "win32" ? [".exe", ".cmd"] : [""]
  return (process.env.PATH ?? "").split(delimiter).some((folder) => endings.some((ending) => existsSync(join(folder, program + ending))))
}
