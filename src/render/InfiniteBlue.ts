import * as T from 'three';
import reliefUrl from './sapphire.png';
interface Surface {
  pos: number[];
  uv: number[];
  info: number[];
  id: number[];
}
type Profile = (u: number, v: number) => [T.Vector3, number[], number[]?];
/** Isolated render pass. The game's perspective camera, input and player rig remain live. */
export async function createInfiniteBlue(gl: T.WebGLRenderer, cam: T.PerspectiveCamera) {
  const { sin, cos, sqrt, abs, max, min, PI, atan, tan, pow, hypot } = Math,
    tau = PI * 2;
  const basic = (color: number) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, toneMapped: false });
  const scene = new T.Scene();
  scene.name = 'Infinite Blue';
  const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z),
    time = { value: 0 };
  const add = <O extends T.Object3D>(o: O, p: T.Object3D = scene) => {
    p.add(o);
    return o;
  };
  const mesh = (g: T.BufferGeometry, m: T.Material, p: T.Object3D = scene) => add(new T.Mesh(g, m), p);
  const tex = await new T.TextureLoader().loadAsync(reliefUrl);
  tex.flipY = false;
  tex.anisotropy = 8;
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
  const D = 9.65,
    F = 740,
    A = atan(149 / F),
    Y = 1.29261,
    R = 11;
  const aim = V(0, Y + D * tan(A), 0);
  const uniforms = { t: time, art: { value: tex } };
  // Colors in the illustration are already display-referred. Use the same scale for the light effects.
  function paint(vertex: string, body: string, extra: T.ShaderMaterialParameters = {}) {
    return new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms,
      vertexShader: `uniform float t; varying vec2 st;varying vec3 pt;varying vec3 attr;
 ${vertex}`,
      fragmentShader: `uniform sampler2D art;uniform float t;varying vec2 st; varying vec3 pt;varying vec3 attr;
 float wave(float a){return .5+.5*cos(a);}
 float line(float a,float w){return 1./(1.+(a*a)/(w*w));}
 vec3 ice=vec3(.34,.88,1.); vec3 sky=vec3(.042,.30,.91);
 void main(){${body}}`,
      ...extra,
    });
  }
  function geom(): Surface {
    return { pos: [], uv: [], info: [], id: [] };
  }
  function patch(g: Surface, n: number, m: number, fun: Profile) {
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const [v, u, b = [0, 0, 0]] = fun(i / n, j / m);
        const ix = g.pos.length / 3;
        g.pos.push(v.x, v.y, v.z);
        g.uv.push(...u);
        g.info.push(...b);
        if (i * j) g.id.push(ix - n - 2, ix - n - 1, ix, ix - n - 2, ix, ix - 1);
      }
  }
  function finish(g: Surface) {
    const geo = new T.BufferGeometry();
    for (const [name, v, k] of [
      ['position', g.pos, 3],
      ['uv', g.uv, 2],
      ['info', g.info, 3],
    ] as const)
      geo.setAttribute(name, new T.Float32BufferAttribute(v, k));
    geo.setIndex(g.id);
    return geo;
  }
  const vert = `attribute vec3 info;void main(){pt=position;attr=info;st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const crownRadius = 9.14,
    crownJoin = Math.acos(crownRadius / R);
  const walls = geom();
  // A single sphere joins the lower walls and the revolving ceiling.
  const roofHeight = (r: number) => sqrt(max(0, R * R - r * r));
  const rings: { inner: number; outer: number; index: number; band?: Surface; obj?: T.Mesh }[] = [];
  let outer = crownRadius;
  for (let i = 0; i < 7; i++) {
    const inner = outer * 0.772;
    rings.push({ inner, outer, index: i });
    outer = inner;
  }
  const capRadius = outer,
    bays = 24;
  function crownPos(r: number, a: number, relief = 0) {
    return V(r * sin(a), roofHeight(r) - relief, -r * cos(a));
  }
  // A whole number of 15-degree steps per loop keeps the pattern continuous.
  const ringStep = (i: number) => (i % 2 ? -1 : 1) * (i < 3 ? 1 : 2);
  function reliefAt(width: number, s: number, v: number) {
    const d = hypot(s * 1.16, (v - 0.46) * 2.52);
    return width * (0.126 * pow(max(0, 1 - d * d), 1.35) + 0.016 * sin(v * PI));
  }
  for (const course of rings) {
    const { inner, outer, index } = course;
    const band = geom();
    course.band = band;
    const rotation = (index % 2) * 0.5;
    patch(band, bays * 20, 24, (u, v) => {
      const az = u * tau + (rotation * tau) / bays;
      const s = 1 - Math.abs(((u * bays) % 1) - 0.5) * 2;
      const r = inner + v * (outer - inner);
      const h = reliefAt(outer - inner, s, v);
      const x = 836 + 48 * s;
      const sy = 360 + v * 116;
      return [crownPos(r, az, h), [x / 1672, sy / 941], [1, index, s]];
    });
  }
  // The narrow stationary silver dividers hide subpixel gaps as adjacent rims pass.
  for (const { inner, outer } of rings.slice(0, -1)) {
    const width = (outer - inner) * 0.017;
    patch(walls, 480, 6, (u, v) => {
      const r = inner + width * (2 * v - 1);
      return [
        crownPos(r, tau * u, width * (0.24 + 0.55 * sin(PI * v))),
        [(779 + 18 * cos(tau * 72 * u)) / 1672, (364 + 14 * v) / 941],
        [3, v, 0],
      ];
    });
  }
  // A single circular jewel with continuous Cartesian UVs, enclosed by the silver rim.
  patch(walls, 240, 54, (u, v) => {
    const az = u * tau;
    const p = crownPos(v * capRadius, az, 0.16 * (1 - v * v));
    return [p, [(836 + 66 * v * sin(az)) / 1672, (58.5 + 43 * v * cos(az)) / 941], [2, v, 0]];
  });
  // A narrow raised bezel covers the joint between the vaulted courses and the wall.
  for (const [center, width, h] of [
    [capRadius, 0.053, 0.045],
    [crownRadius, 0.054, 0.042],
  ]) {
    patch(walls, 480, 10, (u, v) => {
      const r = center + width * (2 * v - 1);
      const p = crownPos(r, tau * u, h * sin(PI * v) + 0.014);
      return [p, [(779 + 18 * cos(tau * 72 * u)) / 1672, (364 + 14 * v) / 941], [3, v, 0]];
    });
  }
  // Fixed trim shields the rotating rows at their tangent edges.
  for (const latitude of [0.148, 0.375]) {
    patch(walls, 768, 6, (u, v) => {
      const a = u * tau,
        b = latitude + 0.0024 * (2 * v - 1),
        r = R - 0.009 - 0.016 * sin(v * PI);
      const p = V(r * cos(b) * sin(a), r * sin(b), -r * cos(b) * cos(a));
      return [p, [(779 + 18 * cos(tau * 96 * u)) / 1672, (364 + 14 * v) / 941], [3, v, 0]];
    });
  }
  // Mount the triangular threshold in front of the lowest course so the
  // doorway stays aligned with the floor as the relief passes behind it.
  patch(walls, 48, 32, (u, v) => {
    const b = 0.15 * v,
      y = 673 - 89 * v,
      edge = 37.5 * (1 - pow(v, 1.32)) + 0.7;
    const x = (u * 2 - 1) * edge,
      a = (x * tau) / (96 * 32);
    const r = R - 0.29 - 0.052 * sin(u * PI);
    return [V(r * cos(b) * sin(a), r * sin(b), -r * cos(b) * cos(a)), [(836 + x) / 1672, y / 941]];
  });
  const ceilingPaint = paint(
    vert,
    `
 vec3 src=texture2D(art,st).rgb;
 float h=pt.y;float a=atan(pt.z,pt.x);
 float chase=wave(t*2.-h*.89+3.*a);
 float shaft=pow(wave(3.*t+a*6.+h*1.8),8.);

 vec3 c=src*(.93+.094*chase)+sky*(.052*shaft+.013)*src.b;
 if(attr.x>2.5){
  c=src*.76+ice*(.44*line(attr.y-.42,.095)+.16*line(attr.y-.81,.042));
 }else if(attr.x>.5){
  float r=length(pt.xz);
  float rim=1.-smoothstep(0.,9.14,r);

  // Light falls away inside each lens. Stagger adjacent courses so the
  // ceiling never flashes in unison. Keep the silverwork at constant exposure.
  if(attr.x>1.5){
    float d=attr.y;
    float pulse=cos(2.*t);
    c=src*.955 + ice*exp(-d*d*9.)*.13;
    c+=vec3(.072,.066,.044)*pulse*exp(-d*d*5.);
    c+=ice*(.49*line(d-.96,.009)+.22*line(d-.895,.007));
  }else{
    vec2 lens=(st*vec2(1672.,941.)-vec2(836.,413.))/vec2(39.,43.);
    float soft=exp(-3.8*dot(lens,lens));
    float pulse=cos(2.*t-(7.-attr.y)*1.03);
    c=src*(1.047+.29*rim) + ice*(.088+.195*rim)*src.g;
    c+=vec3(.0,.088,.084)*rim;
    c=mix(c,src*.94+ice*.058,soft);
    c+=vec3(.088,.081,.055)*pulse*soft;
  }
 }
 gl_FragColor=vec4(c,1.);
`,
  );
  mesh(finish(walls), ceilingPaint);
  for (const ring of rings) {
    ring.obj = mesh(finish(ring.band!), ceilingPaint);
    delete ring.band;
  }
  // Three courses on spherical latitudes. The mirrored half-bays meet on the
  // axes of the gems, so no wall ever depends on a projected camera view.
  const wallRings: { geo: T.BufferGeometry; speed: number; row: number; obj?: T.Mesh }[] = [],
    nBays = 32;
  for (const [row, start, end, xMid, dx, yTop, yBottom, cy] of [
    [0, 0, 0.148, 788, 48, 590, 673, 638],
    [1, 0.148, 0.375, 792, 44, 475, 591, 534],
    [2, 0.375, crownJoin, 836, 48, 363, 476, 413],
  ]) {
    const shift = row === 2 ? 0 : 0.5;
    const jewels = geom(),
      speed = (row === 1 ? 1 : -1) / nBays;
    patch(jewels, nBays * 24, 26, (u, v) => {
      const k = u * nBays;
      const a = ((k + shift) * tau) / nBays,
        b = start + (end - start) * v;
      const offset = k - Math.round(k);
      const s = abs(offset) * 2;
      const y = yBottom + (yTop - yBottom) * v;
      const x = xMid + (row === 0 ? -40 : row === 1 ? -dx : dx) * s;
      const d = hypot(s * 1.15, (y - cy) / (row === 0 ? 39 : 48));
      const strength = pow(max(0, 1 - d * d), 1.55) * min(1, 10 * v, 10 * (1 - v));
      const az = ((Math.round(k) + shift) * tau) / nBays;
      const phase = az * 3 + row * 1.9;
      const radius = R - (row === 0 ? 0.132 : 0.24) * strength;
      const p = V(radius * cos(b) * sin(a), radius * sin(b), -radius * cos(b) * cos(a));
      return [p, [x / 1672, y / 941], [strength, phase, speed]];
    });
    wallRings.push({ geo: finish(jewels), speed, row });
  }
  const wallPaint = paint(
    `
 attribute vec3 info;
 void main(){
  // Keep the pulse phase continuous in world space after a one-bay advance.
  attr=vec3(info.x,info.y-3.*info.z*t,info.z);st=uv;pt=position;
  vec3 inward=-normalize(position);
  float wave=sin(t*2.-attr.y)+.34*sin(3.*t+attr.y*2.);
  vec3 p=position+inward*wave*.086*info.x;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
    `
 vec3 src=texture2D(art,st).rgb;
 float p=wave(2.*t-attr.y);
 float h=wave(3.*t+2.*attr.y);
 vec3 c=src*(.95+(.34*p-.18)*attr.x);
 c+=ice*(.39*pow(p,3.)+.09*h)*pow(attr.x,3.);
 c+=vec3(.015,.058,.155)*attr.x*h;
 gl_FragColor=vec4(c,1.);
`,
  );
  for (const course of wallRings) course.obj = mesh(course.geo, wallPaint);
  // A planar reflection pass with a reduced resolution. Flip in screen Y
  // because the mirrored camera has a right-handed basis.
  const mirrorCam = cam.clone(),
    reflection = new T.WebGLRenderTarget(2, 2);
  const reflected = { value: reflection.texture },
    live = { value: 0 };
  function reflectFloor() {
    const dims = gl.getDrawingBufferSize(new T.Vector2());
    const k = min(0.5, 960 / dims.x, 640 / dims.y);
    reflection.setSize(Math.ceil(k * dims.x), Math.ceil(k * dims.y));
    mirrorCam.copy(cam);
    mirrorCam.position.y = -cam.position.y - 0.008;
    mirrorCam.quaternion.x *= -1;
    mirrorCam.quaternion.z *= -1;
    gemLight.visible = disc.visible = silver.visible = false;
    gl.setRenderTarget(reflection);
    gl.render(scene, mirrorCam);
    gl.setRenderTarget(null);
    gemLight.visible = disc.visible = silver.visible = true;
    live.value = 1;
  }
  // Local stone coordinates and analytic, pixel-filtered concentric light channels.
  const stone = new T.CircleGeometry(11.04, 384);
  stone.rotateX(-PI / 2);
  const disc = mesh(
    stone,
    new T.ShaderMaterial({
      uniforms: { t: time, pool: reflected, live },
      vertexShader: `varying vec3 point;varying vec4 clip;
 void main(){point=position;clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;}`,
      fragmentShader: `uniform float t,live;uniform sampler2D pool;
 varying vec3 point;varying vec4 clip;
 float hash(vec2 p){
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
 }
 float stoneNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
 }
 float led(float d,float w,float pixel){
  float q=w+pixel*.55;
  return w/q/(1.+d*d/(q*q));
 }
 void main(){
  vec2 p=point.xz;
  float r=length(p),px=max(.0001,fwidth(r));
  float a=atan(p.y,p.x);
  vec2 u=p*1.37;
  float veins=stoneNoise(u*.67)+.47*stoneNoise(u*1.86)+.21*stoneNoise(u*5.7)+.08*stoneNoise(u*16.);
  float depth=stoneNoise(u*3.1+veins*1.64);
  float fleck=stoneNoise(77.*p);
  float crack=exp(-65.*abs(veins-.86))*.32+exp(-68.*abs(depth-.5))*.09;
  vec3 col=vec3(.003,.025,.118)+vec3(.011,.059,.14)*(veins*.58+depth*.42+crack);
  col+=vec3(.06,.14,.2)*crack+vec3(.006,.012,.033)*fleck;
  vec2 uv=clip.xy/clip.w*vec2(.5,-.5)+.5;
  vec2 warp=vec2(veins-.87,depth-.5)*.011;
  vec2 blur=vec2(.003,.006);
  vec3 ref=texture2D(pool,uv+warp).rgb*2.;
  ref+=texture2D(pool,uv+warp+blur).rgb+texture2D(pool,uv+warp-blur).rgb;
  ref+=texture2D(pool,uv+warp+vec2(blur.x,-blur.y)).rgb+texture2D(pool,uv+warp+vec2(-blur.x,blur.y)).rgb;
  ref/=6.;
  float grazing=1.-abs(normalize(cameraPosition-point).y);
  col+=ref*ref*vec3(.25,.38,.47)*(.53+.79*grazing)*live;
  // Four wavefronts in a 16-second loop. Both endpoints have zero
  // brightness and zero slope, so a wave never pops at the wrap.
  float core=.46*led(r,1.18,px)+.13*led(r,3.25,px);
  col+=vec3(.0,.51,.87)*core*(.91+.09*cos(4.*t));
  for(int i=0;i<4;i++){
    float age=fract(t/6.28318530718+.25*float(i)+.135);
    float radius=4.34*age;
    float fade=smoothstep(.0,.125,age)*(1.-smoothstep(.42,.99,age));
    float delta=r-radius;
    float crest=led(delta,.023+.012*age,px);
    float mist=led(delta,.124+.085*age,px);
    col+=live*fade*(vec3(.032,.53,.69)*crest+vec3(.0,.129,.26)*mist);
  }
  float d=min(min(abs(r-4.61),abs(r-6.6)),min(abs(r-9.44),abs(r-10.64)));
  col*=1.-.42*led(d,.13,px);
  col+=vec3(.04,.38,.77)*led(d-.123,.005,px);
  col+=vec3(.05,.32,.86)*led(r-10.925,.049,px);
  col+=vec3(.005,.057,.11)*pow(.5+.5*cos(24.*a+.27*sin(3.*t)),5.)*smoothstep(6.6,11.,r);
  gl_FragColor=vec4(col,1.);
 }`,
    }),
  );
  disc.position.y = -0.004;
  // Silverwork follows the real circumference. Each ribbon has a bevelled
  // cross section and a tapered tip, with shared vertices along its length.
  const metal = { pos: [] as number[], col: [] as number[], idx: [] as number[] },
    gemSpots: { az: number; dist: number; scale: number; w: number; h: number }[] = [];
  function silverwork(radius: number, count: number, scale: number, phase: number, kind: string) {
    const step = tau / count,
      half = (step * radius) / (2 * scale);
    for (let k = 0; k < count; k++) {
      const angle = (k + phase) * step;
      function vertex(x: number, y: number, h: number, color: number) {
        const a = angle + (x * scale) / radius,
          r = radius + y * scale;
        metal.pos.push(r * sin(a), h * scale, r * cos(a));
        metal.col.push(...new T.Color(color).toArray());
        return metal.pos.length / 3 - 1;
      }
      function strip(
        fn: (t: number) => number[],
        width: number | ((t: number) => number),
        n: number,
        profile: number[][],
      ) {
        let last: number[] = [];
        for (let i = 0; i <= n; i++) {
          const s = i / n,
            [x, y] = fn(s),
            [x0, y0] = fn(s - 0.0001),
            [x1, y1] = fn(s + 0.0001);
          const inv = (typeof width === 'function' ? width(s) : width) / max(0.0000001, hypot(x1 - x0, y1 - y0));
          const row = profile.map(([d, h, c]) => vertex(x - d * (y1 - y0) * inv, y + d * (x1 - x0) * inv, h, c));
          if (i)
            for (let j = 1; j < row.length; j++)
              metal.idx.push(last[j - 1], last[j], row[j], last[j - 1], row[j], row[j - 1]);
          last = row;
        }
      }
      function ribbon(p: number[], w: number, n = 18) {
        const [x, y, a, b, c, d, e, f] = p;
        strip(
          (t) => {
            const u = 1 - t;
            return [
              u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e,
              u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f,
            ];
          },
          (t) => w * (0.07 + 0.93 * pow(1 - t, 0.73)) * (0.66 + sin(PI * t) * 0.58),
          n,
          [
            [-1, 0.002, 0x020d3f],
            [-0.82, 0.008, 0x527cc1],
            [-0.54, 0.014, 0xb1e1ff],
            [-0.35, 0.018, 0xf6ffff],
            [0.03, 0.017, 0x668fce],
            [0.64, 0.009, 0x243f88],
            [0.84, 0.006, 0x8ec9f4],
            [1, 0.001, 0x030d31],
          ],
        );
      }
      function hoop(y: number, w: number) {
        strip((t) => [(2 * t - 1) * half, y], w, 32, [
          [-1, 0, 0x001033],
          [-0.82, 0.007, 0x6d9bd2],
          [-0.64, 0.01, 0xdcfaff],
          [-0.39, 0.012, 0x5c8bc3],
          [0, 0.013, 0x163673],
          [0.44, 0.011, 0x577bbb],
          [0.7, 0.008, 0xbee6ff],
          [1, 0, 0x102763],
        ]);
      }
      function gem(x: number, y: number, w: number, h: number) {
        const az = angle + (x * scale) / radius,
          dist = radius + y * scale;
        gemSpots.push({ az, dist, scale, w: w * scale, h: h * scale });
        const pts = [
          [0, -1],
          [0.71, -0.38],
          [1, 0],
          [0.71, 0.38],
          [0, 1],
          [-0.71, 0.38],
          [-1, 0],
          [-0.71, -0.38],
        ];
        let prev: number[] | undefined;
        for (const [size, z, tint] of [
          [1.28, 0.008, 0x031146],
          [1.21, 0.018, 0x658dc8],
          [1.15, 0.03, 0xdbfbff],
          [1.05, 0.024, 0x436699],
          [1, 0.026, 0x010b67],
        ]) {
          const row = pts.map(([a, b]) => vertex(x + w * size * a, y + h * size * b, z, tint));
          if (prev)
            row.forEach((v, i) => {
              const j = (i + 1) % 8;
              metal.idx.push(prev![i], prev![j], row[j], prev![i], row[j], v);
            });
          prev = row;
        }
        const blue = [0x51faff, 0x0873ff, 0x0321aa, 0x0099ff, 0x004eef, 0x31dbff, 0x0253e7, 0x91faff];
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          const facet = (k: number, size: number, z: number, color: number) =>
            vertex(x + w * size * pts[k][0], y + h * size * pts[k][1], z, color);
          const a = facet(i, 1, 0.026, blue[(i + 2) % 8]),
            b = facet(j, 1, 0.026, 0x001876);
          const c = facet(i, 0.58, 0.044, blue[i]),
            d = facet(j, 0.58, 0.044, blue[j]);
          const tip = vertex(x, y, 0.055, i === 0 || i === 7 ? 0xf2ffff : i % 2 ? 0x49dfff : 0x1498ff);
          metal.idx.push(a, b, c, c, b, d, c, d, tip);
        }
      }
      if (kind === 'crest') {
        hoop(0.36, 0.046);
        hoop(0.25, 0.018);
        gem(0, -0.014, 0.16, 0.347);
        for (const dir of [-1, 1]) {
          const curl = (p: number[], w: number) =>
            ribbon(
              p.map((x, i) => (i % 2 ? x : x * dir)),
              w,
            );
          const m = half;
          curl([m + 0.004, 0.082, m * 0.58, 0.09, 0.115, 0.03, 0, -0.646], 0.075);
          curl([0.31, -0.033, 0.25, 0.162, 0.53, 0.236, 0.64, 0.084], 0.052);
          curl([0.21, -0.184, 0.355, -0.036, 0.483, -0.222, 0.452, -0.343], 0.044);
          curl([0.433, -0.056, 0.55, 0.038, 0.745, -0.008, 0.677, -0.232], 0.049);
          curl([0.69, 0.046, 0.794, 0.101, 0.969, 0.019, 0.916, -0.155], 0.045);
          curl([0.92, 0.07, 1.083, 0.131, m - 0.087, -0.006, m - 0.049, -0.123], 0.041);
          gem(dir * 0.346, 0.188, 0.053, 0.089);
        }
        gem(half, 0.192, 0.105, 0.106);
      } else {
        hoop(-0.061, 0.04);
        hoop(0.068, 0.04);
        gem(0, 0, 0.131, 0.276);
        for (const d of [-1, 1]) {
          const leaf = (p: number[], w: number) =>
            ribbon(
              p.map((x, i) => (i % 2 ? x : x * d)),
              w,
              12,
            );
          leaf([0.5, -0.077, 0.17, -0.072, 0.07, -0.18, 0, -0.438], 0.056);
          leaf([0.48, 0.072, 0.2, 0.066, 0.062, 0.2, 0, 0.386], 0.05);
          leaf([0.37, -0.077, 0.5, -0.094, 0.57, -0.21, 0.55, -0.278], 0.033);
          gem(d * half * 0.57, 0, 0.048, 0.049);
        }
        gem(half, 0, 0.077, 0.103);
      }
    }
  }
  silverwork(4.61, 24, 0.72, 0, 'rail');
  silverwork(6.24, 16, 1, 0, 'crest');
  silverwork(9.44, 32, 1.11, 0.5, 'rail');
  silverwork(10.64, 48, 0.76, 0, 'rail');
  const carving = new T.BufferGeometry();
  carving.setAttribute('position', new T.Float32BufferAttribute(metal.pos, 3));
  carving.setAttribute('color', new T.Float32BufferAttribute(metal.col, 3));
  carving.setIndex(metal.idx);
  const silver = mesh(carving, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  // A soft pool of light under each setting and a small luminous center.
  // All 480 stones share one draw call. The silverwork occludes the light
  // on the floor, while the upper layer sits just above the cut facets.
  const glowGeo = geom(),
    lightColors: number[] = [];
  for (const { az, dist, scale, w, h } of gemSpots) {
    const big = h > 0.15;
    for (const above of [false, true]) {
      const reach = above ? 1.68 : 3.22;
      patch(glowGeo, 16, 5, (u, v) => {
        const x = w * reach * v * cos(tau * u),
          z = (0.61 * h + 0.39 * w) * reach * v * sin(tau * u);
        const y = above ? 0.056 * scale : -0.002;
        const amp = (above ? (big ? 0.63 : 0.53) : big ? 0.51 : 0.39) * pow(1 - v * v, 4);
        lightColors.push(above ? 0.16 : 0.018, above ? 0.87 : 0.54, 1, amp);
        return [V((dist + z) * sin(az) + x * cos(az), y, (dist + z) * cos(az) - x * sin(az)), [u, v]];
      });
    }
  }
  const gemGeometry = finish(glowGeo);
  gemGeometry.setAttribute('color', new T.Float32BufferAttribute(lightColors, 4));
  const gemLight = mesh(
    gemGeometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );
  // Central armillary. The sphere's point lattice is anchored in object space.
  const atom = add(new T.Group());
  const ball = mesh(
    new T.SphereGeometry(1.25, 128, 80),
    paint(
      `
 void main(){st=uv;attr=normal;pt=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(pt,1.);}`,
      `
 vec3 n=normalize(attr);
 float phi=atan(n.y,n.x);
 float lat=acos(clamp(n.z,-1.,1.));
 float z=length(n.xy);
 vec2 local=n.xy;
 float a=phi;
 float d=lat;
 float rings=fract(lat*3.82+.5)-.5;
 float angle=fract(phi*6.36619772-.5*floor(.5+lat*3.82)+.5)-.5;
 float stud=length(vec2(angle*max(.18,z),rings));
 float lens=pow(max(0.,1.-dot(n.xy,n.xy)),2.);
 float shine=pow(max(0.,1.-z),4.);
 float ray=cos(phi*32.+sin(lat*48.)*.65);
 float v=.34*wave(38.*d)+.46*wave(78.*d+.62*ray)+.20*wave(64.*a+d);
 vec3 c=vec3(.009,.042,.27)+vec3(.0,.32,.64)*v;
 // Engraved azure beadwork on the revolving shell, with a clear outer limb.
 vec2 panel=n.xy*vec2(45.,55.);
 vec3 enamel=texture2D(art,(vec2(1260.,329.)+panel)/vec2(1672.,941.)).rgb;
 c=mix(c,enamel,.43);
 c+=ice*line(rings-.32,.048)*.42+sky*line(rings+.42,.077)*.22;
 c+=vec3(.17,.52,.72)*line(stud,.105);
 c+=.19*ice*line(.35*sin(46.*d+cos(26.*a))+.07*ray,.055)*pow(z,.7);
 c+=ice*line(stud-.15,.022)*.42;
 c+=ice*line(stud,.045)*.7;
 c+=vec3(.007,.082,.19)*lens;
 c+=vec3(.1,.48,.81)*line(rings,.015)*.6;
 vec3 front=normalize(cross(dFdx(pt),dFdy(pt)));
 float edge=1.-abs(dot(front,normalize(-pt)));
 float hot=pow(1.-edge,14.);
 c+=vec3(.31,.81,1.)*hot*(.39+.17*wave(t*3.));
 c+=vec3(.84,.8,.6)*pow(1.-edge,126.);
 c+=vec3(.012,.19,.49)*pow(edge,.77)+vec3(.55,.96,1.)*pow(edge,5.);
 c+=vec3(.075,.23,.47)*pow(max(0.,dot(front,normalize(vec3(-.55,.54,.78)))),18.);
 // Make the core transparent only very close to the follow camera.
 gl_FragColor=vec4(c,smoothstep(.22,1.42,length(pt)));
`,
      { transparent: true, side: T.FrontSide },
    ),
    atom,
  );
  function haze(size: number, alpha: number, parent: T.Object3D) {
    const o = mesh(
      new T.PlaneGeometry(size, size),
      paint(
        `void main(){st=uv;attr=pt=vec3(0.);gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,0.,0.,1.)+vec4(position.xy,0.,0.));}`,
        `float r=length(st*2.-1.);float q=pow(max(0.,1.-r),3.);
 gl_FragColor=vec4(vec3(.04,.58,1.)*q*` +
          alpha.toFixed(3) +
          `*(.8+.2*wave(3.*t)),1.);`,
        { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
      ),
      parent,
    );
    return o;
  }
  haze(9.9, 0.34, atom);
  haze(4.2, 0.43, atom);
  const satellites: { g: T.Group; r: number; point: T.Mesh }[] = [];
  for (let i = 0; i < 3; i++) {
    const g = add(new T.Group(), atom),
      r = [2.53, 2.113, 2.093][i];
    mesh(new T.TorusGeometry(r, i ? 0.014 : 0.022, 8, 224), basic(0xcbfbff), g);
    mesh(
      new T.TorusGeometry(r, 0.064, 12, 180),
      new T.MeshBasicMaterial({
        color: 0x23ccff,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
        opacity: 0.15,
      }),
      g,
    );
    const point = mesh(new T.SphereGeometry(0.047, 16, 12), basic(0xfaffff), g);
    haze(0.89, 1.2, point);
    haze(0.37, 1.4, point);
    for (let j = 0; j < 2; j++) {
      const flare = mesh(new T.OctahedronGeometry(1), basic(0xeaffff), point);
      flare.scale.set(0.015, 0.15, 0.02);
      flare.rotation.z = (j * PI) / 2;
    }
    satellites.push({ g, r, point });
  }
  let seed = 413;
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const beads: [T.Vector3, number, number][] = [];
  for (let i = 0; i < 104; i++) {
    const radius = 2.5 + 7.9 * rand(),
      b = rand() * tau;
    const pos = V(radius * sin(b), 0.3 + rand() * 7, radius * cos(b));
    beads.push([pos, rand() * tau, 0.009 + 0.011 * rand()]);
  }
  const motes = add(new T.InstancedMesh(new T.OctahedronGeometry(1), basic(0x9cefff), beads.length)),
    temp = new T.Object3D();
  const key = add(new T.DirectionalLight(0xbeeaff, 2.1));
  key.position.set(-4, 7, -4);
  add(new T.HemisphereLight(0xc9eaff, 0x6d8edc, 1.65));
  const shine = add(new T.PointLight(0x41dcff, 22, 10), atom);
  function prepare(seconds: number) {
    const w = tau * (seconds / 16);
    shine.intensity = 21 + 2 * cos(3 * w);
    time.value = w;
    for (const { index, obj } of rings) obj!.rotation.y = (w * ringStep(index)) / bays;
    for (const { speed, obj } of wallRings) obj!.rotation.y = w * speed;
    atom.position.set(0, aim.y + 0.074 * sin(2 * w), 0);
    ball.rotation.set(A + 0.123 * sin(w * 2), 0.2 * sin(w * 2), w * 2, 'YXZ');
    for (let i = 0; i < 3; i++) {
      const { g, r, point } = satellites[i];
      const theta = [0.0, 0.548, -0.548][i] + (i === 0 ? 0.23 * sin(2 * w) : i === 1 ? -w : w);
      g.rotation.set(A, 0, theta, 'XYZ');
      g.rotateX(PI * 0.5 + [0.145, 0.195, 0.195][i] + [0.115, 0.18, -0.18][i] * sin((i + 1) * w));
      const a = [-0.31, 2.47, -0.79][i] + [3, -4, 5][i] * w;
      point.position.set(r * cos(a), r * sin(a), 0);
      point.rotation.z = 3 * w;
    }
    for (let i = 0; i < beads.length; i++) {
      const [pos, b, size] = beads[i];
      temp.position.copy(pos);
      temp.position.y += 0.35 * sin(w + b);
      temp.position.x += 0.12 * cos(w * 2 + b);
      const s = pow(max(0, sin(3 * w + b)), 7) * size * min(1, max(0.05, (D - pos.z) / 4));
      temp.scale.set(s, s * 1.6, s);
      temp.updateMatrix();
      motes.setMatrixAt(i, temp.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;

    cam.updateMatrixWorld();
    reflectFloor();
  }
  const owned = new Set<T.BufferGeometry | T.Material | T.InstancedMesh>();
  scene.traverse((o) => {
    if (o instanceof T.Mesh) {
      owned.add(o.geometry);
      owned.add(o.material);
      if (o instanceof T.InstancedMesh) owned.add(o);
    }
  });
  return {
    scene,
    prepare,
    dispose() {
      for (const resource of owned) resource.dispose();
      reflection.dispose();
      tex.dispose();
    },
  };
}
