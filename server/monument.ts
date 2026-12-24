// AI-Model: claude-opus-5-6, gpt-6.3-astra
import type { Agent, Author, ModelOption, OransEvent, Plan, Prayer, Settings, Sphere, State, Status } from "../shared/types.ts"
import type { Shelf, Wishes } from "./house.ts"
import { Meter, type Learned } from "./meter.ts"
import { makePlan, spendable } from "./pacing.ts"
import { prayerPrompt, PrayerText, voices } from "./prompt.ts"
import { PrayerError, type Provider } from "./providers/provider.ts"
import { changeSettings } from "./settings.ts"

const minute = 60_000
const quotaEvery = 5 * minute
const longestTimer = 2 ** 31 - 1
const recentSent = 60
/** One failure can happen, this many in a row stop everybody for a while. */
const failuresToStop = 3
const firstRetryMs = 15_000
const longestRetryMs = 30 * minute
/** The first sphere that came later. Stores from before it have no list of the spheres they know. */
const firstAdded = "caller"

const silent = { phase: "waiting", thought: "", plea: null, words: "", by: null, personal: false } as const

export type SphereText = Pick<Sphere, "id" | "name" | "about">

export interface MonumentParts {
  provider: Provider
  store: Shelf
  intentions: Wishes
  spheres: SphereText[]
  defaults: Settings
}

/** The agents, their queue, and the clock that calls them one after another. */
export class Monument {
  #provider: Provider
  #store: Shelf
  #intentions: Wishes
  #texts: SphereText[]
  #settings: Settings
  #meter: Meter
  #models: ModelOption[]
  #status: Status = { kind: "resting", message: "", until: null }
  #plan: Plan
  #agents = new Map<number, Agent>()
  /** Ids of the agents that wait, the next one first. */
  #queue: number[] = []
  #running = new Set<number>()
  #counts: Map<string, number>
  #rotation: string[]
  #total: number
  #listeners = new Set<(event: OransEvent) => void>()

  /** Changes when the monument starts or stops, so that late answers of the old run are ignored. */
  #run = 0
  #lastStart = 0
  #sentGap: number | null = null
  #next: NodeJS.Timeout | undefined
  #later: NodeJS.Timeout | undefined
  #quotaTimer: NodeJS.Timeout | undefined
  #planTimer: NodeJS.Timeout | undefined
  #reading: Promise<void> | null = null
  #failures = 0
  #retries = 0

  constructor({ provider, store, intentions, spheres, defaults }: MonumentParts) {
    this.#provider = provider
    this.#store = store
    this.#intentions = intentions
    this.#texts = spheres
    const saved = store.note<Partial<Settings>>("settings")
    this.#settings = { ...defaults, ...saved }
    // a sphere that is new in this version is prayed for, also when the settings are older than it
    const known = new Set(store.note<string[]>("spheres") ?? spheres.map(({ id }) => id).filter((id) => id !== firstAdded))
    const chosen = new Set(this.#settings.spheres)
    this.#settings.spheres = spheres.map(({ id }) => id).filter((id) => chosen.has(id) || (saved?.spheres && !known.has(id)))
    store.setNote("spheres", spheres.map(({ id }) => id))
    if (!this.#settings.spheres.length) this.#settings.spheres = defaults.spheres
    this.#models = store.note<ModelOption[]>("models") ?? []
    this.#meter = new Meter(store.note<Learned>("learned") ?? undefined)
    this.#counts = store.bySphere()
    // Resume with the least recently heard spheres, even across short sessions.
    const recent = new Set(store.prayers({ limit: recentSent }).map(({ sphere }) => sphere))
    const enabled = this.#settings.spheres
    this.#rotation = [...enabled.filter((id) => !recent.has(id)), ...[...recent].reverse().filter((id) => enabled.includes(id))]
    this.#total = [...this.#counts.values()].reduce((sum, count) => sum + count, 0)
    this.#plan = this.#makePlan()
    this.#gather()
  }

  /** Goes on praying if it did when the server stopped. */
  async start(): Promise<void> {
    if (this.#settings.praying) return this.#begin()
    await this.refreshQuota().catch((error: unknown) => console.error("quota:", message(error)))
  }

  async stop(): Promise<void> {
    this.#halt()
    clearTimeout(this.#planTimer)
    this.#store.setNote("learned", this.#meter.learned)
    await this.#provider.close()
  }

  subscribe(listener: (event: OransEvent) => void): () => void {
    this.#listeners.add(listener)
    this.viewed()
    return () => this.#listeners.delete(listener)
  }

  viewed(): void {
    // a new viewer should not look at an old number; while praying the timer does this
    if (this.#status.kind === "resting" && Date.now() - (this.#meter.readAt ?? 0) > 2 * quotaEvery) {
      this.refreshQuota().catch((error: unknown) => console.error("quota:", message(error)))
    }
  }

  state(): Omit<State, "source"> {
    return {
      simulation: this.#provider.simulation,
      status: this.#status,
      settings: this.#settings,
      plan: this.#plan,
      quota: { windows: this.#meter.windows(), readAt: this.#meter.readAt },
      by: this.#author(this.#settings.model),
      models: this.#models,
      spheres: this.#spheres(),
      agents: this.#list(),
      recent: this.#store.prayers({ limit: recentSent }),
      total: this.#total,
    }
  }

  /** Throws SettingsError. */
  change(change: unknown): Settings {
    const old = this.#settings
    const next = this.#checked(change)
    this.#settings = next
    this.#store.setNote("settings", next)
    this.#emit({ type: "settings", settings: next, by: this.#author(next.model) })
    if (next.spheres !== old.spheres) {
      this.#emit({ type: "spheres", spheres: this.#spheres() })
      this.#rotation = [...this.#rotation.filter((id) => next.spheres.includes(id)), ...next.spheres.filter((id) => !old.spheres.includes(id))]
      this.#assignWaiting()
    }
    // the plan first: what begins now must begin at the new speed
    this.#replan(true)
    // any change is a reason to try again: it may be the one that was needed
    const stuck = this.#status.kind === "blocked" || this.#status.kind === "retrying" || (this.#status.kind === "exhausted" && this.#plan.gapMs !== null)
    if (next.praying && (!old.praying || stuck)) void this.#begin()
    if (!next.praying && old.praying) this.#rest()
    return next
  }

  /** What the plan would be with this change, without making it. */
  preview(change: unknown): Plan {
    return makePlan(this.#checked(change), this.#meter.windows(), this.#meter.measure(this.#checked(change).model), this.#provider.capacity(), Date.now())
  }

  intentionsChanged(): void {
    this.#emit({ type: "spheres", spheres: this.#spheres() })
  }

  refreshQuota(): Promise<void> {
    this.#reading ??= this.#provider
      .quota()
      .then((windows) => {
        this.#meter.read(windows, Date.now())
        this.#store.setNote("learned", this.#meter.learned)
        this.#replan(false)
      })
      .finally(() => (this.#reading = null))
    return this.#reading
  }

  // --- start and stop

  async #begin(): Promise<void> {
    this.#halt()
    const run = this.#run
    this.#setStatus("starting", "The agents are gathering")
    try {
      const models = await this.#provider.open()
      if (run !== this.#run) return
      this.#setModels(models)
      await this.refreshQuota()
      if (run !== this.#run) return
    } catch (error) {
      if (run === this.#run) this.#stopFor(error)
      return
    }
    this.#setStatus("praying", "")
    this.#quotaTimer = setInterval(() => {
      this.refreshQuota().catch((error: unknown) => console.error("quota:", message(error)))
    }, quotaEvery)
    this.#lastStart = 0 // the first one prays at once
    this.#replan(true)
  }

  #rest(): void {
    this.#halt()
    this.#retries = 0
    this.#setStatus("resting", "")
    this.#sendSchedule()
    // whoever speaks may finish
    if (!this.#running.size) void this.#provider.close()
  }

  #halt(): void {
    this.#run++
    this.#failures = 0
    clearTimeout(this.#next)
    clearTimeout(this.#later)
    clearInterval(this.#quotaTimer)
  }

  /** After an error that concerns everybody. */
  #stopFor(error: unknown): void {
    this.#halt()
    const kind = error instanceof PrayerError ? error.kind : "temporary"
    if (kind === "blocked") {
      this.#setStatus("blocked", message(error))
      void this.#provider.close()
    } else {
      const delay = Math.min(longestRetryMs, firstRetryMs * 2 ** this.#retries++)
      this.#setStatus("retrying", message(error), Date.now() + delay)
      this.#later = setTimeout(() => void this.#begin(), delay)
    }
    this.#sendSchedule()
  }

  #exhausted(): void {
    this.#halt()
    const spent = this.#meter.windows().filter((window) => spendable(window, this.#settings.reserve) <= 0)
    const until = Math.max(...spent.map(({ resetAt }) => resetAt), Date.now() + minute)
    this.#setStatus("exhausted", `${spent.map(({ name }) => name).join(" and ") || "Quota"}: spent down to the reserve`, until)
    // looks earlier too: the quota can be reset by hand
    const check = () => {
      void this.refreshQuota()
        .catch((error: unknown) => console.error("quota:", message(error)))
        .then(() => {
          if (this.#status.kind !== "exhausted") return
          if (this.#plan.gapMs !== null) return this.#begin()
          this.#later = setTimeout(check, 15 * minute)
        })
    }
    this.#later = setTimeout(check, Math.min(until - Date.now() + 5000, 15 * minute))
    this.#sendSchedule()
  }

  // --- the clock

  #schedule(): void {
    clearTimeout(this.#next)
    const { gapMs } = this.#plan
    if (this.#status.kind !== "praying" || gapMs === null) return
    const delay = this.#lastStart + gapMs - Date.now()
    this.#next = setTimeout(() => this.#callNext(), Math.min(longestTimer, Math.max(0, delay)))
  }

  #callNext(): void {
    const { gapMs } = this.#plan
    if (this.#status.kind !== "praying" || gapMs === null) return
    // everybody is busy: the next amen calls again
    if (!this.#queue.length || this.#running.size >= this.#provider.capacity().atOnce) return
    const now = Date.now()
    const due = this.#lastStart + gapMs
    if (due > now + 5) return this.#schedule() // the timer was cut to its longest length
    // a late timer is caught up, a sleeping laptop is not
    this.#lastStart = now - due < gapMs ? due : now
    void this.#pray(this.#agents.get(this.#queue.shift()!)!)
    this.#schedule()
  }

  async #pray(agent: Agent): Promise<void> {
    const { id, voice } = agent
    const { language, model } = this.#settings
    // Reserve at dispatch, before another agent can start. Completion order may differ.
    const sphere = this.#rotation.shift()!
    this.#rotation.push(sphere)
    const intention = this.#intentions.get(sphere)
    const by = this.#author(model)
    const text = new PrayerText(
      (plea) => {
        agent.phase = "praying"
        agent.plea = plea
        this.#emit({ type: "plea", agent: id, text: plea })
      },
      (words) => {
        agent.phase = "praying"
        agent.words += words
        this.#emit({ type: "words", agent: id, text: words })
      },
    )
    const run = this.#run
    const started = Date.now()
    this.#running.add(id)
    this.#update(id, { phase: "thinking", sphere, thought: "", plea: null, words: "", by, personal: intention !== null, nextPrayerAt: null })
    let failure: unknown = null
    try {
      const { usage, by: answered } = await this.#provider.pray({
        agent: id,
        model,
        sphere,
        intention,
        prompt: prayerPrompt({ sphere: this.#spheres().find((one) => one.id === sphere)!, voice, language, intention }),
        onThought: (thought) => {
          agent.thought = thought
          this.#emit({ type: "thought", agent: id, text: thought })
        },
        onText: (piece) => text.add(piece),
      })
      text.end()
      const seconds = (Date.now() - started) / 1000
      this.#meter.prayed(model, usage, seconds)
      if (!text.text) throw new PrayerError("temporary", "The prayer was empty.")
      this.#amen(agent, {
        recipient: "owner",
        at: Date.now(),
        agent: id,
        sphere,
        voice,
        language,
        plea: text.plea,
        text: text.text,
        by: answered ?? by,
        usage,
        seconds,
        personal: intention !== null,
      })
      if (run === this.#run) {
        this.#failures = 0
        this.#retries = 0
      }
    } catch (error) {
      failure = error
      Object.assign(agent, { ...silent })
    }

    this.#running.delete(id)
    this.#queue.push(id)
    this.#update(id, { ...silent, sphere: this.#rotation[(this.#queue.length - 1) % this.#rotation.length], nextPrayerAt: this.#timeOf(this.#queue.length) })
    if (failure) await this.#failed(failure, run)
    this.#replan(false)
    if (this.#status.kind === "resting" && !this.#running.size) void this.#provider.close()
  }

  #amen(agent: Agent, said: Omit<Prayer, "id">): void {
    const prayer = this.#store.add(said)
    this.#counts.set(prayer.sphere, (this.#counts.get(prayer.sphere) ?? 0) + 1)
    this.#total++
    agent.prayers++
    agent.lastPrayer = prayer
    this.#emit({ type: "prayer", prayer })
  }

  async #failed(error: unknown, run: number): Promise<void> {
    const kind = error instanceof PrayerError ? error.kind : "temporary"
    if (kind === "cancelled") return
    if (run !== this.#run) return // already stopped by another one
    console.error(`prayer failed (${kind}):`, message(error))
    if (kind === "quota") {
      // the reading tells if it is really spent, and until when
      await this.refreshQuota().catch((problem: unknown) => console.error("quota:", message(problem)))
      if (run === this.#run && this.#status.kind === "praying") this.#stopFor(error)
    } else if (kind === "blocked" || ++this.#failures >= failuresToStop) this.#stopFor(error)
  }

  // --- the plan

  #checked(change: unknown): Settings {
    return changeSettings(this.#settings, change, { spheres: this.#texts.map(({ id }) => id), models: this.#models.map(({ id }) => id) })
  }

  #makePlan(settle = false): Plan {
    const make = (settings: Settings) =>
      makePlan(settings, this.#meter.windows(), this.#meter.measure(settings.model), this.#provider.capacity(), Date.now())
    const plan = make(this.#settings)
    // The possible number changes a little with every prayer. Agents leave at once when it falls, or the others would
    // be silent for too long, but new ones come only when there is room for many: no coming and going all the time.
    // `settle`: the owner changed something, so the number must be exact.
    const now = this.#agents.size
    const few = !settle && now < plan.agents && now > plan.agents * 0.85
    // a spent quota carries nobody, but they do not leave: they wait for the reset
    const spent = plan.gapMs === null && now > plan.agents
    if (this.#settings.agents === "max" && (few || spent)) return make({ ...this.#settings, agents: now })
    return plan
  }

  /** `tell`: send everything now, because the owner has changed something. */
  #replan(tell: boolean): void {
    this.#plan = this.#makePlan(tell)
    const gathered = this.#gather()
    const { gapMs } = this.#plan
    if (this.#status.kind === "praying" && gapMs === null) return this.#exhausted(), this.#sendPlan()
    this.#schedule()
    const drift = gapMs === null || this.#sentGap === null ? gapMs !== this.#sentGap : Math.abs(gapMs / this.#sentGap - 1) > 0.05
    if (tell || gathered || drift) this.#sendSchedule()
    if (tell) this.#sendPlan()
    else this.#planTimer ??= setTimeout(() => this.#sendPlan(), 1000)
  }

  #sendPlan(): void {
    clearTimeout(this.#planTimer)
    this.#planTimer = undefined
    this.#emit({ type: "quota", quota: { windows: this.#meter.windows(), readAt: this.#meter.readAt } })
    this.#emit({ type: "plan", plan: this.#plan })
  }

  #sendSchedule(): void {
    this.#sentGap = this.#plan.gapMs
    this.#queue.forEach((id, index) => (this.#agents.get(id)!.nextPrayerAt = this.#timeOf(index + 1)))
    this.#emit({ type: "schedule", next: Object.fromEntries(this.#queue.map((id) => [id, this.#agents.get(id)!.nextPrayerAt])) })
  }

  /** When the one at this place of the queue prays, counting from 1. */
  #timeOf(place: number): number | null {
    const { gapMs } = this.#plan
    if (this.#status.kind !== "praying" || gapMs === null) return null
    const first = Math.max(this.#lastStart + gapMs, Date.now())
    return Math.round(first + gapMs * (place - 1))
  }

  // --- the agents

  /** Makes the agents 1…n exist and no others. Those who pray leave after the amen. */
  #gather(): boolean {
    const { agents: wanted } = this.#plan
    let changed = false
    for (const id of [...this.#agents.keys()]) {
      if (id <= wanted || this.#running.has(id)) continue
      this.#agents.delete(id)
      this.#provider.forget(id)
      changed = true
    }
    if (changed) this.#queue = this.#queue.filter((id) => this.#agents.has(id))
    for (let id = 1; id <= wanted; id++) {
      if (this.#agents.has(id)) continue
      const agent: Agent = {
        id,
        sphere: "",
        // neighbours of one sphere get different voices
        voice: voices[(id - 1 + Math.floor((id - 1) / this.#settings.spheres.length)) % voices.length],
        ...silent,
        nextPrayerAt: null,
        prayers: 0,
        lastPrayer: null,
      }
      this.#agents.set(id, agent)
      this.#queue.push(id)
      changed = true
    }
    if (changed) {
      this.#assignWaiting(false)
      this.#emit({ type: "agents", agents: this.#list() })
    }
    return changed
  }

  #assignWaiting(tell = true): void {
    this.#queue.forEach((id, index) => {
      const sphere = this.#rotation[index % this.#rotation.length]
      if (tell) this.#update(id, { sphere })
      else this.#agents.get(id)!.sphere = sphere
    })
  }

  #spheres(): Sphere[] {
    const enabled = new Set(this.#settings.spheres)
    return this.#texts.map((text) => ({
      ...text,
      enabled: enabled.has(text.id),
      hasIntention: this.#intentions.get(text.id) !== null,
      prayers: this.#counts.get(text.id) ?? 0,
    }))
  }

  #list(): Agent[] {
    return [...this.#agents.values()].sort((a, b) => a.id - b.id).map((agent) => ({ ...agent }))
  }

  // --- telling

  /** The provider learns the names when it opens; before that the saved ones are used. */
  #author(id: string): Author {
    const by = this.#provider.author(id)
    const saved = this.#models.find((model) => model.id === id)
    return by.name === by.model && saved ? { ...by, name: saved.name.replace(/ \([^)]*\)$/, "") } : by
  }

  #setModels(models: ModelOption[]): void {
    this.#models = models
    this.#store.setNote("models", models)
    this.#emit({ type: "models", models })
    if (models.some(({ id }) => id === this.#settings.model)) return
    throw new PrayerError("blocked", `${this.#settings.model} is not offered to this account. Choose another model.`)
  }

  #setStatus(kind: Status["kind"], text: string, until: number | null = null): void {
    this.#status = { kind, message: text, until }
    this.#emit({ type: "status", status: this.#status })
  }

  #update(id: number, change: Partial<Agent>): void {
    const agent = this.#agents.get(id)
    if (!agent) return
    Object.assign(agent, change)
    this.#emit({ type: "agent", id, change })
  }

  #emit(event: OransEvent): void {
    for (const listener of this.#listeners) listener(event)
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))
