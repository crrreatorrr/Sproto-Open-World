// node art/tools/build-wish-gem.mjs
// Hand-cut a closed biconical emerald with a faceted girdle, a second cut on
// each edge and the approved painted gemstone as its colour and emission map.
// Control points are in the drawing's pixel grid plus depth in the same units.
import { Document, NodeIO } from '@gltf-transform/core';
import { Vector3 } from 'three';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const positions = [], normals = [], uv = [], indices = [];
const url = path => fileURLToPath(new URL(path, import.meta.url));
const size = 1254, height = 1142;
const vertex = (p, n) => {
  positions.push(...p.toArray());
  normals.push(...n.toArray());
  uv.push((627 + p.x * height * .993) / size, (617 - p.y * height * .993) / size);
  return positions.length / 3 - 1;
};
const faces = [];
for (const front of [-1, 1]) {
  for (const sign of [-1, 1]) {
    const at = (x, y, depth) => new Vector3(sign * x, 617 - y, front * depth).divideScalar(height);
    const tip = at(0,46,0), crown = at(0,166,154), table = at(0,246,210);
    const upper = at(174,267,139), corner = at(309,360,0);
    const shoulder = at(182,450,196), side = at(157,568,232);
    const middle = at(0,568,274), keel = at(0,906,200);
    const hip = at(188,738,186), foot = at(309,790,0), point = at(0,1188,0);
    const cut = (a, b, c) => {
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      faces.push(front * n.z > 0 ? [a, b, c] : [a, c, b]);
    };
    cut(tip, crown, upper);
    cut(tip, upper, corner);
    cut(crown, table, upper);
    cut(table, upper, shoulder);
    cut(upper, corner, shoulder);
    cut(table, shoulder, side);
    cut(table, side, middle);
    cut(middle, side, keel);
    cut(shoulder, side, hip);
    cut(shoulder, hip, corner);
    cut(corner, hip, foot);
    cut(side, hip, keel);
    cut(hip, foot, point);
    cut(hip, point, keel);
  }
}

// Bevel each boundary towards the bisector shared by the two cuts. Adjacent
// faces reuse the same outer positions so even the sharp tips stay watertight.
const key = p => p.toArray().join(',');
const smooth = new Map();
const normal = ([a,b,c]) => b.clone().sub(a).cross(c.clone().sub(a)).normalize();
for (const face of faces) {
  for (const p of face) {
    if (!smooth.has(key(p))) smooth.set(key(p), new Vector3());
    smooth.get(key(p)).add(normal(face));
  }
}
for (const n of smooth.values()) n.normalize();
for (const face of faces) {
  const n = normal(face);
  const sides = face.map((_, i) => face[(i+1)%3].distanceTo(face[(i+2)%3]));
  const center = new Vector3();
  const perimeter = sides.reduce((a,b) => a+b);
  face.forEach((p,i) => center.addScaledVector(p, sides[i] / perimeter));
  const radius = center.clone().sub(face[0]).cross(face[1].clone().sub(face[0])).length() / sides[2];
  const inner = face.map(p => p.clone().lerp(center, Math.min(.16, .0019 / radius)).addScaledVector(n, .00048));
  indices.push(...inner.map(p => vertex(p,n)));
  for (let i=0; i<3; i++) {
    const j=(i+1)%3;
    const edge = normal([face[i], face[j], inner[j]]);
    const bevel = p => vertex(p, edge.clone().lerp(smooth.get(key(p)), .38).normalize());
    const a = bevel(face[i]), b = bevel(face[j]), c = vertex(inner[j], edge), d = vertex(inner[i], edge);
    indices.push(a,b,c, a,c,d);
  }
}

const doc = new Document();
const buffer = doc.createBuffer();
const attr = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
const image = await sharp(url('../source/starwell-emerald.png')).jpeg({ quality: 97, chromaSubsampling: '4:4:4' }).toBuffer();
const glow = doc.createTexture('Emerald caustics').setImage(image).setMimeType('image/jpeg');
const mat = doc.createMaterial('Emerald crystal').setMetallicFactor(0).setRoughnessFactor(.19)
  .setBaseColorTexture(glow).setBaseColorFactor([.24,.39,.31,1])
  .setEmissiveTexture(glow).setEmissiveFactor([.76,.98,.84]);
const gem = doc.createPrimitive().setMaterial(mat)
  .setIndices(attr('SCALAR',new Uint16Array(indices)))
  .setAttribute('POSITION',attr('VEC3',new Float32Array(positions)))
  .setAttribute('NORMAL',attr('VEC3',new Float32Array(normals)))
  .setAttribute('TEXCOORD_0',attr('VEC2',new Float32Array(uv)));
const mesh = doc.createMesh('Starwell • brilliant cut').addPrimitive(gem);
doc.createScene('Starwell').addChild(doc.createNode('Emerald').setMesh(mesh));
await new NodeIO().write(url('../../public/assets/models/interactables/wish_gem.glb'),doc);
console.log(indices.length/3, 'triangles');
