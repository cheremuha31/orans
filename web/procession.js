// AI-Model: gpt-6.3-astra, claude-opus-5-6
import * as THREE from "./vendor/three.js"

const TAU = Math.PI * 2
const { sin, cos, min, max, abs, sqrt } = Math
const clamp = (x, a, b) => min(b, max(a, x))

// Cross-sections run from the floor to the crown.
// Local +Z faces the viewer; the congregation looks towards -Z.
function vestment(profile, segments, folds, mode = "") {
  const vertices = [], indices = []
  for (let j = 0; j < profile.length; j++) {
    const [y, width, depth, shift, amplitude] = profile[j]
    for (let i = 0; i <= segments; i++) {
      const a = TAU * i / segments
      const pleat = 1 + amplitude * (
        .76 * cos(folds * a + .9 * y) +
        .24 * cos(folds * 2 * a - 1.1 * y)
      )
      const back = max(0, cos(a))
      let drop = 0
      if (mode === "hood" || mode === "collar") {
        drop = .19 * back ** 3 * max(0, 1 - j * .32)
      }
      if (mode === "robe") {
        drop = .045 * back ** 2 * sin(y * Math.PI)
      }
      vertices.push(
        sin(a) * width * pleat,
        y - drop,
        shift + cos(a) * depth * pleat
      )
      if (i && j) {
        const k = j * (segments + 1) + i
        indices.push(k - segments - 2, k - segments - 1, k,
          k - segments - 2, k, k - 1)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// A hanging embroidered strip following the curve of the back.
function stoleGeometry(left, right) {
  const rows = [
    [.043, .360, .087],
    [.156, .315, .085],
    [.325, .251, .081],
    [.49, .213, .077],
    [.67, .196, .079],
  ]
  const vertices = [], indices = []
  for (let i = 0; i < rows.length; i++) {
    const [y, z, w] = rows[i]
    for (const u of [left, right]) {
      vertices.push(w * u, y + (i === 0 ? .036 * abs(u) : 0), z + .02)
    }
    const k = i * 2
    if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function velvet() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { pulse: { value: 0 } },
    vertexShader: `
      varying vec3 N;
      varying vec3 V;
      varying vec3 pigment;
      varying float altitude;
      varying vec3 at;
      void main() {
        at = position;
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.);
        mat3 m = mat3(instanceMatrix);
        vec3 norm = normal / vec3(
          dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2])
        );
        N = normalize(normalMatrix * m * norm);
        V = -p.xyz;
        pigment = instanceColor;
        altitude = position.y;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec3 N;
      varying vec3 V;
      varying vec3 pigment;
      varying float altitude;
      varying vec3 at;
      uniform float pulse;
      void main() {
        vec3 n = normalize(N);
        vec3 v = normalize(V);
        if (!gl_FrontFacing) n = -n;
        float edge = pow(1.-abs(dot(n,v)),3.4);
        float key = max(0.,dot(n,normalize(vec3(-.68,.8,-.45))));
        float bounce = max(0.,dot(n,normalize(vec3(.6,.4,.7))));
        float upward = max(0.,n.y);
        vec3 amber = vec3(1.,.423,.096);
        // Engraved strokes along the folds, denser in the shade, gone in the distance.
        float light = .16 + .62*bounce*bounce + key*.9;
        float stroke = .5 + .5*sin(atan(at.x,at.z)*46. + at.y*5.);
        float near = 1.-smoothstep(9.,21.,length(V));
        light *= 1. - near*.55*smoothstep(.35,.95,stroke)*(1.-key);
        vec3 col = pigment * light * 1.25;
        col += amber * (.065*key + .024*upward);
        col += amber * edge * (.34 + key*.95 + pulse*.3);
        float haze = smoothstep(15.,32.,length(V));
        col = mix(col,vec3(.071,.034,.026),haze*.31);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

export function procession(scene, makeBatch, put, finish) {
  const fabric = velvet()
  const gold = new THREE.MeshBasicMaterial({
    color: 0xf2af50, side: THREE.DoubleSide,
  })
  const red = new THREE.MeshStandardMaterial({
    color: 0xb51e26, emissive: 0x51040b,
    roughness: .94, side: THREE.DoubleSide,
  })
  const handMaterial = new THREE.MeshStandardMaterial({
    color: 0xd79858, emissive: 0x542509, roughness: .8,
  })
  const haloMaterial = new THREE.MeshBasicMaterial({
    color: 0xffcd69, fog: false,
  })

  const batches = []
  function batch(geo, mat, n = 500) {
    const mesh = makeBatch(scene, geo, mat, n)
    batches.push(mesh)
    if (mat === fabric) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(n * 3), 3
      )
    }
    return mesh
  }

  const robe = batch(vestment([
    [.012, .427, .335, .018, .10],
    [.046, .438, .330, .012, .11],
    [.135, .402, .306, .008, .12],
    [.26, .333, .262, -.004, .13],
    [.40, .278, .230, -.018, .105],
    [.535, .259, .221, -.035, .09],
    [.66, .292, .221, -.057, .075],
    [.747, .310, .209, -.071, .055],
    [.813, .242, .170, -.085, .035],
    [.842, .119, .110, -.094, .015],
    [.85, .008, .008, -.097, 0],
  ], 24, 10, "robe"), fabric)

  const hood = batch(vestment([
    [.78, .228, .229, -.015, .05],
    [.815, .217, .228, -.025, .045],
    [.873, .197, .218, -.044, .04],
    [.963, .176, .196, -.077, .035],
    [1.058, .158, .164, -.105, .025],
    [1.123, .113, .128, -.127, .02],
    [1.161, .060, .076, -.153, .012],
    [1.177, .008, .009, -.173, 0],
  ], 20, 6, "hood"), fabric)

  const collar = batch(vestment([
    [.772, .235, .236, -.012, .044],
    [.787, .231, .234, -.012, .044],
  ], 24, 6, "collar"), gold)

  const hem = batch(vestment([
    [.037, .441, .338, .014, .107],
    [.048, .443, .337, .014, .107],
  ], 28, 10), gold)

  const stole = batch(stoleGeometry(-1, 1), red)
  const leftEdge = batch(stoleGeometry(-1.08, -.9), gold)
  const rightEdge = batch(stoleGeometry(.9, 1.08), gold)

  const sphere = new THREE.SphereGeometry(1, 8, 6)
  const knees = batch(sphere, fabric, 1000)
  const shoulders = batch(sphere, fabric, 1000)
  const upper = batch(new THREE.CylinderGeometry(.093, .132, 1, 8, 1, true), fabric, 1000)
  const forearm = batch(new THREE.CylinderGeometry(.058, .116, 1, 8, 1, true), fabric, 1000)
  const cuff = batch(new THREE.CylinderGeometry(.066, .071, 1, 10), gold, 1000)
  const hands = batch(sphere, handMaterial, 1000)
  const thumb = batch(sphere, handMaterial, 1000)
  const fingers = batch(new THREE.CapsuleGeometry(.012, .064, 2, 5), handMaterial, 4000)
  const halo = batch(new THREE.TorusGeometry(.251, .0075, 3, 28), haloMaterial)
  const sign = batch(new THREE.OctahedronGeometry(1), gold, 1000)

  const root = new THREE.Matrix4()
  const local = new THREE.Matrix4()
  const result = new THREE.Matrix4()
  const tilt = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const angle = new THREE.Euler()
  const v = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const start = new THREE.Vector3()
  const end = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const shade = new THREE.Color()
  const activeColor = new THREE.Color(0xe08a2c)
  const palette = [
    0x611c2e, 0x4a1c22, 0x74251c,
    0x35204a, 0x6b2424, 0x48204a,
  ]

  function stamp(mesh, matrix, color) {
    result.multiplyMatrices(root, matrix)
    const i = mesh.count++
    mesh.setMatrixAt(i, result)
    if (color) mesh.setColorAt(i, color)
  }

  function part(mesh, x, y, z, sx, sy, sz, color, rz = 0, rx = 0) {
    q.setFromEuler(angle.set(rx, 0, rz))
    local.compose(v.set(x, y, z), q, scale.set(sx, sy, sz))
    stamp(mesh, local, color)
  }

  function segment(mesh, a, b, color, thickness = 1) {
    direction.subVectors(b, a)
    const len = max(.001, direction.length())
    direction.divideScalar(len)
    tilt.setFromUnitVectors(up, direction)
    v.addVectors(a, b).multiplyScalar(.5)
    local.compose(v, tilt, scale.set(thickness, len, thickness))
    stamp(mesh, local, color)
  }

  function begin(pulse) {
    fabric.uniforms.pulse.value = pulse
    for (const m of batches) m.count = 0
  }

  function person(p, id, lift, energy, vertical, detailed) {
    const s = p.s
    q.setFromEuler(angle.set(0, p.turn, 0))
    root.compose(
      v.set(p.x, p.y + .015, p.z),
      q, scale.set(s, vertical, s)
    )
    shade.setHex(palette[id % palette.length])
    shade.lerp(activeColor, energy * .69)

    local.identity()
    stamp(robe, local, shade)
    stamp(hood, local, shade)
    stamp(collar, local)
    stamp(stole, local)
    stamp(leftEdge, local)
    stamp(rightEdge, local)
    if (detailed) {
      stamp(hem, local)
      // The lozenge of the sun: this place belongs to no religion.
      part(sign, 0, .43, .244, .034, .074, .012, null, 0, -.2)
      part(sign, 0, .29, .266, .014, .03, .01, null, 0, -.24)
    }

    // The halo sits behind the hood, so the head occludes its lower arc.
    part(halo, 0, .989 + lift * .035, -.218,
      1, 1, 1, null, 0, -.13)

    for (const side of [-1, 1]) {
      part(knees, side * .211, .124, -.214,
        .171, .126, .261, shade, side * .09)
      part(shoulders, side * .244, .715, -.059,
        .127, .129, .145, shade)

      // Folded at rest; elbows spread, forearms turn up, palms open.
      const ex = side * (.317 + lift * .155)
      const ey = .477 + lift * .278
      const ez = -.068 - lift * .045
      const wx = side * (.257 + lift * .316)
      const wy = .371 + lift * .699
      const wz = -.302 + lift * .13

      start.set(side * .239, .732, -.055)
      end.set(ex, ey, ez)
      segment(upper, start, end, shade)
      start.copy(end)
      end.set(wx, wy, wz)
      segment(forearm, start, end, shade)

      if (detailed || lift > .04) {
        start.lerp(end, .87)
        segment(cuff, start, end)
      }
      if (lift < .035) continue

      const palmY = wy + .057 * lift
      part(hands, wx, palmY, wz,
        .044, .075, .026, null, -side * .19, -.12)
      part(thumb, wx - side * .041, palmY + .012, wz - .008,
        .018, .039, .017, null, side * .65)
      if (detailed || lift > .5) {
        for (let f = 0; f < 4; f++) {
          const spread = (f - 1.5) * .021
          const length = 1 - .13 * abs(f - 1.5)
          part(fingers, wx + spread, palmY + .072, wz,
            .78, length, .78, null, -spread * 4, -.13)
        }
      }
    }
  }

  return {
    begin,
    person,
    end() { finish(...batches) },
  }
}

// A pair of long, forked silk standards in the nave.
export function standards(scene) {
  const group = new THREE.Group()
  const fabric = new THREE.MeshStandardMaterial({
    color: 0x941122, emissive: 0x320307, roughness: .91,
    side: THREE.DoubleSide,
  })
  const thread = new THREE.MeshBasicMaterial({
    color: 0xc78941, side: THREE.DoubleSide,
  })
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0xe2a34c })

  function point(u, v) {
    return new THREE.Vector3(
      u * .95,
      6.55 - v * (6.55 + .88 * abs(u)),
      .085 * cos(u * 9 + v * 1.2) + .075 * sin(v * 5)
    )
  }

  function strip(a, b, material, z) {
    const vertices = [], indices = []
    const cols = 24, rows = 16
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const p = point(a + (b - a) * i / cols, j / rows)
        vertices.push(p.x, p.y, p.z + z)
        if (i && j) {
          const k = j * (cols + 1) + i
          indices.push(k - cols - 2, k - 1, k,
            k - cols - 2, k, k - cols - 1)
        }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return new THREE.Mesh(geo, material)
  }

  group.add(strip(-1, 1, fabric, 0))
  for (const side of [-1, 1]) {
    group.add(strip(side * .945, side * .97, thread, .009))
    group.add(strip(side * .84, side * .852, thread, .012))
  }

  const lines = []
  function line(x1, y1, x2, y2) {
    lines.push(x1, y1, .19, x2, y2, .19)
  }
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32
    const b = (i + 1) * TAU / 32
    line(.38 * cos(a), 2.65 + .38 * sin(a),
      .38 * cos(b), 2.65 + .38 * sin(b))
    const r = i % 4 ? .46 : .64
    line(.415 * cos(a), 2.65 + .415 * sin(a),
      r * cos(a), 2.65 + r * sin(a))
  }
  for (const side of [-1, 1]) {
    line(-.34, 2.65, 0, 2.65 + side * .16)
    line(0, 2.65 + side * .16, .34, 2.65)
    line(0, 2.65 + side * .105, .045, 2.65)
    line(0, 2.65 + side * .105, -.045, 2.65)
    line(0, 1.9, 0, .59)
    line(0, .59, side * .69, -.27)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3))
  group.add(new THREE.LineSegments(geo, lineMaterial))

  for (const side of [-1, 1]) {
    const banner = group.clone()
    banner.position.set(side * 7.03, 5.41, 1.9)
    banner.rotation.y = -side * .22
    scene.add(banner)
  }
}

// Equal world-space treads with perspective-correct, widening ranks.
export function ranks(count, aspect) {
  if (!count) return { counts: [], rows: 0 }
  const compact = aspect < .84
  const rows = clamp(Math.round(sqrt(count * (compact ? .73 : .50))), 1, 23)
  const counts = []
  let remaining = count
  for (let i = 0; i < rows; i++) {
    const weight = (j) => 1.7 - 1.02 * j / max(1, rows - 1)
    let sum = 0
    for (let j = i; j < rows; j++) sum += weight(j)
    const ideal = remaining * weight(i) / sum
    const n = i === rows - 1 ? remaining :
      clamp(ideal >= 4 ? 2 * Math.round(ideal / 2) : Math.round(ideal),
        1, remaining - (rows - 1 - i))
    counts.push(n)
    remaining -= n
  }
  return { counts, rows }
}

// Only complete public words are eligible for the floating inscription.
export function publicFragment(agent) {
  if (!agent || agent.personal || !agent.by ||
      agent.phase !== "praying" || typeof agent.words !== "string") return ""
  const value = agent.words.replace(/\s+/gu, " ")
  const last = value.lastIndexOf(" ")
  if (last < 1) return ""
  const words = value.slice(0, last).trim().split(" ")
  let text = ""
  for (let i = words.length - 1; i >= 0 && i >= words.length - 3; i--) {
    const next = text ? `${words[i]} ${text}` : words[i]
    if (next.length > 27) break
    text = next
  }
  return text
}
