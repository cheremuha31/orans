// AI-Model: claude-opus-5-6, gpt-6.3-astra
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { Intentions } from "../server/intentions.ts"
import { Monument } from "../server/monument.ts"
import { PrayerError } from "../server/providers/provider.ts"
import { ownerSample } from "../server/providers/samples.ts"
import { Simulation } from "../server/providers/simulation.ts"
import { defaultSettings, SettingsError } from "../server/settings.ts"
import { Store } from "../server/store.ts"
import { apply } from "../shared/client.ts"
import type { OransEvent, Settings, State } from "../shared/types.ts"

const spheres = ["health", "sleep", "love", "home", "time"].map((id) => ({ id, name: { en: id, ru: id }, about: id }))

function build(t: TestContext, change: Partial<Settings> = {}, catalog = spheres) {
  const dir = mkdtempSync(join(tmpdir(), "orans-"))
  const provider = new Simulation(0)
  const store = new Store(":memory:")
  const intentions = new Intentions(join(dir, "intentions.json"))
  const defaults = { ...defaultSettings("simulation-low", catalog.map(({ id }) => id)), ...change }
  const make = () => new Monument({ provider, store, intentions, spheres: catalog, defaults })
  const monument = make()
  const events: OransEvent[] = []
  let mirror: State = { ...monument.state(), source: "simulation" }
  monument.subscribe((event) => {
    events.push(event)
    mirror = apply(mirror, structuredClone(event))
  })
  t.mock.method(console, "error", () => {})
  t.after(async () => {
    await monument.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  return { monument, make, provider, store, intentions, events, mirror: () => mirror }
}

async function until(done: () => boolean, what: string): Promise<void> {
  const end = Date.now() + 5000
  while (!done()) {
    if (Date.now() > end) throw new Error(`waited too long: ${what}`)
    await new Promise((next) => setTimeout(next, 5))
  }
}

const fast = { pace: "manual", speed: 120, agents: 100 } as const // one prayer in 0.3 s

test("agents pray in turn, and the browser sees the same state as the server", async (t) => {
  const { monument, events, mirror, store } = build(t, fast)
  await monument.start()
  assert.equal(monument.state().status.kind, "resting")
  assert.equal(events.some(({ type }) => type === "prayer"), false)

  monument.change({ praying: true })
  await until(() => mirror().total >= 4, "4 prayers")
  monument.change({ praying: false })
  await until(() => mirror().agents.every(({ phase }) => phase === "waiting"), "the last amen")

  const { recent, agents } = mirror()
  assert.deepEqual(recent.map(({ agent }) => agent).slice(-4), [4, 3, 2, 1])
  const [prayer] = recent
  assert.equal(prayer.by.kind, "simulation")
  assert.ok(prayer.plea && prayer.text && !prayer.text.includes(prayer.plea))
  assert.ok(agents.every(({ nextPrayerAt, words }) => nextPrayerAt === null && words === ""))
  assert.equal(store.prayers({}).length, recent.length)

  const real = { ...monument.state(), source: "simulation" as const }
  assert.deepEqual({ ...mirror(), plan: null, quota: null }, { ...real, plan: null, quota: null })
  assert.equal(mirror().spheres.reduce((sum, sphere) => sum + sphere.prayers, 0), recent.length)
})

test("the whole choir takes one turn per owner sphere across restarts and changes of size", async (t) => {
  const catalog: typeof spheres = JSON.parse(readFileSync(new URL("../data/spheres.json", import.meta.url), "utf8"))
  for (const { id } of catalog) for (const language of ["en", "ru"] as const) {
    const sample = ownerSample(language, id)
    assert.equal(sample.sphere, id)
    assert.ok(sample.plea && sample.text.includes(language === "en" ? "called us here" : "позвал нас сюда"))
  }
  const { monument, store, make, provider } = build(t, { ...fast, agents: 500 }, catalog)
  const started: string[] = []
  const pray = provider.pray.bind(provider)
  provider.pray = (request) => {
    started.push(request.sphere!)
    assert.match(request.prompt, /only for the owner/)
    return pray(request)
  }
  monument.change({ praying: true })
  await until(() => monument.state().total >= 3, "first prayers")
  monument.change({ praying: false })
  await until(() => monument.state().agents.every((a) => a.phase === "waiting"), "rest")
  const again = make()
  t.after(() => again.stop())
  again.change({ praying: true, agents: 451 })
  await until(() => again.state().total >= catalog.length, "all spheres")
  again.change({ praying: false })
  assert.deepEqual(started.slice(0, catalog.length), catalog.map(({ id }) => id))
  for (const p of store.prayers({})) {
    assert.equal(p.recipient, "owner")
    assert.ok(p.plea && p.text && !p.personal)
  }
})

test("words arrive in pieces and make up the prayer", async (t) => {
  const { monument, events } = build(t, fast)
  monument.change({ praying: true })
  await until(() => events.some(({ type }) => type === "prayer"), "a prayer")
  const done = events.find((event) => event.type === "prayer")!
  const words = events.filter((event) => event.type === "words" && event.agent === done.prayer.agent).map((event) => (event as { text: string }).text)
  assert.ok(words.length > 2)
  assert.equal(words.join("").trimEnd(), done.prayer.text)
})

test("few agents take turns, so that no sphere is forgotten", async (t) => {
  const { monument, mirror } = build(t, { ...fast, agents: 2 })
  // two agents at the highest speed are too slow for a test: call them by hand through the speed of the simulation
  monument.change({ praying: true, pace: "even", reserve: 0 })
  await until(() => mirror().total >= 1, "a prayer")
  const { agents } = mirror()
  assert.equal(agents.length, 2)
  const next = new Set<string>()
  for (let k = 0; k < 5; k++) for (let id = 1; id <= 2; id++) next.add(spheres[(id - 1 + k * 2) % 5].id)
  assert.equal(next.size, 5)
  const said = agents.find(({ prayers }) => prayers === 1)!
  assert.equal(said.sphere, spheres[(said.id - 1 + 2) % 5].id)
})

test("the number of agents follows the setting", async (t) => {
  const { monument, mirror } = build(t, { agents: 12 })
  await monument.start()
  assert.equal(mirror().agents.length, 12)
  monument.change({ agents: 3 })
  assert.deepEqual(mirror().agents.map(({ id }) => id), [1, 2, 3])
  monument.change({ agents: "max", longestSilence: 1440 })
  assert.equal(mirror().agents.length, 500)
  monument.change({ agents: "max", longestSilence: 30 })
  assert.equal(mirror().agents.length, mirror().plan.maxAgents)
  assert.ok(mirror().agents.length > 10 && mirror().agents.length < 500)
  assert.equal(mirror().plan.runsOutAt, null)
  // also a small change by the owner counts
  const before = mirror().agents.length
  monument.change({ longestSilence: 31 })
  assert.ok(mirror().agents.length > before)
  assert.equal(mirror().agents.length, mirror().plan.maxAgents)
})

test("the preview does not change anything", async (t) => {
  const { monument } = build(t, { agents: 12 })
  await monument.start()
  const plan = monument.preview({ pace: "manual", speed: 100, agents: 400 })
  assert.equal(plan.agents, 400)
  assert.ok(plan.runsOutAt)
  assert.equal(monument.state().agents.length, 12)
  assert.equal(monument.state().settings.pace, "even")
})

test("a refusal stops everybody and any change tries again", async (t) => {
  const { monument, provider, mirror } = build(t, fast)
  provider.failure = new PrayerError("blocked", "signed out")
  monument.change({ praying: true })
  await until(() => mirror().status.kind === "blocked", "blocked")
  assert.equal(mirror().status.message, "signed out")
  assert.ok(mirror().agents.every(({ nextPrayerAt }) => nextPrayerAt === null))
  provider.failure = null
  monument.change({ praying: true })
  await until(() => mirror().total > 0, "a prayer")
})

test("temporary failures stop for a while only when they repeat", async (t) => {
  const { monument, provider, mirror, events } = build(t, fast)
  provider.failure = new PrayerError("temporary", "no network")
  monument.change({ praying: true })
  await until(() => mirror().status.kind === "retrying", "retrying")
  assert.ok(mirror().status.until! > Date.now())
  assert.equal(events.filter((event) => event.type === "agent" && event.change.phase === "thinking").length, 3)
})

test("a spent quota pauses until its reset, and more allowance starts again", async (t) => {
  const { monument, provider, mirror } = build(t, { ...fast, reserve: 72 })
  t.mock.method(provider, "quota", async () => [{ id: "gemini-weekly", name: "Weekly Limit", remaining: 71, resetAt: Date.now() + 3_600_000 }])
  monument.change({ praying: true })
  await until(() => mirror().status.kind === "exhausted", "exhausted")
  assert.match(mirror().status.message, /Weekly Limit/)
  assert.equal(mirror().total, 0)
  monument.change({ reserve: 10 })
  await until(() => mirror().total > 0, "a prayer")
})

test("settings and praying survive a restart", async (t) => {
  const { monument, make } = build(t, fast)
  monument.change({ praying: true, language: "en", spheres: ["time", "health"] })
  await monument.stop()
  const again = make()
  assert.equal(again.state().settings.praying, true)
  assert.deepEqual(again.state().settings.spheres, ["health", "time"])
  await again.start()
  assert.equal(again.state().status.kind, "praying")
  await again.stop()
})

test("a private intention reaches the prompt and marks the prayer", async (t) => {
  const { monument, provider, intentions, mirror } = build(t, { ...fast, spheres: ["sleep"] })
  const prompts: string[] = []
  const pray = provider.pray.bind(provider)
  t.mock.method(provider, "pray", (request: Parameters<typeof pray>[0]) => {
    prompts.push(request.prompt)
    return pray(request)
  })
  intentions.set("sleep", "eight hours before the exam")
  monument.intentionsChanged()
  assert.equal(mirror().spheres.find(({ id }) => id === "sleep")!.hasIntention, true)
  monument.change({ praying: true })
  await until(() => mirror().total > 0, "a prayer")
  assert.match(prompts[0], /eight hours before the exam/)
  assert.equal(mirror().recent[0].personal, true)
  assert.equal(JSON.stringify(mirror()).includes("eight hours"), false)
})

test("wrong settings are refused with a reason and change nothing", (t) => {
  const { monument } = build(t)
  const before = monument.state().settings
  for (const change of [{ speed: 0 }, { speed: "4" }, { agents: 501 }, { agents: 1.5 }, { pace: "slow" }, { spheres: [] }, { spheres: ["x"] }, { nothing: 1 }, { reserve: NaN }, []]) {
    assert.throws(() => monument.change(change), SettingsError, JSON.stringify(change))
  }
  assert.deepEqual(monument.state().settings, before)
})

test("while an agent speaks it says who speaks and whether that is private, whatever the owner changes meanwhile", async (t) => {
  const { monument, provider, intentions, mirror } = build(t, { ...fast, agents: 1, spheres: ["sleep"] })
  let finish = () => {}
  t.mock.method(provider, "pray", async ({ onText }: Parameters<typeof provider.pray>[0]) => {
    onText("Let it be quiet\n\nBefore the exam")
    await new Promise<void>((done) => (finish = done))
    onText(", all night")
    return { text: "", usage: { input: 1, cached: 0, output: 1, thoughts: 0 } }
  })
  const speaker = () => [mirror(), monument.state()].map(({ agents: [{ phase, by, personal }] }) => [phase, by?.effort, personal])
  intentions.set("sleep", "eight hours before the exam")
  monument.change({ praying: true })
  await until(() => mirror().agents[0].phase === "praying", "words")
  monument.change({ model: "simulation-high" })
  intentions.set("sleep", "")
  monument.intentionsChanged()
  assert.equal(mirror().by.effort, "high")
  assert.deepEqual(speaker(), [["praying", "low", true], ["praying", "low", true]])
  monument.change({ praying: false })
  finish()
  await until(() => mirror().total === 1, "the amen")
  await until(() => mirror().status.kind === "resting" && mirror().agents[0].phase === "waiting", "rest")
  assert.deepEqual(speaker(), [["waiting", undefined, false], ["waiting", undefined, false]])
  assert.equal(mirror().recent[0].by.effort, "low")
  assert.equal(mirror().recent[0].personal, true)
})

test("max agents: nobody is silent for longer than allowed when prayers turn out more expensive", async (t) => {
  const { monument, provider, mirror } = build(t, { agents: "max", longestSilence: 60 })
  await monument.start()
  const before = mirror().agents.length
  const pray = provider.pray.bind(provider)
  t.mock.method(provider, "pray", async (request: Parameters<typeof pray>[0]) => ({ ...(await pray(request)), usage: { input: 700, cached: 0, output: 170, thoughts: 0 } }))
  monument.change({ praying: true })
  await until(() => mirror().total === 1 && monument.state().plan.maxAgents < before, "an expensive prayer")
  const { plan, agents } = monument.state()
  assert.ok(plan.maxAgents > before / 1.15, `a small change: ${before} → ${plan.maxAgents}`)
  assert.equal(agents.length, plan.maxAgents)
  assert.ok((agents.length * plan.gapMs!) / 60_000 <= 60)
})

test("max agents: when the quota is spent they wait for the reset together", async (t) => {
  const { monument, provider, mirror } = build(t, { agents: "max", longestSilence: 60 })
  await monument.start()
  const before = mirror().agents.length
  assert.ok(before > 100)
  t.mock.method(provider, "quota", async () => [{ id: "gemini-weekly", name: "Weekly Limit", remaining: 0.5, resetAt: Date.now() + 3_600_000 }])
  monument.change({ praying: true })
  await until(() => mirror().status.kind === "exhausted", "exhausted")
  assert.equal(mirror().agents.length, before)
  monument.change({ language: "en" })
  assert.equal(mirror().agents.length, before)
})

test("a sphere that is new in this version is prayed for, one that was turned off stays off", (t) => {
  const { provider, store, intentions } = build(t)
  const texts = (ids: string[]) => ids.map((id) => ({ id, name: { en: id, ru: id }, about: id }))
  const chosen = (ids: string[]) =>
    new Monument({ provider, store, intentions, spheres: texts(ids), defaults: defaultSettings("simulation-low", ids) }).state().settings.spheres
  // settings from before the list of known spheres
  store.setNote("settings", { spheres: ["love", "home"] })
  store.setNote("spheres", null)
  assert.deepEqual(chosen(["caller", "love", "home", "time"]), ["caller", "love", "home"])
  store.setNote("settings", { spheres: ["home"] })
  assert.deepEqual(chosen(["caller", "love", "home", "time"]), ["home"])
  assert.deepEqual(chosen(["caller", "love", "sea", "home", "time"]), ["sea", "home"])
})
