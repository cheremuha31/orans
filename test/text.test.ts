// AI-Model: claude-opus-5-6, gpt-6.3-astra
import assert from "node:assert/strict"
import { test } from "node:test"
import { coAuthors, commitError, markOf, parseMark, unnamed } from "../scripts/ai-marks.ts"
import { PrayerText } from "../server/prompt.ts"
import { errorKind, parseUsage } from "../server/providers/antigravity.ts"
import { AcpError } from "../server/providers/acp.ts"

function split(text: string, size: number) {
  const words: string[] = []
  const pleas: string[] = []
  const prayer = new PrayerText((plea) => pleas.push(plea), (piece) => words.push(piece))
  for (let i = 0; i < text.length; i += size) prayer.add(text.slice(i, i + size))
  prayer.end()
  return { pleas, plea: prayer.plea, text: prayer.text, streamed: words.join("").trimEnd() }
}

test("the plea is separated from the prayer, whatever the pieces are", () => {
  for (const size of [1, 3, 7, 1000]) {
    const { pleas, text, streamed } = split("**Пусть он выспится.**\n\nПервая строка.\nВторая.\n", size)
    assert.deepEqual(pleas, ["Пусть он выспится"])
    assert.equal(text, "Первая строка.\nВторая.")
    assert.equal(streamed, text)
  }
})

test("a prayer without a plea is kept whole", () => {
  const long = "Let the night be long and let the morning come late, because there is nothing at all that has to be done before noon."
  assert.deepEqual(split(long, 5), { pleas: [long], plea: long, text: long, streamed: long })
  for (const line of ["Let them sleep", "Let them sleep\n\n"]) {
    assert.deepEqual(split(line, 2), { pleas: ["Let them sleep"], plea: "Let them sleep", text: "Let them sleep", streamed: "Let them sleep" })
  }
  assert.equal(split("Let them sleep. Let the room stay dark.", 1).plea, "Let them sleep.")
})

test("the quota report is read, and nonsense is refused", () => {
  const bucket = (id: string, remaining_fraction: number | undefined) => ({ id, name: `${id} Remaining`, remaining_fraction, reset_time: "2026-12-30T10:18:01Z" })
  const report = (...buckets: object[]) => JSON.stringify({ command: { data: { groups: [{ buckets }] } } })
  const [weekly, short] = parseUsage(report(bucket("gemini-weekly", 0.973), bucket("gemini-5h", undefined), bucket("3p-weekly", 1)))
  assert.deepEqual([weekly.remaining.toFixed(1), weekly.name, short.remaining], ["97.3", "gemini-weekly", 0])
  assert.throws(() => parseUsage(report()))
  assert.throws(() => parseUsage(report({ id: "gemini-5h", name: "x", remaining_fraction: 1 })))
})

test("errors are sorted by what helps", () => {
  assert.equal(errorKind(new AcpError(-32000, "Authentication required")), "blocked")
  assert.equal(errorKind(new Error("403: This service has been disabled in this account for violation of Terms of Service")), "blocked")
  assert.equal(errorKind(new Error("RESOURCE_EXHAUSTED: quota will reset after 3h")), "quota")
  assert.equal(errorKind(new Error("socket hang up")), "temporary")
})

test("AI marks", () => {
  const known = ["claude-opus-5-6", "gpt-6.3-astra"]
  assert.equal(markOf("#!/bin/sh\n# AI-Model: claude-opus-5-6\n"), "claude-opus-5-6")
  assert.equal(markOf("<!-- AI-Model: claude-opus-5-6, gpt-6.3-astra -->\n# Title"), "claude-opus-5-6, gpt-6.3-astra")
  assert.equal(markOf("/* AI-Model: gpt-6.3-astra */"), "gpt-6.3-astra")
  assert.equal(markOf("\n".repeat(9) + "// AI-Model: gpt-6.3-astra"), null)
  assert.deepEqual(parseMark("claude-opus-5-6, gpt-6.3-astra", known), { models: known })
  assert.ok("error" in parseMark("gpt-7", known))
  assert.ok("error" in parseMark("none", known))
  assert.equal(commitError("Add x\n\nAI-Model: claude-opus-5-6 (high, Pi)", known), null)
  assert.equal(commitError("Fix y\n\nAI-Model: none", known), null)
  assert.ok(commitError("Fix y", known))
  const about = { "claude-opus-5-6": { name: "Claude", coAuthor: "noreply@example.com" }, "gpt-6.3-astra": { name: "Astra" } }
  assert.deepEqual(coAuthors("Add x\n\nAI-Model: claude-opus-5-6 (high, Pi)\nAI-Model: claude-opus-5-6", about), ["Claude <noreply@example.com>"])
  assert.deepEqual(coAuthors("Fix y\n\nAI-Model: none", about), [])
  const marks = { "a.js": "gpt-6.3-astra", "b.js": "gpt-6.3-astra, claude-opus-5-6", "c.png": "none: a photo", "d.js": null }
  assert.deepEqual(unnamed("Fix\n\nAI-Model: claude-opus-5-6 (Pi)", marks).map((line) => line.split(" ")[0]), ["a.js"])
  assert.deepEqual(unnamed("Fix\n\nAI-Model: claude-opus-5-6\nAI-Model: gpt-6.3-astra (review)", marks), [])
  assert.deepEqual(unnamed("Fix\n\nAI-Model: none", marks), [])
  assert.throws(() => coAuthors("Fix y\n\nAI-Model: gpt-6.3-astra", about))
  assert.ok(commitError("Fix y\n\nAI-Model: some-ai", known))
})
