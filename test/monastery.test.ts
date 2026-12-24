// AI-Model: gemini-neon
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"
import type { Author, State } from "../shared/types.ts"

const spheres = JSON.parse(readFileSync(new URL("../data/spheres.json", import.meta.url), "utf8")) as {
  id: string
  name: { en: string; ru: string }
  about: string
}[]

const sampleAuthor: Author = { kind: "ai", model: "claude-sonnet-5-6", name: "Claude Sonnet 5.6", effort: "low", harness: "Claude Code" }

function makeState(overrides: Partial<State> = {}): State {
  const fullSpheres = spheres.map((s) => ({ ...s, enabled: true, hasIntention: false, prayers: 0 }))
  return {
    simulation: false,
    source: "claude",
    status: { kind: "praying", message: "", until: null },
    settings: { praying: true, pace: "even", speed: 4, agents: 48, longestSilence: 60, reserve: 1, model: "claude-sonnet-5-6", language: "en", spheres: spheres.map((s) => s.id) },
    plan: { agents: 48, prayersPerHour: 12, perAgentPerHour: 0.25, gapMs: 300_000, speedLimit: "speed", maxAgents: 48, maxAgentsLimit: "quota", cost: {}, runsOutAt: null, leftAtReset: {} },
    quota: { windows: [], readAt: null },
    by: sampleAuthor,
    models: [],
    spheres: fullSpheres,
    agents: Array.from({ length: 48 }, (_, i) => ({
      id: i + 1,
      sphere: spheres[i % spheres.length].id,
      voice: "plea",
      phase: "waiting",
      thought: "",
      plea: null,
      words: "",
      by: null,
      personal: false,
      nextPrayerAt: null,
      prayers: 0,
      lastPrayer: null,
    })),
    recent: [],
    total: 0,
    ...overrides,
  }
}

test("monastery bridge maps engine agents to residents and never leaks private prayers", async () => {
  // @ts-expect-error browser code without types
  const bridge = await import("../web/monastery/bridge.js")
  assert.equal(bridge.residentForAgent(1, 12), 0)
  assert.equal(bridge.residentForAgent(12, 12), 11)
  assert.equal(bridge.residentForAgent(13, 12), 0)
  assert.equal(bridge.residentForAgent(13, 48), 12)

  const state = makeState()
  state.agents[0].phase = "praying"
  state.agents[0].sphere = "health"
  state.agents[0].personal = true
  state.agents[0].plea = "Secret medical plea"
  state.agents[0].words = "Secret streaming body"
  state.agents[0].by = sampleAuthor

  state.recent = [
    {
      id: 10,
      at: Date.now(),
      agent: 2,
      sphere: "sleep",
      voice: "whisper",
      language: "en",
      recipient: "owner",
      plea: "One quiet night",
      text: "Let the room stay still until morning.",
      by: sampleAuthor,
      usage: { input: 1, cached: 0, output: 1, thoughts: 0 },
      seconds: 2,
      personal: false,
    },
    {
      id: 11,
      at: Date.now(),
      agent: 3,
      sphere: "family",
      voice: "plea",
      language: "en",
      recipient: "owner",
      plea: "Private family name",
      text: "Private family details",
      by: sampleAuthor,
      usage: { input: 1, cached: 0, output: 1, thoughts: 0 },
      seconds: 2,
      personal: true,
    },
  ]

  const liveRes = bridge.prayerForResident(state, 0, true)
  assert.equal(liveRes.live, true)
  assert.equal(liveRes.private, true)
  assert.equal(liveRes.plea, "")
  assert.equal(liveRes.words, "Private prayer")
  assert.equal(liveRes.headline, "Private prayer")

  const pool = bridge.riverPool(state, true)
  assert.equal(pool.length, 3)
  for (const item of pool) {
    assert.ok(!item.plea.includes("Secret") && !item.words.includes("Secret"))
    assert.ok(!item.plea.includes("Private family"))
    assert.ok(!item.words.includes("Private family"))
  }
  const publicSleep = pool.find((x: { sphere: string }) => x.sphere === "sleep")
  assert.equal(publicSleep.plea, "One quiet night")
  assert.equal(publicSleep.headline, "One quiet night")

  const cov = bridge.coverageSummary(state)
  assert.equal(cov.covered, 2)
  assert.equal(cov.enabled, 17)

  // Point 2: never borrow another agent's prayer by sphere, and respect preferredAgentId when population < agents.length.
  const state2 = makeState()
  state2.agents[12].phase = "praying"
  state2.agents[12].sphere = "health"
  state2.agents[12].plea = "Agent 13 live plea"
  state2.agents[12].words = "Agent 13 live body"
  state2.agents[12].by = sampleAuthor
  state2.recent = [
    {
      id: 99,
      at: Date.now(),
      agent: 1,
      sphere: state2.agents[17].sphere,
      voice: "plea",
      language: "en",
      recipient: "owner",
      plea: "Agent 1 prayer",
      text: "Spoken only by agent 1.",
      by: sampleAuthor,
      usage: { input: 1, cached: 0, output: 1, thoughts: 0 },
      seconds: 1,
      personal: false,
    },
  ]
  assert.equal(bridge.prayerForResident(state2, 17, true, 48), null, "agent 18 must not show agent 1's prayer by sphere match")
  const clicked13 = bridge.prayerForResident(state2, 0, true, 12, 13)
  assert.equal(clicked13.agentId, 13)
  assert.equal(clicked13.plea, "Agent 13 live plea")
  const liveOnShared = bridge.prayerForResident(state2, 0, true, 12)
  assert.equal(liveOnShared.agentId, 13, "when 12 residents represent 48 agents, prefer the live speaking agent mapped to that resident")

  // Agent 13 leaves state.agents after shrinking 48 -> 12, but its completed prayer remains in state.recent.
  const shrunk = makeState({
    agents: state2.agents.slice(0, 12),
    recent: [
      {
        id: 100,
        at: Date.now(),
        agent: 13,
        sphere: "sleep",
        voice: "whisper",
        language: "en",
        recipient: "owner",
        plea: "Agent 13 completed plea",
        text: "Spoken by departed agent 13.",
        by: sampleAuthor,
        usage: { input: 1, cached: 0, output: 1, thoughts: 0 },
        seconds: 1,
        personal: false,
      },
      ...state2.recent,
    ],
  })
  const departed13 = bridge.prayerForResident(shrunk, 0, true, 12, 13)
  assert.equal(departed13.agentId, 13, "clicking a departed agent's prayer still shows that agent's prayer, not agent 1")
  assert.equal(departed13.plea, "Agent 13 completed plea")
  assert.equal(bridge.prayerForResident(shrunk, 0, true, 12, 42), null, "unknown requested agentId must not fall back to agent 1")

  // Point 4: river index belongs to the resident's actual abbey or court.
  const courtOf = (rid: number) => Math.floor((rid - 12) / 32)
  assert.equal(bridge.riverForAgent(1, 500, courtOf, 16), 16, "agent 1 belongs to central abbey river")
  assert.equal(bridge.riverForAgent(13, 500, courtOf, 16), 0, "agent 13 belongs to court 0 river")
  assert.equal(bridge.riverForAgent(45, 500, courtOf, 16), 1, "agent 45 belongs to court 1 river")
})

test("walking agents steer right and separate without passing through each other", async () => {
  // @ts-expect-error browser code without types
  const { steerAround, separateGroup, linkSpacing } = await import("../web/monastery/bridge.js")
  const a = { id: 0, x: -3, y: 0, z: 0, dir: Math.PI / 2, walk: 1, lie: 0, onLink: false, path: [{ x: 3, z: 0 }] }
  const b = { id: 1, x: 3, y: 0, z: 0, dir: -Math.PI / 2, walk: 1, lie: 0, onLink: false, path: [{ x: -3, z: 0 }] }
  const stationary = { id: 2, x: 0, y: 0, z: 0.4, dir: 0, walk: 0, lie: 0, onLink: false, path: [] }
  const group = [a, b, stationary]
  let minPairDist = Infinity
  let maxStep = 0
  for (let step = 0; step < 180; step++) {
    const dt = 0.05
    const prev = [
      [a.x, a.z],
      [b.x, b.z],
    ]
    for (const c of [a, b]) {
      const target = c.path[0]
      if (!target) continue
      const dx = target.x - c.x
      const dz = target.z - c.z
      const d = Math.hypot(dx, dz)
      if (d < 0.15) {
        c.path.shift()
        c.walk = 0
        continue
      }
      const { ux, uz, slow } = steerAround(c, dx / d, dz / d, group, { lookAhead: 1.45, radius: 0.8 })
      c.x += ux * 1.5 * slow * dt
      c.z += uz * 1.5 * slow * dt
      c.dir = Math.atan2(ux, uz)
    }
    separateGroup(group, { minSep: 0.76, passes: 2, maxPush: 0.12 })
    maxStep = Math.max(
      maxStep,
      Math.hypot(a.x - prev[0][0], a.z - prev[0][1]),
      Math.hypot(b.x - prev[1][0], b.z - prev[1][1])
    )
    minPairDist = Math.min(minPairDist, Math.hypot(a.x - b.x, a.z - b.z))
  }
  assert.equal(a.path.length, 0, "agent A reaches destination")
  assert.equal(b.path.length, 0, "agent B reaches destination")
  assert.equal(stationary.x, 0, "stationary agent is not pushed")
  assert.equal(stationary.z, 0.4, "stationary agent is not pushed")
  assert.ok(minPairDist >= 0.72, `expected walkers to stay apart, min dist was ${minPairDist.toFixed(3)}`)
  assert.ok(maxStep <= 0.18, `expected smooth per-step motion, max step was ${maxStep.toFixed(3)}`)

  // Smooth push cap: departing from an exact overlap with a stationary resident never teleports in one frame.
  const overlapStatic = { id: 0, x: -12.4, y: 0, z: -12.45, dir: 0, walk: 0, lie: 0, onLink: false, path: [] }
  const overlapDepart = { id: 10, x: -12.4, y: 0, z: -12.45, dir: 0, walk: 1, lie: 0, onLink: false, path: [{ x: -9.6, z: -10.8 }] }
  separateGroup([overlapStatic, overlapDepart], { minSep: 0.62, passes: 2, maxPush: 0.1 })
  assert.ok(Math.hypot(overlapDepart.x + 12.4, overlapDepart.z + 12.45) <= 0.101, "maxPush caps single-step separation displacement")

  // Point 1: separation must stay active even if an agent's stuck timer exceeds 1s.
  const s1 = { id: 38, x: 0, y: 0, z: 0, dir: 0, walk: 1, lie: 0, onLink: false, stuck: 2.5, path: [{ x: 0, z: 3 }] }
  const s2 = { id: 40, x: 0.02, y: 0, z: 0.02, dir: Math.PI, walk: 1, lie: 0, onLink: false, stuck: 2.5, path: [{ x: 0, z: -3 }] }
  separateGroup([s1, s2], { minSep: 0.62, passes: 2 })
  assert.ok(Math.hypot(s1.x - s2.x, s1.z - s2.z) >= 0.58, "stuck walkers must still be separated")

  // Near-goal walker at lower index (j < i) excluded from `moving` must still separate against higher-index walker.
  const nearGoal = { id: 515, x: 0, y: 0, z: 0, dir: 0, walk: 1, lie: 0, onLink: false, path: [{ x: 0.05, z: 0 }] }
  const passer = { id: 523, x: 0.04, y: 0, z: 0.04, dir: Math.PI, walk: 1, lie: 0, onLink: false, path: [{ x: 0, z: -3 }] }
  separateGroup([nearGoal, passer], { minSep: 0.62, minSepStatic: 0.5, passes: 2 })
  assert.equal(nearGoal.x, 0, "near-goal walker stays at its arrival spot")
  assert.ok(Math.hypot(nearGoal.x - passer.x, nearGoal.z - passer.z) >= 0.48, "passing walker separates from near-goal walker at j < i")

  // Bridge/link spacing: faster walker behind slower walker in same direction holds spacing instead of overtaking through.
  const lead = { id: 267, x: 0.5, y: 0, z: 0, dir: Math.PI / 2, lie: 0, path: [{ x: 4, z: 0 }] }
  const trail = { id: 266, x: 0, y: 0, z: 0, dir: Math.PI / 2, lie: 0, path: [{ x: 4, z: 0 }] }
  const ls = linkSpacing(trail, 1, 0, 0.25, [lead, trail])
  assert.equal(ls.go, 0, "trailing bridge walker yields instead of passing through walker ahead")
  const oncoming = { id: 268, x: 0.1, y: 0, z: 0, dir: -Math.PI / 2, lie: 0, path: [{ x: -4, z: 0 }] }
  const lsOncoming = linkSpacing(trail, 1, 0, 0.25, [oncoming, trail])
  assert.ok(Math.abs(lsOncoming.latShift) > 0 && Math.abs(lsOncoming.latShift) <= 0.141, "bridge lateral yield stays smooth per step")
})

test("courtyard residents change work, stroll, and recreation activities in rain and snow", async () => {
  // @ts-expect-error browser code without types
  const { courtyardWeatherCraft, courtyardWeatherStroll, courtyardWeatherRest } = await import("../web/monastery/bridge.js")

  for (const craft of ["garden", "orchard", "stone yard"]) {
    assert.equal(courtyardWeatherCraft("clear", craft, 0), null)
    const rain = courtyardWeatherCraft("rain", craft, 0)
    const snow = courtyardWeatherCraft("snow", craft, 0)
    assert.ok(rain && rain[1].length > 0, `rain override for ${craft}`)
    assert.ok(snow && snow[1].length > 0, `snow override for ${craft}`)
    assert.notEqual(rain[1], snow[1])
  }
  assert.equal(courtyardWeatherCraft("rain", "scriptorium", 0), null, "indoor crafts continue unchanged")

  const clearStroll = courtyardWeatherStroll("clear", 0, 0, "garden", "scriptorium")
  const rainStroll = courtyardWeatherStroll("rain", 0, 0, "garden", "scriptorium")
  const snowStroll = courtyardWeatherStroll("snow", 0, 0, "garden", "scriptorium")
  assert.equal(clearStroll.say, "Looking over the valley")
  assert.notEqual(rainStroll.say, clearStroll.say)
  assert.notEqual(snowStroll.say, clearStroll.say)

  const clearRest = courtyardWeatherRest("clear", 1, 0)
  const rainRest = courtyardWeatherRest("rain", 1, 0)
  const snowRest = courtyardWeatherRest("snow", 14, 0)
  assert.equal(clearRest.say, "Listening to a story")
  assert.match(rainRest.say, /rain/i)
  assert.match(snowRest.say, /snow/i)
})

test("monastery index is wired to the engine and classic 2D choir is preserved", () => {
  const index = readFileSync(new URL("../web/index.html", import.meta.url), "utf8")
  const choir = readFileSync(new URL("../web/choir.html", import.meta.url), "utf8")
  assert.ok(index.includes('src="/monastery/scene.js"'))
  assert.ok(index.includes('<template id="controls">'))
  assert.ok(index.includes('id="drawer"'))
  assert.ok(index.includes('id="iconDialog"'))
  assert.ok(!index.includes('id="references"'), "References stays inside AI credits, not in the top header")
  assert.ok(index.includes("Use Pause prayers to stop new prayers."), "Settings text matches the Pause prayers button")
  assert.ok(!index.includes('aria-label="Pause"'), "Scene-freeze toggle must not be mislabeled Pause")
  const css = readFileSync(new URL("../web/monastery/monastery.css", import.meta.url), "utf8")
  assert.ok(css.includes("[hidden]{display:none!important}"), "hidden attribute must not be overridden by display rules")
  assert.ok(css.includes("#prayer .openPrayer:not([hidden])"), "openPrayer only sets display when not hidden")
  const scene = readFileSync(new URL("../web/monastery/scene.js", import.meta.url), "utf8")
  assert.ok(scene.includes("userResizedMonastery = !!(hashAgents || savedAgents)"), "saved population marks choice as user-owned across reloads")
  assert.ok(scene.includes("setPeople(Math.max(HOME_AGENTS, engineCount), false, false)"), "engine sync never overwrites localStorage")
  assert.ok(choir.includes('src="/app.js"'))
  assert.ok(existsSync(new URL("../web/assets/icons/mads-0.webp", import.meta.url)))
  assert.ok(existsSync(new URL("../web/assets/icons/mads-1.webp", import.meta.url)))
  assert.ok(existsSync(new URL("../web/assets/sounds/bell.webm", import.meta.url)))
})
