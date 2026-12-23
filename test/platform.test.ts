// AI-Model: claude-opus-5-6
/** What is different on Linux, macOS and Windows. .github/workflows/check.yml runs all tests on the three. */
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { test, type TestContext } from "node:test"
import { root } from "../server/config.ts"
import { findProgram, homeEnv, launch, shimTarget } from "../server/program.ts"

const windows = process.platform === "win32"
/** As npm 11 writes them. */
const npmScript = `@ECHO off\r\nCALL :find_dp0\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\nendLocal & "%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n`
const npmProgram = `@ECHO off\r\nCALL :find_dp0\r\n"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*\r\n`
const pnpm = `@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\global\\5\\codex.js" %*\r\n) ELSE (\r\n  node  "%~dp0\\global\\5\\codex.js" %*\r\n)\r\n`

function folder(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "orans platform "))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10 }))
  return dir
}

test("the program behind a .cmd is found", () => {
  assert.equal(shimTarget(npmScript), "node_modules\\@openai\\codex\\bin\\codex.js")
  assert.equal(shimTarget(npmProgram), "node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe")
  assert.equal(shimTarget(pnpm), "global\\5\\codex.js")
  assert.equal(shimTarget("@echo off\r\necho hello\r\n"), null)
})

test("a program from the PATH gets its arguments unspoiled", (t) => {
  const dir = folder(t)
  const script = `#!/usr/bin/env node\nconsole.log(JSON.stringify(process.argv.slice(2)))\n`
  if (windows) {
    mkdirSync(join(dir, "node_modules/@openai/codex/bin"), { recursive: true })
    writeFileSync(join(dir, "node_modules/@openai/codex/bin/codex.js"), script)
    writeFileSync(join(dir, "praying.cmd"), npmScript)
    writeFileSync(join(dir, "praying"), "#!/bin/sh\n")
  } else writeFileSync(join(dir, "praying"), script, { mode: 0o755 })
  const path = process.env.PATH
  t.after(() => (process.env.PATH = path))
  process.env.PATH = dir + delimiter + path
  assert.equal(findProgram("praying"), join(dir, windows ? "praying.cmd" : "praying"))
  assert.equal(findProgram("nobody-has-this"), null)
  const args = ["", `He said "yes" & 100 %PATH%`, "две\n\nстроки", "C:\\end\\"]
  assert.deepEqual(JSON.parse(execFileSync(...launch("praying", args), { encoding: "utf8" })), args)
})

test("a program with another home does not see the everyday one", () => {
  const home = join(tmpdir(), "monk")
  const code = "console.log(require('node:os').homedir())"
  const env = { PATH: process.env.PATH, ...homeEnv(home) }
  assert.equal(execFileSync(process.execPath, ["-e", code], { env, encoding: "utf8" }).trim(), home)
})

test("the files keep their ends of lines", () => {
  for (const path of ["agents/supplicant.md", "AI.md", "ai/provenance.json"]) assert.ok(!readFileSync(join(root, path), "utf8").includes("\r"), path)
})

test("the program starts, shows the monument, saves a prayer and quits", async (t) => {
  const dir = folder(t)
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const { port } = probe.address() as AddressInfo
  probe.close()
  await once(probe, "close")
  const env = { ...process.env, ORANS_DATA: join(dir, "data"), ORANS_CONFIG: join(dir, "config") }
  const child = spawn(process.execPath, [join(root, "server/main.ts"), "--port", String(port)], { env, stdio: ["ignore", "pipe", "inherit"] })
  const ended = once(child, "exit")
  t.after(async () => {
    child.kill()
    await ended
  })
  await once(child.stdout, "data")
  const base = `http://127.0.0.1:${port}`
  assert.match(await (await fetch(base)).text(), /<html/)
  for (const path of ["/client.js", "/app.js", "/assets/mourners.glb", "/api/provenance"]) assert.equal((await fetch(base + path)).status, 200, path)
  const { options, current } = (await (await fetch(`${base}/api/source`)).json()) as { options: string[]; current: string }
  assert.deepEqual([current, options.length], ["simulation", 6])
  const send = (method: string, path: string, body: object) =>
    fetch(base + path, { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } })
  await send("PUT", "/api/intentions", { sphere: "sleep", text: "сон" })
  assert.match(readFileSync(join(dir, "config/intentions.json"), "utf8"), /сон/)
  await send("PATCH", "/api/settings", { speed: 120 })
  let prayers: unknown[] = []
  for (let k = 0; k < 300 && !prayers.length; k++) {
    prayers = (await (await fetch(`${base}/api/prayers`)).json()) as unknown[]
    await new Promise((next) => setTimeout(next, 100))
  }
  assert.ok(prayers.length, "a prayer is in the archive")
  await send("POST", "/api/quit", {})
  assert.deepEqual(await ended, [0, null])
})
