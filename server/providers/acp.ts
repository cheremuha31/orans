// AI-Model: claude-opus-5-6
import { spawn, type ChildProcess } from "node:child_process"
import { createInterface } from "node:readline"
import { launch } from "../program.ts"

export class AcpError extends Error {
  readonly code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

interface Message {
  id?: number | string
  method?: string
  params?: { sessionId?: string; update?: Record<string, unknown> }
  result?: unknown
  error?: { code: number; message: string; data?: unknown }
}

interface Waiting {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

/** The code of an AcpError that did not come from the agent. */
export const connectionLost = 1
export const timedOut = 2

/** A client of the Agent Client Protocol: JSON-RPC lines over the pipes of one process. */
export class AcpConnection {
  onUpdate: (session: string, update: Record<string, unknown>) => void = () => {}
  /** Everything else that is told without a question, for servers that speak alike. */
  onNotice: (method: string, params: unknown) => void = () => {}
  onExit: () => void = () => {}
  #child: ChildProcess
  #waiting = new Map<number, Waiting>()
  #lastId = 0
  #stderr = ""
  #gone = false

  constructor(program: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }) {
    this.#child = spawn(...launch(program, args), { ...options, stdio: ["pipe", "pipe", "pipe"], windowsHide: true })
    this.#child.stdin!.on("error", () => {}) // the exit tells more
    this.#child.stderr!.setEncoding("utf8").on("data", (text: string) => (this.#stderr = (this.#stderr + text).slice(-2000)))
    createInterface({ input: this.#child.stdout! }).on("line", (line) => this.#read(line))
    this.#child.once("error", (error) => this.#lost(error.message))
    this.#child.once("close", (code, signal) => this.#lost(this.#stderr.trim() || `the agent process ended with ${code ?? signal}`))
  }

  call<T>(method: string, params: unknown, timeoutMs: number): Promise<T> {
    if (this.#gone) return Promise.reject(new AcpError(connectionLost, "the agent process has ended"))
    const id = ++this.#lastId
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#waiting.delete(id)
        reject(new AcpError(timedOut, `${method}: no answer in ${timeoutMs / 1000} s`))
      }, timeoutMs)
      this.#waiting.set(id, { resolve: resolve as (value: unknown) => void, reject, timer })
      this.#send({ id, method, params })
    })
  }

  notify(method: string, params: unknown): void {
    if (!this.#gone) this.#send({ method, params })
  }

  /** Lets the process finish, then insists. */
  close(): Promise<void> {
    if (this.#gone) return Promise.resolve()
    return new Promise((done) => {
      const hard = setTimeout(() => this.#child.kill("SIGKILL"), 3000)
      this.#child.once("close", () => {
        clearTimeout(hard)
        done()
      })
      this.#child.stdin!.end()
      this.#child.kill("SIGTERM")
    })
  }

  #send(message: object): void {
    this.#child.stdin!.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n")
  }

  #read(line: string): void {
    let message: Message
    try {
      message = JSON.parse(line) as Message
    } catch {
      return // not a protocol line
    }
    if (message.method === "session/update") {
      const { sessionId, update } = message.params ?? {}
      if (sessionId && update) this.onUpdate(sessionId, update)
      return
    }
    if (message.method) {
      if (message.id === undefined) return this.onNotice(message.method, message.params)
      // the agents have no tools, so nothing they ask for is allowed
      if (message.method === "session/request_permission") this.#send({ id: message.id, result: { outcome: { outcome: "cancelled" } } })
      else this.#send({ id: message.id, error: { code: -32601, message: "not supported" } })
      return
    }
    const waiting = this.#waiting.get(message.id as number)
    if (!waiting) return
    this.#waiting.delete(message.id as number)
    clearTimeout(waiting.timer)
    if (message.error) {
      const details = message.error.data === undefined ? "" : ` ${JSON.stringify(message.error.data)}`
      waiting.reject(new AcpError(message.error.code, message.error.message + details))
    } else waiting.resolve(message.result)
  }

  #lost(reason: string): void {
    if (this.#gone) return
    this.#gone = true
    for (const { reject, timer } of this.#waiting.values()) {
      clearTimeout(timer)
      reject(new AcpError(connectionLost, reason))
    }
    this.#waiting.clear()
    this.onExit()
  }
}
