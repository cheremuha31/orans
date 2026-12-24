// AI-Model: gpt-6.3-astra
// The painted leaf behind the choir. The city and the leadwork are drawn only when the page changes size.
const { PI, sin, cos, floor, min, max } = Math
const tau = 2 * PI

export function sequence(seed) {
  let n = seed
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function line(c, x, y, a, b, ink, width = 1) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a, b)
  c.lineWidth = width
  c.strokeStyle = ink
  c.stroke()
}

export function disc(c, x, y, r, ink, width = 0) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  if (width) {
    c.lineWidth = width
    c.strokeStyle = ink
    c.stroke()
  } else {
    c.fillStyle = ink
    c.fill()
  }
}

export function light(c, x, y, r, color) {
  const glow = c.createRadialGradient(x, y, 0, x, y, r)
  glow.addColorStop(0, color)
  glow.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = glow
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}

export function star(c, x, y, r, ink) {
  c.fillStyle = ink
  c.beginPath()
  c.moveTo(x, y - r)
  c.lineTo(x + r * .12, y - r * .12)
  c.lineTo(x + r * .55, y)
  c.lineTo(x + r * .12, y + r * .12)
  c.lineTo(x, y + r)
  c.lineTo(x - r * .12, y + r * .12)
  c.lineTo(x - r * .55, y)
  c.lineTo(x - r * .12, y - r * .12)
  c.fill()
}

// A turbulent bank of luminous cloud, built up in thin washes of pigment.
function clouds(c, w, h, random) {
  const grid = Float32Array.from({ length: 65536 }, random)
  function noise(x, y) {
    const i = floor(x), j = floor(y)
    const k = (i + 256 * j) & 65535
    const a = x - i, b = y - j
    return (1 - b) * (grid[k] * (1 - a) + grid[(k + 1) & 65535] * a) + b * (grid[(k + 256) & 65535] * (1 - a) + grid[(k + 257) & 65535] * a)
  }
  const sheet = document.createElement('canvas')
  sheet.width = min(1100, Math.ceil(w))
  sheet.height = min(600, Math.ceil(h * .78))
  const ctx = sheet.getContext('2d')
  const image = ctx.createImageData(sheet.width, sheet.height)
  for (let y = 0, k = 0; y < sheet.height; y++) {
    const v = y / sheet.height
    for (let x = 0; x < sheet.width; x++, k += 4) {
      const u = (x / sheet.width - .5) * w / h
      const a = u * 5, b = v * 14 + u * u * 9 + noise(a, v * 3) * 2
      let n = 0
      for (let s = 1; s <= 32; s *= 2) n += (noise(a * s, b * s) - .5) / s ** .68
      const rim = max(0, .8 - Math.abs(n + .23) * 7)
      image.data[k] = 235
      image.data[k + 1] = v > .62 ? 176 : 223
      image.data[k + 2] = v > .62 ? 123 : 212
      image.data[k + 3] = (max(0, n + .11) * 102 + rim * 44) * v
    }
  }
  ctx.putImageData(image, 0, 0)
  c.drawImage(sheet, -w / 2, 0, w, h * .78)
}

function spire(c, x, bottom, height, w, ink, random) {
  const top = bottom - height, eave = top + height * (.24 + random() * .18)
  const side = x < 0 ? 1 : -1
  c.fillStyle = ink
  c.beginPath()
  c.moveTo(x - w, bottom)
  c.lineTo(x - w, eave)
  c.lineTo(x - w * .7, eave - w * .45)
  c.lineTo(x, top)
  c.lineTo(x + w * .7, eave - w * .45)
  c.lineTo(x + w, eave)
  c.lineTo(x + w, bottom)
  c.fill()
  line(c, x, top - height * .07, x, eave, ink, max(.6, w * .07))
  line(c, x + side * w * .84, eave, x, top, '#ffce8488', .8)
  c.fillStyle = '#fcd29923'
  c.fillRect(x + side * w * .51, eave, side * w * .47, bottom - eave)
  for (const s of [-1, 1]) {
    const f = x + w * s
    c.fillStyle = ink
    c.fillRect(f - .12 * w, eave - 1.4 * w, .24 * w, bottom - eave + w * 1.4)
    line(c, f, eave - w * 2.6, f, eave, ink, .9)
    disc(c, f, eave - w * 1.3, w * .21, ink)
  }
  for (let y = eave; y < bottom - w * 2; y += w * 3.3) {
    c.fillStyle = ink
    c.fillRect(x - w * 1.26, y, 2.52 * w, max(1, w * .18))
    line(c, x - w, y, x + w, y, '#ffdfa645', .65)
    for (let i = -1; i <= 1; i++) {
      const dx = x + i * w * .46
      line(c, dx, y + w * .6, dx, y + w * 2.15, random() < .28 ? '#ffcb78b0' : '#070e1a55', max(.6, w * .16))
    }
  }
}

function city(c, w, h, random) {
  for (const [layer, ink] of ['#86606877', '#473952aa', '#1c2439da', '#0c182b', '#080f1c'].entries()) {
    const base = h * (.625 + .045 * layer)
    const unit = h * (.004 + .0025 * layer)
    for (const s of [-1, 1]) {
      const start = (.055 + .077 * layer) * w
      for (let at = start; at < w * .56; at += unit * (.5 + random() * 3)) {
        const tall = h * ((at / w) ** 1.5 * (1 + random()) + .08 + random() * .14)
        spire(c, s * at, base, tall, unit * (.45 + random() * 1.1), ink, random)
      }
    }
    if (layer === 0 || layer === 2) {
      const y = base - h * .05, step = w * (.066 + .034 * layer)
      for (let i = -5; i < 5; i++) {
        const x = (i + .5) * step
        c.fillStyle = ink
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + step, y)
        c.lineTo(x + step, base + h * .17)
        c.bezierCurveTo(x + step * .91, y + step * .4, x + step * .89, y + step * .27, x + step * .5, y + step * .085)
        c.bezierCurveTo(x + step * .11, y + step * .27, x + step * .09, y + step * .4, x, base + h * .17)
        c.fill()
        line(c, x, y, x + step, y, '#ffe4aa9a', .8)
        line(c, x, y - step * .18, x, y + step, ink, step * .062)
      }
    }
    if (layer < 3) light(c, 0, base, h * .42, '#ffac586b')
  }
}

// Lead, enamel, gold leaf. Local coordinates: the outer band is a circle of radius 200.
function tracery(c, random) {
  c.save()
  for (let i = 0; i < 360; i++) {
    c.rotate(tau / 360)
    const long = i % 5 === 0
    line(c, 0, -188, 0, -(long ? 251 : 227) - random() ** 4 * 170, long ? '#ffce8577' : '#ffd79245', random() + .25)
  }
  for (const r of [260, 248, 225, 212, 205]) disc(c, 0, 0, r, '#ffdb9380', r === 225 ? 1.6 : .7)
  disc(c, 0, 0, 201, '#101626')
  for (let i = 0; i < 16; i++) {
    c.rotate(tau / 16)
    const glass = c.createLinearGradient(0, -194, 0, -43)
    glass.addColorStop(0, '#fbd787')
    glass.addColorStop(.28, i % 2 ? '#cd4628' : '#872933')
    glass.addColorStop(.6, '#44162a')
    glass.addColorStop(.82, '#db5b26')
    glass.addColorStop(1, '#ffeca6')
    for (const s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      c.beginPath()
      c.moveTo(0, -38)
      c.bezierCurveTo(5, -70, 57, -148, 0, -191)
      c.bezierCurveTo(26, -151, 1, -92, 0, -38)
      c.fillStyle = glass
      c.fill()
      c.strokeStyle = '#ffe0a4'
      c.lineWidth = 1.2
      c.stroke()
      c.beginPath()
      c.moveTo(0, -90)
      c.quadraticCurveTo(20, -137, 0, -165)
      c.stroke()
      c.restore()
    }
    disc(c, 0, -134, 9, '#ffc56a', 1)
    star(c, 0, -134, 12, '#fff6be')
    star(c, 0, -213, i % 4 === 0 ? 66 : i % 2 ? 18 : 32, '#ffdfa0')
    c.rotate(PI / 16)
    for (const [y, r] of [[-180, 14], [-153, 9], [-119, 4], [-107, 3], [-98, 2]]) {
      disc(c, 0, y, r, '#efaf60', 1.3)
      disc(c, 0, y, r * .69, '#297185')
    }
    line(c, 0, -203, 0, -235, '#fabe63', 1.3)
    disc(c, 0, -236, 3, '#ffe89b')
    c.rotate(-PI / 16)
  }
  for (const r of [201, 196, 69, 63, 56, 44]) disc(c, 0, 0, r, '#ffc872', r === 201 || r === 56 ? 3 : 1)
  for (let i = 0; i < 128; i++) {
    c.rotate(tau / 128)
    disc(c, 0, -208, i % 4 ? 1 : 2, '#ffdb84')
    line(c, 0, -58, 0, i % 4 ? -68 : -84, '#ffefae', 1.6)
  }
  disc(c, 0, 0, 54, '#090f1c')
  disc(c, 0, 0, 52, '#fff6af', 4)
  disc(c, 0, 0, 45, '#ffc366', .8)
  star(c, 0, 0, 43, '#ffcb66')
  c.rotate(PI / 2)
  star(c, 0, 0, 31, '#fff3bc')
  c.restore()
}

export function illuminate(c, frame, daylight) {
  const { w, h, cx, top, rose, width, height } = frame
  const random = sequence(143)
  c.fillStyle = '#07090c'
  c.fillRect(0, 0, width, height)
  c.save()
  c.translate(cx, top)
  const sky = c.createLinearGradient(0, -top, 0, .92 * h)
  for (const [stop, ink] of [[0, '#060d19'], [.22, daylight > .45 ? '#164356' : '#11263f'], [.44, daylight > .45 ? '#488b95' : '#28526a'], [.57, '#b57a6c'], [.665, '#ffce82'], [.78, '#8a4140'], [1, '#09111d']]) sky.addColorStop(stop, ink)
  c.fillStyle = sky
  c.fillRect(-cx, -top, width, height)
  clouds(c, w, h, random)
  for (let i = 0; i < 500; i++) {
    const x = (random() - .5) * w, y = random() * h * .65 - top * .5
    if (i % 27 === 0) star(c, x, y, random() * 5 + 2, '#ffedb4')
    else disc(c, x, y, .2 + random() * .85, '#ffe9c89a')
  }
  const { y, r } = rose
  light(c, 0, y, r * 1.9, '#ff9c39bb')
  for (let i = 0; i < 90; i++) {
    const a = random() * tau
    line(c, cos(a) * r, y + sin(a) * r, cos(a) * w, y + sin(a) * w, '#ffe6a309', random() * r * .15)
  }
  city(c, w, h, random)
  // The high arch runs off the edge of the page.
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, 1)
    for (let i = 0; i < 5; i++) {
      const x = w * (.454 + i * .014)
      c.beginPath()
      c.moveTo(x, h)
      c.lineTo(x, h * .47)
      c.quadraticCurveTo(x, -.03 * h, .08 * w, -.23 * h - i * .044 * h)
      c.strokeStyle = i % 2 ? '#ad783d' : '#09101d'
      c.lineWidth = i % 2 ? 1 : w * .027
      c.stroke()
    }
    c.restore()
  }
  const shade = c.createLinearGradient(-w / 2, 0, w / 2, 0)
  for (const [p, v] of [[0, '#07090c'], [.18, '#07090c00'], [.82, '#07090c00'], [1, '#07090c']]) shade.addColorStop(p, v)
  c.fillStyle = shade
  c.fillRect(-cx, -top, width, height)
  c.save()
  c.translate(0, y)
  c.scale(r / 200, r / 200)
  tracery(c, random)
  c.restore()
  const floor = c.createLinearGradient(0, .56 * h, 0, h)
  floor.addColorStop(0, '#10162300')
  floor.addColorStop(.35, '#241f30')
  floor.addColorStop(.82, '#0d1221')
  floor.addColorStop(1, '#07090c')
  c.fillStyle = floor
  c.fillRect(-cx, .56 * h, width, height)
  // Curved risers echo the two banks of singers and disappear in the haze behind them.
  for (let row = 0; row < 15; row++) {
    const d = (row / 14) ** 1.4
    const y = (.65 + .35 * d) * h
    c.strokeStyle = row % 3 ? '#99756647' : '#f2b65c73'
    c.lineWidth = .45 + d * .8
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(side * w * (.028 + d * .084), y)
      c.quadraticCurveTo(side * w * .34, y - .024 * h, side * w * .49, y - h * .115)
      c.stroke()
    }
  }
  for (let i = 0; i < 40; i++) {
    const d = ((i + 1) / 40) ** 2
    const y = h * (.615 + .375 * d)
    const x = (d * .092 + .018) * w
    line(c, -x, y, x, y, '#f6a36260', .5 + d)
    const shine = x * random() * .56
    line(c, -shine, y, shine, y, '#ffd68580', 1.3)
  }
  c.restore()
}
