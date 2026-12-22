// Regenerate the Blender source GLBs and both shipping tiers. Optional argument: packed .blend path.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const blender = process.env.BLENDER || (process.platform === 'darwin' ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender');
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'sproto-trees-'));
const options = { cwd: root, stdio: 'inherit' };
try {
  execFileSync(process.execPath, ['art/tools/env/tree_atlas.mjs',temp],options);
  const save = process.argv[2] ? [path.resolve(process.argv[2])] : [];
  execFileSync(blender,['--background','--factory-startup','--python-exit-code','1','--python','art/tools/env/trees.py','--',temp,...save],options);
  execFileSync(process.execPath,['tools/build-env-props.mjs','trees'],options);
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
