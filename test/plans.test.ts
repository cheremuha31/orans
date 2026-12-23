// AI-Model: claude-opus-5-6
import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test, type TestContext } from "node:test"
import type { PrayerError, Provider } from "../server/providers/provider.ts"

const data = mkdtempSync(join(tmpdir(), "orans-plans-"))
process.env.ORANS_DATA = data
process.env.ANTHROPIC_API_KEY = process.env.OPENAI_API_KEY = "a key that costs money"
const { Claude } = await import("../server/providers/claude.ts")
const { Codex, CodexLogin } = await import("../server/providers/codex.ts")
after(() => rmSync(data, { recursive: true, force: true }))

const program = join(import.meta.dirname, "fake-plans.ts")
const kind = (expected: string) => (error: PrayerError) => error.kind === expected

function build(t: TestContext, which: "claude" | "codex", said = 10) {
  const home = mkdtempSync(join(data, "home-"))
  process.env.CLAUDE_CONFIG_DIR = home
  const options = { system: "You pray.", perDay: 50, said: () => said }
  const provider: Provider = which === "claude" ? new Claude(options, program) : new Codex(options, program, home)
  t.after(() => provider.close())
  const model = which === "claude" ? "claude-haiku-5-5-low" : "gpt-6-luna-low"
  return {
    home,
    provider,
    behave: (behaviour: object) => writeFileSync(join(home, "behaviour.json"), JSON.stringify(behaviour)),
    asked: () => readFileSync(join(home, "asked.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line) as Record<string, any>),
    pray: async (intention: string | null = null) => {
      let heard = ""
      const answer = await provider.pray({ agent: 1, model, prompt: "Sphere: Sleep", intention, onText: (text) => (heard += text), onThought: () => {} })
      return { ...answer, heard }
    },
  }
}

for (const which of ["claude", "codex"] as const) {
  test(`${which}: the models of the plan are offered, and the prayer arrives in pieces`, async (t) => {
    const { provider, pray, asked } = build(t, which)
    const models = await provider.open()
    assert.deepEqual(
      models,
      which === "claude"
        ? [{ id: "claude-haiku-5-5-low", name: "Claude Haiku 5.5 (Low)" }, { id: "claude-haiku-5-5-high", name: "Claude Haiku 5.5 (High)" }]
        : [{ id: "gpt-6-luna-low", name: "GPT-6 Luna (Low)" }, { id: "gpt-6-luna-high", name: "GPT-6 Luna (High)" }],
    )
    const { text, heard, usage } = await pray()
    assert.equal(text, "Пусть поймут сразу\n\nОдна строка.")
    assert.equal(heard, text)
    assert.deepEqual(usage, { input: 300, cached: 200, output: 60, thoughts: 5 })
    const { name, effort, harness } = provider.author(models[0].id)
    assert.deepEqual([name, effort, harness], which === "claude" ? ["Claude Haiku 5.5", "low", "Claude Code 0.0.1"] : ["GPT-6 Luna", "low", "Codex 0.0.1"])
    assert.ok(asked().every(({ key }) => key === null), "an API key of the owner is not used")
  })

  test(`${which}: an earlier plea is not to be repeated, a private one is not told`, async (t) => {
    const { pray, asked } = build(t, which)
    await pray("the exam")
    await pray()
    await pray()
    const told = asked().filter(({ method }) => method !== "thread/start").map((one) => JSON.stringify(one).includes("Пусть поймут"))
    assert.deepEqual(told, [false, false, true])
  })

  test(`${which}: the prayers have their own limit, and the plan only stops them`, async (t) => {
    const { provider } = build(t, which)
    const [daily, short, week] = await provider.quota()
    assert.deepEqual([daily.remaining, daily.perPrayer, daily.allowance], [80, 2, true])
    assert.deepEqual([short.remaining, short.perPrayer, week.remaining, week.perPrayer], [70, 0, 90, 0])
  })

  test(`${which}: failures are sorted by what helps`, async (t) => {
    const { home, provider, pray, behave, asked } = build(t, which)
    behave({ prompt: "quota" })
    await assert.rejects(pray(), kind("quota"))
    behave({ prompt: "die" })
    await provider.close()
    await assert.rejects(pray(), kind("temporary"))
    behave({ signedIn: false })
    await assert.rejects(provider.open(), kind("blocked"))
    behave({ prompt: "hang" })
    await provider.close()
    rmSync(join(home, "asked.jsonl"), { force: true })
    const waiting = assert.rejects(pray(), kind("cancelled"))
    const heard = () => existsSync(join(home, "asked.jsonl")) && asked().some(({ prompt, method }) => prompt || method === "turn/start")
    while (!heard()) await new Promise((next) => setTimeout(next, 10))
    await provider.close()
    await waiting
    if (which === "codex") assert.equal(asked().some(({ method }) => method === "turn/interrupt"), false, "a turn that ended is not told to stop")
  })

  test(`${which}: a missing program is an error, not a crash`, async () => {
    const options = { system: "", perDay: 1, said: () => 0 }
    const provider = which === "claude" ? new Claude(options, "/nowhere/claude") : new Codex(options, "/nowhere/codex", join(data, "none"))
    await assert.rejects(provider.open(), kind("blocked"))
  })
}

test("claude: a prayer that costs money on top of the plan is the last one", async (t) => {
  const { pray, behave } = build(t, "claude")
  behave({ prompt: "paid" })
  await assert.rejects(pray(), kind("quota"))
})

test("codex: the sign-in hears the browser by itself", async (t) => {
  const { home, behave } = build(t, "codex")
  const login = new CodexLogin(program, home)
  t.after(() => login.cancel())
  await assert.rejects(login.finish(), /Start it again/)
  assert.equal(await login.start(), "https://auth.openai.com/x")
  await login.finish()
  behave({ signedIn: false })
  await login.start()
  await assert.rejects(login.finish(), /refused/)
})
