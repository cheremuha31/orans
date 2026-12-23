#!/usr/bin/env node
// AI-Model: claude-opus-5-6
/** Stands in for Antigravity CLI in tests: the same protocol, no AI. FAKE_* comes through the settings file, see acp.test.ts. */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createInterface } from "node:readline"

const args = process.argv.slice(2)
const behaviour = join(process.env.HOME!, "fake.json")
const { signedIn = "monk@example.com", models = ["gemini-helium-low", "gemini-helium-high"], prompt = "answer" } = (
  existsSync(behaviour) ? JSON.parse(readFileSync(behaviour, "utf8")) : {}
) as { signedIn?: string; models?: string[]; prompt?: "answer" | "die" | "quota" }

if (args[0] === "usage") {
  const bucket = { id: "gemini-weekly", name: "Weekly Limit Remaining", remaining_fraction: 0.5, reset_time: "2099-01-01T00:00:00Z" }
  console.log(JSON.stringify({ command: { data: { groups: [{ buckets: [bucket] }] } } }))
}

if (args[0] === "acp") {
  const send = (message: object) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n")
  const chosen = new Map<string, string>()
  let sessions = 0
  createInterface({ input: process.stdin }).on("line", (line) => {
    const { id, method, params } = JSON.parse(line) as { id: number; method: string; params: Record<string, unknown> }
    const sessionId = params.sessionId as string
    const update = (kind: string, text: string) =>
      send({ method: "session/update", params: { sessionId, update: { sessionUpdate: kind, content: { type: "text", text } } } })
    if (method === "initialize") send({ id, result: { protocolVersion: 1, agentInfo: { version: "0.0.1" } } })
    if (method === "session/new") {
      writeFileSync(args[args.indexOf("--log-file") + 1], `I1 OAuth: authenticated successfully as ${signedIn}\n`)
      const session = `s${++sessions}`
      chosen.set(session, models[0])
      send({
        id,
        result: { sessionId: session, models: { currentModelId: models[0], availableModels: models.map((modelId) => ({ modelId, name: `${modelId} (Low)` })) } },
      })
    }
    if (method === "session/set_model") {
      chosen.set(sessionId, params.modelId as string)
      send({ id, result: {} })
    }
    if (method === "session/close") send({ id, result: {} })
    if (method === "session/prompt") {
      if (prompt === "die") process.exit(3)
      if (prompt === "quota") return send({ id, error: { code: -32603, message: "RESOURCE_EXHAUSTED" } })
      update("agent_thought_chunk", "a thought")
      update("agent_message_chunk", `${sessionId} `)
      setTimeout(() => {
        update("agent_message_chunk", chosen.get(sessionId)!)
        send({ id, result: { stopReason: "end_turn", usage: { inputTokens: 600, outputTokens: 90, cachedReadTokens: 0, thoughtTokens: 10 } } })
      }, 20)
    }
  })
  process.stdin.on("end", () => process.exit(0))
}
