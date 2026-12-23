// AI-Model: claude-opus-5-6
import type { OransEvent, Plan, PlanKind, Prayer, Provenance, Settings, SourceChange, SourceKind, Sources, State } from "../shared/types.ts"
import type { Intentions } from "./intentions.ts"
import { Monument, type SphereText } from "./monument.ts"
import type { Provider } from "./providers/provider.ts"
import { defaultSettings, SettingsError } from "./settings.ts"
import type { Store } from "./store.ts"

/** Only the public side, so that a browser can bring its own. */
export type Shelf = Pick<Store, keyof Store>
export type Wishes = Pick<Intentions, keyof Intentions>

/** What the owner has connected. Has keys in it: never sent to the interface. */
export interface SourceConfig {
  kind: SourceKind
  openrouterKey?: string
  localUrl?: string
  localKey?: string
  localPerDay?: number
  /** For the plans that the owner also works with. */
  planPerDay?: Partial<Record<PlanKind, number>>
}

/** What differs between a computer with Node and a browser tab. */
export interface Platform {
  spheres: SphereText[]
  intentions: Wishes
  /** The ones that work here. */
  options: SourceKind[]
  config: SourceConfig
  save: (config: SourceConfig) => void
  store: (kind: SourceKind) => Shelf
  provider: (config: SourceConfig, store: Shelf) => Provider
  provenance: (store: Shelf) => Provenance
  /** Changes of the usual settings, for a source that is used for the first time. */
  firstSettings?: (kind: SourceKind) => Partial<Settings>
  /** The CLI of this source. */
  installed?: (kind: SourceKind) => boolean
}

/** Prayers a day from a plan that the owner also works with. */
export const defaultPlanPerDay = 50
const isPlan = (kind: SourceKind): kind is PlanKind => kind === "claude" || kind === "codex"
const defaultLocal = { url: "http://localhost:11434/v1", perDay: 2000 }
const firstModel: Record<SourceKind, string[]> = {
  simulation: ["simulation-low"],
  antigravity: ["gemini-helium-low"],
  openrouter: ["~z-ai/glm-latest:free", "google/gemma-4-31b-it:free", "openrouter/free"],
  local: [],
  // cheap ones: the owner needs the plan for work. Haiku costs less, but writes much worse in Russian
  claude: ["claude-sonnet-5-6-low"],
  codex: ["gpt-6-luna-low", "gpt-5.6-luna-low"],
}

/** Keeps one monument, and rebuilds it when the owner chooses who prays. */
export class House {
  #platform: Platform
  #config: SourceConfig
  #store: Shelf
  #monument: Monument
  #leave: () => void = () => {}
  #listeners = new Set<(event: OransEvent) => void>()
  #changing = false

  constructor(platform: Platform) {
    this.#platform = platform
    this.#config = platform.config
    this.#store = platform.store(this.#config.kind)
    this.#monument = this.#build(this.#config.kind, this.#store, platform.provider(this.#config, this.#store))
    this.#listen()
  }

  start(): Promise<void> {
    return this.#monument.start()
  }

  async stop(): Promise<void> {
    this.#leave()
    await this.#monument.stop()
    this.#store.close()
  }

  subscribe(listener: (event: OransEvent) => void): () => void {
    this.#listeners.add(listener)
    this.#monument.viewed()
    return () => this.#listeners.delete(listener)
  }

  state(): State {
    return { ...this.#monument.state(), source: this.#config.kind }
  }

  change(change: unknown): Settings {
    return this.#monument.change(change)
  }

  preview(change: unknown): Plan {
    return this.#monument.preview(change)
  }

  prayers(query: { before?: number; sphere?: string | null; limit?: number }): Prayer[] {
    return this.#store.prayers(query)
  }

  provenance(): Provenance {
    return this.#platform.provenance(this.#store)
  }

  intentions(): Record<string, string> {
    return this.#platform.intentions.all()
  }

  /** Throws SettingsError. */
  setIntention(sphere: unknown, text: unknown): Record<string, string> {
    if (typeof sphere !== "string" || !this.#platform.spheres.some(({ id }) => id === sphere)) throw new SettingsError("sphere: an id of a sphere")
    if (typeof text !== "string") throw new SettingsError("text: a string")
    this.#platform.intentions.set(sphere, text)
    this.#monument.intentionsChanged()
    return this.intentions()
  }

  sources(): Sources {
    const { kind, openrouterKey, localUrl, localKey, localPerDay, planPerDay } = this.#config
    const installed = (one: SourceKind) => this.#platform.installed?.(one) ?? false
    const plan = (one: PlanKind) => ({ installed: installed(one), perDay: planPerDay?.[one] ?? defaultPlanPerDay })
    return {
      current: kind,
      options: this.#platform.options,
      openrouter: { connected: Boolean(openrouterKey) },
      local: { url: localUrl ?? defaultLocal.url, hasKey: Boolean(localKey), perDay: localPerDay ?? defaultLocal.perDay },
      antigravity: { installed: installed("antigravity") },
      claude: plan("claude"),
      codex: plan("codex"),
    }
  }

  /** Tries the new source first: when it does not work, everything stays as it was. Throws SettingsError or PrayerError. */
  async choose(change: unknown): Promise<Sources> {
    const next = this.#checked(change)
    if (this.#changing) throw new SettingsError("Another change is in progress")
    this.#changing = true
    const { store: openStore, provider: makeProvider, save } = this.#platform
    const store = openStore(next.kind)
    const provider = makeProvider(next, store)
    try {
      const offered = new Set((await provider.open()).map(({ id }) => id))
      const model = [...firstModel[next.kind], ...offered].find((id) => offered.has(id))!
      const monument = this.#build(next.kind, store, provider, model)
      save(next)
      const [old, oldStore] = [this.#monument, this.#store]
      this.#leave()
      this.#config = next
      this.#store = store
      this.#monument = monument
      this.#listen()
      // choosing it again later must not start it by itself
      old.change({ praying: false })
      await old.stop()
      oldStore.close()
      await monument.start()
    } catch (error) {
      if (this.#store !== store) {
        await provider.close()
        store.close()
      }
      throw error
    } finally {
      this.#changing = false
    }
    this.#tell({ type: "state", state: this.state() })
    return this.sources()
  }

  /** Forgets the key and goes back to the simulation. */
  async disconnect(kind: unknown): Promise<Sources> {
    if (kind !== "openrouter" && kind !== "local") throw new SettingsError("kind: openrouter or local")
    if (this.#config.kind === kind) await this.choose({ kind: "simulation" })
    const next = { ...this.#config }
    if (kind === "openrouter") delete next.openrouterKey
    else delete next.localKey
    this.#platform.save(next)
    this.#config = next
    return this.sources()
  }

  #checked(change: unknown): SourceConfig {
    const { kind, key, url, perDay } = (change ?? {}) as Partial<Record<keyof SourceChange, unknown>>
    if (!this.#platform.options.includes(kind as SourceKind)) throw new SettingsError(`kind: one of ${this.#platform.options.join(", ")}`)
    const next: SourceConfig = { ...this.#config, kind: kind as SourceKind }
    if (key !== undefined && (typeof key !== "string" || !/^[\x21-\x7e]{0,500}$/.test(key))) throw new SettingsError("key: one line of text")
    if (perDay !== undefined && !(Number.isInteger(perDay) && (perDay as number) >= 1 && (perDay as number) <= 100_000)) {
      throw new SettingsError("Prayers a day: a whole number from 1 to 100000")
    }
    if (isPlan(next.kind) && perDay !== undefined) next.planPerDay = { ...next.planPerDay, [next.kind]: perDay as number }
    if (next.kind === "openrouter") {
      if (key) next.openrouterKey = key as string
      if (!next.openrouterKey) throw new SettingsError("Sign in to OpenRouter first")
    }
    if (next.kind === "local") {
      if (key !== undefined) next.localKey = key as string
      if (url !== undefined) {
        const parsed = typeof url === "string" ? URL.parse(url) : null
        if (!parsed || !/^https?:$/.test(parsed.protocol)) throw new SettingsError("Address: it starts with http:// or https://")
        // a key must not follow to another server
        if (url !== next.localUrl && key === undefined) delete next.localKey
        next.localUrl = url as string
      }
      next.localUrl ??= defaultLocal.url
      if (perDay !== undefined) next.localPerDay = perDay as number
      next.localPerDay ??= defaultLocal.perDay
    }
    return next
  }

  #build(kind: SourceKind, store: Shelf, provider: Provider, model?: string): Monument {
    const { spheres, intentions, firstSettings } = this.#platform
    const defaults = {
      ...defaultSettings(model ?? firstModel[kind].at(-1) ?? "", spheres.map(({ id }) => id)),
      // so few requests a day look like nothing at the even pace: rather an hour or two of prayers, then rest
      ...(kind === "openrouter" || isPlan(kind) ? { pace: "manual" as const, agents: 16, speed: 1.5 } : {}),
      // what the owner needs for work
      ...(isPlan(kind) ? { reserve: 20 } : {}),
      ...firstSettings?.(kind),
    }
    // the first look at the new source has the language and the spheres of the old one
    const old = this.#monument?.state().settings
    if (old) Object.assign(defaults, { language: old.language, spheres: old.spheres })
    return new Monument({ provider, store, intentions, spheres, defaults })
  }

  #listen(): void {
    this.#leave = this.#monument.subscribe((event) => this.#tell(event))
  }

  #tell(event: OransEvent): void {
    for (const listener of this.#listeners) listener(event)
  }
}
