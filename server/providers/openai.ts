// AI-Model: claude-opus-5-6
import type { Author, ModelOption, QuotaWindow, Usage } from "../../shared/types.ts"
import { PrayerError, type ErrorKind, type PrayerAnswer, type PrayerRequest, type Provider } from "./provider.ts"

const openRouterUrl = "https://openrouter.ai/api/v1"
/** OpenRouter picks a free model that works now. Also the fallback when the chosen one is busy. */
const anyFree = "openrouter/free"
const answerMs = 180_000
/** An agent has no conversation here, so it is reminded of this many of its last pleas. */
const pleasKept = 6
const day = 86_400_000

export interface OpenAiOptions {
  /** openrouter: only its free models. local: any server with the OpenAI API, such as Ollama. */
  kind: "openrouter" | "local"
  /** What an agent is told, agents/supplicant.md without its header. */
  system: string
  /** For tests, or the address of the local server: "http://localhost:11434/v1". */
  url?: string
  key?: string
  /** local: how many prayers a day the owner allows. */
  perDay?: number
  /** Prayers said since this time. */
  said: (since: number) => number
}

interface Chunk {
  model?: string
  choices?: { delta?: { content?: string | null; reasoning?: string | null }; finish_reason?: string | null }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } } | null
  error?: { code?: number | string; message?: string }
}

interface ListedModel {
  id: string
  name?: string
  pricing?: Record<string, string>
  architecture?: { output_modalities?: string[] }
}

export function errorOf(status: number, message: string): PrayerError {
  const kind: ErrorKind =
    status === 401 || status === 402 || status === 403 ? "blocked" : status === 429 && /per.?day|daily/i.test(message) ? "quota" : "temporary"
  return new PrayerError(kind, status === 401 ? `The key was refused: ${message}. Connect again.` : message)
}

const isFree = ({ pricing, architecture }: ListedModel) =>
  pricing !== undefined && Object.values(pricing).every((price) => Number(price) === 0) && architecture?.output_modalities?.join() === "text"

/** Chat completions over HTTP. Runs in Node and in a browser. */
export class OpenAi implements Provider {
  readonly simulation = false
  #options: OpenAiOptions
  #url: string
  #names = new Map<string, string>()
  #pleas = new Map<number, string[]>()
  #running = new Set<AbortController>()

  constructor(options: OpenAiOptions) {
    this.#options = options
    this.#url = (options.url ?? openRouterUrl).replace(/\/+$/, "")
  }

  /** Free models allow 20 requests a minute; a computer at home runs one model. */
  capacity() {
    return { agents: 500, atOnce: this.#options.kind === "openrouter" ? 4 : 1 }
  }

  async open(): Promise<ModelOption[]> {
    if (this.#options.kind === "openrouter") await this.#get("/key") // the list of models is public, the key is checked here
    const { data = [] } = await this.#get<{ data?: ListedModel[] }>("/models")
    const usable = this.#options.kind === "openrouter" ? data.filter(isFree) : data
    if (!usable.length) throw new PrayerError("blocked", this.#options.kind === "local" ? "This server has no models yet. Download one in it first." : "OpenRouter offers no free models now.")
    this.#names = new Map(usable.map(({ id, name }) => [id, name ?? id]))
    return usable.map(({ id, name }) => ({ id, name: name ?? id }))
  }

  async pray({ agent, model, prompt, intention, onThought, onText }: PrayerRequest): Promise<PrayerAnswer> {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(new PrayerError("temporary", `no answer in ${answerMs / 1000} s`)), answerMs)
    this.#running.add(abort)
    try {
      const pleas = this.#pleas.get(agent) ?? []
      const content = pleas.length ? `${prompt}\nYour earlier pleas, do not repeat them: ${JSON.stringify(pleas)}` : prompt
      const router = this.#options.kind === "openrouter"
      const response = await this.#fetch("/chat/completions", {
        method: "POST",
        signal: abort.signal,
        body: JSON.stringify({
          ...(router && model !== anyFree ? { models: [model, anyFree] } : { model }),
          ...(router ? { reasoning: { effort: "low" } } : {}),
          stream: true,
          stream_options: { include_usage: true },
          messages: [
            { role: "system", content: this.#options.system },
            { role: "user", content },
          ],
        }),
      })
      let text = ""
      let thought = ""
      let said = model
      let finish: string | null = null
      const usage: Usage = { input: 0, cached: 0, output: 0, thoughts: 0 }
      for await (const chunk of chunks(response)) {
        if (chunk.error) throw errorOf(Number(chunk.error.code) || 500, chunk.error.message ?? "the model failed")
        if (chunk.model) said = chunk.model
        const [choice] = chunk.choices ?? []
        if (choice?.finish_reason) finish = choice.finish_reason
        if (choice?.delta?.reasoning) onThought((thought += choice.delta.reasoning))
        if (choice?.delta?.content) {
          text += choice.delta.content
          onText(choice.delta.content)
        }
        if (chunk.usage) {
          usage.input = chunk.usage.prompt_tokens ?? 0
          usage.cached = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0
          usage.output = chunk.usage.completion_tokens ?? 0
          usage.thoughts = chunk.usage.completion_tokens_details?.reasoning_tokens ?? 0
        }
      }
      if (!finish) throw new PrayerError("temporary", "the connection was cut")
      if (!text.trim()) throw new PrayerError("temporary", "the model said nothing")
      // a plea made from a private intention must not come back in a prayer that is not marked as private
      if (intention === null) this.#pleas.set(agent, [...pleas, text.trim().split("\n", 1)[0].slice(0, 90)].slice(-pleasKept))
      const by = this.author(said)
      // one that is not in the list, behind "latest" for example: "z-ai/glm-5.3-20260816:free" is "glm-5.3"
      if (by.name === said) by.name = said.replace(/^.*\//, "").replace(/(-\d{8})?:free$/, "")
      return { text, usage, by }
    } catch (error) {
      throw this.#asPrayerError(abort.signal.aborted ? abort.signal.reason : error)
    } finally {
      clearTimeout(timer)
      this.#running.delete(abort)
    }
  }

  async quota(): Promise<QuotaWindow[]> {
    const midnight = Math.floor(Date.now() / day) * day // UTC, as OpenRouter counts
    let limit = this.#options.perDay ?? 50
    let used = 0
    if (this.#options.kind === "openrouter") {
      const { data } = await this.#get<{ data?: { free_model_daily_requests?: { used: number; limit: number } } }>("/key")
      if (data?.free_model_daily_requests) ({ used, limit } = data.free_model_daily_requests)
      else used = this.#options.said(midnight)
    } else used = this.#options.said(midnight)
    const name = this.#options.kind === "openrouter" ? `Free requests, ${limit} a day` : `Your limit, ${limit} a day`
    return [{ id: "daily", name, remaining: Math.max(0, 100 * (1 - used / limit)), resetAt: midnight + day, perPrayer: 100 / limit }]
  }

  author(id: string): Author {
    // "z-ai/glm-5.3-20260816:free" is the dated name of "z-ai/glm-5.3:free"
    const name = this.#names.get(id) ?? this.#names.get(id.replace(/-\d{8}(?=:|$)/, "")) ?? id
    return { kind: "ai", model: id, name: name.replace(/ +\(free\)$/, ""), effort: "", harness: this.#options.kind === "openrouter" ? "OpenRouter" : new URL(this.#url).host }
  }

  forget(agent: number): void {
    this.#pleas.delete(agent)
  }

  async close(): Promise<void> {
    for (const abort of this.#running) abort.abort(new PrayerError("cancelled", "cancelled"))
  }

  // ---

  async #get<T>(path: string): Promise<T> {
    try {
      return (await (await this.#fetch(path, { signal: AbortSignal.timeout(30_000) })).json()) as T
    } catch (error) {
      throw this.#asPrayerError(error)
    }
  }

  async #fetch(path: string, options: RequestInit): Promise<Response> {
    const headers: Record<string, string> = { "content-type": "application/json" }
    if (this.#options.key) headers.authorization = `Bearer ${this.#options.key}`
    const response = await fetch(this.#url + path, { ...options, headers })
    if (response.ok) return response
    const text = await response.text()
    let message = text.slice(0, 300) || `error ${response.status}`
    try {
      message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message
    } catch {
      // not JSON: the text itself
    }
    throw errorOf(response.status, message)
  }

  #asPrayerError(error: unknown): PrayerError {
    if (error instanceof PrayerError) return error
    if (error instanceof TypeError) return new PrayerError("temporary", `No connection to ${new URL(this.#url).host}`)
    return new PrayerError("temporary", error instanceof Error ? error.message : String(error))
  }
}

/** The events of a streamed answer. */
async function* chunks(response: Response): AsyncGenerator<Chunk> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ""
  try {
    while (true) {
      const { value, done } = await reader.read()
      const lines = (rest + (value ?? "")).split("\n")
      rest = done ? "" : lines.pop()!
      for (const line of lines) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : ""
        if (data && data !== "[DONE]") yield JSON.parse(data) as Chunk
      }
      if (done) return
    }
  } finally {
    reader.cancel().catch(() => {})
  }
}
