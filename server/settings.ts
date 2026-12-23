// AI-Model: claude-opus-5-6
import type { Settings } from "../shared/types.ts"

export const limits = {
  speed: [0.05, 120],
  agents: [1, 500],
  longestSilence: [1, 1440],
  reserve: [0, 90],
} as const

export function defaultSettings(model: string, spheres: string[]): Settings {
  return { praying: false, pace: "even", speed: 4, agents: 48, longestSilence: 60, reserve: 1, model, language: "ru", spheres }
}

export class SettingsError extends Error {}

function number(value: unknown, name: keyof typeof limits): number {
  const [least, most] = limits[name]
  if (typeof value !== "number" || !(value >= least && value <= most)) throw new SettingsError(`${name}: a number from ${least} to ${most}`)
  return value
}

function oneOf<T extends string>(value: unknown, name: string, options: readonly T[]): T {
  if (!options.includes(value as T)) throw new SettingsError(`${name}: one of ${options.join(", ")}`)
  return value as T
}

/** Checks a change that came from outside and applies it. An empty `models` means they are not known yet. */
export function changeSettings(old: Settings, change: unknown, known: { spheres: string[]; models: string[] }): Settings {
  if (typeof change !== "object" || change === null || Array.isArray(change)) throw new SettingsError("expected an object with settings")
  const next = { ...old }
  for (const [key, value] of Object.entries(change)) {
    switch (key) {
      case "praying":
        if (typeof value !== "boolean") throw new SettingsError("praying: true or false")
        next.praying = value
        break
      case "pace":
        next.pace = oneOf(value, key, ["manual", "even"])
        break
      case "language":
        next.language = oneOf(value, key, ["ru", "en"])
        break
      case "model":
        if (typeof value !== "string" || !value) throw new SettingsError("model: a model id")
        next.model = known.models.length ? oneOf(value, key, known.models) : value
        break
      case "agents":
        if (value !== "max" && !Number.isInteger(value)) throw new SettingsError(`agents: "max" or a whole number`)
        next.agents = value === "max" ? "max" : number(value, "agents")
        break
      case "speed":
      case "longestSilence":
      case "reserve":
        next[key] = number(value, key)
        break
      case "spheres": {
        if (!Array.isArray(value) || !value.length) throw new SettingsError("spheres: at least one id")
        const chosen = new Set(value.map((id) => oneOf(id, key, known.spheres)))
        next.spheres = known.spheres.filter((id) => chosen.has(id))
        break
      }
      default:
        throw new SettingsError(`unknown setting: ${key}`)
    }
  }
  return next
}
