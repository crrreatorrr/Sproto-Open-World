// Two albedo atlases. Only the talking mushrooms have an additional light mask.
// Pixel islands are laid out by Companion.coat_uv in wildlife.py.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const { abs, cos, sin, exp, hypot, max, min, PI } = Math;
const tau = PI*2;
const bell = (x, width) => exp(-((x/width)**2));
const mix = (a,b,t) => a+(b-a)*t;
const white = [255,255,255];
// Double white running stitch inside the two diagonal edges of the kerchief.
// The two hems unwrap horizontally along the bottom of the bib panel.
function kerchief(x,y,grain) {
  const bib=y>212;
  const a=(x-128)*tau/250;
  const u=bib?abs(x-104)/101:abs(sin(a*.5));
  const v=bib?(y-215)/38:(y-103)/42;
  // Each column spans the entire drop to the hem, including at the knot.
  const drop=1-.61*u;
  const crease=v*drop+.026*sin(3*a+v)+.055*u;
  const weave=grain*.064+.029*sin(x*1.2+y*1.78);
  const tone=.94+.23*bell(crease-.26,.075)-.29*bell(crease-.14,.061)
    -.19*bell(crease-.39,.08)+.074*cos(11*crease)+weave;
  const blue=[58,82,161].map(c=>c*tone);
  if(!bib) return blue;
  const d=(1-v)*38*drop;
  const rib=bell(d-.71,.65)+.54*bell(d-5.8,.62);
  const dash=(abs(x-104)+.26*d)%6;
  const stitch=(bell(d-2.1,.62)+bell(d-4.35,.62))*(dash<3.9?.98:.06);
  return blue.map((c,i)=>mix(c*(1-.4*rib),[247,241,221][i],stitch));
}

// Overlapping curved bristles. Coarse strokes define clumps and the fine
// strokes follow the same flow across the painted flank, crown and ruff.
function locks(width,height,flow) {
  let seed=1523;
  const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
  const values=new Float32Array(width*height);
  // Keep the underpainting visible through the fine topcoat. Each sweep
  // has a cooler hollow on one edge, a lifted ridge and a taper at the tip.
  for(const [length,girth,amount] of [[26,4.3,22],[16,1.8,18],[11,.84,15]]) {
    const layer=new Float32Array(width*height);
    for(let i=0;i<width*height*2.5/(length*girth);i++){
      const x0=random()*width,y0=random()*height;
      const a=flow(x0/width,y0/height)+.32*(random()-.5);
      const dx=cos(a),dy=sin(a),len=length*(.6+.74*random());
      const curve=(random()-.5)*.48;
      const value=amount*(random()-.48);
      const edge=random()<.5?-1:1;
      for(let j=0;j<len;j+=.5){
        const t=j/len;
        const bend=curve*len*t*(1-t);
        const w=girth*(.18+.82*sin(PI*t)**.72);
        for(let k=-w;k<=w;k+=.5){
          const x=Math.floor(x0+j*dx-(bend+k)*dy+width)%width;
          const y=Math.floor(y0+j*dy+(bend+k)*dx+height)%height;
          const m=y*width+x;
          const across=edge*k/w;
          const ridge=.45*bell(across+.24,.45)-.92*bell(across-.47,.38);
          const weight=.49*(1-across**4)*sin(t*PI)**.45;
          layer[m]=mix(layer[m],value+amount*(ridge+.54*t-.31),weight);
        }
      }
    }
    for(let i=0;i<values.length;i++) values[i]+=layer[i];
  }
  return (x,y)=>values[Math.floor(y)*width+Math.floor(x)];
}

// A single dark coffee-brown shape, a soft caramel lower crescent and
// a small off-centre window reflection. The UV has the same handedness
// on both eyes, even though the head is built in mirror symmetry.
function amberEye(u,v) {
  const x=(u-.5)*2,y=(v-.5)*2;
  const crescent=bell(y-.42+.28*x*x,.225)*bell(x,.58);
  const daylight=bell(y+.32,.22)*bell(x,.61);
  const glint=bell(hypot(x+.21,y+.21),.159)**.97;
  const bounce=bell(hypot(x-.25,y-.20),.092);
  return [51,35,32].map((base,c)=>
    base + [82,49,23][c]*crescent + [7,8,11][c]*daylight
    + [258,252,239][c]*glint + [163,144,119][c]*bounce);
}

async function akita() {
  const art=await sharp(path.join(import.meta.dirname,'../../../docs/concepts/nobu.webp'))
    .resize(1536,1024,{fit:'fill'}).removeAlpha().raw().toBuffer();
  const sample=(x,y,c)=>art[(Math.round(y)*1536+Math.round(x))*3+c];
  const flank=[[162,450,519],[199,384,550],[259,354,524],[355,349,501],
    [449,456,534],[515,457,552],[574,431,563],[642,491,575],[708,544,572]];
  const body=locks(256,100,(u,v)=>2.46-.56*v+.33*sin(8*u+5*v));
  const plume=locks(128,64,(u,v)=>1.62+.32*sin(7*u-5*v));
  const head=locks(128,64,(u,v)=>{
    const lateral=abs(u-.5)*2;
    const angle=.62+.4*v-1.23*bell(v-.24,.21)+.22*sin(6*lateral-3*v);
    return u<.5 ? PI-angle : angle;
  });
  return (x,y,grain)=>{
    if(y>=212) return kerchief(x,y,grain);
    if(y>=100&&y<148){
      if(x<96) return kerchief(x*2.66,y,grain);
      if(x<164) return amberEye((x-99)/62,(y-103)/42);
      if(x<208) {
        // Painted, peach-coloured velvet from inside the near ear.
        const u=(x-167)/38,v=(y-103)/42;
        const sx=662+(u-.5)*(14+44*v)-16*v;
        const sy=31+v*66;
        return white.map((_,c)=>mix(sample(sx,sy,c),[255,227,210][c],.51));
      }
      // Whisker follicles on the two sides of the muzzle.
      const u=(x-211)/42,v=(y-103)/42;
      let dots=0;
      for(const [a,b] of [[.54,.38],[.68,.43],[.8,.46],[.59,.55],[.72,.61],[.48,.51],[.52,.67],[.63,.72]]){
        dots+=bell(u-a,.022)*bell(v-b,.028);
      }
      return [252,243,233].map(c=>c-62*dots-12*bell(v-1,.24)+grain*4);
    }
    let sx,sy,strokes,shadow=0,warm=0;
    if(y<100) {
      const t=x*(flank.length-1)/256;
      const index=Math.floor(t);
      const [left,top,bottom]=flank[index].map((a,i)=>mix(a,flank[index+1][i],t-index));
      sx=left;
      sy=mix(top,bottom,y/100);
      strokes=body(x,y);
      shadow=bell(y-99,18)*.061;
    } else if(x<128) {
      sx=184+1.19*x;
      sy=398+1.45*(y-148);
      strokes=1.02*plume(x,y-148);
    } else {
      const t=abs(x-192)/61,v=(y-151)/58;
      // The blaze and eye sockets are symmetric. Individual tufts are not.
      // Eye centres in the frontal unwrap are x = ±.09 and y = 1.079.
      const dx=t-.09/.24,dy=v-(1.227-1.079)/.391;
      sx=730-56*t;
      sy=91+25*v+5*t;
      strokes=head(x-128,y-148)*1.32;
      const brow=bell(dy+.094-.12*dx,.06)*bell(dx,.18);
      const socket=bell(dx,.154)*bell(dy+.15*dx,.084);
      const blaze=bell(t,.195)*bell(dy,.48);
      shadow=.219*socket+.074*brow+.065*bell(v-.95,.13)-.033*blaze;
      warm=.8*socket+.24*bell(v-.32,.24);
    }
    return white.map((_,c)=>{
      const brush=sample(sx,sy,c);
      // Preserve the warm paper light on the topcoat. The deeper strokes
      // pick up a cool violet reflected light underneath the white tips.
      const shade=mix(brush,[250,246,241][c],.41)+grain*1.6;
      const bristle=strokes<0 ? strokes*[1.18,1.1,.81][c] : strokes;
      return (shade+bristle)*(1-shadow)-warm*[0,13,24][c];
    });
  };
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
  const hound=await akita();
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
    const base = sharp(color,{raw:{width:256,height:256,channels:3}});
    await base.clone().png().toFile(path.join(dir,name+'.png'));
    textures.set(name+'.glb',await base.webp({quality:shade===hound?97:79,effort:6}).toBuffer());
    if (shade===mushrooms) {
      const lights = await sharp(glow,{raw:{width:256,height:256,channels:1}})
        .resize(128).toColourspace('b-w').png({compressionLevel:9}).toBuffer();
      await fs.writeFile(path.join(dir,name+'-glow.png'),lights);
      textures.set(name+'-glow',lights);
    }
  }
}
