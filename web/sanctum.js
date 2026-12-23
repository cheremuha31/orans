// AI-Model: gpt-6.3-astra, claude-opus-5-6
import * as THREE from "./vendor/three.js"
import { vigil as engraving } from "./vigil.js"
import { seals } from "./engraving.js"
import { procession, standards, ranks, publicFragment } from "./procession.js"

const TAU = Math.PI * 2
const { sin, cos, min, max, sqrt, abs } = Math
const clamp = (x, lo, hi) => min(hi, max(lo, x))

function randomSource(seed) {
  let n = seed
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

function texture(width, height, paint) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext("2d"), width, height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// Painted atmosphere behind the architecture, generated once.
function heaven() {
  return texture(2048, 1024, (c, w, h) => {
    const rng = randomSource(761)
    const x = w / 2, y = h * .32
    const sky = c.createRadialGradient(x, y, 1, x, y, h * .8)
    sky.addColorStop(0, "#fff4bc")
    sky.addColorStop(.09, "#ffdc81")
    sky.addColorStop(.18, "#e49339")
    sky.addColorStop(.3, "#8a4126")
    sky.addColorStop(.45, "#38202b")
    sky.addColorStop(.72, "#151420")
    sky.addColorStop(1, "#06090e")
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)

    c.save()
    c.translate(x, y)
    c.globalCompositeOperation = "screen"
    for (let i = 0; i < 330; i++) {
      const a = rng() * TAU
      const span = .002 + rng() ** 3 * .085
      const r = 160 + rng() * 710
      const g = c.createRadialGradient(0, 0, 40, 0, 0, r)
      g.addColorStop(0, `rgba(255,217,131,${.035 + rng() * .18})`)
      g.addColorStop(1, "rgba(244,170,90,0)")
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(cos(a) * r, sin(a) * r)
      c.lineTo(cos(a + span) * r, sin(a + span) * r)
      c.closePath()
      c.fill()
    }
    c.restore()

    // A luminous horizon behind the altar.
    c.save()
    c.globalCompositeOperation = "screen"
    const dawn = c.createRadialGradient(x, h * .57, 0, x, h * .57, h * .31)
    dawn.addColorStop(0, "rgba(255,231,133,.88)")
    dawn.addColorStop(.24, "rgba(255,157,42,.49)")
    dawn.addColorStop(1, "rgba(255,98,17,0)")
    c.fillStyle = dawn
    c.fillRect(0, 0, w, h)
    c.restore()

    // A distant forest of vertical ribs in the haze.
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 65; i++) {
        const dx = 155 + rng() * 820
        const bottom = h * (.53 + rng() * .18)
        const a = .04 + rng() * .15
        c.fillStyle = `rgba(5,12,19,${a})`
        c.fillRect(x + sign * dx, 0, 1 + rng() * 12, bottom)
        c.fillStyle = `rgba(255,213,142,${a * .7})`
        c.fillRect(x + sign * dx, 0, 1, bottom)
      }
    }
    for (let i = 0; i < 1700; i++) {
      const px = rng() * w, py = rng() * h
      const r = rng() ** 6 * 1.3 + .18
      c.fillStyle = `rgba(255,232,181,${rng() * .48})`
      c.fillRect(px, py, r, r)
    }
    const fog = c.createLinearGradient(0, h * .44, 0, h)
    fog.addColorStop(0, "rgba(12,14,18,0)")
    fog.addColorStop(.55, "rgba(8,10,14,.72)")
    fog.addColorStop(1, "#07090d")
    c.fillStyle = fog
    c.fillRect(0, 0, w, h)
  })
}

function stone() {
  const map = texture(512, 512, (c, w, h) => {
    const rng = randomSource(102)
    c.fillStyle = "#868079"
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 2900; i++) {
      const x = rng() * w, y = rng() * h
      c.fillStyle = rng() > .5 ? "rgba(249,230,191,.08)" : "rgba(3,10,18,.12)"
      c.fillRect(x, y, 1 + rng() ** 4 * 36, 1 + rng() * 3)
    }
    for (let i = 0; i < 45; i++) {
      c.strokeStyle = "rgba(14,20,23,.16)"
      c.lineWidth = rng() + .3
      c.beginPath()
      let x = rng() * w, y = rng() * h
      c.moveTo(x, y)
      for (let j = 0; j < 12; j++) {
        x += rng() * 12 - 4
        y += rng() * 7 - 3
        c.lineTo(x, y)
      }
      c.stroke()
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

// The dark core has a hot limb and a hand-drawn-looking luminous eye.
// All coordinates are in view space so that the gaze meets the viewer.
function eyeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      life: { value: 0 },
    },
    vertexShader: `
      varying vec3 n;
      varying vec3 p;
      void main() {
        n = normalize(normalMatrix * normal);
        p = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 n;
      varying vec3 p;
      uniform float time;
      uniform float life;

      float hash(vec2 q) {
        return fract(sin(dot(q,vec2(127.1,311.7))) * 43758.5453);
      }
      float noise(vec2 q) {
        vec2 i = floor(q);
        vec2 f = fract(q);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float line(float d, float w) {
        return 1.-smoothstep(w,w+.008,abs(d));
      }
      void main() {
        vec3 N = normalize(n);
        vec2 q = N.xy;
        float z = max(0.,N.z);
        float a = atan(q.y,q.x);
        float r = length(q);
        float grain = noise(p.xy*39. + p.z*7.);
        float marbling = noise(p.xy*4. + vec2(grain*.15,time*.018));
        vec3 gold = vec3(1.,.46,.105);
        vec3 white = vec3(1.,.86,.48);
        vec3 col = vec3(.003,.005,.009);
        col += vec3(.014,.019,.024) * (marbling*.8+grain*.18);
        float rim = pow(1.-z,2.7);
        col += gold*rim*(.8+.35*marbling);
        col += white*pow(1.-z,10.)*2.;

        float iris = length(vec2(q.x,q.y-.014));
        float arch = .31*(1.-pow(min(abs(q.x)/.78,1.),1.65));
        float lid = abs(q.y-.014)-arch;
        float gate = 1.-smoothstep(.76,.79,abs(q.x));
        float inside = (1.-smoothstep(-.006,.007,lid))*gate;
        col += gold * exp(-abs(lid)*27.) * gate * .48;
        col += white * line(lid,.009) * gate * 1.6;
        col += gold * line(abs(q.y-.014)-arch*1.24-.032,.004)
               * (1.-smoothstep(.62,.77,abs(q.x))) * .6;

        float angle = atan(q.y-.014,q.x);
        float stria = .5+.5*sin(angle*81.+noise(q*18.)*3.+time*.08);
        float disc = 1.-smoothstep(.283,.292,iris);
        vec3 irisColor = mix(gold,white,stria*.58);
        irisColor *= .43+.4*stria+.16*sin(iris*185.);
        col = mix(col,irisColor,disc*inside);
        col += white*line(iris-.281,.009)*inside*1.7;
        col += gold*line(iris-.22,.004)*inside;
        float pupil = length(vec2(q.x*2.3,q.y-.014));
        col = mix(col,vec3(.002,.002,.003),
                  (1.-smoothstep(.151,.16,pupil))*inside);
        col += white*line(pupil-.159,.004)*inside;
        col += white*exp(-70.*length(q-vec2(-.039,.103)))*2.;
        col += gold*(.12+life*.35)*exp(-iris*5.)*inside;

        float marks = step(.91,fract((a+3.14159265)*36./3.14159265));
        col += gold*(line(r-.895,.0025)*.38
                    + marks*step(.865,r)*step(r,.888)*.24);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

// Radius profiles, with a displaced crown for the bowed hood.
function garment(profile, folds, depth, segments = 20) {
  const positions = [], indices = [], uv = []
  for (let j = 0; j < profile.length; j++) {
    const [y, radius, shift, pleat] = profile[j]
    for (let i = 0; i <= segments; i++) {
      const a = TAU * i / segments
      const r = radius * (1 + pleat * cos(a * folds + y * 1.6))
      positions.push(sin(a) * r, y, cos(a) * r * depth + shift)
      uv.push(i / segments, j / (profile.length - 1))
      if (i && j) {
        const k = j * (segments + 1) + i
        indices.push(k - segments - 2, k - segments - 1, k,
          k - segments - 2, k, k - 1)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function glowTexture() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, "rgba(255,247,193,1)")
    g.addColorStop(.1, "rgba(255,203,106,.8)")
    g.addColorStop(.32, "rgba(255,152,40,.25)")
    g.addColorStop(1, "rgba(255,111,14,0)")
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

function makeBatch(parent, geometry, material, capacity) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity)
  mesh.count = 0
  mesh.frustumCulled = false
  parent.add(mesh)
  return mesh
}

const dummy = new THREE.Object3D()
function put(mesh, x, y, z, sx, sy, sz, ry = 0, rz = 0, rx = 0) {
  dummy.position.set(x, y, z)
  dummy.scale.set(sx, sy, sz)
  dummy.rotation.set(rx, ry, rz)
  dummy.updateMatrix()
  mesh.setMatrixAt(mesh.count++, dummy.matrix)
}

function finish(...meshes) {
  for (const m of meshes) {
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
}

function world(renderer, overlay, host, inspect, describe) {
  const view = new THREE.Scene()
  const focal = 1.18
  const camera = new THREE.PerspectiveCamera(
    2 * Math.atan(.5 / focal) * 180 / Math.PI, 1, .1, 100
  )
  camera.position.set(0, 6, 22)
  const ambient = new THREE.HemisphereLight(0xb7cedd, 0x30231c, .77)
  const key = new THREE.DirectionalLight(0xffdaa0, 2.2)
  key.position.set(-5, 13, -8)
  const fill = new THREE.DirectionalLight(0x9aaec3, .71)
  fill.position.set(4, 5, 10)
  const holy = new THREE.PointLight(0xffab4c, 235, 33, 2)
  holy.position.set(0, 10, -4)
  view.add(ambient, key, fill, holy)
  view.fog = new THREE.FogExp2(0x3c2022, .017)

  const sky = heaven()
  view.background = sky
  const rock = stone()
  const cube = new THREE.BoxGeometry()
  const darkStone = new THREE.MeshStandardMaterial({
    color: 0x343445, roughness: .89, map: rock,
  })
  const paleStone = new THREE.MeshStandardMaterial({
    color: 0x75605c, roughness: .73, map: rock,
  })
  const gilt = new THREE.MeshStandardMaterial({
    color: 0xd69b4e, metalness: .48, roughness: .36,
    emissive: 0x462207, emissiveIntensity: .6,
  })
  const bright = new THREE.MeshBasicMaterial({ color: 0xffdb85, fog: false })
  const bronze = new THREE.MeshStandardMaterial({
    color: 0x986431, metalness: .45, roughness: .5,
    emissive: 0x321500,
  })

  const ribs = makeBatch(view, cube, darkStone, 300)
  const mouldings = makeBatch(view, cube, paleStone, 300)
  const fillets = makeBatch(view, cube, gilt, 400)
  const steps = makeBatch(view, cube, darkStone, 100)
  const treads = makeBatch(view, cube, paleStone, 100)
  const inlay = makeBatch(view, cube, bronze, 200)
  const carpet = makeBatch(view, cube, new THREE.MeshStandardMaterial({
    color: 0x971828, emissive: 0x39040a, roughness: .94,
  }), 100)
  const embroidery = makeBatch(view, cube, gilt, 200)
  standards(view)

  // Fluted piers form two receding colonnades.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = 9 - i * 3.55
      const x = sign * (8.7 + i * .16)
      const width = 1.02 + i * .012
      put(ribs, x, 10, z, width, 23, 1.38)
      for (let j = -2; j <= 2; j++) {
        put(mouldings, x + j * .182, 10, z + .73, .105, 22, .19)
      }
      for (const side of [-1, 1]) {
        put(fillets, x + side * .5, 10, z + .725, .025, 22, .04)
      }
      for (const [y, w, h] of [[.45, 1.65, .9], [1.02, 1.47, .22],
        [1.22, 1.25, .15], [12, 1.32, .22], [12.35, 1.65, .32]]) {
        put(mouldings, x, y, z, w, h, w + .2)
      }
      put(fillets, x, 1.13, z, 1.55, .045, 1.72)
      put(fillets, x, 12.17, z, 1.55, .055, 1.75)
      // Narrow votive slits on the aisle side of each pier.
      put(fillets, x - sign * .53, 6.8, z + .05, .055, 7.8, .13)
    }
  }

  // A high, broken arch framing the sky.
  const arch = new THREE.Group()
  view.add(arch)
  const voussoirs = makeBatch(arch, cube, darkStone, 140)
  const edges = makeBatch(arch, cube, gilt, 160)
  for (let i = 0; i < 55; i++) {
    const a = Math.PI * (i + .5) / 55
    for (const r of [10.25, 11.1]) {
      put(voussoirs, cos(a) * r, 6.6 + sin(a) * r, -12,
        .79, r * Math.PI / 55 * .965, 1.3, 0, a)
    }
    for (const r of [9.78, 10.73, 11.58]) {
      if (edges.count >= 160) break
      put(edges, cos(a) * r, 6.6 + sin(a) * r, -11.31,
        .06, r * Math.PI / 55, .12, 0, a)
    }
  }
  finish(ribs, mouldings, fillets, voussoirs, edges)

  // Celestial mechanism.
  const instrument = new THREE.Group()
  instrument.position.set(0, 6 + .18 * 28 / focal, -6)
  view.add(instrument)
  const eye = eyeMaterial()
  const core = new THREE.Mesh(new THREE.SphereGeometry(2.52, 64, 40), eye)
  instrument.add(core)

  function ring(parent, radius, thickness, material, x = 0, y = 0) {
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(radius, thickness, 6, 128), material
    )
    torus.rotation.set(x, y, 0)
    parent.add(torus)
    return torus
  }

  const wheel = new THREE.Group()
  instrument.add(wheel)
  ring(wheel, 2.86, .036, bright)
  ring(wheel, 2.97, .025, bronze)
  ring(wheel, 3.08, .018, gilt)
  ring(wheel, 4.48, .04, gilt)
  ring(wheel, 4.61, .018, bright)
  ring(wheel, 5.07, .032, gilt)
  ring(wheel, 5.17, .015, bright)

  const rays = makeBatch(wheel, cube, gilt, 280)
  const engravingLines = makeBatch(wheel, cube, bright, 250)
  for (let i = 0; i < 240; i++) {
    const a = TAU * i / 240
    const l = i % 15 === 0 ? 1.22 : i % 5 === 0 ? .79 : .16 + .24 * (1 + cos(a * 16))
    const r = 3.13 + l / 2
    put(rays, cos(a) * r, sin(a) * r, -.06,
      l, i % 15 === 0 ? .059 : .023, .045, 0, a)
    const mark = i % 5 ? .065 : .17
    put(engravingLines, cos(a) * 4.81, sin(a) * 4.81, .01,
      mark, .016, .024, 0, a)
  }
  finish(rays, engravingLines)

  const orbits = new THREE.Group()
  instrument.add(orbits)
  const orbitA = ring(orbits, 3.91, .063, gilt, .61, .23)
  const orbitB = ring(orbits, 4.16, .045, bright, -.55, -.34)
  const orbitC = ring(orbits, 3.69, .035, bronze, .26, -.72)
  const jewels = makeBatch(orbits, new THREE.OctahedronGeometry(.125), bright, 16)
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8
    put(jewels, cos(a) * 3.91, sin(a) * 3.91, 0, .7, 1.9, .7, 0, a - Math.PI / 2)
  }
  finish(jewels)

  // Very thin suspended chains and the needle below the eye.
  const chains = makeBatch(instrument, cube, bronze, 40)
  for (let j = 0; j < 11; j++) {
    const x = (j - 5) * .82
    const y = sqrt(5.17 ** 2 - x ** 2)
    put(chains, x, y + 5, -.2, .018, 10, .018)
  }
  put(chains, 0, -5.95, 0, .045, 1.6, .045)
  finish(chains)
  const needle = new THREE.Mesh(new THREE.OctahedronGeometry(.23), bright)
  needle.position.set(0, -6.72, 0)
  needle.scale.set(.6, 2, .6)
  instrument.add(needle)

  const congregation = procession(view, makeBatch, put, finish)
  const shadows = makeBatch(view, new THREE.CircleGeometry(1, 14),
    new THREE.MeshBasicMaterial({
      color: 0x030609, transparent: true, opacity: .64, depthWrite: false,
    }), 500)
  const fire = makeBatch(view, new THREE.OctahedronGeometry(1), bright, 500)
  const amber = glowTexture()
  const lights = makeBatch(view, new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: amber, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    }), 500)

  // Local bloom, rendered at the light sources rather than over the UI.
  const radiance = new THREE.Sprite(new THREE.SpriteMaterial({
    map: amber, color: 0xffaf49, opacity: .53,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }))
  radiance.position.set(0, 0, -.65)
  radiance.scale.set(17, 17, 1)
  instrument.add(radiance)

  const altar = new THREE.Sprite(new THREE.SpriteMaterial({
    map: amber, color: 0xffba58, opacity: .77,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }))
  altar.position.set(0, 3.7, -7.5)
  altar.scale.set(15, 8, 1)
  view.add(altar)

  // Suspended dust is one draw call.
  const rng = randomSource(917)
  const dustGeo = new THREE.BufferGeometry()
  const dustPositions = new Float32Array(640 * 3)
  for (let i = 0; i < dustPositions.length; i += 3) {
    dustPositions[i] = (rng() - .5) * 29
    dustPositions[i + 1] = rng() * 18
    dustPositions[i + 2] = -15 + rng() * 25
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3))
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffd694, size: .047, opacity: .66, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  view.add(dust)

  const ctx = overlay.getContext("2d")
  const paths = Object.fromEntries(Object.entries(seals).map(([id, d]) => [id, new Path2D(d)]))
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const pointer = { x: 0, y: 0, dx: 0, dy: 0 }
  let pulse = 0, amenAt = -100, lastAmen = null
  let leadId = null
  let fragment = "", fragmentAt = 0
  const color = new THREE.Color()
  const point = new THREE.Vector3()
  let width = 0, height = 0, half = 0, ratio = 1
  let data = null, online = false, hover = null
  let seats = [], medallions = [], seatCount = -1
  let frame = 0, last = 0, clock = 0, dirty = true
  let sphereScale = 1, cameraMotion = 0
  let liveCount = 0
  const motions = new Map()

  function layout(count) {
    seatCount = count
    seats = []
    const aspect = width / height
    const available = min(1.3, aspect * .91)
    const { rows, counts: rowCounts } = ranks(count, aspect)
    const back = .635
    const front = .921
    const yBack = 6 - (back - .5) * 28 / focal
    const yFront = 6 - (front - .5) * 14 / focal
    const architecture = (u) => ({
      depth: 28 - 14 * u,
      y: yBack + (yFront - yBack) * u,
    })

    steps.count = treads.count = inlay.count = 0
    carpet.count = embroidery.count = 0
    const stairRows = max(9, rows > 1 ? (rows - 1) * 2 + 1 : 9)
    for (let i = 0; i < stairRows; i++) {
      const u = i / max(stairRows - 1, 1)
      const { depth, y } = architecture(u)
      const z = 22 - depth
      const span = 14 / max(stairRows - 1, 1)
      put(steps, 0, y - 2.5, z, 29, 5, span + .025)
      put(treads, 0, y - .044, z, 29, .082, span + .018)
      put(inlay, 0, y - .03, z + span / 2 + .015, 28, .028, .035)
      const aisle = min(1.14, available * 1.18)
      put(carpet, 0, y + .012, z, aisle * 2, .018, span + .002)
      for (const sign of [-1, 1]) {
        put(inlay, sign * aisle, y + .028, z, .031, .014, span)
        put(inlay, sign * (aisle - .082), y + .028, z, .015, .014, span)
        put(embroidery, sign * aisle * .5, y + .026,
          z + span * .5, aisle, .016, .025)
      }
    }
    put(steps, 0, yFront - 2.74, 12, 32, 5.3, 8)
    finish(steps, treads, inlay, carpet, embroidery)

    for (let row = 0; row < rows; row++) {
      const n = rowCounts[row]
      const u = rows === 1 ? .5 : row / (rows - 1)
      const stair = Math.round(u * (stairRows - 1))
      const v = stair / (stairRows - 1)
      const { depth, y } = architecture(v)
      const z = 22 - depth
      const aisle = min(1.14, available * 1.18)
      const halfSpan = min(7.25, available * depth / (2 * focal))
      const wing = Math.ceil(n / 2)
      const pitch = min(2.15, (halfSpan - aisle) / max(1, wing))
      const size = min(
        pitch * .96,
        (rows <= 2 ? .172 : .063 + .094 * u ** 1.55) * depth / focal,
        rows > 8 ? 18 / rows : 2.08
      )
      for (let j = 0; j < n; j++) {
        const side = j % 2 ? 1 : -1
        const lane = Math.floor(j / 2)
        const stagger = row % 2 ? .10 : -.035
        const x = n === 1 ? 0 :
          side * (aisle + pitch * (lane + .54 + stagger))
        const turn = Math.atan2(x, max(7, z + 11)) * .83
        const s = size * (.97 + .055 * sin((j + row * 11) * 2.37))
        seats.push({
          x, y, z, s, turn, row, u,
          sx: 0, sy: 0, h: 0,
        })
      }
    }
    shadows.count = 0
    for (const p of seats) {
      put(shadows, p.x, p.y + .009, p.z + p.s * .12,
        p.s * .5, p.s * .4, 1, 0, 0, -Math.PI / 2)
    }
    finish(shadows)
    hover = null
    describe(null, half)
  }

  function resize() {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    half = 500 * width / height
    ratio = min(devicePixelRatio || 1, 1.35, sqrt(1350000 / (width * height)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    const overlayRatio = min(devicePixelRatio || 1, 2, sqrt(2400000 / (width * height)))
    overlay.width = Math.round(width * overlayRatio)
    overlay.height = Math.round(height * overlayRatio)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    sphereScale = min(1, camera.aspect / .58)
    instrument.scale.setScalar(sphereScale)
    const visible = min(1, camera.aspect / 2)
    sky.repeat.set(visible, 1)
    sky.offset.set((1 - visible) / 2, 0)
    sky.needsUpdate = true
    if (data) layout(data.agents.length)
    invalidate()
  }

  function projected(x, y, z) {
    point.set(x, y, z).project(camera)
    return { x: point.x * half, y: (1 - point.y) * 500 }
  }

  function actors(t, now) {
    congregation.begin(pulse)
    fire.count = lights.count = 0
    liveCount = 0
    for (let i = 0; i < seats.length; i++) {
      const p = seats[i], a = data.agents[i]
      const on = online && a.phase !== "waiting"
      const speaking = online && a.phase === "praying"
      if (on) liveCount++
      const age = now - (a.lastPrayer?.at || 0)
      const tail = reduced.matches || a.lastPrayer?.personal ?
        0 : clamp(1 - age / 3300, 0, 1)
      const soon = online && a.nextPrayerAt && !reduced.matches ?
        clamp(1 - (a.nextPrayerAt - now) / 4500, 0, 1) : 0
      const active = on ? 1 : max(tail, soon * .32, hover?.id === a.id ? .85 : 0)

      let motion = motions.get(a.id)
      if (!motion) {
        motion = { lift: speaking ? 1 : 0, at: t }
        motions.set(a.id, motion)
      }
      const delta = clamp(t - motion.at, 0, .1)
      motion.at = t
      const target = speaking ? 1 : on ? .22 : 0
      motion.lift = reduced.matches ? target :
        motion.lift + clamp(target - motion.lift, -delta * .86, delta * 1.23)
      const lift = motion.lift ** 2 * (3 - 2 * motion.lift)
      const breathe = reduced.matches ? 0 : sin(t * 1.12 + a.id * 2.17) * .011
      const bow = !on && tail ? .13 * sin(tail * Math.PI) : 0
      const s = p.s
      const vertical = s * (1 + breathe - bow + lift * .06)
      const y = p.y + .015
      congregation.person(
        p, a.id, lift, active, vertical,
        seats.length <= 120 || p.u > .70 || on || hover?.id === a.id
      )

      const feet = projected(p.x, y, p.z)
      const head = projected(p.x, y + vertical * 1.177, p.z - .15 * s)
      p.sx = feet.x
      p.sy = feet.y
      p.h = max(4, feet.y - head.y)
      p.headX = head.x
      p.headY = head.y
      p.id = a.id
      p.active = active
      p.on = on && !a.personal
      p.tail = tail
      p.lift = lift
      if (active > .03) {
        const flame = s * (.045 + .037 * active)
        const fy = y + vertical * 1.39
        put(fire, p.x, fy, p.z - .08 * s, flame * .47, flame * 1.35, flame * .47)
        const gl = s * (.87 + active * .80)
        put(lights, p.x, fy, p.z + .09 * s, gl, gl, 1)
        color.setRGB(active, active * .85, active * .54)
        lights.setColorAt(lights.count - 1, color)
      }
    }
    congregation.end()
    finish(fire, lights)
  }

  function sealPositions() {
    const origin = projected(0, instrument.position.y, instrument.position.z)
    const rim = projected(5.1 * sphereScale, instrument.position.y, instrument.position.z)
    const radius = abs(rim.x - origin.x)
    const scale = clamp(radius / 211, .65, 1.3)
    medallions = data.spheres.map((s, i) => {
      const a = (i + .5) * TAU / data.spheres.length - Math.PI / 2
      return {
        x: origin.x + cos(a) * radius,
        y: origin.y + sin(a) * radius,
        sphere: s.id,
        enabled: s.enabled,
        size: 15.5 * scale,
      }
    })
  }

  function overlayPaint(t) {
    const c = ctx
    const scale = overlay.height / 1000
    c.setTransform(scale, 0, 0, scale, overlay.width / 2, 0)
    c.clearRect(-half - 2, -2, half * 2 + 4, 1004)
    const busy = new Set()
    const center = projected(0, instrument.position.y, instrument.position.z)
    const eyeRadius = abs(projected(
      2.52 * sphereScale, instrument.position.y, instrument.position.z
    ).x - center.x)
    if (pulse > .002) {
      const elapsed = t - amenAt
      const radius = eyeRadius * (1.1 + elapsed * 2.4)
      c.save()
      // Fades out as it reaches the spheres.
      c.globalAlpha = pulse * .7 * clamp((2.3 - radius / eyeRadius) / .7, 0, 1)
      c.strokeStyle = "#ffda80"
      c.lineWidth = 1.4
      c.beginPath()
      c.arc(center.x, center.y, radius, 0, TAU)
      c.stroke()
      c.globalAlpha *= .46
      c.lineWidth = 5
      c.stroke()
      c.restore()
    }
    const targets = new Map(medallions.map((m) => [m.sphere, m]))
    for (let i = 0; i < seats.length; i++) {
      const p = seats[i], a = data.agents[i]
      if (!p.on && !p.tail) continue
      const sphere = p.on ? a.sphere : a.lastPrayer?.sphere
      const m = targets.get(sphere)
      if (!m) continue
      if (p.on) busy.add(sphere)
      const strength = (p.on ? 1 : p.tail) * min(1, 6 / max(1, liveCount))
      const x = p.headX, y = p.headY - p.h * .12
      const cx = x * 1.12, cy = (m.y + y) * .5 - 65
      c.save()
      c.beginPath()
      c.rect(-half - 3, -3, half * 2 + 6, 1006)
      c.moveTo(center.x + eyeRadius * 1.06, center.y)
      c.arc(center.x, center.y, eyeRadius * 1.06, 0, TAU)
      c.clip("evenodd")
      c.globalAlpha = strength
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(cx, cy, m.x, m.y)
      c.strokeStyle = "rgba(255,176,68,.45)"
      c.lineWidth = 1.4
      c.stroke()
      c.strokeStyle = "rgba(255,237,164,.8)"
      c.lineWidth = .48
      c.stroke()
      if (p.on && liveCount < 35 && !reduced.matches) {
        c.fillStyle = "#fff4bd"
        for (let j = 0; j < 3; j++) {
          const u = (t * .35 + j / 3 + i * .13) % 1
          const v = 1 - u
          const px = v * v * x + 2 * u * v * cx + u * u * m.x
          const py = v * v * y + 2 * u * v * cy + u * u * m.y
          c.beginPath()
          c.arc(px, py, 1.6, 0, TAU)
          c.fill()
        }
      }
      c.restore()
    }
    c.globalAlpha = 1

    // One voice at a time. Never retain a private or finished utterance.
    const speakers = data.agents.filter((a) =>
      online && a.phase === "praying" && !a.personal && a.by &&
      typeof a.words === "string" && a.words.trim()
    )
    const lead = speakers.find((a) => a.id === leadId) || speakers[0]
    if (!lead || lead.id !== leadId) {
      leadId = lead?.id ?? null
      fragment = ""
      fragmentAt = t
    }
    if (lead && !reduced.matches) {
      const p = seats.find((s) => s.id === lead.id)
      if (!fragment || t - fragmentAt > 2.85) {
        fragment = publicFragment(lead)
        fragmentAt = t
      }
      if (p && fragment) {
        const u = clamp((t - fragmentAt) / 2.85, 0, 1)
        const rise = u * u * (3 - 2 * u)
        const destY = center.y + eyeRadius * 1.33
        const y = (p.headY - p.h * .24) * (1 - rise) + destY * rise
        const x = p.headX * (1 - rise) + center.x * rise
        const size = clamp(31 * 850 / height, 24, 46)
        c.save()
        c.font = `italic ${size}px Georgia, "Times New Roman", serif`
        c.textAlign = "center"
        c.textBaseline = "middle"
        const limit = min(half * 1.6, 520)
        const w = min(limit, c.measureText(fragment).width)
        const px = clamp(x, -half + w * .5 + 12, half - w * .5 - 12)
        c.globalAlpha = sin(Math.PI * u) ** .65
        c.lineWidth = 3.2
        c.strokeStyle = "rgba(29,10,12,.87)"
        c.strokeText(fragment, px, y, limit)
        c.fillStyle = "#fff0b5"
        c.shadowColor = "#ff9d2c"
        c.shadowBlur = 6
        c.fillText(fragment, px, y, limit)
        c.restore()
      }
    }
    for (const m of medallions) {
      const hot = busy.has(m.sphere) || hover?.sphere === m.sphere
      c.save()
      c.translate(m.x, m.y)
      const s = m.size / 16
      c.scale(s, s)
      c.beginPath()
      c.arc(0, 0, 16, 0, TAU)
      c.fillStyle = hot ? "#ffdc8b" : "#211a17"
      c.fill()
      c.lineWidth = hot ? 2.65 : 1.65
      c.strokeStyle = hot ? "#fff2bf" : "#dead63"
      c.stroke()
      c.beginPath()
      c.arc(0, 0, 13.3, 0, TAU)
      c.lineWidth = .65
      c.strokeStyle = hot ? "#855023" : "#83562c"
      c.stroke()
      c.strokeStyle = hot ? "#382114" : m.enabled ? "#ffe1a1" : "#8e785c"
      c.lineWidth = 1.6
      c.lineCap = c.lineJoin = "round"
      if (paths[m.sphere]) c.stroke(paths[m.sphere])
      c.restore()
    }
    if (hover?.id) {
      const p = seats.find((s) => s.id === hover.id)
      if (p) {
        c.beginPath()
        c.ellipse(p.sx, p.sy, p.h * .44, p.h * .11, 0, 0, TAU)
        c.strokeStyle = "#ffda8d"
        c.lineWidth = 1.4
        c.stroke()
      }
    }
  }

  function invalidate() {
    dirty = true
    if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function paint(ms) {
    frame = 0
    if (document.hidden || !width || !height || !data) return
    if (!reduced.matches) frame = requestAnimationFrame(paint)
    const interval = seats.length > 200 ? 24 : 15
    if (!dirty && ms - last < interval) return
    const dt = last ? min(.08, (ms - last) / 1000) : 0
    last = ms
    dirty = false
    if (!reduced.matches) clock += dt
    const t = reduced.matches ? 0 : clock
    const ease = 1 - Math.exp(-dt * 3.2)
    pointer.dx += (pointer.x - pointer.dx) * ease
    pointer.dy += (pointer.y - pointer.dy) * ease
    const intro = reduced.matches ? 0 : (1 - clamp(t / 4.2, 0, 1)) ** 3
    cameraMotion = reduced.matches ? 0 :
      sin(t * .135) * .53 + pointer.dx * .67 - intro * .84
    camera.position.x = cameraMotion
    camera.position.y = 6 + (reduced.matches ? 0 :
      sin(t * .17) * .075 + pointer.dy * .17 + intro * .49)
    camera.position.z = 22 + intro * 2.55 +
      (reduced.matches ? 0 : sin(t * .095) * .14)
    camera.lookAt(0, 6, -6)
    camera.updateMatrixWorld()

    wheel.rotation.z = t * .012
    orbits.rotation.z = -.14 - t * .027
    orbitA.rotation.y = .23 + .12 * sin(t * .13)
    orbitB.rotation.x = -.55 + .13 * sin(t * .11)
    orbitC.rotation.y = -.72 + .18 * sin(t * .15)
    dust.position.y = sin(t * .13) * .34
    dust.rotation.y = t * .008
    needle.rotation.y = t * .18
    eye.uniforms.time.value = t

    const elapsed = t - amenAt
    pulse = reduced.matches || elapsed < 0 || elapsed > 2.6 ? 0 :
      sin(Math.PI * elapsed / 2.6) * Math.exp(-elapsed * .63)
    actors(t, Date.now())
    const intensity = min(1, liveCount * .3)
    eye.uniforms.life.value = intensity + pulse * 1.5
    holy.intensity = 265 + intensity * 95 + sin(t * .7) * 8 + pulse * 260
    radiance.material.opacity = .53 + intensity * .075 + pulse * .33
    altar.material.opacity = .64 + intensity * .12 + pulse * .22
    key.intensity = 2.2 + pulse * 1.15
    sealPositions()
    renderer.render(view, camera)
    overlayPaint(t)
  }

  function hit(e) {
    const rect = overlay.getBoundingClientRect()
    const x = (e.clientX - rect.left) * 1000 / rect.height - half
    const y = (e.clientY - rect.top) * 1000 / rect.height
    const touch = e.pointerType === "touch"
    let nearest = null, distance = Infinity
    for (const m of medallions) {
      const d = Math.hypot(m.x - x, m.y - y)
      if (d < max(m.size * 1.2, touch ? 24 : 16) && d < distance) {
        nearest = m
        distance = d
      }
    }
    if (nearest) return nearest
    distance = Infinity
    for (let i = seats.length - 1; i >= 0; i--) {
      const p = seats[i]
      const dx = abs(p.sx - x), dy = abs(p.sy - p.h * .5 - y)
      const w = max(p.h * .4, touch ? 12 : 4)
      const h = max(p.h * .56, touch ? 13 : 5)
      const d = (dx / w) ** 2 + (dy / h) ** 2
      if (d <= 1 && d < distance) {
        distance = d
        nearest = { id: p.id, x: p.sx, y: p.sy, size: p.h }
      }
    }
    return nearest
  }

  function over(item) {
    hover = item
    overlay.style.cursor = item ? "pointer" : ""
    describe(item, half)
    invalidate()
  }
  overlay.onpointermove = (e) => {
    if (e.pointerType !== "mouse") return
    const rect = overlay.getBoundingClientRect()
    pointer.x = clamp((e.clientX - rect.left) / rect.width * 2 - 1, -1, 1)
    pointer.y = clamp((e.clientY - rect.top) / rect.height * 2 - 1, -1, 1)
    over(hit(e))
  }
  overlay.onpointerleave = () => {
    pointer.x = pointer.y = 0
    over(null)
  }
  overlay.onclick = (e) => {
    const item = hit(e)
    over(null)
    if (item) inspect(item)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(host)
  reduced.addEventListener("change", () => {
    last = 0
    invalidate()
  })
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame) {
      cancelAnimationFrame(frame)
      frame = 0
      fragment = ""
      amenAt = -100
    }
    last = 0
    invalidate()
  })
  resize()

  return (next, connected) => {
    const newest = next.recent?.find((p) => !p.personal && p.by && p.text?.trim())
    if (connected && online && newest && newest.id !== lastAmen &&
        !document.hidden && !reduced.matches && clock - amenAt > 1.65) {
      amenAt = clock
    }
    lastAmen = newest?.id ?? null
    data = next
    online = connected
    if (width && height && seatCount !== next.agents.length) {
      layout(next.agents.length)
      const ids = new Set(next.agents.map((a) => a.id))
      for (const id of motions.keys()) if (!ids.has(id)) motions.delete(id)
    }
    if (!connected) {
      motions.clear()
      fragment = ""
      leadId = null
      amenAt = -100
    }
    invalidate()
  }
}

export function vigil(scene, inspect, describe) {
  // Leave both original canvases untouched until WebGL has initialized.
  const canvas = document.createElement("canvas")
  let renderer
  try {
    const context = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    })
    if (!context) return engraving(scene, inspect, describe)
    renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true })
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.setClearColor(0x090b10)
    const update = world(renderer, scene.querySelector("#choir"), scene, inspect, describe)
    canvas.id = "nave"
    scene.querySelector("#nave").replaceWith(canvas)
    scene.classList.add("dimensional")
    return update
  } catch (error) {
    console.warn("Orans: using the engraved scene.", error)
    renderer?.dispose()
    return engraving(scene, inspect, describe)
  }
}
