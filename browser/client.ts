// AI-Model: claude-opus-5-6
/** Takes the place of shared/client.ts on the website: the same functions, but the engine runs in this tab. */
import { House, type SourceConfig } from "../server/house.ts"
import { OpenAi } from "../server/providers/openai.ts"
import { Simulation } from "../server/providers/simulation.ts"
import { apply } from "../shared/client.ts"
import type { OransEvent, Plan, Prayer, Provenance, Settings, SourceChange, SourceKind, Sources, State } from "../shared/types.ts"
import { made, spheres, supplicant } from "./data.ts"
import { Archive, readJson, writeJson } from "./shelf.ts"

export { apply }

async function build(): Promise<House> {
  const archives = await Archive.open(["prayers", "simulation"])
  let wishes = readJson<Record<string, string>>("intentions") ?? {}
  const language = navigator.language.startsWith("ru") ? "ru" : "en"
  const house = new House({
    spheres,
    options: ["simulation", "openrouter"],
    config: readJson<SourceConfig>("source") ?? { kind: "simulation" },
    save: (config) => writeJson("source", config),
    store: (kind) => archives[kind === "simulation" ? "simulation" : "prayers"].shelf(`${kind}:`),
    provider: ({ kind, openrouterKey }, store) =>
      kind === "openrouter" ? new OpenAi({ kind, system: supplicant, key: openrouterKey, said: store.since }) : new Simulation(),
    provenance: (store) => ({ ...made, prayed: store.byModel() }),
    // whoever opens the website sees at once what it is
    firstSettings: (kind: SourceKind) => ({ language, ...(kind === "simulation" ? { praying: true, pace: "manual", speed: 20 } : {}) }),
    intentions: {
      all: () => ({ ...wishes }),
      get: (sphere) => wishes[sphere] || null,
      set: (sphere, text) => {
        const next = { ...wishes }
        if (text.trim()) next[sphere] = text.trim().slice(0, 600)
        else delete next[sphere]
        writeJson("intentions", next)
        wishes = next
      },
    },
  })
  await house.start()
  return house
}

let opened: Promise<House> | null = null
/** Two tabs would spend one quota twice, so the second one waits until the first is closed. */
function open(onWait: () => void): Promise<House> {
  opened ??= new Promise((resolve, reject) => {
    const run = () => {
      const house = build()
      house.then(resolve, reject)
      return new Promise<never>(() => {}) // the lock is kept as long as the tab lives
    }
    void navigator.locks.request("orans", { ifAvailable: true }, (lock) => {
      if (lock) return run()
      onWait()
      void navigator.locks.request("orans", run)
    })
  })
  return opened
}

const ready = () => open(() => {})
export const api = {
  settings: async (change: Partial<Settings>): Promise<Settings> => (await ready()).change(change),
  plan: async (change: Partial<Settings>): Promise<Plan> => (await ready()).preview(change),
  prayers: async (query: { before?: number; sphere?: string; limit?: number } = {}): Promise<Prayer[]> => (await ready()).prayers(query),
  provenance: async (): Promise<Provenance> => (await ready()).provenance(),
  intentions: async (): Promise<Record<string, string>> => (await ready()).intentions(),
  setIntention: async (sphere: string, text: string): Promise<Record<string, string>> => (await ready()).setIntention(sphere, text),
  sources: async (): Promise<Sources> => (await ready()).sources(),
  choose: async (change: SourceChange): Promise<Sources> => (await ready()).choose(change),
  disconnect: async (kind: SourceKind): Promise<Sources> => (await ready()).disconnect(kind),
}

export function connect(onEvent: (state: State, event: OransEvent) => void, onConnection?: (open: boolean, reason?: string) => void): () => void {
  let leave = () => {}
  let left = false
  open(() => onConnection?.(false, "Orans is open in another tab")).then(
    (house) => {
      if (left) return
      let state = house.state()
      const tell = (event: OransEvent) => {
        state = apply(state, event)
        onEvent(state, event)
      }
      onConnection?.(true)
      leave = house.subscribe(tell)
      tell({ type: "state", state })
    },
    (error: unknown) => onConnection?.(false, error instanceof Error ? error.message : String(error)),
  )
  return () => {
    left = true
    leave()
  }
}
