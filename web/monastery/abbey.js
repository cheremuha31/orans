// AI-Model: gpt-6.3-astra
// A cutaway reliquary. The gold line along the lip of each room continues
// across the terraces. All measurements are in the walkers' coordinate system.
import * as T from "../vendor/three.js"

export const ink = 0x182038,
  lapis = 0x234477,
  peacock = 0x22616a,
  ruby = 0x9d263b
export const wood = 0x863f2a,
  woodD = 0x402032,
  woodL = 0xbf7140,
  linen = 0xffedc8
export const wallC = 0xaba5a1,
  wallD = 0x39394f,
  capC = 0xe3caa0,
  gilt = 0xe3a044
export const leafG = 0x2e7556,
  leafD = 0x16444a,
  leafL = 0x91b847,
  soil = 0x482736
export const bindings = [ruby, lapis, peacock, woodL, 0x873857, 0x425175, 0xb65734]
const { PI, sin, cos } = Math
const signs = [-1, 1]

// Stepped sprays of leaves. Keep the low branch on the garden side.
export function orchard({ group, box, beam, mesh }, parent, x, z, size, red = true) {
  const g = group(parent, x, 0, z)
  g.scale.setScalar(size)
  box(g, 0, 0.69, 0, 0.23, 1.5, 0.23, woodD)
  const colors = red ? [0x862134, 0xbd3828, 0xec6529, 0xffad36] : [leafD, leafG, 0x569242, leafL]
  for (let i = 0; i < 7; i++) {
    const limb = group(g)
    limb.rotation.y = i * 2.4
    const h = 1.56 + 0.205 * i,
      r = 1.04 - i * 0.155,
      w = 0.84 - i * 0.05
    beam(limb, 0, 0.85 + i * 0.22, r, h, 0, 0.13, 0.13, woodD)
    for (let k = 0; k < 2; k++) {
      const m = mesh(limb, foliage, r, h + k * 0.31, 0, colors[k + Math.floor(i / 3)])
      m.scale.set(w * (1.2 - k * 0.32), w * 0.72, w)
      m.rotation.z = 0.18 * sin(i)
    }
  }
}
const foliage = new T.IcosahedronGeometry(1, 0)

// A single folded quilt profile serves beds and the travellers' pallets.
const quilt = new T.Shape()
quilt.moveTo(-0.64, 0)
for (const [x, y] of [
  [-0.59, 0.44],
  [-0.31, 0.7],
  [0.31, 0.7],
  [0.59, 0.44],
  [0.64, 0],
])
  quilt.lineTo(x, y)
quilt.closePath()
export const humpG = new T.ExtrudeGeometry(quilt, { depth: 1.15, bevelEnabled: false })

export function buildAbbey(tools, { stage, panes, S, fire, taper, wax, altar, lanterns, rand }) {
  const { group, mesh, box, pillar, beam, diamond, cross, ogive } = tools
  const solid = [],
    caps = [],
    beds = [],
    rows = []
  const block = (...a) => box(stage, ...a)
  function pave(x, z, w, d, color, edge, n, m) {
    block(x, -0.12, z, w, 0.16, d, ink)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const u = x + ((i + 0.5) / n - 0.5) * w,
          v = z + ((j + 0.5) / m - 0.5) * d
        block(u, -0.035, v, w / n - 0.014, 0.07, d / m - 0.014, color[(i + j) % color.length])
      }
    for (const s of signs) {
      block(x + s * (w / 2 - 0.19), 0.006, z, 0.22, 0.012, d, edge)
      block(x, 0.007, z + s * (d / 2 - 0.19), w, 0.012, 0.22, edge)
    }
  }
  // The front wall is cut down to a low sill. Keep its camera obstruction
  // and the surface that catches snow with the actual stonework.
  function sill(x, z, w, d, h) {
    solid.push([x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2])
    caps.push([x, h, z, w + 0.08, d + 0.08])
    block(x, (h - 0.06) / 2, z, w, h - 0.06, d, h > 3 ? wallD : ink)
    block(x, h - 0.11, z, w + 0.08, 0.055, d + 0.08, gilt)
    block(x, h - 0.04, z, w + 0.12, 0.08, d + 0.12, capC)
    if (w > 1 && h < 2)
      for (let i = 0; i < Math.floor(w / 0.72); i++) {
        diamond(stage, x - w / 2 + 0.39 + 0.72 * i, h * 0.45, z + d * 0.5, 0.17, gilt)
      }
  }
  function board(x, z, w, d, top = 0.78) {
    block(x, top - 0.06, z, w, 0.12, d, woodL)
    block(x, top - 0.16, z, w - 0.1, 0.09, d - 0.06, woodD)
    for (const s of signs) {
      const u = x + s * w * 0.37
      block(u, (top - 0.2) * 0.5, z, 0.16, top - 0.2, d * 0.68, wood)
      block(u, 0.08, z, 0.33, 0.14, d * 0.93, woodD)
      block(x, top - 0.1, z + (s * d) / 2, w, 0.035, 0.024, gilt)
    }
    block(x, 0.23, z, w * 0.85, 0.09, 0.08, woodD)
  }
  function runner(x, z, w, d, c) {
    block(x, 0.018, z, w, 0.028, d, c)
    for (const s of signs) {
      block(x + s * (w / 2 - 0.08), 0.035, z, 0.046, 0.01, d, gilt)
      block(x, 0.036, z + s * (d / 2 - 0.08), w, 0.01, 0.046, gilt)
    }
  }
  // Choir pavement: an eight-pointed gold sun below the rising prayers.
  pave(0, -10.25, 10, 11.5, [0x61667e, 0x73758d], ink, 10, 12)
  runner(0, -8.5, 3, 7.96, 0x192e59)
  for (let i = 0; i < 8; i++) {
    const ray = group(stage, 0, 0.044, -8.42)
    ray.rotation.y = (i * PI) / 4
    const r = i % 2 ? 0.51 : 0.69
    box(ray, 0, 0, r, 0.23, 0.01, r * 1.75, gilt)
    box(ray, 0, 0.007, 1.85 * r, 0.25, 0.01, 0.25, gilt).rotation.y = PI / 4
  }
  for (const [r, y, c] of [
    [0.73, 0.057, ink],
    [0.65, 0.065, gilt],
    [0.55, 0.072, ruby],
  ])
    pillar(stage, 0, y, -8.42, r, 0.01, r, c, 16)
  block(0, 0.084, -8.42, 0.59, 0.02, 0.102, linen)
  block(0, 0.085, -8.42, 0.102, 0.02, 0.78, linen)
  for (const s of signs) {
    sill(s * 5, -10.25, 0.38, 11.45, 1.54)
    sill(s * 3.05, -4.5, 3.55, 0.36, 0.46)
    for (const [u, h] of [
      [1.25, 1.48],
      [5, 2.66],
    ]) {
      sill(s * u, -4.5, 0.48, 0.48, h)
      pillar(stage, s * u, h + 0.15, -4.5, 0.04, 0.3, 0.28, gilt, 4)
    }
    // Six carved stalls, each with its own reading light.
    block(s * 4.33, 0.87, -8.6, 0.22, 1.74, 6.6, woodD)
    block(s * 4.27, 1.76, -8.6, 0.43, 0.1, 6.71, woodL)
    for (let j = 0; j < 6; j++) {
      const z = -11.36 + j * 1.1
      block(s * 3.96, 0.26, z, 0.72, 0.52, 1.06, wood)
      block(s * 3.93, 0.55, z, 0.73, 0.09, 1, ruby)
      block(s * 4.19, 1.16, z, 0.1, 1, 0.96, peacock)
      block(s * 3.94, 0.63, z - 0.51, 0.82, 0.82, 0.085, woodD)
      const inlay = group(stage, s * 4.12, 1.18, z)
      inlay.rotation.y = (-s * PI) / 2
      diamond(inlay, 0, 0, 0, 0.38, gilt)
      diamond(inlay, 0, 0, 0.02, 0.3, lapis)
    }
    for (let j = 0; j < 7; j++) altar.push(wax(stage, s * 4.27, 1.81, -11.86 + j * 1.08, 0.17 + rand() * 0.29))
    for (let i = 0; i < 3; i++) {
      const u = s * (3.33 + 0.43 * i)
      pillar(stage, u, 0.77, -13.18, 0.105, 0.22, 0.19, gilt)
      altar.push(wax(stage, u, 0.88, -13.18, 0.48 + 0.26 * i, 0.072))
    }
    // The wing walls are broken at the four real doors.
    sill(s * 11.8, -14, 8.8, 0.4, s < 0 ? 5.74 : 4.22)
    sill(s * 16.1, -9.25, 0.4, 9.5, 1.37)
    sill(s * 7.5, -9.25, 0.38, 9.5, 0.86)
    sill(s * 13.32, -4.5, 5.63, 0.4, 0.5)
    sill(s * 7.98, -4.5, 1.04, 0.4, 0.5)
    sill(s * 11.45, -1.8, 9.3, 0.4, 1)
    sill(s * 11.45, 7, 9.3, 0.4, 0.51)
    sill(s * 16.1, 2.6, 0.4, 8.8, 0.92)
    for (const z of [-0.1, 5.3]) sill(s * 6.8, z, 0.4, 3.4, 0.77)
    for (const [u, v] of [
      [8.5, -4.5],
      [10.5, -4.5],
      [6.8, 1.6],
      [6.8, 3.6],
    ]) {
      sill(s * u, v, 0.47, 0.47, 1.24)
      pillar(stage, s * u, 1.37, v, 0.01, 0.3, 0.33, gilt, 4)
    }
  }
  // The scriptoria have sloping desks and blue apses for the bound books.
  pave(-11.8, -9.25, 8.4, 9.5, [0x985337, 0x8b4932], woodD, 3, 18)
  runner(-9.55, -8.37, 1.75, 7.6, peacock)
  for (let j = 0; j < 3; j++) {
    const x = -14.8 + j * 2.05
    block(x, 1.31, -13.6, 2, 2.62, 0.37, ink)
    for (const s of signs) block(x + s * 0.98, 1.28, -13.31, 0.085, 2.56, 0.58, woodL)
    for (let r = 0; r <= 4; r++) block(x, 0.08 + r * 0.6, -13.35, 2, 0.09, 0.68, wood)
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 10; i++) {
        const u = x - 0.8 + 0.177 * i,
          y = 0.13 + 0.6 * r,
          h = 0.31 + rand() * 0.17
        block(u, y + h / 2, -13.34, 0.157, h, 0.43, bindings[(i * 3 + r + j) % 7])
        block(u, y + h - 0.08, -13.12, 0.146, 0.035, 0.016, gilt)
      }
    ogive(stage, x, 2.49, -13.15, 0.99, 0.48, 0.08, gilt)
    diamond(stage, x, 2.69, -13.12, 0.22, gilt)
  }
  for (const x of [-14.3, -11.9]) {
    board(x, -8, 1.57, 1, 0.85)
    const desk = group(stage, x, 0.95, -8)
    desk.rotation.x = -0.25
    box(desk, 0, 0, 0, 1.57, 0.12, 1, woodD)
    for (const s of signs) {
      box(desk, s * 0.25, 0.073, 0, 0.48, 0.046, 0.74, linen)
      for (let i = 0; i < 6; i++) box(desk, s * 0.25, 0.1, 0.23 - 0.088 * i, 0.33, 0.01, 0.022, i === 0 ? ruby : ink)
    }
    taper(desk, -0.65, 0.06, -0.21, 0.36)
    pillar(desk, 0.64, 0.15, 0.12, 0.072, 0.18, 0.1, ink)
    beam(desk, 0.64, 0.19, 0.83, 0.56, 0.12, 0.048, 0.05, linen)
    board(x, -9.46, 0.72, 0.48, 0.39)
  }
  board(-13.2, -5.7, 3.33, 0.99)
  // Refectory: paired long white cloths over dark trestles, a tiled stove.
  pave(11.8, -9.25, 8.4, 9.5, [0x88939a, 0xb7b0a0], lapis, 9, 10)
  for (const z of [-7.2, -11]) {
    board(12.7, z, 5.66, 1.03)
    block(12.7, 0.79, z, 5.4, 0.026, 0.99, linen)
    for (const s of signs) {
      board(12.7, z + s * 1.16, 5.46, 0.49, 0.47)
      block(12.7, 0.805, z + s * 0.41, 5.41, 0.01, 0.052, lapis)
      block(12.7 + s * 2.68, 0.59, z, 0.044, 0.41, 1, linen)
      taper(stage, 12.7 + s * 0.93, 0.81, z, 0.35)
    }
  }
  block(9, 2.87, -13.8, 1.32, 3.7, 0.72, peacock)
  block(9, 1, -13.51, 1.92, 2, 0.68, 0x9e4330)
  block(9, 0.6, -13.14, 1.25, 1.2, 0.08, ink)
  for (const y of [1.54, 2.02, 3, 4.18]) block(9, y, -13.55, y > 2 ? 1.52 : 2.04, 0.13, 1.04, capC)
  for (let i = 0; i < 3; i++) diamond(stage, 9, 2.48 + i * 0.62, -13.37, 0.33, gilt)
  for (const x of [8.6, 8.85, 9.15, 9.4]) fire(x, 0.34, -13, 2.4)
  pillar(stage, 9, 0.71, -12.96, 0.49, 0.57, 0.33, ink, 10)
  pillar(stage, 9, 0.99, -12.96, 0.47, 0.06, 0.47, gilt, 10)
  for (let i = 0; i < 3; i++) {
    const u = 14.45 + i * 0.58
    pillar(stage, u, 0.44, -13.27, 0.27, 0.88, 0.3, wood)
    for (const y of [0.17, 0.72]) pillar(stage, u, y, -13.27, 0.31, 0.088, 0.31, ink)
  }
  // An open octagonal belfry; the rope and bell are articulated separately.
  solid.push([5.3, 0, -8.1, 7.2, 11, -5.9], [-5, 0, -16.6, 5, 8, -15.9])
  const tower = group(stage, 6.25, 0, -7),
    bell = group(S, 6.25, 8.15, -7)
  pillar(tower, 0, 3.25, 0, 1.05, 6.5, 1.26, wallD)
  for (let i = 0; i < 8; i++) {
    const face = group(tower)
    face.rotation.y = (i * PI) / 4
    box(face, 0, 3.72, 1.068, 0.58, 5.62, 0.12, wallC)
    box(face, 0, 4.64, 1.15, 0.21, 2.57, 0.05, ink)
    box(face, 0, 4.98, 1.18, 0.074, 1.68, 0.03, "ffbe5b")
    if (i % 2) pillar(face, 0, 7.49, 1.17, 0.15, 2.1, 0.19, wallC)
  }
  for (const y of [0.32, 2.6, 6.42, 8.56]) {
    pillar(tower, 0, y, 0, 1.4, 0.24, 1.34, lapis)
    pillar(tower, 0, y + 0.12, 0, 1.38, 0.056, 1.41, gilt)
  }
  pillar(tower, 0, 10.26, 0, 0.018, 3.1, 1.47, lapis)
  cross(tower, 0, 12.12, 0, 0.52)
  box(tower, 0, 8.22, 0, 1.81, 0.17, 0.17, woodD)
  for (const [y, r, b, h] of [
    [-0.1, 0.12, 0.21, 0.21],
    [-0.34, 0.24, 0.32, 0.31],
    [-0.58, 0.32, 0.48, 0.2],
    [-0.69, 0.49, 0.54, 0.07],
  ])
    pillar(bell, 0, y, 0, r, h, b, gilt, 14)
  pillar(bell, 0, -0.84, 0, 0.08, 0.23, 0.12, ink)
  const rope = box(S, 6.25, 1.5, -5.5, 0.048, 2.6, 0.048, gilt)
  block(6.25, 2.88, -5.68, 0.35, 0.19, 0.67, woodD)
  // Sleeping quarters: keep the foot of every bed on its old mark.
  pave(-11.4, 2.6, 9.2, 8.8, [0x754039, 0x874739], woodD, 15, 3)
  runner(-11.46, 2.66, 8.84, 1.6, lapis)
  for (let i = 0; i < 12; i++) {
    const x = -15.25 + 1.42 * (i % 6),
      z = i < 6 ? 1.15 : 6.55,
      c = i % 3 === 1 ? lapis : peacock
    block(x, 0.21, z - 1.12, 1.26, 0.34, 2.36, woodD)
    block(x, 0.41, z - 1.12, 1.14, 0.13, 2.3, linen)
    block(x, 0.53, z - 1.85, 0.94, 0.16, 0.49, 0xfff3d9)
    block(x, 0.68, z - 2.27, 1.24, 1.28, 0.13, c)
    diamond(stage, x, 0.99, z - 2.19, 0.36, gilt)
    diamond(stage, x, 0.99, z - 2.16, 0.26, ink)
    for (const s of signs) block(x + 0.59 * s, 0.73, z - 2.25, 0.09, 1.46, 0.18, woodL)
    const folded = group(S, x, 0.54, z - 0.51),
      cover = group(S, x, 0.46, z - 1.16)
    box(folded, 0, 0, 0, 1.16, 0.14, 1.08, c)
    box(folded, 0, 0.08, 0.34, 1.17, 0.02, 0.09, gilt)
    mesh(cover, humpG, 0, 0, 0, c)
    mesh(cover, humpG, 0, 0.012, 0.12, gilt).scale.set(1.02, 1, 0.066)
    cover.visible = false
    beds.push({ x, z, folded, cover })
  }
  // Chandler's shop. The long rails take the candles as they are dipped.
  pave(11.4, 2.6, 9.2, 8.8, [0x90534b, 0x824840], ink, 9, 9)
  for (const [y, w, h, c] of [
    [0.18, 0.84, 0.36, ink],
    [0.41, 0.79, 0.16, woodL],
    [0.74, 0.72, 0.54, peacock],
    [1, 0.68, 0.09, gilt],
    [1.06, 0.61, 0.04, linen],
  ])
    pillar(stage, 10.4, y, 1.05, w, h, w, c)
  for (const s of [-1, 0, 1]) fire(10.4 + s * 0.27, 0.34, 1.8, 1.4)
  for (let i = 0; i < 3; i++) {
    const x = 12.4 + 1.35 * i
    block(x, 1.87, -1.15, 1.4, 0.09, 0.15, gilt)
    for (const s of signs) block(x + s * 0.62, 1, -1.15, 0.11, 2, 0.17, woodD)
    ogive(stage, x, 1.94, -1.15, 0.63, 0.63, 0.095, wood)
    block(x, 0.41, -1.12, 1.32, 0.73, 0.67, wood)
    diamond(stage, x, 0.44, -0.77, 0.18, gilt)
  }
  board(13.5, 3.35, 2.98, 1.12)
  for (let j = 0; j < 8; j++) taper(stage, 12.48 + 0.19 * j, 0.78, 3.19 + 0.19 * (j % 2), 0.26 + 0.12 * (j % 3), 0.063)
  block(14.45, 0.89, 3.26, 0.65, 0.22, 0.61, gilt)
  for (const x of [8.2, 14.9]) {
    board(x, 6.14, 1.93, 0.86)
    for (let i = 0; i < 4; i++) pillar(stage, x - 0.64 + 0.41 * i, 0.9, 6.13, 0.21, 0.24, 0.18, i % 2 ? gilt : linen, 6)
  }
  // A continuous marble walk framing the cloister.
  const marble = [0xb2ab9a, 0xc1baab]
  pave(0, -3.15, 32, 2.3, marble, ink, 28, 2)
  for (const s of signs) pave(s * 5.3, 2.55, 2.6, 9.1, marble, ink, 2, 8)
  pave(0, 6, 8, 2.2, marble, ink, 7, 2)
  for (let i = -12; i <= 12; i++) block(i * 1.25, 0.018, -3.15, 0.36, 0.027, 0.36, lapis).rotation.y = PI / 4
  block(0, -0.072, 1.45, 8, 0.14, 6.9, leafD)
  for (const s of signs) {
    for (let i = 0; i < 5; i++) sill(s * 4, -1.9 + i * 1.7, 0.27, 0.27, 1.16)
    for (const z of [-1.95, 4.95]) for (const u of [1.1, 2.5]) sill(s * u, z, 0.25, 0.25, 1.16)
    for (let j = 0; j < 2; j++) {
      const x = s * 2.58,
        z = -0.13 + j * 3.37
      block(x, 0.048, z, 2.04, 0.12, 2.49, 0x346a44)
      for (let i = 0; i < 34; i++) {
        const u = x + rand() * 1.84 - 0.92,
          v = z + rand() * 2.35 - 1.175
        const leaf = mesh(stage, foliage, u, 0.17, v, i % 2 ? leafG : leafL)
        leaf.scale.set(0.12, 0.17 + rand() * 0.16, 0.14)
        if (i % 3 === 0) mesh(stage, foliage, u, 0.38, v, i % 2 ? linen : 0xeb5341).scale.setScalar(0.115)
      }
    }
  }
  orchard(tools, stage, -2.77, -0.18, 1.14)
  board(2.9, -0.55, 1.7, 0.45, 0.47)
  board(-2.7, 3.5, 1.7, 0.45, 0.47)
  // Deep-water well with a brass wheel. A clear sightline down the nave.
  for (let i = 0; i < 12; i++) {
    const a = (PI * i) / 6
    block(1.26 * sin(a), 0.047, 1.4 + 1.26 * cos(a), 0.67, 0.094, 0.78, i % 2 ? wallC : capC).rotation.y = a
  }
  for (const z of [-1.6, -0.93, 3.68, 4.37]) block(0, 0.04, z, 1.32, 0.08, 0.64, capC)
  for (const [r, y, h, c] of [
    [0.94, 0.11, 0.21, ink],
    [0.77, 0.42, 0.5, peacock],
    [0.81, 0.6, 0.07, gilt],
    [0.94, 0.76, 0.21, capC],
    [0.77, 0.877, 0.04, ink],
    [0.68, 0.906, 0.022, "399ba6"],
  ])
    pillar(stage, 0, y, 1.4, r, h, r, c, 12)
  for (const s of signs) block(s * 0.76, 1.39, 1.4, 0.083, 1.13, 0.13, gilt)
  ogive(stage, 0, 1.93, 1.4, 0.765, 0.66, 0.083, gilt)
  block(0, 1.83, 1.4, 1.82, 0.1, 0.11, woodD)
  block(0.14, 1.37, 1.4, 0.022, 0.93, 0.022, linen)
  const LP = [
    [-4, -1.95],
    [4, -1.95],
    [4, 4.95],
    [-4, 4.95],
    [-6.35, -4.05],
    [6.35, -2.35],
    [-1.6, 7.2],
    [1.6, 7.2],
  ]
  for (const [x, z] of LP) {
    pillar(stage, x, 0.88, z, 0.045, 1.72, 0.1, ink)
    pillar(stage, x, 1.71, z, 0.21, 0.18, 0.1, gilt)
    for (const s of signs) beam(stage, x + s * 0.24, 1.91, x, 2.45, z, 0.044, 0.07, gilt)
    diamond(stage, x, 2.48, z, 0.14, gilt)
    lanterns.push(fire(x, 1.93, z, 1.46, 0))
  }
  // Herbarium: six walled beds, a run of stepping stones and two bee skeps.
  for (let j = 0; j < 8; j++) block(0, -0.05, 7.43 + j * 0.67, 1.41, 0.16, 0.62, j % 2 ? wallC : capC)
  for (const s of signs) {
    sill(s * 5.5, 7.35, 7.8, 0.28, 0.38)
    for (let j = 0; j < 3; j++) {
      const x = s * 4.9,
        z = 8.7 + 1.75 * j
      block(x, -0.015, z, 6.77, 0.25, 1.26, wallD)
      for (const a of signs) {
        block(x, 0.168, z + a * 0.55, 6.78, 0.17, 0.14, capC)
        block(x + a * 3.3, 0.17, z, 0.18, 0.2, 1.2, capC)
      }
      rows.push({
        x,
        z,
        type: (j + (s > 0 ? 1 : 0)) % 3,
        wet: 0,
        grow: Array.from({ length: 9 }, () => 0.35 + rand() * 0.4),
      })
    }
    for (const z of [9.57, 11.32])
      for (let j = 0; j < 9; j++) block(s * (1.91 + j * 0.76), -0.057, z, 0.72, 0.13, 0.47, wallC)
  }
  for (const x of [-10.4, -11.58]) {
    pillar(stage, x, 0.42, 9.4, 0.42, 0.99, 0.53, 0xc0762d, 8)
    for (let i = 0; i < 4; i++) pillar(stage, x, 0.16 + i * 0.21, 9.4, 0.523 - 0.022 * i, 0.07, 0.53 - 0.022 * i, gilt)
    pillar(stage, x, 1.06, 9.4, 0.07, 0.37, 0.59, wood, 8)
    block(x, 0.26, 9.9, 0.25, 0.12, 0.05, ink)
  }
  for (const [x, z, h] of [
    [11.46, 9.9, 1.07],
    [13.1, 8.95, 0.73],
    [9.76, 11.18, 0.73],
    [-9.48, 11.63, 0.81],
  ])
    orchard(tools, stage, x, z, h)
  return { beds, rows, caps, solid, bell, rope, LP }
}
