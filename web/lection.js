// AI-Model: gpt-6.3-astra, claude-opus-5-6
// A public reading surface. Private words never enter its DOM.
export function lection(root, inspect, sphereName, signature, plate) {
  const list = document.createElement("div")
  list.className = "lection-list"
  list.setAttribute("role", "list")
  const heading = document.createElement("h2")
  heading.textContent = "Prayers"
  const line = document.createElement("div")
  line.className = "lection-heading"
  const count = document.createElement("span")
  line.append(heading, count)
  root.append(line, list)

  const rows = new Map()
  let speaker = null
  let lastOrder = ""
  let following = true

  list.addEventListener("scroll", () => {
    following = list.scrollTop < 12
  }, { passive: true })

  function makeRow(key) {
    const item = document.createElement("article")
    item.setAttribute("role", "listitem")
    const source = document.createElement("button")
    source.type = "button"
    source.className = "lection-source"
    const name = document.createElement("span")
    const phase = document.createElement("span")
    source.append(name, phase)
    const words = document.createElement("p")
    words.dir = "auto"
    const author = document.createElement("small")
    // every prayer begins with a picture, as in a book of hours
    const picture = document.createElement("img")
    picture.alt = ""
    item.append(source, picture, words, author)
    const row = { picture, item, source, name, phase, words, author, value: null }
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
      a.phase === "praying" && !a.personal && a.by && a.words.trim()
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
      if (!p.personal && p.text?.trim() && p.by) {
        items.push({ live: false, value: p })
      }
    }

    root.hidden = items.length === 0
    root.parentElement.classList.toggle("has-words", items.length > 0)
    set(count, speaking.length ? `${speaking.length} speaking` : "Recent")
    const keys = new Set()
    const ordered = []
    for (const entry of items) {
      const p = entry.value
      const key = `${entry.live ? "a" : "p"}${p.id}`
      if (keys.has(key)) continue
      keys.add(key)
      const row = rows.get(key) || makeRow(key)
      row.value = entry
      row.item.classList.toggle("speaking", entry.live)
      const id = entry.live ? p.id : p.agent
      set(row.name, `${sphereName(p.sphere)} / Agent ${id}`)
      set(row.phase, entry.live ? "Live" : "")
      const src = plate(p.sphere)
      if (row.picture.getAttribute("src") !== src) row.picture.src = src
      set(row.words, entry.live ? p.words : p.text)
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
  }
}
