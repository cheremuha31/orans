// AI-Model: claude-opus-5-6
import assert from "node:assert/strict"
import { test } from "node:test"
import { Meter } from "../server/meter.ts"
import { makePlan } from "../server/pacing.ts"
import { defaultSettings } from "../server/settings.ts"
import type { QuotaWindow, Settings } from "../shared/types.ts"

const hour = 3_600_000
const now = Date.UTC(2026, 11, 23, 12)
const measure = { cost: { "gemini-weekly": 0.0043, "gemini-5h": 0.019 }, secondsPerPrayer: 7 }
const capacity = { agents: 500, atOnce: 100 }
const windows = (weekly: number, weeklyHours: number, short: number, shortHours: number): QuotaWindow[] => [
  { id: "gemini-weekly", name: "Weekly Limit", remaining: weekly, resetAt: now + weeklyHours * hour },
  { id: "gemini-5h", name: "Five Hour Limit", remaining: short, resetAt: now + shortHours * hour },
]
const settings = (change: Partial<Settings>): Settings => ({ ...defaultSettings("gemini-4-hydrogen-low", ["a", "b"]), reserve: 0, ...change })

test("even: the weekly quota ends exactly at its reset", () => {
  const plan = makePlan(settings({ agents: 48 }), windows(100, 168, 100, 5), measure, capacity, now)
  assert.equal(Math.round(plan.prayersPerHour), Math.round(100 / 168 / 0.0043))
  assert.equal(plan.speedLimit, "gemini-weekly")
  assert.equal(plan.runsOutAt, null)
  assert.ok(plan.leftAtReset["gemini-weekly"] < 0.001)
  assert.ok(plan.leftAtReset["gemini-5h"] > 80)
})

test("even: near the weekly reset the short window rules", () => {
  const plan = makePlan(settings({ agents: 400 }), windows(80, 6, 20, 2), measure, capacity, now)
  assert.equal(plan.speedLimit, "gemini-5h")
  assert.equal(Math.round(plan.prayersPerHour), Math.round(20 / 2 / 0.019))
})

test("even: the reserve stays", () => {
  const plan = makePlan(settings({ agents: 48, reserve: 10 }), windows(60, 100, 100, 5), measure, capacity, now)
  assert.ok(Math.abs(plan.leftAtReset["gemini-weekly"] - 10) < 0.001)
})

test("max agents: as many as can pray at least once in the longest silence", () => {
  const plan = makePlan(settings({ agents: "max", longestSilence: 60 }), windows(100, 168, 100, 5), measure, capacity, now)
  assert.equal(plan.agents, Math.floor(100 / 168 / 0.0043))
  assert.equal(plan.maxAgentsLimit, "quota")
  assert.ok(plan.perAgentPerHour >= 1)
  const patient = makePlan(settings({ agents: "max", longestSilence: 1440 }), windows(100, 168, 100, 5), measure, capacity, now)
  assert.equal(patient.agents, 500)
  assert.equal(patient.maxAgentsLimit, "computer")
})

test("manual: the speed is obeyed and the end of the quota is told", () => {
  const plan = makePlan(settings({ pace: "manual", agents: 100, speed: 10 }), windows(100, 168, 100, 5), measure, capacity, now)
  assert.equal(plan.prayersPerHour, 1000)
  assert.equal(plan.speedLimit, "speed")
  assert.ok(Math.abs(plan.runsOutAt! - (now + (100 / 4.3) * hour)) < 1000)
})

test("manual with max agents lasts until the reset", () => {
  const plan = makePlan(settings({ pace: "manual", agents: "max", speed: 4 }), windows(100, 168, 100, 5), measure, capacity, now)
  assert.equal(plan.agents, 34)
  assert.equal(plan.runsOutAt, null)
})

test("one agent cannot pray faster than it speaks", () => {
  const plan = makePlan(settings({ agents: 1 }), windows(100, 1, 100, 1), measure, capacity, now)
  assert.equal(Math.round(plan.prayersPerHour), Math.round(3600 / 7))
  assert.equal(plan.speedLimit, "computer")
})

test("nobody prays when a window is spent or unknown", () => {
  for (const quota of [windows(50, 100, 0, 2), windows(0, 100, 100, 5), []]) {
    const plan = makePlan(settings({}), quota, measure, capacity, now)
    assert.equal(plan.gapMs, null)
    assert.equal(plan.prayersPerHour, 0)
    assert.ok(Number.isFinite(plan.maxAgents))
  }
})

/** Lives through a whole week. `real` is the true cost of a prayer compared with the first estimate. */
function week(real: number, noise: number): { left: number; emptyHours: number } {
  const meter = new Meter()
  const usage = { input: 720, cached: 0, output: 203, thoughts: 60 }
  const model = "gemini-4-hydrogen-low"
  const start = now
  let seed = 7
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 2
  let time = start
  let weekly = 100
  let short = 100
  let shortReset = start + 5 * hour
  let lastRead = 0
  let emptyMs = 0
  const end = start + 168 * hour
  while (time < end) {
    if (time >= shortReset) [short, shortReset, lastRead] = [100, shortReset + 5 * hour, 0]
    if (time - lastRead >= 5 * 60_000) {
      const seen = (value: number) => Math.min(100, Math.max(0, value + random() * noise))
      meter.read(
        [
          { id: "gemini-weekly", name: "", remaining: seen(weekly), resetAt: end },
          { id: "gemini-5h", name: "", remaining: seen(short), resetAt: shortReset },
        ],
        time,
      )
      lastRead = time
    }
    const { gapMs } = makePlan(settings({ agents: 100 }), meter.windows(), meter.measure(model), capacity, time)
    if (gapMs === null || weekly <= 0 || short <= 0) {
      time += 60_000
      emptyMs += 60_000
      continue
    }
    weekly -= 0.0043 * real
    short -= 0.019 * real
    meter.prayed(model, usage, 7)
    time += gapMs
  }
  return { left: weekly, emptyHours: emptyMs / hour }
}

for (const real of [0.5, 1, 2]) {
  test(`a whole week with prayers that cost ${real} of the estimate: the quota lasts, and little is left`, () => {
    const { left, emptyHours } = week(real, 0.2)
    assert.ok(left < 2, `${left} % left`)
    assert.ok(emptyHours < 2, `${emptyHours} h without prayers`)
  })
}

test("the meter: spending between readings is subtracted, a new window starts over", () => {
  const meter = new Meter()
  const usage = { input: 720, cached: 0, output: 203, thoughts: 0 }
  meter.read(windows(100, 168, 100, 5), now)
  for (let i = 0; i < 100; i++) meter.prayed("gemini-4-hydrogen-low", usage, 7)
  const [weekly] = meter.windows()
  assert.ok(weekly.remaining < 99.7 && weekly.remaining > 99.4, String(weekly.remaining))
  meter.read(windows(99, 168, 98, 5), now)
  assert.equal(meter.windows()[0].remaining, 99)
  meter.read(windows(100, 336, 100, 10), now + 168 * hour)
  assert.equal(meter.windows()[0].remaining, 100)
})

test("the meter: one prayer that costs ten times more changes the plan a little, many cheap ones are learned", () => {
  const model = "gemini-helium-low"
  const meter = new Meter()
  meter.read(windows(100, 168, 100, 5), now)
  const before = makePlan(settings({ model, agents: "max" }), meter.windows(), meter.measure(model), capacity, now)
  meter.prayed(model, { input: 600, cached: 0, output: 2500, thoughts: 2400 }, 9)
  const after = makePlan(settings({ model, agents: "max" }), meter.windows(), meter.measure(model), capacity, now)
  assert.ok(after.agents < before.agents && after.agents > before.agents * 0.6, `${before.agents} → ${after.agents}`)
  for (let i = 0; i < 300; i++) meter.prayed(model, { input: 600, cached: 0, output: 90, thoughts: 0 }, 2)
  const cheap = (600 * 1.5 + 90 * 7.5) / 1e6
  assert.ok(Math.abs(meter.measure(model).cost["gemini-weekly"] / (cheap * 1.66) - 1) < 0.15)
})

test("a limit that the owner set for the prayers is used up, while the plan keeps its reserve", () => {
  const daily = { id: "daily", name: "", remaining: 100, resetAt: now + 10 * hour, perPrayer: 2, allowance: true }
  const week = { id: "week", name: "", remaining: 60, resetAt: now + 100 * hour, perPrayer: 0 }
  const plan = (left: number) =>
    makePlan(settings({ reserve: 20 }), [daily, { ...week, remaining: left }], { cost: { daily: 2, week: 0 }, secondsPerPrayer: 5 }, { agents: 500, atOnce: 3 }, now)
  assert.equal(Math.round(plan(60).prayersPerHour), 5, "50 prayers in 10 hours")
  assert.deepEqual([Math.round(plan(60).leftAtReset.daily), plan(60).leftAtReset.week], [0, 60])
  assert.equal(plan(20).gapMs, null, "the rest is for the owner's work")
})
