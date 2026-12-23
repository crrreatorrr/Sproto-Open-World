// A seamless brush tile for meadows and dry paths. Broad washes, broken
// bristle marks and tapered grass tufts share a neutral 50% grey midpoint.
import sharp from 'sharp';
const n = 768;
const paper = new Float32Array(n*n).fill(128);
let seed = 84263;
const rnd = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
function dab(x,y,w,h,angle,light,opacity,bend=0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = Math.ceil(Math.abs(c)*w+Math.abs(s)*h+1);
  const dy = Math.ceil(Math.abs(s)*w+Math.abs(c)*h+1);
  for (let j = Math.floor(y)-dy; j <= y+dy; j++) for (let i = Math.floor(x)-dx; i <= x+dx; i++) {
    const u = ((i-x)*c+(j-y)*s)/w;
    if (Math.abs(u)>1) continue;
    const v = ((j-y)*c-(i-x)*s)/h - bend*u*u;
    const wax = 1-u*u-v*v;
    if (wax <= 0) continue;
    const k = (j+n)%n*n + (i+n)%n;
    paper[k] += (light-paper[k]) * opacity * Math.min(1,wax*4);
  }
}
for (const [count,r,strength] of [[162,105,.38],[880,39,.42],[3200,17,.38],[20000,7,.42]]) {
  for (let i=0;i<count;i++) {
    const x = rnd()*n, y = rnd()*n;
    const a = -.35 + .5*rnd() + .45*Math.sin(y*.024)*Math.cos(x*.017);
    const w = r*(.4+.72*rnd()), h = w*(.15+.29*rnd());
    const light = 62+rnd()*132;
    dab(x,y,w,h,a,light,strength,.37);
    for (let j=0;j<4;j++) dab(x+w*(rnd()-.5),y+h*(rnd()*2-1),w*.7,.45+rnd()*1.1,a,light,.2);
  }
}
for (let i=0;i<1170;i++) {
  const x = rnd()*n,y = rnd()*n, base = 60+rnd()*112;
  for (let j=0;j<4;j++) {
    const a = -1.51+(rnd()-.5)*1.4;
    const w = 1.4+4.5*rnd(), u=x+w*Math.cos(a),v=y+w*Math.sin(a);
    dab(u,v+1,w,1.3,a,56,.7);
    dab(u,v,w,.6+rnd()*.68,a,base+50,.86,.3);
  }
}
const raw = Buffer.from(paper.map(v=>Math.round(v+9*rnd()-4.5)));
await sharp(raw,{raw:{width:n,height:n,channels:1}}).webp({quality:87}).toFile('public/assets/textures/environment/meadow.webp');
