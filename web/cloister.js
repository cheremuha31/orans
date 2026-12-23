// AI-Model: claude-opus-5-6
// The monument: mourners from the tombs of the dukes of Burgundy stand in a gothic cloister at night. The stone of
// those who pray shines from inside, and that light falls on the cloister. Where the pictures come from: assets/README.md
import * as THREE from "./vendor/three.js"

const { min, max, abs, sin, cos, ceil, floor, tan, PI } = Math
const clamp = (x, lo, hi) => min(hi, max(lo, x))

/** The cloister in meters, seen from the camera of the photograph, which looks along -z. */
const hall = { left: -2.16, right: 2.1, top: 4.4, end: -24, eye: 1.6 }
/** What the photograph covers: tangents of half of its angles. */
const photo = { x: tan((56 * PI) / 180), y: tan((38 * PI) / 180) }
const lamps = 14
const statues = ["1940.128", "1940.129", "1958.66", "1958.67"]
/** Each scan is turned so that its hood looks at the viewer. */
const facing = [0, 0, 0, 0]
/** Distances at which a statue gets a simpler shape. */
const details = [6.2, 12.5, Infinity]

function sequence(seed) {
  let n = seed
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** Two processions along the walls, an aisle between them. The first places are the nearest ones. */
export function places(count) {
  if (!count) return []
  const lanes = count <= 64 ? 2 : count <= 200 ? 3 : 4
  const rows = ceil(count / (lanes * 2))
  const near = 3.5
  const pitch = clamp((21.5 - near) / rows, 0.2, 1.12)
  const height = [1.24, 1.08, 0.86][lanes - 2]
  const outer = 1.86
  const inner = [0.92, 0.62, 0.5][lanes - 2]
  const random = sequence(4711)
  return Array.from({ length: count }, (_, i) => {
    const row = floor(i / (lanes * 2))
    const k = i % (lanes * 2)
    const side = k % 2 ? 1 : -1
    const lane = floor(k / 2)
    const x = side * (outer - ((outer - inner) * lane) / max(1, lanes - 1) + (random() - 0.5) * 0.12)
    const z = -near - row * pitch - (lane % 2) * pitch * 0.5 - random() * pitch * 0.2
    return { x, z, height: height * (0.94 + random() * 0.12), turn: -side * (0.35 + random() * 0.5), kind: floor(random() * 4) }
  })
}

const lights = { lamp: { value: Array.from({ length: lamps }, () => new THREE.Vector4()) } }
const lampCode = /* glsl */ `
  uniform vec4 lamp[${lamps}];
  /** Candle light at p on a surface looking along n. */
  vec3 candles(vec3 p, vec3 n, float wrap) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${lamps}; i++) {
      if (lamp[i].w <= 0.) continue;
      vec3 to = lamp[i].xyz - p;
      float d2 = dot(to, to);
      float facing = max(0., (dot(n, to * inversesqrt(d2)) + wrap) / (1. + wrap));
      sum += lamp[i].w * facing / (d2 + .12) * mix(vec3(1., .5, .19), vec3(1., .66, .36), exp(-d2 * .6));
    }
    return sum;
  }
`

/** The photograph, lit again: moonlight as it was, and candles by the real shape of the hall. */
function backdrop(map) {
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, ...lights },
    depthWrite: false,
    vertexShader: `varying vec3 ray; varying vec2 at;
      void main() { ray = position; at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 ray; varying vec2 at; uniform sampler2D map; ${lampCode}
      void main() {
        vec3 code = texture2D(map, at).rgb;
        code *= code;
        vec3 day = 2.5 * code / max(vec3(.012), 1. - code);
        float grey = dot(day, vec3(.3, .55, .15));
        // where this pixel is: the ray meets the floor, a wall, the vault or the end
        vec3 r = normalize(ray);
        vec3 eye = vec3(0., ${hall.eye.toFixed(2)}, 0.);
        float t = ${(-hall.end).toFixed(1)} / max(1e-4, -r.z);
        float s = r.y < 0. ? -eye.y / r.y : (${hall.top.toFixed(2)} - eye.y) / max(1e-4, r.y);
        t = min(t, s);
        s = (r.x < 0. ? ${hall.left.toFixed(2)} : ${hall.right.toFixed(2)}) / (abs(r.x) < 1e-4 ? 1e-4 : r.x);
        t = min(t, s);
        vec3 p = eye + r * t;
        // towards the axis of the hall: the vault is round, and a box would show its edges
        vec3 n = p.y < .01 ? vec3(0., 1., 0.) : normalize(vec3(-p.x, 1.9 - p.y, .25));
        // night: the sky in the windows stays, the stone sinks
        float sky = smoothstep(2.5, 14., grey);
        vec3 night = mix(vec3(grey), day, .25) * vec3(.31, .43, .66) * .115;
        night *= mix(1., .5, smoothstep(6., 24., t));
        night /= 1. + dot(night, vec3(.33)) / .15;
        vec3 stone = min(day, vec3(2.2)) * .5 * (1. - sky);
        gl_FragColor = vec4(night + stone * candles(p, n, .4), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const far = 60
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * photo.x * far, 2 * photo.y * far), material)
  mesh.geometry.translate(0, 0, -far)
  mesh.position.y = hall.eye
  mesh.renderOrder = -1
  mesh.frustumCulled = false
  return mesh
}

/** Alabaster lets light through: a praying statue has a flame inside, at the height of its hands. */
function alabaster(source) {
  const material = source
    ? new THREE.MeshStandardMaterial({ map: source.map, normalMap: source.normalMap, normalScale: new THREE.Vector2(1.25, 1.25) })
    : new THREE.MeshStandardMaterial({ color: 0xb09f86 })
  material.roughness = 0.62
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float glow; varying float vGlow; varying vec3 inside; varying vec3 place; varying vec3 outward;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGlow = glow; inside = position;
        place = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vGlow; varying vec3 inside; varying vec3 place;${lampCode}`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
        totalEmissiveRadiance += diffuseColor.rgb * candles(place, worldNormal, .35) * .5;
        float depth = length((inside - vec3(0., .6, .02)) * vec3(1.5, 1., 1.5));
        float flame = exp(-depth * 4.6);
        float thin = pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.6);
        vec3 through = mix(vec3(1., .2, .035), vec3(1., .62, .26), clamp(flame * 1.7, 0., 1.));
        totalEmissiveRadiance += vGlow * through * (flame * 2.5 + .1 + thin * .22) * (.25 + diffuseColor.rgb * diffuseColor.rgb * 1.5);`
      )
  }
  return material
}

export function vigil(scene, inspect, describe) {
  const overlay = scene.querySelector("#choir")
  const canvas = document.createElement("canvas")
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" })
  } catch {
    // Without WebGL 2 the prayers are still there, before a still picture.
    scene.classList.add("still")
    return () => {}
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  canvas.id = "nave"
  scene.querySelector("#nave").replaceWith(canvas)
  scene.classList.add("cloister")

  const view = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, hall.eye, 0)
  // moonlight from the windows on the right, as in the photograph
  const moon = new THREE.DirectionalLight(0xa9c1e6, 1.7)
  moon.position.set(7, 6.2, -9.5)
  moon.target.position.set(-1, 0, -11)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  moon.shadow.radius = 5
  moon.shadow.normalBias = 0.045
  moon.shadow.bias = -0.0015
  Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 5, bottom: -5, near: 0.5, far: 24 })
  const front = new THREE.DirectionalLight(0x93a6c8, 0.62)
  front.position.set(5, 3.4, 3)
  view.add(moon, moon.target, front, new THREE.HemisphereLight(0x5d7296, 0x1d1a1c, 0.42))
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(hall.right - hall.left, 26), new THREE.ShadowMaterial({ opacity: 0.55 }))
  ground.rotation.x = -PI / 2
  ground.position.set((hall.left + hall.right) / 2, 0.002, -13)
  ground.receiveShadow = true
  view.add(ground)

  const context = overlay.getContext("2d")
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const point = new THREE.Vector3()
  const dummy = new THREE.Object3D()
  let shapes = null
  let batches = []
  let stands = []
  let state = null
  let online = false
  let hover = null
  let frame = 0
  let last = 0
  let width = 0
  let height = 0
  let covered = 0

  const loaded = Promise.all([
    new THREE.TextureLoader().loadAsync(new URL("./assets/hall.webp", import.meta.url).href),
    new THREE.GLTFLoader().loadAsync(new URL("./assets/mourners.glb", import.meta.url).href),
  ]).then(([map, gltf]) => {
    map.colorSpace = THREE.NoColorSpace
    map.anisotropy = 4
    view.add(backdrop(map))
    const plain = alabaster(null)
    shapes = statues.map((name) => {
      const found = [0, 1, 2].map((lod) => gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(`${name}/${lod}`)))
      const material = alabaster(found[0].material)
      return found.map((mesh, lod) => {
        mesh.updateMatrixWorld()
        return { geometry: mesh.geometry, matrix: mesh.matrixWorld.clone(), material: lod === 2 ? plain : material }
      })
    })
    if (state) stand()
    wake()
  })
  loaded.catch((error) => {
    console.warn("Orans: the cloister did not load.", error)
    scene.classList.add("still")
  })

  /** Puts everybody in place. The glow of each one is changed later, without moving anything. */
  function stand() {
    for (const { mesh } of batches) {
      view.remove(mesh)
      mesh.geometry.dispose()
      mesh.dispose()
    }
    batches = []
    hover = null
    stands = places(state.agents.length).map((place) => ({ ...place, glow: 0, seed: place.x * 91 + place.z * 17 }))
    if (!shapes) return
    const groups = new Map()
    for (const place of stands) {
      const lod = details.findIndex((limit) => -place.z < limit)
      const key = `${place.kind}/${lod}`
      if (!groups.has(key)) groups.set(key, { shape: shapes[place.kind][lod], members: [] })
      groups.get(key).members.push(place)
    }
    for (const { shape, members } of groups.values()) {
      // position is quantized: the matrix of the shape gives it its size back
      const geometry = shape.geometry.clone().applyMatrix4(shape.matrix)
      const glow = new THREE.InstancedBufferAttribute(new Float32Array(members.length), 1)
      geometry.setAttribute("glow", glow)
      const mesh = new THREE.InstancedMesh(geometry, shape.material, members.length)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      members.forEach((place, i) => {
        dummy.position.set(place.x, 0, place.z)
        dummy.rotation.set(0, place.turn + facing[place.kind], 0)
        dummy.scale.setScalar(place.height)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      view.add(mesh)
      batches.push({ mesh, glow, members })
    }
    renderer.shadowMap.needsUpdate = true
  }

  function resize() {
    width = scene.clientWidth
    height = scene.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(min(devicePixelRatio || 1, 2, Math.sqrt(2_000_000 / (width * height))))
    renderer.setSize(width, height, false)
    const ratio = min(devicePixelRatio || 1, 2)
    overlay.width = Math.round(width * ratio)
    overlay.height = Math.round(height * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    // the free part of the scene is given in CSS, the end of the cloister stands in the middle of it
    const style = getComputedStyle(scene)
    const free = { right: parseFloat(style.getPropertyValue("--covered-right")) || 0, bottom: parseFloat(style.getPropertyValue("--covered-bottom")) || 0 }
    covered = free.right
    const shift = { x: free.right / 2, y: free.bottom / 2 - 0.05 }
    // no wider than the photograph
    const reach = min(photo.x / ((0.5 + abs(shift.x)) * (width / height)), photo.y / (0.5 + abs(shift.y))) * 0.985
    const open = min(reach, 1.02 / (1 - free.bottom))
    camera.fov = (2 * Math.atan(open / 2) * 180) / PI
    camera.aspect = width / height
    camera.setViewOffset(width, height, shift.x * width, shift.y * height, width, height)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    wake()
  }

  function project(x, y, z) {
    point.set(x, y, z).project(camera)
    return { x: ((point.x + 1) * width) / 2, y: ((1 - point.y) * height) / 2 }
  }

  function wake() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function paint(now) {
    frame = 0
    if (!width || !state || !shapes || !stands.length) return
    if (now - last < 30) return wake()
    const passed = last ? min(0.1, (now - last) / 1000) : 0
    last = now
    let moving = false
    const burning = []
    stands.forEach((place, i) => {
      const agent = state.agents[i]
      const target = !online ? 0 : agent.phase === "praying" ? 1 : agent.phase === "thinking" ? 0.32 : 0
      const step = reduced.matches ? 1 : passed * (target > place.glow ? 1.5 : 0.55)
      place.glow += clamp(target - place.glow, -step, step)
      const flicker = reduced.matches ? 1 : 0.93 + 0.05 * sin(now * 0.0061 + place.seed) + 0.04 * sin(now * 0.0147 + place.seed * 3)
      place.light = place.glow * place.glow * flicker + (hover?.id === agent.id ? 0.12 : 0)
      if (place.glow > 0) {
        moving = true
        burning.push(place)
      }
    })
    // The strongest lights on the screen light the hall, the others only themselves.
    burning.sort((a, b) => b.glow / (4 - b.z) - a.glow / (4 - a.z))
    const crowd = 1 / Math.sqrt(1 + max(0, burning.length - 6) / 9)
    lights.lamp.value.forEach((lamp, i) => {
      const place = burning[i]
      if (place) lamp.set(place.x * 0.93, place.height * 0.62, place.z + 0.16, place.light * 0.5 * crowd)
      else lamp.w = 0
    })
    for (const { glow, members } of batches) {
      members.forEach((place, i) => (glow.array[i] = place.light))
      glow.needsUpdate = true
    }
    renderer.render(view, camera)
    names()
    if (moving && !reduced.matches) wake()
  }

  /** What each voice prays for, over its head. */
  function names() {
    context.clearRect(0, 0, width, height)
    const taken = []
    const size = clamp(height / 58, 12, 16)
    context.font = `${size}px ${getComputedStyle(document.body).fontFamily}`
    context.textAlign = "center"
    stands.forEach((place, i) => {
      const agent = state.agents[i]
      const shown = hover?.id === agent.id ? 1 : place.glow
      if (shown < 0.05 || taken.length > 9) return
      const head = project(place.x, place.height * 1.04, place.z)
      const text = state.spheres.find((sphere) => sphere.id === agent.sphere)?.name.en ?? agent.sphere
      const half = context.measureText(text).width / 2 + 6
      if (head.x + half > width * (1 - covered) || head.x < half) return
      const box = [head.x - half, head.y - size * 1.5, head.x + half, head.y]
      if (taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) return
      taken.push(box)
      context.globalAlpha = min(1, shown * 1.4)
      context.shadowColor = "#000"
      context.shadowBlur = 6
      context.fillStyle = "#f3e6d2"
      context.fillText(text, head.x, head.y - size * 0.45)
      context.shadowBlur = 0
    })
    context.globalAlpha = 1
  }

  function hit(event) {
    if (!state) return null
    const box = overlay.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    for (let i = 0; i < stands.length; i++) {
      const place = stands[i]
      const feet = project(place.x, 0, place.z)
      const head = project(place.x, place.height, place.z)
      const tall = feet.y - head.y
      if (abs(x - feet.x) < tall * 0.19 && y < feet.y && y > head.y)
        // describe() wants a scene of 1000 units in height, from its middle
        return { id: state.agents[i].id, x: ((feet.x - width / 2) * 1000) / height, y: (feet.y * 1000) / height, size: (tall * 1000) / height + 20 }
    }
    return null
  }
  function over(item) {
    if (item?.id === hover?.id) return
    hover = item
    overlay.style.cursor = item ? "pointer" : ""
    describe(item, (500 * width) / height)
    wake()
  }
  overlay.onpointermove = (event) => event.pointerType === "mouse" && over(hit(event))
  overlay.onpointerleave = () => over(null)
  overlay.onclick = (event) => {
    const item = hit(event)
    over(null)
    if (item) inspect(item)
  }
  new ResizeObserver(resize).observe(scene)
  new MutationObserver(resize).observe(scene.parentElement, { attributes: true, attributeFilter: ["class"] })
  reduced.addEventListener("change", wake)
  document.addEventListener("visibilitychange", wake)

  return (next, connected) => {
    state = next
    online = connected
    if (stands.length !== next.agents.length) stand()
    wake()
  }
}
