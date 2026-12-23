// AI-Model: claude-opus-5-6, gpt-6.3-astra
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { request } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { makeServer } from "../server/http.ts"
import { Intentions } from "../server/intentions.ts"
import { Monument } from "../server/monument.ts"
import { readProvenance } from "../server/provenance.ts"
import { Simulation } from "../server/providers/simulation.ts"
import { defaultSettings } from "../server/settings.ts"
import { Store } from "../server/store.ts"
import { api } from "../shared/client.ts"
import type { OransEvent, Plan, Prayer, Provenance, State } from "../shared/types.ts"

async function build(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "orans-http-"))
  const web = join(dir, "web")
  mkdirSync(web)
  writeFileSync(join(web, "index.html"), "<p>monument")
  writeFileSync(join(dir, "secret.txt"), "secret")
  const spheres = [{ id: "sleep", name: { en: "Sleep", ru: "Сон" }, about: "sleep" }]
  const store = new Store(":memory:")
  const intentions = new Intentions(join(dir, "intentions.json"))
  const defaults = { ...defaultSettings("simulation-low", ["sleep"]), pace: "manual" as const, speed: 120, agents: 100 }
  const monument = new Monument({ provider: new Simulation(0), store, intentions, spheres, defaults })
  const server = makeServer({ monument, store, intentions, spheres: ["sleep"], provenance: () => readProvenance(store), web })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  await monument.start()
  t.after(async () => {
    server.close()
    server.closeAllConnections()
    await monument.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const { port } = server.address() as AddressInfo
  const base = `http://127.0.0.1:${port}`
  const send = (method: string, path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, { method, body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } })
  /** fetch does not allow a foreign Host header or a path with dots. */
  const raw = (path: string, headers: Record<string, string>) =>
    new Promise<{ status: number; body: string }>((done) =>
      request({ host: "127.0.0.1", port, path, headers }, (response) => {
        let body = ""
        response.on("data", (piece) => (body += String(piece))).on("end", () => done({ status: response.statusCode!, body }))
      }).end(),
    )
  return { base, send, raw }
}

test("settings, plan, stream, prayers and provenance over HTTP", async (t) => {
  const { base, send } = await build(t)
  const state = (await (await fetch(`${base}/api/state`)).json()) as State
  assert.equal(state.simulation, true)
  assert.equal(state.agents.length, 100)

  const plan = (await (await send("POST", "/api/plan", { agents: 7 })).json()) as Plan
  assert.equal(plan.agents, 7)

  const stream = await fetch(`${base}/api/events`)
  assert.equal((await send("PATCH", "/api/settings", { praying: true })).status, 200)
  const seen: OransEvent[] = []
  let text = ""
  for await (const piece of stream.body!.pipeThrough(new TextDecoderStream())) {
    text += piece
    const parts = text.split("\n\n")
    text = parts.pop()!
    for (const part of parts) if (part.startsWith("data: ")) seen.push(JSON.parse(part.slice(6)) as OransEvent)
    if (seen.some(({ type }) => type === "prayer")) break
  }
  assert.equal(seen[0].type, "state")

  const [prayer] = (await (await fetch(`${base}/api/prayers?sphere=sleep&limit=1`)).json()) as Prayer[]
  assert.equal(prayer.by.kind, "simulation")
  assert.deepEqual(await (await fetch(`${base}/api/prayers?before=1`)).json(), [])
  const { made, prayed } = (await (await fetch(`${base}/api/provenance`)).json()) as Provenance
  assert.ok(made.some(({ model }) => model === "claude-opus-5-6"))
  assert.equal(prayed[0].simulation, true)
})

test("the browser gets an executable copy of the shared event reducer without a build", async (t) => {
  const { base } = await build(t)
  const file = await fetch(`${base}/client.js`)
  assert.match(file.headers.get("content-type") ?? "", /javascript/)
  const source = Buffer.from(await file.text()).toString("base64")
  const client: typeof import("../shared/client.ts") = await import(`data:text/javascript;base64,${source}`)
  const state = (await (await fetch(`${base}/api/state`)).json()) as State
  assert.equal(client.apply(state, { type: "words", agent: 1, text: "Let" }).agents[0].words, "Let")
  assert.equal(typeof client.connect, "function")
  assert.equal(typeof client.api.plan, "function")
})

test("the client leaves out what is undefined", async (t) => {
  const { base } = await build(t)
  const real = globalThis.fetch
  t.mock.method(globalThis, "fetch", (path: string, options?: RequestInit) => real(base + path, options))
  assert.deepEqual(await api.prayers({ before: undefined, sphere: undefined, limit: 5 }), [])
  assert.deepEqual(await api.prayers(), [])
})

test("private intentions are kept apart from the state", async (t) => {
  const { base, send } = await build(t)
  assert.deepEqual(await (await send("PUT", "/api/intentions", { sphere: "sleep", text: " rest " })).json(), { sleep: "rest" })
  const state = await (await fetch(`${base}/api/state`)).text()
  assert.ok(state.includes('"hasIntention":true') && !state.includes("rest\""))
  assert.deepEqual(await (await send("PUT", "/api/intentions", { sphere: "sleep", text: "" })).json(), {})
  assert.equal((await send("PUT", "/api/intentions", { sphere: "__proto__", text: "x" })).status, 400)
})

test("bad requests get a reason, other websites get nothing", async (t) => {
  const { base, send, raw } = await build(t)
  const wrong = await send("PATCH", "/api/settings", { speed: -1 })
  assert.equal(wrong.status, 400)
  assert.match(((await wrong.json()) as { error: string }).error, /speed/)
  assert.equal((await send("PATCH", "/api/settings", null)).status, 400)
  assert.equal((await fetch(`${base}/api/settings`, { method: "PATCH", body: "praying" })).status, 415)
  assert.equal((await fetch(`${base}/api/prayers?limit=x`)).status, 400)
  assert.equal((await fetch(`${base}/api/none`)).status, 404)
  assert.equal((await send("PATCH", "/api/settings", { praying: true }, { origin: "https://example.com" })).status, 403)
  assert.equal((await send("PATCH", "/api/settings", { speed: 5 }, { origin: "http://localhost:5173" })).status, 200)
  assert.equal((await raw("/api/state", { host: "example.com" })).status, 403)
})

test("only the interface folder is served", async (t) => {
  const { base, raw } = await build(t)
  assert.equal(await (await fetch(base)).text(), "<p>monument")
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/%zz"]) {
    const { status, body } = await raw(path, { host: "localhost" })
    assert.ok(status >= 400 && !body.includes("secret\n") && body !== "secret", path)
  }
})
