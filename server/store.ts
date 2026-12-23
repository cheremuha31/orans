// AI-Model: claude-opus-5-6
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DatabaseSync } from "node:sqlite"
import type { Prayer } from "../shared/types.ts"

/** Prayers and learned numbers, in the private data folder. */
export class Store {
  #db: DatabaseSync
  #notes: string

  /** `notes`: a prefix. Every source learns its own numbers and keeps its own settings, the prayers are together. */
  constructor(path: string, notes = "") {
    this.#notes = notes
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.#db = new DatabaseSync(path)
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS prayers (
        id INTEGER PRIMARY KEY, at INTEGER NOT NULL, sphere TEXT NOT NULL,
        model TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, prayer TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS prayers_by_sphere ON prayers (sphere, id);
      CREATE TABLE IF NOT EXISTS notes (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    `)
  }

  add(prayer: Omit<Prayer, "id">): Prayer {
    const { lastInsertRowid } = this.#db
      .prepare("INSERT INTO prayers (at, sphere, model, name, kind, prayer) VALUES (?, ?, ?, ?, ?, ?)")
      .run(prayer.at, prayer.sphere, prayer.by.model, prayer.by.name, prayer.by.kind, JSON.stringify(prayer))
    return { ...prayer, id: Number(lastInsertRowid) }
  }

  prayers({ before = Number.MAX_SAFE_INTEGER, sphere = null, limit = 50 }: { before?: number; sphere?: string | null; limit?: number }): Prayer[] {
    const rows = this.#db
      .prepare("SELECT id, prayer FROM prayers WHERE id < ? AND (? IS NULL OR sphere = ?) ORDER BY id DESC LIMIT ?")
      .all(before, sphere, sphere, limit) as { id: number; prayer: string }[]
    return rows.map(({ id, prayer }) => ({ ...(JSON.parse(prayer) as Omit<Prayer, "id">), id }))
  }

  /** `harness`: only the prayers of a program whose name begins like this. */
  since(at: number, harness = ""): number {
    const sql = "SELECT count(*) AS n FROM prayers WHERE at >= ? AND substr(json_extract(prayer, '$.by.harness'), 1, length(?)) = ?"
    return (this.#db.prepare(sql).get(at, harness, harness) as { n: number }).n
  }

  bySphere(): Map<string, number> {
    const rows = this.#db.prepare("SELECT sphere, count(*) AS n FROM prayers GROUP BY sphere").all() as { sphere: string; n: number }[]
    return new Map(rows.map(({ sphere, n }) => [sphere, n]))
  }

  byModel(): { model: string; name: string; simulation: boolean; prayers: number }[] {
    const rows = this.#db
      .prepare("SELECT model, max(name) AS name, kind, count(*) AS n FROM prayers GROUP BY model, kind ORDER BY n DESC")
      .all() as { model: string; name: string; kind: string; n: number }[]
    return rows.map(({ model, name, kind, n }) => ({ model, name, simulation: kind === "simulation", prayers: n }))
  }

  note<T>(key: string): T | null {
    const row = this.#db.prepare("SELECT value FROM notes WHERE key = ?").get(this.#notes + key) as { value: string } | undefined
    return row ? (JSON.parse(row.value) as T) : null
  }

  setNote(key: string, value: unknown): void {
    this.#db.prepare("INSERT INTO notes VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(this.#notes + key, JSON.stringify(value))
  }

  close(): void {
    this.#db.close()
  }
}
