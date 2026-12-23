// AI-Model: claude-opus-5-6
import { execFile } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { delimiter, join } from "node:path"
import { promisify } from "node:util"
import type { Author, ModelOption, QuotaWindow } from "../../shared/types.ts"
import { dataDir, root, type PrivateConfig } from "../config.ts"
import { homeEnv, launch } from "../program.ts"
import { AcpConnection, AcpError, connectionLost } from "./acp.ts"
import { PrayerError, splitModel, type ErrorKind, type PrayerAnswer, type PrayerRequest, type Provider } from "./provider.ts"

const run = promisify(execFile)

/** After this many prayers an agent starts a new conversation, so the history stays cheap. */
const prayersPerSession = 6
/** A process keeps the memory of closed sessions, so it is replaced after this many. */
const sessionsPerProcess = 600
/** Tested on 23 Dec 2026: 100 prayers at once and 500 open sessions in one process, no errors. */
const mostAtOnce = 100
const mostAgents = 500
const processMb = 250
/** An open session takes about 1 MB, one with a few prayers about 4. */
const sessionMb = 4

interface Session {
  id: string
  process: Process
  model: string
  prayers: number
  /** The private intention this conversation remembers. */
  intention: string | null
}

interface Process {
  connection: AcpConnection
  opened: number
  running: number
  retired: boolean
}

interface Listener {
  onThought: (text: string) => void
  onText: (text: string) => void
}

interface TurnUsage {
  inputTokens?: number
  outputTokens?: number
  cachedReadTokens?: number
  thoughtTokens?: number
}

interface UsageReport {
  command?: { data?: { groups?: { buckets?: { id: string; name: string; remaining_fraction?: number; reset_time?: string }[] }[] } }
}

export function errorKind(error: unknown): ErrorKind {
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof AcpError && error.code === -32000) return "blocked"
  if (/authentication required|terms of service|suspended|PERMISSION_DENIED|not eligible|verify your (age|account)|\b40[13]\b/i.test(message)) return "blocked"
  if (/RESOURCE_EXHAUSTED|quota|usage limit|\b429\b/i.test(message)) return "quota"
  return "temporary"
}

const asPrayerError = (error: unknown) =>
  error instanceof PrayerError ? error : new PrayerError(errorKind(error), error instanceof Error ? error.message : String(error))

/**
 * Antigravity CLI over its own Agent Client Protocol server (`agy acp`). The CLI is run as it is, signs in
 * by itself and keeps its login in its own home folder; this program never reads or passes on a token.
 */
export class Antigravity implements Provider {
  readonly simulation = false
  #config: PrivateConfig
  #home = join(dataDir, "agy-home")
  #work = join(this.#home, "work")
  #log = join(dataDir, "agy-acp.log")
  #current: Promise<Process> | null = null
  #processes = new Set<Process>()
  #sessions = new Map<number, Session>()
  #listeners = new Map<string, Listener>()
  #names = new Map<string, string>()
  #version = ""
  #checked = false

  constructor(config: PrivateConfig) {
    this.#config = config
  }

  /** The folder and the environment of the monument's own login. */
  prepare(): { program: string; cwd: string; env: NodeJS.ProcessEnv } {
    const agents = join(this.#work, ".agents/agents")
    const settings = join(this.#home, ".gemini/antigravity-cli")
    mkdirSync(agents, { recursive: true })
    mkdirSync(settings, { recursive: true, mode: 0o700 })
    writeFileSync(join(agents, "supplicant.md"), readFileSync(join(root, "agents/supplicant.md")))
    const settingsFile = join(settings, "settings.json")
    const old = existsSync(settingsFile) ? (JSON.parse(readFileSync(settingsFile, "utf8")) as object) : {}
    // the subscription only: never go on with paid credits when the quota ends
    writeFileSync(settingsFile, JSON.stringify({ ...old, useG1Credits: false }, null, 2))

    const env: NodeJS.ProcessEnv = {
      ...homeEnv(this.#home),
      PATH: process.env.PATH ?? ["/usr/local/bin", "/usr/bin"].join(delimiter),
      LANG: process.env.LANG ?? "C.UTF-8",
      TERM: process.env.TERM,
      // the login stays in this home instead of the desktop keyring, which belongs to the everyday account
      AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1",
      SSH_TTY: "1",
      AGY_CLI_DISABLE_AUTO_UPDATE: "true",
    }
    for (const key of ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "https_proxy", "http_proxy", "no_proxy"]) {
      if (process.env[key]) env[key] = process.env[key]
    }
    return { program: this.#config.agy, cwd: this.#work, env }
  }

  capacity(): { agents: number; atOnce: number } {
    const used = this.#processes.size ? this.#sessions.size * sessionMb + processMb : 0
    // not freemem(): on macOS it leaves out what the system would give back at once, and hardly anything remains
    const spare = (process.availableMemory() / 1e6) * 0.5 + used
    return { agents: Math.max(1, Math.min(mostAgents, Math.floor((spare - processMb) / sessionMb))), atOnce: mostAtOnce }
  }

  async open(): Promise<ModelOption[]> {
    const process = await this.#process()
    try {
      const { sessionId, models } = await this.#newSession(process)
      await process.connection.call("session/close", { sessionId }, 10_000)
      const options = models.availableModels.map(({ modelId, name }) => ({ id: modelId, name }))
      this.#checkAccount(options)
      return options
    } catch (error) {
      throw asPrayerError(error)
    }
  }

  async pray(request: PrayerRequest): Promise<PrayerAnswer> {
    let session: Session | undefined
    try {
      session = await this.#session(request)
      const { process, id } = session
      process.running++
      let text = ""
      this.#listeners.set(id, {
        onThought: request.onThought,
        onText: (piece) => {
          text += piece
          request.onText(piece)
        },
      })
      try {
        const answer = await process.connection.call<{ stopReason: string; usage?: TurnUsage }>(
          "session/prompt",
          { sessionId: id, prompt: [{ type: "text", text: request.prompt }] },
          180_000,
        )
        if (answer.stopReason === "cancelled") throw new PrayerError("cancelled", "cancelled")
        if (answer.stopReason !== "end_turn") throw new PrayerError("temporary", `the model stopped: ${answer.stopReason}`)
        if (!text.trim()) throw new PrayerError("temporary", "the model said nothing")
        session.prayers++
        const usage = answer.usage ?? {}
        return {
          text,
          usage: {
            input: usage.inputTokens ?? 0,
            cached: usage.cachedReadTokens ?? 0,
            output: usage.outputTokens ?? 0,
            thoughts: usage.thoughtTokens ?? 0,
          },
        }
      } finally {
        this.#listeners.delete(id)
        process.running--
        void this.#endIfDone(process)
      }
    } catch (error) {
      // the next prayer starts clean, and a turn that hangs is told to stop
      if (session && this.#sessions.get(request.agent) === session) this.#drop(request.agent, true)
      throw asPrayerError(error)
    }
  }

  async quota(): Promise<QuotaWindow[]> {
    const { program, cwd, env } = this.prepare()
    try {
      const { stdout } = await run(...launch(program, ["usage", "--json"]), { cwd, env, timeout: 40_000, windowsHide: true })
      return parseUsage(stdout)
    } catch (error) {
      throw asPrayerError(error)
    }
  }

  author(id: string): Author {
    const { model, effort } = splitModel(id)
    const name = (this.#names.get(id) ?? model).replace(/ \([^)]*\)$/, "")
    return { kind: "ai", model, name, effort, harness: `Antigravity CLI ${this.#version}`.trim() }
  }

  forget(agent: number): void {
    this.#drop(agent, false)
  }

  async close(): Promise<void> {
    const all = [...this.#processes]
    this.#current = null
    this.#sessions.clear()
    this.#processes.clear()
    await Promise.all(all.map((process) => process.connection.close()))
  }

  // ---

  #process(): Promise<Process> {
    this.#current ??= this.#start().catch((error: unknown) => {
      this.#current = null
      throw asPrayerError(error)
    })
    return this.#current
  }

  async #start(): Promise<Process> {
    const { program, cwd, env } = this.prepare()
    rmSync(this.#log, { force: true })
    this.#checked = false
    await this.#cleanUp()
    const connection = new AcpConnection(program, ["acp", "--agent", "supplicant", "--log-file", this.#log], { cwd, env })
    const process: Process = { connection, opened: 0, running: 0, retired: false }
    this.#processes.add(process)
    connection.onUpdate = (session, update) => this.#update(session, update)
    connection.onExit = () => {
      this.#processes.delete(process)
      if (!process.retired) this.#current = null
      for (const [agent, session] of this.#sessions) if (session.process === process) this.#sessions.delete(agent)
    }
    const { agentInfo } = await connection.call<{ agentInfo?: { version?: string } }>(
      "initialize",
      { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: "orans", version: "0.1.0" } },
      30_000,
    )
    this.#version = agentInfo?.version ?? ""
    return process
  }

  #newSession(process: Process) {
    process.opened++
    return process.connection.call<{ sessionId: string; models: { currentModelId: string; availableModels: { modelId: string; name: string }[] } }>(
      "session/new",
      { cwd: this.#work, mcpServers: [] },
      60_000,
    )
  }

  async #session({ agent, model, intention }: PrayerRequest): Promise<Session> {
    let session = this.#sessions.get(agent)
    // a removed or another intention must not come back in a prayer that is not marked as private
    const knows = session?.intention ?? null
    if (session && (session.prayers >= prayersPerSession || session.process.retired || (knows !== null && knows !== intention))) {
      this.#drop(agent, false)
      session = undefined
    }
    if (!session) {
      let process = await this.#process()
      if (process.opened >= sessionsPerProcess) {
        process.retired = true
        this.#current = null
        void this.#endIfDone(process)
        process = await this.#process()
      }
      const { sessionId, models } = await this.#newSession(process)
      this.#checkAccount(models.availableModels.map(({ modelId, name }) => ({ id: modelId, name })))
      session = { id: sessionId, process, model: models.currentModelId, prayers: 0, intention }
      this.#sessions.set(agent, session)
    }
    session.intention = intention
    if (session.model !== model) {
      await session.process.connection.call("session/set_model", { sessionId: session.id, modelId: model }, 30_000)
      session.model = model
    }
    return session
  }

  /** The CLI writes the signed-in address to its log. Compared once per process. */
  #checkAccount(models: ModelOption[]): void {
    for (const { id, name } of models) this.#names.set(id, name)
    if (this.#checked) return
    const { account, neverOffered } = this.#config
    const wrong = models.find(({ id }) => neverOffered.some((word) => id.includes(word)))
    if (wrong) throw new PrayerError("blocked", `This is not the account of the monument: it offers ${wrong.name}. Run npm run login.`)
    if (account) {
      const log = existsSync(this.#log) ? readFileSync(this.#log, "utf8") : ""
      const signedIn = [...log.matchAll(/authenticated successfully as (\S+)/g)].at(-1)?.[1]
      if (!signedIn) throw new PrayerError("blocked", "Could not see which account Antigravity CLI is signed in to. Run npm run doctor.")
      if (signedIn.toLowerCase() !== account.toLowerCase()) {
        throw new PrayerError("blocked", "Antigravity CLI is signed in to another account. Run npm run login.")
      }
    }
    this.#checked = true
  }

  #update(session: string, update: Record<string, unknown>): void {
    const listener = this.#listeners.get(session)
    const text = (update.content as { text?: string } | undefined)?.text
    if (!listener || !text) return
    if (update.sessionUpdate === "agent_message_chunk") listener.onText(text)
    if (update.sessionUpdate === "agent_thought_chunk") listener.onThought(text)
  }

  #drop(agent: number, cancel: boolean): void {
    const session = this.#sessions.get(agent)
    if (!session) return
    this.#sessions.delete(agent)
    const { connection } = session.process
    if (cancel) connection.notify("session/cancel", { sessionId: session.id })
    connection.call("session/close", { sessionId: session.id }, 10_000).catch((error: unknown) => {
      if (!(error instanceof AcpError && error.code === connectionLost)) console.error("session/close:", error)
    })
  }

  async #endIfDone(process: Process): Promise<void> {
    if (!process.retired || process.running > 0) return
    await process.connection.close()
  }

  /** The CLI saves every conversation, about half a megabyte each. The prayers themselves are in our own store. */
  async #cleanUp(): Promise<void> {
    const { program, cwd, env } = this.prepare()
    const args = ["conversations", "clean", "--older-than", "1h", "--keep-recent", String(this.#sessions.size * 2), "--yes"]
    try {
      await run(...launch(program, args), { cwd, env, timeout: 60_000, windowsHide: true })
    } catch (error) {
      console.error("Could not clean up old conversations:", error instanceof Error ? error.message : error)
    }
  }
}

export function parseUsage(json: string): QuotaWindow[] {
  const report = JSON.parse(json) as UsageReport
  const buckets = (report.command?.data?.groups ?? []).flatMap((group) => group.buckets ?? []).filter(({ id }) => id.startsWith("gemini-"))
  const windows = buckets.map(({ id, name, remaining_fraction, reset_time }) => ({
    id,
    name: name.replace(/ Remaining$/, ""),
    remaining: (remaining_fraction ?? 0) * 100,
    resetAt: Date.parse(reset_time ?? ""),
  }))
  if (!windows.length || windows.some(({ resetAt }) => Number.isNaN(resetAt))) {
    throw new PrayerError("temporary", "Antigravity CLI did not report the quota")
  }
  return windows
}
