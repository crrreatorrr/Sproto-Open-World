// A monochrome cutout atlas per species. Left 3/4: one branching spray, right 1/4:
// a continuous strip of bark. Blender vertex colours supply the pigment and light.
import sharp from 'sharp';
import path from 'node:path';

function draw(kind) {
  let seed = 337;
  const rnd = (a, b) => a + (b - a) * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const svg = [];
  function shape(d, gray) {
    const c = Math.min(255, Math.round(gray));
    svg.push(`<path fill="rgb(${c},${c},${c})" d="${d}"/>`);
  }
  function blade(x, y, angle, len, w, shade) {
    const dx = Math.sin(angle), dy = -Math.cos(angle);
    const p = (u, v) => [x + dx * len * u - dy * w * v, y + dy * len * u + dx * w * v].join(',');
    const mid = rnd(0.4, 0.67);
    for (const side of [-1, 1]) {
      shape(`M${x},${y} Q${p(mid, side * 1.8)} ${p(1, 0)} L${p(0.45, -0.08 * side)}Z`, shade + side * 13);
    }
  }
  const fir = kind === 'fir', maple = kind === 'maple', willow = kind === 'willow';
  const stem = (x, y, u, v, w) => svg.push(`<path d="M${x},${y} L${u},${v}" stroke="#9f9f9f" stroke-linecap="round" stroke-width="${w}"/>`);
  stem(96, 254, 96, 26, 5);
  // Stagger opposing leaflets and let the tips extend well past each branchlet.
  for (const sign of [-1, 1]) {
    const n = fir ? 10 : 7;
    for (let i = 0; i < n; ++i) {
      const t = i / n, x = 96, y = 232 - 182*t + rnd(-9, 9);
      const end = x + sign * rnd(43, 56) * (1 - t*t*0.84);
      const top = y - rnd(23, 44);
      stem(x, y, end, top, fir ? 5 : 3);
      const count = fir ? 13 : 6;
      for (let j = 0; j < count; j++) {
        const f = j / count;
        const a = sign * ((j % 2 ? 1.48 : 0.16) + rnd(-0.35, 0.32)) * (1 - t*0.3);
        const u = x + f*(end - x), v = y + f*(top - y);
        const light = rnd(164, 228) + f*20;
        if (maple) {
          for (let k = -2; k <= 2; k++) blade(u,v,a+k*0.48, (27-4*Math.abs(k))*rnd(.7,1),6, light+4*k);
        } else if (fir) {
          for (let k = -1; k <= 1; k++) blade(u,v,a+k*.32,rnd(14,30),rnd(1.7,3.2),light+9*k);
        } else {
          blade(u,v,a,rnd(23,36), willow ? 6 : rnd(7,12),light);
          blade(u,v,a-sign*1.22,rnd(17,29),willow ? 4 : 7,light-9);
        }
      }
    }
  }
  for (let i = -2; i <= 2; ++i) blade(96, 39, i*.41, 35-Math.abs(i)*4, fir ? 5 : 10, 231);
  shape('M192,0H256V256H192Z', 220);
  if (kind === 'birch') {
    for (let i=0;i<56;i++) {
      const x = rnd(194,255), y = rnd(0,256), w = rnd(6,22);
      shape(`M${x},${y}l${w},-1 -${w*.4},${rnd(1.4,6)}Z`, i%4 ? 42 : 154);
    }
  } else {
    for (let i=0;i<78;i++) {
      const x = rnd(195,255), y = rnd(-65,260), h = rnd(20,90);
      const bend = rnd(-4,4);
      shape(`M${x},${y}q${bend},${h*.4} 0,${h}l${rnd(1,4)},-${h*.43}Z`, i%3 ? rnd(135,206) : 254);
    }
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">${svg.join('')}</svg>`);
}

// Indexed PNG keeps the embedded maps small enough for the village startup budget.
for (const kind of ['oak','maple','willow','birch','fir','copse']) {
  const svg = draw(kind==='copse' ? 'fir' : kind);
  const near = kind==='copse' ? 144 : kind==='oak' ? 192 : 256;
  for (const size of [near, 88]) {
    const data = await sharp(svg).resize(size,size).ensureAlpha().raw().toBuffer();
    for(let i=0; i<data.length; i+=4) {
      const solid = data[i+3] > (size===near ? 104 : 66);
      data[i] = data[i+1] = data[i+2] = solid ? Math.min(255,Math.round(data[i]/32)*32) : 215;
      data[i+3] = solid ? 255 : 0;
    }
    await sharp(data,{ raw:{width:size,height:size,channels:4} }).png({palette:true,colours:12,dither:0,effort:10})
      .toFile(path.join(process.argv[2],kind+(size===near ? '' : '-far')+'.png'));
  }
}
