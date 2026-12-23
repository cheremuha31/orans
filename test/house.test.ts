// AI-Model: claude-opus-5-6
import assert from "node:assert/strict"
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type IncomingMessage } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { House, type SourceConfig } from "../server/house.ts"
import { Intentions } from "../server/intentions.ts"
import { readProvenance } from "../server/provenance.ts"
import { AntigravityLogin } from "../server/providers/login.ts"
import { OpenAi } from "../server/providers/openai.ts"
import { PrayerError } from "../server/providers/provider.ts"
import { Simulation } from "../server/providers/simulation.ts"
import { Store } from "../server/store.ts"
import type { OransEvent } from "../shared/types.ts"

const key = "a-key-that-is-good"

/** Stands in for OpenRouter: the same answers, no AI. */
async function fakeRouter(t: TestContext) {
  const asked: { model?: string; models?: string[]; messages: { role: string; content: string }[] }[] = []
  const fake = { asked, used: 10, fail: null as null | { status: number; message: string }, cut: false, url: "" }
  const free = { prompt: "0", completion: "0" }
  const text = { output_modalities: ["text"] }
  const read = async (request: IncomingMessage) => {
    let body = ""
    for await (const piece of request) body += String(piece)
    return JSON.parse(body) as (typeof asked)[number]
  }
  const server = createServer(async (request, response) => {
    const json = (value: unknown, status = 200) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value))
    if (request.url === "/models") {
      return json({
        data: [
          { id: "maker/paid", name: "Maker: Paid", pricing: { prompt: "0.1", completion: "0.1" }, architecture: text },
          { id: "maker/music", name: "Music", pricing: { ...free, request: "0.1" }, architecture: { output_modalities: ["text", "audio"] } },
          { id: "maker/good:free", name: "Maker: Good (free)", pricing: free, architecture: text },
          { id: "openrouter/free", name: "Free Models Router", pricing: free, architecture: text },
        ],
      })
    }
    if (request.headers.authorization !== `Bearer ${key}`) return json({ error: { message: "User not found", code: 401 } }, 401)
    if (request.url === "/key") return json({ data: { free_model_daily_requests: { used: fake.used, limit: 50, remaining: 50 - fake.used } } })
    asked.push(await read(request))
    if (fake.fail) return json({ error: { message: fake.fail.message } }, fake.fail.status)
    response.writeHead(200, { "content-type": "text/event-stream" })
    const send = (value: object) => response.write(`data: ${JSON.stringify({ model: "maker/good-20260816:free", ...value })}\n\n`)
    response.write(": OPENROUTER PROCESSING\n\n")
    send({ choices: [{ delta: { reasoning: "hm" } }] })
    send({ choices: [{ delta: { content: "Пусть будет " } }] })
    send({ choices: [{ delta: { content: `тихо ${asked.length}\n\nОдна строка.` }, finish_reason: fake.cut ? null : "stop" }] })
    if (!fake.cut) send({ choices: [], usage: { prompt_tokens: 300, completion_tokens: 50, completion_tokens_details: { reasoning_tokens: 9 } } })
    response.end("data: [DONE]\n\n")
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  t.after(() => (server.closeAllConnections(), server.close()))
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return fake
}

const is = (kind: string) => (error: unknown) => error instanceof PrayerError && error.kind === kind

test("only free models are offered, and the one that answered signs", async (t) => {
  const fake = await fakeRouter(t)
  const provider = new OpenAi({ kind: "openrouter", system: "You pray.", url: fake.url, key, said: () => 0 })
  assert.deepEqual((await provider.open()).map(({ id }) => id), ["maker/good:free", "openrouter/free"])

  const heard = { text: "", thought: "" }
  const pray = (intention: string | null = null) =>
    provider.pray({ agent: 1, model: "maker/good:free", prompt: "Sphere: Sleep", intention, onText: (piece) => (heard.text += piece), onThought: (thought) => (heard.thought = thought) })
  const { text, usage, by } = await pray()
  assert.equal(text, heard.text)
  assert.equal(text, "Пусть будет тихо 1\n\nОдна строка.")
  assert.equal(heard.thought, "hm")
  assert.deepEqual(usage, { input: 300, cached: 0, output: 50, thoughts: 9 })
  assert.deepEqual([by?.name, by?.model, by?.harness], ["Maker: Good", "maker/good-20260816:free", "OpenRouter"])
  assert.deepEqual(fake.asked[0].models, ["maker/good:free", "openrouter/free"])
  assert.equal(fake.asked[0].messages[0].content, "You pray.")

  await pray("the exam")
  await pray()
  assert.match(fake.asked[2].messages[1].content, /тихо 1/, "an earlier plea is not to be repeated")
  assert.doesNotMatch(fake.asked[2].messages[1].content, /тихо 2/, "but a private one is not told")

  const [window] = await provider.quota()
  assert.deepEqual([window.remaining, window.perPrayer], [80, 2])
})

test("failures of the API are sorted by what helps", async (t) => {
  const fake = await fakeRouter(t)
  const open = (options: object = {}) => new OpenAi({ kind: "openrouter", system: "", url: fake.url, key, said: () => 0, ...options })
  const pray = () => open().pray({ agent: 1, model: "openrouter/free", prompt: "x", intention: null, onText: () => {}, onThought: () => {} })
  await assert.rejects(open({ key: "wrong" }).open(), is("blocked"))
  await assert.rejects(open({ url: "http://127.0.0.1:9" }).open(), is("temporary"))
  fake.fail = { status: 429, message: "Rate limit exceeded: free-models-per-day" }
  await assert.rejects(pray(), is("quota"))
  fake.fail = { status: 429, message: "Provider returned error" }
  await assert.rejects(pray(), is("temporary"))
  fake.fail = null
  fake.cut = true
  await assert.rejects(pray(), is("temporary"))
})

async function until(done: () => boolean, what: string): Promise<void> {
  const end = Date.now() + 5000
  while (!done()) {
    if (Date.now() > end) throw new Error(`waited too long: ${what}`)
    await new Promise((next) => setTimeout(next, 5))
  }
}

test("the owner changes who prays while it runs", async (t) => {
  const fake = await fakeRouter(t)
  const dir = mkdtempSync(join(tmpdir(), "orans-house-"))
  let saved: SourceConfig | null = null
  t.mock.method(console, "error", () => {})
  const house = new House({
    spheres: ["sleep", "love"].map((id) => ({ id, name: { en: id, ru: id }, about: id })),
    intentions: new Intentions(join(dir, "intentions.json")),
    options: ["simulation", "openrouter", "local"],
    config: { kind: "simulation" },
    save: (config) => (saved = config),
    store: (kind) => (kind === "simulation" ? new Store(join(dir, "simulation.db")) : new Store(join(dir, "orans.db"), `${kind}:`)),
    provider: ({ kind, openrouterKey, localUrl, localPerDay }, store) =>
      kind === "simulation"
        ? new Simulation(0)
        : new OpenAi({ kind: kind as "local", system: "", url: kind === "local" ? localUrl : fake.url, key: openrouterKey, perDay: localPerDay, said: (at) => store.since(at) }),
    provenance: readProvenance,
    firstSettings: (kind) => (kind === "simulation" ? { praying: true, pace: "manual", speed: 120, agents: 100, language: "en" } : {}),
  })
  t.after(async () => {
    await house.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const events: OransEvent[] = []
  house.subscribe((event) => events.push(event))
  await house.start()
  await until(() => house.state().total > 0, "a simulated prayer")

  await assert.rejects(house.choose({ kind: "openrouter" }), /Sign in/)
  await assert.rejects(house.choose({ kind: "openrouter", key: "wrong" }), is("blocked"))
  await assert.rejects(house.choose({ kind: "antigravity" }), /kind/)
  await assert.rejects(house.choose({ kind: "local", url: "file:///etc/passwd" }), /Address/)
  assert.equal(house.state().source, "simulation")
  assert.equal(house.state().status.kind, "praying", "a failed try changes nothing")
  assert.equal(saved, null)

  const sources = await house.choose({ kind: "openrouter", key })
  assert.equal(sources.current, "openrouter")
  assert.doesNotMatch(JSON.stringify([sources, house.state()]), new RegExp(key), "the key stays inside")
  const state = events.filter((event) => event.type === "state").at(-1)!.state
  assert.deepEqual([state.source, state.simulation, state.total, state.settings.praying, state.settings.language], ["openrouter", false, 0, false, "en"])
  assert.equal(state.settings.model, "openrouter/free")

  house.change({ praying: true })
  await until(() => house.state().total === 1, "a real prayer")
  assert.equal(house.state().recent[0].by.harness, "OpenRouter")
  assert.equal(house.state().quota.windows[0].remaining, 78, "one of 50 requests")

  const after = await house.disconnect("openrouter")
  assert.deepEqual([after.current, after.openrouter.connected], ["simulation", false])
  assert.equal(saved!.openrouterKey, undefined)
  assert.equal(house.state().status.kind, "resting", "the old one was stopped and does not start by itself")
})

test("the sign-in of the CLI works without a terminal", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orans-login-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const program = join(dir, "agy.mjs")
  writeFileSync(
    program,
    `#!/usr/bin/env node
import { createInterface } from "node:readline"
console.log("Open this link:\\n\\n  https://accounts.google.com/o/oauth2/auth?x=1&state=2\\n\\nThen paste:")
createInterface({ input: process.stdin }).once("line", (code) => {
  if (code === "good") process.exit(0)
  console.error("login failed: bad code")
  process.exit(1)
})
`,
  )
  chmodSync(program, 0o755)
  const login = new AntigravityLogin({ prepare: () => ({ program, cwd: dir, env: process.env }) })
  await assert.rejects(login.finish("good"), /Start it again/)
  assert.equal(await login.start(), "https://accounts.google.com/o/oauth2/auth?x=1&state=2")
  await assert.rejects(login.finish("bad"), /bad code/)
  await login.start()
  await login.finish(" good ")
  const missing = new AntigravityLogin({ prepare: () => ({ program: join(dir, "none"), cwd: dir, env: process.env }) })
  await assert.rejects(missing.start(), /ENOENT/)
})
