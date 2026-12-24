import * as THREE from 'three';

/**
 * One small tile that every water shader reads: red and green are the slopes of a bed of waves, blue is
 * bright along the edges of cells, and alpha is the waves' height. The sums of sines and the cells both
 * repeat at the tile's edge. Made once, in a few milliseconds, so there is nothing to download.
 */

const N = 128;
const WAVES = 30;
const CELLS = 7;

/** Add one row of a wave to the heights and slopes. By itself, as a small function is made fast long before a big one. */
function row(at: number, c: Float32Array, s: Float32Array, a: number, b: number, kx: number, kz: number, height: Float32Array, sx: Float32Array, sz: Float32Array): void {
  for (let i = 0; i < N; i++) {
    const slope = c[i] * a - s[i] * b;
    height[at + i] += s[i] * a + c[i] * b;
    sx[at + i] += slope * kx;
    sz[at + i] += slope * kz;
  }
}

export function waveMap(seed = 5): THREE.DataTexture {
  const random = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x80000000;
  const height = new Float32Array(N * N), sx = new Float32Array(N * N), sz = new Float32Array(N * N);
  const c = [new Float32Array(N), new Float32Array(N)], s = [new Float32Array(N), new Float32Array(N)];
  for (let w = 0; w < WAVES; w++) {
    const a = random() * Math.PI * 2, k = 2 + 13 * (w / WAVES) ** 1.6, kx = Math.round(Math.cos(a) * k), kz = Math.round(Math.sin(a) * k);
    if (kx === 0 && kz === 0) continue;
    const tall = 1 / Math.hypot(kx, kz) ** 1.15, turn = random() * Math.PI * 2;
    for (let i = 0; i < N; i++) for (const [n, by, from] of [[0, kx, turn], [1, kz, 0]] as const) {
      const at = (i / N) * Math.PI * 2 * by + from;
      c[n][i] = Math.cos(at);
      s[n][i] = Math.sin(at);
    }
    for (let j = 0; j < N; j++) row(j * N, c[0], s[0], tall * c[1][j], tall * s[1][j], kx, kz, height, sx, sz);
  }
  // One point in each cell. Where the two nearest are about as far, there is an edge.
  const px = Float32Array.from({ length: CELLS * CELLS }, () => 0.1 + 0.8 * random()), pz = px.map(() => 0.1 + 0.8 * random());
  const edge = (x: number, z: number): number => {
    let near = 9, next = 9;
    const ci = Math.floor(x), cj = Math.floor(z);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const k = ((j + CELLS) % CELLS) * CELLS + ((i + CELLS) % CELLS), dx = i + px[k] - x, dz = j + pz[k] - z, d = dx * dx + dz * dz;
      if (d < near) {
        next = near;
        near = d;
      } else if (d < next) next = d;
    }
    return Math.max(0, 1 - (Math.sqrt(next) - Math.sqrt(near)) / 0.34);
  };
  const spread = (v: Float32Array): number => Math.sqrt(v.reduce((sum, x) => sum + x * x, 0) / v.length) || 1;
  const steep = Math.max(spread(sx), spread(sz)), tall = spread(height), out = new Uint8Array(N * N * 4);
  const pack = (v: number, half: number): number => Math.round(Math.min(255, Math.max(0, 128 + v * half)));
  for (let j = 0, at = 0; j < N; j++) for (let i = 0; i < N; i++, at++) {
    out[at * 4] = pack(sx[at] / steep, 46);
    out[at * 4 + 1] = pack(sz[at] / steep, 46);
    // The waves bend the cells. With straight sides they would look like a tortoise's shell.
    out[at * 4 + 2] = Math.round(255 * edge((i / N) * CELLS + (sx[at] / steep) * 0.21, (j / N) * CELLS + (sz[at] / steep) * 0.21) ** 1.6);
    out[at * 4 + 3] = pack(height[at] / tall, 50);
  }
  const t = new THREE.DataTexture(out, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
