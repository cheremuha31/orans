// AI-Model: claude-opus-5-6, gpt-6.3-astra
// The vigil: one articulated figure per agent, one light travelling to the rose per spoken word.
import { daylight } from './references.js'
import { drawVoice, places, pose } from './choir.js'
import { disc, illuminate, light, line, sequence, star } from './rose.js'
export { places }

const { min, max, abs, sin, cos, round, hypot, PI } = Math
const clamp = (x, lo = 0, hi = 1) => min(hi, max(lo, x))
const petals = 17
const flight = 3.6
const angle = PI / 8

/** Where a sphere lives in the rose, from its middle, in parts of its radius. */
export function petalOf(index) {
  if (index <= 0) return { x: 0, y: 0 }
  return { x: sin((index - 1) * angle) * .666, y: cos((index - 1) * angle) * .666 }
}

export function petalNumber(spheres, sphere) {
  const caller = spheres.findIndex(({ id }) => id === 'caller')
  const index = spheres.findIndex(({ id }) => id === sphere)
  if (index === caller) return 0
  return clamp(index + (caller < 0 || index < caller ? 1 : 0), 0, petals - 1)
}

/** The partial last word is carried forward to the next event. */
export function wholeWords(text, done) {
  const parts = text.split(/(\s+)/)
  const rest = done ? '' : (parts.pop() ?? '')
  return { words: parts.filter((part) => part.trim()), length: text.length - rest.length }
}

// Use the rendered bounds, including the reading column or mobile reading area and the subtitle.
function measure(scene) {
  const main = scene.parentElement
  const { width, height } = scene.getBoundingClientRect()
  const bounds = (selector) => main.querySelector(selector).getBoundingClientRect()
  const reading = bounds('#lection')
  const below = reading.width > width * .6
  const quiet = main.classList.contains('quiet')
  const w = reading.width && !below ? reading.left - width * .01 : width
  const top = max(bounds('#topline').bottom + 6, quiet ? 0 : bounds('header').bottom, .06 * height)
  // Reserve both lines of the quiet subtitle even as a streamed plea wraps.
  const subtitle = bounds('#inscription')
  const lineHeight = parseFloat(getComputedStyle(main.querySelector('#title')).lineHeight)
  const spare = quiet && height >= 480 ? max(0, 2 * lineHeight - bounds('#title').height) : 0
  const bottom = below ? reading.top : reading.width ? bounds('footer').top : subtitle.top - spare
  const h = max(1, bottom - top - 4)
  return { width, height, cx: w / 2, top, w, h, rose: { y: h * .268, r: min(h * .215, w * .28) } }
}

function candlesticks(windows, { w, h }) {
  const perSide = Math.ceil(windows.length / 2)
  const step = min(w * .042, w * .15 / max(1, perSide))
  return windows.map(({ id, remaining }, i) => ({
    candle: id, x: (i % 2 ? 1 : -1) * (step * (1.1 + Math.floor(i / 2))),
    y: h * .63, size: h * .126, wax: clamp(remaining / 100),
  }))
}

function candle(c, { x, y, size, wax }, t) {
  const w = size * .057
  line(c, x, y + size * .42, x, y, '#110e19', w * .72)
  line(c, x - w, y, x + w, y, '#41221d', w * .66)
  for (const side of [-1, 1]) line(c, x + side * w, y, x + side * w, y - size, '#46251c', .9)
  if (!wax) return
  const wick = y - size * wax
  line(c, x, y, x, wick, '#753318', w * 1.45)
  line(c, x, y, x, wick, '#ffe59b', w)
  for (let i = 1; i < 12 * wax; i++) line(c, x - w * .55, y - i * size / 12, x + w * .55, y - i * size / 12, '#833615', .85)
  light(c, x, wick, w * 6, '#ff9b15e0')
  star(c, x, wick - w, w * (2.5 + .45 * sin(t * 8 + x)), '#ffffdb')
}

/** After the last bead, keep painting until every flash has returned to its resting level. */
export function settlePetals(levels, background, dt, still) {
  let fading = false
  for (let i = 0; i < levels.length; i++) {
    // Reduced motion and offline frames have no running clock to decay old flashes.
    levels[i] = still ? background[i] : max(background[i], levels[i] - dt * .42)
    if (levels[i] > background[i]) fading = true
  }
  return fading
}

function roseLight(c, { y, r }, levels, time) {
  c.save()
  c.translate(0, y)
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < petals; i++) {
    const amount = levels[i]
    if (amount <= 0) continue
    c.save()
    c.globalAlpha = min(1, amount)
    if (i) {
      c.rotate((i - 1) * angle)
      c.translate(0, -r * .666)
      c.scale(.44, 1)
    }
    light(c, 0, 0, r * .45, '#ff9125ee')
    star(c, 0, 0, r * (.24 + .08 * sin(time * 3)), '#ffdc95')
    c.restore()
  }
  c.rotate(time * .026)
  for (let i = 0; i < 32; i++) {
    c.rotate(angle / 2)
    star(c, 0, -r * 1.16, r * (i % 4 ? .023 : .059), '#ffdda5')
  }
  c.restore()
}

// A silk thread anchored at both ends. Its beads, control points and endpoints all move together on resize.
function thread(c, hand, goal, beads, t, index, density) {
  const { x, y } = hand
  const dx = goal.x - x, dy = goal.y - y
  const bend = sin(t * .84 + index) * dy * .09
  const ax = x + dx * .07 + bend, ay = y + dy * .55
  const bx = goal.x - dx * .2 - bend, by = goal.y - dy * .21
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = density * clamp((flight - t + beads.at(-1)) * 1.25)
  c.beginPath()
  c.moveTo(x, y)
  c.bezierCurveTo(ax, ay, bx, by, goal.x, goal.y)
  for (const [width, color] of [[6, '#f36a191e'], [1.2, '#ffb33dc0']]) {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  for (const start of beads) {
    const u = (t - start) / flight, v = 1 - u
    if (u < 0 || u > 1) continue
    const px = v ** 3 * x + 3 * v * v * u * ax + 3 * v * u * u * bx + u ** 3 * goal.x
    const py = v ** 3 * y + 3 * v * v * u * ay + 3 * v * u * u * by + u ** 3 * goal.y
    light(c, px, py, 9, '#ff8e2799')
    star(c, px, py, 5, '#fff9be')
    disc(c, px, py, 1.45, '#fffbd5')
  }
  c.restore()
}

// Read clockwise from the top of the rose, with the caller at its heart.
// The two banks open out towards the middle to leave the glass unobstructed.
export function labelPoint(index, radius) {
  if (!index) return { x: 0, y: -1.23 * radius }
  const right = index <= 8
  const row = right ? index - 1 : 16 - index
  const offset = (row - 3.5) / 3.5
  return { x: (right ? 1 : -1) * (1.56 - .46 * offset ** 2) * radius, y: offset * 1.01 * radius }
}

export function vigil(scene, inspect, describe) {
  const page = scene.querySelector('#nave'), overlay = scene.querySelector('#choir')
  const ink = page.getContext('2d', { alpha: false }), c = overlay.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const random = sequence(928)
  const dust = Array.from({ length: 130 }, () => [random(), random(), random()])
  const voices = new Map()
  const labels = scene.parentElement.querySelector('#petals')
  const namesBySphere = new Map()
  let lead, pointed
  function point(id) {
    pointed = id
    wake()
  }
  function labelRose() {
    const { w, cx, top, rose: { y, r } } = frame
    labels.hidden = r < 98 || w < 3.12 * r + 256 || scene.parentElement.classList.contains('quiet')
    if (labels.hidden) {
      pointed = null
      return
    }
    labels.style.setProperty('--step', `${r * .285}px`)
    for (const sphere of state.spheres) {
      const { id } = sphere
      let label = namesBySphere.get(id)
      if (!label) {
        label = document.createElement('button')
        label.textContent = sphere.name.en
        label.onclick = () => inspect({ sphere: id })
        label.onpointerenter = label.onfocus = () => point(id)
        label.onpointerleave = label.onblur = () => point(null)
        namesBySphere.set(id, label)
        labels.append(label)
      }
      const at = labelPoint(petalNumber(state.spheres, id), r)
      label.style.left = `${cx + at.x}px`
      label.style.top = `${top + y + at.y}px`
      label.style.transform = `translate(${at.x > 0 ? 0 : at.x < 0 ? -100 : -50}%, -50%)`
    }
  }
  const levels = new Float32Array(petals)
  const background = new Float32Array(petals)
  let state, online, frame, seats = [], candles = [], hover
  let pending = 0, last = 0, clock = 0, wave = -20, sun = -1
  let dirty = true
  for (const canvas of [page, overlay]) {
    canvas.addEventListener('contextrestored', () => {
      frame = null
      resize()
    })
  }

  function resize() {
    dirty = true
    over(null)
    wake()
  }
  function layout() {
    const next = measure(scene)
    if (!next.width || !next.height) return
    dirty = false
    const changed = !frame || ['w', 'h', 'top', 'width', 'height'].some(key => next[key] !== frame[key])
    frame = next
    labelRose()
    const { width, height, cx, top, w, h } = frame
    if (changed) {
      const ratio = min(devicePixelRatio || 1, 2, Math.sqrt(2600000 / (width * height)))
      for (const ctx of [ink, c]) {
        if (ctx.canvas.width !== round(width * ratio)) ctx.canvas.width = round(width * ratio)
        if (ctx.canvas.height !== round(height * ratio)) ctx.canvas.height = round(height * ratio)
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      }
      c.translate(cx, top)
      sun = -1
    }
    seats = places(state.agents.length, w, h)
    candles = candlesticks(state.quota.windows, frame)
  }

  function aim(sphere) {
    const index = petalNumber(state.spheres, sphere)
    const { x, y } = petalOf(index)
    const rose = frame.rose
    return { index, x: x * rose.r, y: rose.y - y * rose.r }
  }

  function speak(voice, text, sphere, done) {
    if (text.length < voice.length) voice.length = 0
    const { words, length } = wholeWords(text.slice(voice.length), done)
    voice.length += length
    // Only the word count goes into the drawing. Still frames use the current speaker directly.
    if (!words.length || document.hidden || reduced.matches || !online) return
    if (!voice.streams.has(sphere)) voice.streams.set(sphere, [])
    const beads = voice.streams.get(sphere)
    for (let i = 0; i < words.length && voice.free < clock + 9; i++) {
      voice.free = max(clock, voice.free) + clamp(6 / words.length, .12, .36)
      beads.push(voice.free)
    }
  }

  function listen(agent) {
    let voice = voices.get(agent.id)
    if (!voice) {
      voice = { prayer: agent.lastPrayer?.id, length: 0, free: -10, power: 0, streams: new Map(), active: false }
      voices.set(agent.id, voice)
    }
    const end = agent.lastPrayer
    if (end && end.id !== voice.prayer) {
      speak(voice, end.text, end.sphere, true)
      voice.prayer = end.id
      voice.length = 0
      if (clock - wave > 6.1) wave = clock
    }
    const active = agent.phase !== 'waiting'
    if (active && !voice.active && clock - wave > 6.1) wave = clock
    voice.active = active
    if (agent.phase === 'praying') speak(voice, agent.words, agent.sphere, false)
    else voice.length = 0
  }

  function wake() {
    if (!pending && !document.hidden) pending = requestAnimationFrame(paint)
  }
  function paint(now) {
    pending = 0
    if (!state || document.hidden) return
    if (!dirty && last && now - last < 29 && !reduced.matches) return wake()
    const dt = last ? min((now - last) / 1000, .16) : 0
    last = now
    clock += dt
    if (dirty) layout()
    if (!frame) return
    const { width, height, w, h, cx, top, rose } = frame
    const day = daylight(new Date()) > .45 ? 1 : 0
    if (day !== sun) {
      illuminate(ink, frame, day)
      sun = day
    }
    const still = reduced.matches || !online
    const t = still ? 0 : clock
    c.clearRect(-cx, -top, width + 1, height + 1)
    background.fill(0)
    const selected = pointed || hover?.sphere || lead
    for (const sphere of state.spheres) {
      const { index } = aim(sphere.id)
      const active = selected === sphere.id
      background[index] = active ? 1 : sphere.prayers ? .16 : 0
      if (!labels.hidden) {
        const label = namesBySphere.get(sphere.id)
        label.classList.toggle('current', active)
        label.classList.toggle('off', !sphere.enabled)
      }
    }
    for (const [u, v, seed] of dust) {
      const y = (v + 1 - t * (.023 + seed * .033) % 1) % 1
      const x = u + sin(t * .67 + v * 60) * .023
      c.globalAlpha = sin(y * PI) * .85
      star(c, (x - .5) * w, y * h, 1 + seed * 3, '#ffe3a3')
    }
    c.globalAlpha = 1
    for (const one of candles) candle(c, one, t)
    let streams = 0
    seats.forEach((seat, i) => {
      const agent = state.agents[i], voice = voices.get(agent.id)
      if (still) {
        voice.streams.clear()
        voice.free = clock
      }
      const target = !online ? 0 : agent.phase === 'praying' || voice.free > clock ? 1 : agent.phase === 'thinking' ? .4 : 0
      voice.power = still ? target : voice.power + clamp(target - voice.power, -dt * .63, dt * 1.55)
      const phase = agent.id * 2.39996
      const travel = (1 - seat.depth) * 1.25 + abs(seat.x / w) * 1.85
      const response = still ? 0 : sin(PI * clamp((clock - wave - travel) / 3.85)) ** 2
      const waiting = .12 + .1 * sin(t * 1.15 + phase)
      const lift = voice.power * (.83 + .17 * cos(t * 2 + phase))
      const bow = (1 - lift) * (waiting + response * .78)
      seat.pose = pose(seat, t, phase, bow, lift)
      for (const [sphere, beads] of voice.streams) {
        while (beads.length && beads[0] + flight <= clock) {
          beads.shift()
          levels[aim(sphere).index] = 1.35
        }
        if (!beads.length) voice.streams.delete(sphere)
      }
      streams += voice.streams.size
      if (still && target) background[aim(agent.sphere).index] = 1
    })
    const fading = settlePetals(levels, background, dt, still)
    roseLight(c, rose, levels, t)
    if (selected && !labels.hidden) {
      const petal = aim(selected)
      if (petal.index) {
        const at = labelPoint(petal.index, rose.r)
        const end = at.x - Math.sign(at.x) * 9
        line(c, petal.x, petal.y, end, at.y + rose.y, '#ffdc95cb')
        star(c, end, at.y + rose.y, 6, '#ffdc95')
      }
    }
    for (let i = seats.length - 1; i >= 0; i--) {
      const seat = seats[i], agent = state.agents[i], voice = voices.get(agent.id)
      drawVoice(c, seat, seat.pose, i, voice.power, hover?.id === agent.id)
    }
    if (streams) {
      const density = min(1, Math.sqrt(6 / streams))
      seats.forEach(({ pose }, i) => {
        for (const [sphere, beads] of voices.get(state.agents[i].id).streams) {
          thread(c, pose, aim(sphere), beads, clock, i, density)
        }
      })
    }
    names()
    if (!still && (state.settings.praying || streams || fading || clock - wave < 7 || state.agents.some(a => voices.get(a.id).power > 0))) wake()
    else last = 0
  }

  // Keep the speaker's sphere visible without a pointer, including on touch screens.
  function names() {
    if (hover?.sphere || hover?.candle) return
    const { w, h } = frame
    const size = clamp(h / 52, 12, 15)
    const taken = []
    c.save()
    c.font = `${size}px ${getComputedStyle(document.body).fontFamily}`
    c.textAlign = 'center'
    c.lineJoin = 'round'
    c.lineWidth = 3
    c.strokeStyle = '#07090cec'
    c.fillStyle = '#fff1d3'
    // Prioritize the pointed figure, then live voices, then the last words leaving the hands.
    const candidates = []
    state.agents.forEach((agent, i) => {
      const live = agent.phase !== 'waiting'
      const selected = hover?.id === agent.id
      if (!selected && (!online || (!live && voices.get(agent.id).free <= clock))) return
      const sphere = live || selected ? agent.sphere : agent.lastPrayer?.sphere ?? agent.sphere
      candidates.push({ seat: seats[i], sphere, priority: selected ? 2 : live ? 1 : 0 })
    })
    candidates.sort((a, b) => b.priority - a.priority)
    for (const { seat, sphere } of candidates) {
      const text = state.spheres.find(s => s.id === sphere)?.name.en ?? sphere
      const half = c.measureText(text).width / 2 + 4
      const x = clamp(seat.x, half - w / 2, w / 2 - half)
      const y = min(h - 3, seat.y + size * 1.18)
      if (taken.some(box => abs(box.x - x) < box.half + half && abs(box.y - y) < size + 5)) continue
      taken.push({ x, y, half })
      c.strokeText(text, x, y)
      c.fillText(text, x, y)
      if (taken.length === 6) break
    }
    c.restore()
  }

  function hit(event) {
    if (!frame || !state || dirty) return null
    const { cx, top, height, width, rose } = frame
    const box = overlay.getBoundingClientRect()
    const x = event.clientX - box.left - cx, y = event.clientY - box.top - top
    const answer = (px, py, size, more) => ({ ...more, x: (px + cx - width / 2) * 1000 / height, y: (py + top) * 1000 / height, size: size * 1000 / height })
    for (const one of candles) {
      if (abs(x - one.x) < max(6, one.size * .13) && y < one.y && y > one.y - one.size - 7) return answer(one.x, one.y - one.size, 4, { candle: one.candle })
    }
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i]
      const localX = (x - seat.x) / seat.height * seat.face, localY = (seat.y - y) / seat.height
      const head = localY > .57
      const center = head ? .45 * sin(seat.pose.lean) : 0
      if (abs(localX - center) < (head ? .2 : .25) && localY > -.02 && localY < 1 - seat.pose.bow * .19) {
        return answer(seat.x, seat.y, seat.height, { id: state.agents[i].id })
      }
    }
    const distance = hypot(x, rose.y - y) / rose.r
    if (distance > 1.04) return null
    const index = distance < .28 ? 0 : 1 + (round(Math.atan2(x, rose.y - y) / angle) + 16) % 16
    for (const sphere of state.spheres) {
      const at = aim(sphere.id)
      if (at.index === index) return answer(at.x, at.y, 12, { sphere: sphere.id })
    }
    return null
  }
  function over(item) {
    if (item?.id === hover?.id && item?.sphere === hover?.sphere && item?.candle === hover?.candle) return
    hover = item
    overlay.style.cursor = item ? 'pointer' : ''
    describe(item, frame ? 500 * frame.width / frame.height : 0)
    wake()
  }
  overlay.onpointermove = event => event.pointerType === 'mouse' && over(hit(event))
  overlay.onpointerleave = () => over(null)
  overlay.onclick = event => {
    const item = hit(event)
    over(null)
    if (item) inspect(item)
  }
  const observer = new ResizeObserver(resize)
  for (const element of scene.parentElement.querySelectorAll('#scene, #lection, #topline, #inscription, header, footer')) observer.observe(element)
  new MutationObserver(resize).observe(scene.parentElement, { attributes: true, attributeFilter: ['class'] })
  reduced.addEventListener('change', wake)
  document.addEventListener('visibilitychange', () => {
    last = 0
    wake()
  })
  return (next, connected, sphere) => {
    lead = sphere
    state = next
    online = connected
    if (seats.length !== state.agents.length) {
      const ids = new Set(state.agents.map(a => a.id))
      for (const id of voices.keys()) if (!ids.has(id)) voices.delete(id)
      resize()
    }
    state.agents.forEach(listen)
    if (frame) candles = candlesticks(state.quota.windows, frame)
    wake()
  }
}
