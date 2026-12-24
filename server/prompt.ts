// AI-Model: claude-opus-5-6, gpt-6.3-astra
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
}

export function prayerPrompt({ sphere, voice, language, intention }: Topic): string {
  const lines = [
    "Pray only for the owner of this Orans instance, the person who called you here. Make that connection clear in the prayer.",
    `Sphere: ${sphere.name.en} (${sphere.about})`,
    `Voice: ${manner[voice]}`,
    `Language: ${languages[language]}`,
    "Name one concrete request for this person on line one. After a blank line pray for that same outcome. Never invent personal facts.",
  ]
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
    // Some models give just one line, with or without a trailing newline.
    if (!this.text && this.plea) this.#words(this.plea)
    if (!this.plea && this.text) {
      this.plea = this.text.split(/(?<=[.!?…])\s|\n/u, 1)[0].trim()
      this.#onPlea(this.plea)
    }
  }

  #words(piece: string): void {
    const words = this.text ? piece : piece.trimStart()
    if (!words) return
    this.text += words
    this.#onWords(words)
  }
}
