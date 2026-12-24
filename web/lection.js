// AI-Model: gpt-6.3-astra, claude-opus-5-6
// A public reading surface. Private words never enter its DOM.
export function readingText(p, live, revealed = false) {
  if (p.personal !== false && !revealed) return { plea: "", words: "Private prayer" }
  const words = live ? p.words : p.text
  const plea = p.plea?.trim() || ""
  // A one-line response can also be its own inferred plea.
  return { plea: words?.trim() === plea ? "" : plea, words: words || "" }
}

// Counts describe the visible history window, never lifetime records or a presumed round.
export function recentSpheres({ spheres, recent }) {
  const heard = new Set(recent.filter((p) => p.recipient === "owner").map((p) => p.sphere))
  const enabled = spheres.filter((s) => s.enabled)
  return `${enabled.filter((s) => heard.has(s.id)).length} of ${enabled.length} ${enabled.length === 1 ? "sphere" : "spheres"}`
}

export function lection(root, inspect, sphereName, signature, showSpheres) {
  const list = document.createElement("div")
  list.className = "lection-list"
  list.setAttribute("role", "list")
  const heading = document.createElement("h2")
  heading.textContent = "Prayers"
  const line = document.createElement("div")
  line.className = "lection-heading"
  const count = document.createElement("button")
  count.type = "button"
  count.onclick = showSpheres
  line.append(heading, count)
  root.append(line, list)

  const rows = new Map()
  let speaker = null
  let lastOrder = ""
  let following = true

  list.addEventListener("scroll", () => {
    following = list.scrollTop < 12
  }, { passive: true })

  function makeRow(key, live) {
    const item = document.createElement("article")
    item.setAttribute("role", "listitem")
    const source = document.createElement("button")
    source.type = "button"
    source.className = "lection-source"
    source.title = live ? "Follow this agent" : "Read this prayer"
    const name = document.createElement("span")
    const phase = document.createElement("span")
    source.append(name, phase)
    const plea = document.createElement("h3")
    const words = document.createElement("p")
    plea.dir = words.dir = "auto"
    const author = document.createElement("small")
    item.append(source, plea, words, author)
    const row = { item, source, name, phase, plea, words, author, value: null }
    source.onclick = () => {
      if (row.value) inspect(row.value)
    }
    rows.set(key, row)
    return row
  }

  function set(el, value) {
    if (el.textContent !== value) el.textContent = value
  }

  return (state, connected) => {
    const speaking = connected ? state.agents.filter((a) =>
      a.phase === "praying" && a.by && (a.personal || a.plea || a.words.trim())
    ) : []
    const existing = speaking.find((a) => a.id === speaker)
    const lead = existing || speaking[0]
    speaker = lead?.id ?? null

    const items = []
    if (lead) items.push({ live: true, value: lead })
    for (const a of speaking) {
      if (a !== lead) items.push({ live: true, value: a })
    }
    for (const p of state.recent) {
      if (p.by && (p.personal || p.text?.trim())) {
        items.push({ live: false, value: p })
      }
    }

    root.hidden = items.length === 0
    root.parentElement.classList.toggle("has-words", items.length > 0)
    const first = items[0]
    const dedicated = items.every(({ live, value }) => live || value.recipient === "owner")
    set(heading, dedicated ? "Prayers for you" : "Prayers")
    set(count, recentSpheres(state))
    const n = state.recent.length
    const hint = n ? `Enabled spheres prayed for in the last ${n} ${n === 1 ? "prayer" : "prayers"}.` : "Waiting for the first completed prayer."
    if (count.title !== hint) count.title = hint
    const keys = new Set()
    const ordered = []
    for (const entry of items) {
      const p = entry.value
      const key = `${entry.live ? "a" : "p"}${p.id}`
      if (keys.has(key)) continue
      keys.add(key)
      const row = rows.get(key) || makeRow(key, entry.live)
      row.value = entry
      row.item.classList.toggle("speaking", entry.live)
      const id = entry.live ? p.id : p.agent
      const { plea, words } = readingText(p, entry.live)
      set(row.name, sphereName(p.sphere))
      const recipient = !dedicated && (entry.live || p.recipient === "owner") ? " for you" : ""
      set(row.phase, `Agent ${id}${recipient}${entry.live ? " / Live" : ""}`)
      set(row.plea, plea)
      set(row.words, words)
      row.item.classList.toggle("private", p.personal !== false)
      set(row.author, signature(p.by))
      ordered.push(row)
    }

    const order = [...keys].join("/")
    if (order !== lastOrder) {
      const anchor = following ? null : [...list.children].find((el) =>
        el.getBoundingClientRect().bottom > list.getBoundingClientRect().top
      )
      const before = anchor?.getBoundingClientRect().top
      for (const [key, row] of rows) {
        if (!keys.has(key)) {
          row.item.remove()
          rows.delete(key)
        }
      }
      for (let i = 0; i < ordered.length; i++) {
        const item = ordered[i].item
        if (list.children[i] !== item) list.insertBefore(item, list.children[i] || null)
      }
      if (following) list.scrollTop = 0
      else if (anchor?.isConnected) list.scrollTop += anchor.getBoundingClientRect().top - before
      lastOrder = order
    }
    return first?.value.sphere
  }
}
