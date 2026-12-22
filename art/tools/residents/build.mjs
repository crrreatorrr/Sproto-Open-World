// npm run build:residents -- optional/gallery.blend
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const root = path.resolve(import.meta.dirname, '../../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sproto-residents-'));
const blender = process.env.BLENDER || (process.platform === 'darwin' ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
}).setLogger(new Logger(Logger.Verbosity.ERROR));
const output = new Map();
try {
  execFileSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-t', '4',
    '-P', path.join(import.meta.dirname,'build.py'), '--', temp, ...process.argv.slice(2)], {stdio:'inherit'});
  for (const file of fs.readdirSync(temp).filter(f => f.endsWith('.glb')).sort()) {
    const doc = await io.read(path.join(temp,file));
    const actor = file.startsWith('npc_');
    // Float geometry in metres lets the population renderer adopt one mesh directly.
    await doc.transform(resample(), weld(), dedup(), prune({keepAttributes:true}),
      reorder({encoder:MeshoptEncoder,target:'size'}));
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
    const bytes = await io.writeBinary(doc);
    const scene = (await io.readBinary(bytes)).getRoot();
    const parts = scene.listMeshes().flatMap(m => m.listPrimitives());
    if (parts.length !== 1 || !parts[0].getAttribute('COLOR_0') || !!scene.listSkins().length !== actor)
      throw new Error('Unexpected draw or skin layout in ' + file);
    const dir = actor ? 'npcs' : 'life';
    output.set('models/' + dir + '/' + file,bytes);
  }
  if (output.size !== 56) throw new Error('Incomplete character set');
  for (const [rel,bytes] of output) fs.writeFileSync(path.join(root,'public/assets',rel),bytes);
  fs.writeFileSync(path.join(import.meta.dirname,'files.json'), JSON.stringify([...output.keys()],null,2)+'\n');
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
