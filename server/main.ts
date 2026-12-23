// AI-Model: claude-opus-5-6
import { spawn } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { configDir, dataDir, readConfig, readSource, root, saveSource, supplicant } from "./config.ts"
import { defaultPlanPerDay, House } from "./house.ts"
import { makeServer } from "./http.ts"
import { Intentions } from "./intentions.ts"
import type { SphereText } from "./monument.ts"
import type { PlanKind } from "../shared/types.ts"
import { findProgram } from "./program.ts"
import { readProvenance } from "./provenance.ts"
import { Antigravity } from "./providers/antigravity.ts"
import { Claude } from "./providers/claude.ts"
import { Codex, CodexLogin } from "./providers/codex.ts"
import { AntigravityLogin } from "./providers/login.ts"
import { OpenAi } from "./providers/openai.ts"
import { Simulation } from "./providers/simulation.ts"
import { Store } from "./store.ts"

const { values } = parseArgs({
  options: {
    /** Only the simulation, for work on the visuals. */
    simulate: { type: "boolean", default: false },
    /** Shows the monument in the browser. When Orans runs already, only this. */
    open: { type: "boolean", default: false },
    port: { type: "string" },
  },
})
const config = readConfig()
const port = Number(values.port ?? process.env.PORT ?? config.port)
// not 127.0.0.1: the sign-in of OpenRouter comes back to localhost, and a browser keeps the two apart
const address = `http://localhost:${port}`

const house = new House({
  spheres: JSON.parse(readFileSync(join(root, "data/spheres.json"), "utf8")) as SphereText[],
  intentions: new Intentions(join(values.simulate ? join(dataDir, "simulation") : configDir, "intentions.json")),
  options: values.simulate ? ["simulation"] : ["simulation", "openrouter", "claude", "codex", "antigravity", "local"],
  config: values.simulate ? { kind: "simulation" } : readSource(),
  save: values.simulate ? () => {} : saveSource,
  // invented prayers never mix with real ones
  store: (kind) =>
    kind === "simulation" ? new Store(join(dataDir, "simulation/orans.db")) : new Store(join(dataDir, "orans.db"), kind === "antigravity" ? "" : `${kind}:`),
  provider: ({ kind, openrouterKey, localUrl, localKey, localPerDay, planPerDay }, store) => {
    if (kind === "antigravity") return new Antigravity(config)
    // a limit counts only its own prayers
    const said = (harness: string) => (since: number) => store.since(since, harness)
    const plan = (one: PlanKind, harness: string) => ({ system: supplicant(), perDay: planPerDay?.[one] ?? defaultPlanPerDay, said: said(harness) })
    if (kind === "claude") return new Claude(plan(kind, "Claude Code"), config.claude)
    if (kind === "codex") return new Codex(plan(kind, "Codex"), config.codex)
    if (kind === "openrouter") return new OpenAi({ kind, system: supplicant(), key: openrouterKey, said: said("OpenRouter") })
    if (kind === "local") return new OpenAi({ kind, system: supplicant(), url: localUrl, key: localKey, perDay: localPerDay, said: said(new URL(localUrl!).host) })
    return new Simulation()
  },
  provenance: readProvenance,
  // the first start shows at once what it is
  firstSettings: (kind) => (kind === "simulation" && !values.simulate ? { praying: true, pace: "manual", speed: 20 } : {}),
  installed: (kind) => findProgram({ antigravity: config.agy, claude: config.claude, codex: config.codex }[kind as string] ?? kind) !== null,
})
const logins = { antigravity: new AntigravityLogin(new Antigravity(config)), codex: new CodexLogin(config.codex) }

const built = join(root, "web/dist")
const web = existsSync(built) ? built : join(root, "web")
const server = makeServer({ house, web, logins: values.simulate ? {} : logins, quit: () => void stop() })

function openBrowser(): void {
  const [program, ...args] = { darwin: ["open"], win32: ["cmd", "/c", "start", ""] }[process.platform as string] ?? ["xdg-open"]
  const child = spawn(program, [...args, address], { detached: true, stdio: "ignore" })
  child.once("error", () => console.log(`Open ${address} in a browser.`))
  child.unref()
}

/** Is it this program that has the port? */
async function runsAlready(): Promise<boolean> {
  try {
    const state = (await (await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(3000) })).json()) as { spheres?: unknown }
    return Array.isArray(state.spheres)
  } catch {
    return false
  }
}

server.once("error", async (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") {
    console.error(error)
    process.exit(1)
  }
  if (values.open && (await runsAlready())) {
    console.log(`Orans is running already: ${address}`)
    openBrowser()
    return
  }
  console.error(`Port ${port} is busy: Orans may be running already. Another one: --port 47841`)
  process.exit(1)
})
// the port first: a second copy must not start agents
server.listen(port, "127.0.0.1", () => {
  console.log(`Orans: ${address}${values.simulate ? " (simulation, no AI is running)" : ""}`)
  if (values.open) openBrowser()
  void house.start()
})

let stopping = false
async function stop(): Promise<void> {
  if (stopping) return process.exit(1)
  stopping = true
  for (const login of Object.values(logins)) login.cancel()
  server.close()
  server.closeAllConnections()
  await house.stop()
  process.exit(0)
}
process.on("SIGINT", () => void stop())
process.on("SIGTERM", () => void stop())
