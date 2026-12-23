// AI-Model: claude-opus-5-6
import type { QuotaWindow, Usage } from "../shared/types.ts"
import type { Measure } from "./pacing.ts"
import { splitModel } from "./providers/provider.ts"

/**
 * The quota is spent in proportion to what the tokens would cost over the API ("Quota is consumed proportionally
 * to the cost of the tokens", `agy usage`). USD per million tokens: input, output with thoughts, cached input.
 * Source: https://aistudio.google.com/docs/pricing, read on 23 Dec 2026. Nothing is paid: these are weights.
 */
const prices: Record<string, [number, number, number]> = {
  "gemini-helium": [1.5, 7.5, 0.075],
  "gemini-4-hydrogen": [1.5, 7.5, 0.075],
}
/** An unknown model counts as an expensive one until it is added here. */
const unknownPrice: [number, number, number] = [4, 20, 0.2]

export function weight(model: string, usage: Usage): number {
  const [input, output, cached] = prices[splitModel(model).model] ?? unknownPrice
  return (usage.input * input + usage.output * output + usage.cached * cached) / 1e6
}

/** Percent of a window per dollar of tokens. Measured on Google AI Pro, 300 prayers, 23 Dec 2026. */
const firstRates: Record<string, number> = { "gemini-weekly": 1.66, "gemini-5h": 7.2 }
/** Only until the first prayers of a model are measured. */
const firstWeight: Record<string, number> = { none: 0.0015, low: 0.002, medium: 0.006, high: 0.035, xhigh: 0.05, max: 0.07 }
/** The first rate counts as much as this many dollars of real use. The readings jump by about 0.2 %. */
const trust = 0.3
/** Somebody else may use the account too: that must not look like expensive prayers. */
const furthest = 3
/** The first guess counts as this many prayers. Some prayers cost ten times more than others, one must not change the plan. */
const guessCounts = 20
/** Older prayers fade after this many. */
const remembered = 300

interface Average {
  mean: number
  count: number
}

export interface Learned {
  rates: Record<string, number>
  /** By model: what a prayer costs. */
  weights: Record<string, Average>
  seconds: Record<string, Average>
}

interface Track {
  from: QuotaWindow
  last: QuotaWindow
  rate: number
  spent: number
  spentSinceReading: number
  prayersSinceReading: number
}

/** Learns from real use how much of the quota one prayer takes. */
export class Meter {
  #learned: Learned
  #tracks = new Map<string, Track>()
  readAt: number | null = null

  constructor(learned: Learned = { rates: {}, weights: {}, seconds: {} }) {
    this.#learned = structuredClone(learned)
  }

  /** To be saved between runs. */
  get learned(): Learned {
    return this.#learned
  }

  prayed(model: string, usage: Usage, seconds: number): void {
    const spent = weight(model, usage)
    for (const track of this.#tracks.values()) {
      track.spent += spent
      track.spentSinceReading += spent
      track.prayersSinceReading++
    }
    const { weights, seconds: durations } = this.#learned
    weights[model] = add(weights[model] ?? { mean: guess(model), count: guessCounts }, spent)
    durations[model] = add(durations[model] ?? { mean: guessedSeconds, count: guessCounts }, seconds)
  }

  read(windows: QuotaWindow[], now: number): void {
    const seen = new Set(windows.map(({ id }) => id))
    for (const id of this.#tracks.keys()) if (!seen.has(id)) this.#tracks.delete(id)
    for (const window of windows) {
      const track = this.#tracks.get(window.id)
      // an unused window has no fixed reset time, it moves with the clock
      if (!track || Math.abs(track.from.resetAt - window.resetAt) > 600_000) {
        const rate = this.#learned.rates[window.id] ?? firstRates[window.id] ?? Math.max(...Object.values(firstRates))
        this.#tracks.set(window.id, { from: window, last: window, rate, spent: 0, spentSinceReading: 0, prayersSinceReading: 0 })
        continue
      }
      track.last = window
      track.prayersSinceReading = 0
      if (window.perPrayer !== undefined) continue // nothing to learn
      const used = Math.max(0, track.from.remaining - window.remaining)
      const rate = (trust * track.rate + used) / (trust + track.spent)
      this.#learned.rates[window.id] = Math.min(track.rate * furthest, Math.max(track.rate / furthest, rate))
      track.spentSinceReading = 0
    }
    this.readAt = now
  }

  /** The last reading minus what was spent after it. */
  windows(): QuotaWindow[] {
    return [...this.#tracks.values()].map(({ last, spentSinceReading, prayersSinceReading, rate }) => {
      const spent = last.perPrayer === undefined ? spentSinceReading * (this.#learned.rates[last.id] ?? rate) : prayersSinceReading * last.perPrayer
      return { ...last, remaining: Math.max(0, last.remaining - spent) }
    })
  }

  measure(model: string): Measure {
    const perPrayer = this.#learned.weights[model]?.mean ?? guess(model)
    const cost: Record<string, number> = {}
    for (const [id, track] of this.#tracks) cost[id] = track.last.perPrayer ?? perPrayer * (this.#learned.rates[id] ?? track.rate)
    return { cost, secondsPerPrayer: this.#learned.seconds[model]?.mean ?? guessedSeconds }
  }
}

const guessedSeconds = 7
const guess = (model: string) => firstWeight[splitModel(model).effort] ?? firstWeight.high

function add({ mean, count }: Average, value: number): Average {
  const next = Math.min(count + 1, remembered)
  return { mean: mean + (value - mean) / next, count: next }
}
