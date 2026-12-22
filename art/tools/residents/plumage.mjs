// Surface details baked into the existing RGB atlas. The two lower corners
// remain clear for the eye disc and the white vertex-colour sample.
const { sin, cos, min, max, abs, exp, hypot, atan2, PI } = Math;
const clamp = x => min(1,max(0,x));
const glow = x => exp(-x*x);
const fade = (x,a,b) => clamp((x-a)/(b-a));
const tint = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
const shade = (a,t) => a.map(v=>v*t);

const pearl = [255,250,239], ink = [79,70,86];

// Re-use the hand-painted swatches at finer density on smaller features.
function tile(src,x,y) {
  // Feather opposite edges together, preserving stroke direction at repeats.
  const u = Math.floor(x+212*4)%212, v = Math.floor(y+116*4)%116;
  const pixel = (i,j) => {
    const k = (j*256+i)*3;
    return [src[k],src[k+1],src[k+2]];
  };
  const row = j => u<43 ? tint(pixel(u+212,j),pixel(u,j),u/43) : pixel(u,j);
  return v<27 ? tint(row(v+116),row(v),v/27) : row(v);
}

function bird(id,src,x,y) {
  const wing = y<144;
  if (!wing) {
    const down = tile(src,x*1.9,y*1.65);
    return down.map(c=>255+(c-255)*.87);
  }
  // Slant the vanes toward the tail, then deepen the shadows at their roots.
  const a = id==='eagle' ? 0 : .69;
  const u = x*cos(a)+y*sin(a), v = -x*sin(a)+y*cos(a);
  const down = tile(src,u*1.97,v*1.79+122);
  const p = x-.28*y+5*sin(y*.06);
  let color = pearl;
  switch (id) {
    case 'pigeon': {
      const bars = min(abs(p-85),abs(p-121));
      color = tint([241,233,246],ink,fade(bars,13,6));
      break;
    }
    case 'duck': {
      const edge = max(abs(p-78)-44,abs(y-87+.22*x+5*sin(.043*x))-21);
      const blue = tint([43,63,153],[54,142,224],glow((p-97)/25));
      color = tint([173,121,83],pearl,fade(edge,12,6));
      color = tint(color,blue,fade(edge,1,-3));
      break;
    }
    case 'gull': color = tint([79,71,89],pearl,fade(p,40,51)); break;
    case 'crow': color = tint([111,131,167],[182,185,207],glow((p-157)/61)); break;
    case 'hen': color = tint([204,161,137],pearl,fade(p,15,160)); break;
    case 'egret': color = tint([216,216,240],pearl,fade(y,134,34)); break;
    case 'eagle': color = tint([255,244,221],[159,122,127],fade(y,64,118)); break;
  }
  return color.map((c,k)=>c*(1.1-1.64*(255-down[k])/255));
}

function fish(id,src,x,y) {
  if (y>=144) {
    // Fins fan from the right edge toward the trailing (left) edge.
    const t = (235-x)/164;
    const ray = (y-200)/(4+8*t)+.42*sin(3*t);
    const ridge = cos(2*PI*ray);
    const pigment = id==='jump_fish' && sin(ray*3+3*t)>.72 && cos(30*t+ray*2)>.62;
    return shade([255,241,222],pigment ? .42 : .85+.18*ridge+.08*t-.1*cos(13*ray));
  }
  const scales = tile(src,2.31*x,1.91*y);
  const face = fade(x,172,211);
  const hue = id==='jump_fish' ? [165,210,137] : id==='salmon' ? [212,164,209] :
    id==='koi' ? [255,241,205] : [125,166,222];
  const dorsal = fade(y,74,15)*(1-.6*face);
  const glint = glow((y-46+6*sin(.043*x))/8);
  const lateral = glow((y-72+3*sin(.025*x))/1.9);
  const head = .94-.18*glow((y-44)/22)+.12*glow((y-66)/11)+.09*glow((x-193)/5);
  const wash = tint([255,255,255],hue,.66*dorsal);
  const painted = wash.map((c,i)=>c*(1.12+(scales[i]-255)*.0063+.19*glint-.24*lateral));
  return tint(painted,shade(pearl,head),face);
}

function shell(id,src,x,y) {
  const u=(x-128)*.555,v=y-72;
  const angle = atan2(u,-v);
  const radius = hypot(u,v);
  const line = angle*17-radius*.25;
  const flutes = .054*cos(line)+.035*cos(3*line);
  // Luminous pinpoints follow the shell spiral on both sides.
  const arc = radius*2*PI/26-angle;
  const rim = glow(sin(arc*.5)*3);
  const stars = glow(sin(arc*.5+.74)*5)*glow(sin(9*angle)*3);
  const highlight = glow((radius-45)/7)*glow((angle-1.09)/.53);
  const base = tint([83,174,158],[208,255,181],.5+.46*cos(arc-2.8));
  const crest = .24*glow(sin((arc-1.5)*.5)*3.2);
  return tint(shade(base,1+flutes-.41*rim+crest),pearl,clamp(2*stars+.9*highlight));
}

function membrane(id,src,x,y) {
  const t = x/256;
  if (id==='bee') {
    // Slender golden veins and cross-veins, catching light at different angles.
    const r = (y-72)/(13+31*t)+.25*sin(6*t);
    const rib = sin(PI*r);
    const cross = sin(PI*(3*t+.14*r+.17*cos(3.14*r)));
    const vein = min(abs(rib),abs(cross)*2.5+fade(t,.5,.33));
    const nacre = tint([251,226,194],[214,247,255],.5+.5*sin(11*t+y*.029));
    return tint(nacre,[177,101,40],glow(vein*(3+4*t)));
  }
  const fold = PI*(3*t+.28*sin(y*.023)*sin(3*t));
  const thread = .035*sin(34*fold+.17*y)+.05*cos(7*fold+.06*y)-.12*glow(sin(3*fold+.007*y)*7);
  const web = shade([245,217,208],.68+.33*abs(sin(fold))+thread);
  return tint(web,pearl,glow(sin(fold)*12));
}

function skin(id,src,x,y) {
  const c = tile(src,x*1.27,y*1.52);
  const seam = y-51-16*sin(.019*x)-4*cos(.075*x);
  const spot = sin(.09*x+.053*y)*sin(.077*y+.014*x)+.21*sin(.15*x+.166*y);
  const dots = fade(spot,.59,.78)*fade(y,91,27);
  const stripe = glow((seam-8)/7);
  const fleck = glow((seam+2)/3);
  return tint(shade(c,1.03-.48*dots-.35*stripe),pearl,fleck);
}

const brushes = {
  hen:bird, pigeon:bird, duck:bird, egret:bird, gull:bird, crow:bird, eagle:bird,
  jump_fish:fish, salmon:fish, canal_fish:fish, koi:fish,
  bee:membrane, bat:membrane, glow_snail:shell, frog:skin,
};

export function embellish(id,pixels) {
  const paint = brushes[id];
  if (!paint) return;
  const src = Buffer.from(pixels);
  const height = paint===fish||paint===bird ? 256:144;
  for (let y=0;y<height;y++) for (let x=0;x<256;x++) {
    if (y>=144 && (x<69||x>233)) continue;
    const rgb = paint(id,src,x,y);
    for (let c=0;c<3;c++) pixels[3*(y*256+x)+c] = min(255,max(0,Math.round(rgb[c])));
  }
}
