// AI-Model: claude-opus-5-6
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

/** What the owner asks to pray for, by sphere. Private: a file in the config folder, outside the repository. */
export class Intentions {
  #path: string
  #all: Record<string, string>

  constructor(path: string) {
    this.#path = path
    this.#all = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Record<string, string>) : {}
  }

  all(): Record<string, string> {
    return { ...this.#all }
  }

  get(sphere: string): string | null {
    return this.#all[sphere] || null
  }

  set(sphere: string, text: string): void {
    const next = { ...this.#all }
    if (text.trim()) next[sphere] = text.trim().slice(0, 600)
    else delete next[sphere]
    mkdirSync(dirname(this.#path), { recursive: true, mode: 0o700 })
    writeFileSync(this.#path + ".new", JSON.stringify(next, null, 2) + "\n", { mode: 0o600 })
    renameSync(this.#path + ".new", this.#path)
    this.#all = next
  }
}
