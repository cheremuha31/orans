// AI-Model: gpt-6.3-astra
import { disc, light, line, star } from './rose.js'

const { sin, cos, PI, min, max, sqrt, ceil, floor } = Math

// Project the ranks directly into the unobscured part of the page. Each side gets the
// same number of places. An odd voice leads from the head of the aisle.
export function places(count, w, h) {
  if (!count) return []
  const pairCount = floor(count / 2)
  const rows = min(pairCount, max(1, Math.round(sqrt(pairCount * h / w * 1.02))))
  const span = min(w * .444, h * (.41 + .09 * sqrt(count)))
  const gap = min(span * .37, w * .067)
  const pitch = (span - gap) / max(1, ceil(pairCount / rows))
  const size = min(h * .441 / (1 + (rows - 1) * .54), pitch * 1.62)
  const seats = []
  let remaining = pairCount
  for (let row = 0; row < rows && remaining; row++) {
    const lanes = ceil(remaining / (rows - row))
    remaining -= lanes
    const depth = row / max(1, rows - 1)
    const step = min(pitch, size * .78) * (1 - depth * .09)
    const scale = size * (1 - depth * .19)
    const shift = row % 2 && lanes > 2 ? step * .24 : 0
    for (let i = 0; i < lanes; i++) {
      const near = min(w * .484 - scale * .38, gap * (1 - depth * .29) + shift + step * (i + .52))
      const foot = h * .973 - row * size * .54 - h * .094 * (near / span) ** 1.8
      for (const side of [-1, 1]) seats.push({ x: side * near, y: foot, height: scale, face: -side, depth })
    }
  }
  if (count % 2) {
    const height = count === 1 ? min(w * .6, h * .4) : min(gap * 1.95, size * .86)
    seats.push({ x: 0, y: pairCount ? h * .957 - (rows - 1) * size * .54 : h * .97, height, face: 1, depth: 0 })
  }
  return seats
}

// Coordinates below are in hundredths of the standing height, with the origin between the feet.
// Hands are also the source of the thread; use the exact same joint transform for both.
export function pose(seat, time, phase, bow, lift) {
  const breath = sin(time * 1.72 + phase)
  const knee = bow * 14 + breath * .8
  const lean = .055 + .66 * bow - .12 * lift + breath * .024
  const tilt = .05 + bow * .48 - lift * .27
  const wristX = 18 + lift * 12 - bow * 3
  const wristY = -24 - lift * 22 + bow * 3
  const wrist = .12 + lift * .32 - lean * .5
  const palmX = wristX + 11 * sin(wrist), palmY = wristY - 11 * cos(wrist)
  const handX = -3 + cos(lean) * palmX - sin(lean) * palmY
  const handY = -36 + knee + sin(lean) * palmX + cos(lean) * palmY
  return {
    knee, lean, tilt, wristX, wristY, wrist, lift, bow,
    wave: 2 * sin(phase + time * 2) + 1.3 * cos(phase * 3 + time * 1.2),
    x: seat.x + seat.face * handX * seat.height / 100,
    y: seat.y + handY * seat.height / 100,
  }
}

// Fixed cuts of cloth. The mantle, sleeve and train between joints are redrawn at every bow.
let cuts
function patterns() {
  return {
    hood: new Path2D('M-19 14 Q-15 -12 -6 -14 Q4 -19 13 -6 L16 -3 Q10 4 16 12 L19 18 Q6 10 -3 17 L-20 21 Q-13 11 -10 5Z'),
    shadow: new Path2D('M5 -7 Q13 -6 16 -3 Q12 3 15 11 L10 12 Q2 5 5 -7'),
    ridge: new Path2D('M-17 9 Q-12 -13 -4 -14 Q5 -16 15 -3 Q9 -7 4 -6 L-7 2 L0 -6 Q-10 -4 -17 9'),
    collar: new Path2D('M-19 10 Q-2 19 14 9 L19 19 L1 27 Q-12 22 -19 10'),
    fingers: new Path2D('M-3 0 L-4 -7 L-1 -15 L0 -14 L-1 -7 L2 -15 L3 -14 L2 -6 L5 -9 Q6 -7 3 -3 L2 0Z'),
  }
}
const robes = [
  ['#13162a', '#212e4a', '#425678', '#aa4430'],
  ['#0b1826', '#163341', '#31616b', '#b66e35'],
  ['#1d1224', '#432136', '#7d3441', '#df5a2a'],
  ['#101426', '#262a43', '#434865', '#814054'],
]
const gilt = ['#743217', '#d86724', '#ffb342', '#ffedb0']

// At a distance keep the moving silhouette, hood and hands. Thin seams would be subpixel.
function distant(c, p, dark, mid, edge, band) {
  const sx = -3 + sin(p.lean) * 31, sy = -36 + p.knee - cos(p.lean) * 31
  c.beginPath()
  c.moveTo(sx - 11, sy)
  c.lineTo(sx + 10, sy)
  c.lineTo(20, 0)
  c.lineTo(-28 + p.wave, 0)
  c.fillStyle = dark
  c.fill()
  c.beginPath()
  c.moveTo(sx - 11, sy)
  c.lineTo(sx + 4, sy)
  c.lineTo(-12 + p.wave, -5)
  c.lineTo(-24 + p.wave, -2)
  c.fillStyle = edge
  c.fill()
  c.translate(sx, sy)
  c.rotate(p.lean)
  line(c, -10, -4, 8, 9, band, 6)
  line(c, 7, 9, 17, 3, edge, 7)
  line(c, 16, 5, 19, -6, '#ffdda1', 5)
  c.translate(0, -16)
  c.rotate(p.tilt)
  c.fillStyle = mid
  c.fill(cuts.hood)
  c.fillStyle = '#070c15'
  c.fill(cuts.shadow)
  c.beginPath()
  c.moveTo(-14, -9)
  c.quadraticCurveTo(0, -25, 15, -3)
  c.lineTo(5, -6)
  c.strokeStyle = '#ffcb81'
  c.lineWidth = 2.2
  c.stroke()
}

export function drawVoice(c, seat, p, index, power, selected) {
  cuts ??= patterns()
  const { height, x, y, face } = seat
  const { knee, lean, tilt, wave, lift, wristX, wristY } = p
  const active = power > .46
  const detailed = height > 33 || selected || active
  const [dark, mid, edge, band] = active ? gilt : robes[(index * 13 + floor(index / 3) + floor(index / 7)) % 4]
  const rim = active ? '#fffbd5' : '#ffd48e'
  const hip = -36 + knee
  const shoulderX = -3 + sin(lean) * 31
  const shoulderY = hip - cos(lean) * 31
  const train = -29 + wave - knee * .33
  c.save()
  c.translate(x, y)
  c.scale(face * height / 100, height / 100)
  c.lineJoin = 'round'
  if (!detailed && !power) {
    distant(c, p, dark, mid, edge, band)
    c.restore()
    return
  }
  if (power || selected) light(c, 0, -46, 62, active ? '#ff9e37be' : '#ffb33c55')
  // Long shadow under the hem.
  c.fillStyle = '#0307119c'
  c.beginPath()
  c.ellipse(-4, 0, 28, 3.4, 0, 0, 2 * PI)
  c.fill()
  c.beginPath()
  c.moveTo(shoulderX, shoulderY - 5)
  c.bezierCurveTo(shoulderX - 23, shoulderY + 3, -15 + wave, hip, train, -2)
  c.quadraticCurveTo(-8, 5, 20 + knee * .62, -2)
  c.quadraticCurveTo(16 + knee * 1.4, -10, 9, hip)
  c.lineTo(shoulderX + 10, shoulderY + 5)
  c.fillStyle = dark
  c.fill()
  c.strokeStyle = '#060b18'
  c.lineWidth = 1.6
  c.stroke()
  c.beginPath()
  c.moveTo(shoulderX - 8, shoulderY + 1)
  c.quadraticCurveTo(-11, hip - 1, train + 5, -2)
  c.lineTo(-9 + wave, -6)
  c.quadraticCurveTo(-10, hip, shoulderX + 3, shoulderY)
  c.lineTo(9, hip)
  c.lineTo(18 + knee * .68, -4)
  c.lineTo(3, -6)
  c.fillStyle = mid
  c.fill()
  c.beginPath()
  c.moveTo(shoulderX - 10, shoulderY + 2)
  c.quadraticCurveTo(-11, hip - 7, train + 3, -7)
  c.quadraticCurveTo(-15, hip, shoulderX - 14, shoulderY + 5)
  c.fillStyle = edge
  c.fill()
  if (detailed) {
    c.beginPath()
    c.moveTo(shoulderX - 6, shoulderY + 3)
    c.quadraticCurveTo(-10, hip, -16 + wave, -2)
    c.lineTo(-10 + wave, -3)
    c.quadraticCurveTo(-8, hip, shoulderX + 2, shoulderY + 3)
    c.fillStyle = band
    c.fill()
    line(c, 9, hip, 19 + knee * .68, -4, rim, .7)
    line(c, -10 + wave, -4, shoulderX, shoulderY + 3, '#ffc57892', .67)
    line(c, 2, hip, 8 + wave, -9, edge, 1.7)
    line(c, -23 + wave, -4, -5, -3, '#ffcc765c', 1)
  }
  c.translate(-3, hip)
  c.rotate(lean)
  c.save()
  c.translate(0, -47)
  c.rotate(tilt)
  if (active || selected || (index % 5 === 0 && detailed)) {
    disc(c, 0, -3, 20, active || selected ? '#ffe389' : '#ffc26c88', 1.05)
    if (active || selected) {
      disc(c, 0, -3, 23, '#fff2b8', .55)
      star(c, 0, -25, 5, '#fff9ca')
    }
  }
  c.fillStyle = mid
  c.fill(cuts.hood)
  c.strokeStyle = '#080d18'
  c.lineWidth = 1.2
  c.stroke(cuts.hood)
  c.fillStyle = '#060918'
  c.fill(cuts.shadow)
  c.fillStyle = active ? '#fff0ae' : edge
  c.fill(cuts.ridge)
  c.fillStyle = band
  c.fill(cuts.collar)
  c.beginPath()
  c.moveTo(-8, -12)
  c.quadraticCurveTo(3, -21, 16, -3)
  c.quadraticCurveTo(5, -9, 5, -5)
  c.quadraticCurveTo(3, 3, 13, 12)
  c.strokeStyle = rim
  c.lineWidth = 1.18
  c.stroke()
  if (detailed) {
    line(c, -14, 4, 0, -4, mid, 1.4)
    line(c, -13, 15, 2, 20, '#ffe4a9ac', .95)
    line(c, 1, 20, 14, 14, rim, .8)
    star(c, 2, 20, 4, rim)
  }
  c.restore()
  // Two hands open upward from a single folded pose. The far hand clears the hood first.
  for (const far of [1, 0]) {
    const dx = wristX + far * (1 + 10 * lift), dy = wristY - far * (1 + 3 * lift)
    const elbow = 7 + lift * 12 + far * 6
    c.beginPath()
    c.moveTo(far ? 12 : -10, -28)
    c.quadraticCurveTo(elbow - 11, -9 + wave, elbow, -4 - lift * 5)
    c.lineTo(dx + 4, dy)
    c.lineTo(dx - 4, dy - 2)
    c.lineTo(elbow - 1, -17 - lift * 6)
    c.lineTo(far ? 11 : 5, -29)
    c.fillStyle = far ? dark : mid
    c.fill()
    line(c, elbow, -5 - lift * 5, dx + 4, dy, rim, .88)
    if (!far) {
      line(c, -8, -27, elbow, -8 - lift * 6, edge, 2.2)
      line(c, -6, -26, elbow, -14 - lift * 6, edge, 1)
    }
    c.save()
    c.translate(dx, dy)
    c.rotate(p.wrist + lift * far * .22)
    c.fillStyle = far ? '#d39458' : '#ffdfa1'
    c.fill(cuts.fingers)
    c.fillStyle = band
    c.fillRect(-4, -1, 8, 4)
    line(c, -4, -1, 4, -1, rim, 1)
    c.restore()
  }
  c.restore()
}
