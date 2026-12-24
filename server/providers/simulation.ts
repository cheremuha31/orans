// AI-Model: claude-opus-5-6, gpt-6.3-astra
import type { Author, ModelOption, QuotaWindow } from "../../shared/types.ts"
import { ownerSample, samples } from "./samples.ts"
import { PrayerError, type PrayerAnswer, type PrayerRequest, type Provider } from "./provider.ts"

const models: ModelOption[] = [
  { id: "simulation-low", name: "Simulation (Low)" },
  { id: "simulation-high", name: "Simulation (High)" },
]

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const hour = 3_600_000

/** Behaves like the real one, with invented texts and an invented quota. For work on the visuals and for tests. */
export class Simulation implements Provider {
  readonly simulation = true
  /** Set in tests: every prayer fails like this. */
  failure: PrayerError | null = null
  #pace: number
  #closed = false
  #count = 0
  #windows: QuotaWindow[]

  /** `pace` 0 makes prayers instant. */
  constructor(pace = 1, now = Date.now()) {
    this.#pace = pace
    this.#windows = [
      { id: "gemini-weekly", name: "Weekly Limit (simulated)", remaining: 72, resetAt: now + 100 * hour },
      { id: "gemini-5h", name: "Five Hour Limit (simulated)", remaining: 90, resetAt: now + 4 * hour },
    ]
  }

  capacity() {
    return { agents: 500, atOnce: 100 }
  }

  async open(): Promise<ModelOption[]> {
    this.#closed = false
    return models
  }

  async pray({ model, sphere, prompt, onThought, onText }: PrayerRequest): Promise<PrayerAnswer> {
    if (this.failure) throw this.failure
    const language = prompt.includes("Language: Russian") ? "ru" : "en"
    const ids = Object.keys(samples[language])
    const sample = ownerSample(language, sphere ?? ids[this.#count % ids.length], this.#count++)
    const text = `${sample.plea}\n\n${sample.text}`
    if (model.endsWith("high")) {
      onThought("(simulated thought) Weighing which single image is enough.")
      await wait(3000 * this.#pace)
    }
    await wait((800 + Math.random() * 1500) * this.#pace)
    for (const piece of text.match(/[\s\S]{1,14}/g) ?? []) {
      if (this.#closed) throw new PrayerError("cancelled", "cancelled")
      onText(piece)
      await wait(110 * this.#pace)
    }
    for (const window of this.#windows) {
      window.remaining = Math.max(0, window.remaining - (window.id === "gemini-5h" ? 0.019 : 0.0043))
    }
    return { text, usage: { input: 720, cached: 0, output: 203, thoughts: 60 } }
  }

  async quota(): Promise<QuotaWindow[]> {
    const now = Date.now()
    for (const window of this.#windows) {
      if (window.resetAt > now) continue
      window.remaining = 100
      window.resetAt = now + (window.id === "gemini-5h" ? 5 : 168) * hour
    }
    return structuredClone(this.#windows)
  }

  author(model: string): Author {
    return { kind: "simulation", model: "simulation", name: "Simulation, no AI is running", effort: model.split("-")[1] ?? "", harness: "canned samples" }
  }

  forget(): void {}

  async close(): Promise<void> {
    this.#closed = true
  }
}
