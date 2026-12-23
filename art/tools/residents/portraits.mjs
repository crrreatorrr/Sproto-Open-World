// Register each portrait to the sculpt in visage.py. Landmarks are measured
// on 418-pixel tiles, in the original paintings' reading order.
import sharp from 'sharp';
import {expression} from './expressions.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';

// Role, horizontal centre, eye line, nose tip and smile line.
const studies = [
  [
    ['honey_pepe',216,146,244,317], ['miss_quill',212,144,248,320],
    ['suds',219,141,226,305], ['dock_kid_a',216,141,233,306],
    ['dock_kid_b',213,155,234,306], ['herder_brindle',218,137,237,313],
    ['old_murmur',217,142,231,321], ['truffle',214,142,222,294],
    ['tuck',217,133,235,308],
  ],[
    ['fisher_reed',211,121,194,275], ['ferro_boatman',211,119,184,261],
    ['brushwell',217,126,211,286], ['brother_rake',213,126,204,294],
    ['pilgrim_sage',211,116,232,303], ['old_rook',215,120,229,309],
    ['ice_fisher_a',214,111,188,284], ['ice_fisher_b',212,116,191,278],
    ['knotwell',213,103,198,284],
  ],[
    ['villager',210,139,241,328], ['farmhand',211,124,210,305],
    ['shopper',216,136,250,326], ['child',211,147,237,307],
    ['guard',212,98,198,290], ['monk',214,120,221,313],
    ['pilgrim',211,135,242,329], ['porter',213,116,222,302],
    ['traveller',216,123,237,316],
  ],
];
const clamp = a=>Math.max(0,Math.min(1,a));
function smooth(a) {
  const t=clamp(a);
  return t*t*(3-2*t);
}

async function register(sheet,index,landmarks,skin,hair) {
  const [role,cx,eyes,nose,mouth] = landmarks;
  const tint=Buffer.from(skin,'hex');
  const tile=await sharp(sheet).extract({width:418,height:418,left:418*(index%3),top:418*Math.floor(index/3)})
    .removeAlpha().blur(22).raw().toBuffer();
  const buf = Buffer.alloc(420*312*3);
  // Extend the complexion around the sides and onto the scalp. The ears,
  // hair, neck and facial hair are modelled separately in Blender.
  const guide=[[0,-66],[.378,eyes],[.565,nose],[.747,mouth],[1,420]];
  const gain=({ferro_boatman:1,porter:.95,guard:1,ice_fisher_a:1.02,
    knotwell:1.03,brother_rake:.99,suds:1,dock_kid_a:.96,child:1.05})[role]??1;
  for(let y=0;y<312;y++){
    const v=y/311;
    const j=guide.findIndex(([k])=>v<=k);
    const [a,l]=guide[Math.max(0,j-1)],[b,h]=guide[j];
    const line=l+(h-l)*(v-a)/(b-a||1);
    for(let x=0;x<420;x++){
      const u=x/419;
      const sourceY=Math.round(line);
      const sourceX=Math.round(cx+439*(u-.5));
      // Blend the painted jaw into the actual jaw, and the painted
      // forehead into the scalp. Suppress outlines from the source crop.
      const jaw = smooth((v-.68)/.28);
      const edge = Math.min(sourceX,417-sourceX);
      const fade=smooth((sourceY-2)/32)*smooth((405-sourceY)/65)
        *smooth((edge-26-86*jaw)/57);
      const offset=(y*420+x)*3;
      const p=(Math.max(0,Math.min(417,sourceY))*418+Math.max(0,Math.min(417,sourceX)))*3;
      for(let c=0;c<3;c++){
        const pigment=tile[p+c]*gain*(c===0?1:c===1?1.025:1.104) + 3;
        buf[offset+c]=Math.min(255,Math.round(tint[c]*(1-fade)+fade*(.67*tint[c]+.33*pigment)));
      }
    }
  }
  return sharp(buf,{raw:{width:420,height:312,channels:3}}).composite([{input:expression(role,hair)}]).png().toBuffer();
}

async function locks(warden) {
  const image=sharp(path.join(import.meta.dirname,'garments.webp'));
  const {width}=await image.metadata();
  const n=width/2;
  const grain=await image.extract({left:n+6,top:n+6,width:n-12,height:n-12})
    .greyscale().resize(116,104,{fit:'fill'}).raw().toBuffer();
  const result=Buffer.alloc(116*104*3);
  for(let y=0;y<104;y++) for(let x=0;x<116;x++){
    const k=y*116+x;
    const lock=x+.8*Math.sin(y*.071)+.21*Math.sin(y*.14+x*.15);
    const glint=19*Math.cos(1.89*lock)+10*Math.sin(lock*3.6);
    const value=(grain[k]-190)*1.16+190+glint+14*Math.sin(y*.139+.2*x);
    for(let c=0;c<3;c++) {
      // The same swatch follows long hair, mane and tail. The vertex colour
      // supplies the base dye, with cool sheen on black and copper in red.
      const shift=warden==='alder'?(c-1)*17:warden==='rowan'?(1-c)*16:(1-c)*6;
      const sheen=warden?24*Math.cos(y*.112+Math.sin(lock*.18))+.18*(value-180):0;
      result[k*3+c]=Math.max(55,Math.min(255,value+shift+sheen));
    }
  }
  return sharp(result,{raw:{width:116,height:104,channels:3}}).png().toBuffer();
}

export async function portraits(folder,textures) {
  const read=async name=>JSON.parse(await fs.readFile(path.join(import.meta.dirname,name+'.json'),'utf8'));
  const cast=await read('palette'), crowd=await read('crowd');
  const hair=await locks();
  const islands=await read('islands');
  const clothPanels={
    coat:[0,0,256,96], cape:[0,96,256,48], apron:[0,144,64,64],
    sleeve:[64,144,64,64], leather:[192,144,64,48], belt:[192,192,64,16],
    hat:[0,208,208,48], wicker:[208,208,48,28], strap:[208,236,24,20],
  };
  // Distinct underpaintings from the first and second sheets. Render their
  // expressions afresh against the corresponding complexion and hair colour.
  const wardens=[['rowan',5],['alder',8]];
  for(const [i,source] of studies.entries()){
    const [warden,reference]=wardens[i]??[];
    const group=warden ? [...source,[warden,...source[reference].slice(1)]] : source;
    const sheet=await fs.readFile(path.join(import.meta.dirname,'portraits-'+(i+1)+'.webp'));
    for(const [index,entry] of group.entries()){
      const id=entry[0],ambient=i===2;
      const name=(ambient?'crowd_':'npc_')+id;
      const skin=ambient?crowd[id][4]:cast[id][3];
      const centaur=id===warden;
      const face=await register(sheet,centaur?reference:index,entry,skin,ambient?crowd[id][3]:cast[id][2]);
      const strands=centaur?await locks(id):hair;
      const file=path.join(folder,name+'.png');
      const cloth=await fs.readFile(file);
      const layers=await Promise.all(Object.entries(islands).map(async ([key,[left,top,width,height]])=>{
        let img;
        if (key==='portrait') img=sharp(face);
        else if (key==='hair') img=sharp(strands);
        else if (centaur && key==='apron') img=dapples(id);
        else {
          const [x,y,w,h]=clothPanels[key];
          img=sharp(cloth).extract({left:x,top:y,width:w,height:h});
        }
        const input=await img.resize(width,height,{fit:'fill'}).sharpen({sigma:.72}).png().toBuffer();
        return {input,left,top};
      }));
      const atlas=await sharp({create:{width:256,height:256,channels:3,background:'white'}})
        .composite(layers)
        .webp({quality:ambient?86:90,smartSubsample:true,effort:5}).toBuffer();
      textures.set(name+'.glb',atlas);
      await sharp(atlas).png().toFile(file);
    }
  }
}

// The apron island follows the horse from croup to breast and spine to belly.
// Distort each dapple's soft edge along the hair growth, leaving clear space
// over the lower flank where the painted barrel joins vertex-tinted legs.
function dapples(id) {
  const alder=id==='alder';
  const stops=alder?
    [[0,49,49,62],[.25,99,104,119],[.6,76,77,88],[.84,61,61,74],[1,42,41,53]]:
    [[0,126,50,32],[.25,204,112,62],[.6,182,87,51],[.84,146,62,40],[1,105,46,33]];
  const silver=alder?[225,231,241]:[255,209,135];
  let seed=alder?392:672;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const spots=[];
  for(let i=0;i<42;i++){
    const x=i<32?8+random()*68:174+random()*61;
    const y=14+random()*(i<32?57:39);
    if(spots.some(s=>Math.hypot(x-s.x,y-s.y)<9)) continue;
    spots.push({x,y,w:3+random()*5,h:3+random()*4,opacity:.24+random()*.49});
  }
  const pixels=Buffer.alloc(240*128*3);
  for(let y=0;y<128;y++) for(let x=0;x<240;x++){
    const v=clamp(y/127+.035*Math.cos(.069*x)+.014*Math.sin(.142*x+.032*y));
    const j=stops.findIndex(s=>v<=s[0]);
    const a=stops[Math.max(0,j-1)],b=stops[j];
    const dark=smooth((v-a[0])/(b[0]-a[0]||1));
    const fur=random()-.5;
    const u=x+Math.sin(.27*y+.08*x)+.6*Math.cos(.7*x-.26*y);
    const t=y+.95*Math.sin(.34*x+.18*y)+fur*2.6;
    let light=0;
    for(const s of spots){
      const r=Math.hypot((u-s.x+.27*(t-s.y))/s.w,(t-s.y)/s.h);
      light=Math.max(light,s.opacity*smooth((1.17-r)/.91));
    }
    light*=alder?.63:.83;
    const grain=fur*13+3*Math.sin(.41*x+1.27*y)+1.8*Math.cos(.56*x-.64*y);
    for(let c=0;c<3;c++){
      const color=a[c+1]*(1-dark)+b[c+1]*dark;
      pixels[(240*y+x)*3+c]=Math.round(color*(1-light)+silver[c]*light+grain);
    }
  }
  return sharp(pixels,{raw:{width:240,height:128,channels:3}});
}
