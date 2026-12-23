// AI-Model: gpt-6.3-astra
import { engrave, seals, sequence, tau, sin, cos, pen } from "./engraving.js"

// A rear three-quarter view. Render each woodcut only once per pose and voice.
const sprites = new Map()
function supplicant(voice, pose) {
  const key = `${voice}/${pose}`
  if (sprites.has(key)) return sprites.get(key)
  const image = document.createElement("canvas")
  image.width = image.height = 288
  const c = image.getContext("2d")
  c.scale(2, 2)
  c.translate(72, 137)
  const { circle, shape, path, wash, both, glow } = pen(c)
  const index = ["plea", "thanks", "lament", "vow", "whisper", "litany"].indexOf(voice)
  const height = [2, -3, 7, 0, 5, 1][index] || 0
  const dark = "#140d0f",
    bright = pose > 0 ? "#fff39b" : "#f9ac51"
  const cloth = pose > 0 ? "#aa4815" : index % 3 === 0 ? "#6e2415" : "#57301d"
  const rise = pose * 6 - height
  const random = sequence(735 + index)
  c.save()
  c.scale(1, 0.24)
  circle(0, -12, 50, null, 0, "#10090cba")
  c.restore()
  c.translate(0, -rise)
  c.scale(1, 1 - rise / 100)
  if (pose) glow(-6, -78, 64, "#ff9008cb")
  circle(-5, -78, 24, bright, pose ? 2 : 1)
  circle(-5, -78, 21, "#f8a33d", 0.6)
  for (let i = 0; i < 28; i++) {
    const a = (i * tau) / 28
    path([-5 + cos(a) * 24, -78 + sin(a) * 24, -5 + cos(a) * 27, -78 + sin(a) * 27], bright, 0.7)
  }
  // The hands open while thinking, and extend above the shoulders on the first word.
  if (pose)
    both(() => {
      c.save()
      c.translate(22, -50)
      c.rotate(pose === 1 ? 0.68 : 0.15)
      shape("M-8 4L10-10 24-50 34-45Q29 13 21 22L2 32Z", dark, bright, 1.6)
      path([13, 6, 25, -45, 28, -45, 21, -6], null, 0, cloth)
      path([19, -39, 34, -34, 34, -38, 20, -44], null, 0, bright)
      shape("M24-48L21-61Q22-64 25-57L28-70L30-69L30-61L34-71L36-70L34-58L38-66Q40-66 38-56L32-46Z", "#ef9c44", bright, 1)
      c.restore()
    })
  shape(
    "M-9-70Q-35-68-31-40L-35-18L-43-6Q-35 1-4-1Q40 4 45-6Q32-11 32-38Q35-63 12-67Z",
    wash(-36, 0, 36, 0, bright, cloth, dark, "#201212", dark, cloth),
    dark,
    2
  )
  for (let i = 0; i < 25; i++) {
    const x = (random() - 0.5) * 76,
      y = -3 - random() * 14
    path([x * 0.34, -60, x * 0.7, -37, x, y, x * 0.8, y - 1, x * 0.57, -33], null, 0, i % 2 ? "#070608a8" : cloth + "a0")
  }
  shape(
    "M-29-52Q-17-69 1-63Q26-61 31-45L37-12Q15-29 0-32Q-21-31-35-17Z",
    wash(-32, 0, 32, 0, bright, cloth, "#311714", dark, "#542314"),
    "#bc6c2b",
    0.9
  )
  for (let i = 0; i < 12; i++) {
    const x = (i - 6) * 5.7
    path([x * 0.44, -60, x * 0.87, -41, x, -33 + Math.abs(x) * 0.48], i % 3 ? dark : "#cf7235", 1.1)
  }
  path([-2, -50, 11, -53, 15, -5, 8, -9, 1, -4, -2, -50], "#d48132", 0.9, pose ? "#ffad28" : "#8b1d0b")
  path([5, -48, 7, -13, 7, -27, 2, -32, 6, -39, 11, -33, 7, -27], bright, 1.1)
  shape(
    "M-19-71Q-18-94-7-97Q10-96 13-77L20-61L2-45L-23-62Z",
    wash(-20, -80, 13, -72, bright, "#b2511d", cloth, "#231313", dark),
    "#140c0d",
    1.4
  )
  shape("M-21-63Q-18-93-7-97Q2-96 6-89M-18-64L0-48L16-60", null, bright, 1.35)
  shape("M-11-90Q-14-68-19-64L-7-60L-3-54L9-62L0-62L-6-71Z", "#230e0ec7")
  shape("M-31-32Q-36-63-20-62M-14-62L-4-57L6-63M15-81L18-68L28-58", null, bright, 1.2)
  sprites.set(key, image)
  return image
}

// Rows get larger towards the viewer. Leave the central processional aisle open.
export function seats(count, half) {
  if (!count) return []
  const edge = Math.min(half * 0.96, 820, 220 + count * 35)
  const rows = Math.min(Math.ceil(count / 2), Math.max(1, Math.round(Math.sqrt((count * 180) / edge))))
  const places = []
  for (let row = 0; row < rows; row++) {
    const t = (row + 1) / rows,
      far = (rows - row - 1) / rows
    const y = 577 + 201 * t ** 1.62,
      outer = edge * (0.76 + 0.24 * t),
      aisle = Math.min(edge * 0.26, 37 + 87 * t * t)
    // Keep the two banks symmetric, leaving any unpaired figure in front.
    const n = (far === 0 ? count : 2 * Math.round((count * (1 - far ** 1.33)) / 2)) - places.length
    const pitch = (outer - aisle) / Math.ceil(n / 2)
    const size = Math.min(55 + 103 * t * t, pitch * 1.54, (y - 498) * 0.92)
    for (let j = 0; j < n; j++) {
      const sign = (j + row) % 2 ? 1 : -1
      const x = j === n - 1 && n % 2 ? 0 : sign * (aisle + pitch * (Math.floor(j / 2) + 0.49))
      places.push({ x, y, size, sign })
    }
  }
  return places
}

export function vigil(scene, inspect, describe) {
  const bg = scene.querySelector("#nave"),
    live = scene.querySelector("#choir")
  const c = live.getContext("2d"),
    { path, circle, glow } = pen(c)
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  let state,
    half,
    center,
    scale,
    places = [],
    rings = [],
    hover,
    online = false,
    last = 0,
    frame = 0,
    dirty = true
  const random = sequence(29)
  const motes = Array.from({ length: 230 }, () => [random(), random(), random(), random()])
  function resize() {
    const w = scene.clientWidth,
      h = scene.clientHeight
    if (!w || !h) return
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(4300000 / (w * h)))
    half = (500 * w) / h
    scale = Math.min(1, half / 244)
    center = w <= 740 || half < 360 ? 318 : 292
    for (const canvas of [bg, live]) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      const s = canvas.height / 1000
      canvas.getContext("2d").setTransform(s, 0, 0, s, canvas.width / 2, 0)
    }
    engrave(bg.getContext("2d"), half, center, scale)
    places = seats(state?.agents.length ?? 0, half)
    // A tiny tile of print grain sits over the light and the figures alike.
    const grain = scene.querySelector("#grain"),
      g = grain.getContext("2d")
    const pixels = g.createImageData(grain.width, grain.height)
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data.fill(random() > 0.5 ? 255 : 0, i, i + 3)
      pixels.data[i + 3] = Math.floor(random() * 38)
    }
    g.putImageData(pixels, 0, 0)
    scene.style.backgroundImage = `url(${grain.toDataURL()})`
    invalidate()
  }
  function invalidate() {
    dirty = true
    if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
  }
  function paint(ms) {
    frame = 0
    if (document.hidden || !half) return
    if (!reduced.matches) frame = requestAnimationFrame(paint)
    if (!dirty && ms - last < 39) return
    dirty = false
    last = ms
    const t = reduced.matches ? 0 : ms * 0.001,
      now = Date.now()
    c.clearRect(-half - 2, 0, half * 2 + 4, 1001)
    for (const [u, v, r, k] of motes) {
      const x = (u - 0.5) * Math.min(half * 2, 1500) + 12 * sin(t * k + v * 27),
        y = 750 - ((v * 750 + t * (8 + 14 * r)) % 750)
      c.globalAlpha = 0.48 + 0.42 * sin(t * 1.8 + k * 100)
      circle(x, y, 0.36 + 1.48 * r * r, null, 0, "#ffdc76")
    }
    c.globalAlpha = 1
    if (!state) return
    const active = new Set()
    state.agents.forEach((agent, i) => {
      if (agent.phase !== "waiting" && online) {
        active.add(agent.sphere)
      }
      const place = places[i]
      place.id = agent.id
    })
    rings = state.spheres.map((sphere, i) => {
      const a = ((i + 0.5) * tau) / state.spheres.length - Math.PI / 2
      const x = cos(a) * 211 * scale,
        y = center + sin(a) * 211 * scale
      const bright = active.has(sphere.id) || hover?.sphere === sphere.id
      c.save()
      c.translate(x, y)
      c.scale(scale, scale)
      if (bright) glow(0, 0, 42, "#ffffac")
      circle(0, 0, 16, bright ? "#fffcd5" : "#ffce6e", bright ? 3 : 1.6, bright ? "#fff191" : "#291110")
      circle(0, 0, 13.4, "#b15b20", 0.8)
      c.strokeStyle = bright ? "#40170e" : sphere.enabled ? "#ffd986" : "#886143"
      c.lineWidth = 1.55
      c.stroke(new Path2D(seals[sphere.id]))
      c.restore()
      return { x, y, sphere: sphere.id }
    })
    glow(0, center, 36 + 9 * sin(t * 0.8), "#ffe33836")
    for (const [i, a] of state.agents.entries()) {
      const { x, y, size } = places[i],
        head = y - size * 0.85
      const on = online && a.phase !== "waiting"
      const age = now - (a.lastPrayer?.at || 0)
      const tail = !reduced.matches && age < 3500 && !on
      const next = online && a.nextPrayerAt ? Math.max(0, 1 - (a.nextPrayerAt - now) / 4500) : 0
      if (next > 0 || on || tail || hover?.id === a.id) {
        const alpha = on || hover?.id === a.id ? 1 : tail ? 1 - age / 3500 : Math.min(1, next) * 0.6
        c.globalAlpha = alpha
        glow(x, head, size * 0.82, "#ffab24ed")
        if (on || tail) {
          const ring = rings.find((r) => r.sphere === (on ? a.sphere : a.lastPrayer.sphere))
          if (ring) {
            const dx = ring.x - x,
              dy = ring.y - head
            const bend = x * 0.17,
              cy = (head + ring.y) / 2 - 70
            c.beginPath()
            c.moveTo(x, head)
            c.quadraticCurveTo(x + bend, cy, ring.x, ring.y)
            c.strokeStyle = "#ffae2370"
            c.lineWidth = 3.8
            c.stroke()
            c.strokeStyle = "#fffcab"
            c.lineWidth = 1.2
            c.stroke()
            for (let j = 0; j < 4; j++) {
              const u = (t * 0.52 + j * 0.25 + i * 0.1) % 1,
                v = 2 * u * (1 - u)
              const px = x + dx * u * u + bend * v,
                py = head + dy * u * u + (cy - head) * v
              glow(px, py, 12, "#ffda35")
              circle(px, py, 2, null, 0, "#fffce8")
            }
          }
        }
        c.globalAlpha = 1
      }
    }
    for (const [i, a] of state.agents.entries()) {
      const { x, y, size, sign } = places[i]
      const on = online && a.phase !== "waiting"
      const pose = on ? (a.phase === "thinking" ? 1 : 2) : 0
      // A slight bow after the prayer; the feet stay planted on the step.
      const since = (now - (a.lastPrayer?.at || 0)) / 1000
      const bow = !on && since > 0 && since < 3 ? 0.14 * sin((since * Math.PI) / 3) : 0
      const breath = 1 + (reduced.matches ? 0 : 0.018 * sin(t * 1.2 + a.id * 6.8) - bow)
      const s = size / 100
      c.save()
      c.translate(x, y)
      c.scale(sign * s, s * breath)
      c.drawImage(supplicant(a.voice, pose), -72, -137, 144, 144)
      if (on || hover?.id === a.id) {
        const h = on ? -108 : -98
        circle(-5, h - 13, 4, "#fffca9", 2, "#ffb51b")
        path([-5, h - 30, -5, h, -5, h - 13, -17, h - 13, 7, h - 13], "#fffed2", 1.5)
      }
      c.restore()
    }
  }
  function hit(event) {
    const rect = live.getBoundingClientRect(),
      s = 1000 / rect.height
    const x = (event.clientX - rect.left) * s - half,
      y = (event.clientY - rect.top) * s
    const seal = rings.find((r) => Math.hypot(r.x - x, r.y - y) < 20 * scale)
    if (seal) return seal
    return places.findLast((a) => Math.abs(x - a.x) < a.size * 0.39 && y < a.y && y > a.y - a.size)
  }
  function over(target) {
    hover = target
    live.style.cursor = hover ? "pointer" : ""
    describe(hover, half)
    invalidate()
  }
  live.onpointermove = (e) => {
    if (e.pointerType === "mouse") over(hit(e))
  }
  live.onpointerleave = () => over(null)
  live.onclick = (e) => {
    const item = hit(e)
    over(null)
    if (item) inspect(item)
  }
  new ResizeObserver(resize).observe(scene)
  reduced.addEventListener("change", invalidate)
  document.addEventListener("visibilitychange", invalidate)
  return (data, connected) => {
    state = data
    online = connected
    if (half && places.length !== data.agents.length) {
      places = seats(data.agents.length, half)
      over(null)
    }
    if (!frame || reduced.matches) invalidate()
  }
}
