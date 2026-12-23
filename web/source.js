// AI-Model: claude-opus-5-6
/** The panel where the owner chooses who prays, and signs in. */
import { api } from "./client.js"

const router = "https://openrouter.ai"
const names = {
  simulation: "Simulation",
  openrouter: "OpenRouter",
  local: "Model on this computer",
  antigravity: "Google Antigravity",
  claude: "Claude Code",
  codex: "Codex",
}
const about = {
  simulation: "Sample prayers. No AI, no account.",
  openrouter: "Real AI for free: 50 prayers a day. Sign in with one button. Only free models are used, so it never costs money.",
  local: "Ollama, LM Studio or another server with the OpenAI API. No account, and with Ollama nothing leaves your computer.",
  antigravity: "Gemini on a Google AI subscription, thousands of prayers a day. Google may suspend accounts used this way: take a separate one.",
  claude: "Claude on your own plan, through Claude Code on this computer. It uses the login you already have.",
  codex: "GPT on your ChatGPT plan, through Codex on this computer. It signs in separately, so your everyday Codex stays as it is.",
}
const cli = {
  claude: ["Install Claude Code", "https://code.claude.com/docs/en/setup"],
  codex: ["Install Codex", "https://learn.chatgpt.com/docs/codex/cli"],
}

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")

/** Leaves for OpenRouter, which comes back to this page with a code. */
async function signIn() {
  // OpenRouter knows this computer only as localhost, and the verifier must be saved for the same address
  if (location.hostname === "127.0.0.1") return void (location.href = `http://localhost:${location.port}/?connect=openrouter`)
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const state = base64url(crypto.getRandomValues(new Uint8Array(12)))
  sessionStorage.setItem("orans:sign-in", JSON.stringify({ verifier, state }))
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))))
  const query = new URLSearchParams({
    callback_url: location.origin + location.pathname,
    code_challenge: challenge,
    code_challenge_method: "S256",
    key_label: "Orans",
    state,
  })
  location.href = `${router}/auth?${query}`
}

/** Finishes a sign-in that has just come back. True when the prayers can start. */
export async function finishSignIn() {
  const query = new URLSearchParams(location.search)
  const code = query.get("code")
  if (query.get("connect") === "openrouter") return signIn(), false
  if (!code) return false
  history.replaceState(null, "", location.pathname)
  const saved = JSON.parse(sessionStorage.getItem("orans:sign-in") ?? "null")
  sessionStorage.removeItem("orans:sign-in")
  if (!saved || saved.state !== query.get("state")) throw new Error("This sign-in was started somewhere else. Try again.")
  const response = await fetch(`${router}/api/v1/auth/keys`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, code_verifier: saved.verifier, code_challenge_method: "S256" }),
  })
  const { key } = await response.json().catch(() => ({}))
  if (!key) throw new Error("OpenRouter did not finish the sign-in. Try again.")
  await api.choose({ kind: "openrouter", key })
  return true
}

function el(tag, text, style) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (style) node.className = style
  return node
}
function field(label, input) {
  const row = el("label", label, "field")
  row.append(input)
  return row
}
function input(type, value, more = {}) {
  return Object.assign(document.createElement("input"), { type, value, ...more })
}
function outside(text, href) {
  return Object.assign(el("a", text, "link"), { href, target: "_blank", rel: "noopener" })
}

/** `done` is called when another source prays. */
export async function sourcePanel(body, done) {
  const list = el("div"),
    error = el("p", "", "problem")
  error.setAttribute("role", "alert")
  body.append(el("p", "Choose who says the prayers. Your settings are kept for each of them."), error, list)
  let sources
  /** One thing at a time, with its error in the panel. */
  async function act(button, label, work) {
    const before = button.textContent
    error.textContent = ""
    list.inert = true
    button.textContent = label
    try {
      await work()
    } catch (e) {
      error.textContent = /authentication required/i.test(e.message) ? "Not signed in yet. Press Sign in with Google." : e.message
      error.scrollIntoView({ block: "nearest" })
    } finally {
      list.inert = false
      button.textContent = before
    }
  }
  const go = (text, label, work, style = "go") => {
    const button = el("button", text, style)
    button.type = "button"
    button.onclick = () => act(button, label, work)
    return button
  }
  const use = (change) => async () => {
    await api.choose(change)
    done()
  }
  const forget = (kind, text) =>
    go(text, "Forgetting…", async () => {
      sources = await api.disconnect(kind)
      show()
    }, "link")

  const installed = () =>
    go("I installed it", "Looking…", async () => {
      sources = await api.sources()
      show()
    }, "link")
  /** A plan that the owner also works with: the prayers get a number a day. */
  const plan = (kind, more = () => []) => () => {
    if (!sources[kind].installed) return [outside(...cli[kind]), installed()]
    const most = input("number", sources[kind].perDay, { min: 1, max: 100000 })
    const current = sources.current === kind
    return [
      el("p", "The prayers share the limits with your own work. They stop at this number, or when only the quota reserve from Settings is left.", "fine"),
      field("Prayers a day", most),
      go(current ? "Save" : `Use ${names[kind]}`, "Connecting…", () => use({ kind, perDay: Number(most.value) })()),
      ...more(),
    ]
  }
  const signInToCodex = () => {
    const signing = el("div")
    const start = go("Sign in with ChatGPT", "Asking for a link…", async () => {
      const { url } = await api.startLogin("codex")
      const wait = el("p", "Sign in there and come back. Waiting for the browser…")
      signing.replaceChildren(outside("Open ChatGPT", url), wait)
      // not awaited: the link must stay usable meanwhile
      api.finishLogin("browser", "codex").then(
        () => (wait.textContent = "Signed in. Press Use Codex."),
        (e) => (wait.textContent = e.message)
      )
    }, "link")
    return [start, signing]
  }

  const parts = {
    claude: plan("claude"),
    codex: plan("codex", signInToCodex),
    simulation: () => [go("Use the simulation", "Starting…", use({ kind: "simulation" }))],
    openrouter: () => {
      const { connected } = sources.openrouter
      const main = connected ? go("Use OpenRouter", "Connecting…", use({ kind: "openrouter" })) : go("Sign in with OpenRouter", "Opening OpenRouter…", signIn)
      const own = el("details"),
        key = input("password", "", { autocomplete: "off", placeholder: "sk-or-…", ariaLabel: "OpenRouter key" })
      own.append(
        el("summary", "I have a key"),
        field("Key", key),
        go("Connect", "Connecting…", () => use({ kind: "openrouter", key: key.value.trim() })())
      )
      return [
        el("p", "From 18 years. Free models may keep what they are sent, your intentions too.", "fine"),
        ...(sources.current === "openrouter" ? [] : [main]),
        ...(connected ? [forget("openrouter", "Forget the key")] : [own]),
      ]
    },
    local: () => {
      const { url, perDay, hasKey } = sources.local
      const address = input("url", url, { required: true }),
        most = input("number", perDay, { min: 1, max: 100000 }),
        key = input("password", "", { autocomplete: "off", placeholder: hasKey ? "Saved" : "Not needed for Ollama" })
      const connect = () =>
        use({ kind: "local", url: address.value.trim(), perDay: Number(most.value), ...(key.value ? { key: key.value.trim() } : {}) })()
      return [
        outside("Get Ollama", "https://ollama.com/download"),
        field("Address", address),
        field("Prayers a day", most),
        field("Key", key),
        go(sources.current === "local" ? "Save" : "Connect", "Connecting…", connect),
        ...(hasKey ? [forget("local", "Forget the key")] : []),
      ]
    },
    antigravity: () => {
      if (!sources.antigravity.installed)
        return [
          outside("Install Antigravity CLI", "https://antigravity.google/docs/getting-started?tab=cli"),
          installed(),
        ]
      const signing = el("div")
      const start = go("Sign in with Google", "Asking for a link…", async () => {
        const { url } = await api.startLogin()
        const code = input("text", "", { autocomplete: "off", ariaLabel: "Code from Google" })
        signing.replaceChildren(
          el("p", "1. Open Google and sign in. 2. Copy the code it shows. 3. Paste it here."),
          outside("Open Google", url),
          field("Code", code),
          go("Finish", "Signing in…", async () => {
            await api.finishLogin(code.value)
            await use({ kind: "antigravity" })()
          })
        )
      }, "link")
      return [...(sources.current === "antigravity" ? [] : [go("Use Antigravity", "Connecting…", use({ kind: "antigravity" }))]), start, signing]
    },
  }
  function show() {
    list.replaceChildren(
      ...sources.options.map((kind) => {
        const section = el("section", null, "source"),
          current = kind === sources.current
        section.append(el("h3", names[kind]), el("p", about[kind]))
        if (current) section.append(el("p", "Prays now", "now"))
        if (!current || kind !== "simulation") section.append(...parts[kind]())
        return section
      })
    )
    if (api.quit)
      list.append(
        go("Quit Orans", "Stopping…", async () => {
          await api.quit()
          document.title = "Orans has stopped"
          list.replaceChildren(el("p", "Orans has stopped. You can close this tab."))
        }, "link")
      )
  }
  try {
    sources = await api.sources()
    show()
  } catch (e) {
    error.textContent = e.message
  }
}

/** Under a sphere: what the owner asks for in it. */
export async function intentionField(body, sphere, simulation) {
  const form = el("form"),
    text = el("textarea"),
    save = el("button", "Save", "link"),
    note = el("small")
  Object.assign(text, { maxLength: 600, rows: 3, disabled: true, placeholder: "What to pray for here, in your own words", ariaLabel: "Your intention" })
  save.type = "submit"
  note.textContent = simulation ? "Real agents will read it. The simulation does not." : "Saved on this device and sent to the model with each prayer."
  form.append(el("h3", "Your intention"), text, save, note)
  body.append(form)
  form.onsubmit = async (e) => {
    e.preventDefault()
    save.disabled = true
    try {
      await api.setIntention(sphere, text.value)
      note.textContent = text.value.trim() ? "Saved. The next prayers will ask for this." : "Removed."
    } catch (e) {
      note.textContent = e.message
    } finally {
      save.disabled = false
    }
  }
  try {
    text.value = (await api.intentions())[sphere] ?? ""
    text.disabled = false
  } catch (e) {
    note.textContent = e.message
  }
}
