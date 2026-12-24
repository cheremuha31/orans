// AI-Model: gpt-6.3-astra, claude-opus-5-6
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"

interface Place {
  x: number
  y: number
  height: number
  face: number
}

test("every choir fits and stays centered in the space left by the controls, reading column or subtitle", async () => {
  // @ts-expect-error browser code without types
  const { places, pose } = (await import("../web/choir.js")) as {
    places: (count: number, w: number, h: number) => Place[]
    pose: (seat: Place, time: number, phase: number, bow: number, lift: number) => { x: number; y: number }
  }
  for (const [w, h] of [[320, 710], [390, 410], [524, 960], [870, 590], [1440, 720], [740, 120]] as const) {
    for (let count = 0; count <= 500; count++) {
      const all = places(count, w, h)
      assert.equal(all.length, count)
      assert.equal(new Set(all.map(({ x, y }) => `${x} ${y}`)).size, count)
      assert.equal(all.reduce((sum, seat) => sum + seat.x, 0), 0)
      for (const seat of all) {
        const { x, y, height, face } = seat
        assert.ok(height > 0 && x * face <= 0)
        assert.ok(Math.abs(x) + height * .38 < w / 2, "the train stays in frame even during a bow")
        assert.ok(y - 1.1 * height > 0 && y + .04 * height < h)
        const hand = pose(seat, 1, 0, 0, 1)
        assert.ok(Math.abs(hand.x) < w / 2 && hand.y > 0 && hand.y < h)
      }
    }
  }
})

test("a bow lowers the hands and a prayer lifts them from the folded pose", async () => {
  // @ts-expect-error browser code without types
  const { pose } = await import("../web/choir.js")
  for (const face of [-1, 1]) {
    const seat = { x: 0, y: 100, height: 100, face }
    const rest = pose(seat, 0, 0, 0, 0)
    const raised = pose(seat, 0, 0, 0, 1)
    const bowed = pose(seat, 0, 0, 1, 0)
    assert.ok(raised.y < rest.y - 15 && bowed.y > rest.y + 15)
    assert.ok(bowed.knee > rest.knee && bowed.tilt > rest.tilt)
    assert.ok(raised.x * face > rest.x * face)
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

test("sphere names flank the glass in petal order, without overlapping adjacent labels", async () => {
  // @ts-expect-error browser code without types
  const { labelPoint } = await import("../web/nave.js")
  for (const r of [98, 126, 180, 320]) {
    assert.equal(labelPoint(0, r).x, 0)
    for (let i = 1; i <= 8; i++) {
      const right = labelPoint(i, r)
      const left = labelPoint(17 - i, r)
      assert.ok(right.x > r && left.x === -right.x && left.y === right.y)
      if (i > 1) assert.ok(right.y - labelPoint(i - 1, r).y >= .285 * r)
    }
  }
})

test("public readings keep the request with the words, including streaming and older records", async () => {
  // @ts-expect-error browser code without types
  const { readingText } = await import("../web/lection.js")
  const p = { personal: false, plea: "One quiet night", words: "Let", text: "Let them sleep." }
  assert.deepEqual(readingText(p, true), { plea: p.plea, words: p.words })
  assert.deepEqual(readingText(p, false), { plea: p.plea, words: p.text })
  assert.deepEqual(readingText({ personal: false, text: p.text }), { plea: "", words: p.text })
  assert.deepEqual(readingText({ ...p, plea: p.text }), { plea: "", words: p.text })
})

test("private words and pleas stay out of every public preview, even with a missing privacy flag", async () => {
  // @ts-expect-error browser code without types
  const { readingText } = await import("../web/lection.js")
  const p = { personal: true, plea: "private request", words: "partial", text: "private body" }
  for (const live of [true, false]) {
    for (const personal of [true, undefined]) {
      assert.deepEqual(readingText({ ...p, personal }, live), { plea: "", words: "Private prayer" })
    }
  }
  assert.deepEqual(readingText(p, false, true), { plea: p.plea, words: p.text })
  assert.equal(readingText(p, false).words, "Private prayer")
})

test("coverage counts distinct enabled spheres in completed owner prayers only", async () => {
  // @ts-expect-error browser code without types
  const { recentSpheres } = await import("../web/lection.js")
  const spheres = JSON.parse(readFileSync(new URL("../data/spheres.json", import.meta.url), "utf8")) as { id: string; enabled: boolean }[]
  const recent = spheres.map(({ id }) => ({ sphere: id, recipient: "owner" }))
  for (const s of spheres) s.enabled = true
  assert.equal(recentSpheres({ spheres, recent }), "17 of 17 spheres")
  spheres[0].enabled = false
  const records = [recent[0], recent[1], recent[1], { sphere: "mind" }, { ...recent[2], personal: true }]
  assert.equal(recentSpheres({ spheres, recent: records }), "2 of 16 spheres")
  assert.equal(recentSpheres({ spheres, recent: [] }), "0 of 16 spheres")
})

test("the last bead keeps the paused scene awake only until its flash fades", async () => {
  // @ts-expect-error browser code without types
  const { settlePetals } = await import("../web/nave.js")
  const levels = new Float32Array([0, 1.35, 0.2])
  const background = new Float32Array([0, 0.16, 0.16])
  let frames = 0
  while (settlePetals(levels, background, 1 / 30, false)) {
    assert.ok(++frames < 100, "the render loop must eventually sleep")
  }
  assert.ok(frames > 80, "the last flash should decay for nearly three seconds")
  assert.deepEqual(levels, background)
})

test("reduced motion clears the previous speaker even with no elapsed time", async () => {
  // @ts-expect-error browser code without types
  const { settlePetals } = await import("../web/nave.js")
  const levels = new Float32Array([1, 0, 1.35])
  const background = new Float32Array([0.16, 1, 0])
  assert.equal(settlePetals(levels, background, 0, true), false)
  assert.deepEqual(levels, background)
})

test("each whole word yields one bead, including the last partial chunk", async () => {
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

test("every sphere has a work of its own, and the document names every source", async () => {
  // @ts-expect-error browser code without types
  const { plates, roots } = (await import("../web/references.js")) as {
    plates: Record<string, { title: string; by: string; why: string; link: string; license: string }>
    roots: { part: string; source: string; text: string; link: string }[]
  }
  const file = (path: string) => new URL(`../${path}`, import.meta.url)
  const spheres = JSON.parse(readFileSync(file("data/spheres.json"), "utf8")) as { id: string }[]
  assert.deepEqual(Object.keys(plates).sort(), spheres.map(({ id }) => id).sort())
  const page = readFileSync(file("docs/REFERENCES.md"), "utf8")
  for (const [sphere, { title, by, why, link, license }] of Object.entries(plates)) {
    for (const size of ["", "-small"]) assert.ok(existsSync(file(`web/assets/plates/${sphere}${size}.webp`)), sphere)
    for (const part of [title, by, why, link, license]) assert.ok(page.includes(part), `docs/REFERENCES.md: ${sphere}: ${part}`)
  }
  for (const { part, source, text, link } of roots) for (const words of [part, source, text, link]) assert.ok(page.includes(words), `docs/REFERENCES.md: ${words}`)
})

test("the day has eight hours of prayer", async () => {
  // @ts-expect-error browser code without types
  const { canonicalHour, daylight } = (await import("../web/references.js")) as Record<"canonicalHour", (date: Date) => string> & Record<"daylight", (date: Date) => number>
  const at = (hour: number) => new Date(2026, 11, 23, hour)
  assert.deepEqual([0, 1, 2, 5, 6, 9, 12, 15, 18, 21].map((hour) => canonicalHour(at(hour))), ["Compline", "Compline", "Matins", "Lauds", "Prime", "Terce", "Sext", "Nones", "Vespers", "Compline"])
  assert.equal(daylight(at(0)), 0)
  assert.equal(daylight(at(12)), 1)
})
