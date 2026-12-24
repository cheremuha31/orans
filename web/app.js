// AI-Model: gpt-6.3-astra, claude-opus-5-6
import { api, connect } from "./client.js"
import { vigil } from "./nave.js"
import { canonicalHour, plates, roots } from "./references.js"
import { lection, readingText, recentSpheres } from "./lection.js"
import { settings, number, date } from "./settings.js"
import { finishSignIn, intentionField, sourcePanel } from "./source.js"

const $ = (id) => document.getElementById(id)
const drawer = $("drawer"),
  panel = $("panel"),
  main = document.querySelector("main")
const node = (tag, text, style) => {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (style) el.className = style
  return el
}
function button(text, click, style = "entry") {
  const el = node("button", text, style)
  el.onclick = click
  return el
}
function text(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value
}
let state,
  connected = false,
  busy = false,
  reading = null,
  problem = "",
  offline = "",
  updatePanel,
  current,
  history = []
const sphereName = (id) => state.spheres.find((s) => s.id === id)?.name.en ?? id
const agent = (id) => state.agents.find((a) => a.id === id)
const signature = (by) =>
  by.kind === "simulation" ? `Simulation (${by.effort}) / Sample by Claude Opus 5.6` : `${modelName(by)} / ${by.harness}`
const modelName = (by) => (by.kind === "simulation" ? "Simulation" : by.name + (by.effort && ` (${by.effort})`))
const plate = (sphere, small) => `./assets/plates/${sphere}${small ? "-small" : ""}.webp`
/** A work of art with its caption. */
function figure(sphere) {
  const { title, by, why, link, license } = plates[sphere]
  const el = node("figure"),
    image = node("img"),
    caption = node("figcaption")
  image.src = plate(sphere)
  image.alt = title
  caption.append(node("p", why, "why"), source(title, link), node("small", `${by}. ${license}.`))
  el.append(image, caption)
  return el
}
function source(label, link) {
  const el = node("a", label)
  el.href = link
  el.target = "_blank"
  el.rel = "noreferrer"
  return el
}
const plural = (n, label) => `${number(n)} ${label}${n === 1 ? "" : "s"}`
const readWords = lection(
  $("lection"),
  ({ live, value }) => live ? open("agent", value.id) : open("prayer", value),
  sphereName,
  signature,
  () => open("spheres")
)
const draw = vigil(
  $("scene"),
  (item) => (item.candle ? open("settings") : open(item.id ? "agent" : "sphere", item.id || item.sphere)),
  (item, half) => {
    const tip = $("tooltip"),
      a = item?.id && agent(item.id)
    const candle = item?.candle && state.quota.windows.find(({ id }) => id === item.candle)
    tip.hidden = !item || (!a && !item.sphere && !candle)
    if (tip.hidden) return
    tip.textContent = a ? `Agent ${a.id} / ${sphereName(a.sphere)} / ${a.phase}` : candle ? `${candle.name}: ${Math.round(candle.remaining)}% left, new on ${date(candle.resetAt)}` : sphereName(item.sphere)
    const scene = $("scene")
    const x = scene.offsetLeft + scene.clientWidth * (.5 + item.x / (2 * half))
    const y = scene.offsetTop + ((item.y - (item.size || 22) - 9) * scene.clientHeight) / 1000
    const margin = tip.offsetWidth / 2 + 5
    tip.style.left = `${Math.max(margin, Math.min(main.clientWidth - margin, x))}px`
    tip.style.top = `${Math.max(tip.offsetHeight + 5, y)}px`
  }
)

function captionFor(status, count, active, running) {
  if (!connected) return "Reconnecting to the engine"
  if (status === "starting") return "Gathering the agents"
  if (status === "blocked") return "Prayers blocked"
  if (status === "retrying") return "Waiting to retry"
  if (status === "exhausted") return "Waiting for quota"
  if (active) return `${count} / ${active} ${running ? "active" : "finishing"}`
  return `${count} ${running ? "on watch" : "at rest"}`
}

function render() {
  $("toggle").disabled = busy || !connected
  for (const id of ["source", "settings", "pace", "spheres", "archive", "credits"]) $(id).disabled = !state
  const status = state?.status
  const fault = connected && ["retrying", "blocked", "exhausted"].includes(status.kind)
  const message = problem || offline || (fault ? `${status.message || status.kind}${status.until ? ` / Resumes ${date(status.until)}` : ""}` : "")
  $("notice").hidden = !message
  text("notice", message)
  if (!state) return
  const leadSphere = readWords(state, connected)
  text("sourceLabel", state.simulation ? "Connect real AI" : "Who prays")
  const { by, simulation, plan, settings: s, agents } = state
  const running = s.praying,
    active = connected ? agents.filter((a) => a.phase !== "waiting") : []
  const count = plural(agents.length, "agent")
  const caption = captionFor(status.kind, count, active.length, running)
  const quiet = main.classList.contains("quiet")
  const liveModels = quiet && [...new Set(active.filter((a) => a.by).map((a) => modelName(a.by)))].join(", ")
  text("topline", quiet ? `${liveModels || modelName(by)} / ${caption}` : `${canonicalHour(new Date())} / ${caption}`)
  text("model", modelName(by))
  text("creditLabel", simulation && innerWidth > 540 ? "No live AI / Credits" : "AI credits")
  text("rate", plan.gapMs ? `${number(plan.prayersPerHour)}${innerWidth > 540 ? " prayers" : ""}/h` : "No quota available")
  text("timing", `${s.pace === "even" ? "Even" : "Manual"} pace${plan.runsOutAt ? " / Ends early" : ""}`)
  text("toggleLabel", running ? "Pause" : innerWidth < 371 ? "Start" : "Start prayers")
  const action = running ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 3L17 10 5 17Z"
  if ($("action").getAttribute("d") !== action) $("action").setAttribute("d", action)
  // Stay with the same speaker until the amen, even during a burst of responses.
  const focused = reading?.live && active.find((a) => a.id === reading.id)
  const voice = focused || active.find((a) => a.phase === "praying") || active[0]
  const p = voice || state.recent[0]
  draw(state, connected, quiet ? p?.sphere : leadSphere)
  if (p) {
    reading = voice ? { live: true, id: voice.id } : { prayer: p }
    const { plea, words } = readingText(p, !!voice)
    text("title", plea || words || "A prayer is forming")
    text("signature", `Agent ${voice ? voice.id : p.agent}${voice || p.recipient === "owner" ? " for you" : ""} / ${sphereName(p.sphere)} / ${signature(p.by)}`)
    $("reading").title = "Read the prayer"
  } else {
    reading = null
    text("title", running || fault || !connected ? caption : `${count} in silence`)
    text("signature", `For you, across ${plural(s.spheres.length, "sphere")} of life`)
    $("reading").title = "Explore the congregation"
  }
  $("reading").disabled = false
  updatePanel?.()
}
$("reading").onclick = () =>
  reading?.live ? open("agent", reading.id) : reading ? open("prayer", reading.prayer) : open("spheres")
$("toggle").onclick = async () => {
  if (busy || !connected) return
  busy = true
  problem = ""
  render()
  try {
    await api.settings({ praying: !state.settings.praying })
  } catch (e) {
    problem = e.message
  } finally {
    busy = false
    render()
  }
}
$("focus").onclick = () => {
  const quiet = main.classList.toggle("quiet")
  $("focus").title = quiet ? "Show controls (H)" : "Hide controls (H)"
  $("focus").setAttribute("aria-label", $("focus").title)
  render()
}
document.addEventListener("keydown", (e) => {
  if (drawer.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key.toLowerCase() === "h" || (e.key === "Escape" && main.classList.contains("quiet"))) $("focus").click()
})

// Each view owns its content. Pending requests only ever touch their original view.
function open(page, data, returning = false) {
  if (!state) return
  if (!drawer.open) history = []
  else if (!returning) history.push(current)
  current = { page, data }
  updatePanel = null
  $("back").hidden = !history.length
  const body = node("div")
  panel.replaceChildren(body)
  const title = {
    spheres: "Spheres of life",
    sphere: sphereName(data),
    agent: `Agent ${data}`,
    prayer: "Prayer",
    archive: "Prayer archive",
    credits: "Colophon",
    references: "References",
    settings: "Settings",
    source: "Who prays",
  }
  text("panelTitle", title[page])
  if (!drawer.open) drawer.showModal()
  drawer.scrollTop = 0
  $("close").focus({ preventScroll: true })
  if (page === "spheres") {
    const info = node("p")
    const shelf = node("div", null, "shelf")
    body.append(info, shelf)
    const entries = state.spheres.map((s) => {
      const item = button(null, () => open("sphere", s.id), "plate")
      const image = node("img")
      image.src = plate(s.id, true)
      image.alt = ""
      const count = node("small")
      const request = node("span", null, "request")
      const label = node("span", s.name.en)
      label.append(request)
      item.append(image, label, count)
      shelf.append(item)
      return { request, count }
    })
    updatePanel = () => {
      info.textContent = state.recent.length
        ? `Prayers for you covered ${recentSpheres(state)} in the last ${plural(state.recent.length, "prayer")}. Counts include the full archive.`
        : `The choir will pray for you across ${plural(state.settings.spheres.length, "sphere")}.`
      state.spheres.forEach((s, i) => {
        const { request, count } = entries[i]
        const { p, live } = latest(s.id)
        const preview = p && readingText(p, live)
        request.textContent = preview ? preview.plea || preview.words : ""
        count.textContent = live ? "Live" : s.enabled ? plural(s.prayers, "prayer") : "Off"
      })
    }
    body.append(button("Choose spheres in Settings", () => open("settings"), "link"))
  }
  if (page === "sphere") {
    const s = state.spheres.find((s) => s.id === data),
      list = node("div")
    const preview = node("div")
    const intention = node("div")
    const edit = button("Edit your private intention", () => {
      edit.remove()
      intentionField(intention, s.id, state.simulation)
    }, "link")
    intention.append(edit)
    body.append(
      preview,
      button("Read prayers for this sphere", () => open("archive", s.id), "link"),
      intention,
      node("h3", "Agents"),
      list,
      figure(s.id)
    )
    const rows = new Map()
    let previous
    updatePanel = () => {
      const { p, live } = latest(s.id)
      if (previous !== p || !preview.firstChild) {
        previous = p
        preview.replaceChildren(p ? prayer(p, live) : node("p", `Agents pray for ${s.about}.`))
      }
      const group = state.agents.filter((a) => a.sphere === data)
      for (const [id, row] of rows)
        if (!group.some((a) => a.id === id)) {
          row.remove()
          rows.delete(id)
        }
      if (!group.length) {
        list.textContent = "No agents assigned right now."
        return
      }
      if (!rows.size) list.replaceChildren()
      for (const a of group) {
        if (!rows.has(a.id)) {
          const row = button(`Agent ${a.id}`, () => open("agent", a.id))
          row.append(node("small"))
          rows.set(a.id, row)
          list.append(row)
        }
        rows.get(a.id).lastChild.textContent = `${a.voice} / ${connected ? a.phase : "offline"}`
      }
    }
  }
  if (page === "agent") {
    let previous, previousBy
    updatePanel = () => {
      const a = agent(data)
      if (a === previous && a && previousBy === state.by && body.dataset.online === String(connected)) return
      previous = a
      previousBy = state.by
      body.dataset.online = String(connected)
      if (!a) {
        body.textContent = "This agent has left the gathering."
        return
      }
      const next = connected && a.nextPrayerAt ? ` / Next at ${date(a.nextPrayerAt)}` : ""
      body.replaceChildren(node("p", `${sphereName(a.sphere)} / ${a.voice} / ${connected ? a.phase : "offline"}${next}`))
      if (a.by) body.append(prayer(a, true))
      else body.append(node("p", `Next voice: ${signature(state.by)}`))
      if (a.lastPrayer) body.append(node("h3", "Last prayer"), prayer(a.lastPrayer))
      body.append(button("Explore " + sphereName(a.sphere), () => open("sphere", a.sphere), "link"))
    }
  }
  if (page === "prayer")
    body.append(
      prayer(data),
      button("More for " + sphereName(data.sphere), () => open("archive", data.sphere), "link")
    )
  if (page === "archive") archive(body, data)
  if (page === "credits") credits(body)
  if (page === "source") {
    const hands = node("img", null, "hands")
    hands.src = plate("hands")
    hands.alt = "Praying Hands by Albrecht Dürer, 1508"
    body.append(hands)
    sourcePanel(body, () => drawer.close())
  }
  if (page === "references") references(body)
  if (page === "settings")
    updatePanel = settings(
      body,
      () => state,
      () => connected,
      () => drawer.close()
    )
  updatePanel?.()
}
// Waiting agents may already have moved to another sphere.
function latest(sphere) {
  const speaking = connected && state.agents.find((a) => a.sphere === sphere && a.phase === "praying" && a.by)
  return { p: speaking || state.recent.find((p) => p.sphere === sphere), live: !!speaking }
}
function prayer(p, live = false) {
  const article = node("article")
  const recipient = live || p.recipient === "owner" ? " for you" : ""
  article.append(node("small", `Agent ${live ? p.id : p.agent}${recipient} / ${sphereName(p.sphere)} / ${live ? "In progress" : date(p.at)}`))
  const content = node("div")
  article.append(content)
  let revealed = false
  const show = () => {
    const { plea, words } = readingText(p, live, revealed)
    content.replaceChildren()
    if (plea) content.append(node("h3", plea))
    content.append(node("p", words || "Waiting for words…"))
  }
  show()
  if (p.personal === true && !live) {
    const reveal = button("Reveal on this device", () => {
      revealed = !revealed
      reveal.textContent = revealed ? "Hide prayer" : "Reveal on this device"
      show()
    }, "link")
    article.append(reveal)
  }
  article.append(node("small", signature(p.by)))
  return article
}
function archive(body, sphere) {
  let before,
    lastHour
  const list = node("div"),
    more = button("Older prayers", load, "link"),
    error = node("p")
  async function load() {
    more.disabled = true
    error.textContent = ""
    try {
      const page = await api.prayers({ sphere, before, limit: 25 })
      if (!page.length && !before) list.textContent = "No prayers yet."
      for (const p of page) {
        const at = new Date(p.at)
        const hour = `${canonicalHour(at)}, ${at.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
        if (hour !== lastHour) list.append(node("h3", (lastHour = hour)))
        list.append(prayer(p))
      }
      before = page.at(-1)?.id
      more.hidden = page.length < 25
    } catch (e) {
      error.textContent = e.message
      more.textContent = "Try again"
    } finally {
      more.disabled = false
    }
  }
  if (sphere) body.append(node("h3", sphereName(sphere)))
  body.append(
    node(
      "p",
      state.simulation ? "Simulated prayers only. No live AI." : "Newest first. Private texts stay hidden until you reveal them."
    ),
    list,
    error,
    more
  )
  load()
}
/** Nothing here is from thin air. */
function references(body) {
  for (const { part, source: name, text: about, link } of roots) body.append(node("h3", part), source(name, link), node("p", about))
  body.append(node("h3", "The spheres of life"))
  for (const s of state.spheres) if (plates[s.id]) body.append(figure(s.id), button(sphereName(s.id), () => open("sphere", s.id), "link"))
}
async function credits(body) {
  body.append(node("p", "The last page of an old book says who made it. Here it says which AI."))
  const pictures = node("p", "Orans draws the choir, the spires and the rose window in your browser. The logo uses a detail of the north rose photographed by Krzysztof Mizera (CC BY-SA 4.0). The clock in Spheres is cropped from a photograph by DeFacto (CC BY-SA 4.0). ")
  pictures.append(source("Sources", "https://github.com/cheremuha31/orans/blob/main/web/assets/README.md"))
  body.append(
    node("h3", "Prayer voice"),
    node("p", signature(state.by)),
    node("p", state.simulation ? "No AI runs in this simulation." : state.by.model),
    button(state.simulation ? "Connect real AI" : "Choose who prays", () => open("source"), "link")
  )
  try {
    const { made, prayed } = await api.provenance()
    for (const model of prayed)
      body.append(node("p", `${model.simulation ? "Simulation" : model.name}: ${plural(model.prayers, "prayer")}`))
    for (const creator of made) {
      const files = node("p", creator.files.join(", "))
      files.hidden = true
      const reveal = button(
        `${creator.files.length} files`,
        () => {
          files.hidden = !files.hidden
        },
        "link"
      )
      body.append(
        node("h3", creator.name),
        node("p", `${creator.maker} / ${creator.model}`),
        node("p", creator.part),
        reveal,
        files
      )
    }
    body.append(node("h3", "Pictures"), pictures, button("Where every part comes from", () => open("references"), "link"))
  } catch (e) {
    body.append(node("p", e.message))
  }
}
for (const page of ["source", "settings", "spheres", "archive", "credits"]) $(page).onclick = () => open(page)
$("pace").onclick = () => open("settings")
$("close").onclick = () => drawer.close()
$("back").onclick = () => {
  const prev = history.pop()
  open(prev.page, prev.data, true)
}
drawer.onclick = (e) => {
  if (e.clientX < drawer.getBoundingClientRect().left) drawer.close()
}
drawer.onclose = () => {
  updatePanel = null
  history = []
  panel.replaceChildren()
}

let scheduled = false
function refresh() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    render()
  })
}
render()
window.addEventListener("resize", refresh)
connect(
  (next) => {
    state = next
    connected = true
    refresh()
  },
  (ok, reason = "") => {
    offline = reason
    if (!ok) {
      connected = false
      text("title", "Reconnecting to the engine")
      refresh()
    }
  }
)
finishSignIn().catch((e) => {
  problem = e.message
  refresh()
})
