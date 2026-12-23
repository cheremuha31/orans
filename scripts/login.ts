// AI-Model: claude-opus-5-6
/** Signs the monument in to its own Google account. The everyday login of the CLI is not touched. */
import { spawnSync } from "node:child_process"
import { readConfig } from "../server/config.ts"
import { launch } from "../server/program.ts"
import { Antigravity } from "../server/providers/antigravity.ts"

const config = readConfig()
const { program, cwd, env } = new Antigravity(config).prepare()
console.log(config.account ? `Sign in as ${config.account}.` : "Sign in with the account that will pray.")
const { status, error } = spawnSync(...launch(program, ["acp", "--login"]), { cwd, env, stdio: "inherit" })
if (error) console.error(`${program}: ${error.message}`)
process.exit(status ?? 1)
