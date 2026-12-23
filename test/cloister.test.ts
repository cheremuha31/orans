// AI-Model: gpt-6.3-astra, claude-opus-5-6
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

interface Place {
  x: number
  z: number
  height: number
}

test("every agent has its own place on the floor of the cloister, from one to the maximum", async () => {
  // @ts-expect-error browser code without types
  const { places } = (await import("../web/cloister.js")) as { places: (count: number) => Place[] }
  for (let count = 0; count <= 500; count++) {
    const all = places(count)
    assert.equal(all.length, count)
    assert.equal(new Set(all.map(({ x, z }) => `${x} ${z}`)).size, count)
    for (const { x, z, height } of all) {
      assert.ok(x > -2.1 && x < 2.05, `${count}: between the walls`)
      assert.ok(Math.abs(x) > 0.4, `${count}: the aisle stays free`)
      assert.ok(z <= -3 && z > -24, `${count}: before the end of the cloister`)
      assert.ok(height > 0.7 && height < 1.4)
    }
  }
})

test("every sphere has its own seal", async () => {
  // @ts-expect-error browser code without types
  const { seals } = (await import("../web/seals.js")) as { seals: Record<string, string> }
  const spheres = JSON.parse(readFileSync(new URL("../data/spheres.json", import.meta.url), "utf8")) as { id: string }[]
  assert.deepEqual(Object.keys(seals).sort(), spheres.map(({ id }) => id).sort())
  assert.equal(new Set(Object.values(seals)).size, spheres.length)
})
