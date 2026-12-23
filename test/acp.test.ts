// AI-Model: claude-opus-5-6
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test, type TestContext } from "node:test"
import type { PrayerError } from "../server/providers/provider.ts"

const data = mkdtempSync(join(tmpdir(), "orans-acp-"))
process.env.ORANS_DATA = data
const { Antigravity } = await import("../server/providers/antigravity.ts")
after(() => rmSync(data, { recursive: true, force: true }))

function build(t: TestContext, behaviour: object = {}, config: object = {}) {
  mkdirSync(join(data, "agy-home"), { recursive: true })
  writeFileSync(join(data, "agy-home/fake.json"), JSON.stringify(behaviour))
  const agy = join(import.meta.dirname, "fake-agy.ts")
  const provider = new Antigravity({ account: "monk@example.com", agy, claude: "claude", codex: "codex", neverOffered: ["neon"], port: 0, ...config })
  t.after(() => provider.close())
  const pray = (agent: number, model = "gemini-helium-low", intention: string | null = null) => {
    const heard = { text: "", thought: "" }
    return provider
      .pray({ agent, model, intention, prompt: "x", onText: (text) => (heard.text += text), onThought: (text) => (heard.thought += text) })
      .then((answer) => ({ ...answer, heard }))
  }
  return { provider, pray }
}

const kind = (expected: string) => (error: PrayerError) => error.kind === expected

test("many agents pray at once in one process, each in its own session", async (t) => {
  const { provider, pray } = build(t)
  assert.deepEqual((await provider.open()).map(({ id }) => id), ["gemini-helium-low", "gemini-helium-high"])
  const answers = await Promise.all(Array.from({ length: 20 }, (_, index) => pray(index + 1)))
  assert.equal(new Set(answers.map(({ text }) => text)).size, 20)
  for (const { text, heard, usage } of answers) {
    assert.equal(heard.text, text)
    assert.equal(heard.thought, "a thought")
    assert.deepEqual(usage, { input: 600, cached: 0, output: 90, thoughts: 10 })
  }
  const [first] = answers
  assert.equal((await pray(1)).text, first.text, "the conversation goes on")
  assert.match((await pray(1, "gemini-helium-high")).text, /gemini-helium-high$/)
  assert.deepEqual(provider.author("gemini-helium-high"), {
    kind: "ai",
    model: "gemini-helium",
    name: "gemini-helium-high",
    effort: "high",
    harness: "Antigravity CLI 0.0.1",
  })
})

test("a long conversation is replaced by a new one", async (t) => {
  const { pray } = build(t)
  const texts = new Set<string>()
  for (let k = 0; k < 8; k++) texts.add((await pray(1)).text)
  assert.equal(texts.size, 2)
})

test("a conversation that knows a private intention is not used for anything else", async (t) => {
  const { pray } = build(t)
  const say = async (intention: string | null) => (await pray(1, undefined, intention)).text
  const open = await say(null)
  const secret = await say("exam")
  assert.equal(secret, open, "nothing private in it before")
  assert.equal(await say("exam"), secret)
  const other = await say("health")
  assert.notEqual(other, secret)
  assert.notEqual(await say(null), other)
})

test("another account is refused before anything is asked", async (t) => {
  await assert.rejects(build(t, { signedIn: "everyday@example.com" }).provider.open(), kind("blocked"))
  await assert.rejects(build(t, { signedIn: "everyday@example.com" }).pray(1), kind("blocked"))
  await assert.rejects(build(t, { models: ["gemini-4-neon-low"] }).provider.open(), kind("blocked"))
})

test("a process that dies fails the prayer, and the next prayer gets a new process", async (t) => {
  const { provider, pray } = build(t, { prompt: "die" })
  await assert.rejects(pray(1), kind("temporary"))
  writeFileSync(join(data, "agy-home/fake.json"), "{}")
  assert.match((await pray(1)).text, /gemini-helium-low/)
  assert.equal((await provider.quota())[0].remaining, 50)
})

test("a spent quota is told apart", async (t) => {
  await assert.rejects(build(t, { prompt: "quota" }).pray(1), kind("quota"))
})

test("a missing CLI is an error, not a crash", async (t) => {
  const { provider } = build(t, {}, { agy: "/nowhere/agy" })
  t.mock.method(console, "error", () => {})
  await assert.rejects(provider.open())
  await assert.rejects(provider.quota())
})
