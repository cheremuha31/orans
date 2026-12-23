// AI-Model: gpt-6.3-astra
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

interface Seat {
  x: number
  y: number
  size: number
}
const vigil = new URL("../web/vigil.js", import.meta.url)
const engraving = new URL("../web/engraving.js", import.meta.url)

test("every agent has a distinct seat in the nave, from one to the maximum", async () => {
  const { seats }: { seats: (count: number, half: number) => Seat[] } = await import(vigil.href)
  for (const half of [180, 250, 500, 800, 1200]) {
    for (let n = 1; n <= 500; n++) {
      const places = seats(n, half)
      assert.equal(places.length, n)
      const rows = new Map<number, Set<number>>()
      for (const { x, y, size } of places) {
        assert.ok(Math.abs(x) < half && y > 500 && y < 800 && size > 0)
        const row = rows.get(y) ?? new Set<number>()
        assert.ok(!row.has(x))
        row.add(x)
        rows.set(y, row)
      }
    }
  }
})

test("every sphere has its own seal", async () => {
  const { seals } = await import(engraving.href)
  const spheres = JSON.parse(readFileSync(new URL("../data/spheres.json", import.meta.url), "utf8")) as { id: string }[]
  assert.deepEqual(Object.keys(seals).sort(), spheres.map(({ id }) => id).sort())
  assert.equal(new Set(Object.values(seals)).size, spheres.length)
})
