/**
 * Run after baking settlement layouts. Project the final GLB triangles along the
 * game's sun onto each prop's local ground plane. A second near-vertical imprint
 * keeps foundations grounded on the lowest settings and beyond the shadow box.
 * Green stores occlusion, red above green stores lantern spill.
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const { sun, tiles } = read('src/world/districtLight.json');
const dir = 'public/assets/textures/environment/';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptDecoder.ready;
const cache = new Map();
async function geometry(file) {
  if (cache.has(file)) return cache.get(file);
  const doc = await io.read('public/assets/' + file);
  const parts = [];
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getWorldMatrix();
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      if (/water|glow|mist/.test(p.getMaterial()?.getName())) continue;
      const a = p.getAttribute('POSITION'), points = new Float32Array(a.getCount() * 3), tmp = [];
      for (let i = 0; i < a.getCount(); i++) {
        const [x, y, z] = a.getElement(i, tmp);
        for (let j = 0; j < 3; j++) points[3*i+j] = x*m[j] + y*m[j+4] + z*m[j+8] + m[12+j];
      }
      parts.push({ points, indices: p.getIndices()?.getArray() ?? Uint32Array.from({ length: a.getCount() }, (_, i) => i) });
    }
  }
  cache.set(file, parts);
  return parts;
}

const size = 512;
const N = size * 2; // supersample narrow leaves, posts and fence rails
function triangle(mask, v, a, b, c, value) {
  const x = v[a], y = v[a+1], u = v[b]-x, w = v[b+1]-y, s = v[c]-x, t = v[c+1]-y;
  const det = u*t - w*s;
  if (Math.abs(det) < 0.001) return;
  const x0 = Math.max(0, Math.ceil(x + Math.min(0,u,s))), x1 = Math.min(N-1, x + Math.max(0,u,s));
  const y0 = Math.max(0, Math.ceil(y + Math.min(0,w,t))), y1 = Math.min(N-1, y + Math.max(0,w,t));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const l = ((i-x)*t - (j-y)*s)/det, r = ((j-y)*u - (i-x)*w)/det;
    if (l >= 0 && r >= 0 && l+r <= 1) mask[j*N+i] = Math.max(mask[j*N+i],value);
  }
}
const out = [];
for (const [index,[name,X,Z,width]] of tiles.entries()) {
  const region = read('public/world/' + name + '/region.json');
  const cave = name === 'rootdeep';
  const ppm = N/width, shade = Buffer.alloc(N*N), contact = Buffer.alloc(N*N);
  const lights = [];
  for (const cell of region.cells) {
    if (Math.max(Math.abs(cell.cx*64+32-X),Math.abs(cell.cz*64+32-Z)) > width/2+70) continue;
    for (const [key,packed] of Object.entries(read('public/'+cell.json).props)) {
      const {path,size:bounds} = region.props[key];
      if (!path.endsWith('.glb') || bounds[1] < .16 || /bridge|cobble|bellmere_mosaic|pacha_mosaic|wf_moon_rug|sprout_piazza|sprout_walk|waterfall|terrace_wall|cliff|mist_sheet/.test(key)) continue;
      for (let i = 0; i < packed.length; i += 5) {
        const x = packed[i]-X, z = packed[i+2]-Z, yaw = packed[i+3], scale = packed[i+4];
        if (Math.max(Math.abs(x),Math.abs(z)) > width/2 + Math.max(...bounds)*scale) continue;
        const cx = x*ppm+N/2, cz = z*ppm+N/2;
        if (/lantern|lamp|mountains_beacon|sprout_standard|glowstone|crystal|fire_ring|brazier/.test(key)) lights.push([cx,cz,ppm*(cave ? 1.62 : 1.6)]);
        const C = Math.cos(yaw)*scale*ppm, S = Math.sin(yaw)*scale*ppm;
        // Lantern Hall has no sunlight. Pool the light at the doorstep,
        // clear of the shop's footprint, in its rotated local frame.
        if (key === 'rootdeep_cap_shop') lights.push([cx + 2.8*S, cz + 2.8*C, ppm*2.9*scale]);
        if (key === 'rootdeep_honeybells') lights.push([cx, cz, ppm*1.32*scale]);
        if (key === 'rootdeep_living_arch') lights.push([cx, cz, ppm*2.1*scale]);
        if (key === 'sprout_bed') {
          for (const end of [-2.71, 2.71]) lights.push([cx + end*C + .37*S, cz - end*S + .37*C, ppm*1.4]);
        }
        const cover = Math.min(1, bounds[1]*scale*.6+.32);
        for (const {points:p,indices:idx} of await geometry(path)) {
          const v = new Float32Array(p.length), foot = new Float32Array(p.length);
          for (let j = 0; j < p.length; j += 3) {
            const h = Math.max(0,p[j+1]*scale);
            const a = cx + C*p[j] + S*p[j+2], b = cz - S*p[j] + C*p[j+2];
            foot[j] = a; foot[j+1] = b; foot[j+2] = Math.max(0,1-h*.4);
            v[j] = a - h*ppm*sun[0]/sun[1]; v[j+1] = b - h*ppm*sun[2]/sun[1];
          }
          for (let j = 0; j < idx.length; j += 3) {
            const a = idx[j]*3, b = idx[j+1]*3, c = idx[j+2]*3;
            if (!cave) triangle(shade,v,a,b,c,205*cover);
            const ao = Math.max(foot[a+2],foot[b+2],foot[c+2]);
            if (ao) triangle(contact,foot,a,b,c,255*ao);
          }
        }
      }
    }
  }
  const blur = (data,sigma) => sharp(data, {raw:{width:N,height:N,channels:1}}).greyscale().blur(sigma).raw().toBuffer();
  const soft = await blur(shade,ppm*.27), occlusion = await blur(contact,ppm*.68);
  const pixels = Buffer.alloc(N*N*3);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const edge = Math.min(1, Math.min(i,j,N-1-i,N-1-j)/(N*.09)), k = i+j*N;
    const a = Math.min(255, soft[k]*.86+shade[k]*.14+occlusion[k]*.66+contact[k]*.55);
    pixels.fill(Math.round(edge*a), k*3,k*3+3);
  }
  for (const [x,z,r] of lights) {
    for (let j = Math.max(0,Math.floor(z-r)); j < Math.min(N,z+r); j++) for (let i = Math.max(0,Math.floor(x-r)); i < Math.min(N,x+r); i++) {
      const f = Math.max(0,1-((i-x)**2+(j-z)**2)/(r*r));
      const k = 3*(j*N+i);
      pixels[k] = Math.min(255,pixels[k]+(cave ? 150 : 200)*f*f);
    }
  }
  const input = await sharp(pixels,{raw:{width:N,height:N,channels:3}}).resize(size).png().toBuffer();
  out.push({input,left:index%4*size,top:Math.floor(index/4)*size});
  console.log(name, lights.length, 'light pools');
}
const texture = await sharp({create:{width:size*4,height:size*2,channels:3,background:'#000'}}).composite(out).webp({quality:82}).toBuffer();
const file = dir+'districts.webp';
if (process.argv.includes('--check')) {
  if (!texture.equals(fs.readFileSync(file))) throw new Error('Stale district lighting. Run npm run bake:districts.');
  console.log('District lighting is current.');
} else {
  fs.writeFileSync(file,texture);
}
