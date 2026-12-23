// AI-Model: claude-opus-5-6, gpt-6.3-astra
// The monument: mourners from the tombs of the dukes of Burgundy pray before a rose window. Every sphere of life has
// its petal in the rose. The words of a prayer rise from the one who says it and fly into that petal, and the petal
// lights up. Its light falls through the hall, on the floor and on the statues. The pictures: assets/README.md
import * as THREE from "./vendor/three.js"
import { daylight } from "./references.js"

const { min, max, abs, sin, cos, ceil, floor, round, hypot, PI } = Math
const clamp = (x, lo, hi) => min(hi, max(lo, x))

/** The photograph, measured at a width of 1400 pixels: focal length, point opposite the camera, scale at the wall. */
const photo = { width: 1400, height: 1273, focal: 895, x: 697.5, y: 964 }
/** The hall in meters. The camera is at x = z = 0 and looks along -z. */
const hall = { eye: 2.5, wall: -22.95, side: 10, top: 25 }
const meter = photo.focal / -hall.wall
/** The rose in the wall, and the glass picture: the rose above, the lancets below. */
const rose = { y: hall.eye + (photo.y - 445) / meter, radius: 212 / meter }
const glass = { bottom: hall.eye + (photo.y - 845) / meter, top: rose.y + rose.radius }
/** The part of the photograph that is always shown: tangents over and under the horizon. */
const sight = { up: (photo.y - 168) / photo.focal, down: 0.325 }
const petals = 17
const lamps = 12
const statues = ["1940.128", "1940.129", "1958.66", "1958.67"]
const letters = 7000
/** Seconds from the mouth to the window. */
const flight = 8.5

function sequence(seed) {
  let n = seed
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** Two choirs, an aisle between them. The first places are the nearest ones. */
export function places(count) {
  if (!count) return []
  const lanes = count <= 12 ? 1 : count <= 60 ? 3 : count <= 220 ? 5 : 8
  const rows = ceil(count / (lanes * 2))
  const near = 5.1
  const pitch = clamp((19.6 - near) / rows, 0.2, 2.3)
  const height = { 1: 2.4, 3: 2.15, 5: 1.75, 8: 1.35 }[lanes]
  const inner = lanes === 1 ? 2.3 : 1.55
  const outer = 4.7
  const random = sequence(4711)
  return Array.from({ length: count }, (_, i) => {
    const row = floor(i / (lanes * 2))
    const k = i % (lanes * 2)
    const side = k % 2 ? 1 : -1
    const lane = floor(k / 2)
    const x = side * (inner + ((outer - inner) * lane) / max(1, lanes - 1) + (random() - 0.5) * 0.2)
    const z = -near - row * pitch - (lane % 2) * pitch * 0.5 - random() * pitch * 0.2
    return { x, z, height: height * (0.94 + random() * 0.12), turn: -side * (0.75 + random() * 0.75), kind: floor(random() * 4) }
  })
}

/** Where a sphere lives in the rose, from its middle, in parts of its radius. The one who calls is the middle. */
export function petalOf(index) {
  if (index <= 0) return { x: 0, y: 0 }
  const angle = ((index - 1) * 2 * PI) / (petals - 1)
  return { x: sin(angle) * 0.4, y: cos(angle) * 0.4 }
}

/** The petal of a sphere. The first one, in the middle, belongs to the one who calls. */
export function petalNumber(spheres, sphere) {
  const caller = spheres.findIndex(({ id }) => id === "caller")
  const index = spheres.findIndex(({ id }) => id === sphere)
  if (index === caller) return 0
  return clamp(index + (caller < 0 || index < caller ? 1 : 0), 0, petals - 1)
}

/** Splits what an agent has said into whole words. `rest` is the word that is still being written. */
export function wholeWords(text, done) {
  const parts = text.split(/(\s+)/)
  const rest = done ? "" : (parts.pop() ?? "")
  return { words: parts.filter((part) => part.trim()), length: text.length - rest.length }
}

const shared = {
  glass: { value: null },
  /** Light of every petal. */
  petal: { value: new Float32Array(petals) },
  lamp: { value: Array.from({ length: lamps }, () => new THREE.Vector4()) },
  /** 0 at night, 1 at noon. */
  day: { value: 0 },
  /** What the candles before the screen give, 0 to 1. */
  altar: { value: 1 },
}
const f = (x) => x.toFixed(4)
const lightCode = /* glsl */ `
  uniform vec4 lamp[${lamps}];
  uniform float petal[${petals}];
  uniform sampler2D glass;
  uniform float day;
  uniform float altar;

  /** The window at a point of the wall, in meters. */
  vec3 windowAt(vec2 p, float blur) {
    vec2 at = vec2(p.x / ${f(rose.radius * 2)} + .5, (p.y - ${f(glass.bottom)}) / ${f(glass.top - glass.bottom)});
    if (at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.) return vec3(0.);
    vec2 q = (p - vec2(0., ${f(rose.y)})) / ${f(rose.radius)};
    float r = length(q);
    int i = 0;
    if (at.y < .28) i = int(mod(floor(at.x * 18.), 17.));
    else if (r > .135) i = 1 + int(mod(floor(atan(q.x, q.y) / ${f((2 * PI) / (petals - 1))} + .5), 16.));
    float light = petal[i];
    vec3 color = textureLod(glass, at, blur).rgb;
    color = pow(color, vec3(2.2));
    color = max(vec3(0.), mix(vec3(dot(color, vec3(.3, .5, .2))), color, 1.45));
    // glass that is hardly lit is cold, glass in full light burns
    vec3 cold = mix(vec3(dot(color, vec3(.3, .5, .2))), color, .55) * mix(vec3(.3, .42, .75) * .1, vec3(.8, .85, 1.) * .3, day);
    return cold + color * light * mix(1., 1.35, smoothstep(.12, .6, r) * (1. - smoothstep(.62, .7, r)));
  }

  /** The window on the floor and on the figures: its light comes down at a slant. */
  vec3 windowLight(vec3 p, float blur) {
    float t = (p.z - ${f(hall.wall)}) / 11.6;
    return windowAt(vec2(p.x, p.y + ${f(rose.y)} * t), blur);
  }

  vec3 candles(vec3 p, vec3 n, float wrap) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${lamps}; i++) {
      if (lamp[i].w <= 0.) continue;
      vec3 to = lamp[i].xyz - p;
      float d2 = dot(to, to);
      float facing = max(0., (dot(n, to * inversesqrt(d2)) + wrap) / (1. + wrap));
      sum += lamp[i].w * facing / (d2 + .3) * mix(vec3(1., .46, .16), vec3(1., .66, .36), exp(-d2 * .3));
    }
    return sum;
  }
`
const falling = new THREE.Vector3(0, rose.y, -11.6).normalize()

/** The photograph, lit again: a dark hall, the window, the praying ones. */
function backdrop(map) {
  const far = 60
  const left = (-photo.x / photo.focal) * far
  const right = ((photo.width - photo.x) / photo.focal) * far
  const top = (photo.y / photo.focal) * far
  const bottom = ((photo.y - photo.height) / photo.focal) * far
  const geometry = new THREE.PlaneGeometry(right - left, top - bottom).translate((left + right) / 2, (top + bottom) / 2, -far)
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, ...shared },
    depthWrite: false,
    vertexShader: `varying vec3 ray; varying vec2 at;
      void main() { ray = position; at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 ray; varying vec2 at; uniform sampler2D map; ${lightCode}
      void main() {
        vec3 seen = pow(texture2D(map, at).rgb, vec3(2.2));
        float grey = dot(seen, vec3(.3, .55, .15));
        vec3 eye = vec3(0., ${f(hall.eye)}, 0.);
        vec3 r = normalize(ray);
        // where this pixel is: the ray meets the wall with the rose, the floor, a side or the vault
        float t = ${f(hall.wall)} / min(-1e-4, r.z);
        if (r.y < 0.) t = min(t, -eye.y / r.y); else t = min(t, ${f(hall.top - hall.eye)} / max(1e-4, r.y));
        float open = mix(5.2, ${f(hall.side)}, smoothstep(9., 13., t));
        t = min(t, open / max(1e-4, abs(r.x)));
        vec3 p = eye + r * t;
        bool ground = p.y < .02;
        bool end = p.z < ${f(hall.wall + 0.05)};
        vec3 n = ground ? vec3(0., 1., 0.) : end ? vec3(0., 0., 1.) : normalize(vec3(-p.x, 6. - p.y, 2.));
        vec3 stone = mix(vec3(grey), seen, .45) * (.35 + 1.1 * grey);
        // the hall is dark, a little moonlight comes from above
        float glow = 0.; vec3 tint = vec3(0.);
        for (int i = 0; i < ${petals}; i++) glow += petal[i];
        glow /= ${f(petals)};
        vec3 night = stone * mix(vec3(.42, .55, .9), vec3(.8, .84, .95), day) * mix(.34, .62, smoothstep(0., 20., p.y)) * (1. + day * .5);
        // the whole window as one soft light
        vec3 to = vec3(0., ${f(rose.y)}, ${f(hall.wall)}) - p;
        float d2 = dot(to, to);
        float facing = end ? 0. : max(0., dot(n, to / sqrt(d2)) * .6 + .4);
        night += stone * vec3(.62, .55, 1.) * glow * facing * 60. / (d2 + 60.);
        // candles before the carved screen under the window
        float low = max(0., p.y - .4);
        vec3 fire = altar * vec3(1., .5, .17) * exp(-low * .34) * exp(-abs(p.x) * .1) * (end ? 1.5 : .55 * smoothstep(7., 23., -p.z));
        night += stone * fire;
        // around the glass the wall catches some of it
        if (end) night += stone * vec3(.6, .5, .95) * glow * .5 * exp(-abs(length(p.xy - vec2(0., ${f(rose.y)})) - ${f(rose.radius)}) * .55);
        vec3 light = ground ? windowLight(p, 2.4) * 11. : end ? vec3(0.) : windowLight(p, 5.) * max(0., n.z) * 1.4;
        vec3 color = night + stone * (light + candles(p, n, .3));
        color *= smoothstep(0., .12, at.x) * smoothstep(1., .88, at.x);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.y = hall.eye
  mesh.renderOrder = -3
  mesh.frustumCulled = false
  return mesh
}

/** The glass itself. */
function windowPane(strength) {
  const height = glass.top - glass.bottom
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(rose.radius * 2, height),
    new THREE.ShaderMaterial({
      uniforms: { ...shared, strength: { value: strength } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 place; void main() { place = (modelMatrix * vec4(position, 1.)).xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 place; uniform float strength; ${lightCode}
        void main() {
          gl_FragColor = vec4(windowAt(place, max(0., log2(max(length(dFdx(place)), length(dFdy(place))) * ${f(1272 / (rose.radius * 2))}) - .25)) * strength, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  )
  pane.position.set(0, glass.bottom + height / 2, hall.wall + 0.02)
  pane.renderOrder = -2
  return pane
}

/** Alabaster lets light through: a praying statue has a flame inside, at the height of its hands. */
function alabaster(source) {
  const material = source
    ? new THREE.MeshStandardMaterial({ map: source.map, normalMap: source.normalMap, normalScale: new THREE.Vector2(1.25, 1.25) })
    : new THREE.MeshStandardMaterial({ color: 0xb09f86 })
  material.roughness = 0.62
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float glow; varying float vGlow; varying vec3 inside; varying vec3 place;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGlow = glow; inside = position;
        place = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vGlow; varying vec3 inside; varying vec3 place;${lightCode}`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
        vec3 lit = candles(place, worldNormal, .35) * .6;
        lit += windowLight(place, 3.6) * max(0., dot(worldNormal, vec3(${falling.toArray().map(f).join(",")})) * .8 + .2) * 7.;
        totalEmissiveRadiance += diffuseColor.rgb * lit;
        float depth = length((inside - vec3(0., .6, .02)) * vec3(1.5, 1., 1.5));
        float flame = exp(-depth * 4.6);
        float thin = pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.6);
        vec3 through = mix(vec3(1., .2, .035), vec3(1., .62, .26), clamp(flame * 1.7, 0., 1.));
        totalEmissiveRadiance += vGlow * through * (flame * 3.5 + .2 + thin * .4) * (.25 + diffuseColor.rgb * diffuseColor.rgb * 1.5);`
      )
  }
  return material
}

/** Letters and sparks on their way to the window. Each one knows its start and its goal, the GPU does the flying. */
function swarm() {
  const cell = 64
  const across = 16
  const known = new Map()
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = cell * across
  const context = canvas.getContext("2d")
  context.textAlign = "center"
  context.textBaseline = "alphabetic"
  context.fillStyle = "#fff"
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 4
  const dot = context.createRadialGradient(cell / 2, cell / 2, 0, cell / 2, cell / 2, cell / 2)
  dot.addColorStop(0, "rgba(255,255,255,1)")
  dot.addColorStop(0.1, "rgba(255,255,255,.5)")
  dot.addColorStop(0.35, "rgba(255,255,255,.08)")
  dot.addColorStop(1, "rgba(255,255,255,0)")
  context.fillStyle = dot
  context.fillRect(0, 0, cell, cell)
  context.fillStyle = "#fff"
  function glyph(char) {
    let found = known.get(char)
    if (!found && known.size < across * across - 1) {
      const slot = known.size + 1
      context.font = `46px "Old Standard", Georgia, serif`
      found = { slot, width: context.measureText(char).width / cell }
      context.fillText(char, (slot % across) * cell + cell / 2, floor(slot / across) * cell + 45)
      known.set(char, found)
      texture.needsUpdate = true
    }
    return found
  }

  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = new THREE.PlaneGeometry(1, 1).index
  geometry.setAttribute("position", new THREE.PlaneGeometry(1, 1).attributes.position)
  geometry.setAttribute("uv", new THREE.PlaneGeometry(1, 1).attributes.uv)
  geometry.instanceCount = 0
  const attribute = (name, size) => {
    const made = new THREE.InstancedBufferAttribute(new Float32Array(letters * size), size).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, made)
    return made
  }
  const start = attribute("start", 4) // place, time
  const goal = attribute("goal", 4) // place, seed
  const look = attribute("look", 4) // glyph, shift inside the word, size, spark
  const material = new THREE.ShaderMaterial({
    uniforms: { atlas: { value: texture }, now: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 start, goal, look; uniform float now;
      varying vec2 at; varying float shine; varying float heat;
      void main() {
        float u = (now - start.w) / ${f(flight)};
        if (u <= 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        // slowly up from the hands, then faster and faster to the light
        float e = mix(u * .55, u * u * u, smoothstep(.05, .95, u));
        vec3 high = vec3(start.x * .8, start.y + 3.6 + goal.w * .2, start.z - .4);
        vec3 near = vec3(goal.x * 1.5 + start.x * .12, goal.y - 1.5, goal.z + 7.);
        float v = 1. - e;
        vec3 p = v*v*v * start.xyz + 3.*v*v*e * high + 3.*v*e*e * near + e*e*e * goal.xyz;
        float sway = sin(u * 9. + goal.w * 40.) * .16 * u * v;
        p.x += sway + look.w * sin(goal.w * 90. + u * 5.) * .5 * v * u * 4.;
        p.y += look.w * cos(goal.w * 70. + u * 4.) * .3 * v * u * 4.;
        // words get larger with the distance, so that they can be read for longer, and melt at the glass
        float far = -(viewMatrix * vec4(p, 1.)).z;
        float size = look.z * (1. + max(0., far - 6.) * .05) * smoothstep(0., .05, u) * (1. - smoothstep(.86, 1., u) * .8);
        vec4 q = viewMatrix * vec4(p, 1.);
        q.xy += (position.xy + vec2(look.y, 0.)) * size;
        gl_Position = projectionMatrix * q;
        vec2 slot = vec2(mod(look.x, ${across}.), floor(look.x / ${across}.));
        at = vec2((slot.x + uv.x) / ${across}., 1. - (slot.y + 1. - uv.y) / ${across}.);
        shine = smoothstep(0., .06, u) * mix(1., .55, look.w);
        heat = smoothstep(.55, 1., u);
      }`,
    fragmentShader: `uniform sampler2D atlas; varying vec2 at; varying float shine; varying float heat;
      void main() {
        float a = texture2D(atlas, at).a;
        gl_FragColor = vec4(mix(vec3(1., .74, .42), vec3(1., .93, .86), heat) * a * shine * (.62 + heat * 1.1), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  let next = 0
  function add(from, to, time, slot, shift, size, spark, seed) {
    start.setXYZW(next, from.x, from.y, from.z, time)
    goal.setXYZW(next, to.x, to.y, to.z, seed)
    look.setXYZW(next, slot, shift, size, spark)
    next = (next + 1) % letters
    geometry.instanceCount = max(geometry.instanceCount, next || letters)
    for (const each of [start, goal, look]) each.needsUpdate = true
  }
  return {
    mesh,
    set now(time) {
      material.uniforms.now.value = time
    },
    word(text, from, to, time, size) {
      const seed = Math.random()
      const chars = [...text].map((char) => glyph(char)).filter(Boolean)
      let shift = -chars.reduce((sum, { width }) => sum + width, 0) / 2
      for (const { slot, width } of chars) {
        add(from, to, time, slot, shift + width / 2, size, 0, seed)
        shift += width
      }
    },
    spark(from, to, time, size) {
      add(from, to, time, 0, 0, size, 1, Math.random())
    },
  }
}

/** Alfred's candles: one for every limit, as tall as what is left of it. A thin iron cage shows the full height. */
function candles() {
  const group = new THREE.Group()
  const tall = 3.5
  const foot = 2.15
  const iron = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.5, metalness: 0.6, emissive: 0x2a1706 })
  const line = new THREE.MeshBasicMaterial({ color: 0x7a4a1c })
  const flameMaterial = new THREE.ShaderMaterial({
    uniforms: { now: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 at; void main() { at = uv * 2. - 1.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 at; uniform float now;
      void main() {
        vec2 p = at * vec2(1., 1.) - vec2(0., -.12);
        p.x += sin(now * 7. + p.y * 3.) * .025 * (p.y + .4);
        float body = 1. - smoothstep(.0, .15, length(vec2(p.x * (1.7 + p.y * 3.4), p.y - .12) * vec2(1., .55)));
        float halo = exp(-length(at) * 4.2) * .5 * (1. - smoothstep(.75, 1., length(at)));
        gl_FragColor = vec4(vec3(1., .78, .42) * body * 2.4 + vec3(1., .46, .14) * halo, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const wax = new THREE.ShaderMaterial({
    uniforms: { height: { value: tall } },
    vertexShader: `varying float y; varying vec3 n; void main() { y = (modelMatrix * vec4(position, 1.)).y; n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying float y; varying vec3 n; uniform float height;
      void main() {
        // twelve marks, as on the candles of Alfred
        float mark = abs(fract((y - ${f(foot)}) / ${f(tall / 12)} + .5) - .5) * ${f(tall / 12)};
        float down = ${f(foot)} + height - y;
        vec3 c = mix(vec3(.42, .3, .17), vec3(1.5, .82, .36), exp(-down * 1.5)) * (.5 + .5 * abs(normalize(n).z));
        c *= mix(.35, 1., smoothstep(.012, .03, mark));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  let made = []
  return {
    group,
    get list() {
      return made
    },
    flame: flameMaterial,
    show(windows) {
      if (made.length !== windows.length) {
        group.clear()
        made = windows.map((_, i) => {
          const one = new THREE.Group()
          const side = i % 2 ? 1 : -1
          one.position.set(side * (2.35 + floor(i / 2) * 1.15), 0, hall.wall + 1.5)
          const stand = new THREE.Mesh(new THREE.LatheGeometry([[0.42, 0], [0.42, 0.06], [0.12, 0.2], [0.06, 0.5], [0.06, 1.0], [0.13, 1.08], [0.06, 1.16], [0.06, 1.95], [0.3, 2.08], [0.34, 2.15], [0, 2.15]].map(([x, y]) => new THREE.Vector2(x, y)), 16), iron)
          one.add(stand)
          for (const x of [-0.27, 0.27]) {
            const rod = new THREE.Mesh(new THREE.BoxGeometry(0.022, tall, 0.022), line)
            rod.position.set(x, foot + tall / 2, 0)
            one.add(rod)
          }
          for (const y of [0.5, 1]) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.014, 5, 24).rotateX(PI / 2), line)
            ring.position.y = foot + tall * y
            one.add(ring)
          }
          const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 1, 14).translate(0, 0.5, 0), wax.clone())
          candle.position.y = foot
          const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), flameMaterial)
          flame.renderOrder = 4
          flame.frustumCulled = false
          one.add(candle, flame)
          group.add(one)
          return { x: one.position.x, z: one.position.z, foot, top: foot, tall, candle, flame }
        })
      }
      made.forEach((one, i) => {
        const left = clamp(windows[i].remaining / 100, 0, 1)
        one.id = windows[i].id
        one.top = foot + tall * left
        one.candle.visible = one.flame.visible = left > 0.002
        one.candle.scale.y = max(0.001, tall * left)
        one.candle.material.uniforms.height.value = tall * left
        one.flame.position.y = one.top + 0.17
      })
      // without limits the lights of the sacristan burn, with spent limits the screen is dark
      shared.altar.value = windows.length ? 0.12 + 0.88 * Math.sqrt(min(...windows.map(({ remaining }) => clamp(remaining / 100, 0, 1)))) : 0.8
    },
  }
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
  renderer.toneMappingExposure = 1.15
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  canvas.id = "nave"
  scene.querySelector("#nave").replaceWith(canvas)

  const view = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, hall.eye, 0)
  // the light of the window, for the shadows
  const beam = new THREE.DirectionalLight(0x9fb0ea, 1.9)
  beam.position.copy(falling).multiplyScalar(24).add(new THREE.Vector3(0, 0, -11))
  beam.target.position.set(0, 0, -11)
  beam.castShadow = true
  beam.shadow.mapSize.set(2048, 2048)
  beam.shadow.radius = 4
  beam.shadow.normalBias = 0.05
  beam.shadow.bias = -0.0015
  Object.assign(beam.shadow.camera, { left: -7, right: 7, top: 11, bottom: -11, near: 1, far: 50 })
  const front = new THREE.DirectionalLight(0x9aa6d0, 0.8)
  front.position.set(3, 4, 6)
  view.add(beam, beam.target, front, new THREE.HemisphereLight(0x5a6796, 0x1c1618, 0.32))
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 23), new THREE.ShadowMaterial({ opacity: 0.72 }))
  ground.rotation.x = -PI / 2
  ground.position.set(0, 0.004, -11.5)
  ground.receiveShadow = true
  ground.renderOrder = -1
  view.add(ground)

  // Beams in the air: the bright glass, smeared away from the middle of the rose.
  const small = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  const smeared = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  const bright = new THREE.Scene()
  bright.background = new THREE.Color(0)
  const smear = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: small.texture }, center: { value: new THREE.Vector2() } },
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 center; varying vec2 at;
        void main() {
          // the source of the beams is a little over the rose, so that they come down
          vec2 step = (at - center) / 34.;
          float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          vec2 p = at - step * jitter; vec3 sum = vec3(0.); float weight = 1.;
          for (int i = 0; i < 32; i++) { sum += texture2D(map, p).rgb * weight; p -= step; weight *= .952; }
          gl_FragColor = vec4(sum * .03, 1.);
        }`,
    })
  )
  smear.frustumCulled = false
  const smearing = new THREE.Scene().add(smear)
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: smeared.texture }, pixel: { value: new THREE.Vector2() } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 pixel; varying vec2 at;
        void main() {
          vec3 sum = texture2D(map, at).rgb * 2.;
          for (int i = 0; i < 8; i++) { float a = float(i) * .7854; sum += texture2D(map, at + vec2(cos(a), sin(a)) * pixel * (i % 2 == 0 ? 1.3 : 2.4)).rgb; }
          gl_FragColor = vec4(sum / 10., 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  )
  rays.frustumCulled = false
  rays.renderOrder = 3
  view.add(rays)
  const flock = swarm()
  view.add(flock.mesh)
  const lights = candles()
  view.add(lights.group)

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
  let clock = 0
  let width = 0
  let height = 0
  let covered = 0
  /** Petals: the light that stays, and the flash of what has just arrived. */
  const kept = new Float32Array(petals)
  const flash = new Float32Array(petals)
  let arrivals = []
  /** What every agent has already sent on its way: agent id to { length, prayer, free }. */
  const sent = new Map()
  let began = false

  const load = (name) => new URL(`./assets/${name}`, import.meta.url).href
  Promise.all([
    new THREE.TextureLoader().loadAsync(load("nave.webp")),
    new THREE.TextureLoader().loadAsync(load("glass.webp")),
    new THREE.GLTFLoader().loadAsync(load("mourners.glb")),
    document.fonts?.load(`46px "Old Standard"`, "Aя").catch(() => {}),
  ])
    .then(([map, pane, gltf]) => {
      map.anisotropy = pane.anisotropy = 4
      shared.glass.value = pane
      view.add(backdrop(map), windowPane(1.25))
      bright.add(windowPane(1))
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
    .catch((error) => {
      console.warn("Orans: the hall did not load.", error)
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
    stands = places(state.agents.length).map((place) => ({ ...place, glow: 0, light: 0, seed: place.x * 91 + place.z * 17 }))
    if (!shapes) return
    const groups = new Map()
    for (const place of stands) {
      const seen = place.height / -place.z
      const lod = seen > 0.2 ? 0 : seen > 0.105 ? 1 : 2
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
        dummy.rotation.set(0, place.turn, 0)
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
    renderer.setPixelRatio(min(devicePixelRatio || 1, 2, Math.sqrt(1_900_000 / (width * height))))
    renderer.setSize(width, height, false)
    for (const target of [small, smeared]) target.setSize(ceil(width / 4), ceil(height / 4))
    rays.material.uniforms.pixel.value.set(4 / width, 4 / height)
    const ratio = min(devicePixelRatio || 1, 2)
    overlay.width = round(width * ratio)
    overlay.height = round(height * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    // the covered part of the scene is given in CSS, the rose stands in the middle of the rest
    const style = getComputedStyle(scene)
    covered = parseFloat(style.getPropertyValue("--covered-right")) || 0
    const bottom = parseFloat(style.getPropertyValue("--covered-bottom")) || 0
    const top = parseFloat(style.getPropertyValue("--covered-top")) || 0
    const open = (sight.up + sight.down) / (1 - bottom - top)
    camera.fov = (2 * Math.atan(open / 2) * 180) / PI
    camera.aspect = width / height
    camera.setViewOffset(width, height, (covered / 2) * width, (0.5 - top - sight.up / open) * height, width, height)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const middle = point.set(0, rose.y + 2.5, hall.wall).project(camera)
    smear.material.uniforms.center.value.set(middle.x / 2 + 0.5, middle.y / 2 + 0.5)
    wake()
  }

  function project(x, y, z) {
    point.set(x, y, z).project(camera)
    return { x: ((point.x + 1) * width) / 2, y: ((1 - point.y) * height) / 2 }
  }

  /** The petal of a sphere, and its place on the wall. */
  function aim(sphere) {
    const petal = petalNumber(state.spheres, sphere)
    const { x, y } = petalOf(petal)
    return { petal, x: x * rose.radius, y: rose.y + y * rose.radius, z: hall.wall + 0.3 }
  }

  /** Sends the words that are new since the last time. */
  function send() {
    state.agents.forEach((agent, i) => {
      let mark = sent.get(agent.id)
      if (!mark) sent.set(agent.id, (mark = { length: 0, prayer: agent.lastPrayer?.id ?? 0, free: 0 }))
      const ended = agent.lastPrayer && agent.lastPrayer.id !== mark.prayer ? agent.lastPrayer : null
      const place = stands[i]
      if (!began || !place) {
        mark.length = agent.phase === "praying" ? agent.words.length : 0
        mark.prayer = agent.lastPrayer?.id ?? 0
        return
      }
      if (ended) {
        speak(place, mark, ended.text, ended.sphere, ended.personal, true)
        arrivals.push({ time: max(clock, mark.free) + flight, petal: aim(ended.sphere).petal, light: 1.1 })
        mark.prayer = ended.id
        mark.length = 0
      }
      if (agent.phase === "praying") {
        if (agent.words.length < mark.length) mark.length = 0
        speak(place, mark, agent.words, agent.sphere, agent.personal, false)
      }
    })
    began = true
  }

  function speak(place, mark, text, sphere, personal, done) {
    const { words, length } = wholeWords(text.slice(mark.length), done)
    mark.length += length
    if (reduced.matches || document.hidden) return
    const to = aim(sphere)
    const busy = stands.filter(({ glow }) => glow > 0.3).length
    const from = { x: place.x * 0.97, y: place.height * 0.98, z: place.z + 0.1 }
    for (const word of words) {
      // a stream, even when the model answers in one burst
      const time = (mark.free = max(clock, mark.free) + clamp(11 / words.length, 0.24, 0.5))
      if (time > clock + 20) break
      const size = clamp(place.height * 0.15, 0.21, 0.33)
      if (!personal && busy < 30) flock.word(word, from, to, time, size)
      for (let i = 0; i < (personal ? 5 : 2); i++) flock.spark(from, to, time + Math.random() * 0.25, 0.08 + Math.random() * 0.14)
      arrivals.push({ time: time + flight * 0.97, petal: to.petal, light: 0.13 })
    }
  }

  function wake() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function paint(now) {
    frame = 0
    if (!width || !state || !shapes || !stands.length) return
    if (now - last < 28) return wake()
    const passed = last ? min(0.1, (now - last) / 1000) : 0
    last = now
    clock += passed
    let moving = lights.list.length > 0
    const burning = []
    stands.forEach((place, i) => {
      const agent = state.agents[i]
      const leaving = !reduced.matches && (sent.get(agent.id)?.free ?? 0) > clock
      const target = !online ? 0 : agent.phase === "praying" || leaving ? 1 : agent.phase === "thinking" ? 0.32 : 0
      const step = reduced.matches ? 1 : passed * (target > place.glow ? 1.5 : 0.4)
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
    shared.lamp.value.forEach((lamp, i) => {
      const place = burning[i]
      if (place) lamp.set(place.x * 0.95, place.height * 0.62, place.z + 0.25, place.light * 2.6 * crowd)
      else lamp.w = 0
    })

    // The rose: what was prayed for stays lit for a while, and never goes out completely.
    arrivals = arrivals.filter(({ time, petal, light }) => {
      if (time > clock && !reduced.matches) return true
      flash[petal] = min(2.4, flash[petal] + light)
      kept[petal] = min(0.8, kept[petal] + light * 0.4)
      return false
    })
    if (arrivals.length) moving = true
    state.spheres.forEach((sphere) => {
      const { petal } = aim(sphere.id)
      const floorLight = sphere.enabled ? (sphere.prayers ? 0.09 : 0.03) : 0.01
      kept[petal] = max(floorLight, kept[petal] - passed * 0.011)
      flash[petal] = max(0, flash[petal] - passed * (0.25 + flash[petal] * 0.6))
      if (flash[petal] > 0 || kept[petal] > floorLight) moving = true
      shared.petal.value[petal] = kept[petal] + flash[petal]
    })

    for (const { glow, members } of batches) {
      members.forEach((place, i) => (glow.array[i] = place.light))
      glow.needsUpdate = true
    }
    flock.now = clock
    lights.flame.uniforms.now.value = reduced.matches ? 0 : clock
    shared.day.value = daylight(new Date()) * 0.75
    const tone = renderer.toneMapping
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setRenderTarget(small)
    renderer.render(bright, camera)
    renderer.setRenderTarget(smeared)
    renderer.render(smearing, camera)
    renderer.setRenderTarget(null)
    renderer.toneMapping = tone
    renderer.render(view, camera)
    names()
    if (moving && !reduced.matches) wake()
    else last = 0
  }

  /** What each voice prays for, over its head, and the petal under the pointer. */
  function names() {
    context.clearRect(0, 0, width, height)
    if (hover?.sphere || hover?.candle) return
    const taken = []
    const size = clamp(height / 62, 12, 15)
    context.font = `${size}px ${getComputedStyle(document.body).fontFamily}`
    context.textAlign = "center"
    stands.forEach((place, i) => {
      const agent = state.agents[i]
      const shown = hover?.id === agent.id ? 1 : online && (agent.phase !== "waiting" || (sent.get(agent.id)?.free ?? 0) > clock) ? place.glow : 0
      if (shown < 0.05 || taken.length > 5) return
      const feet = project(place.x, 0, place.z)
      const prayed = agent.phase === "waiting" && hover?.id !== agent.id && agent.lastPrayer ? agent.lastPrayer.sphere : agent.sphere
      const text = state.spheres.find((sphere) => sphere.id === prayed)?.name.en ?? prayed
      const half = context.measureText(text).width / 2 + 6
      const y = min(feet.y + size * 1.3, height * 0.86)
      const box = [feet.x - half, y - size, feet.x + half, y + 3]
      if (feet.x + half > width * (1 - covered) || feet.x < half) return
      if (taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) return
      taken.push(box)
      context.globalAlpha = min(1, shown * 1.4)
      context.shadowColor = "#000"
      context.shadowBlur = 6
      context.fillStyle = "#f3e6d2"
      context.fillText(text, feet.x, y)
      context.shadowBlur = 0
    })
    context.globalAlpha = 1
  }

  function hit(event) {
    if (!state) return null
    const box = overlay.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    // describe() wants a scene of 1000 units in height, from its middle
    const answer = (px, py, size, more) => ({ ...more, x: ((px - width / 2) * 1000) / height, y: (py * 1000) / height, size: (size * 1000) / height })
    for (let i = 0; i < stands.length; i++) {
      const place = stands[i]
      const feet = project(place.x, 0, place.z)
      const head = project(place.x, place.height, place.z)
      const tall = feet.y - head.y
      if (abs(x - feet.x) < tall * 0.17 && y < feet.y && y > head.y) return answer(feet.x, feet.y, tall + 12, { id: state.agents[i].id })
    }
    for (const one of lights.list) {
      const low = project(one.x, one.foot, one.z)
      const high = project(one.x, one.foot + one.tall, one.z)
      if (abs(x - low.x) < 14 && y < low.y + 10 && y > high.y - 14) return answer(high.x, high.y, 12, { candle: one.id })
    }
    const middle = project(0, rose.y, hall.wall)
    const radius = middle.y - project(0, rose.y + rose.radius, hall.wall).y
    const far = hypot(x - middle.x, y - middle.y) / radius
    if (far > 0.98) return null
    let best = null
    for (const sphere of state.spheres) {
      const { petal } = aim(sphere.id)
      const at = petalOf(petal)
      const same = petal === 0 ? far < 0.14 : far >= 0.14 && cos(Math.atan2(x - middle.x, middle.y - y) - Math.atan2(at.x, at.y)) > cos(PI / (petals - 1))
      if (same) best = answer(middle.x + at.x * radius, middle.y - at.y * radius, 26, { sphere: sphere.id })
    }
    return best
  }
  function over(item) {
    if (item?.id === hover?.id && item?.sphere === hover?.sphere && item?.candle === hover?.candle) return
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
  document.addEventListener("visibilitychange", () => {
    last = 0
    wake()
  })

  return (next, connected) => {
    state = next
    online = connected
    if (stands.length !== next.agents.length) stand()
    lights.show(next.quota.windows)
    if (connected) send()
    wake()
  }
}
