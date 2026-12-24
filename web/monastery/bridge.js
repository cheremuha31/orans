// AI-Model: gemini-neon
// Pure bridge between the Orans engine state and the 3D monastery scene.
import { readingText, recentSpheres } from "../lection.js"

export const HOME_AGENTS = 12
export const MAX_AGENTS = 10000

export function modelName(by) {
  if (!by) return "Orans"
  return by.kind === "simulation" ? "Simulation" : by.name + (by.effort ? ` (${by.effort})` : "")
}

export function signature(by) {
  if (!by) return ""
  return by.kind === "simulation"
    ? `Simulation (${by.effort || "sample"}) / Sample by Claude Opus 5.6`
    : `${modelName(by)} / ${by.harness}`
}

export function plural(n, label) {
  return `${n} ${label}${n === 1 ? "" : "s"}`
}

export function sphereOf(state, id) {
  return state?.spheres?.find((s) => s.id === id) ?? null
}

export function sphereName(state, id, lang = "en") {
  const s = sphereOf(state, id)
  if (!s) return id || ""
  return s.name?.[lang] ?? s.name?.en ?? id
}

export function captionFor(status, count, active, running, connected) {
  if (!connected) return "Reconnecting to the engine"
  if (status === "starting") return "Gathering the agents"
  if (status === "blocked") return "Prayers blocked"
  if (status === "retrying") return "Waiting to retry"
  if (status === "exhausted") return "Waiting for quota"
  if (active) return `${count} / ${active} ${running ? "praying" : "finishing"}`
  return `${count} ${running ? "on watch" : "at rest"}`
}

/** Map 1-based engine agent id to 0-based monastery resident id. */
export function residentForAgent(agentId, population) {
  if (!population || population < 1) return 0
  return (((agentId - 1) % population) + population) % population
}

/** Map 0-based monastery resident id to an engine Agent (exact 1:1 first, then modulo). */
export function agentForResident(residentId, agents, population = 0, preferredAgentId = null) {
  if (!agents?.length) return null
  if (preferredAgentId != null) {
    const exact = agents.find((a) => a.id === preferredAgentId)
    if (exact && (!population || residentForAgent(exact.id, population) === residentId)) return exact
  }
  if (population > 0 && population < agents.length) {
    const live = agents.find((a) => a.phase !== "waiting" && a.by && residentForAgent(a.id, population) === residentId)
    if (live) return live
  }
  return agents.find((a) => a.id === residentId + 1) ?? agents[residentId % agents.length]
}

/** Map an engine agent id to the 3D river index of the court (or central abbey) where that resident stands. */
export function riverForAgent(agentId, population, courtIndexOf, abbeyRiverIndex) {
  const rid = residentForAgent(agentId, population)
  if (rid < HOME_AGENTS) return abbeyRiverIndex
  return courtIndexOf(rid)
}

/** Public-safe view of a live agent or completed prayer. Never leaks private words unless revealed. */
export function publicPrayer(entry, live, revealed = false) {
  const { plea, words } = readingText(entry, live, revealed)
  const isPrivate = entry.personal !== false
  return {
    live,
    private: isPrivate,
    plea,
    words,
    headline: plea || (isPrivate && !revealed ? "Private prayer" : words),
    sphere: entry.sphere,
    agentId: live ? entry.id : entry.agent,
    by: entry.by,
    entry,
  }
}

/** Latest live or completed prayer for one sphere. */
export function latestForSphere(state, sphereId, connected) {
  if (!state) return null
  const speaking =
    connected &&
    state.agents.find(
      (a) => a.sphere === sphereId && a.phase === "praying" && a.by && (a.personal || a.plea || a.words.trim())
    )
  if (speaking) return publicPrayer(speaking, true, false)
  const recent = state.recent.find((p) => p.sphere === sphereId && p.by)
  if (recent) return publicPrayer(recent, false, false)
  return null
}

/** Active or most recent prayer actually spoken by this resident's mapped engine agent. Never borrows another agent's prayer by sphere or by fallback when a specific agentId was requested. */
export function prayerForResident(state, residentId, connected, population = 0, preferredAgentId = null) {
  if (!state) return null
  if (preferredAgentId != null) {
    const exact = state.agents.find((a) => a.id === preferredAgentId)
    if (exact) {
      if (connected && exact.phase !== "waiting" && exact.by) return publicPrayer(exact, true, false)
      if (exact.lastPrayer?.by) return publicPrayer(exact.lastPrayer, false, false)
    }
    const byPreferred = state.recent.find((p) => p.agent === preferredAgentId && p.by)
    return byPreferred ? publicPrayer(byPreferred, false, false) : null
  }
  const a = agentForResident(residentId, state.agents, population, null)
  if (!a) return null
  if (connected && a.phase !== "waiting" && a.by) {
    return publicPrayer(a, true, false)
  }
  if (a.lastPrayer?.by) {
    return publicPrayer(a.lastPrayer, false, false)
  }
  const byAgent = state.recent.find((p) => p.agent === a.id && p.by)
  if (byAgent) return publicPrayer(byAgent, false, false)
  return null
}

/** Distinct enabled spheres covered in recent owner prayers, matching lection.js rules. */
export function coverageSummary(state) {
  if (!state) return { covered: 0, enabled: 0, totalRecent: 0, totalAll: 0, label: "0 of 0 spheres" }
  const heard = new Set(state.recent.filter((p) => p.recipient === "owner").map((p) => p.sphere))
  const enabled = state.spheres.filter((s) => s.enabled)
  const covered = enabled.filter((s) => heard.has(s.id)).length
  return {
    covered,
    enabled: enabled.length,
    totalRecent: state.recent.length,
    totalAll: state.total,
    label: recentSpheres(state),
  }
}

/**
 * Pool of real public-safe prayers for the rising golden rivers during communal prayer.
 * Prioritizes currently streaming prayers, then distinct spheres from state.recent.
 */
export function riverPool(state, connected) {
  if (!state) return []
  const items = []
  const seenKeys = new Set()
  if (connected) {
    for (const a of state.agents) {
      if (a.phase !== "praying" || !a.by) continue
      if (!a.personal && !a.plea && !a.words.trim()) continue
      const view = publicPrayer(a, true, false)
      const key = `live:${a.id}:${a.sphere}`
      seenKeys.add(key)
      items.push({ ...view, key })
    }
  }
  const seenRecentSpheres = new Set(items.map((x) => x.sphere))
  // First pass: one recent prayer per sphere so all 17 spheres appear evenly.
  for (const p of state.recent) {
    if (!p.by || seenRecentSpheres.has(p.sphere)) continue
    seenRecentSpheres.add(p.sphere)
    const view = publicPrayer(p, false, false)
    const key = `p:${p.id}`
    seenKeys.add(key)
    items.push({ ...view, key })
  }
  // Second pass: additional recent prayers when fewer spheres have completed prayers.
  for (const p of state.recent) {
    if (!p.by) continue
    const key = `p:${p.id}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    items.push({ ...publicPrayer(p, false, false), key })
    if (items.length >= 34) break
  }
  return items
}

/**
 * Predictive steering around nearby residents.
 * Uses the original goal direction (gx, gz) across all neighbors, respects walls/boundaries
 * so walkers never steer into a dead-end wall, and escapes V-pockets when stuck.
 */
export function steerAround(c, gx, gz, neighbors, opts = {}) {
  const lookAhead = opts.lookAhead ?? 1.25
  const radius = opts.radius ?? 0.68
  const canMove = opts.canMove ?? null
  const clamp = opts.clamp ?? null
  const stuck = c.stuck || 0
  const stuckBoost = stuck > 0.6 ? 1.5 : 1
  const look2 = lookAhead * lookAhead
  let ax = 0
  let az = 0
  let slow = 1
  let blocked = false
  const cy = c.y || 0

  const probeFree = (side) => {
    const px = c.x + gz * side * 0.78
    const pz = c.z - gx * side * 0.78
    if (clamp) {
      const [cx, cz] = clamp(c, px, pz)
      if (Math.hypot(cx - px, cz - pz) > 0.05) return false
    }
    if (canMove && !canMove(c, px, pz)) return false
    return true
  }

  for (let i = 0; i < neighbors.length; i++) {
    const o = neighbors[i]
    if (o === c || o.lie >= 0.2) continue
    if (Math.abs((o.y || 0) - cy) >= 0.85) continue
    const ex = o.x - c.x
    if (ex >= lookAhead || ex <= -lookAhead) continue
    const ez = o.z - c.z
    if (ez >= lookAhead || ez <= -lookAhead) continue
    const q2 = ex * ex + ez * ez
    if (q2 >= look2 || q2 < 1e-6) continue
    const q = Math.sqrt(q2)
    const fwd = ex * gx + ez * gz
    const lat = ex * gz - ez * gx
    // Consistent right-hand rule when head-on, unless the right side hits a wall/boundary.
    let side = Math.abs(lat) < 0.14 ? 1 : lat > 0 ? -1 : 1
    if (!probeFree(side) && probeFree(-side)) side = -side
    if (q < radius) {
      blocked = true
      const push = Math.min(0.75, ((radius - q) / radius) * 1.2)
      ax -= (ex / q) * push
      az -= (ez / q) * push
      ax += gz * side * 1.15 * stuckBoost
      az -= gx * side * 1.15 * stuckBoost
    } else if (fwd > -0.1) {
      if (fwd > 0 && q < 0.95) blocked = true
      const f = ((lookAhead - q) / (lookAhead - radius)) * 1.0 * stuckBoost
      ax += gz * side * f
      az -= gx * side * f
      if (stuck <= 0.6 && o.walk > 0.3 && fwd > 0 && Math.cos(o.dir - c.dir) > 0.45 && q < 1.05) {
        slow = Math.min(slow, 0.72)
      }
    }
  }
  let ux = gx + ax
  let uz = gz + az
  // Only detour sideways while an obstacle is actually blocking the path; once clear, head straight to goal.
  if (blocked && stuck > 1.2) {
    const pref = (c.id + Math.floor(stuck / 3)) & 1 ? 1 : -1
    const side = probeFree(pref) ? pref : probeFree(-pref) ? -pref : pref
    ux = gz * side * 0.92 + gx * 0.38
    uz = -gx * side * 0.92 + gz * 0.38
  } else {
    const prog = ux * gx + uz * gz
    if (prog < 0.24) {
      ux += gx * (0.24 - prog)
      uz += gz * (0.24 - prog)
    }
  }
  const len = Math.hypot(ux, uz)
  if (len < 1e-5) return { ux: gx, uz: gz, slow }
  return { ux: ux / len, uz: uz / len, slow }
}

/**
 * Pairwise separation so walking residents never pass through each other's bodies.
 * Always remains active (never disabled on stuck); keeps walking pairs >= minSep
 * and walking-vs-stationary pairs >= minSepStatic so walkers can pass through 1.0m gaps
 * between stationary stalls without clipping.
 */
export function separateGroup(agents, opts = {}) {
  const minSep = opts.minSep ?? 0.62
  const minSepStatic = opts.minSepStatic ?? 0.5
  const maxSep = Math.max(minSep, minSepStatic)
  const passes = opts.passes ?? 2
  const maxPush = opts.maxPush ?? Infinity
  const clamp = opts.clamp ?? null
  const canMove = opts.canMove ?? null
  const n = agents.length
  if (n < 2) return

  const moving = []
  const isMoving = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const a = agents[i]
    if (a.lie < 0.15 && !a.onLink && a.path.length > 0) {
      const last = a.path.length === 1 ? a.path[0] : null
      if (last && Math.hypot(last.x - a.x, last.z - a.z) < 0.18) continue
      moving.push(i)
      isMoving[i] = 1
    }
  }
  if (!moving.length) return

  const bounded = Number.isFinite(maxPush) && maxPush > 0
  const startX = bounded ? new Float64Array(moving.length) : null
  const startZ = bounded ? new Float64Array(moving.length) : null
  if (bounded) {
    for (let mi = 0; mi < moving.length; mi++) {
      startX[mi] = agents[moving[mi]].x
      startZ[mi] = agents[moving[mi]].z
    }
  }

  for (let pass = 0; pass < passes; pass++) {
    for (let mi = 0; mi < moving.length; mi++) {
      const i = moving[mi]
      const a = agents[i]
      const ay = a.y || 0
      for (let j = 0; j < n; j++) {
        if (j === i) continue
        const b = agents[j]
        if (b.lie >= 0.15 || b.onLink) continue
        const bMoving = isMoving[j] === 1
        if (bMoving && j < i) continue
        if (Math.abs((b.y || 0) - ay) >= 0.7) continue
        const dx = b.x - a.x
        if (dx >= maxSep || dx <= -maxSep) continue
        const dz = b.z - a.z
        if (dz >= maxSep || dz <= -maxSep) continue
        const targetSep = bMoving ? minSep : a.stuck > 2.2 ? Math.min(minSepStatic, 0.42) : minSepStatic
        const d2 = dx * dx + dz * dz
        if (d2 >= targetSep * targetSep) continue
        const d = Math.sqrt(d2)
        let nx, nz
        if (d > 1e-4) {
          nx = dx / d
          nz = dz / d
        } else {
          const ang = ((a.id - b.id) * 2.39996) % (Math.PI * 2)
          nx = Math.cos(ang)
          nz = Math.sin(ang)
        }
        const pen = bounded ? Math.min(targetSep - d, maxPush) : targetSep - d
        const wa = bMoving ? 0.5 : 1
        const wb = bMoving ? 0.5 : 0
        // Choose lateral slip direction that does not push into a court boundary or wall.
        const slipFactor = a.stuck > 0.6 || (bMoving && b.stuck > 0.6) ? 0.55 : 0.28
        let slip = slipFactor * pen
        let ax = a.x - nx * pen * wa + nz * slip * wa
        let az = a.z - nz * pen * wa - nx * slip * wa
        if (clamp) {
          const [cx, cz] = clamp(a, ax, az)
          if (Math.hypot(cx - ax, cz - az) > 0.05) {
            slip = -slip
            ax = a.x - nx * pen * wa + nz * slip * wa
            az = a.z - nz * pen * wa - nx * slip * wa
          }
          ;[ax, az] = clamp(a, ax, az)
        }
        if (!canMove || canMove(a, ax, az)) {
          a.x = ax
          a.z = az
        }
        if (wb > 0) {
          let bx = b.x + nx * pen * wb - nz * slip * wb
          let bz = b.z + nz * pen * wb + nx * slip * wb
          if (clamp) [bx, bz] = clamp(b, bx, bz)
          if (!canMove || canMove(b, bx, bz)) {
            b.x = bx
            b.z = bz
          }
        }
      }
    }
  }

  if (bounded) {
    for (let mi = 0; mi < moving.length; mi++) {
      const a = agents[moving[mi]]
      const dx = a.x - startX[mi]
      const dz = a.z - startZ[mi]
      const moved = Math.hypot(dx, dz)
      if (moved > maxPush) {
        let cx = startX[mi] + (dx / moved) * maxPush
        let cz = startZ[mi] + (dz / moved) * maxPush
        if (clamp) [cx, cz] = clamp(a, cx, cz)
        if (!canMove || canMove(a, cx, cz)) {
          a.x = cx
          a.z = cz
        } else {
          a.x = startX[mi]
          a.z = startZ[mi]
        }
      }
    }
  }
}

/**
 * Spacing control for narrow bridges/stairs (onLink) where agents cannot wander off the walkway.
 * Prevents faster walkers from overtaking straight through slower ones in the same direction,
 * and keeps oncoming walkers on opposite lanes.
 */
export function linkSpacing(c, gx, gz, stepDist, candidates) {
  let go = stepDist
  let latShift = 0
  const cy = c.y || 0
  for (let i = 0; i < candidates.length; i++) {
    const o = candidates[i]
    if (o === c || o.lie >= 0.2) continue
    if (Math.abs((o.y || 0) - cy) >= 0.85) continue
    const ex = o.x - c.x
    const ez = o.z - c.z
    const q2 = ex * ex + ez * ez
    if (q2 >= 1.2 * 1.2 || q2 < 1e-6) continue
    const q = Math.sqrt(q2)
    const fwd = ex * gx + ez * gz
    const lat = ex * gz - ez * gx
    const sameDir = o.path.length > 0 && Math.cos(o.dir - c.dir) > 0.25
    if (sameDir && Math.abs(lat) < 0.56 && (fwd > 0.08 || (fwd > -0.08 && c.id > o.id))) {
      // Single-file spacing with deterministic tie-breaker (lower id goes first) so two walkers never mutually deadlock.
      go = Math.min(go, Math.max(0, q - 0.68))
    } else if (!sameDir && fwd > -0.35 && q < 0.72) {
      // Push cleanly onto opposite sides of the walkway so oncoming walkers never clip.
      const side = Math.abs(lat) < 0.08 ? 1 : lat > 0 ? -1 : 1
      latShift += side * Math.min(0.14, (0.72 - q) * 0.6)
    }
  }
  latShift = Math.max(-0.14, Math.min(0.14, latShift))
  return { go, latShift }
}

const H = Math.PI / 2
const PI = Math.PI

/** Weather-aware stroll station for courtyard residents (returns local offset descriptor). */
export function courtyardWeatherStroll(weather, k, courtIndex, leftCraft, rightCraft) {
  const q = k & 1 ? 1 : -1
  const j = (k * 3 + courtIndex) % 7
  if (weather === "rain") {
    if (k % 3 === 0) return { x: q * (2.6 + 0.45 * (j % 3)), z: -3.9 + 0.25 * j, dir: PI - q * 0.4, act: "pray", time: 11, say: "Praying out of the rain" }
    const s = k % 2 === 0 ? -1 : 1
    return { x: s * 4.45, z: -3.8 + j * 0.95, dir: s * H, act: "own", time: 9 + (k % 4), say: "Watching the rain" }
  }
  if (weather === "snow") {
    if (k % 4 === 0) return { x: -3.6 + j * 1.2, z: 4.5, dir: q * 0.5, act: "sweep", time: 10 + (k % 4), say: "Sweeping snow off the steps" }
    if (k % 4 === 3) return { x: q * (2.6 + 0.45 * (j % 3)), z: -3.9 + 0.2 * j, dir: PI - q * 0.4, act: "pray", time: 10, say: "Praying in the snowfall" }
    return { x: -4.2 + j * 1.3, z: 4.8, dir: q * (0.8 + 0.1 * j), act: "own", time: 8 + (k % 5), say: "Watching the snow" }
  }
  const w = (k + courtIndex) % 4
  if (w === 0) return { x: -4.6 + j * 1.45, z: 5.3, dir: q * (0.9 + 0.1 * j), act: "own", time: 7 + (k % 5), say: "Looking over the valley" }
  if (w === 3) return { x: q * (2.7 + 0.5 * (j % 3)), z: -3.9 + 0.2 * j, dir: PI - q * 0.5, act: "pray", time: 9, say: "Praying before going on" }
  const s = w === 1 ? -1 : 1
  const craftName = s < 0 ? leftCraft : rightCraft
  return { x: s * 4.55, z: -4.1 + j * 1.05, dir: s * H, act: "inspect", time: 7 + (k % 4), say: `Looking in at the ${craftName}` }
}

const RAIN_CRAFTS = {
  garden: [
    ["inspect", "Mending the garden tools"],
    ["take", "Sorting seeds out of the rain"],
    ["read", "Reading about herbs"],
    ["inspect", "Weaving baskets inside"],
  ],
  orchard: [
    ["inspect", "Sharpening pruning knives"],
    ["take", "Sorting stored apples"],
    ["read", "Reading about fruit trees"],
    ["inspect", "Mending orchard baskets"],
  ],
  "stone yard": [
    ["inspect", "Mending chisels out of the rain"],
    ["read", "Studying a mason's plan"],
    ["inspect", "Polishing a small cross"],
    ["take", "Stacking tools under cover"],
  ],
}

const SNOW_CRAFTS = {
  garden: [
    ["sweep", "Clearing snow off the walk"],
    ["inspect", "Sorting winter seeds"],
    ["read", "Reading about herbs"],
    ["sweep", "Sweeping snow from the beds"],
  ],
  orchard: [
    ["reach", "Shaking snow off the branches"],
    ["sweep", "Clearing snow off the path"],
    ["inspect", "Checking the beehives in the cold"],
    ["read", "Reading about fruit trees"],
  ],
  "stone yard": [
    ["sweep", "Clearing snow off the blocks"],
    ["inspect", "Squaring a block in the cold"],
    ["inspect", "Polishing a cross"],
    ["take", "Sorting stone"],
  ],
}

/** Weather-aware craft action override for courtyard trades (returns [act, say] or null to keep normal). */
export function courtyardWeatherCraft(weather, craftName, slotIndex) {
  if (weather === "rain" && RAIN_CRAFTS[craftName]) return RAIN_CRAFTS[craftName][slotIndex & 3]
  if (weather === "snow" && SNOW_CRAFTS[craftName]) return SNOW_CRAFTS[craftName][slotIndex & 3]
  return null
}

/** Weather-aware recreation station for courtyard residents. */
export function courtyardWeatherRest(weather, k, courtIndex) {
  if (weather === "rain") {
    if (k === 0) return { x: 0, z: -3.1, dir: 0, act: "chat", time: 0, say: "Telling a story while it rains" }
    if (k < 12) {
      const a = (k - 6) * 0.41
      return { x: 2.65 * Math.sin(a), z: -0.15 + 2.45 * Math.cos(a), dir: a + PI, act: k % 4 === 1 ? "read" : "chat", time: 0, say: k % 4 === 1 ? "Reading while it rains" : "Waiting out the rain together", sit: true }
    }
    const j = (k - 12) >> 1
    const s = j % 2 ? 1 : -1
    const q = k & 1 ? 1 : -1
    const z = -3.7 + (j >> 1) * 1.8
    return { x: s * 4.45 + q * 0.56, z, dir: -q * H, act: (k + courtIndex) % 3 === 0 ? "read" : "chat", time: 0, say: (k + courtIndex) % 3 === 0 ? "Reading while it rains" : "Listening to the rain" }
  }
  if (weather === "snow") {
    if (k === 14 || k === 15) {
      const side = k === 14 ? -1 : 1
      return { x: side * 2.1, z: 3.9, dir: side * 0.4, act: "sweep", time: 0, say: "Clearing snow before Compline" }
    }
    if (k === 0) return { x: 0, z: -2.85, dir: 0, act: "chat", time: 0, say: "Telling a winter story" }
    if (k < 12) {
      const a = (k - 6) * 0.41
      return { x: 2.65 * Math.sin(a), z: 0.05 + 2.4 * Math.cos(a), dir: a + PI, act: k % 5 === 2 ? "pray" : "own", time: 0, say: k % 3 === 0 ? "Watching the snow fall" : "Listening to a winter story", sit: true }
    }
    const j = (k - 12) >> 1
    const s = j % 2 ? 1 : -1
    const q = k & 1 ? 1 : -1
    const z = -3.7 + (j >> 1) * 1.95
    return { x: s * 4.55 + q * 0.56, z, dir: -q * H, act: (k + courtIndex) % 5 === 0 ? "read" : "chat", time: 0, say: (k + courtIndex) % 5 === 0 ? "Reading in the cold" : "Warming hands and talking" }
  }
  if (k === 0) return { x: 0, z: -2.75, dir: 0, act: "chat", time: 0, say: "Telling a story" }
  if (k < 12) {
    const a = (k - 6) * 0.41
    return { x: 2.75 * Math.sin(a), z: 0.15 + 2.55 * Math.cos(a), dir: a + PI, act: k % 5 === 2 ? "pray" : "own", time: 0, say: "Listening to a story", sit: true }
  }
  const j = (k - 12) >> 1
  const s = j % 2 ? 1 : -1
  const q = k & 1 ? 1 : -1
  const z = -3.7 + (j >> 1) * 1.95
  return { x: s * 4.55 + q * 0.56, z, dir: -q * H, act: (k + courtIndex) % 7 === 3 ? "read" : "chat", time: 0, say: (k + courtIndex) % 7 === 3 ? "Reading to a friend" : "Talking about the day" }
}
