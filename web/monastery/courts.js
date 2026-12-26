// AI-Model: gpt-6.3-astra
import * as T from "../vendor/three.js"
import {
  bindings,
  capC,
  gilt,
  ink,
  lapis,
  leafG,
  linen,
  orchard,
  peacock,
  ruby,
  wallC,
  wallD,
  wood,
  woodD,
  woodL,
} from "./abbey.js"

const signs = [-1, 1]
const { PI, sin, cos } = Math

// Each cell is drawn once per detail level. Aisles turn through half a turn
// on the opposite bank; the workbenches stay inside the reserved strip.
export function courtKit(tools, melt, w, d) {
  const { box, group, pillar, mesh, beam, diamond, cross } = tools
  const glow = (m) => {
    m.userData.g = 2
    return m
  }
  function spire(g, x, y, z, r, h, c) {
    pillar(g, x, y + h / 2, z, 0.025, h, r, c, 6)
    pillar(g, x, y, z, r, 0.14, r, gilt, 6)
    diamond(g, x, y + h, z, 0.22, "ffd686")
  }
  function baseTile(v, least) {
    const g = new T.Group(),
      c = [lapis, ruby, peacock][v]
    // Twin corbels descend into the cloud. Black reveals separate the storeys.
    box(g, 0, -11.32, 0, w - 0.44, 22, d - 0.42, wallD)
    box(g, 0, -0.27, 0, w, 0.45, d, ink)
    box(g, 0, -0.48, 0, w + 0.04, 0.11, d + 0.06, gilt)
    for (const s of signs) {
      box(g, s * 5.78, -3.03, d / 2 - 0.28, 1.37, 5.42, 0.84, c)
      beam(g, s * 5.78, -5, s * 1.08, -0.44, d / 2 - 0.17, 0.46, 0.27, wallC)
      for (let i = 0; i < 3; i++) {
        const u = s * (0.92 + i * 1.69)
        glow(box(g, u, -1.46, d / 2 - 0.14, 0.31, 1.21, 0.1, "ffab52"))
        diamond(g, u, -0.84, d / 2 - 0.14, 0.409, "ffd27b")
      }
      box(g, s * (w / 2 - 0.14), 0.35, -2, 0.27, 0.7, 7.55, wallD)
      box(g, s * (w / 2 - 0.14), 0.71, -2, 0.32, 0.08, 7.55, gilt)
      for (const z of [-5.87, 1.79, 5.76]) {
        const u = s * (w / 2 - 0.32),
          h = z < 0 ? 2.23 : 1.05
        box(g, u, h / 2, z, 0.54, h, 0.54, wallC)
        spire(g, u, h, z, 0.44, z < 0 ? 1.77 : 0.76, c)
      }
    }
    box(g, -0.69, 0.223, d / 2 - 0.14, w - 1.46, 0.45, 0.28, c)
    box(g, -0.69, 0.48, d / 2 - 0.14, w - 1.43, 0.07, 0.32, gilt)
    box(g, 0, -0.056, 0, w, 0.082, d, wallD)
    // Broad borders, square inlays and a shared central compass. Keep the
    // inlaid surfaces flat so they still read when the camera pulls back.
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 8; j++) {
        const x = ((i - 4.5) * w) / 10,
          z = ((j - 3.5) * d) / 8
        const edge = i < 2 || i > 7 || j === 0 || j === 7
        const tone = edge ? [0x756263, 0x836e6c] : [0xb0a499, 0xa29896]
        const slab = mesh(g, tile, x, 0, z, tone[(i + j) % 2])
        slab.rotation.x = -PI / 2
        slab.scale.set(w / 10 - 0.025, d / 8 - 0.025, 1)
        slab.userData.o = 0
      }
    for (const s of signs) {
      box(g, s * 4.58, 0.008, 0, 0.1, 0.014, d, c)
      box(g, 0, 0.009, s * 4.81, 9.19, 0.015, 0.11, c)
      for (const z of [-4.8, 4.8]) box(g, s * 4.55, 0.024, z, 0.56, 0.025, 0.56, c).rotation.y = PI / 4
    }
    for (const [r, y, col] of [
      [2.34, 0.011, c],
      [2.14, 0.018, capC],
      [1.97, 0.024, c],
    ]) {
      const disc = mesh(g, medallion, 0, y, 0, col)
      disc.scale.setScalar(r)
      disc.rotation.x = -PI / 2
    }
    for (let i = 0; i < 4; i++) box(g, 0, 0.033, 0, 0.27, 0.01, 3.66, gilt).rotation.y = (i * PI) / 4
    box(g, 0, 0.046, 0, 1.11, 0.021, 1.11, ink).rotation.y = PI / 4
    box(g, 0, 0.063, 0, 0.71, 0.018, 0.71, capC)
    return melt(g, [[0, 1.85, -4.8, 4.2]], { least })
  }
  const tile = new T.PlaneGeometry(),
    medallion = new T.CircleGeometry(1, 16)
  const shrineLamps = [[0, 1.9, -4.7, 3.8]]
  const shrines = [lapis, ruby, peacock, ink].map((c, i) => (g) => {
    const h = [4.33, 3.57, 3.01, 4.94][i],
      z = -6.15
    box(g, 0, h / 2, z, 3.59, h, 0.46, ink)
    for (const s of signs) {
      box(g, s * 1.72, h / 2, z, 0.39, h, 0.74, wallC)
      spire(g, s * 1.72, h, z, 0.48, i % 2 ? 1.91 : 0.97, c)
      beam(g, s * 1.79, h, 0, h + 1.71, z, 0.33, 0.72, capC)
    }
    if (i % 2 === 0) spire(g, 0, h, z, 1.66, 2.75, c)
    else pillar(g, 0, h + 0.47, z, 1.22, 1.08, 1.69, c, 6)
    const glass = group(g, 0, h - 1.19, z + 0.31)
    const pane = mesh(glass, medallion, 0, 0, 0, c)
    pane.scale.setScalar(1.4)
    for (let j = 0; j < 8; j++) {
      const a = (j * PI) / 4
      glow(diamondAt(glass, 0.92 * cos(a), 0.92 * sin(a), 0.08, 0.55, (j + i) % 2 ? "ffbf59" : "ffed9f"))
    }
    cross(glass, 0, -0.08, 0.11, 0.68)
    cross(g, 0, h + (i % 2 ? 2.08 : 3.12), z, 0.48)
    box(g, 0, 0.19, -5.53, 3.38, 0.38, 1.1, wallC)
    box(g, 0, 0.66, -5.6, 2.46, 0.75, 0.67, c)
    box(g, 0, 1.09, -5.57, 2.85, 0.15, 0.86, capC)
    diamond(g, 0, 0.67, -5.23, 0.48, gilt)
    for (const s of signs)
      for (let j = 0; j < 3; j++) {
        const x = s * (0.57 + j * 0.27),
          u = 0.31 + j * 0.12
        pillar(g, x, 1.16 + u / 2, -5.46, 0.052, u, 0.06, linen, 5)
        pillar(g, x, 1.24 + u, -5.46, 0.01, 0.16, 0.055, "ffbb49", 5)
      }
  })
  function diamondAt(g, x, y, z, r, c) {
    const m = box(g, x, y, z, r, r, 0.042, c)
    m.rotation.z = PI / 4
    return m
  }
  const crafts = ["garden", "scriptorium", "kitchen", "candles", "stone yard", "orchard", "weaving hall", "cellar"].map(
    (name, v) => [
      name,
      (g) => {
        const x = -6.74
        for (let i = 0; i < 4; i++) {
          const z = -3.94 + i * 2
          const base = (h, c) => {
            box(g, x, h / 2, z, 1.19, h, 1.77, c)
            box(g, x, h, z, 1.32, 0.1, 1.8, capC)
          }
          switch (name) {
            case "garden":
              base(0.26, peacock)
              for (let j = 0; j < 5; j++) {
                const u = z - 0.6 + j * 0.3,
                  a = x + 0.18 * (j % 2 ? 1 : -1)
                pillar(g, a, 0.51, u, 0.22, 0.46, 0.07, leafG, 5)
                diamond(g, a, 0.78, u, 0.25, j % 2 ? ruby : linen)
              }
              break
            case "scriptorium":
              base(0.72, woodD)
              box(g, x - 0.47, 1.34, z, 0.21, 1.28, 1.76, ink)
              for (let j = 0; j < 7; j++)
                box(g, x - 0.21, 1.14, z - 0.65 + 0.215 * j, 0.4, 0.54, 0.165, bindings[(i + j) % 7])
              box(g, x + 0.28, 0.81, z, 0.52, 0.07, 0.92, linen)
              break
            case "kitchen":
            case "candles":
              base(0.74, wood)
              if (i === 0 || (name === "kitchen" && i === 1)) {
                pillar(g, x, 1, z, 0.52, 0.44, 0.33, ink)
                pillar(g, x, 1.22, z, 0.45, 0.04, 0.45, gilt)
                box(g, x + 0.61, 0.35, z, 0.048, 0.39, 0.79, "ff9437")
              } else
                for (let j = 0; j < 5; j++) {
                  const h = name === "candles" ? 0.48 : 0.14
                  pillar(g, x, 0.81 + h / 2, z - 0.61 + 0.3 * j, h > 0.2 ? 0.08 : 0.17, h, 0.12, h > 0.2 ? linen : gilt, 6)
                }
              break
            case "stone yard":
              base(0.45, wallD)
              pillar(g, x, 0.95, z, 0.3, 0.96, 0.44, wallC, 6)
              if (i % 2) cross(g, x, 1.84, z, 0.66)
              else pillar(g, x, 1.56, z, 0.4, 0.22, 0.31, capC, 6)
              break
            case "orchard":
              orchard(tools, g, x, z, 0.74, i % 2 === 1)
              break
            case "weaving hall": {
              const panel = group(g, x, 0, z)
              panel.rotation.y = PI / 2
              for (const s of signs) box(panel, s * 0.77, 1, 0, 0.1, 2, 0.1, woodD)
              box(panel, 0, 1.88, 0, 1.66, 0.12, 0.16, woodL)
              box(panel, 0, 1, 0, 1.36, 1.61, 0.06, [lapis, ruby, peacock, ink][i])
              diamond(panel, 0, 1, 0.05, 0.8, gilt)
              break
            }
            case "cellar":
              for (const j of [-0.4, 0.4]) {
                pillar(g, x, 0.51, z + j, 0.33, 1, 0.43, wood, 8)
                for (const y of [0.21, 0.81]) pillar(g, x, y, z + j, 0.445 - y * 0.1, 0.088, 0.445 - y * 0.1, ink, 8)
              }
          }
        }
      },
      v === 2 || v === 3 ? [[-6.2, 1, -3.8, 2.4]] : [],
    ],
  )
  function trestle() {
    const g = new T.Group()
    for (const z of [-1.6, 2.6]) {
      box(g, 0, 0.73, z, 10.52, 0.12, 0.96, linen)
      box(g, 0, 0.8, z, 10.52, 0.04, 0.18, lapis)
      for (const s of signs) {
        box(g, 0, 0.43, z + s * 1.12, 10.64, 0.11, 0.46, woodL)
        for (let j = 0; j < 4; j++) {
          const x = -4.61 + 3.06 * j
          box(g, x, 0.32, z, 0.19, 0.68, 0.78, woodD)
          box(g, x, 0.2, z + s * 1.12, 0.18, 0.39, 0.39, woodD)
        }
        for (let i = 0; i < 8; i++) pillar(g, -4.55 + i * 1.3, 0.86, z + s * 0.26, 0.18, 0.14, 0.091, peacock, 6)
      }
    }
    return melt(g, [], { open: 0 })
  }
  function steps(side = 0) {
    const g = new T.Group(),
      n = side ? 5 : 11
    for (let i = 0; i < n; i++) {
      const x = side ? side * (5.95 + 0.36 * i) : 2.75 + 0.4 * i,
        h = (i + 1) / n,
        z = side ? 4.4 : -5.85
      box(g, x, h / 2, z, 0.41, h, side ? 1.56 : 1.14, i % 2 ? capC : wallC)
      box(g, x, h, z, 0.42, 0.015, 0.71, lapis)
    }
    if (!side) box(g, 7.1, 0.5, -6.35, 0.97, 1, 1.9, wallC)
    return melt(g)
  }
  return { baseTile, shrines, shrineLamps, crafts, trestle, stairT: steps, sideStep: steps }
}

// Compact articulated silhouettes use the same bone numbers and dyes as the
// crowd shader. At skyline scale prioritise the hood, eyes and bowed head.
export function silhouette(form, level) {
  const g = new T.InstancedBufferGeometry(),
    p = [],
    n = [],
    c = [],
    info = []
  function part(geo, x, y, z, bone, dye, color = 0xffffff) {
    const a = (geo.index ? geo.toNonIndexed() : geo).attributes,
      tone = new T.Color(color)
    for (let i = 0; i < a.position.count; i++) {
      p.push(x + a.position.getX(i), y + a.position.getY(i), z + a.position.getZ(i))
      n.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i))
      c.push(tone.r, tone.g, tone.b)
      info.push(bone, dye, dye === 4 ? 1 : 0)
    }
  }
  const w = [1.1, 1.18, 1.04, 1.02][form],
    h = [0.96, 0.91, 0.84, 0.86][form]
  part(new T.CylinderGeometry(0.36, 0.56, 0.81, level === 2 ? 5 : 8), 0, 0.55, 0, 7, 2)
  part(new T.BoxGeometry(w, h, 0.96), 0, form === 1 ? 1.31 : 1.38, 0, 2, 1)
  if (form === 1) part(new T.BoxGeometry(0.92, 0.18, 0.77), 0, 1.83, -0.08, 2, 1)
  if (form === 2) part(new T.CylinderGeometry(0.07, 0.54, 0.52, 6), 0, 1.99, -0.09, 2, 1)
  if (form === 3) part(new T.BoxGeometry(0.91, 0.2, 0.75), 0, 1.83, 0, 2, 0, gilt)
  part(new T.PlaneGeometry(0.83, 0.68), 0, 1.37, 0.489, 2, 0, 0x0b0b1a)
  for (const s of signs) {
    part(new T.PlaneGeometry(0.117, 0.222), s * 0.18, 1.36, 0.5, 2, 4)
    part(new T.BoxGeometry(0.235, 0.28, 0.62), s * 0.28, 0.75, 0.29, 5, 1)
    if (level !== 2) part(new T.BoxGeometry(0.27, 0.22, 0.46), s * 0.19, 0.12, 0.07, s < 0 ? 3 : 4, 0, ink)
  }
  if (level === 0) {
    part(new T.BoxGeometry(0.82, 0.111, 0.8), 0, 0.79, 0, 1, 3)
    part(new T.BoxGeometry(0.33, 0.178, 0.22), 0, 0.82, 0.62, 6, 0, linen)
    part(new T.BoxGeometry(w + 0.018, 0.058, 1), 0, 1.78, 0, 2, 0, gilt)
    if (form === 3) part(new T.TorusGeometry(0.72, 0.032, 3, 12), 0, 1.61, -0.51, 2, 0, gilt)
  }
  for (const [key, values] of [
    ["position", p],
    ["normal", n],
    ["color", c],
    ["info", info],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(values, 3))
  return g
}
