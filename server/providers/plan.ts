// AI-Model: claude-opus-5-6
import type { QuotaWindow } from "../../shared/types.ts"

const day = 86_400_000
/** An agent has no conversation here, so it is reminded of this many of its last pleas. */
const pleasKept = 6

/** The last public pleas of every agent. */
export class Pleas {
  #all = new Map<number, string[]>()

  /** The prompt with what must not be repeated. */
  remind(agent: number, prompt: string): string {
    const pleas = this.#all.get(agent)
    return pleas ? `${prompt}\nYour earlier pleas, do not repeat them: ${JSON.stringify(pleas)}` : prompt
  }

  /** A plea made from a private intention must not come back in a prayer that is not marked as private. */
  keep(agent: number, text: string, intention: string | null): void {
    if (intention !== null) return
    this.#all.set(agent, [...(this.#all.get(agent) ?? []), text.trim().split("\n", 1)[0].slice(0, 90)].slice(-pleasKept))
  }

  forget(agent: number): void {
    this.#all.delete(agent)
  }
}

export interface PlanOptions {
  /** What an agent is told, agents/supplicant.md without its header. */
  system: string
  /** How many prayers a day the owner allows. The rest of the plan is for the owner's own work. */
  perDay: number
  /** Prayers said this way since this time. */
  said: (since: number) => number
}

/**
 * A plan that its owner also works with. The prayers get a number a day, and the real windows only stop them:
 * their numbers move with the owner's work too, so nothing can be learned from them.
 */
export function planWindows({ perDay, said }: PlanOptions, real: QuotaWindow[]): QuotaWindow[] {
  const midnight = Math.floor(Date.now() / day) * day // UTC
  const allowance: QuotaWindow = {
    id: "daily",
    name: `Your limit, ${perDay} a day`,
    remaining: Math.max(0, 100 * (1 - said(midnight) / perDay)),
    resetAt: midnight + day,
    perPrayer: 100 / perDay,
    allowance: true,
  }
  return [allowance, ...real.map((window) => ({ ...window, perPrayer: 0 }))]
}

/** The environment without the variables that would change the login: an API key there would cost money. */
export function cleanEnv(remove: RegExp, keep: string[] = []): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => keep.includes(name) || !remove.test(name)))
}
