// AI-Model: claude-opus-5-6
import assert from "node:assert/strict"
import { test } from "node:test"
// @ts-expect-error browser code without types
import { publicFragment, ranks } from "../web/procession.js"

test("the ranks of the temple hold every agent, on a wide screen and on a phone", () => {
  for (const aspect of [0.5, 1.2, 1.8])
    for (let count = 0; count <= 500; count++) {
      const { counts, rows } = ranks(count, aspect) as { counts: number[]; rows: number }
      assert.equal(counts.length, rows)
      assert.equal(counts.reduce((sum, n) => sum + n, 0), count)
      assert.ok(counts.every((n) => n > 0), `${count} agents`)
    }
})

test("words rise in the air only from a public prayer that is being said", () => {
  const agent = { phase: "praying", personal: false, by: { kind: "ai" }, words: "Let the night pass wh" }
  assert.equal(publicFragment(agent), "the night pass")
  assert.equal(publicFragment({ ...agent, personal: true }), "")
  assert.equal(publicFragment({ ...agent, phase: "waiting" }), "")
  assert.equal(publicFragment({ ...agent, words: "Пусть одна ночь про" }), "Пусть одна ночь")
})
