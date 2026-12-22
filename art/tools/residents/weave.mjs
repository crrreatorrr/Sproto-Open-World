// Small custom albedo atlas for each costume. Dimensions match the islands in forms.py.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const strawHats = new Set(['honey_pepe','ferro_boatman','pilgrim_sage','villager','pilgrim','farmhand']);
const cream = '#ffe8bd', gold = '#ffc56c', ink = '#341a25';
const rect = (x,y,w,h,color,opacity=1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" opacity="${opacity}"/>`;
const line = (d,color,width=1,opacity=1) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${opacity}"/>`;
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const motifs = {
  wave:'M-8 3C-3 3 -3 -4 2 -4C8 -4 7 2 3 2C0 2 1 -2 3 -1M2 2Q4 4 8 3',
  star:'M-5 0H5M0 -5V5M-3 -3L3 3M3 -3L-3 3',
  anchor:'M-5 0Q0 8 5 0M0 3V-3M-2 -1H2M0 -3A1 1 0 1 0 -.1 -3',
  diamond:'M-8 0L0 -5L8 0L0 5ZM-2 0L0 2L2 0L0 -2Z',
  hive:'M-4 0L-2 -4H2L4 0L2 4H-2ZM-1 0H1',
  fish:'M-4 0L-7 3V-3ZM-4 0Q0 -6 6 0Q0 6 -4 0ZM2.6 0h.2',
  shell:'M-1 4L-6 -1Q-1 -8 6 -1L1 4ZM0 3V-4M-1 3L-3 -3M1 3L3 -3',
  sun:'M-3 0A3 3 0 1 0 3 0A3 3 0 1 0 -3 0M-7 0h2M7 0H5M0 -5V-4M0 5V4M4 3l1 1M-4 -3l-1 -1M4 -3l1 -1M-4 3l-1 1',
  shield:'M-4 -4H4V-1Q4 3 0 5Q-4 3 -4 -1ZM-1 -2H1L0 2Z',
  knot:'M-7 -3C-2 -3 1 4 5 4C10 4 7 -4 3 -1L0 2C-5 6 -10 1 -5 -3M0 -3L2 -4M-3 0L0 -3',
};
const stamp = (style,color,x,y,scale=1,angle=0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
  <g opacity=".25" transform="translate(0 .68)">${line(motifs[style],ink,2)}</g>${line(motifs[style],color,1.48)}</g>`;
const fill = (d,color,opacity=1)=>`<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
const dot = (x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
function sprig(x,y,c,angle,scale=1) {
  const branch='M-14 4Q-3 3 12 -5';
  const buds='M-7 3Q-14 1 -13 -6Q-6 -4 -7 3M-3 2Q2 1 5 7Q-2 8 -3 2M3 -1Q-2 -5 1 -10Q6 -6 3 -1M7 -2Q11 -9 16 -7Q14 -2 7 -2';
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
    ${line(branch,c,1.95)+fill(buds,c)+dot(-6,-5,1.45,c)}</g>`;
}

// A single course of embroidery. Leave quiet areas of unadorned fabric above it.
function hem(y,w,style,c) {
  let s=rect(0,y-2,w,6,ink,.21)+rect(0,y,w,2.4,c);
  if(style==='plain') return s+rect(0,y-5,w,1.6,c,.65);
  const n=Math.round(w/32);
  const size=w/n;
  s+=repeat(n,j=>{
    const x=(j+.5)*size;
    if(style==='leaf') return sprig(x,y-8,c,0,.79);
    if(style==='wave') return stamp('wave',c,x,y-11,size/16)+dot(x-10,y-14,1.7,c);
    if(style==='hive') return stamp(style,c,x,y-9,1.43)+dot(x+11,y-8,1.8,c);
    return stamp(style,c,x,y-10,style==='diamond'?1.68:1.49);
  });
  if(['fish','diamond','knot','shell'].includes(style)) s+=rect(0,y-20,w,1.7,c,.76);
  return s;
}

function patch(x,y,w,h,angle,c) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    ${rect(0,0,w,h,c)}<rect x="1" y="1" width="${w-2}" height="${h-2}"
    fill="none" stroke="#efd5a9" stroke-dasharray="3.3 2" stroke-width="1.5"/></g>`;
}
// The long coat island wraps over each side of the horse as a saddle blanket.
// Keep the upper field quiet behind the panniers and turn the braid at the corners.
function wardenCloth(alder) {
  const base=alder?'#27325b':'#175e5b', edge=alder?'#131e40':'#0b4142';
  const brass=alder?'#ffdfa2':'#e9ab48', pale=alder?'#fff6d7':'#ffe18a';
  const silk=alder?'#8093c7':'#4aaca0';
  const star=(x,y,size)=>`<g transform="translate(${x} ${y}) scale(${size})">
    ${fill('M0 -6L1.6 -1.4L5 0L1.6 1.4L0 6L-1.6 1.4L-5 0L-1.6 -1.4Z',pale)}</g>`;
  const braid=(x,y,n)=>`<g transform="translate(${x} ${y})">${repeat(n,j=>
    line(`M${8*j} 0l4 -1.5l4 1.5`,pale,1.65)+line(`M${8*j} 0l4 1.5l4 -1.5`,brass,1.65))}</g>`;
  const mountains=(x,y)=>`<g transform="translate(${x} ${y})">
    ${fill('M-20 5L-9 -3L-4 1L3 -7L16 5Z',silk,.72)}
    ${line('M-20 5L-9 -3L-4 1M-8 5L3 -7L16 5',brass,1.85)}
    ${fill('M-1 -2L3 -7L8 -2L4 -3L2 -1Z',pale)}${star(-8,-9,.88)}</g>`;
  const vine=(x,y)=>`<g transform="translate(${x} ${y})">
    ${line('M-19 3Q-9 7 0 -1T19 -4',brass,1.85)}
    ${fill('M-12 4Q-19 2 -18 -5Q-11 -4 -12 4M-6 3Q-11 -3 -5 -9Q-1 -4 -6 3M0 0Q9 -3 12 4Q4 7 0 0M7 -5Q8 -12 16 -12Q14 -6 7 -5',brass)}
    ${dot(0,-7,1.8,pale)+dot(16,1,1.9,pale)}</g>`;
  const emblem=alder?mountains:vine;
  let s=rect(0,0,256,144,base);
  s+=rect(0,66,256,30,edge)+rect(0,118,256,26,edge);
  for(const x of [17,235]) {
    s+=rect(x,0,4,94,brass)+rect(x+1,0,1.5,93,pale);
    s+=repeat(8,j=>rect(x+(x<100?7:-5),j*8,1.8,4,silk));
  }
  s+=rect(19,65,218,1.6,brass)+braid(20,90,27)+rect(0,117,256,1.6,silk)+braid(0,138,32);
  s+=repeat(5,j=>emblem(42+j*43,81))+repeat(6,j=>emblem(21+j*42.5,131));
  // An inlaid shoulder badge and small woven diamonds over the flanks.
  s+=repeat(16,j=>fill(`M${8+j*16} 60l3 2l-3 2l-3 -2Z`,silk,.83));
  s+=rect(0,96,256,3,edge);
  if(alder) s+=repeat(8,j=>star(16+j*32,109,j%2?.73:.5));
  else s+=repeat(8,j=>line(`M${j*32} 104q16 10 32 0`,silk,1.5,.78));
  return s;
}

function pattern(i,[cloth,trim],crowd) {
  const style = ({honey_pepe:'plain',suds:'plain',dock_kid_a:'wave',dock_kid_b:'plain',ferro_boatman:'wave',
    ice_fisher_a:'wave',ice_fisher_b:'fish',fisher_reed:'plain',pilgrim_sage:'shell',herder_brindle:'diamond',
    truffle:'plain',tuck:'plain',knotwell:'knot',guard:'plain',monk:'plain',pilgrim:'shell',old_rook:'plain',
    shopper:'diamond',traveller:'wave',porter:'plain',farmhand:'plain',child:'plain'})[i] ?? 'leaf';
  const dye='#'+cloth;
  // Each swatch is the garment's starting dye, before applying the warm lighting
  // and fold shadows of the material painting. Keep skin and accessories neutral.
  const coat=({honey_pepe:'#ebcca0',ferro_boatman:'#f4d5aa',miss_quill:'#702f47',old_murmur:'#906383',
    dock_kid_a:'#54414a',dock_kid_b:'#306378',tuck:'#936142',suds:'#4e5d86',truffle:'#74703b',
    brushwell:'#375461',brother_rake:'#66504a',ice_fisher_b:'#a83732',herder_brindle:'#a23f34'})[i]??dye;
  const cape = ({villager:'#326354',shopper:'#782d31',guard:'#2f4157',honey_pepe:'#dd8d1a'})[i] ?? coat;
  const thread=({honey_pepe:'#d78a26',miss_quill:'#f7bb6f',ferro_boatman:'#364e78',pilgrim_sage:'#a25439',
    old_rook:'#967654',suds:'#b99460',truffle:'#ccaf78',brother_rake:'#dfba8d',tuck:'#522d23',
    old_murmur:'#f6d2ab',brushwell:'#edbf83',porter:'#e2b379'})[i]??(crowd?'#'+trim:cream);
  let s = rect(0,0,256,256,'white') + rect(0,0,256,96,coat);
  if(i==='ferro_boatman') s+=repeat(14,j=>rect(j*18,0,9,53,dye));
  if(['knotwell','tuck','dock_kid_a','dock_kid_b','child','farmhand'].includes(i)) {
    s+=fill('M96 0L130 35L161 0Z',cream)+line('M94 0L130 36L163 0',ink,3.3)+
      line('M98 0L130 32L159 0','#ae7743',1.7);
    for(const y of [15,25]) s+=dot(128,y,2.3,'#764a37');
  }
  // Two tailored side seams follow the body's taper.
  for(const x of [63,191]) s+=line(`M${x} 2q-6 28 -1 51t-4 36`,ink,2.8,.33);
  if(['miss_quill','pilgrim_sage','old_murmur','ice_fisher_b','brushwell','old_rook','guard','monk','pilgrim','shopper','child','farmhand','porter'].includes(i)) {
    s+=rect(124,0,8,90,ink,.33)+rect(123,0,2,90,thread,.83);
    s+=repeat(3,j=>dot(128,11+j*8,2.4,gold));
    if (i==='miss_quill'||i==='old_murmur') {
      s+=sprig(114,61,thread,-63,1.18)+sprig(142,59,thread,-112,.84);
    }
  }
  if (crowd) {
    s+=rect(0,30,256,12,ink,.43)+rect(0,32,256,8,'#713e2a');
    s+=repeat(32,j=>rect(j*8,33,5,1.5,gold,.7));
  }
  if(i==='brushwell') {
    s+=rect(124,0,11,91,cream);
    for (const [x,y,c] of [[99,64,'#ee7762'],[105,50,'#74c9d0'],[148,54,gold],[143,65,'#e15656']])
      s+=`<g transform="translate(${x} ${y})">${fill('M-3 3L-2 -2L0 -7L2 -3L5 -2L3 3L-1 1L-3 6ZM5 2h2v2h-2Z',c)+dot(-5,4,1.6,c)}</g>`;
  }
  if (i==='ferro_boatman'||i==='ice_fisher_a') {
    for(const x of [104,152]) s+=stamp(i==='ice_fisher_a'?'star':'anchor',thread,x,59,1.84);
  }
  if(i==='old_rook') {
    s+=patch(90,54,18,26,-15,'#795343')+patch(153,45,19,21,10,'#967253');
  }
  if(i==='guard') s+=fill('M116 42H140V70L128 81L116 70Z',cape)+stamp('shield',thread,128,60,1.95);
  if(i==='monk') s+=stamp('sun',thread,128,73,1.9);
  s+=hem(90,256,style,thread);
  s+=rect(0,96,256,48,cape);
  const capeStyle=({fisher_reed:'wave',ice_fisher_a:'plain',ice_fisher_b:'diamond',
    guard:'plain',honey_pepe:'hive',miss_quill:'plain',truffle:'leaf'})[i]??style;
  s+=hem(138,256,capeStyle,i==='honey_pepe'?cream:thread);
  if (i==='old_rook') s+=patch(74,109,20,25,-16,'#a07253')+patch(157,104,19,26,13,'#786051');
  if (i==='guard') s+=stamp('shield',gold,128,124,2);
  if (i==='brother_rake') s+=line('M128 104V122M122 111H134',gold,3);
  if (i==='rowan'||i==='alder') s=rect(0,0,256,256,'white')+wardenCloth(i==='alder');
  if (!crowd) {
    const flour=i==='tuck';
    const apronThread=({truffle:'#a34121',honey_pepe:'#d5790d',tuck:'#704027'})[i]??dye;
    s+=rect(0,144,64,64,flour?'#986142':cream);
    for (const x of [5,58]) s+=rect(x,145,1.5,54,apronThread,.53)+
      repeat(7,j=>rect(x<10?8:55,147+j*5,1.4,3,apronThread,.6));
    if(flour) {
      s+=line('M20 166L44 182M44 166L20 182M26 184L32 169L38 184Z','#f0bf89',2.8);
      s+=dot(32,174,3,cream);
      s+=rect(0,186,64,20,cream)+repeat(4,j=>line(`M${5+j*15} 189l9 11m0 -11l-9 11`,apronThread,3));
    } else if(i==='truffle') {
      for(const [x,y,r] of [[12,191,6],[32,186,9],[51,190,6]]) {
        s+=fill(`M${x-r} ${y}q${r} ${-r*2.2} ${2*r} 0Z`,apronThread)+rect(x-2,y,4,7,apronThread);
        s+=dot(x-1,y-3,1.55,cream);
      }
      s+=rect(0,199,64,2,apronThread);
    } else if(i==='honey_pepe') {
      s+=repeat(5,j=>line(`M${j*12+2} ${191-(j%2)*6}l3 -5h5l3 5l-3 5h-5Z`,apronThread,2.7));
      s+=rect(0,199,64,3,apronThread);
    } else s+=hem(201,64,i==='herder_brindle'?'diamond':i==='old_murmur'?'leaf':'wave',apronThread);
  }
  s+=rect(64,144,64,64,'#fff8e9')+rect(64,188,64,3,'#966445',.5)+rect(64,201,64,3,'#8a5133',.82);
  s+=repeat(10,j=>rect(66+j*6,194,4,2,'#a36845'));

  const straw = strawHats.has(i);
  const hat = straw?'#e3af68':i==='guard'?'#9eb6cb':i==='truffle'?'#bb4530':i==='knotwell'?'#9e5450':
    ['suds','child','porter'].includes(i)?'#'+trim:i==='dock_kid_a'?'#a73d36':coat;
  s+=rect(0,208,208,48,hat);
  if(straw) {
    if(!['pilgrim_sage','pilgrim'].includes(i)) {
      const ribbon = i==='villager'?dye:i==='honey_pepe'?'#9c692a':'#a03624';
      s+=rect(0,223,208,13,ink,.31)+rect(0,224,208,10,ribbon);
      s+=repeat(32,j=>rect(j*6.5,225,4.4,1.4,gold,.86));
      if(i==='honey_pepe') {
        s+=sprig(80,226,'#52643b',-18);
        for(const x of [74,85]) {
          s+=repeat(5,j=>dot(x+4*Math.cos(1.257*j),226+4*Math.sin(1.257*j),3.1,gold))+dot(x,226,2,'#704221');
        }
      }
    } else s+=repeat(16,j=>line(`M${j*13} 208v46`,'#966334',1.6));
    s+=rect(0,248,208,3,'#84522d')+rect(0,251,208,2,cream);
  } else if(i==='guard') {
    s+=rect(0,234,208,16,'#334362')+repeat(16,j=>dot(5+j*13,236,2.1,gold));
    s+=rect(0,246,208,2,gold);
  } else if (['dock_kid_a','dock_kid_b','ice_fisher_b','porter','child'].includes(i)) {
    // The cap crown samples the first quarter of the tile. Pre-stretch the
    // embroidery vertically to fit the narrow band below it.
    s+=rect(0,222,208,34,ink,.16)+rect(0,221,208,2,ink,.38);
    s+='<g opacity=".3">'+repeat(32,j=>line(`M${2+j*6.5} 209q-2 18 0 45`,ink,2.4))+'</g>';
    if(i==='ice_fisher_b') s+=repeat(12,j=>stamp('diamond',cream,9+j*17,237,1.05));
    else if(i.startsWith('dock')) {
      s+=line('M104 230V249M99 234H109M97 240Q104 258 111 240M102 227a2 3 0 1 0 4 0a2 3 0 1 0 -4 0',cream,3.2);
    } else s+=`<g transform="translate(104 237) scale(1 1.7)">${stamp(i==='child'?'star':'knot',cream,0,0,1.45)}</g>`;
  } else if(i==='truffle') {
    s+=repeat(16,j=>dot(4+j*13,218+(j%3)*10,2+j%4,cream));
    s+=rect(0,245,208,11,'#f5c289')+repeat(42,j=>rect(j*5,245,2,10,'#714125',.45));
  } else if(i==='old_rook') s+=patch(70,223,18,24,-14,'#977457');
  else if(i==='herder_brindle') s+=hem(251,208,'diamond',cream);
  else s+=rect(0,247,208,3,ink,.27);

  // Dark grooves, light edge wear and a double row of flax saddle stitching.
  s+=rect(192,144,64,64,'#f9dbb8');
  for (const y of [149,186,195,203]) {
    s+=rect(192,y-1,64,3,'#7d4634',.8)+repeat(11,j=>rect(192+j*6,y,3.9,1.5,'#fff8c9'));
  }
  for (const x of [196,250]) {
    s+=rect(x-1,151,3,35,'#7d4634',.65)+repeat(6,j=>rect(x,152+j*6,1.4,3.9,'#fff8c9'));
  }
  s+=rect(208,236,24,20,'#e6c199');
  for(const x of [212,219,226]) s+=repeat(4,j=>rect(x,237+j*5,1.6,3.4,cream));
  if(i==='lanternSpirit') {
    const lanternStamp=(style,color,x,y,scale=1)=>
      `<g transform="translate(${x} ${y}) scale(${scale})" opacity=".53">${line(motifs[style],ink,1.75)}</g><g transform="translate(${x} ${y-.66}) scale(${scale})">${line(motifs[style],color,1.52)}</g>`;
    const edge='#c47039';
    s=rect(0,0,256,256,'white')+rect(0,0,256,96,'#fff6df')+
      rect(0,72,256,18,ink,.19)+rect(0,74,256,1.3,edge)+rect(0,87,256,1.7,edge)+
      repeat(16,j=>lanternStamp('wave',edge,8+16*j,81))+repeat(64,j=>rect(j*4,70.5,2.5,.86,edge,.86));
    s+=repeat(16,j=>rect(8+16*j,1,1.3,78,'#daa959',.64));
    s+=repeat(8,j=>lanternStamp('sun','#bd6536',32*j+16,32,1.6));
    s+=rect(0,16,256,3,'#c47039');
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256">${s}</svg>`);
}

// Reuse the source painting at different scales. Work in luminance so each
// person's dye stays recognisable. Crop the gutters around the four swatches.
async function swatches() {
  const sheet=fs.readFileSync(new URL('./garments.webp',import.meta.url));
  async function crop(index,size) {
    const pixels=await sharp(sheet).extract({
      left:(index%2)*512+4,top:Math.floor(index/2)*512+4,width:504,height:504,
    }).resize(size,size).greyscale().raw().toBuffer();
    const mean=pixels.reduce((sum,x)=>sum+x,0)/pixels.length;
    // Subpixel sampling keeps the gathered folds continuous across the seams.
    return (u,v)=>{
      const x=Math.floor(u),t=u-x,row=(v%size)*size;
      return pixels[row+x%size]*(1-t)+pixels[row+(x+1)%size]*t-mean;
    };
  }
  return Promise.all([crop(0,128),crop(0,64),crop(1,64),crop(2,40),crop(3,64)]);
}

function shade(pixels,key,crowd,[linen,small,hide,straw,hair]) {
  const cape = crowd ? ['villager','shopper','pilgrim','traveller','guard'].includes(key) :
    !['ferro_boatman','tuck','suds','dock_kid_a','dock_kid_b','knotwell'].includes(key);
  const apron = ['honey_pepe','tuck','suds','dock_kid_b','herder_brindle','old_murmur','truffle'].includes(key);
  const hat = !['monk','brother_rake','miss_quill','old_murmur'].includes(key);
  const wicker = ['villager','suds','truffle'].includes(key);
  const offset = [...key].reduce((s,c)=>s+c.charCodeAt(0),0);
  for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
    const k=(256*y+x)*3;
    // Slightly gather the warp at the waist and the shoulder seam. The two
    // swatch scales break the repetition without painting a second map.
    const u=x+offset,v=y+offset;
    const warp=u+1.7*Math.sin(x*.076+y*.043)+1.15*Math.sin(x*.13-y*.056);
    // Bias-cut thread highlights and a fine weft survive the final UV resize.
    const weave=.024*Math.sin(1.68*x+.61*y)+.018*Math.sin(1.73*y-.41*x)
      +.009*Math.cos(2.7*x-1.36*y);
    const hemLight=.035*Math.cos(.65*y);
    let d;
    if(key==='lanternSpirit') {
      if(y<96) d=hide(u,v)*.007;
    } else if(y<96) {
      d=crowd && y>=31 && y<=40 ? hide(u,v)*.008 : linen(warp,y+8)*.0032
        +weave-.086*Math.exp(-((y-36)**2)/98)+(y>70?hemLight:0);
    } else if(y<144) {
      if(cape) d=linen(warp+47,y-60)*.0034+weave-.096*(144-y)/48+(y>119?hemLight:0);
    } else if(y<208) {
      if(x<64) {
        if(apron) d=linen(warp,y-125)*.0028+weave-.037;
      } else if(x<128) d=small(warp,y-144)*.0029+weave-.044;
      else if(x<192) d=hair(u,y-144)*.0058-.115;
      else d=hide(x,y)*.009-.02;
    } else if(x<208) {
      if(hat) d=strawHats.has(key)?straw(x,y)*.0064:
        key==='guard'?hide(x,y)*.01:small(warp,y-208)*.0018+weave;
    } else if(y<236) {
      if(wicker) d=straw(u,v)*.0077-.09;
    } else if(x<232) d=hide(x,y)*.009;
    if(d===undefined) {
      pixels.fill(255,k,k+3);
      continue;
    }
    if (key==='rowan'||key==='alder') {
      if (y<144) {
        // Two-tone diagonal twill. Darken the warp at the turn of the hem.
        d=d*.72+.039*Math.cos(1.56*x+1.2*y)+.022*Math.sin(1.74*x-1.5*y);
      }
    }
    // Reflected gold in the highlights keeps dark folds legible.
    for(let c=0;c<3;c++) {
      const color=pixels[k+c];
      const glint=Math.max(0,d)*[45,31,20][c];
      pixels[k+c]=Math.max(0,Math.min(255,color*(1+d*Math.min(1,1.45-color/255*.67))+glint));
    }
  }
}

export async function weave(dir) {
  const samples = await swatches();
  const palette = JSON.parse(fs.readFileSync(new URL('./palette.json',import.meta.url),'utf8'));
  const roles = JSON.parse(fs.readFileSync(new URL('./crowd.json',import.meta.url),'utf8'));
  const textures = new Map();
  for (const [key,colors] of Object.entries({...palette,...roles})) {
    const crowd = Object.hasOwn(roles,key);
    const name = (crowd?'crowd_':'npc_')+key;
    const pixels = await sharp(pattern(key,crowd?colors.slice(1):colors,crowd)).resize(256).removeAlpha().raw().toBuffer();
    shade(pixels,key,crowd,samples);
    const image = sharp(pixels,{raw:{width:256,height:256,channels:3}});
    await image.clone().png().toFile(path.join(dir,name+'.png'));
    if (key==='lanternSpirit') textures.set(name+'.glb',await image.webp({quality:78}).toBuffer());
  }
  return textures;
}
