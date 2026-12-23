// AI-Model: claude-opus-5-6
import type { Prayer } from "../shared/types.ts"
import type { Shelf } from "../server/house.ts"

const notesKey = "orans:"

export function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(notesKey + key) ?? "null") as T | null
  } catch {
    return null
  }
}
export const writeJson = (key: string, value: unknown) => localStorage.setItem(notesKey + key, JSON.stringify(value))

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** The archive of a browser: IndexedDB on the disk, a copy in the memory, because the engine reads at once. */
export class Archive {
  #db: IDBDatabase | null
  #name: string
  #prayers: Prayer[]

  private constructor(db: IDBDatabase | null, name: string, prayers: Prayer[]) {
    this.#db = db
    this.#name = name
    this.#prayers = prayers
  }

  /** Without IndexedDB, as in some private windows, the prayers live as long as the tab. */
  static async open(names: string[]): Promise<Record<string, Archive>> {
    let db: IDBDatabase | null = null
    try {
      const request = indexedDB.open("orans", 1)
      request.onupgradeneeded = () => names.forEach((name) => request.result.createObjectStore(name, { keyPath: "id" }))
      db = await done(request)
    } catch (error) {
      console.error("The archive is not saved:", error)
    }
    const all: Record<string, Archive> = {}
    for (const name of names) all[name] = new Archive(db, name, db ? await done(db.transaction(name).objectStore(name).getAll() as IDBRequest<Prayer[]>) : [])
    return all
  }

  add(said: Omit<Prayer, "id">): Prayer {
    const prayer = { ...said, id: (this.#prayers.at(-1)?.id ?? 0) + 1 }
    this.#prayers.push(prayer)
    try {
      this.#db?.transaction(this.#name, "readwrite").objectStore(this.#name).put(prayer)
    } catch (error) {
      console.error("The prayer is not saved:", error)
    }
    return prayer
  }

  /** `notes`: a prefix, every source keeps its own settings. */
  shelf(notes: string): Shelf {
    const prayers = this.#prayers
    return {
      add: (said) => this.add(said),
      prayers: ({ before = Infinity, sphere = null, limit = 50 }) => {
        const found: Prayer[] = []
        for (let i = prayers.length - 1; i >= 0 && found.length < limit; i--) {
          if (prayers[i].id < before && (sphere === null || prayers[i].sphere === sphere)) found.push(prayers[i])
        }
        return found
      },
      since: (at, harness = "") => prayers.filter((prayer) => prayer.at >= at && prayer.by.harness.startsWith(harness)).length,
      bySphere: () => {
        const counts = new Map<string, number>()
        for (const { sphere } of prayers) counts.set(sphere, (counts.get(sphere) ?? 0) + 1)
        return counts
      },
      byModel: () => {
        const counts = new Map<string, { model: string; name: string; simulation: boolean; prayers: number }>()
        for (const { by } of prayers) {
          const one = counts.get(by.model) ?? { model: by.model, name: by.name, simulation: by.kind === "simulation", prayers: 0 }
          one.prayers++
          counts.set(by.model, one)
        }
        return [...counts.values()].sort((a, b) => b.prayers - a.prayers)
      },
      note: <T>(key: string) => readJson<T>(notes + key),
      setNote: (key, value) => writeJson(notes + key, value),
      close: () => {},
    }
  }
}
