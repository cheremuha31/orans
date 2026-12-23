// AI-Model: claude-opus-5-6
import type { Plan, QuotaWindow, Settings } from "../shared/types.ts"

const hour = 3_600_000

/** What a prayer costs and how long it takes, see Meter. */
export interface Measure {
  /** Percent of each quota window per prayer. */
  cost: Record<string, number>
  secondsPerPrayer: number
}

/** Percent that may still be spent. */
export const spendable = ({ remaining, allowance }: QuotaWindow, reserve: number) => Math.max(0, remaining - (allowance ? 0 : reserve))

/** `atOnce` prayers running all the time, but an agent prays one at a time. */
function computerRate(agents: number, atOnce: number, seconds: number): number {
  return (Math.min(agents, atOnce) * 3600) / seconds
}

/**
 * How many agents pray and how often.
 *
 * Every window allows what is left in it, spread evenly over the time to its reset; the strictest one rules.
 * This is computed again after every prayer and every reading, so a wrong estimate of the cost corrects itself:
 * spending too fast leaves less for the rest of the time, which slows the prayers down before the quota ends.
 */
export function makePlan(settings: Settings, windows: QuotaWindow[], measure: Measure, capacity: { agents: number; atOnce: number }, now: number): Plan {
  const { cost, secondsPerPrayer } = measure
  const left = (window: QuotaWindow) => spendable(window, settings.reserve)
  // the last minute before a reset would divide by almost nothing
  const hoursTo = (window: QuotaWindow) => Math.max(1 / 60, (window.resetAt - now) / hour)

  let sustainable = windows.length ? Infinity : 0 // an unknown quota allows nothing
  let strictest = "computer"
  for (const window of windows) {
    const rate = left(window) / hoursTo(window) / cost[window.id]
    if (rate < sustainable) [sustainable, strictest] = [rate, window.id]
  }

  // more agents make the same number of prayers rarer for each, so "as many as possible" needs a floor:
  // the chosen speed, or the longest silence one of them may keep
  const slowest = settings.pace === "manual" ? settings.speed : 60 / settings.longestSilence
  const byQuota = Math.max(1, Math.floor(sustainable / slowest))
  const maxAgents = Math.min(byQuota, capacity.agents)
  const agents = settings.agents === "max" ? maxAgents : Math.min(settings.agents, capacity.agents)

  const wanted = settings.pace === "manual" ? agents * settings.speed : sustainable
  const possible = computerRate(agents, capacity.atOnce, secondsPerPrayer)
  const spent = !windows.length || windows.some((window) => left(window) <= 0)
  const rate = spent ? 0 : Math.min(wanted, possible)

  let runsOutAt: number | null = null
  const leftAtReset: Record<string, number> = {}
  for (const window of windows) {
    const spends = rate * cost[window.id]
    const end = left(window) / spends
    if (rate > 0 && end < hoursTo(window) * 0.999) runsOutAt = Math.min(runsOutAt ?? Infinity, now + end * hour)
    leftAtReset[window.id] = window.remaining - Math.min(left(window), spends * hoursTo(window))
  }

  return {
    agents,
    prayersPerHour: rate,
    perAgentPerHour: rate / agents,
    gapMs: rate > 0 ? hour / rate : null,
    speedLimit: spent || (settings.pace === "even" && wanted <= possible) ? strictest : wanted <= possible ? "speed" : "computer",
    maxAgents,
    maxAgentsLimit: byQuota <= capacity.agents ? "quota" : "computer",
    cost,
    runsOutAt,
    leftAtReset,
  }
}
