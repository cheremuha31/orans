#!/usr/bin/env node
// AI-Model: claude-opus-5-6
/** Stands in for Claude Code and Codex in tests: the same lines, no AI. What it was given is written to asked.jsonl beside behaviour.json. */
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { createInterface } from "node:readline"
import { text as readAll } from "node:stream/consumers"

const args = process.argv.slice(2)
const home = process.env.CODEX_HOME ?? process.env.CLAUDE_CONFIG_DIR!
const behaviour = join(home, "behaviour.json")
const { signedIn = true, used = 30, prompt = "answer" } = (existsSync(behaviour) ? JSON.parse(readFileSync(behaviour, "utf8")) : {}) as {
  signedIn?: boolean
  used?: number
  prompt?: "answer" | "quota" | "paid" | "hang" | "die"
}
const send = (message: object) => process.stdout.write(JSON.stringify(message) + "\n")
const keep = (asked: object) => appendFileSync(join(dirname(behaviour), "asked.jsonl"), JSON.stringify({ ...asked, key: process.env[args[0] === "app-server" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"] ?? null }) + "\n")
const lines = (hear: (message: { id: number; method: string; params: Record<string, unknown>; request_id: string; request: { subtype: string } }) => void) =>
  createInterface({ input: process.stdin }).on("line", (line) => hear(JSON.parse(line)))
const pieces = ["Пусть поймут ", "сразу\n\nОдна ", "строка."]

if (args[0] === "app-server") {
  let threads = 0
  lines(({ id, method, params }) => {
    if (method === "initialize") send({ id, result: { userAgent: "orans/0.0.1 (test)" } })
    if (method === "account/read") send({ id, result: { account: signedIn ? { type: "chatgpt" } : null } })
    if (method === "account/login/start") {
      send({ id, result: { type: "chatgpt", loginId: "1", authUrl: "https://auth.openai.com/x" } })
      setTimeout(() => send({ method: "account/login/completed", params: { loginId: "1", success: signedIn, error: signedIn ? null : "refused" } }), 20)
    }
    if (method === "account/rateLimits/read") {
      const resetsAt = 4_000_000_000
      send({ id, result: { rateLimits: { primary: { usedPercent: used, windowDurationMins: 300, resetsAt }, secondary: { usedPercent: 10, windowDurationMins: 10_080, resetsAt } } } })
    }
    if (method === "model/list") {
      const effort = ["low", "high", "ultra"].map((reasoningEffort) => ({ reasoningEffort }))
      const model = (name: string, hidden: boolean) => ({ model: name, displayName: name.toUpperCase().replace("LUNA", "Luna"), hidden, supportedReasoningEfforts: effort })
      send({ id, result: { data: [model("gpt-6-luna", false), model("gpt-secret", true)] } })
    }
    if (method === "thread/start") send({ id, result: { thread: { id: `t${++threads}` } } })
    if (method === "thread/start" || method === "turn/start" || method === "turn/interrupt") keep({ method, params })
    if (method === "turn/start") {
      const { threadId } = params
      send({ id, result: { turn: { id: "u" } } })
      if (prompt === "die") process.exit(3)
      if (prompt === "hang") return
      const end = (status: string, error: object | null) => send({ method: "turn/completed", params: { threadId, turn: { status, error } } })
      if (prompt === "quota") return end("failed", { message: "You've hit your usage limit", codexErrorInfo: "usageLimitExceeded" })
      for (const delta of pieces) send({ method: "item/agentMessage/delta", params: { threadId, delta } })
      send({ method: "thread/tokenUsage/updated", params: { threadId, tokenUsage: { last: { inputTokens: 500, cachedInputTokens: 200, outputTokens: 60, reasoningOutputTokens: 5 } } } })
      end("completed", null)
    }
  })
} else if (args.includes("--input-format")) {
  const window = (utilization: number) => ({ utilization, utilization_precise: utilization, resets_at: "2099-01-01T00:00:00Z" })
  const efforts = { supportedEffortLevels: ["low", "high", "max"] }
  const answers: Record<string, object> = {
    initialize: {
      claude_code_version: "0.0.1",
      models: [
        { value: "default", resolvedModel: "claude-haiku-5-5", description: "Haiku", ...efforts },
        { value: "haiku", resolvedModel: "claude-haiku-5-5", description: "Haiku", ...efforts },
        { value: "fable", resolvedModel: "claude-fable-5-2", description: "Requires usage credits", ...efforts },
      ],
    },
    get_usage: { rate_limits_available: signedIn, rate_limits: { five_hour: window(used), seven_day: window(10), seven_day_opus: null } },
  }
  lines(({ request_id, request }) => send({ type: "control_response", response: { subtype: "success", request_id, response: answers[request.subtype] } }))
} else {
  keep({ args, prompt: await readAll(process.stdin) })
  const event = (value: object) => send({ type: "stream_event", event: value })
  if (prompt === "die") {
    console.error("Segmentation fault")
    process.exit(3)
  }
  if (prompt === "hang") setInterval(() => {}, 1000)
  else if (prompt === "quota") {
    send({ type: "result", is_error: true, result: "You've hit your session limit · resets 3pm" })
    process.exitCode = 1
  } else {
    event({ type: "message_start", message: { model: "claude-haiku-5-5" } })
    for (const text of pieces) event({ type: "content_block_delta", delta: { type: "text_delta", text } })
    send({ type: "rate_limit_event", rate_limit_info: { status: "allowed", isUsingOverage: prompt === "paid" } })
    send({ type: "result", is_error: false, usage: { input_tokens: 2, cache_creation_input_tokens: 298, cache_read_input_tokens: 200, output_tokens: 60, output_tokens_details: { thinking_tokens: 5 } } })
  }
}
