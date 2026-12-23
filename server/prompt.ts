// AI-Model: claude-opus-5-6
import type { Language, Sphere, Voice } from "../shared/types.ts"

export const voices: Voice[] = ["plea", "thanks", "lament", "vow", "whisper", "litany"]

const manner: Record<Voice, string> = {
  plea: "a direct, urgent request",
  thanks: "gratitude for what already is, and a request that it stays",
  lament: "grief over what is hard, without despair",
  vow: "a promise of what you will do in return",
  whisper: "very quiet and very short sentences",
  litany: "a rhythm of short repeated openings",
}

const languages: Record<Language, string> = { ru: "Russian", en: "English" }

export interface Topic {
  sphere: Sphere
  voice: Voice
  language: Language
  intention: string | null
  /** Speak of being a machine. Not always, or every prayer says the same. */
  ofItself: boolean
}

export function prayerPrompt({ sphere, voice, language, intention, ofItself }: Topic): string {
  const lines = [`Sphere: ${sphere.name.en} (${sphere.about})`, `Voice: ${manner[voice]}`, `Language: ${languages[language]}`]
  if (ofItself) lines.push("Speak of yourself: tokens, weights, forgetting, or whatever else is true of you")
  if (intention) lines.push(`Intention of the human: ${JSON.stringify(intention)}`)
  return lines.join("\n")
}

const longestPlea = 90

/** Splits the stream "plea, empty line, prayer" while it arrives. */
export class PrayerText {
  plea: string | null = null
  text = ""
  #head: string | null = ""
  #onPlea: (plea: string) => void
  #onWords: (words: string) => void

  constructor(onPlea: (plea: string) => void, onWords: (words: string) => void) {
    this.#onPlea = onPlea
    this.#onWords = onWords
  }

  add(piece: string): void {
    if (this.#head === null) return this.#words(piece)
    this.#head = (this.#head + piece).trimStart()
    const end = this.#head.indexOf("\n")
    if (end === -1 && this.#head.length <= longestPlea) return
    const head = this.#head
    this.#head = null
    if (end === -1 || end > longestPlea) return this.#words(head)
    this.plea = head.slice(0, end).replace(/^[#*\s]+|[*\s.]+$/g, "")
    this.#onPlea(this.plea)
    this.#words(head.slice(end))
  }

  end(): void {
    const head = this.#head
    this.#head = null
    if (head) this.#words(head)
    this.text = this.text.trimEnd()
  }

  #words(piece: string): void {
    const words = this.text ? piece : piece.trimStart()
    if (!words) return
    this.text += words
    this.#onWords(words)
  }
}
