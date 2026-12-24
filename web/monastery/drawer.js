// AI-Model: gpt-6.3-astra, claude-opus-5-6, gemini-neon
// Side drawer for Orans engine controls: Who prays, Settings, Spheres, Archive, AI credits, References.
import { api } from "../client.js"
import { readingText, recentSpheres } from "../lection.js"
import { canonicalHour, plates, roots } from "../references.js"
import { date, number, settings } from "../settings.js"
import { intentionField, sourcePanel } from "../source.js"
import { signature } from "./bridge.js"

const node = (tag, text, style) => {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (style) el.className = style
  return el
}
function button(text, click, style = "entry") {
  const el = node("button", text, style)
  el.type = "button"
  el.onclick = click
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
const plate = (sphere, small) => `./assets/plates/${sphere}${small ? "-small" : ""}.webp`

export function createDrawer({ getState, isConnected, onFocusAgent }) {
  const drawer = document.getElementById("drawer")
  const panel = document.getElementById("panel")
  const titleEl = document.getElementById("panelTitle")
  const backBtn = document.getElementById("backPanel")
  const closeBtn = document.getElementById("closePanel")
  let updatePanel = null
  let current = null
  let history = []

  const sphereName = (id) => getState()?.spheres.find((s) => s.id === id)?.name.en ?? id
  const agentOf = (id) => getState()?.agents.find((a) => a.id === id)

  function figure(sphere) {
    const { title, by, why, link, license } = plates[sphere]
    const el = node("figure")
    const image = node("img")
    const caption = node("figcaption")
    image.src = plate(sphere)
    image.alt = title
    caption.append(node("p", why, "why"), source(title, link), node("small", `${by}. ${license}.`))
    el.append(image, caption)
    return el
  }

  function latest(sphere) {
    const state = getState()
    const speaking = isConnected() && state.agents.find((a) => a.sphere === sphere && a.phase === "praying" && a.by)
    return { p: speaking || state.recent.find((p) => p.sphere === sphere), live: !!speaking }
  }

  function prayerCard(p, live = false) {
    const article = node("article")
    const recipient = live || p.recipient === "owner" ? " for you" : ""
    article.append(
      node("small", `Agent ${live ? p.id : p.agent}${recipient} / ${sphereName(p.sphere)} / ${live ? "In progress" : date(p.at)}`)
    )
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
      const reveal = button(
        "Reveal on this device",
        () => {
          revealed = !revealed
          reveal.textContent = revealed ? "Hide prayer" : "Reveal on this device"
          show()
        },
        "link"
      )
      article.append(reveal)
    }
    article.append(node("small", signature(p.by)))
    return article
  }

  function archiveView(body, sphere) {
    let before
    let lastHour
    const list = node("div")
    const more = button("Older prayers", load, "link")
    const error = node("p")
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
          list.append(prayerCard(p))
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
        getState().simulation ? "Simulated prayers only. No live AI." : "Newest first. Private texts stay hidden until you reveal them."
      ),
      list,
      error,
      more
    )
    load()
  }

  function referencesView(body) {
    for (const { part, source: name, text: about, link } of roots) body.append(node("h3", part), source(name, link), node("p", about))
    body.append(node("h3", "The spheres of life"))
    for (const s of getState().spheres) if (plates[s.id]) body.append(figure(s.id), button(sphereName(s.id), () => open("sphere", s.id), "link"))
  }

  async function creditsView(body) {
    const state = getState()
    body.append(node("p", "The last page of an old book says who made it. Here it says which AI."))
    const pictures = node(
      "p",
      "Orans draws the 3D abbey, terraced courts and residents in your browser. Ambient recordings are CC0 from Freesound; gilt icons are adapted from photographs under CC BY-SA 2.0 and 4.0. "
    )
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
        body.append(node("h3", creator.name), node("p", `${creator.maker} / ${creator.model}`), node("p", creator.part), reveal, files)
      }
      const classic = node("a", "Open classic 2D choir scene", "link")
      classic.href = "./choir.html"
      body.append(
        node("h3", "Pictures & sound"),
        pictures,
        button("Where every part comes from", () => open("references"), "link"),
        node("div"),
        classic
      )
    } catch (e) {
      body.append(node("p", e.message))
    }
  }

  function open(page, data, returning = false) {
    const state = getState()
    if (!state) return
    if (!drawer.open) history = []
    else if (!returning) history.push(current)
    current = { page, data }
    updatePanel = null
    backBtn.hidden = !history.length
    const body = node("div")
    panel.replaceChildren(body)
    const titles = {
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
    titleEl.textContent = titles[page] ?? "Orans"
    if (!drawer.open) drawer.showModal()
    drawer.scrollTop = 0
    closeBtn.focus({ preventScroll: true })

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
        const st = getState()
        info.textContent = st.recent.length
          ? `Prayers for you covered ${recentSpheres(st)} in the last ${plural(st.recent.length, "prayer")}. Counts include the full archive.`
          : `The monastery will pray for you across ${plural(st.settings.spheres.length, "sphere")}.`
        st.spheres.forEach((s, i) => {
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
      const s = state.spheres.find((one) => one.id === data)
      if (!s) return
      const list = node("div")
      const preview = node("div")
      const intention = node("div")
      const edit = button(
        "Edit your private intention",
        () => {
          edit.remove()
          intentionField(intention, s.id, getState().simulation)
        },
        "link"
      )
      intention.append(edit)
      body.append(preview, button("Read prayers for this sphere", () => open("archive", s.id), "link"), intention, node("h3", "Agents"), list, figure(s.id))
      const rows = new Map()
      let previous
      updatePanel = () => {
        const st = getState()
        const { p, live } = latest(s.id)
        if (previous !== p || !preview.firstChild) {
          previous = p
          preview.replaceChildren(p ? prayerCard(p, live) : node("p", `Agents pray for ${s.about}.`))
        }
        const group = st.agents.filter((a) => a.sphere === data)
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
          rows.get(a.id).lastChild.textContent = `${a.voice} / ${isConnected() ? a.phase : "offline"}`
        }
      }
    }
    if (page === "agent") {
      let previous
      let previousBy
      updatePanel = () => {
        const st = getState()
        const a = agentOf(data)
        if (a === previous && a && previousBy === st.by && body.dataset.online === String(isConnected())) return
        previous = a
        previousBy = st.by
        body.dataset.online = String(isConnected())
        if (!a) {
          body.textContent = "This agent has left the gathering."
          return
        }
        const next = isConnected() && a.nextPrayerAt ? ` / Next at ${date(a.nextPrayerAt)}` : ""
        body.replaceChildren(node("p", `${sphereName(a.sphere)} / ${a.voice} / ${isConnected() ? a.phase : "offline"}${next}`))
        if (onFocusAgent) {
          body.append(
            button(
              "Follow in monastery",
              () => {
                drawer.close()
                onFocusAgent(a.id)
              },
              "link"
            )
          )
        }
        if (a.by) body.append(prayerCard(a, true))
        else body.append(node("p", `Next voice: ${signature(st.by)}`))
        if (a.lastPrayer) body.append(node("h3", "Last prayer"), prayerCard(a.lastPrayer))
        body.append(button("Explore " + sphereName(a.sphere), () => open("sphere", a.sphere), "link"))
      }
    }
    if (page === "prayer") {
      body.append(prayerCard(data), button("More for " + sphereName(data.sphere), () => open("archive", data.sphere), "link"))
    }
    if (page === "archive") archiveView(body, data)
    if (page === "credits") creditsView(body)
    if (page === "source") {
      const hands = node("img", null, "hands")
      hands.src = plate("hands")
      hands.alt = "Praying Hands by Albrecht Dürer, 1508"
      body.append(hands)
      sourcePanel(body, () => drawer.close())
    }
    if (page === "references") referencesView(body)
    if (page === "settings") {
      updatePanel = settings(body, getState, isConnected, () => drawer.close())
    }
    updatePanel?.()
  }

  closeBtn.onclick = () => drawer.close()
  backBtn.onclick = () => {
    const prev = history.pop()
    if (prev) open(prev.page, prev.data, true)
  }
  drawer.onclick = (e) => {
    if (e.clientX < drawer.getBoundingClientRect().left) drawer.close()
  }
  drawer.onclose = () => {
    updatePanel = null
    history = []
    panel.replaceChildren()
  }

  return {
    open,
    refresh: () => updatePanel?.(),
    get isOpen() {
      return drawer.open
    },
    close: () => drawer.close(),
  }
}
