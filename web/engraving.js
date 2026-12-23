// AI-Model: gpt-6.3-astra
// The nave is an engraving in a fixed 1000-unit vertical space. Only the
// congregation, sparks and filaments need repainting between resizes.
export const tau = Math.PI * 2
export const { sin, cos } = Math
export function sequence(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

export function pen(c) {
  function path(points, ink, width, fill) {
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    paint(ink, width, fill)
  }
  function paint(ink, width, fill) {
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (ink) {
      c.lineWidth = width
      c.strokeStyle = ink
      c.stroke()
    }
  }
  function circle(x, y, radius, ink, width = 1, fill) {
    c.beginPath()
    c.arc(x, y, radius, 0, tau)
    paint(ink, width, fill)
  }
  function shape(d, fill, ink, width = 1) {
    const p = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (ink) {
      c.strokeStyle = ink
      c.lineWidth = width
      c.stroke(p)
    }
  }
  function box(x, y, w, h, fill) {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  function gradient(g, stops) {
    stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(...s) : g.addColorStop(i / (stops.length - 1), s)))
    return g
  }
  function wash(x1, y1, x2, y2, ...stops) {
    return gradient(c.createLinearGradient(x1, y1, x2, y2), stops)
  }
  function light(x, y, r, ...stops) {
    return gradient(c.createRadialGradient(x, y, 0, x, y, r), stops)
  }
  function glow(x, y, r, color) {
    box(x - r, y - r, r * 2, r * 2, light(x, y, r, color, color.slice(0, 7) + "00"))
  }
  function both(draw) {
    for (const sign of [-1, 1]) {
      c.save()
      c.scale(sign, 1)
      draw(sign)
      c.restore()
    }
  }
  return { path, circle, shape, box, wash, light, glow, both }
}

// A seal for each life sphere. Also used in the index of spheres.
export const seals = {
  caller: "M-7 5Q-5 3-5-2Q-5-8 0-8Q5-8 5-2Q5 3 7 5ZM-2 8H2M0-8V-10",
  health: "M-2-9H2V-2H9V2H2V9H-2V2H-9V-2H-2Z",
  sleep: "M3-9A9 9 0 1 0 9 5A9 9 0 0 1 3-9Z M5-4V1 M2.5-1.5H7.5",
  mind: "M0 9Q-10-1 0-9Q10-1 0 9ZM0 9Q-10 8-10-3L-5 0M0 9Q10 8 10-3L5 0",
  family: "M-9 6V0Q-9-6-3-6 M9 6V0Q9-6 3-6 M0 9V-3 M0-9L3-6 0-3-3-6Z M-5 6H5",
  friendship: "M0 4A6 6 0 1 1 0-4A6 6 0 1 1 0 4ZM0 4Q-4 0 0-4Q4 0 0 4Z",
  love: "M0 8C-19-5-5-12 0-5C5-12 19-5 0 8Z",
  study: "M0 7Q-4 4-9 5V-7Q-4-8 0-5Q4-8 9-7V5Q4 4 0 7V-5",
  future: "M0-10L2-2 10 0 2 2 0 10-2 2-10 0-2-2Z",
  craft: "M-8 8L6-6M2-9L9-2 M5 8L8 5-4-7-9-9-7-4Z",
  creation: "M0-9V9 M-9 0H9 M-6-6L6 6 M-6 6L6-6 M0-6L6 0 0 6-6 0Z",
  money: "M0-9A9 9 0 1 1-.01-9 M-4 0L0-5 4 0 0 5Z",
  home: "M-10 0L0-9 10 0 M-7-2V7H7V-2 M-2 7V1H2V7",
  time: "M-6-9H6Q6-3 0 0Q-6 3-6 9H6Q6 3 0 0Q-6-3-6-9ZM-4 6H4",
  safety: "M0-9Q5-6 8-6Q8 5 0 9Q-8 5-8-6Q-5-6 0-9ZM0-6V5",
  joy: "M-10 4H10M-6 4A6 6 0 0 1 6 4M0-5V-9M-6-3L-9-6M6-3L9-6M-6 8H6",
  meaning: "M-10 0Q0-12 10 0Q0 12-10 0ZM0-3A3 3 0 1 1-.01-3 M0-8V-10M0 8V10",
}

export function engrave(c, half, center, scale) {
  const { path, circle, box, wash, light, glow, both, shape } = pen(c)
  const random = sequence(7501)
  const ink = "#100d10",
    gold = "#ffc568"
  const span = Math.min(half, 910)
  box(-half, 0, half * 2, 1000, wash(0, 0, 0, 700, "#08080b", "#23151a", "#7c3320", "#ed8435", "#160d0e"))
  box(-half, 0, half * 2, 690, light(0, 410, 630, "#fff2ab", "#ffb64a", "#b8451450", "#320f0700"))
  // Torn clouds in the vault, in fine layers rather than a flat gradient.
  for (let i = 0; i < 3600; i++) {
    const x = (random() - 0.5) * 1340,
      y = random() * 555,
      size = random() * 140 + 8
    c.save()
    c.translate(x, y)
    c.scale(1, random() * 0.3 + 0.04)
    glow(0, 0, size, random() > 0.58 ? "#ffc35f14" : "#1d10181c")
    c.restore()
  }
  for (let i = 0; i < 1800; i++) {
    const x = (random() - 0.5) * 1550,
      y = random() * 540
    circle(x, y, random() ** 4 * 1.35 + 0.22, null, 0, "#ffcd857a")
  }

  function spire(x, floor, h, w, color, lit) {
    const top = floor - h
    path(
      [
        x - w,
        floor,
        x - w,
        top + h * 0.52,
        x - w * 0.58,
        top + h * 0.41,
        x,
        top,
        x + w * 0.52,
        top + h * 0.41,
        x + w,
        top + h * 0.5,
        x + w,
        floor,
      ],
      null,
      0,
      color
    )
    path([x - w, floor, x - w, top + h * 0.52, x - w * 0.58, top + h * 0.41, x, top - h * 0.08], lit, 0.9)
    for (let j = 0; j < 4; j++) {
      const y = top + h * (0.46 + j * 0.15)
      box(x - w - 1, y, w * 2 + 2, 1.6, color)
      box(x - w - 1, y, w * 0.84, 0.7, lit)
      if (random() > 0.25) box(x - w * 0.68, y + 2, Math.max(0.6, w * 0.24), h * 0.062, lit)
    }
    if (w > 6) {
      box(x - 1, top - 7, 2, 9, color)
      box(x - 4, top - 2, 8, 1, color)
      for (let j = 0; j < 5; j++) box(x - w * (j * 0.11), top + h * (0.09 + j * 0.065), w * j * 0.22, 1, lit)
    }
  }
  // The distant city on both sides of the sanctuary.
  both(() => {
    for (let layer = 0; layer < 4; layer++) {
      const color = ["#bb562e", "#8c3826", "#58231c", "#2b1717"][layer]
      for (let x = 18 + layer * 39; x < half; x += random() * 11 + 3) {
        const h = (48 + Math.pow(random(), 3) * (62 + Math.min(240, x * 0.54))) * (1 - layer * 0.09)
        spire(x, 540 + layer * 20, h, random() * 8 + 2, color, "#ffc55e75")
      }
    }
    for (let i = 0; i < 2; i++) {
      const x = (285 + i * 117) * scale
      spire(x, 568, 278 + i * 76, 14, "#341619", "#ffa343")
      for (let j = 0; j < 5; j++) spire(x + (j - 2) * 12, 570, 125 + random() * 106, 5 + random() * 4, "#301519", "#ffb24a")
    }
  })
  box(-half, 300, half * 2, 320, wash(0, 300, 0, 620, "#e5852100", "#ff7c1530", "#140d11"))
  glow(0, 513, 226, "#fff9ba")
  // Pierced lancets, clustered piers and diminishing ribs of the nave.
  function lancet(x, y, w, h) {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    shape("M-1 1V.19 Q-1 .1 0 0 Q1 .1 1 .19V1Z", wash(0, 0, 0, 1, "#50201a", "#fe8f26", "#80311a", "#160e11"))
    shape("M-.8 1V.2Q-.8 .1 0 .04Q.8 .1 .8 .2V1H.6V.24Q.6 .2 .09 .16V1H-.08V.16Q-.6 .2-.6 .24V1Z", ink)
    c.restore()
    circle(x, y + h * 0.105, w * 0.54, "#361617", 1.75)
    for (let j = 1; j < 10; j++) box(x - w, y + j * h * 0.096, w * 2, 1.5, ink)
  }
  both(() => {
    const side = Math.max(200, span * 0.68)
    for (let i = 0; i < 3; i++) {
      const x = side + i * 137,
        y = 208 - i * 115,
        w = 85 + i * 30
      c.save()
      c.translate(x, y)
      const distance = x * 0.66
      for (let j = 10; j >= 0; j--) {
        const inset = j * 4.2
        c.beginPath()
        c.moveTo(-distance - inset, -320 - inset)
        c.quadraticCurveTo(-inset, -214, -inset, 85)
        c.lineTo(-inset, 600)
        c.lineTo(w + 111, 600)
        c.lineTo(w + 111, -500)
        c.lineTo(-distance - inset, -500)
        c.fillStyle = j % 2 ? "#120e11" : "#251519"
        c.fill()
        c.lineWidth = j % 3 === 0 ? 2 : 0.7
        c.strokeStyle = j === 10 ? "#db8538" : "#75351f"
        c.stroke()
      }
      for (let j = 0; j < 23; j++) {
        const a = j * 0.036,
          u = -distance * a * a,
          v = 85 * (1 - a) ** 2 - 428 * a * (1 - a) - 320 * a * a
        path([u - 45, v - 18, u, v], "#0d0a0d", 1.3)
      }
      box(-46, 65, 68, 620, wash(-46, 0, 22, 0, "#371b18", "#0c0b0e", "#311818", "#09090c"))
      for (let j = 0; j < 10; j++) {
        const u = -46 + j * 6
        box(u, 68, random() * 2 + 0.5, 650, wash(0, 0, 0, 485, "#4a2017", "#bd622a", "#2a1412"))
        box(u + 2, 68, 2, 620, ink)
      }
      for (const k of [50, 55, 63, 66, 75, 80, 318, 323, 327, 349, 364, 367]) {
        box(-54, k, 82, 5, "#100d10")
        box(-54, k, 82, 0.9, "#884225")
      }
      for (let j = 0; j < 4; j++) lancet(29 + j * 23, -32 + Math.abs(j - 1.5) * 20, 9, 395)
      spire(-50, 434, 322, 12, "#140e10", "#cb6229")
      c.restore()
    }
    // A pair of suspended, split crimson standards with embroidered suns.
    if (span > 430) {
      c.save()
      c.translate(span * 0.84, 0)
      c.scale(Math.min(1, span / 720), 1)
      const y = 446
      path(
        [-47, 0, 47, 0, 47, y, 29, y - 49, 0, y + 21, -29, y - 49, -47, y, -47, 0],
        "#bd6930",
        1.2,
        wash(-47, 0, 47, 0, "#4b0f0c", "#8b1910", "#590e0b", "#9a2413", "#63110c", "#350d0d")
      )
      for (let i = -42; i <= 42; i += 2) box(i, 0, 0.8, y - 46, random() > 0.55 ? "#ff833515" : "#14060834")
      path([-40, 0, -40, 375, -30, 344, 0, 423, 30, 344, 40, 375, 40, 0], "#dc8839", 1.25)
      box(-0.65, 0, 1.3, 368, "#ec973ba1")
      c.translate(0, 228)
      for (let i = 0; i < 24; i++) {
        c.rotate(tau / 24)
        path([0, 17, 0, i % 2 ? 26 : 37], "#f5ae52", 1)
      }
      circle(0, 0, 17, "#eb9e44", 2, "#851710")
      circle(0, 0, 12, "#eb9e44", 1)
      path([0, -11, 5, 0, 0, 11, -5, 0], null, 0, "#ffb747")
      c.restore()
    }
    for (let j = 0; j < 9; j++) {
      const x = side - 115 + j * 75,
        h = 118 + random() * 130
      spire(x, 644, h, 18, "#140e11", "#c5632d")
      for (let k = 0; k < 10; k++) spire(x - 38 + random() * 76, 642, random() * h * 0.87, 5, "#150e10", "#c45a25")
    }
    // Gilded chains and hanging lamps.
    for (let j = 0; j < 6; j++) {
      const x = side - 80 - j * 29,
        y = 329 - j * 47 + (j % 2) * 60
      if (x < 202 * scale) continue
      path([x, 0, x, y], "#190e0d", 1.2)
      for (let k = 0; k < y; k += 7) box(x - 0.85, k, 1.7, 2.7, "#bd7238")
      path([x, y - 26, x + 6, y, x, y + 17, x - 6, y, x, y - 26], "#9b4b23", 1, ink)
      glow(x, y, 29, "#ff6906a8")
      circle(x, y, 3, null, 0, "#ffdd7f")
    }
  })

  // The occluded sun. All positions on the instrument use its local scale.
  c.save()
  c.translate(0, center)
  c.scale(scale, scale)
  glow(0, 0, 381, "#ff8b00b5")
  for (let i = 0; i < 1550; i++) {
    const a = random() * tau,
      r = 148 + random() ** 4 * 360
    path([cos(a) * 104, sin(a) * 104, cos(a) * r, sin(a) * r], i % 4 ? "#ffda612d" : "#ffbf3644", random() * 2.7)
  }
  circle(0, 0, 236, null, 0, light(0, 0, 236, "#fff6ad", [0.52, "#fff9b8"], [0.655, "#ffbb2c87"], "#ffab2300"))
  for (let i = 0; i < 256; i++) {
    c.rotate(tau / 256)
    const major = i % 16 === 0,
      len = major ? 299 : i % 4 === 0 ? 232 : 191 + random() * 13
    path([-1, 142, 0, len, 1, 142], null, 0, major ? "#ffffc0" : "#ffea91c9")
    if (major) {
      path([0, 187, 5, 231, 0, 274, -5, 231, 0, 187], "#fff5a7", 1.2, "#ae4819ae")
      circle(0, 231, 2.4, null, 0, "#fff5a7")
    }
  }
  for (const r of [163, 168, 181, 185, 202, 211, 216, 240]) circle(0, 0, r, "#ffdf83c9", r === 211 ? 1.6 : 0.78)
  for (let i = 0; i < 16; i++) {
    c.rotate(tau / 16)
    path([0, 216, 153, 153, 0, -216, -153, 153, 0, 216], "#fff2ab85", 0.75)
  }
  circle(0, 0, 152, "#fff8b5", 4, "#dc6120")
  circle(0, 0, 148, "#fffac1", 2, "#1b0e10")
  circle(0, 0, 143, "#ea8335", 1.4, light(0, -5, 149, "#7a2916", "#451815", "#200f10", "#120c10"))
  for (let i = 0; i < 430; i++) {
    c.rotate(tau / 430)
    const h = random() ** 2 * 46 + 72
    path([0, h, 0, 134], i % 5 ? "#b5532377" : "#e27929aa", random() + 0.24)
    if (i % 2 === 0) circle(0, 139, 0.9, null, 0, "#ffbf52")
  }
  for (const r of [51, 61, 88, 120, 133, 136]) circle(0, 0, r, "#e8843290", 0.75)
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8)
    path([0, 129, 8, 75, 0, 38, -8, 75, 0, 129], "#ffc15d", 1, "#652013")
    path([0, 119, 2, 77, 0, 53, -2, 77], null, 0, "#ffc75b")
    circle(0, 95, 3, "#ffcc56", 1, ink)
  }
  // The eye is engraved twice: the lower lines are reflections of the lids.
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(1, sign)
    for (let i = 0; i < 6; i++) {
      const y = 54 + i * 5
      shape(`M-109 0 Q-87 0 -61 ${y * 0.54} Q0 ${y * 1.54} 61 ${y * 0.54} Q87 0 109 0`, null, i % 2 ? "#6d2813" : "#ed8c34", 2)
    }
    c.restore()
  }
  shape("M-112 0C-78-4-32-56 0-52C39-51 74-7 112 0C76 4 39 51 0 52C-38 51-72 7-112 0Z", ink, "#ffc754", 2)
  shape("M-94 0Q-47-8 0-44Q47-8 94 0Q51 12 0 44Q-51 12-94 0Z", "#ffce62")
  circle(0, 0, 45, "#140c0d", 5, "#ffbf41")
  for (let i = 0; i < 144; i++) {
    c.rotate(tau / 144)
    path([0, 21, 0, 27 + random() * 14], "#9e3f1c", 1.2)
  }
  circle(0, 0, 26, "#fff397", 2, ink)
  circle(0, 0, 21, "#c67423", 1)
  path([0, -18, 4, 0, 0, 18, -4, 0], null, 0, "#ffef9a")
  glow(0, 0, 49, "#ffbf3140")
  c.restore()

  // The flight of steps has a narrow metallic inlay reflecting the altar.
  const altar = 540
  box(-half, altar, half * 2, 450, "#100c0f")
  for (let i = 0; i < 34; i++) {
    const y = altar + i * 2 + i * i * 0.29,
      h = 2 + i * 0.58,
      w = 48 + (y - altar) * 0.46
    box(-half, y, half * 2, h, wash(0, y, 0, y + h, "#5f2a1b", "#140e11", "#241412"))
    box(-half, y, half * 2, 0.92, "#99532b")
    box(-w, y, 2 * w, h, "#731f11")
    box(-w, y, 2 * w, h * 0.36, wash(-w, 0, w, 0, "#ffc655", "#b44410", "#ffbf45", "#ad370c", "#ffdb75"))
    for (let j = 0; j < 70; j++) box((random() - 0.5) * 2 * w, y, random() * 6, h, random() > 0.45 ? "#170e0e55" : "#f88d2114")
    both(() => {
      box(w - 6, y, 2, h, "#d0873c")
      box(w, y, 1.5, h, "#ffc553")
      box(w + 4, y, 2, h, "#d18b44")
      for (let j = 0; j < 13; j++) box((w + 8) * (1.44 + j * 0.72), y, 1 + i * 0.05, h, ink)
    })
  }
  both(() => {
    for (let j = 0; j < 145; j++) {
      const x = 50 + random() * half,
        y = 545 + random() * 59,
        h = random() ** 3 * 22 + 3
      box(x, y - h, 2, h, "#ab5526")
      glow(x, y - h, 10, "#ff720a9c")
      box(x, y - h - 2, 1.6, 4, "#ffe987")
    }
  })
  const start = center + 151 * scale
  box(-40, start, 80, altar - start, wash(-40, 0, 40, 0, "#ffad1600", "#ffde6033", "#fffccb", "#ffdb6144", "#ffad1600"))
  for (let j = 0; j < 80; j++) {
    const x = (random() - 0.5) * 53
    box(x, start + random() * 42, random() * 1.3, altar - start - 42, "#ffffb65a")
  }
  glow(0, altar - 16, 57, "#fffc95")
  box(-42, altar - 10, 84, 10, "#361813")
  box(-47, altar - 12, 94, 3, "#fff293")
  box(-33, altar - 8, 66, 1, "#ffda60")
  box(
    -half,
    0,
    half * 2,
    1000,
    wash(0, 0, 0, 1000, "#08080bed", [0.18, "#08080b00"], [0.65, "#08080b00"], [0.84, "#0a090ce0"], "#0a090c")
  )
  box(-half, 0, half * 2, 1000, wash(-half, 0, half, 0, "#08080b96", [0.29, "#08080b00"], [0.71, "#08080b00"], "#08080b96"))
}
