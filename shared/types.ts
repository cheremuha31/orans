// AI-Model: claude-opus-5-6, gpt-6.3-astra
/** The contract between the engine and whatever draws it. Described in docs/INTERFACE.md. */

export type Language = "ru" | "en"

/** How an agent prays. A hint for the pose and the rhythm. */
export type Voice = "plea" | "thanks" | "lament" | "vow" | "whisper" | "litany"

export interface Sphere {
  id: string
  name: Record<Language, string>
  about: string
  /** Agents pray for it now. */
  enabled: boolean
  /** The owner wrote a private intention for it. The text itself is only in GET /api/intentions. */
  hasIntention: boolean
  /** Prayers said for it since the monument was built. */
  prayers: number
}

/** Who made a text. Show it wherever the text is shown. */
export interface Author {
  /** "simulation": no AI ran, the text is a canned sample. */
  kind: "ai" | "simulation"
  /** Without the effort: "gemini-4-hydrogen". */
  model: string
  /** For people: "Gemini Hydrogen". */
  name: string
  effort: string
  /** What ran the model. */
  harness: string
}

export interface Usage {
  input: number
  cached: number
  /** With thoughts. */
  output: number
  thoughts: number
}

export interface Prayer {
  id: number
  /** Epoch milliseconds of the end, like all times here. */
  at: number
  agent: number
  sphere: string
  voice: Voice
  language: Language
  /** Symbolic dedication, never an account id. Absent in older archives. */
  recipient?: "owner"
  /** The concrete request, or the opening sentence. Older prayers may lack it. */
  plea: string | null
  text: string
  by: Author
  usage: Usage
  seconds: number
  /** Was asked with a private intention and may give it away: hide it in public views. */
  personal: boolean
}

/** waiting: kneels in silence. thinking: a model runs, no words yet. praying: the words are coming. */
export type Phase = "waiting" | "thinking" | "praying"

export interface Agent {
  /** 1, 2, 3… also its name. */
  id: number
  sphere: string
  voice: Voice
  phase: Phase
  /** Of the prayer being said now. */
  thought: string
  plea: string | null
  words: string
  /** Who says the prayer now, null in silence. The settings may already name another model for the next ones. */
  by: Author | null
  /** The prayer being said now was asked with a private intention, see Prayer.personal. */
  personal: boolean
  /** Null while it prays and while the monument rests. */
  nextPrayerAt: number | null
  /** In this run of the server. */
  prayers: number
  lastPrayer: Prayer | null
}

export interface Settings {
  praying: boolean
  /** manual: `speed` rules. even: the speed is computed so that the quota lasts exactly until its reset. */
  pace: "manual" | "even"
  /** Prayers of one agent per hour, for the manual pace. */
  speed: number
  /** "max": as many as the quota and this computer can carry, see Plan.maxAgents. */
  agents: number | "max"
  /** With the even pace and "max" agents: nobody is silent for longer than this many minutes. */
  longestSilence: number
  /** Percent of every quota window that is never spent. */
  reserve: number
  /** With the effort: "gemini-4-hydrogen-low". */
  model: string
  language: Language
  /** Ids of the spheres that are prayed for. */
  spheres: string[]
}

export type StatusKind =
  | "resting" // paused by the owner
  | "starting"
  | "praying"
  | "exhausted" // the quota is spent, goes on by itself at `until`
  | "retrying" // a temporary failure, next try at `until`
  | "blocked" // needs the owner: signed out, wrong account, access refused

export interface Status {
  kind: StatusKind
  message: string
  until: number | null
}

export interface QuotaWindow {
  id: string
  name: string
  /** Now: the last reading minus what was spent after it. */
  remaining: number
  resetAt: number
  /** Percent one prayer takes, when the limit counts requests. Otherwise it is learned. */
  perPrayer?: number
  /** The owner set this limit for the prayers alone, so the reserve does not apply. */
  allowance?: boolean
}

export interface Quota {
  windows: QuotaWindow[]
  readAt: number | null
}

export interface Plan {
  agents: number
  prayersPerHour: number
  perAgentPerHour: number
  /** From one start to the next, over all agents. Null when nobody can pray. */
  gapMs: number | null
  /** What holds the speed down: the setting, a quota window id, or the computer. */
  speedLimit: "speed" | "computer" | (string & {})
  maxAgents: number
  maxAgentsLimit: "quota" | "computer"
  /** Percent of each quota window per prayer, learned from real use. */
  cost: Record<string, number>
  /** When the quota ends at this speed, null if it lasts until its reset. */
  runsOutAt: number | null
  /** Percent left in each window at its reset, at this speed. */
  leftAtReset: Record<string, number>
}

export interface ModelOption {
  id: string
  name: string
}

/** Who prays: canned samples, free models of OpenRouter, a model on this computer, or the CLI of a plan. */
export type SourceKind = "simulation" | "openrouter" | "local" | "antigravity" | "claude" | "codex"
/** The plans that the owner also works with: the prayers get a number a day. */
export type PlanKind = "claude" | "codex"

/** GET /api/source. Keys are never sent back. */
export interface Sources {
  current: SourceKind
  /** The ones that work here: a browser tab cannot run a CLI. */
  options: SourceKind[]
  openrouter: { connected: boolean }
  local: { url: string; hasKey: boolean; perDay: number }
  antigravity: { installed: boolean }
  claude: { installed: boolean; perDay: number }
  codex: { installed: boolean; perDay: number }
}

/** PUT /api/source. What is left out stays as it was. */
export interface SourceChange {
  kind: SourceKind
  key?: string
  url?: string
  perDay?: number
}

export interface State {
  simulation: boolean
  source: SourceKind
  status: Status
  settings: Settings
  plan: Plan
  quota: Quota
  /** Who says the prayers that begin now. Those being said have their own Agent.by. */
  by: Author
  models: ModelOption[]
  spheres: Sphere[]
  agents: Agent[]
  /** Newest first, a few dozen. More from GET /api/prayers. */
  recent: Prayer[]
  /** Prayers said since the monument was built. */
  total: number
}

export type OransEvent =
  | { type: "state"; state: State }
  | { type: "status"; status: Status }
  | { type: "settings"; settings: Settings; by: Author }
  | { type: "models"; models: ModelOption[] }
  | { type: "spheres"; spheres: Sphere[] }
  | { type: "quota"; quota: Quota }
  | { type: "plan"; plan: Plan }
  /** The agents changed: replaces the whole list. */
  | { type: "agents"; agents: Agent[] }
  | { type: "agent"; id: number; change: Partial<Agent> }
  /** nextPrayerAt by agent id, sent when the speed changes. */
  | { type: "schedule"; next: Record<number, number | null> }
  | { type: "thought"; agent: number; text: string }
  | { type: "plea"; agent: number; text: string }
  /** The next piece of the prayer, to be added to Agent.words. */
  | { type: "words"; agent: number; text: string }
  /** Amen: the prayer is finished. */
  | { type: "prayer"; prayer: Prayer }

/** GET /api/provenance */
export interface Provenance {
  /** Who made the project, by file. Generated from the marks in the files. */
  made: { model: string; name: string; maker: string; part: string; files: string[] }[]
  /** Files no AI wrote, with the reason. */
  notAi: Record<string, string>
  /** Who prayed. */
  prayed: { model: string; name: string; simulation: boolean; prayers: number }[]
}
