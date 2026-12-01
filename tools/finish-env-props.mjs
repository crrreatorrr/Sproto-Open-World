// Finishes both shipping LODs after import: Blender bakes local contact shadows into existing
// vertex colours, keeping mesh topology, texture UVs, pivots, emissives and material slots.
// Run node tools/finish-env-props.mjs; set BLENDER to a Blender executable when needed.
import { NodeIO, Logger } from '@gltf-transform/core';
import { weld } from '@gltf-transform/functions';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Matrix3, Matrix4, Vector3 } from 'three';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const directory = path.join(root, 'public/assets/models/props');
const blender = process.env.BLENDER || (process.platform === 'darwin' ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
io.setLogger(new Logger(Logger.Verbosity.ERROR));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'sproto-env-'));
const props = [];
function binary(folder, name, Type, values) {
  fs.writeFileSync(path.join(folder, name), Buffer.from(new Type(values).buffer));
}
try {
  for (const file of fs.readdirSync(directory).filter((n) => n.endsWith('.glb')).sort()) {
    const doc = await io.read(path.join(directory, file));
    if (doc.getRoot().getExtras().contactBake === 1) continue;
    const points = [], normals = [], faces = [], parts = [];
    for (const node of doc.getRoot().listNodes()) {
      const transform = new Matrix4().fromArray(node.getWorldMatrix());
      const rotation = new Matrix3().getNormalMatrix(transform);
      for (const prim of node.getMesh()?.listPrimitives() ?? []) {
        const material = prim.getMaterial();
        if (material?.getAlphaMode() === 'BLEND' || /glow|emiss|fx_water/i.test(material?.getName() ?? '')) continue;
        const pos = prim.getAttribute('POSITION'), normal = prim.getAttribute('NORMAL');
        if (!normal) continue;
        const offset = points.length / 3, value = [], v = new Vector3();
        for (let i = 0; i < pos.getCount(); i++) {
          points.push(...v.fromArray(pos.getElement(i, value)).applyMatrix4(transform).toArray());
          normals.push(...v.fromArray(normal.getElement(i, value)).applyNormalMatrix(rotation).toArray());
        }
        const indices = prim.getIndices()?.getArray() ?? Array.from({ length: pos.getCount() }, (_, i) => i);
        for (const index of indices) faces.push(index + offset);
        parts.push({ prim, offset, count: pos.getCount() });
      }
    }
    const folder = path.join(scratch, file);
    fs.mkdirSync(folder);
    const effectPositions = [];
    if (parts.length) {
      binary(folder, 'points', Float32Array, points);
      binary(folder, 'normals', Float32Array, normals);
      binary(folder, 'faces', Uint32Array, faces);
    } else {
      // Keep every alpha, UV and emissive sample. Compact the effect mesh's local positions
      // in Blender, where the same positional tolerance can be checked before we publish it.
      const primitives = doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
      const positions = [...new Set(primitives.map((prim) => prim.getAttribute('POSITION')))];
      for (const pos of positions) if (pos.getNormalized() && pos.getArray() instanceof Int16Array) effectPositions.push(pos);
      binary(folder, 'effect-positions', Int16Array, effectPositions.flatMap((pos) => Array.from(pos.getArray())));
    }
    props.push({ file, doc, parts, effectPositions });
  }
  fs.writeFileSync(path.join(scratch, 'list.json'), JSON.stringify(props.map((p) => p.file)));
  if (props.length) execFileSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(root, 'art/tools/env/bake_contact.py'), '--', scratch], { stdio: 'inherit' });
  for (const { file, doc, parts, effectPositions } of props) {
    const contacts = parts.length ? fs.readFileSync(path.join(scratch, file, 'contact')) : null;
    if (effectPositions.length) {
      const packed = fs.readFileSync(path.join(scratch, file, 'effect-positions'));
      const coords = new Int16Array(packed.buffer, packed.byteOffset, packed.byteLength / 2);
      let offset = 0;
      for (const pos of effectPositions) {
        const target = pos.getArray();
        target.set(coords.subarray(offset, offset + target.length));
        offset += target.length;
      }
    }
    for (const { prim, offset, count } of parts) {
      const prior = prim.getAttribute('COLOR_0');
      const rgba = prior?.getElementSize() === 4;
      const components = rgba ? 4 : 3;
      const colors = new Uint8Array(count * components);
      const value = [1, 1, 1, 1];
      for (let i = 0; i < count; i++) {
        if (prior) prior.getElement(i, value);
        const cavity = contacts[offset + i] / 7;
        for (let c = 0; c < 3; c++) colors[i * components + c] = Math.round(255 * value[c] * (1 - cavity * [0.42, 0.36, 0.29][c]));
        if (rgba) colors[i * components + 3] = Math.round(255 * value[3]);
      }
      const color = doc.createAccessor().setBuffer(doc.getRoot().listBuffers()[0]).setType(rgba ? 'VEC4' : 'VEC3').setArray(colors).setNormalized(true);
      prim.setAttribute('COLOR_0', color);
      if (prior && prior.listParents().length === 1) prior.dispose();
    }
    // Quantize to the prop's own local bounds. Fine details stay under a pixel at the far LOD.
    const far = file.endsWith('-lod1.glb');
    for (const { prim } of parts) {
      const position = prim.getAttribute('POSITION');
      if (position.getArray() instanceof Int16Array && position.getNormalized()) {
        const xyz = position.getArray();
        const step = far ? 32 : 8;
        for (let i = 0; i < xyz.length; i++) {
          if (Math.abs(xyz[i]) < 32760) xyz[i] = Math.max(-32767, Math.min(32767, Math.round(xyz[i] / step) * step));
        }
      }
      // The flat kit LODs already use one normal per triangle. glTF renders missing normals flat.
      if (far && !prim.getMaterial()?.getBaseColorTexture()) prim.setAttribute('NORMAL', null);
    }
    if (far && !parts.length) {
      for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('NORMAL', null);
    }
    await doc.transform(weld());
    for (const a of doc.getRoot().listAccessors()) if (a.listParents().length === 1) a.dispose();
    doc.getRoot().setExtras({ ...doc.getRoot().getExtras(), contactBake: 1 });
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    await io.write(path.join(directory, file), doc);
  }
  console.log('Finished', props.length, 'environment LOD files.');
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
