// AI-Model: claude-opus-5-6
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { configDir, dataDir, readConfig, root } from "./config.ts"
import { makeServer } from "./http.ts"
import { Intentions } from "./intentions.ts"
import { Monument, type SphereText } from "./monument.ts"
import { readProvenance } from "./provenance.ts"
import { Antigravity } from "./providers/antigravity.ts"
import { Simulation } from "./providers/simulation.ts"
import { defaultSettings } from "./settings.ts"
import { Store } from "./store.ts"

const { values } = parseArgs({ options: { simulate: { type: "boolean", default: false }, port: { type: "string" } } })
const config = readConfig()
const port = Number(values.port ?? process.env.PORT ?? config.port)
// invented prayers never mix with real ones
const data = values.simulate ? join(dataDir, "simulation") : dataDir

const spheres = JSON.parse(readFileSync(join(root, "data/spheres.json"), "utf8")) as SphereText[]
const ids = spheres.map(({ id }) => id)
const store = new Store(join(data, "orans.db"))
const intentions = new Intentions(join(values.simulate ? data : configDir, "intentions.json"))
const provider = values.simulate ? new Simulation() : new Antigravity(config)
const defaults = defaultSettings(values.simulate ? "simulation-low" : "gemini-helium-low", ids)
const monument = new Monument({ provider, store, intentions, spheres, defaults })

const built = join(root, "web/dist")
const web = existsSync(built) ? built : join(root, "web")
const server = makeServer({ monument, store, intentions, spheres: ids, provenance: () => readProvenance(store), web })

server.once("error", (error: NodeJS.ErrnoException) => {
  console.error(error.code === "EADDRINUSE" ? `Port ${port} is busy: Orans may be running already. Another one: --port 47841` : error)
  process.exit(1)
})
// the port first: a second copy must not start agents
server.listen(port, "127.0.0.1", () => {
  console.log(`Orans: http://127.0.0.1:${port}${values.simulate ? " (simulation, no AI is running)" : ""}`)
  void monument.start()
})

let stopping = false
async function stop(): Promise<void> {
  if (stopping) return process.exit(1)
  stopping = true
  server.close()
  server.closeAllConnections()
  await monument.stop()
  store.close()
  process.exit(0)
}
process.on("SIGINT", () => void stop())
process.on("SIGTERM", () => void stop())
