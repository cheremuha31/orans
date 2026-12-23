// AI-Model: claude-opus-5-6
import { spawn, type ChildProcess } from "node:child_process"
import { launch } from "../program.ts"
import type { Antigravity } from "./antigravity.ts"

const linkMs = 30_000
const finishMs = 60_000
/** Nobody waits for a forgotten sign-in for ever. */
const forgottenMs = 15 * 60_000

/** `agy acp --login` without a terminal: it prints a Google link and reads the code that the page shows after it. */
export class AntigravityLogin {
  #provider: Pick<Antigravity, "prepare">
  #child: ChildProcess | null = null
  #output = ""

  constructor(provider: Pick<Antigravity, "prepare">) {
    this.#provider = provider
  }

  /** The link to open. */
  start(): Promise<string> {
    this.cancel()
    const { program, cwd, env } = this.#provider.prepare()
    const child = spawn(...launch(program, ["acp", "--login"]), { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true })
    this.#child = child
    this.#output = ""
    child.stdin.on("error", () => {}) // the exit tells more
    const forgotten = setTimeout(() => child.kill(), forgottenMs).unref()
    child.once("close", () => clearTimeout(forgotten))
    return new Promise((resolve, reject) => {
      const fail = (reason: string) => {
        clearTimeout(timer)
        if (this.#child === child) this.cancel()
        reject(new Error(reason))
      }
      const timer = setTimeout(() => fail("Antigravity CLI gave no sign-in link"), linkMs)
      const read = (text: string) => {
        if (this.#child !== child) return
        this.#output += text
        const link = this.#output.match(/https:\/\/accounts\.google\.com\/\S+(?=\s)/)?.[0]
        if (!link) return
        clearTimeout(timer)
        resolve(link)
      }
      child.stdout.setEncoding("utf8").on("data", read)
      child.stderr.setEncoding("utf8").on("data", read)
      child.once("error", (error) => fail(error.message))
      child.once("close", () => fail(this.#lastLine()))
    })
  }

  /** `code`: what Google shows after the sign-in, or the whole address of that page. */
  finish(code: string): Promise<void> {
    const child = this.#child
    if (!child || child.exitCode !== null) return Promise.reject(new Error("The sign-in has ended. Start it again."))
    this.#output = ""
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => child.kill(), finishMs)
      child.once("close", (status) => {
        clearTimeout(timer)
        if (this.#child === child) this.#child = null
        if (status === 0) resolve()
        else reject(new Error(this.#lastLine()))
      })
      child.stdin!.end(code.trim() + "\n")
    })
  }

  cancel(): void {
    this.#child?.kill()
    this.#child = null
  }

  #lastLine(): string {
    return this.#output.trim().split("\n").at(-1) || "The sign-in did not work. Start it again."
  }
}
