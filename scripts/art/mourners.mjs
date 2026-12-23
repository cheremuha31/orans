// AI-Model: claude-opus-5-6
// Makes web/assets/mourners.glb from the museum's scans: three levels of detail, small textures.
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer draco3dgltf sharp
//   node build.mjs <folder with the four .glb> <output.glb>
import { Document, NodeIO } from "@gltf-transform/core"
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMeshQuantization } from "@gltf-transform/extensions"
import { dedup, join as merge, prune, quantize, simplifyPrimitive, transformPrimitive, unpartition, weldPrimitive } from "@gltf-transform/functions"
import draco from "draco3dgltf"
import { MeshoptSimplifier } from "meshoptimizer"
import sharp from "sharp"
const [dir, out] = process.argv.slice(2)
/** One normal for each corner, from the faces around it. */
function smooth(p) {
  const pos = p.getAttribute("POSITION").getArray(), ix = p.getIndices().getArray(), n = new Float32Array(pos.length)
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k])
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const o of [a, b, c]) for (let k = 0; k < 3; k++) n[o + k] += f[k]
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l }
  p.setAttribute("NORMAL", p.getAttribute("POSITION").clone().setArray(n))
}
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "draco3d.decoder": await draco.createDecoderModule() })
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene()
doc.createExtension(EXTTextureWebP).setRequired(true)
for (const id of ["1940.128", "1940.129", "1958.66", "1958.67"]) {
  const src = await io.read(`${dir}/${id}.glb`)
  const node = src.getRoot().listNodes().find((n) => n.getMesh())
  const mat = node.getMesh().listPrimitives()[0].getMaterial()
  const material = doc.createMaterial(id).setRoughnessFactor(0.6).setMetallicFactor(0)
  const tex = async (t, name, q) => doc.createTexture(name).setMimeType("image/webp").setImage(await sharp(t.getImage()).resize(1024, 1024).webp({ quality: q }).toBuffer())
  material.setBaseColorTexture(await tex(mat.getBaseColorTexture(), `${id} color`, 82))
  material.setNormalTexture(await tex(mat.getNormalTexture(), `${id} normal`, 86))
  const prim = node.getMesh().listPrimitives()[0]
  const m = node.getWorldMatrix()
  // stand on the floor, one unit high
  const pos = prim.getAttribute("POSITION"); const v = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  const tp = (p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i])
  for (let i = 0; i < pos.getCount(); i++) { const p = tp(pos.getElement(i, [])); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]) } }
  const s = 1 / (hi[1] - lo[1]), c = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
  const mm = m.map((x, i) => (i % 4 === 3 ? x : x * s)); for (let k = 0; k < 3; k++) mm[12 + k] = (m[12 + k] - c[k]) * s
  transformPrimitive(prim, mm); weldPrimitive(prim)
  for (const [lod, target, error] of [[0, 26000, 0.004], [1, 11000, 0.006], [2, 1100, 0.2]]) {
    const p = prim.clone(); for (const a of prim.listSemantics()) p.setAttribute(a, prim.getAttribute(a).clone()); p.setIndices(prim.getIndices().clone())
    if (lod === 2) { p.setAttribute("NORMAL", null); p.setAttribute("TEXCOORD_0", null); weldPrimitive(p) } // far away: the shape only
    simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: target / 85000, error, lockBorder: false })
    if (lod === 2) smooth(p)
    const q = doc.createPrimitive().setMaterial(lod === 2 ? null : material)
    for (const a of p.listSemantics()) { const x = p.getAttribute(a); q.setAttribute(a, doc.createAccessor().setType(x.getType()).setArray(x.getArray().slice()).setBuffer(buffer)) }
    q.setIndices(doc.createAccessor().setType("SCALAR").setArray(p.getIndices().getArray().slice()).setBuffer(buffer))
    console.log(id, lod, q.getIndices().getCount() / 3, "triangles", q.getAttribute("POSITION").getCount(), "vertices", hi.map((h, k) => ((h - lo[k]) * s).toFixed(2)))
    scene.addChild(doc.createNode(`${id}/${lod}`).setMesh(doc.createMesh(`${id}/${lod}`).addPrimitive(q)))
  }
}
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), prune())
await io.write(out, doc)
