// AI-Model: gpt-6.3-astra, claude-opus-5-6
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

interface Place {
  x: number
  z: number
  height: number
}

test("every agent has its own place on the floor of the hall, from one to the maximum", async () => {
  // @ts-expect-error browser code without types
  const { places } = (await import("../web/nave.js")) as { places: (count: number) => Place[] }
  for (let count = 0; count <= 500; count++) {
    const all = places(count)
    assert.equal(all.length, count)
    assert.equal(new Set(all.map(({ x, z }) => `${x} ${z}`)).size, count)
    for (const { x, z, height } of all) {
      assert.ok(Math.abs(x) < 5, `${count}: between the walls`)
      assert.ok(Math.abs(x) > 1.2, `${count}: the aisle stays free`)
      assert.ok(z <= -5 && z > -22, `${count}: before the wall with the rose`)
      assert.ok(height > 1 && height < 2.7)
    }
  }
})

test("every sphere has its own petal, and the one who calls is the middle of the rose", async () => {
  // @ts-expect-error browser code without types
  const { petalNumber, petalOf } = (await import("../web/nave.js")) as {
    petalNumber: (spheres: { id: string }[], sphere: string) => number
    petalOf: (petal: number) => { x: number; y: number }
  }
  const spheres = JSON.parse(readFileSync(new URL("../data/spheres.json", import.meta.url), "utf8")) as { id: string }[]
  const petals = spheres.map(({ id }) => petalNumber(spheres, id))
  assert.equal(new Set(petals).size, spheres.length)
  assert.deepEqual(petalOf(petalNumber(spheres, "caller")), { x: 0, y: 0 })
  assert.equal(new Set(petals.map((petal) => JSON.stringify(petalOf(petal)))).size, spheres.length)
})

test("a prayer flies in whole words, and none is lost or said twice", async () => {
  // @ts-expect-error browser code without types
  const { wholeWords } = (await import("../web/nave.js")) as { wholeWords: (text: string, done: boolean) => { words: string[]; length: number } }
  const prayer = "Пусть она\n\nуснёт сразу,  без телефона."
  for (let step = 1; step < 9; step++) {
    let sent = 0
    const said: string[] = []
    for (let end = step; ; end += step) {
      const done = end >= prayer.length
      const { words, length } = wholeWords(prayer.slice(sent, end), done)
      said.push(...words)
      sent += length
      if (done) break
    }
    assert.deepEqual(said, prayer.split(/\s+/))
  }
})
