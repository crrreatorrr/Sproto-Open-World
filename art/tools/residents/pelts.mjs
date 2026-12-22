// Wildlife albedo. Upper 144 rows cover the flank, lower 112 detail the face and limbs.
// Bottom left holds the iris. Bottom right is white for paint-only details such as horns.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { embellish } from './plumage.mjs';
import { fur } from './fur.mjs';
import { eye } from './eyes.mjs';

const surfaces = {
  short: 'bat bee rabbit snow_hare marmot otter',
  curls: 'sheep lost_lamb',
  tufts: 'goat squirrel',
  down: 'hen pigeon crow gull duck egret eagle',
  cow: 'cow', deer: 'deer', cat: 'cat',
  scales: 'canal_fish jump_fish salmon koi',
  skin: 'frog', shell: 'glow_snail',
};

async function swatch(sheet, quadrant, height, offset=0) {
  // Inset the quadrant to keep neighbouring colours out of the filter footprint.
  const tile = sharp(path.join(import.meta.dirname, sheet+'.webp'))
    .extract({left:(quadrant%2)*512+8,top:(quadrant>>1)*512+8,width:496,height:496})
    .resize(256, sheet==='markings' && quadrant<2 ? height : 256, {fit:'fill'});
  if (sheet!=='markings'||quadrant>=2)
    tile.extract({left:0,top:(256-height)/2+offset,width:256,height});
  // Cool the cream underpainting before multiplying by the species' own colours.
  if (sheet==='markings'&&quadrant===3) tile.linear(1,17);
  if (sheet==='coats') tile.modulate({saturation:.32}).linear(1.12,-7);
  return tile.raw().toBuffer();
}

function flecks(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function mottling(shell) {
  const pixels = Buffer.alloc(256*256*3);
  const random = flecks(3);
  for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
    const ripple = .43*Math.sin(.11*x+.16*y)+.3*Math.sin(.19*x-.063*y)+.27*Math.cos(.21*x+.15*y);
    // Pearlescent growth rings on the shell, moss-like clusters on the frog.
    const wave = shell ? Math.sin(.46*Math.hypot(x-128,y-74)+ripple) : ripple;
    const shade = 231+(shell?21:46)*wave+14*(random()-.5);
    const k = 3*(256*y+x);
    pixels[k] = Math.min(255,shade-9);
    pixels[k+1] = Math.min(255,shade);
    pixels[k+2] = Math.min(255,shade+(shell?8:-23));
  }
  for (let i=0;i<110;i++) {
    const x = 6+random()*244, y = 6+random()*244, r = .85+random()*(shell?2:4);
    for (let j=Math.floor(y-r);j<y+r;j++) for (let k=Math.floor(x-r);k<x+r;k++) {
      const edge = Math.hypot(k-x,j-y)-r;
      if (edge<0) {
        const shadow = !shell && i%3!==0;
        const alpha = Math.min(1,-edge);
        for (let c=0;c<3;c++) {
          const p = 3*(j*256+k)+c;
          pixels[p] = pixels[p]*(1-alpha)+(shadow?[129,147,84][c]:255)*alpha;
        }
      }
    }
  }
  return pixels;
}

// Hand-placed islands follow the side projection from the tail (left) to the snout.
// Multiplication retains the small iridescent highlights on the scale edges.
function fishPattern(id) {
  let art = '';
  if (id==='koi') {
    art = `<g fill="#ff681e">
      <path d="M30 21q27 2 28 16t-8 19q11 21-4 27t-17 9q-9 2-11-21t12-50Z"/>
      <path d="M69 0H143q2 28-10 34 7 9-3 14-4 18-24 13t-12-24q-29 2-25-37Z"/>
      <path d="M104 72q18 1 20 22-2 12-15 13t-14-16q-10-13 9-19Z"/>
      <path d="M146 35c22-22 37 5 28 14 17 14-10 21-4 39-1 20-31 25-33 7 7-14-11-18 4-33q-6-15 5-27Z"/>
      <path d="M179 0H256V58q-18 20-32 10t-14-17q-25 4-21-22Z"/>
    </g>`;
  } else if (id==='jump_fish'||id==='salmon') {
    const trout = id==='jump_fish';
    if (trout) {
      art = `<defs><linearGradient id="stripe" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".48" stop-color="#ff7c9e"/>
        <stop offset="1" stop-color="#fff"/></linearGradient></defs>
        <path fill="url(#stripe)" d="M0 60Q114 50 202 40L205 86Q132 100 0 77Z"/>`;
    }
    const rand = flecks(577);
    for (let i=0;i<(trout?116:63);i++) {
      const x = 10+190*rand(), y = 10+(trout?76:54)*rand(), r = 1+rand()*1.9;
      art += `<ellipse cx="${x}" cy="${y}" rx="${r*.77}" ry="${r}" fill="#4b3841" fill-opacity=".84"/>`;
    }
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="144">
    <rect width="256" height="144" fill="white"/>${art}</svg>`);
}

function fadeBelly(pixels) {
  for (let y=87;y<144;y++) for (let x=0;x<256;x++) {
    const amt = Math.max(0,Math.min(1,(y-95+4*Math.sin(x*.12)+3*Math.sin(x*.53))/43));
    for (let c=0;c<3;c++) {
      const k = 3*(256*y+x)+c;
      pixels[k] = pixels[k]*(1-amt)+[255,234,196][c]*amt;
    }
  }
}

export async function coats(temp,textures) {
  const swatches = await Promise.all([0,1,2,3].map(i=>swatch('furs',i,256)));
  const short = await swatch('coats',0,112,44);
  const materials = ['short','curls','tufts','down','cow','deer','cat','scales'];
  for (const [surface,ids] of Object.entries(surfaces)) {
    let pixels;
    if (surface==='skin'||surface==='shell') {
      pixels = mottling(surface==='shell');
    } else {
      const i = materials.indexOf(surface);
      const flank = await swatch(i<4?'coats':'markings',i%4,144);
      if (surface==='cat'||surface==='deer') fadeBelly(flank);
      const face = surface==='scales' ? await swatch('markings',3,112,44) : short;
      pixels = Buffer.concat([flank,face]);
    }
    for (let y=238;y<256;y++) pixels.fill(255,3*(256*y+238),3*(256*y+256));
    for (const id of ids.split(' ')) {
      const paint = Buffer.from(pixels);
      embellish(id,paint);
      fur(id,paint,swatches);
      const layers = [{input:eye(id),left:0,top:192}];
      if (surface==='scales') layers.push({input:fishPattern(id),top:0,left:0,blend:'multiply'});
      const webp = await sharp(paint,{raw:{width:256,height:256,channels:3}})
        .composite(layers).webp({quality:surface==='down'||id==='bee'?87:90,smartSubsample:true}).toBuffer();
      const png = await sharp(webp).png().toBuffer();
      await fs.writeFile(path.join(temp,id+'.png'),png);
      textures.set(id+'.glb',webp);
    }
  }
}
