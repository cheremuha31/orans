// AI-Model: claude-opus-5-6, gpt-6.3-astra, gemini-neon
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs"
import { stripTypeScriptTypes } from "node:module"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import { extname, join, normalize, sep } from "node:path"
import type { OransEvent, SourceKind } from "../shared/types.ts"
import type { House } from "./house.ts"
import { PrayerError } from "./providers/provider.ts"
import { SettingsError } from "./settings.ts"

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".hdr": "application/octet-stream",
  ".ktx2": "image/ktx2",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
  ".txt": "text/plain; charset=utf-8",
}

const longestBody = 64 * 1024
/** A viewer that does not read is disconnected, it gets a full state when it is back. */
const longestBacklog = 4 * 1024 * 1024
const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface Login {
  /** The link to open. */
  start: () => Promise<string>
  finish: (code: string) => Promise<void>
}

export interface Parts {
  house: House
  /** The sources that can sign in from the interface. */
  logins?: Partial<Record<SourceKind, Login>>
  /** Stops the program. */
  quit?: () => void
  /** The built interface. */
  web: string
}

export function makeServer(parts: Parts): Server {
  return createServer((request, response) => {
    answer(parts, request, response).catch((error: unknown) => {
      const status = error instanceof HttpError ? error.status : error instanceof SettingsError || error instanceof PrayerError ? 400 : 500
      if (status === 500) console.error(request.method, request.url, error)
      if (response.headersSent) return response.destroy()
      json(response, { error: error instanceof Error ? error.message : String(error) }, status)
    })
  })
}

async function answer(parts: Parts, request: IncomingMessage, response: ServerResponse): Promise<void> {
  const { house, logins = {}, quit } = parts
  // only this computer, and no other website through the browser of the owner
  if (!local.test(request.headers.host ?? "")) throw new HttpError(403, "local only")
  const { origin } = request.headers
  if (origin && !(URL.canParse(origin) && local.test(new URL(origin).host))) throw new HttpError(403, "local only")

  const url = new URL(request.url ?? "/", "http://localhost")
  const route = `${request.method} ${url.pathname}`
  switch (route) {
    // One browser entry point, no build step or second copy of the event reducer.
    case "GET /client.js": {
      const client = readFileSync(new URL("../shared/client.ts", import.meta.url), "utf8")
      response.writeHead(200, { "content-type": types[".js"] })
      return void response.end(stripTypeScriptTypes(client))
    }
    case "GET /api/state":
      return json(response, house.state())
    case "GET /api/events":
      return stream(house, request, response)
    case "PATCH /api/settings":
      return json(response, house.change(await body(request)))
    case "POST /api/plan":
      return json(response, house.preview(await body(request)))
    case "GET /api/prayers": {
      const { searchParams } = url
      const limit = Math.min(500, whole(searchParams, "limit") ?? 50)
      return json(response, house.prayers({ before: whole(searchParams, "before"), sphere: searchParams.get("sphere"), limit }))
    }
    case "GET /api/provenance":
      return json(response, house.provenance())
    case "GET /api/intentions":
      return json(response, house.intentions())
    case "PUT /api/intentions": {
      const { sphere, text } = (await body(request)) as { sphere?: unknown; text?: unknown }
      return json(response, house.setIntention(sphere, text))
    }
    case "GET /api/source":
      return json(response, house.sources())
    case "PUT /api/source":
      return json(response, await house.choose(await body(request)))
    case "DELETE /api/source":
      return json(response, await house.disconnect(((await body(request)) as { kind?: unknown }).kind))
    case "POST /api/login": {
      const { code, kind = "antigravity" } = (await body(request)) as { code?: unknown; kind?: unknown }
      const login = Object.hasOwn(logins, String(kind)) ? logins[kind as SourceKind] : undefined
      if (!login) throw new HttpError(404, "no sign-in here")
      if (code !== undefined && (typeof code !== "string" || !code.trim() || /[\r\n]/.test(code.trim()))) throw new HttpError(400, "code: one line of text")
      try {
        if (code === undefined) return json(response, { url: await login.start() })
        await login.finish(code)
      } catch (error) {
        throw new HttpError(400, error instanceof Error ? error.message : String(error))
      }
      return json(response, {})
    }
    case "POST /api/quit":
      await body(request) // JSON only, so that no other website can do it
      if (!quit) throw new HttpError(404, "cannot be stopped from here")
      json(response, {})
      return quit()
  }
  if (url.pathname.startsWith("/api/")) throw new HttpError(404, "no such address")
  if (request.method !== "GET" && request.method !== "HEAD") throw new HttpError(405, "read only")
  file(parts.web, url.pathname, response)
}

function json(response: ServerResponse, value: unknown, status = 200): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" })
  response.end(JSON.stringify(value))
}

function whole(params: URLSearchParams, name: string): number | undefined {
  const value = params.get(name)
  if (value === null) return undefined
  if (!/^\d{1,15}$/.test(value)) throw new HttpError(400, `${name}: a whole number`)
  return Number(value)
}

async function body(request: IncomingMessage): Promise<unknown> {
  if (!request.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "send JSON")
  let text = ""
  request.setEncoding("utf8")
  for await (const piece of request) {
    text += piece as string
    if (text.length > longestBody) throw new HttpError(413, "too long")
  }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new HttpError(400, "not JSON")
  }
  if (typeof value !== "object" || value === null) throw new HttpError(400, "expected an object")
  return value
}

function stream(house: House, request: IncomingMessage, response: ServerResponse): void {
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" })
  const send = (event: OransEvent) => {
    if (response.writableLength > longestBacklog) return void response.destroy()
    response.write(`data: ${JSON.stringify(event)}\n\n`)
  }
  send({ type: "state", state: house.state() })
  const leave = house.subscribe(send)
  const alive = setInterval(() => response.write(": \n\n"), 20_000)
  request.on("close", () => {
    clearInterval(alive)
    leave()
  })
}

function file(web: string, path: string, response: ServerResponse): void {
  let wanted: string
  try {
    wanted = normalize(join(web, decodeURIComponent(path)))
  } catch {
    throw new HttpError(400, "bad address")
  }
  if (wanted !== web && !wanted.startsWith(web + sep)) throw new HttpError(404, "no such file")
  if (existsSync(wanted) && statSync(wanted).isDirectory()) wanted = join(wanted, "index.html")
  if (!existsSync(wanted)) {
    throw new HttpError(404, path === "/" ? "The interface is not built yet. The engine is running: see docs/INTERFACE.md" : "no such file")
  }
  response.writeHead(200, { "content-type": types[extname(wanted)] ?? "application/octet-stream" })
  createReadStream(wanted).pipe(response)
}
