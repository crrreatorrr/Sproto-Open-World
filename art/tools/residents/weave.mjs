// Small custom albedo atlas for each costume. Dimensions match the islands in forms.py.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const cream = '#f9e5c3', gold = '#f2bd6c';
const rect = (x,y,w,h,color,opacity=1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" opacity="${opacity}"/>`;
const line = (d,color,width=1) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`;
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const motifs = {
  leaf:'M-7 3Q-1 4 5 -4M-2 2Q-7 1 -6 -3Q-2 -2 -2 2M1 0Q3 -1 6 2Q3 4 1 0M1 -1Q-3 -3 0 -5Z',
  wave:'M-8 3C-3 3 -3 -4 2 -4C8 -4 7 2 3 2C0 2 1 -2 3 -1M2 2Q4 4 8 3',
  star:'M-5 0H5M0 -5V5M-3 -3L3 3M3 -3L-3 3',
  anchor:'M-5 0Q0 8 5 0M0 3V-3M-2 -1H2M0 -3A1 1 0 1 0 -.1 -3',
  diamond:'M-8 0L0 -5L8 0L0 5ZM-2 0L0 2L2 0L0 -2Z',
  hive:'M-4 0L-2 -4H2L4 0L2 4H-2ZM-1 0H1',
  mushroom:'M-5 0Q0 -9 5 0ZM-1 0L-2 4H2L1 0',
  fish:'M-6 -3L-6 3Q0 -4 6 0Q0 5 -6 -3Z',
};
function strip(y,w,style,color) {
  return [0,13].map(d=>rect(0,y-d,w,1.3,color)).join('')+
    repeat(w/16,i=>`<g transform="translate(${8+16*i} ${y-6})">${line(motifs[style],color,1.45)}</g>`);
}

function pattern(id,[cloth]) {
  const i = id.replace('npc_','');
  const style = ({honey_pepe:'hive',suds:'wave',dock_kid_a:'anchor',dock_kid_b:'wave',ferro_boatman:'anchor',
    ice_fisher_a:'star',ice_fisher_b:'fish',fisher_reed:'wave',pilgrim_sage:'diamond',herder_brindle:'diamond',
    truffle:'mushroom',tuck:'diamond',knotwell:'wave'})[i] ?? 'leaf';
  const dye='#'+cloth;
  const pale = ['pilgrim_sage','ferro_boatman','honey_pepe'].includes(i);
  const border = pale ? (i==='pilgrim_sage'?'#b7704d':dye) : ['miss_quill','brother_rake','brushwell'].includes(i)?gold:cream;
  let s = rect(0,0,256,256,'white') + rect(0,0,256,96,pale?cream:dye);
  if(i==='ferro_boatman') s+=repeat(16,j=>rect(j*16,0,8,39,dye));
  if(i==='dock_kid_a') s+=rect(0,0,256,96,'#493d46');
  if(i==='knotwell'||i==='tuck') s+=rect(107,0,42,39,cream);
  if(['miss_quill','pilgrim_sage','old_murmur','ice_fisher_b','brushwell','old_rook'].includes(i)) {
    s+=rect(125,0,6,91,'#251627',.34)+rect(123,0,1.5,90,border)+rect(131,0,1.5,90,border);
    s+=repeat(4,j=>rect(126,12+j*8,4,3,gold));
    s+=repeat(3,j=>`<g transform="translate(115 ${51+j*10}) rotate(-65)">${line(motifs.leaf,border,1.5)}</g>`);
  }
  s+=strip(91,256,style,border);
  s+=rect(0,96,256,48,dye)+strip(139,256,style,i==='honey_pepe'?cream:border);
  s+=rect(0,144,128,64,cream)+strip(203,128,style,dye);
  const hat = ['honey_pepe','ferro_boatman','pilgrim_sage'].includes(i)?'#efb858':
    i==='truffle'?'#c84a2e':i==='knotwell'?'#9e5450':dye;
  s+=rect(0,208,208,48,hat)+strip(250,208,style,cream);
  s+=rect(192,144,64,64,'#f1d8be');
  for(const y of [150,201]) s+=repeat(10,j=>rect(194+j*6,y,3.5,1,'#6b4034'));
  // Lock highlights and directional combing. Strand colour comes from the vertex paint.
  s+=rect(128,144,64,64,'#f2e6dc');
  s+=repeat(22,j=>line(`M${129+j*2.65} 144q-3 19 1 32t0 32`,j%3===0?'#ad8580':'#fff9f0',1.28));
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256">${s}</svg>`);
}

export async function weave(dir) {
  const palette = JSON.parse(fs.readFileSync(new URL('./palette.json',import.meta.url),'utf8'));
  const textures = new Map();
  for (const [key,colors] of Object.entries(palette)) {
    const name = 'npc_'+key;
    const pixels = await sharp(pattern(name,colors)).resize(256).removeAlpha().raw().toBuffer();
    let seed = 42;
    for (let y=0;y<256;y++) for(let x=0;x<256;x++) {
      if (x>=208 && y>=208) continue; // white swatch for untextured pieces
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      const t=x*Math.PI/128;
      const fold=y<144||x<128? .067*Math.cos(t*16+.7*Math.sin(5*t+y*.07))+.04*Math.cos(t*39+y*.08):0;
      const grain=(seed/4294967296-.5)*.17+.021*Math.sin(y*2.7+x*.39);
      for (let c=0;c<3;c++) {
        const k=(256*y+x)*3+c;
        pixels[k]=Math.min(255,pixels[k]*(1+grain+fold));
      }
    }
    const image = sharp(pixels,{raw:{width:256,height:256,channels:3}});
    await image.clone().png().toFile(path.join(dir,name+'.png'));
    textures.set(name+'.glb',await image.webp({quality:87}).toBuffer());
  }
  const glow = await sharp(Buffer.from([0,0,0,255,255,255]),{raw:{width:2,height:1,channels:3}})
    .resize(16,8,{kernel:'nearest'}).png().toBuffer();
  fs.writeFileSync(path.join(dir,'glow.png'),glow);
  textures.set('glow',glow);
  return textures;
}
