// Small custom albedo atlas for each costume. Dimensions match the islands in forms.py.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const cream = '#ffe8bd', gold = '#ffc56c', ink = '#341a25';
const rect = (x,y,w,h,color,opacity=1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" opacity="${opacity}"/>`;
const line = (d,color,width=1) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const motifs = {
  leaf:'M-8 3Q-1 4 5 -4M-2 2Q-7 1 -6 -3Q-2 -2 -2 2M1 0Q3 -1 6 2Q3 4 1 0M1 -1Q-3 -3 0 -5Z',
  wave:'M-8 3C-3 3 -3 -4 2 -4C8 -4 7 2 3 2C0 2 1 -2 3 -1M2 2Q4 4 8 3',
  star:'M-5 0H5M0 -5V5M-3 -3L3 3M3 -3L-3 3',
  anchor:'M-5 0Q0 8 5 0M0 3V-3M-2 -1H2M0 -3A1 1 0 1 0 -.1 -3',
  diamond:'M-8 0L0 -5L8 0L0 5ZM-2 0L0 2L2 0L0 -2Z',
  hive:'M-4 0L-2 -4H2L4 0L2 4H-2ZM-1 0H1',
  mushroom:'M-5 0Q0 -9 5 0ZM-1 0L-2 4H2L1 0M-2 -1h.2m3 -1h.2',
  fish:'M-6 -3L-6 3Q0 -4 6 0Q0 5 -6 -3ZM3 0h.2',
  shell:'M-1 4L-6 -1Q-1 -8 6 -1L1 4ZM0 3V-4M-1 3L-3 -3M1 3L3 -3',
  sun:'M-3 0A3 3 0 1 0 3 0A3 3 0 1 0 -3 0M-7 0h2M7 0H5M0 -5V-4M0 5V4M4 3l1 1M-4 -3l-1 -1M4 -3l1 -1M-4 3l-1 1',
  wheat:'M0 5V-5M0 0Q-4 -1 -4 -4Q0 -3 0 0M0 4Q4 3 4 0Q0 1 0 4M0 0Q4 -1 4 -4Q0 -3 0 0M0 4Q-4 3 -4 0Q0 1 0 4',
  shield:'M-4 -4H4V-1Q4 3 0 5Q-4 3 -4 -1ZM-1 -2H1L0 2Z',
  knot:'M-7 -3C-2 -3 1 4 5 4C10 4 7 -4 3 -1L0 2C-5 6 -10 1 -5 -3M0 -3L2 -4M-3 0L0 -3',
};
const stamp = (style,color,x,y,scale=1,angle=0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${line(motifs[style],color,1.38)}</g>`;

function strip(y,w,style,color) {
  return rect(0,y-15,w,18,ink,.15)+rect(0,y-13,w,1.3,color)+rect(0,y,w,1.7,color)+
    repeat(w/16,i=>stamp(style,color,8+16*i,y-6))+
    repeat(w/4,i=>rect(i*4,y-16.5,2.5,.86,color,.86));
}

// Place broad folds beneath the border and leave contrasting needlework on top.
function pattern(i,[cloth,trim],crowd) {
  const style = ({honey_pepe:'hive',suds:'wave',dock_kid_a:'anchor',dock_kid_b:'wave',ferro_boatman:'anchor',
    ice_fisher_a:'star',ice_fisher_b:'fish',fisher_reed:'wave',pilgrim_sage:'shell',herder_brindle:'diamond',
    truffle:'mushroom',tuck:'diamond',knotwell:'knot',guard:'shield',monk:'sun',pilgrim:'shell',
    shopper:'diamond',traveller:'wave',porter:'knot',farmhand:'wheat',child:'star'})[i] ?? 'leaf';
  const dye='#'+cloth;
  const pale = ['pilgrim_sage','ferro_boatman','honey_pepe'].includes(i);
  const border = crowd ? (i==='porter'?cream:'#'+trim) :
    pale ? (i==='pilgrim_sage'?'#a6573d':dye) : ['miss_quill','brother_rake','brushwell'].includes(i)?gold:cream;
  const base = pale ? cream : i==='dock_kid_a'?'#493d46':dye;
  const cape = ({villager:'#326354',shopper:'#782d31',guard:'#2f4157'})[i] ?? dye;
  let s = rect(0,0,256,256,'white') + rect(0,0,256,96,base);
  if(i==='ferro_boatman') s+=repeat(16,j=>rect(j*16,0,8,49,dye));
  if(i==='knotwell'||i==='tuck') s+=rect(107,0,42,39,cream);
  if(i==='porter'||i==='farmhand'||i==='child') {
    s+=repeat(16,j=>rect(j*16,0,6,94,border,.12))+repeat(6,j=>rect(0,2+j*13,256,5,border,.16));
  }
  const placket = ['miss_quill','pilgrim_sage','old_murmur','ice_fisher_b','brushwell','old_rook','guard','monk','pilgrim','shopper','child','farmhand','porter'].includes(i);
  if (placket) {
    s+=rect(123,0,10,91,ink,.45)+rect(122,0,1.6,91,border)+rect(132,0,1.6,91,border);
    s+=repeat(4,j=>rect(126,7+j*7,4,3,gold));
    s+=repeat(3,j=>stamp('leaf',border,115,47+j*11,.95,-65));
  }
  if (crowd) {
    s+=rect(0,30,256,12,ink,.43)+rect(0,32,256,8,'#62332b');
    for (const y of [33,38]) s+=repeat(43,j=>rect(j*6,y,3.6,1,gold,.83));
  }
  // The painter wears splashes from his palette. The boatman's blue anchors sit above the waves.
  if(i==='brushwell') {
    for (const [x,y,c] of [[97,62,'#ff9670'],[103,50,'#74c9d0'],[148,56,gold],[143,67,'#e15656']])
      s+=`<path transform="translate(${x} ${y})" fill="${c}" d="M-3 3L-2 -2L0 -7L2 -3L5 -2L3 3L-1 1L-3 6ZM5 2h2v2h-2Z"/>`;
  } else if (i==='honey_pepe') {
    s+=repeat(16,j=>stamp('hive',dye,16*j,71,.9));
  } else if(!['tuck','child','dock_kid_a','farmhand','porter','knotwell'].includes(i)) {
    s+=repeat(8,j=>placket && j===3?'':stamp(style,border,16+32*j,64,1.53));
  }
  s+=strip(91,256,['ferro_boatman','ice_fisher_a'].includes(i)?'wave':style,border);
  s+=rect(0,96,256,48,cape);
  s+=repeat(16,j=>rect(16*j,96,5,27,ink,.13));
  s+=strip(139,256,style,i==='honey_pepe'?cream:border);
  if(crowd) {
    // This island is the sleeve in the crowd. The painted cloth and cuff are vertex-tinted.
    s+=rect(0,144,128,64,'#fff9ec')+strip(198,128,style,'#996444');
  } else {
    s+=rect(0,144,128,64,cream)+strip(203,128,style,dye);
    for (const x of [36,91]) s+=repeat(10,j=>rect(x,147+j*4,1.5,2.5,dye,.76));
    if (i==='truffle') s+=stamp('mushroom','#ab4529',64,178,1.5);
    if (i==='honey_pepe') s+=stamp('hive',dye,64,172,1.1)+stamp('hive',dye,57,181)+stamp('hive',dye,71,181);
  }
  const straw = ['honey_pepe','ferro_boatman','pilgrim_sage','villager','pilgrim','farmhand'].includes(i);
  const hat = straw?'#edb55a':i==='guard'?'#9eb6cb':i==='truffle'?'#c84a2e':i==='knotwell'?'#9e5450':
    ['suds','child','porter'].includes(i)?'#'+trim:dye;
  s+=rect(0,208,208,48,hat);
  if(straw) {
    s+=repeat(12,j=>repeat(26,k=>rect(k*8+(j%2)*3,208+j*4,5,1.6,'#884320',.45)));
    s+=rect(0,226,208,8,i==='villager'?dye:'#86382a');
  } else if(i==='guard') {
    s+=rect(0,234,208,16,'#334362')+repeat(16,j=>rect(5+j*13,228,2.4,2.4,gold));
  } else {
    s+=repeat(32,j=>rect(1+6.5*j,208,2,46,ink,.22));
  }
  s+=strip(251,208,style,i==='suds'?dye:cream);
  // Neutral panels multiply into the existing pigments on cuffs, boots and belts.
  s+=rect(192,144,64,64,'#fff8eb');
  for(const y of [151,199]) {
    s+=rect(192,y-2,64,5,'#a96c47',.42)+repeat(10,j=>rect(194+j*6,y,3.5,1.3,'#6b4034'));
  }
  // Lock highlights and directional combing. Strand colour comes from the vertex paint.
  s+=rect(128,144,64,64,'#f2e6dc');
  s+=repeat(22,j=>line(`M${129+j*2.65} 144q-3 19 1 32t0 32`,j%3===0?'#ad8580':'#fff9f0',1.28));
  if(i==='lanternSpirit') {
    s=rect(0,0,256,256,'white')+rect(0,0,256,96,'#fff6df')+strip(87,256,'wave','#c47039');
    s+=repeat(16,j=>rect(8+16*j,1,1.3,78,'#daa959',.64));
    s+=repeat(8,j=>stamp('sun','#bd6536',32*j+16,32,1.6));
    s+=rect(0,16,256,3,'#c47039');
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256">${s}</svg>`);
}

export async function weave(dir) {
  const palette = JSON.parse(fs.readFileSync(new URL('./palette.json',import.meta.url),'utf8'));
  const roles = JSON.parse(fs.readFileSync(new URL('./crowd.json',import.meta.url),'utf8'));
  const textures = new Map();
  for (const [key,colors] of Object.entries({...palette,...roles})) {
    const crowd = Object.hasOwn(roles,key);
    const name = (crowd?'crowd_':'npc_')+key;
    const pixels = await sharp(pattern(key,crowd?colors.slice(1):colors,crowd)).resize(256).removeAlpha().raw().toBuffer();
    // A few roles have no cape or hat. Blank unused islands before compression.
    const cape = !crowd || ['villager','shopper','pilgrim','traveller','guard'].includes(key);
    const hat = key!=='monk';
    let seed = 42;
    for (let y=0;y<256;y++) for(let x=0;x<256;x++) {
      if ((x>=208 && y>=208) || (key==='lanternSpirit' && y>=96)) continue;
      if ((!cape && y>=96 && y<144) || (!hat && y>=208) || (crowd && y>=144 && y<208 && x>=128 && x<192)) {
        const k=(256*y+x)*3;
        pixels.fill(255,k,k+3);
        continue;
      }
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      const t=x*Math.PI/128;
      const roll = Math.cos(t*13+1.03*Math.sin(t*5+y*.065));
      const fold=y<144||x<128? .11*roll-.13*Math.pow(Math.max(0,-roll),6)+.048*Math.cos(t*39+y*.08):0;
      const grain=(seed/4294967296-.5)*.118+.022*Math.sin(y*2.7+x*.39);
      for (let c=0;c<3;c++) {
        const k=(256*y+x)*3+c;
        pixels[k]=Math.min(255,pixels[k]*(1+grain+fold));
      }
    }
    const image = sharp(pixels,{raw:{width:256,height:256,channels:3}});
    await image.clone().png().toFile(path.join(dir,name+'.png'));
    textures.set(name+'.glb',await image.webp({quality:crowd?78:86}).toBuffer());
  }
  const glow = await sharp(Buffer.from([0,0,0,255,255,255]),{raw:{width:2,height:1,channels:3}})
    .resize(16,8,{kernel:'nearest'}).png().toBuffer();
  fs.writeFileSync(path.join(dir,'glow.png'),glow);
  textures.set('glow',glow);
  return textures;
}
