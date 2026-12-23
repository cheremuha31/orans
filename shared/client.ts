// AI-Model: claude-opus-5-6
/** For the browser: keeps a State up to date from the event stream. No dependencies. */
import type { Agent, OransEvent, Plan, Prayer, Provenance, Settings, SourceChange, SourceKind, Sources, State } from "./types.ts"

const recentKept = 60

function changeAgent(state: State, id: number, change: (agent: Agent) => Partial<Agent>): State {
  return { ...state, agents: state.agents.map((agent) => (agent.id === id ? { ...agent, ...change(agent) } : agent)) }
}

/** Returns a new State. Objects that did not change keep their identity. */
export function apply(state: State, event: OransEvent): State {
  switch (event.type) {
    case "state":
      return event.state
    case "status":
      return { ...state, status: event.status }
    case "settings":
      return { ...state, settings: event.settings, by: event.by }
    case "models":
      return { ...state, models: event.models }
    case "spheres":
      return { ...state, spheres: event.spheres }
    case "quota":
      return { ...state, quota: event.quota }
    case "plan":
      return { ...state, plan: event.plan }
    case "agents":
      return { ...state, agents: event.agents }
    case "agent":
      return changeAgent(state, event.id, () => event.change)
    case "schedule":
      return {
        ...state,
        agents: state.agents.map((agent) => (agent.id in event.next ? { ...agent, nextPrayerAt: event.next[agent.id] } : agent)),
      }
    case "thought":
      return changeAgent(state, event.agent, () => ({ thought: event.text }))
    case "plea":
      return changeAgent(state, event.agent, () => ({ phase: "praying", plea: event.text }))
    case "words":
      return changeAgent(state, event.agent, (agent) => ({ phase: "praying", words: agent.words + event.text }))
    case "prayer": {
      const { prayer } = event
      const next = changeAgent(state, prayer.agent, (agent) => ({
        phase: "waiting",
        thought: "",
        plea: null,
        words: "",
        by: null,
        personal: false,
        prayers: agent.prayers + 1,
        lastPrayer: prayer,
      }))
      return {
        ...next,
        total: next.total + 1,
        recent: [prayer, ...next.recent].slice(0, recentKept),
        spheres: next.spheres.map((sphere) => (sphere.id === prayer.sphere ? { ...sphere, prayers: sphere.prayers + 1 } : sphere)),
      }
    }
  }
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const answer = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(answer.error ?? `${response.status}`)
  return answer
}

export const api = {
  /** Any part of the settings. Rejects with a readable message when a value is out of range. */
  settings: (change: Partial<Settings>) => send<Settings>("PATCH", "/api/settings", change),
  /** What the plan would be with this change. Changes nothing. */
  plan: (change: Partial<Settings>) => send<Plan>("POST", "/api/plan", change),
  prayers: (query: { before?: number; sphere?: string; limit?: number } = {}) =>
    send<Prayer[]>("GET", `/api/prayers?${new URLSearchParams(Object.entries(query).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])))}`),
  provenance: () => send<Provenance>("GET", "/api/provenance"),
  /** Private texts of the owner, by sphere id. */
  intentions: () => send<Record<string, string>>("GET", "/api/intentions"),
  /** An empty text removes it. */
  setIntention: (sphere: string, text: string) => send<Record<string, string>>("PUT", "/api/intentions", { sphere, text }),
  sources: () => send<Sources>("GET", "/api/source"),
  /** Tries it first. Rejects with the reason, and the old one stays. */
  choose: (change: SourceChange) => send<Sources>("PUT", "/api/source", change),
  /** Forgets the key. */
  disconnect: (kind: SourceKind) => send<Sources>("DELETE", "/api/source", { kind }),
  /** Antigravity or Codex: the link to open. The rest is not on the website, where no program can run. */
  startLogin: (kind: SourceKind = "antigravity") => send<{ url: string }>("POST", "/api/login", { kind }),
  /** Antigravity needs the code that Google shows. Codex hears it by itself, with any code this only waits. */
  finishLogin: (code: string, kind: SourceKind = "antigravity") => send<object>("POST", "/api/login", { kind, code }),
  quit: () => send<object>("POST", "/api/quit", {}),
}

/**
 * Calls back with every event and the State after it. The browser reconnects by itself,
 * and every connection starts with a full "state" event. Returns a function that disconnects.
 */
export function connect(onEvent: (state: State, event: OransEvent) => void, onConnection?: (open: boolean, reason?: string) => void): () => void {
  const source = new EventSource("/api/events")
  let state: State | null = null
  source.onmessage = (message) => {
    const event = JSON.parse(message.data as string) as OransEvent
    if (event.type === "state") state = event.state
    else if (state) state = apply(state, event)
    if (state) onEvent(state, event)
  }
  source.onopen = () => onConnection?.(true)
  source.onerror = () => onConnection?.(false)
  return () => source.close()
}
