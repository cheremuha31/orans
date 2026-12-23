// AI-Model: claude-opus-5-6
import type { Author, ModelOption, QuotaWindow, Usage } from "../../shared/types.ts"

export interface PrayerRequest {
  agent: number
  model: string
  sphere?: string
  prompt: string
  /** The private text in the prompt, if any. What knows it must not be used for prayers without it. */
  intention: string | null
  onThought: (text: string) => void
  onText: (text: string) => void
}

export interface PrayerAnswer {
  text: string
  usage: Usage
  /** When another model answered than the one that was asked. */
  by?: Author
}

/** What runs the models. */
export interface Provider {
  readonly simulation: boolean
  /** Agents it can keep and prayers it can run at the same time on this computer. */
  capacity(): { agents: number; atOnce: number }
  /** Gets ready to pray. Throws PrayerError. */
  open(): Promise<ModelOption[]>
  pray(request: PrayerRequest): Promise<PrayerAnswer>
  /** Does not spend the quota. */
  quota(): Promise<QuotaWindow[]>
  author(model: string): Author
  /** The agent has left. */
  forget(agent: number): void
  /** Stops everything that runs. */
  close(): Promise<void>
}

/**
 * quota: spent, wait for the reset. blocked: only the owner can fix it, do not try again.
 * temporary: try again later. cancelled: we stopped it ourselves.
 */
export type ErrorKind = "quota" | "blocked" | "temporary" | "cancelled"

export class PrayerError extends Error {
  readonly kind: ErrorKind
  constructor(kind: ErrorKind, message: string) {
    super(message)
    this.kind = kind
  }
}

/** "gemini-4-hydrogen-low" is the model and the effort. */
export function splitModel(id: string): { model: string; effort: string } {
  const match = id.match(/^(.+)-(none|low|medium|high|xhigh|max)$/)
  return match ? { model: match[1], effort: match[2] } : { model: id, effort: "" }
}
