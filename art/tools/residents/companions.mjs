// Two small atlases, each with its matching light mask on the same UVs.
// Pixel islands are laid out by Companion.coat_uv in wildlife.py.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const { abs, cos, sin, exp, hypot, max, min, PI } = Math;
const tau = PI*2;
const bell = (x, width) => exp(-((x/width)**2));
const mix = (a,b,t) => a+(b-a)*t;
const white = [255,255,255];
const steel = [213,228,255];
const gold = [255,179,76];
const ink = [45,38,57];

// A wrapped metal plate, with a brushed grain, amber edging and recessed fasteners.
function shell(u,v,rows,plates,grain) {
  const a = tau*u;
  const col = u*plates;
  const seam = min(col%1,1-col%1);
  const edge = min(...rows.map(r=>abs(v-r)));
  const reflection = .78+.14*cos(a*4+.45*v)+.13*bell(seam-.3,.083)+.08*cos(a*12-v);
  const dark = .12*bell(edge,.055)+.13*bell(seam,.05);
  const scuff = .045*sin(v*136+sin(a*9))+.035*grain;
  const l = min(1, reflection-dark+scuff+.13*bell(edge-.037,.014));
  if (edge<.012 || seam<.013) return ink;
  if (edge<.035) return gold;
  const bolt = hypot((seam-.105)*1.6,edge-.076);
  if (bolt<.032) return edge<.073 ? white : gold;
  if (bolt<.052) return ink;
  return steel.map(c=>mix(c,255,.65)*l);
}

function hound(x,y,grain) {
  if (y<100) return shell((x-3)/250,(y-3)/94,[.09,.35,.68,.87],6,grain);
  if (y<148 || (y>=212 && x>=128)) {
    // Bias-cut folds beneath a double stitched edge and woven diamond braid.
    const bib = y>=212;
    const u = (bib ? (x-131)/74 : (x-3)/250);
    const v = bib ? (y-215)/38 : (y-103)/42;
    const t = u*(bib?4:14);
    const fold = .75+.15*cos(t*tau-v*2)+.07*sin(15*t+v)+grain*.06;
    const selvage = abs(v-.23);
    const diamond = abs(abs((t+1)%1-.5)+abs(v-.59)*1.95-.4);
    if (selvage<.033 || abs(v-.84)<.032 || diamond<.056) return white;
    if (selvage<.084 || diamond<.117) return [115,65,90];
    if (abs(v-.1)<.027 && (t*3)%1<.66) return gold;
    return [255*fold,237*fold,215*fold];
  }
  if (y<212 && x<128) return shell((x-3)/122,(y-151)/58,[.28,.72],4,grain);
  if (y<212) {
    // Keep steel around the muzzle and toes clear of dark panel lines.
    const t = (x-131)*tau/122;
    const f = .89+.06*cos(6*t)+.1*bell(y-173-6*sin(t),3)+.034*grain;
    return [237*f,250*f,255*f];
  }
  if (x<48) {
    const u=x-24, v=y-234, r=hypot(u,v);
    if (r<3) return [174,225,238];
    if (r<5 || abs(r-12)<1.2 || r>17) return ink;
    return (r>12 ? gold : steel).map(c=>c*(.78+.23*cos(.25*(u+v))+.06*grain));
  }
  const t = (x-51)*tau/74;
  if (abs(y-231)<2) return ink;
  if (abs(y-226)<2) return gold;
  const f=.82+.18*cos(5*t)+grain*.06;
  return [255*f,236*f,201*f];
}

function mushrooms(x,y,grain) {
  if (y>=184) {
    // Cream stem with honey-coloured fibres, warm towards the root.
    const t = (x-3)*tau/202;
    const root = (y-187)/66;
    const stria = .5+.5*sin(24*t+sin(8*t+.08*y)+.037*y);
    const shadow = max(0,root)**2*.23+stria**3*(.04+.1*root)+grain*.034;
    return [255-100*shadow,254-181*shadow,249-235*shadow];
  }
  const a=(x-3)*tau/250;
  if (y>=133) {
    // Alternate full gills with shorter secondary lamellae.
    const t = 24*a+sin(a*8+.04*y)*.36;
    const ridge = .5+.5*cos(t);
    const vein = ridge**2+.38*(1-ridge)**6*bell(y-145,13);
    const light = (.25+.75*vein)*(.9+.1*sin(y*.33));
    return [172+83*vein,92+154*vein,213+42*vein,light];
  }
  const r = y+3*sin(16*a+.2*sin(3*a));
  const edge = bell(r-122,4.7);
  const light = bell(r-114,3.6);
  const wisp = .5+.5*sin(14*a+1.5*sin(a*6+.027*y));
  const daub = .55*bell(y-57+15*sin(3*a),12)+.24*wisp+.21*grain;
  const fade = .34*bell(y-91,38)*(1-.73*wisp);
  return [230+34*daub-138*edge-173*fade,221+45*daub-125*edge-237*fade,249-75*edge+13*daub,light*.33];
}

export async function companions(dir,textures) {
  for (const [name,shade] of [['npc_nobu',hound],['npc_talking_mushrooms',mushrooms]]) {
    const color = Buffer.alloc(256*256*3);
    const glow = Buffer.alloc(256*256);
    let seed = 64;
    const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
      const swatch = x>=208 && y>=212;
      const [r,g,b,light=0] = swatch ? [...white,x>=232?1:0] : shade(x+.5,y+.5,rand()*2-1);
      const k = y*256+x;
      for (const [i,c] of [r,g,b].entries()) color[3*k+i] = min(255,max(0,c));
      glow[k] = Math.round(15*min(1,light))*17;
    }
    if (shade===mushrooms) {
      // Pearl pinpricks on the crown. Leave the raised pale studs to the mesh.
      for (let j=0;j<77;j++) {
        const cx = 5+246*rand(), cy=16+88*rand(), radius=1.1+rand()*2.5;
        for (let x=Math.floor(cx)-4;x<=cx+4;x++) for (let y=Math.floor(cy)-6;y<=cy+6;y++) {
          const k = y*256+x;
          const halo = bell(hypot(x-cx,(y-cy)*.65),radius);
          glow[k] = max(glow[k],Math.round(halo*7)*34);
        }
      }
    }
    if (shade===hound) {
      for (let y=231;y<237;y++) for(let x=21;x<27;x++) {
        if (hypot(x-23.5,y-233.5)<3) glow[y*256+x]=147;
      }
    }
    const base = sharp(color,{raw:{width:256,height:256,channels:3}});
    const lights = await sharp(glow,{raw:{width:256,height:256,channels:1}})
      .resize(128).toColourspace('b-w').png({compressionLevel:9}).toBuffer();
    await base.clone().png().toFile(path.join(dir,name+'.png'));
    await fs.writeFile(path.join(dir,name+'-glow.png'),lights);
    textures.set(name+'.glb',await base.webp({quality:79,effort:6}).toBuffer());
    textures.set(name+'-glow',lights);
  }
}
