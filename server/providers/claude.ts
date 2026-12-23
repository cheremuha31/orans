// AI-Model: claude-opus-5-6
import { spawn, type ChildProcess } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { createInterface } from "node:readline"
import type { Author, ModelOption, QuotaWindow, Usage } from "../../shared/types.ts"
import { dataDir } from "../config.ts"
import { launch } from "../program.ts"
import { cleanEnv, planWindows, Pleas, type PlanOptions } from "./plan.ts"
import { PrayerError, splitModel, type ErrorKind, type PrayerAnswer, type PrayerRequest, type Provider } from "./provider.ts"

const answerMs = 180_000
const askMs = 40_000
const efforts = ["low", "medium", "high"]
const signIn = "Claude Code is not signed in to a Claude plan. Run claude in a terminal, sign in, and try again."

interface Line {
  type?: string
  event?: { type?: string; message?: { model?: string }; delta?: { type?: string; text?: string; thinking?: string } }
  rate_limit_info?: { status?: string; isUsingOverage?: boolean }
  is_error?: boolean
  result?: string
  usage?: { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number; output_tokens_details?: { thinking_tokens?: number } }
  response?: { request_id?: string; subtype?: string; error?: string; response?: unknown }
}

interface Hello {
  models?: { value: string; resolvedModel?: string; description?: string; supportedEffortLevels?: string[] }[]
  claude_code_version?: string
}

interface Limit {
  utilization?: number | null
  utilization_precise?: number | null
  resets_at?: string | null
}

function claudeError(message: string): PrayerError {
  const kind: ErrorKind = /usage limit|limit reached|hit your .*limit|out of .*credits/i.test(message)
    ? "quota"
    : /log ?in|authenticat|OAuth|\b40[13]\b|not available|ENOENT/i.test(message)
      ? "blocked"
      : "temporary"
  return new PrayerError(kind, message)
}

/** "claude-haiku-5-5" is "Claude Haiku 5.5". */
const nameOf = (model: string) =>
  model
    .replace(/-\d{8}$/, "")
    .replace(/(\d)-(?=\d)/g, "$1.")
    .replace(/-/g, " ")
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())

/** Claude Code as it is, with the everyday login of the owner. Every prayer is one run of it, without tools and settings. */
export class Claude implements Provider {
  readonly simulation = false
  #program: string
  #options: PlanOptions
  #work = join(dataDir, "claude-work")
  #pleas = new Pleas()
  #running = new Set<ChildProcess>()
  #version = ""

  constructor(options: PlanOptions, program = "claude") {
    this.#options = options
    this.#program = program
  }

  /** Each prayer is a process of about 150 MB. */
  capacity() {
    return { agents: 500, atOnce: 3 }
  }

  async open(): Promise<ModelOption[]> {
    const [hello] = await this.#ask()
    this.#version = hello.claude_code_version ?? ""
    const options = new Map<string, ModelOption>()
    for (const { value, resolvedModel = value, description = "", supportedEffortLevels = [] } of hello.models ?? []) {
      if (/usage credits/i.test(description)) continue // those cost money on top of the plan
      const levels = efforts.filter((effort) => supportedEffortLevels.includes(effort))
      for (const effort of levels.length ? levels : [""]) {
        const id = effort ? `${resolvedModel}-${effort}` : resolvedModel
        options.set(id, { id, name: nameOf(resolvedModel) + (effort && ` (${effort[0].toUpperCase()}${effort.slice(1)})`) })
      }
    }
    if (!options.size) throw new PrayerError("blocked", "Claude Code offers no models")
    return [...options.values()]
  }

  async pray({ agent, model: id, prompt, intention, onThought, onText }: PrayerRequest): Promise<PrayerAnswer> {
    const { model, effort } = splitModel(id)
    const args = ["--model", model, ...(effort ? ["--effort", effort] : []), "--system-prompt", this.#options.system, "--include-partial-messages"]
    let text = ""
    let thought = ""
    let said = model
    let end: Line | null = null
    let paid = false
    await this.#run(args, this.#pleas.remind(agent, prompt), answerMs, (line) => {
      if (line.type === "result") end = line
      if (line.rate_limit_info?.isUsingOverage) paid = true
      const { message, delta } = line.event ?? {}
      if (message?.model) said = message.model
      if (delta?.type === "thinking_delta" && delta.thinking) onThought((thought += delta.thinking))
      if (delta?.type === "text_delta" && delta.text) {
        text += delta.text
        onText(delta.text)
      }
    })
    const { is_error, result = "", usage = {} } = (end ?? {}) as Line
    if (!end) throw new PrayerError("temporary", "Claude Code ended without an answer")
    if (is_error) throw claudeError(result || "Claude Code failed")
    if (paid) throw new PrayerError("quota", "The plan is spent, and paid usage has begun")
    if (!text.trim()) throw new PrayerError("temporary", "the model said nothing")
    this.#pleas.keep(agent, text, intention)
    const counted: Usage = {
      input: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
      cached: usage.cache_read_input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      thoughts: usage.output_tokens_details?.thinking_tokens ?? 0,
    }
    return { text, usage: counted, by: { ...this.author(id), model: said, name: nameOf(said) } }
  }

  async quota(): Promise<QuotaWindow[]> {
    return (await this.#ask())[1]
  }

  author(id: string): Author {
    const { model, effort } = splitModel(id)
    return { kind: "ai", model, name: nameOf(model), effort, harness: `Claude Code ${this.#version}`.trim() }
  }

  forget(agent: number): void {
    this.#pleas.forget(agent)
  }

  async close(): Promise<void> {
    for (const child of this.#running) child.kill()
  }

  // ---

  /** The models and the limits, over the control protocol. No model runs, so nothing is spent. */
  async #ask(): Promise<[Hello, QuotaWindow[]]> {
    const answers = new Map<string, unknown>()
    const requests = [{ subtype: "initialize" }, { subtype: "get_usage", skip_behaviors: true }]
    const input = requests.map((request) => JSON.stringify({ type: "control_request", request_id: request.subtype, request }) + "\n").join("")
    await this.#run(["--input-format", "stream-json"], input, askMs, ({ type, response }, finish) => {
      if (type !== "control_response" || !response?.request_id) return
      if (response.subtype !== "success") throw claudeError(response.error ?? "Claude Code did not answer")
      answers.set(response.request_id, response.response)
      if (answers.size === requests.length) finish()
    })
    const limits = answers.get("get_usage") as { rate_limits_available?: boolean; rate_limits?: Record<string, Limit | null> | null } | undefined
    if (!answers.has("initialize") || !limits) throw new PrayerError("temporary", "Claude Code did not answer")
    if (!limits.rate_limits_available) throw new PrayerError("blocked", signIn)
    const windows = Object.entries({ five_hour: "Claude, five hours", seven_day: "Claude, week" }).flatMap(([id, name]) => {
      const limit = limits.rate_limits?.[id]
      const used = limit?.utilization_precise ?? limit?.utilization
      if (used == null) return []
      // a window that nobody has used yet has no end
      const resetAt = limit?.resets_at ? Date.parse(limit.resets_at) : Date.now() + (id === "five_hour" ? 5 : 168) * 3_600_000
      return [{ id, name, remaining: Math.max(0, 100 - used), resetAt }]
    })
    // without them nothing would stop the prayers before the owner's work suffers
    if (!windows.length) throw new PrayerError("temporary", "Claude Code did not report the limits")
    return [answers.get("initialize") as Hello, planWindows(this.#options, windows)]
  }

  /** `finish` ends the process when everything has been heard. */
  #run(args: string[], input: string, limitMs: number, onLine: (line: Line, finish: () => void) => void): Promise<void> {
    mkdirSync(this.#work, { recursive: true })
    const common = ["-p", "--output-format", "stream-json", "--verbose", "--tools", "", "--safe-mode", "--strict-mcp-config", "--no-session-persistence"]
    const env = cleanEnv(/^(CLAUDE|ANTHROPIC)/, ["CLAUDE_CONFIG_DIR"])
    const child = spawn(...launch(this.#program, [...common, ...args]), { cwd: this.#work, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true })
    this.#running.add(child)
    return new Promise((resolve, reject) => {
      let problem: PrayerError | null = null
      let stderr = ""
      let finished = false
      const fail = (error: PrayerError) => {
        problem ??= error
        child.kill()
      }
      const finish = () => {
        finished = true
        child.stdin.end()
      }
      const timer = setTimeout(() => fail(new PrayerError("temporary", `no answer in ${limitMs / 1000} s`)), limitMs)
      child.stdin.on("error", () => {}) // the exit tells more
      child.stderr.setEncoding("utf8").on("data", (piece: string) => (stderr = (stderr + piece).slice(-2000)))
      createInterface({ input: child.stdout }).on("line", (line) => {
        try {
          if (line.startsWith("{")) onLine(JSON.parse(line) as Line, finish)
        } catch (error) {
          fail(error instanceof PrayerError ? error : new PrayerError("temporary", `Claude Code: ${String(error)}`))
        }
      })
      child.once("error", (error) => (problem ??= claudeError(error.message)))
      child.once("close", (code, signal) => {
        clearTimeout(timer)
        this.#running.delete(child)
        if (problem) reject(problem)
        else if (signal && !finished) reject(new PrayerError("cancelled", "cancelled"))
        // a failed run still tells the reason in its last line
        else if (code && stderr.trim() && !finished) reject(claudeError(stderr.trim()))
        else resolve()
      })
      if (args.includes("--input-format")) child.stdin.write(input)
      else child.stdin.end(input)
    })
  }
}
