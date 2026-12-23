// AI-Model: claude-opus-5-6
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import type { Author, ModelOption, QuotaWindow, Usage } from "../../shared/types.ts"
import { dataDir } from "../config.ts"
import { homeEnv } from "../program.ts"
import { AcpConnection } from "./acp.ts"
import { cleanEnv, planWindows, Pleas, type PlanOptions } from "./plan.ts"
import { PrayerError, splitModel, type ErrorKind, type PrayerAnswer, type PrayerRequest, type Provider } from "./provider.ts"

const answerMs = 180_000
const askMs = 40_000
/** Nobody waits for a forgotten sign-in for ever. */
const forgottenMs = 10 * 60_000
const efforts = ["low", "medium", "high"]
/** The agents pray and do nothing else. */
const nothingElse = [
  "project_doc_max_bytes=0",
  // Codex on Windows looks for skills in the everyday home, whatever the environment says
  "skills.include_instructions=false",
  `web_search="disabled"`,
  `cli_auth_credentials_store="file"`,
  ...["shell_tool", "apps", "plugins", "multi_agent"].map((feature) => `features.${feature}=false`),
].flatMap((setting) => ["-c", setting])

interface Window {
  usedPercent: number
  windowDurationMins: number | null
  resetsAt: number | null
}

interface Turn {
  threadId?: string
  delta?: string
  willRetry?: boolean
  turn?: { status: string; error: { message: string; codexErrorInfo: unknown } | null }
  tokenUsage?: { last: { inputTokens: number; cachedInputTokens: number; outputTokens: number; reasoningOutputTokens: number } }
}

/**
 * The monument has its own home for Codex and its own login: in the everyday one Codex adds the owner's AGENTS.md
 * to every conversation, and nothing turns that off.
 */
export const codexHome = join(dataDir, "codex-home")

async function connect(program: string, home: string): Promise<{ connection: AcpConnection; version: string }> {
  const work = join(home, "work")
  mkdirSync(work, { recursive: true, mode: 0o700 })
  const env = { ...cleanEnv(/^(CODEX|OPENAI)_/), CODEX_HOME: home, ...homeEnv(home) }
  const connection = new AcpConnection(program, ["app-server", ...nothingElse], { cwd: work, env })
  try {
    const { userAgent } = await connection.call<{ userAgent?: string }>("initialize", { clientInfo: { name: "orans", title: "Orans", version: "0.1.0" } }, askMs)
    connection.notify("initialized", {})
    return { connection, version: userAgent?.match(/\/(\d[\w.-]*)/)?.[1] ?? "" }
  } catch (error) {
    void connection.close()
    throw error
  }
}

function codexError(message: string, info?: unknown): PrayerError {
  const kind: ErrorKind =
    info === "usageLimitExceeded" || /usage limit/i.test(message)
      ? "quota"
      : info === "unauthorized" || info === "modelNotFound" || /ENOENT|\b40[13]\b|log ?in|unknown configuration/i.test(message)
        ? "blocked"
        : "temporary"
  return new PrayerError(kind, message)
}

const asPrayerError = (error: unknown) => (error instanceof PrayerError ? error : codexError(error instanceof Error ? error.message : String(error)))

/** Codex as it is, over its own app server. One process, a new conversation for every prayer. */
export class Codex implements Provider {
  readonly simulation = false
  #program: string
  #home: string
  #options: PlanOptions
  #pleas = new Pleas()
  #current: Promise<AcpConnection> | null = null
  #listeners = new Map<string, (method: string, turn: Turn) => void>()
  #names = new Map<string, string>()
  #version = ""
  #closing = false

  constructor(options: PlanOptions, program = "codex", home = codexHome) {
    this.#options = options
    this.#program = program
    this.#home = home
  }

  capacity() {
    return { agents: 500, atOnce: 4 }
  }

  async open(): Promise<ModelOption[]> {
    try {
      const connection = await this.#connection()
      const { account } = await connection.call<{ account: { type: string } | null }>("account/read", {}, askMs)
      // an API key would cost money
      if (account?.type !== "chatgpt") throw new PrayerError("blocked", "Not signed in yet. Press Sign in with ChatGPT.")
      const { data } = await connection.call<{ data: { model: string; displayName: string; hidden: boolean; supportedReasoningEfforts: { reasoningEffort: string }[] }[] }>(
        "model/list",
        {},
        askMs,
      )
      const options = data
        .filter(({ hidden }) => !hidden)
        .flatMap(({ model, displayName, supportedReasoningEfforts }) => {
          const name = displayName.replace(/^(GPT-[\d.]+)-/, "$1 ")
          this.#names.set(model, name)
          return efforts
            .filter((effort) => supportedReasoningEfforts.some(({ reasoningEffort }) => reasoningEffort === effort))
            .map((effort) => ({ id: `${model}-${effort}`, name: `${name} (${effort[0].toUpperCase()}${effort.slice(1)})` }))
        })
      if (!options.length) throw new PrayerError("blocked", "Codex offers no models")
      return options
    } catch (error) {
      throw asPrayerError(error)
    }
  }

  async pray({ agent, model: id, prompt, intention, onThought, onText }: PrayerRequest): Promise<PrayerAnswer> {
    const { model, effort } = splitModel(id)
    let thread: string | null = null
    let turnId = ""
    let ended = false
    let timer: NodeJS.Timeout | undefined
    let connection: AcpConnection | null = null
    try {
      connection = await this.#connection()
      const started = await connection.call<{ thread: { id: string } }>(
        "thread/start",
        { model, ephemeral: true, baseInstructions: this.#options.system, developerInstructions: "", approvalPolicy: "never", sandbox: "read-only", cwd: join(this.#home, "work") },
        askMs,
      )
      thread = started.thread.id
      let text = ""
      let thought = ""
      const usage: Usage = { input: 0, cached: 0, output: 0, thoughts: 0 }
      await new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => reject(new PrayerError("temporary", `no answer in ${answerMs / 1000} s`)), answerMs)
        this.#listeners.set(thread!, (method, { delta, turn, tokenUsage }) => {
          if (method === "lost") reject(this.#closing ? new PrayerError("cancelled", "cancelled") : new PrayerError("temporary", "Codex has ended"))
          if (method === "item/agentMessage/delta" && delta) {
            text += delta
            onText(delta)
          }
          if (method === "item/reasoning/summaryTextDelta" && delta) onThought((thought += delta))
          if (method === "thread/tokenUsage/updated" && tokenUsage) {
            const { inputTokens, cachedInputTokens, outputTokens, reasoningOutputTokens } = tokenUsage.last
            Object.assign(usage, { input: inputTokens - cachedInputTokens, cached: cachedInputTokens, output: outputTokens, thoughts: reasoningOutputTokens })
          }
          if (method !== "turn/completed" || !turn) return
          ended = true
          if (turn.status === "completed") resolve()
          else reject(codexError(turn.error?.message ?? `the turn ${turn.status}`, turn.error?.codexErrorInfo))
        })
        const input = [{ type: "text", text: this.#pleas.remind(agent, prompt), text_elements: [] }]
        connection!
          .call<{ turn: { id: string } }>("turn/start", { threadId: thread, ...(effort ? { effort } : {}), input }, askMs)
          .then(({ turn }) => (turnId = turn.id), reject)
      })
      if (!text.trim()) throw new PrayerError("temporary", "the model said nothing")
      this.#pleas.keep(agent, text, intention)
      return { text, usage }
    } catch (error) {
      throw asPrayerError(error)
    } finally {
      clearTimeout(timer)
      if (thread) {
        this.#listeners.delete(thread)
        // a turn that hangs is told to stop; when the process has gone there is nothing to leave
        if (turnId && !ended) connection?.call("turn/interrupt", { threadId: thread, turnId }, askMs).catch(() => {})
        connection?.call("thread/unsubscribe", { threadId: thread }, askMs).catch(() => {})
      }
    }
  }

  async quota(): Promise<QuotaWindow[]> {
    try {
      const connection = await this.#connection()
      const { rateLimits } = await connection.call<{ rateLimits: { primary: Window | null; secondary: Window | null } }>("account/rateLimits/read", {}, askMs)
      const windows = [rateLimits.primary, rateLimits.secondary].flatMap((window) => {
        if (!window) return []
        const minutes = window.windowDurationMins ?? 10_080
        const name = minutes >= 1440 ? `ChatGPT, ${Math.round(minutes / 1440)} days` : `ChatGPT, ${Math.round(minutes / 60)} hours`
        return [{ id: `codex-${minutes}`, name, remaining: Math.max(0, 100 - window.usedPercent), resetAt: window.resetsAt ? window.resetsAt * 1000 : Date.now() + minutes * 60_000 }]
      })
      if (!windows.length) throw new PrayerError("temporary", "Codex did not report the limits")
      return planWindows(this.#options, windows)
    } catch (error) {
      throw asPrayerError(error)
    }
  }

  author(id: string): Author {
    const { model, effort } = splitModel(id)
    return { kind: "ai", model, name: this.#names.get(model) ?? model, effort, harness: `Codex ${this.#version}`.trim() }
  }

  forget(agent: number): void {
    this.#pleas.forget(agent)
  }

  async close(): Promise<void> {
    const current = this.#current
    this.#current = null
    this.#closing = true
    await current?.then((connection) => connection.close()).catch(() => {})
    this.#closing = false
  }

  // ---

  #connection(): Promise<AcpConnection> {
    this.#current ??= this.#start().catch((error: unknown) => {
      this.#current = null
      throw error
    })
    return this.#current
  }

  async #start(): Promise<AcpConnection> {
    const { connection, version } = await connect(this.#program, this.#home)
    this.#version = version
    connection.onNotice = (method, params) => {
      const turn = params as Turn
      if (turn.threadId) this.#listeners.get(turn.threadId)?.(method, turn)
    }
    connection.onExit = () => {
      this.#current = null
      for (const listener of this.#listeners.values()) listener("lost", {})
    }
    return connection
  }
}

/** The sign-in of Codex: it gives a link and hears by itself when the browser is done. */
export class CodexLogin {
  #program: string
  #home: string
  #connection: AcpConnection | null = null
  #done: Promise<void> | null = null

  constructor(program = "codex", home = codexHome) {
    this.#program = program
    this.#home = home
  }

  /** The link to open. */
  async start(): Promise<string> {
    this.cancel()
    const { connection } = await connect(this.#program, this.#home)
    this.#connection = connection
    this.#done = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The sign-in was not finished. Start it again.")), forgottenMs).unref()
      connection.onNotice = (method, params) => {
        if (method !== "account/login/completed") return
        const { success, error } = params as { success: boolean; error: string | null }
        clearTimeout(timer)
        if (success) resolve()
        else reject(new Error(error || "The sign-in did not work. Start it again."))
      }
      connection.onExit = () => {
        clearTimeout(timer)
        reject(new Error("The sign-in has ended. Start it again."))
      }
    }).finally(() => void connection.close())
    this.#done.catch(() => {}) // finish() tells it
    const { authUrl } = await connection.call<{ authUrl: string }>("account/login/start", { type: "chatgpt" }, askMs)
    return authUrl
  }

  /** Waits for the browser. */
  finish(): Promise<void> {
    return this.#done ?? Promise.reject(new Error("The sign-in has ended. Start it again."))
  }

  cancel(): void {
    void this.#connection?.close()
    this.#connection = null
    this.#done = null
  }
}
