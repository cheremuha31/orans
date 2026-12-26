// AI-Model: gpt-6.3-astra
import * as T from "../vendor/three.js"
import { bindings, capC, gilt, ink, lapis, leafD, leafG, leafL, linen, peacock, ruby, soil, woodD } from "./abbey.js"

// The old job counters, beds of plants and place settings are the source of
// truth. Only their appearance changes; no separate visual save is needed.
export function furnishings(
  { box, group, mesh, pillar, beam, diamond },
  S,
  pool,
  { rows, made, place12, wx, caps, pines, ground },
) {
  const cube = new T.BoxGeometry(),
    bud = new T.IcosahedronGeometry(1, 0),
    round = new T.CylinderGeometry(1, 1, 1, 8)
  const soilBed = pool(cube, 6, soil),
    leaves = pool(bud, 54 * 5, [leafD, leafG, leafL, leafG, leafL])
  const flowers = pool(bud, 54, [0xb283ef, 0x7854c7, 0xffd9c4]),
    hearts = pool(bud, 54, 0xb5dd6b)
  const wet = new T.Color(0x140f22),
    earth = new T.Color()
  function drawRow(b) {
    const r = rows.indexOf(b)
    soilBed.put(r, b.x, 0.16, b.z, 6.45, 0.13, 1.02)
    soilBed.tint(
      r,
      earth
        .set(soil)
        .lerp(wet, b.wet * 0.8)
        .getHex(),
    )
    b.grow.forEach((size, i) => {
      const n = r * 9 + i,
        x = b.x + (i - 4) * 0.71,
        z = b.z + 0.075 * Math.sin(i * 5),
        a = size * 0.85 + 0.21
      for (let j = 0; j < 5; j++) {
        const k = j * 1.257 + i,
          u = Math.sin(k),
          v = Math.cos(k),
          tall = b.type === 2
        leaves.put(
          n * 5 + j,
          x + u * 0.15 * a,
          0.23 + a * (tall ? 0.31 : 0.14),
          z + v * 0.15 * a,
          0.15 * a,
          (tall ? 0.46 : 0.26) * a,
          0.115 * a,
          k,
          tall ? 0.42 : 0.95,
        )
      }
      if (b.type === 0) hearts.put(n, x, 0.23 + 0.22 * a, z, 0.244 * a, 0.248 * a, 0.244 * a, i)
      if (b.type === 1) flowers.put(n, x, 0.24 + 0.42 * a, z, 0.144 * a, 0.31 * a, 0.145 * a, i, 0, 0.24 * Math.cos(i))
    })
  }
  const pages = pool(cube, 4, linen),
    seal = pool(round, 4, ruby),
    books = pool(cube, 30, bindings),
    spines = pool(cube, 30, gilt)
  const tallow = pool(new T.CylinderGeometry(0.73, 1, 1, 6), 18, [linen, 0xffc46b]),
    cord = pool(cube, 18, woodD)
  function drawWork() {
    for (let i = 0; i < 4; i++) {
      const x = -14.34 + 0.76 * i
      if (i < made.pages) {
        pages.put(i, x, 0.805, -5.7, 0.61, 0.025, 0.74, 0.07 * Math.cos(i))
        seal.put(i, x + 0.13, 0.827, -5.48, 0.069, 0.025, 0.069)
      } else {
        pages.hide(i)
        seal.hide(i)
      }
    }
    for (let i = 0; i < 30; i++) {
      const x = -15.6 + Math.floor(i / 10) * 2.05 + (i % 10) * 0.177,
        h = 0.35 + 0.035 * (i % 4)
      if (i < made.books) {
        books.put(i, x, 1.93 + h / 2, -13.34, 0.16, h, 0.43)
        spines.put(i, x, 1.85 + h, -13.117, 0.15, 0.04, 0.019)
      } else {
        books.hide(i)
        spines.hide(i)
      }
    }
    for (let i = 0; i < 18; i++) {
      const x = 11.94 + Math.floor(i / 6) * 1.35 + (i % 6) * 0.184,
        h = 0.51 + 0.084 * (i % 3)
      if (i < made.candles) {
        cord.put(i, x, 1.78, -1.15, 0.017, 0.18, 0.017)
        tallow.put(i, x, 1.71 - h / 2, -1.15, 0.071, h, 0.071)
      } else {
        cord.hide(i)
        tallow.hide(i)
      }
    }
  }
  const bowl = pool(new T.CylinderGeometry(1, 0.52, 1, 9), 12, lapis),
    rim = pool(round, 12, gilt),
    soup = pool(round, 12, 0xed6529)
  const cups = pool(round, 12, peacock),
    bread = pool(bud, 4, 0xd8882b),
    dish = pool(round, 4, lapis),
    fruit = pool(bud, 24, [ruby, 0xffae39, 0x793d69])
  function drawTable() {
    place12.forEach(({ x, z, s, bowl: on, soup: left }, i) => {
      if (!on) {
        for (const part of [bowl, rim, soup, cups]) part.hide(i)
        return
      }
      const v = z + s * 0.262
      bowl.put(i, x, 0.879, v, 0.202, 0.146, 0.202)
      rim.put(i, x, 0.951, v, 0.21, 0.026, 0.21)
      if (left > 0.03) soup.put(i, x, 0.97, v, 0.173 * left ** 0.4, 0.018, 0.173 * left ** 0.4)
      else soup.hide(i)
      cups.put(i, x + 0.341 * s, 0.915, v, 0.077, 0.21, 0.077)
    })
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1,
        z = i < 2 ? -7.2 : -11,
        on = place12.some((p, j) => p.bowl && j < 6 === i < 2),
        feast = on && wx.feast > 0.5
      const x = 12.7 + s * 0.48
      if (on) bread.put(i, 12.7 + s * 1.42, 0.89, z, 0.286, 0.123, 0.157)
      else bread.hide(i)
      if (feast) dish.put(i, x, 0.839, z, 0.239, 0.065, 0.239)
      else dish.hide(i)
      for (let j = 0; j < 6; j++) {
        const r = j === 5 ? 0 : 0.128
        if (feast)
          fruit.put(6 * i + j, x + r * Math.sin(j * 1.257), j === 5 ? 1.05 : 0.943, z + r * Math.cos(j * 1.257), 0.09)
        else fruit.hide(6 * i + j)
      }
    }
  }
  const frost = pool(cube, caps.length, 0xe8f0ff),
    snowy = pool(new T.CylinderGeometry(0.02, 1, 1, 7), pines.length * 4, 0xd4e7ff)
  const banks = pool(bud, 36, 0xdfedff),
    bare = ground.material.color.clone(),
    snow = new T.Color(0xbed4ef)
  let covered = -1
  function drawSnow(k) {
    if (Math.abs(covered - k) < 0.01 && (k === covered || (k > 0 && k < 1))) return
    covered = k
    ground.material.color.lerpColors(bare, snow, k)
    caps.forEach(([x, y, z, w, d], i) => frost.put(i, x, y + 0.061 * k, z, w, 0.13 * k, d))
    pines.forEach(([x, z, h], i) => {
      for (let j = 0; j < 4; j++) {
        const r = h * (0.205 - 0.037 * j) * k
        snowy.put(4 * i + j, x, h * (0.34 + 0.192 * j), z, r, h * 0.36 * k, r)
      }
    })
    for (let i = 0; i < 36; i++) {
      const r = (0.52 + 0.17 * Math.sin(i)) * k,
        s = i % 2 ? 1 : -1
      banks.put(i, s * (2 + (i % 9) * 0.7), -0.07, 8.04 + Math.floor(i / 9) * 1.66, r, 0.32 * k, 0.41 * k, i)
    }
    for (const p of [frost, snowy, banks]) p.m.visible = k > 0.02
  }
  // A miniature snow brother, including a cowl and the gardener's scarf.
  const man = group(S, 2.55, 0.14, 3.35)
  pillar(man, 0, 0.49, 0, 0.33, 1, 0.62, 0xf2f6ff)
  box(man, 0, 1.29, 0, 0.82, 0.76, 0.74, 0xe2eeff)
  box(man, 0, 1.26, 0.376, 0.622, 0.51, 0.04, ink)
  for (const s of [-1, 1]) {
    box(man, s * 0.136, 1.31, 0.41, 0.077, 0.157, 0.04, "ffd26b")
    beam(man, s * 0.34, 0.73, s * 0.72, 1.08, 0, 0.06, 0.06, woodD)
  }
  box(man, 0, 0.92, 0, 0.94, 0.17, 0.87, ruby)
  box(man, 0.24, 0.66, 0.47, 0.19, 0.53, 0.1, ruby)
  diamond(man, 0, 1.61, 0.4, 0.133, gilt)
  man.visible = false
  // Feast day has cloth standards at the gates instead of a cord across the faces.
  const standards = []
  for (const s of [-1, 1])
    for (const [x, z, y] of [
      [4.72, -4.24, 2.7],
      [3.46, -1.91, 2.2],
      [3.46, 4.95, 2.2],
      [8.8, 7.23, 1.9],
    ]) {
      const g = group(S, x * s, y, z)
      box(g, 0, -y / 2, 0, 0.05, y, 0.05, gilt)
      box(g, 0, 0, 0, 0.81, 0.06, 0.06, gilt)
      const flag = group(g, 0, 0, 0.05)
      box(flag, 0, -0.48, 0, 0.69, 0.98, 0.03, s === 1 ? ruby : lapis)
      diamond(flag, 0, -0.96, 0, 0.484, s === 1 ? ruby : lapis)
      diamond(flag, 0, -0.51, 0.026, 0.38, gilt)
      diamond(flag, 0, -0.51, 0.047, 0.246, ink)
      standards.push([g, flag])
    }
  function drawFeast(k, t) {
    standards.forEach(([g, flag], i) => {
      g.visible = k > 0.02
      g.scale.y = k
      flag.rotation.x = 0.18 * Math.sin(2 * t + i)
    })
  }
  const cat = group(S)
  cat.b = group(cat, 0, 0.25, 0)
  cat.h = group(cat.b, 0, 0.185, 0.28)
  cat.t = group(cat.b, 0, 0.04, -0.29)
  box(cat.b, 0, 0, 0, 0.31, 0.28, 0.63, ink)
  box(cat.b, 0, 0, 0.274, 0.25, 0.286, 0.13, linen)
  box(cat.h, 0, 0, 0, 0.415, 0.328, 0.315, ink)
  diamond(cat.h, 0, -0.079, 0.161, 0.122, linen)
  box(cat.h, 0, -0.044, 0.189, 0.059, 0.033, 0.016, 0xf09a88)
  cat.eyes = [-1, 1].map((s) => {
    pillar(cat.h, s * 0.128, 0.222, 0, 0.012, 0.192, 0.12, ink, 4).rotation.z = -s * 0.22
    for (let j = 0; j < 2; j++)
      box(cat.h, s * 0.165, -0.071 - j * 0.039, 0.179, 0.226, 0.011, 0.009, capC).rotation.z = -s * 0.19 * j
    return box(cat.h, s * 0.096, 0.023, 0.165, 0.065, 0.06, 0.019, "ffd455")
  })
  beam(cat.t, 0, 0, 0.14, 0.42, 0, 0.085, 0.086, ink)
  beam(cat.t, 0.14, 0.42, 0.06, 0.57, 0, 0.089, 0.09, linen)
  cat.l = [-1, 1].flatMap((s) =>
    [-1, 1].map((q) => box(cat, s * 0.096, 0.07, q * 0.197, 0.091, 0.17, 0.113, q > 0 ? linen : ink)),
  )
  const doves = Array.from({ length: 5 }, (_, i) => {
    const g = group(S),
      c = i % 2 ? 0xa9bbd3 : 0xffefdb
    mesh(g, bud, 0, 0.136, 0, c).scale.set(0.118, 0.148, 0.211)
    box(g, 0, 0.246, 0.132, 0.14, 0.14, 0.134, c)
    box(g, 0, 0.24, 0.22, 0.04, 0.04, 0.08, gilt)
    box(g, 0, 0.151, -0.193, 0.151, 0.04, 0.17, c).rotation.x = 0.31
    const w = [-1, 1].map((s) => {
      const q = group(g, s * 0.071, 0.177, 0)
      for (let k = 0; k < 3; k++)
        box(q, s * (0.1 + 0.023 * k), 0, 0.04 - k * 0.06, 0.195 + 0.044 * k, 0.035, 0.065, k === 2 ? 0x7586ab : c)
      return q
    })
    return {
      g,
      w,
      hx: -1.31 + i * 0.64,
      hz: 3.28 + (i % 2) * 0.62,
      px: [-5, 5, -1.25, 1.25, 5][i],
      py: i === 2 || i === 3 ? 1.8 : 4.95,
      pz: [-8.6, -8.6, -4.5, -4.5, -12.4][i],
      k: 0,
      up: 0,
      wait: 0,
      s: i * 1.7,
    }
  })
  return { drawRow, drawWork, drawTable, drawSnow, drawFeast, man, cat, doves }
}

// Local to the hand rig, so switching to the instanced crowd uses the same tools.
export function handwork({ group, box, pillar, beam, mesh }, hands) {
  const pieces = {}
  function tool(name, y = 0, z = 0.24) {
    return (pieces[name] = group(hands, 0, y, z))
  }
  const quill = tool("quill")
  beam(quill, 0, -0.12, 0.18, 0.51, 0, 0.022, 0.025, gilt)
  for (let i = 0; i < 5; i++)
    beam(quill, 0.033 * i, 0.18 + 0.064 * i, 0.033 * i + 0.098, 0.27 + 0.064 * i, 0, 0.061, 0.025, linen)
  const tome = tool("tome", 0.074)
  tome.rotation.x = 0.61
  for (const s of [-1, 1]) {
    const wing = group(tome)
    wing.rotation.z = s * 0.22
    box(wing, s * 0.209, -0.02, 0, 0.423, 0.063, 0.58, ruby)
    box(wing, s * 0.2, 0.042, 0, 0.396, 0.069, 0.532, linen)
    for (let i = 0; i < 5; i++) box(wing, s * 0.2, 0.081, 0.158 - 0.075 * i, i ? 0.26 : 0.16, 0.011, 0.018, i ? ink : ruby)
  }
  box(tome, 0.06, 0.077, 0.233, 0.032, 0.024, 0.23, gilt)
  const can = tool("can", 0.055, 0.31)
  pillar(can, 0, 0, 0, 0.186, 0.347, 0.222, peacock)
  pillar(can, 0, 0.163, 0, 0.2, 0.044, 0.2, gilt)
  const spout = pillar(can, 0, 0.078, 0.31, 0.031, 0.49, 0.063, gilt)
  spout.rotation.x = 1.11
  mesh(can, new T.TorusGeometry(0.173, 0.022, 4, 10), 0, 0.186, 0, gilt)
  for (let i = 0; i < 4; i++) box(can, (i - 1.5) * 0.039, -0.057 - 0.08 * (i % 3), 0.54, 0.02, 0.126, 0.02, "9de1fa")
  for (const [name, length] of [
    ["hoe", 1.52],
    ["broom", 1.43],
    ["ladle", 0.97],
  ]) {
    const g = tool(name, 0.04)
    pillar(g, 0, -0.065, 0, 0.027, length, 0.04, woodD, 6)
    pillar(g, 0, 0.28, 0, 0.038, 0.097, 0.04, gilt, 6)
  }
  box(pieces.hoe, 0, -0.809, 0.115, 0.27, 0.069, 0.29, ink).rotation.x = -0.29
  for (let i = -2; i <= 2; i++)
    beam(pieces.broom, 0.03 * i, -0.51, 0.082 * i, -0.81, 0, 0.079, 0.094, i % 2 ? gilt : 0xc5852d)
  box(pieces.broom, 0, -0.56, 0, 0.211, 0.081, 0.104, ruby)
  pillar(pieces.ladle, 0, -0.526, 0.091, 0.105, 0.1, 0.071, gilt)
  const bowl = tool("bowl", 0.026, 0.28)
  pillar(bowl, 0, 0, 0, 0.202, 0.147, 0.106, lapis)
  pillar(bowl, 0, 0.081, 0, 0.211, 0.031, 0.212, gilt)
  pillar(bowl, 0, 0.099, 0, 0.177, 0.014, 0.17, 0xed6529)
  const spoon = tool("spoon", 0.07, 0.265)
  box(spoon, 0, 0, 0, 0.034, 0.03, 0.27, gilt)
  pillar(spoon, 0, 0, 0.149, 0.067, 0.04, 0.039, gilt)
  const rack = tool("rack", 0.16, 0.291)
  box(rack, 0, 0, 0, 0.91, 0.067, 0.088, woodD)
  for (let i = 0; i < 5; i++) pillar(rack, (i - 2) * 0.177, -0.227, 0, 0.038, 0.438, 0.064, linen, 6)
  const wick = tool("wick", 0.26)
  wick.rotation.x = 0.28
  pillar(wick, 0, 0.19, 0, 0.034, 1.04, 0.042, gilt)
  pillar(wick, 0, 0.786, 0, 0.002, 0.164, 0.05, "ffb43a")
  const basket = tool("basket", -0.046, 0.328)
  pillar(basket, 0, 0, 0, 0.27, 0.244, 0.191, 0xaf6425)
  pillar(basket, 0, 0.102, 0, 0.28, 0.04, 0.28, gilt)
  for (let i = 0; i < 4; i++) pillar(basket, (i - 1.5) * 0.108, 0.163, 0, 0.064, 0.17, 0.088, i % 2 ? leafL : leafG, 6)
  return pieces
}
