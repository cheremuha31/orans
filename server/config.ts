// AI-Model: claude-opus-5-6
import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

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
  /** Models with these words in the id must not be offered, or this is the wrong account. */
  neverOffered: string[]
  port: number
}

const defaults: PrivateConfig = { account: null, agy: "agy", neverOffered: [], port: 47840 }

export function readConfig(): PrivateConfig {
  const path = join(configDir, "config.json")
  if (!existsSync(path)) return defaults
  return { ...defaults, ...(JSON.parse(readFileSync(path, "utf8")) as Partial<PrivateConfig>) }
}
