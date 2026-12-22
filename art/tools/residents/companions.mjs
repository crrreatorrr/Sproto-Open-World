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
// The triangle runs from (3,215) and (205,215) to the point at (104,253).
function kerchief(x,y,grain) {
  const bib=y>212;
  const a=(x-128)*tau/250;
  const u=bib?abs(x-104)/101:abs(sin(a*.5));
  const v=bib?(y-215)/38:(y-103)/42;
  const crease=v+.36*u+.029*sin(3*a+v);
  const weave=grain*.046+.028*sin(x*1.2+y*1.78);
  const tone=.91+.28*bell(crease-.37,.098)-.33*bell(crease-.18,.082)
    -.23*bell(crease-.57,.102)+.095*cos(13*crease)+weave;
  const blue=[47,72,158].map(c=>c*tone);
  if(!bib) return blue;
  const d=(1-u-v)*38;
  const rib=bell(d-1.1,.83)+.51*bell(d-6.7,.8);
  const dash=(abs(x-104)+.37*y)%8;
  const stitch=(bell(d-2.6,.82)+bell(d-5.45,.82))*(dash<5.4?.94:.12);
  return blue.map((c,i)=>mix(c*(1-.4*rib),[224,233,255][i],stitch));
}

async function akita() {
  // Sample the white guard hairs in the refined concept, avoiding the
  // silhouette and scarf. Coordinates below are in the 1536 x 1024 painting.
  const art=await sharp(path.join(import.meta.dirname,'../../../docs/concepts/nobu.webp'))
    .resize(1536,1024,{fit:'fill'}).removeAlpha().raw().toBuffer();
  const detail=await sharp(path.join(import.meta.dirname,'coats.webp'))
    .extract({left:8,top:520,width:496,height:496}).greyscale()
    .resize(168,162,{fit:'fill'}).raw().toBuffer();
  const sample=(x,y,c)=>art[(Math.round(y)*1536+Math.round(x))*3+c];
  // Source x, upper boundary and lower boundary of the visible flank.
  const flank=[[162,450,519],[199,384,550],[259,354,524],[355,349,501],
    [449,456,534],[515,457,552],[574,431,563],[642,491,575],[708,544,572]];
  return (x,y,grain)=>{
    if((y>=100 && y<148) || y>=212) return kerchief(x,y,grain);
    let sx,sy,warm,shadow,tuft;
    if(y<100) {
      const t=x*(flank.length-1)/256;
      const index=Math.floor(t);
      const [left,top,bottom]=flank[index].map((a,i)=>mix(a,flank[index+1][i],t-index));
      sx=left;
      sy=mix(top,bottom,y/100);
      warm=bell(y-31,24)*.55;
      shadow=bell(y-99,23)*.085;
      tuft=detail[Math.floor(y)*168+Math.floor(x*.58+10*sin(.024*y))];
    } else if(x<128) {
      // Brush the tail and breeches in the direction of the long tufts.
      sx=184+1.19*x;
      sy=398+1.45*(y-148);
      tuft=detail[Math.floor((y-148)*2.48)*168+Math.floor(12+x*1.16)];
      warm=.27;
      shadow=.096*bell(y-210,14);
    } else {
      // The eyes, mouth and nose are geometry. Paint only the warm eye
      // sockets, nose bridge and sweep of the cheek hairs on the UV mask.
      const t=abs(x-192)/64,v=(y-148)/64;
      sx=1101-t*59;
      sy=501+39*v+9*t;
      tuft=detail[Math.floor(12+127*v)*168+Math.floor(47+t*98-25*v)];
      const socket=bell(t-.38,.177)*bell(v-.38+.062*(t-.38),.105);
      const blaze=bell(t,.22)*bell(v-.42,.49);
      shadow=.154*socket+.054*bell(v-.91,.133)-.036*blaze;
      warm=.53*bell(v-.25,.215)+.96*socket;
    }
    return white.map((_,c)=>{
      const brush=sample(sx,sy,c);
      const shade=mix(brush,[251,246,240][c],.46)+.37*(tuft-206)+3*grain;
      return shade*(1-shadow)-warm*[0,7,16][c];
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
    textures.set(name+'.glb',await base.webp({quality:shade===hound?91:79,effort:6}).toBuffer());
    if (shade===mushrooms) {
      const lights = await sharp(glow,{raw:{width:256,height:256,channels:1}})
        .resize(128).toColourspace('b-w').png({compressionLevel:9}).toBuffer();
      await fs.writeFile(path.join(dir,name+'-glow.png'),lights);
      textures.set(name+'-glow',lights);
    }
  }
}
