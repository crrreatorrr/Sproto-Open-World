#!/usr/bin/env node
/**
 * Batch 5 (docs/ASSET-QA-BATCH-5.md): a Blender export from art/tools/batch5_creature.py → the shipped
 * game GLB (WebP textures, meshopt geometry and animation). Run from the repo root:
 *
 *   node art/tools/batch5-glb.mjs IN.glb OUT.glb [--tex 512]
 *
 * Never run it on a file with sockets (player.glb): prune can drop empty nodes.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

import { statSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  if (i < 0) return dflt;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const tex = Number(flag('--tex', '512'));
const [IN, OUT] = args;
if (!IN || !OUT) {
  console.error('usage: node art/tools/batch5-glb.mjs IN.glb OUT.glb [--tex 512]');
  process.exit(1);
}

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const doc = await io.read(IN);
await doc.transform(
  resample(),
  prune({ keepAttributes: true }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }),
  meshopt({ encoder: MeshoptEncoder }),
);
await io.write(OUT, doc);
const clips = doc.getRoot().listAnimations().map((a) => a.getName());
const tris = doc
  .getRoot()
  .listMeshes()
  .flatMap((m) => m.listPrimitives())
  .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
console.log(`wrote ${OUT}: ${Math.round(statSync(OUT).size / 1024)} KiB, ${tris} tris, clips ${clips.join(',')}`);
