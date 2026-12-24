// AI-Model: gpt-6.3-astra, claude-opus-5-6, gemini-neon
// Live engine-connected prayer overlays: rising golden river captions, margin voice threads, and Book of 17 Spheres.
import { api } from "../client.js"
import { readingText } from "../lection.js"
import {
  agentForResident,
  coverageSummary,
  latestForSphere,
  modelName,
  prayerForResident,
  publicPrayer,
  residentForAgent,
  riverForAgent,
  riverPool,
  signature,
  sphereName,
} from "./bridge.js"

const { min, max, abs, sin, cos } = Math

export function createPrayerView(ctx) {
  const { T, $, cam, getState, isConnected, getLang, setLang, drawer, getEnv, choose, who, nameOf } = ctx
  const book = $("#book")
  const openBtn = $("#openBook")
  const voices = $("#voices")
  const prayerEl = $("#prayer")
  const contents = $("#contents")
  const point = new T.Vector3()

  // ---- Rising river captions (screen-space lettering on the actual 3D golden rivers)
  const sky = document.createElement("div")
  sky.id = "flights"
  voices.append(sky)
  const v = new T.Vector3()
  const groups = []
  const tracks = []
  const used = new Map()
  const crownPoint = new T.Vector3()
  const lastCamera = new T.Matrix4()
  let active = false
  let layout = ""
  let stamp = 0
  let lastTime = 0
  let nextSpawn = 0
  let lead = null
  let pin = null
  let serial = 0
  let pool = []
  let poolByRiver = []

  function riverOfItem(item, env) {
    const pop = 12 + env.souls.length
    return riverForAgent(item.agentId, pop, (rid) => who(rid)?.at?.i ?? env.courts, env.courts)
  }

  function projectRiver(i, u) {
    const { river, APEX, t } = getEnv()
    const a = river.geometry.attributes.iFrom.array
    const j = i * 4
    const x = a[j]
    const y = a[j + 1]
    const z = a[j + 2]
    const ph = a[j + 3]
    const f = 1 - u
    const b = 3 * f * f * u
    const d = 3 * f * u * u
    const w = 4 * u * f
    const k = 0.55 * d + u * u * u
    v.set(
      x + (APEX.x - x) * k + 0.5 * w * sin(u * 9 + ph * 5 - t * 0.8),
      f ** 3 * y + b * (y + 0.72 * (APEX.y - y)) + d * APEX.y * 1.04 + u ** 3 * APEX.y + 0.35 * w * cos(u * 7 + ph * 3 - t * 0.6),
      z + (APEX.z - z) * k
    ).project(cam)
    v.x = (1 + v.x) * innerWidth * 0.5
    v.y = (1 - v.y) * innerHeight * 0.5
    return v
  }

  function clearFlights() {
    sky.replaceChildren()
    tracks.length = 0
    used.clear()
    nextSpawn = 0
    lead = pin = null
    layout = ""
  }

  function makeLetter(item) {
    const state = getState()
    const lang = getLang()
    const b = document.createElement("button")
    const name = document.createElement("span")
    name.textContent = sphereName(state, item.sphere, lang)
    b.append(name, item.headline)
    sky.append(b)
    return { b, w: b.offsetWidth, h: b.offsetHeight }
  }

  function togglePin(trackItem) {
    pin = pin?.key === trackItem.key ? null : trackItem
    update()
  }

  function addTrack(courtIdx, item, u) {
    const { b, w, h } = makeLetter(item)
    const env = getEnv()
    const pop = 12 + env.souls.length
    const resId = residentForAgent(item.agentId, pop)
    b.title = `${nameOf(resId)} (Agent ${item.agentId})`
    b.setAttribute("aria-pressed", "false")
    b.onclick = () => togglePin(item)
    const track = { i: courtIdx, item, key: item.key, headline: item.headline, b, w, h, u, pos: null }
    tracks.push(track)
    used.set(courtIdx, ++serial)
    return track
  }

  function positionTrack(courtIdx, u, w, h) {
    const { x, y, z } = projectRiver(courtIdx, u)
    const l = x - w / 2
    const r = x + w / 2
    const top = y - h - 9
    if (z < -1 || z > 1 || l < 6 || r > innerWidth - 6 || top < 10 || y > innerHeight * 0.74) return null
    const gap = min(58, innerWidth * 0.058)
    if (l < crownPoint.x + gap && r > crownPoint.x - gap && top < crownPoint.y + gap * 0.72 && y > crownPoint.y - gap * 0.72) return null
    if ((top < 104 && l < min(innerWidth * 0.51, 320)) || (top < 60 && r > innerWidth - 360)) return null
    return { x, y, l, r, top }
  }

  const overlaps = (p, q) => p.l < q.r + 9 && p.r + 9 > q.l && p.top < q.y + 10 && p.y + 10 > q.top

  function placeTrack(a, p) {
    a.pos = p
    a.b.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.top.toFixed(1)}px,0) translateX(-50%)`
  }

  function updateFlights(show) {
    const env = getEnv()
    const state = getState()
    pool = riverPool(state, isConnected())
    poolByRiver = []
    for (const item of pool) {
      const rIdx = riverOfItem(item, env)
      ;(poolByRiver[rIdx] ??= []).push(item)
    }
    active = show && env.view === "Monastery" && env.courts > 0 && !!env.river?.visible && env.isOffice && env.bellT >= 8 && pool.length > 0
    if (!active) {
      if (layout) clearFlights()
      lastTime = env.t
      return null
    }
    const lang = getLang()
    const key = `${lang}/${innerWidth}/${innerHeight}/${env.courts}`
    if (layout !== key) {
      clearFlights()
      layout = key
    }
    const dt = min(0.2, (env.t - lastTime) / max(1, env.rate))
    lastTime = env.t
    stamp += dt
    if (pin) {
      const fresh = pool.find((x) => x.key === pin.key)
      pin = fresh ?? null
    }
    crownPoint.copy(projectRiver(0, 1))
    if (!dt && !lastCamera.equals(cam.matrixWorld)) nextSpawn = 0
    lastCamera.copy(cam.matrixWorld)

    const cap = min(9, max(2, Math.round((innerWidth * innerHeight) / 189000)))
    const occupied = new Set()
    const spoken = new Set()
    const spokenText = new Set()
    const priority = (a) => (pin && a.key === pin.key ? 3 : a.b.matches(":hover,:focus-visible") ? 2 : lead && a.key === lead.key ? 1 : 0)
    tracks.sort((a, b) => priority(b) - priority(a))

    let n = 0
    for (const a of tracks) {
      const fresh = poolByRiver[a.i]?.find((x) => x.key === a.key)
      if (!fresh) {
        a.b.remove()
        continue
      }
      a.item = fresh
      if (a.headline !== fresh.headline) {
        a.headline = fresh.headline
        const name = document.createElement("span")
        name.textContent = sphereName(state, fresh.sphere, lang)
        a.b.replaceChildren(name, fresh.headline)
        a.w = a.b.offsetWidth
        a.h = a.b.offsetHeight
      }
      const hold = (pin && a.key === pin.key) || a.b.matches(":hover,:focus-visible")
      if (!hold) a.u += dt * 0.05
      const p = a.u < 0.78 && groups[a.i]?.length && positionTrack(a.i, a.u, a.w, a.h)
      let blocked = !p
      for (let j = 0; !blocked && j < n; j++) blocked = overlaps(p, tracks[j].pos)
      if (blocked) {
        a.b.remove()
        continue
      }
      placeTrack(a, p)
      tracks[n++] = a
      occupied.add(a.i)
      spoken.add(a.item.sphere)
      spokenText.add(a.item.headline)
    }
    tracks.length = n

    if (n < cap && stamp >= nextSpawn) {
      nextSpawn = stamp + 0.32
      const order = []
      for (let i = 0; i <= env.courts; i++) if (groups[i]?.length && poolByRiver[i]?.length && !occupied.has(i)) order.push(i)
      order.sort((a, b) => ((a * 0.618034) % 1) - ((b * 0.618034) % 1))
      order.sort((a, b) => (used.get(a) || 0) - (used.get(b) || 0))
      for (const i of order) {
        const bank = poolByRiver[i]
        const start = (serial * 7 + i * 11) % bank.length
        let chosen = null
        for (let j = 0; j < bank.length; j++) {
          const cand = bank[(j + start) % bank.length]
          if (!spoken.has(cand.sphere) && !spokenText.has(cand.headline)) {
            chosen = cand
            break
          }
        }
        if (!chosen) {
          for (let j = 0; j < bank.length; j++) {
            const cand = bank[(j + start) % bank.length]
            if (!spoken.has(cand.sphere)) {
              chosen = cand
              break
            }
          }
        }
        if (!chosen) continue
        const probe = makeLetter(chosen)
        let placed = null
        for (const u of [0.045, 0.16, 0.31, 0.43]) {
          const p = positionTrack(i, u, probe.w, probe.h)
          if (!p || tracks.some((a) => overlaps(p, a.pos))) continue
          const conflict = [0.05, 0.1, 0.15].some((delta) => {
            const future = positionTrack(i, u + delta, probe.w, probe.h)
            return (
              !future ||
              tracks.some((a) => {
                const other = priority(a) > 1 ? a.pos : positionTrack(a.i, a.u + delta, a.w, a.h)
                return other && overlaps(future, other)
              })
            )
          })
          if (conflict && tracks.length) continue
          placed = { u, p }
          break
        }
        probe.b.remove()
        if (placed) {
          const track = addTrack(i, chosen, placed.u)
          placeTrack(track, placed.p)
          spoken.add(chosen.sphere)
          spokenText.add(chosen.headline)
        }
        if (tracks.length >= cap) break
      }
    }

    const leadTrack = lead ? tracks.find((a) => a.key === lead.key) : null
    lead = leadTrack ? leadTrack.item : (tracks.reduce((best, a) => (!best || a.u < best.u ? a : best), null)?.item ?? null)
    const reader = pin || lead
    for (const { b, key: k } of tracks) {
      b.classList.toggle("reading", !!reader && k === reader.key)
      b.setAttribute("aria-pressed", String(!!pin && k === pin.key))
    }
    return reader
  }

  function pickRiver(e) {
    const env = getEnv()
    if (!active || !env.river || !pool.length) return false
    let best = e.pointerType === "touch" ? 14 : 7
    let found = -1
    let progress = 0
    for (let i = 0; i <= env.courts; i++) {
      if (!groups[i]?.length || !poolByRiver[i]?.length) continue
      const p = projectRiver(i, 0)
      let x = p.x
      let y = p.y
      let z = p.z
      for (let j = 1; j <= 34; j++) {
        projectRiver(i, j / 36)
        if (abs(v.z) < 1 && abs(z) < 1) {
          const dx = v.x - x
          const dy = v.y - y
          const q = max(0, min(1, ((e.clientX - x) * dx + (e.clientY - y) * dy) / (dx * dx + dy * dy || 1)))
          const d = Math.hypot(x + q * dx - e.clientX, y + q * dy - e.clientY)
          if (d < best) {
            found = i
            best = d
            progress = (j - 1 + q) / 36
          }
        }
        x = v.x
        y = v.y
        z = v.z
      }
    }
    if (found < 0) return false
    const current = tracks.find((a) => a.i === found)
    if (current) {
      togglePin(current.item)
      return true
    }
    const bank = poolByRiver[found]
    const item = bank.find((c) => !tracks.some((a) => a.item.sphere === c.sphere)) || bank[0]
    const probe = makeLetter(item)
    const { w, h } = probe
    probe.b.remove()
    for (const u of [min(0.7, progress), 0.15, 0.32, 0.055]) {
      const pos = positionTrack(found, u, w, h)
      if (!pos) continue
      for (let j = tracks.length - 1; j >= 0; j--) if (tracks[j].item.sphere === item.sphere) tracks.splice(j, 1)[0].b.remove()
      placeTrack(addTrack(found, item, u), pos)
      break
    }
    togglePin(item)
    return true
  }

  function releasePin() {
    if (!pin) return false
    pin = null
    update()
    return true
  }

  // ---- Margin voice notes & Book of 17 Spheres
  const unpin = document.createElement("button")
  unpin.id = "unpin"
  unpin.textContent = "Resume"
  unpin.hidden = true
  unpin.onclick = releasePin
  voices.append(unpin)

  let visible = true
  let rows = []
  let builtSpheresKey = ""
  let focusedLiveAgentId = null

  const put = (el, val) => {
    if (el && el.textContent !== val) el.textContent = val
  }

  const notes = ["left", "right"].map((side) => {
    const a = $("#voice").content.firstElementChild.cloneNode(true)
    a.className = side
    voices.append(a)
    const button = a.querySelector("button")
    const note = {
      a,
      button,
      h: a.querySelector("h2"),
      p: a.querySelector("p"),
      author: a.querySelector("small.author"),
      svg: a.querySelector("svg"),
      curve: a.querySelector("path"),
      dot: a.querySelector("circle"),
      residentId: -1,
      entry: null,
    }
    button.onclick = () => {
      if (note.residentId >= 0 && who(note.residentId)) choose(note.residentId, note.entry?.agentId ?? null)
    }
    return note
  })

  function ensureBookRows(state) {
    if (!state) return
    const key = state.spheres.map((s) => s.id).join(",")
    if (key === builtSpheresKey) return
    builtSpheresKey = key
    contents.replaceChildren()
    rows = state.spheres.map((s) => {
      const row = document.createElement("details")
      const name = document.createElement("summary")
      const title = document.createElement("span")
      const badge = document.createElement("small")
      const plea = document.createElement("b")
      const text = document.createElement("p")
      const meta = document.createElement("small")
      meta.className = "meta"
      const actions = document.createElement("div")
      actions.className = "actions"
      const revealBtn = document.createElement("button")
      revealBtn.type = "button"
      revealBtn.textContent = "Reveal on this device"
      revealBtn.hidden = true
      const openSphereBtn = document.createElement("button")
      openSphereBtn.type = "button"
      openSphereBtn.textContent = "Sphere & intention"
      openSphereBtn.onclick = () => {
        showBook(false)
        drawer.open("sphere", s.id)
      }
      const archiveBtn = document.createElement("button")
      archiveBtn.type = "button"
      archiveBtn.textContent = "Archive"
      archiveBtn.onclick = () => {
        showBook(false)
        drawer.open("archive", s.id)
      }
      actions.append(revealBtn, openSphereBtn, archiveBtn)
      name.append(title, badge)
      row.append(name, plea, text, meta, actions)
      contents.append(row)
      const record = { id: s.id, row, title, badge, plea, text, meta, revealBtn, revealed: false, lastEntryId: null }
      revealBtn.onclick = () => {
        record.revealed = !record.revealed
        revealBtn.textContent = record.revealed ? "Hide prayer" : "Reveal on this device"
        refreshBook()
      }
      return record
    })
  }

  function refreshBook() {
    const state = getState()
    if (!state) {
      put($("#openBook span"), "Prayers")
      return
    }
    ensureBookRows(state)
    const lang = getLang()
    const cov = coverageSummary(state)
    put($("#openBook span"), `Prayers ${cov.covered}/${cov.enabled}`)
    put($("#bookSource"), state.simulation ? "Connect real AI" : "Who prays")
    put($("#bookCredit"), signature(state.by))
    if (book.hidden) return
    put(
      $("#coverage"),
      cov.totalRecent
        ? `Prayers for you covered ${cov.label} in the last ${cov.totalRecent} ${cov.totalRecent === 1 ? "prayer" : "prayers"} (${cov.totalAll} total).`
        : `Ready to pray for you across ${cov.enabled} ${cov.enabled === 1 ? "sphere" : "spheres"}.`
    )
    const conn = isConnected()
    for (const r of rows) {
      const s = state.spheres.find((one) => one.id === r.id)
      if (!s) continue
      const latest = latestForSphere(state, s.id, conn)
      const entryId = latest ? `${latest.live ? "a" : "p"}${latest.entry.id}:${latest.entry.at ?? ""}` : null
      if (entryId !== r.lastEntryId) {
        r.revealed = false
        r.lastEntryId = entryId
        r.revealBtn.textContent = "Reveal on this device"
      }
      put(r.title, `${s.name[lang] ?? s.name.en}${s.hasIntention ? " •" : ""}`)
      put(r.badge, latest?.live ? "Live" : s.enabled ? `${s.prayers} ${s.prayers === 1 ? "prayer" : "prayers"}` : "Off")
      r.row.classList.toggle("now", !!latest?.live)
      if (latest) {
        const shown = readingText(latest.entry, latest.live, r.revealed)
        put(r.plea, shown.plea)
        put(r.text, shown.words || "Waiting for words…")
        put(r.meta, `Agent ${latest.agentId} / ${signature(latest.by)}`)
        r.revealBtn.hidden = !(latest.private && !latest.live)
      } else {
        put(r.plea, "")
        put(r.text, `Agents pray for ${s.about}.`)
        put(r.meta, "")
        r.revealBtn.hidden = true
      }
    }
  }

  function showBook(show) {
    book.hidden = !show
    openBtn.setAttribute("aria-expanded", String(show))
    if (show) {
      ctx.closeClockMenu()
      refreshBook()
      $("#closeBook").focus()
    }
    update()
  }

  openBtn.onclick = () => showBook(book.hidden)
  $("#closeBook").onclick = () => {
    showBook(false)
    openBtn.focus()
  }
  document.addEventListener("pointerdown", (e) => {
    if (!book.hidden && !book.contains(e.target) && !openBtn.contains(e.target)) showBook(false)
  })
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && !book.hidden) {
        e.stopImmediatePropagation()
        $("#closeBook").click()
      }
    },
    true
  )

  for (const b of book.querySelectorAll("[data-lang]")) {
    b.onclick = () => {
      const nextLang = b.dataset.lang
      setLang(nextLang, true)
      syncLanguageUi()
      refreshBook()
      update()
    }
  }

  $("#captions").onclick = () => {
    visible = !visible
    $("#captions").textContent = visible ? "Hide prayers" : "Show prayers"
    showBook(false)
  }

  for (const [id, page] of [
    ["bookSource", "source"],
    ["bookSettings", "settings"],
    ["bookArchive", "archive"],
    ["bookCredits", "credits"],
  ]) {
    $(`#${id}`).onclick = () => {
      showBook(false)
      drawer.open(page)
    }
  }

  function syncLanguageUi() {
    const lang = getLang()
    prayerEl.lang = voices.lang = contents.lang = lang
    for (const b of book.querySelectorAll("[data-lang]")) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang))
    }
  }
  syncLanguageUi()

  function threadTo(note, c) {
    if (!c || (c.id >= 12 && !c.at?.seen)) {
      note.svg.style.display = "none"
      return
    }
    const s = c.base.scale.y
    point.set(c.x, (c.y || 0) + 2.14 * s, c.z).project(cam)
    const x = ((1 + point.x) * innerWidth) / 2
    const y = ((1 - point.y) * innerHeight) / 2
    const box = note.button.getBoundingClientRect()
    const bottom = innerWidth <= 820 && (innerWidth < 560 || innerHeight > 570)
    const dx = note === notes[0] ? box.right + 10 : box.left - 10
    const dy = box.top + box.height / 2
    const endX = bottom ? innerWidth / 2 : dx
    const endY = bottom ? box.top - 5 : dy
    const behind = bottom ? y > endY - 22 : note === notes[0] ? x < endX + 12 : x > endX - 12
    if (point.z > 1 || point.z < -1 || x < 0 || x > innerWidth || y < 0 || y > innerHeight || behind) {
      note.svg.style.display = "none"
      return
    }
    note.svg.style.display = "block"
    const bend = (x + endX) / 2
    note.curve.setAttribute("d", `M${x},${y} C${x},${y - 46} ${bend},${endY} ${endX},${endY}`)
    note.dot.setAttribute("cx", x)
    note.dot.setAttribute("cy", y)
  }

  function renderNote(note, item, resident, isLast = false) {
    const state = getState()
    const lang = getLang()
    note.a.hidden = false
    note.residentId = resident ? resident.id : -1
    note.entry = item
    note.button.disabled = !resident
    const sp = sphereName(state, item.sphere, lang)
    const whoLabel = resident ? `${nameOf(resident.id)} (Agent ${item.agentId})` : `Agent ${item.agentId}`
    put(note.button, `${isLast && !item.live ? "Last prayer: " : ""}${whoLabel} / ${sp}${item.live ? " / Live" : ""}`)
    put(note.h, item.plea)
    put(note.p, item.words || "A prayer is forming…")
    put(note.author, signature(item.by))
    threadTo(note, voices.classList.contains("sky") ? null : resident)
  }

  function rebuildGroups() {
    const env = getEnv()
    groups.length = 0
    const add = (c) => {
      if (c.s?.act !== "office") return
      const i = c.id < 12 ? env.courts : c.at.i
      ;(groups[i] ??= []).push(c)
    }
    env.cast.forEach(add)
    env.souls.forEach(add)
  }

  function update() {
    const env = getEnv()
    const state = getState()
    const conn = isConnected()
    const lang = getLang()
    const pop = 12 + env.souls.length
    rebuildGroups()
    refreshBook()

    voices.hidden = !visible || env.follow >= 0 || !book.hidden || drawer.isOpen

    // Update followed resident card (#who -> #prayer)
    if (env.follow >= 0 && state) {
      const a = agentForResident(env.follow, state.agents, pop, env.followAgent)
      const p = prayerForResident(state, env.follow, conn, pop, env.followAgent)
      const openBtnEl = prayerEl.querySelector(".openPrayer")
      if (p) {
        const sp = sphereName(state, p.sphere, lang)
        put(prayerEl.querySelector("small"), `${p.live ? "Praying for you now" : "Last prayer for you"} / Agent ${p.agentId} / ${sp}`)
        put(prayerEl.querySelector("b"), p.plea)
        put(prayerEl.querySelector("span"), p.words || "A prayer is forming…")
        put(prayerEl.querySelector(".author"), signature(p.by))
        openBtnEl.hidden = false
        openBtnEl.textContent = p.private && !p.live ? "Reveal / read prayer" : p.live ? "Inspect agent" : "Read prayer"
        openBtnEl.onclick = () => (p.live ? drawer.open("agent", p.agentId) : drawer.open("prayer", p.entry))
      } else if (env.followAgent != null && !state.agents.some((one) => one.id === env.followAgent)) {
        put(prayerEl.querySelector("small"), `Agent ${env.followAgent}`)
        put(prayerEl.querySelector("b"), "Left the gathering")
        put(prayerEl.querySelector("span"), "This agent is no longer in the active choir.")
        put(prayerEl.querySelector(".author"), "")
        openBtnEl.hidden = true
        openBtnEl.onclick = null
        put(openBtnEl, "")
      } else if (a) {
        const sp = sphereName(state, a.sphere, lang)
        put(prayerEl.querySelector("small"), `Agent ${a.id} / Next sphere: ${sp}`)
        put(prayerEl.querySelector("b"), state.settings.praying ? "Waiting for turn" : "At rest")
        put(prayerEl.querySelector("span"), state.settings.praying ? "Will pray for you on its next turn." : "Start prayers to hear live words.")
        put(prayerEl.querySelector(".author"), signature(state.by))
        openBtnEl.hidden = false
        openBtnEl.textContent = "Inspect agent"
        openBtnEl.onclick = () => drawer.open("agent", a.id)
      } else {
        put(prayerEl.querySelector("small"), "Orans")
        put(prayerEl.querySelector("b"), "")
        put(prayerEl.querySelector("span"), "Connecting to engine…")
        put(prayerEl.querySelector(".author"), "")
        openBtnEl.hidden = true
        openBtnEl.onclick = null
        put(openBtnEl, "")
      }
    }

    const reader = updateFlights(!voices.hidden)
    voices.classList.toggle("sky", !!reader)
    unpin.hidden = !pin
    if (voices.hidden || !state) return

    if (reader) {
      notes[0].a.hidden = true
      const res = who(residentForAgent(reader.agentId, pop))
      renderNote(notes[1], reader, res, !reader.live)
      return
    }

    // Choose real engine prayers for the margin cards: live speaking agents first, then latest completed prayers.
    const liveAgents = conn
      ? state.agents.filter((a) => a.phase === "praying" && a.by && (a.personal || a.plea || a.words.trim()))
      : []
    const stayed = focusedLiveAgentId ? liveAgents.find((a) => a.id === focusedLiveAgentId) : null
    const leadLive = stayed || liveAgents[0] || null
    focusedLiveAgentId = leadLive?.id ?? null

    const pair = innerWidth >= 1100 && env.view === "Chapel" && env.isOffice
    const ordered = []
    if (leadLive) ordered.push(publicPrayer(leadLive, true, false))
    for (const a of liveAgents) {
      if (a !== leadLive) ordered.push(publicPrayer(a, true, false))
      if (ordered.length >= 2) break
    }
    if (ordered.length < (pair ? 2 : 1)) {
      for (const p of state.recent) {
        if (!p.by) continue
        if (ordered.some((o) => !o.live && o.entry.id === p.id)) continue
        ordered.push(publicPrayer(p, false, false))
        if (ordered.length >= (pair ? 2 : 1)) break
      }
    }

    if (pair && ordered.length >= 2) {
      const r0 = who(residentForAgent(ordered[0].agentId, pop))
      const r1 = who(residentForAgent(ordered[1].agentId, pop))
      renderNote(notes[0], ordered[1], r1, !ordered[1].live)
      renderNote(notes[1], ordered[0], r0, !ordered[0].live)
    } else if (ordered.length >= 1) {
      notes[0].a.hidden = true
      const r0 = who(residentForAgent(ordered[0].agentId, pop))
      renderNote(notes[1], ordered[0], r0, !ordered[0].live)
    } else {
      notes[0].a.hidden = true
      notes[1].a.hidden = true
    }
  }

  update.pick = pickRiver
  update.release = releasePin
  update.syncLanguage = syncLanguageUi
  update.refreshBook = refreshBook
  return update
}
