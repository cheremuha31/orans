// AI-Model: claude-opus-5-6
/** Checks the login, the models and the quota. Does not spend the quota. */
import { readConfig } from "../server/config.ts"
import { Antigravity } from "../server/providers/antigravity.ts"

const config = readConfig()
const provider = new Antigravity(config)
try {
  const models = await provider.open()
  console.log(`Account: ${config.account ? "the one from the config" : "not checked, no account in the config"}`)
  console.log(`Harness: ${provider.author(models[0].id).harness}`)
  console.log(`Models:  ${models.map(({ id }) => id).join(", ")}`)
  for (const { name, remaining, resetAt } of await provider.quota()) {
    console.log(`${name}: ${remaining.toFixed(1)} % left, reset ${new Date(resetAt).toLocaleString()}`)
  }
  console.log(`This computer: up to ${provider.capacity().agents} agents`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await provider.close()
}
