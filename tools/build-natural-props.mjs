// Build only the named nature kit. Keep unrelated environment kits and imported props untouched.
import { NodeIO, Logger, getBounds } from '@gltf-transform/core';
import sharp from 'sharp';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const source = path.join(root, 'art/tools/env/nature');
const output = path.join(root, 'public/assets/models/props');
const bounds = JSON.parse(fs.readFileSync(path.join(source, 'bounds.json'), 'utf8'));
const blender = process.env.BLENDER || (process.platform === 'darwin' ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
}).setLogger(new Logger(Logger.Verbosity.ERROR));
// Store only occupied atlas quadrants. All surfaces on one prop share a single
// sampler, and distant meshes retain just the baked palette.
const maps = new Map();
async function packPaint(doc, name) {
  const atlas = doc.getRoot().listNodes().find(node => node.getExtras().atlas)?.getExtras().atlas;
  if (!atlas) return;
  const coords = new Set(doc.getRoot().listMeshes().flatMap(mesh =>
    mesh.listPrimitives().map(prim => prim.getAttribute('TEXCOORD_0'))));
  if (!coords.size || coords.has(null)) throw new Error(name + ' lost texture coordinates');
  const uv = [];
  let u0 = 1, v0 = 1, u1 = 0, v1 = 0;
  for (const accessor of coords) for (let i = 0; i < accessor.getCount(); i++) {
    accessor.getElement(i, uv);
    u0 = Math.min(u0, uv[0]); v0 = Math.min(v0, uv[1]);
    u1 = Math.max(u1, uv[0]); v1 = Math.max(v1, uv[1]);
  }
  const x = Math.floor(u0*2), y = Math.floor(v0*2);
  const w = Math.ceil(u1*2)-x, h = Math.ceil(v1*2)-y;
  const boot = name.startsWith('grove_');
  const size = boot ? 96 : atlas === 'botany' ? 224 : 256;
  const key = [atlas,x,y,w,h,size].join('/');
  if (!maps.has(key)) {
    const image = sharp(path.join(source, atlas + '.png'));
    const meta = await image.metadata();
    const tile = Math.floor(meta.width / 2);
    maps.set(key, await image.extract({left:x*tile, top:y*tile, width:w*tile, height:h*tile})
      .resize(size*w,size*h).webp({quality:boot ? 52 : 83}).toBuffer());
  }
  for (const accessor of coords) for (let i = 0; i < accessor.getCount(); i++) {
    accessor.getElement(i, uv);
    accessor.setElement(i, [(uv[0]*2-x)/w, (uv[1]*2-y)/h]);
  }
  const texture = doc.createTexture(atlas).setMimeType('image/webp').setImage(maps.get(key));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const mat of doc.getRoot().listMaterials()) {
    // The five mint-coloured passage markers must stay legible against the hedge.
    if (name === 'pacha_illusion_hedge' && mat.getName() === 'fx_glow') continue;
    mat.setBaseColorTexture(texture);
    if (name.startsWith('river_boulder')) mat.setRoughnessFactor(.39);
    if (mat.getName() === 'fx_glow' && atlas === 'terrain') mat.setRoughnessFactor(.22);
  }
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sproto-nature-'));
const save = process.argv[2] ? [path.resolve(process.argv[2])] : [];
const files = new Map();
try {
  execFileSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1',
    '--python', path.join(source, 'sculpt.py'), '--', temp, ...save], { stdio: 'inherit' });
  for (const [name, target] of Object.entries(bounds)) {
    const tiers = [];
    for (const suffix of ['', '-lod1']) {
      const filename = name + suffix + '.glb';
      const doc = await io.read(path.join(temp, filename));
      await packPaint(doc, name);
      if (name === 'pacha_glow_mushrooms') {
        // The game multiplies this by the baked stem-to-gill gradient at both distances.
        const glow = doc.getRoot().listMaterials().find(mat => mat.getName() === 'fx_glow');
        glow.setEmissiveFactor([.92, .92, .92]);
      }
      // Occlusion is integrated into the sculpt's Pigment layer in Blender.
      doc.getRoot().setExtras({contactBake: 1});
      await doc.transform(weld(), prune({keepAttributes:true}), meshopt({encoder: MeshoptEncoder, level:'high'}));
      const bytes = await io.writeBinary(doc);
      const packed = (await io.readBinary(bytes)).getRoot();
      if (suffix && packed.listTextures().length) throw new Error(filename + ' has a distant texture');
      if (packed.listTextures().length > 1) throw new Error(filename + ' has too many textures');
      const box = getBounds(packed.listScenes()[0]);
      if ([...box.min,...box.max].some((x,i) => !Number.isFinite(x) || Math.abs(x-target[i]) > .005)) {
        throw new Error(filename + ' moved outside its placement envelope ' + JSON.stringify(box));
      }
      const parts = packed.listMeshes().flatMap(m => m.listPrimitives());
      if (!parts.length || parts.some(p => !p.getAttribute('COLOR_0'))) throw new Error(filename + ' lost pigment');
      const triangles = parts.reduce((sum,p) => sum + (p.getIndices() ?? p.getAttribute('POSITION')).getCount()/3, 0);
      tiers.push(triangles);
      files.set(filename, bytes);
    }
    console.log(name, ...tiers);
    if (tiers[0] > 4000 || tiers[1] >= tiers[0]) throw new Error(name + " needs a lighter mesh");
  }
  for (const [filename, bytes] of files) fs.writeFileSync(path.join(output,filename), bytes);
  console.log('Published', files.size, 'natural prop GLBs');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
