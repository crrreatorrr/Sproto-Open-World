import type { SproutvaleZone } from './zones';

/** The small sounds that come and go over a zone's bed. */
type Life = 'birds' | 'crickets' | 'hawk' | 'creak' | 'owl' | 'pebbles' | 'drip';

/** A synth bed: Sproutvale's seven, plus the cave's (the Rootdeep and the dungeons, never birds). */
export type SynthBed = SproutvaleZone | 'cave';

interface Bed {
  /** Wind: loudness and how bright it is (low-pass, Hz). */
  wind: number;
  cut: number;
  /** Running water. */
  water: number;
  /** A low hum under everything: loudness and pitch (Hz). */
  drone: number;
  hz: number;
  life: readonly Life[];
  /** Seconds between two of them. */
  every: readonly [number, number];
}

const BEDS: Record<SynthBed, Bed> = {
  village: { wind: 0.07, cut: 520, water: 0, drone: 0, hz: 55, life: ['birds'], every: [3, 8] },
  orchard: { wind: 0.09, cut: 640, water: 0, drone: 0, hz: 55, life: ['birds', 'crickets'], every: [2.5, 6] },
  meadow: { wind: 0.09, cut: 700, water: 0, drone: 0, hz: 55, life: ['crickets', 'birds'], every: [3, 7] },
  hill: { wind: 0.17, cut: 980, water: 0, drone: 0, hz: 55, life: ['hawk'], every: [9, 18] },
  millrun: { wind: 0.06, cut: 480, water: 0.085, drone: 0, hz: 55, life: ['creak', 'birds'], every: [6, 13] },
  thornwood: { wind: 0.1, cut: 340, water: 0, drone: 0.05, hz: 55, life: ['owl', 'creak'], every: [8, 16] },
  quarry: { wind: 0.13, cut: 420, water: 0, drone: 0.08, hz: 41, life: ['pebbles'], every: [5, 12] },
  cave: { wind: 0.025, cut: 220, water: 0.018, drone: 0.075, hz: 37, life: ['drip', 'drip', 'pebbles'], every: [2.5, 7] },
};

export const SYNTH_BEDS = Object.keys(BEDS) as SynthBed[];

/** How fast one bed turns into the next (time constant, s). */
const BLEND = 1.4;
const NOISE_SEC = 4;
/** Life sounds sit on a ring this far around the listener (m), through equal-power panners. */
const RING: readonly [number, number] = [15, 30];
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

interface Graph {
  ctx: BaseAudioContext;
  noise: AudioBuffer;
  /** The bed's output (the ambience bus input). */
  bus: GainNode;
  /** The synth bed itself (wind, water, drone), and the life one-shots: each fades on its own. */
  bedGain: GainNode;
  lifeGain: GainNode;
  windGain: GainNode;
  windCut: BiquadFilterNode;
  waterGain: GainNode;
  droneGain: GainNode;
  drone: OscillatorNode;
  rainGain: GainNode;
}

/**
 * The world's synth ambience (docs/audio/SOUND_ARCHITECTURE.md §3.11), drawn live with Web Audio so
 * it costs no download: wind and water from one loop of noise, a low hum in the dark places, and
 * small sounds scattered around the listener (birds, crickets, an owl, falling pebbles, cave drips).
 * Moving between zones blends one bed into the next.
 *
 * It is the fallback bed while a zone's file bed is pending, and the "life" layer over a file bed
 * (`setFileBed`): then wind, water and drone go to 0 and the life sounds carry on at −6 dB, or stop
 * for a bed without life. It also draws the storm's rain and thunder while their files are pending.
 * Everything goes into the node given to `start` (the mixer's ambience input). Without Web Audio it
 * stays silent.
 */
export class Ambience {
  private g: Graph | null = null;
  private bed: SynthBed = 'village';
  /** The bed the graph is blending to. */
  private playing: SynthBed | null = null;
  private level = 0;
  private fileBed = false;
  private life = 1;
  private nextLife = 2;

  constructor() {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.applyLevel());
  }

  get started(): boolean {
    return this.g !== null;
  }

  /** Build the sound graph (once) into `out`: needs the audio context, which exists once sound is unlocked. */
  start(out: AudioNode | null | undefined): void {
    if (this.g || !out) return;
    try {
      this.g = this.build(out.context, out);
      this.playing = null;
      this.setBed(this.bed);
      this.applyLevel();
      this.applyLayers();
    } catch {
      // Audio is optional.
      this.g = null;
    }
  }

  private build(ctx: BaseAudioContext, out: AudioNode): Graph {
    const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SEC), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(out);
    const bedGain = ctx.createGain();
    bedGain.connect(bus);
    const lifeGain = ctx.createGain();
    lifeGain.connect(bus);

    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;

    const windCut = ctx.createBiquadFilter();
    windCut.type = 'lowpass';
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    source.connect(windCut).connect(windGain).connect(bedGain);
    // Gusts: a slow swell on the wind's own loudness.
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.11;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 0.025;
    gust.connect(gustDepth).connect(windGain.gain);

    const waterBand = ctx.createBiquadFilter();
    waterBand.type = 'bandpass';
    waterBand.frequency.value = 1100;
    waterBand.Q.value = 0.5;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0;
    source.connect(waterBand).connect(waterGain).connect(bedGain);

    const drone = ctx.createOscillator();
    drone.type = 'triangle';
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    drone.connect(droneGain).connect(bedGain);

    // Rain: the noise, bright and hissing, at its own level (the storm), under the bed's fades.
    const rainHi = ctx.createBiquadFilter();
    rainHi.type = 'highpass';
    rainHi.frequency.value = 1800;
    const rainLo = ctx.createBiquadFilter();
    rainLo.type = 'lowpass';
    rainLo.frequency.value = 7000;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    source.connect(rainHi).connect(rainLo).connect(rainGain).connect(bus);

    source.start();
    gust.start();
    drone.start();
    return { ctx, noise, bus, bedGain, lifeGain, windGain, windCut, waterGain, droneGain, drone, rainGain };
  }

  /** Blend to a synth bed. */
  setBed(bed: SynthBed): void {
    this.bed = bed;
    const g = this.g;
    if (!g || bed === this.playing) return;
    this.playing = bed;
    const b = BEDS[bed];
    const t = g.ctx.currentTime;
    g.windGain.gain.setTargetAtTime(b.wind, t, BLEND);
    g.windCut.frequency.setTargetAtTime(b.cut, t, BLEND);
    g.waterGain.gain.setTargetAtTime(b.water, t, BLEND);
    g.droneGain.gain.setTargetAtTime(b.drone, t, BLEND);
    g.drone.frequency.setTargetAtTime(b.hz, t, BLEND);
  }

  get currentBed(): SynthBed {
    return this.bed;
  }

  /**
   * A file bed is playing (`on`): the synth wind, water and drone fade out, and the life sounds play
   * at `life` (linear: 0.5 is −6 dB, 0 for a bed without life). Off: the synth bed is the bed again.
   */
  setFileBed(on: boolean, life: number): void {
    if (on === this.fileBed && life === this.life) return;
    this.fileBed = on;
    this.life = life;
    this.applyLayers();
  }

  get fileBedOn(): boolean {
    return this.fileBed;
  }

  /** The bed's loudness (linear): the plugin's mix of title, pause, boss and dream; 0 is silent. */
  setLevel(k: number): void {
    if (k === this.level) return;
    this.level = k;
    this.applyLevel();
  }

  /** The storm's rain, 0..1 (fades over about a second). */
  setRain(k: number): void {
    const g = this.g;
    if (g) g.rainGain.gain.setTargetAtTime(0.09 * k, g.ctx.currentTime, 0.8);
  }

  /** One roll of distant thunder: a low rumble that swells and dies away over a few seconds. */
  thunder(gain = 1): void {
    const g = this.g;
    if (!g || g.ctx.state !== 'running' || this.level <= 0) return;
    try {
      const t = g.ctx.currentTime + 0.02;
      const dur = rand(2.6, 4.2);
      const src = g.ctx.createBufferSource();
      src.buffer = g.noise;
      src.loop = true;
      src.playbackRate.value = rand(0.35, 0.5);
      const f = g.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(rand(140, 220), t);
      f.frequency.exponentialRampToValueAtTime(70, t + dur);
      const env = g.ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.5 * gain, t + rand(0.08, 0.4));
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f).connect(env).connect(g.bus);
      src.start(t, rand(0, NOISE_SEC - 0.1));
      src.stop(t + dur + 0.05);
    } catch {
      // Audio is optional.
    }
  }

  private applyLayers(): void {
    const g = this.g;
    if (!g) return;
    const t = g.ctx.currentTime;
    g.bedGain.gain.setTargetAtTime(this.fileBed ? 0 : 1, t, 1);
    g.lifeGain.gain.setTargetAtTime(this.fileBed ? this.life : 1, t, 0.5);
  }

  private applyLevel(): void {
    const g = this.g;
    if (!g) return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    g.bus.gain.setTargetAtTime(hidden ? 0 : this.level, g.ctx.currentTime, hidden ? 0.03 : 0.5);
  }

  /** Once per frame in play: scatter the bed's small sounds on a ring around the listener. */
  frame(dt: number): void {
    const g = this.g;
    if (!g || g.ctx.state !== 'running' || this.level <= 0 || (this.fileBed && this.life <= 0)) return;
    this.nextLife -= dt;
    if (this.nextLife > 0) return;
    const b = BEDS[this.bed];
    this.nextLife = rand(b.every[0], b.every[1]);
    try {
      this.playLife(g, b.life[Math.floor(Math.random() * b.life.length)]);
    } catch {
      // Audio is optional.
    }
  }

  private playLife(g: Graph, life: Life): void {
    const t = g.ctx.currentTime + 0.02;
    const at = this.place(g);
    switch (life) {
      case 'birds': {
        const base = rand(2300, 3400);
        const notes = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < notes; i++) this.tone(g, 'sine', base * rand(0.9, 1.1), base * rand(1.1, 1.35), t + i * rand(0.13, 0.19), 0.08, 0.022, at);
        return;
      }
      case 'crickets':
        for (let i = 0; i < 7; i++) this.tone(g, 'sine', 4300, 4300, t + i * 0.055, 0.03, 0.009, at);
        return;
      case 'hawk':
        this.tone(g, 'sine', 2300, 1450, t, 1, 0.018, at);
        return;
      case 'owl':
        this.tone(g, 'triangle', 390, 345, t, 0.34, 0.04, at);
        this.tone(g, 'triangle', 380, 330, t + 0.5, 0.5, 0.035, at);
        return;
      case 'creak':
        this.tone(g, 'sawtooth', 74, 102, t, 0.55, 0.012, at);
        return;
      case 'drip': {
        // A drop into a pool: a short falling blip, sometimes a second one just after.
        const hz = rand(900, 1500);
        this.tone(g, 'sine', hz, hz * 0.45, t, 0.07, 0.03, at);
        if (Math.random() < 0.4) this.tone(g, 'sine', hz * 1.2, hz * 0.55, t + rand(0.18, 0.4), 0.06, 0.018, at);
        return;
      }
      case 'pebbles': {
        const n = 3 + Math.floor(Math.random() * 4);
        let when = t;
        for (let i = 0; i < n; i++) {
          this.tick(g, when, 0.05 * (1 - i / (n + 1)), at);
          when += rand(0.07, 0.2);
        }
        return;
      }
    }
  }

  /**
   * A panner on a ring 15–30 m around the listener, wherever the listener is now (the mixer moves
   * it with the camera; before it does, the listener sits at the origin and so does the ring).
   */
  private place(g: Graph): PannerNode {
    const p = g.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = RING[0];
    p.maxDistance = 200;
    p.rolloffFactor = 1;
    const l = g.ctx.listener as AudioListener & { positionX?: AudioParam; positionY?: AudioParam; positionZ?: AudioParam };
    const lx = l.positionX?.value ?? 0, ly = l.positionY?.value ?? 0, lz = l.positionZ?.value ?? 0;
    const a = rand(0, Math.PI * 2), r = rand(RING[0], RING[1]);
    const x = lx + Math.cos(a) * r, y = ly + rand(-2, 6), z = lz + Math.sin(a) * r;
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else {
      (p as PannerNode & { setPosition(x: number, y: number, z: number): void }).setPosition(x, y, z);
    }
    p.connect(g.lifeGain);
    return p;
  }

  /** A short gliding note, placed. */
  private tone(g: Graph, type: OscillatorType, from: number, to: number, at: number, dur: number, gain: number, out: AudioNode): void {
    const o = g.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    const env = g.ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + Math.min(0.03, dur * 0.3));
    env.gain.linearRampToValueAtTime(0, at + dur);
    o.connect(env).connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** A stone's click: a sliver of the noise through a narrow band. */
  private tick(g: Graph, at: number, gain: number, out: AudioNode): void {
    const src = g.ctx.createBufferSource();
    src.buffer = g.noise;
    const f = g.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = rand(1500, 2600);
    f.Q.value = 3;
    const env = g.ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0005, at + 0.04);
    src.connect(f).connect(env).connect(out);
    src.start(at, rand(0, NOISE_SEC - 0.2), 0.06);
  }
}
