/**
 * A fake Web Audio graph for the audio tests: nodes record their connections and params record their
 * automation. Time moves only when a test sets `ctx.currentTime`. Nothing makes sound.
 */
export class FakeParam {
  value: number;
  /** Where the automation is heading (the last target or ramp goal). */
  goal: number;
  events: { fn: string; v: number; t: number; tau?: number }[] = [];
  constructor(v: number) {
    this.value = v;
    this.goal = v;
  }
  cancelScheduledValues(t: number): this {
    this.events.push({ fn: 'cancel', v: this.value, t });
    return this;
  }
  setValueAtTime(v: number, t: number): this {
    this.events.push({ fn: 'set', v, t });
    this.value = v;
    this.goal = v;
    return this;
  }
  setTargetAtTime(v: number, t: number, tau: number): this {
    this.events.push({ fn: 'target', v, t, tau });
    this.goal = v;
    return this;
  }
  linearRampToValueAtTime(v: number, t: number): this {
    this.events.push({ fn: 'ramp', v, t });
    this.goal = v;
    return this;
  }
}

export class FakeNode {
  outs: FakeNode[] = [];
  kind: string;
  constructor(readonly ctx: FakeContext, kind: string) {
    this.kind = kind;
    ctx.nodes.push(this);
  }
  /** AudioNode.context (the engine reuses a pooled gain only in its own context). */
  get context(): FakeContext {
    return this.ctx;
  }
  connect<T>(n: T): T {
    this.outs.push(n as unknown as FakeNode);
    return n;
  }
  disconnect(): void {
    this.outs = [];
  }
}

export class FakeGain extends FakeNode {
  gain = new FakeParam(1);
  constructor(ctx: FakeContext) {
    super(ctx, 'gain');
  }
}

export class FakeFilter extends FakeNode {
  type = 'lowpass';
  Q = new FakeParam(1);
  frequency = new FakeParam(350);
  constructor(ctx: FakeContext) {
    super(ctx, 'biquad');
  }
}

export class FakeCompressor extends FakeNode {
  threshold = new FakeParam(-24);
  knee = new FakeParam(30);
  ratio = new FakeParam(12);
  attack = new FakeParam(0.003);
  release = new FakeParam(0.25);
  constructor(ctx: FakeContext) {
    super(ctx, 'compressor');
  }
}

export class FakeSource extends FakeNode {
  buffer: { duration: number } | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  playbackRate = new FakeParam(1);
  onended: (() => void) | null = null;
  startedAt: [number, number] | null = null;
  stoppedAt: number | null = null;
  constructor(ctx: FakeContext) {
    super(ctx, 'source');
  }
  start(at = 0, offset = 0): void {
    this.startedAt = [at, offset];
  }
  stop(t = 0): void {
    this.stoppedAt = t;
  }
  /** The buffer played out (a test calls it). */
  end(): void {
    this.onended?.();
  }
}

export class FakePanner extends FakeNode {
  panningModel = 'equalpower';
  distanceModel = 'inverse';
  refDistance = 1;
  maxDistance = 10000;
  rolloffFactor = 1;
  coneOuterGain = 0;
  positionX = new FakeParam(0);
  positionY = new FakeParam(0);
  positionZ = new FakeParam(0);
  constructor(ctx: FakeContext) {
    super(ctx, 'panner');
  }
}

export class FakeContext {
  currentTime = 0;
  state: 'suspended' | 'running' | 'closed' = 'running';
  nodes: FakeNode[] = [];
  destination: FakeNode;
  listener = {
    positionX: new FakeParam(0), positionY: new FakeParam(0), positionZ: new FakeParam(0),
    forwardX: new FakeParam(0), forwardY: new FakeParam(0), forwardZ: new FakeParam(-1),
    upX: new FakeParam(0), upY: new FakeParam(1), upZ: new FakeParam(0),
  };
  resumes = 0;
  suspends = 0;
  decodes: ArrayBuffer[] = [];
  /** The duration (s) decodeAudioData gives a buffer. */
  decodeDuration = 2;
  /** decodeAudioData fails for these byte lengths. */
  failDecode = new Set<number>();
  private fns: (() => void)[] = [];
  constructor() {
    this.destination = new FakeNode(this, 'destination');
  }
  addEventListener(_t: 'statechange', fn: () => void): void {
    this.fns.push(fn);
  }
  setState(s: 'suspended' | 'running'): void {
    this.state = s;
    for (const fn of this.fns) fn();
  }
  resume(): Promise<void> {
    this.resumes++;
    this.setState('running');
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.suspends++;
    this.setState('suspended');
    return Promise.resolve();
  }
  createGain(): FakeGain {
    return new FakeGain(this);
  }
  createBiquadFilter(): FakeFilter {
    return new FakeFilter(this);
  }
  createDynamicsCompressor(): FakeCompressor {
    return new FakeCompressor(this);
  }
  createBufferSource(): FakeSource {
    return new FakeSource(this);
  }
  createPanner(): FakePanner {
    return new FakePanner(this);
  }
  createMediaElementSource(_el: unknown): FakeNode {
    return new FakeNode(this, 'media');
  }
  decodeAudioData(bytes: ArrayBuffer): Promise<{ duration: number; bytes: number }> {
    this.decodes.push(bytes);
    if (this.failDecode.has(bytes.byteLength)) return Promise.reject(new Error('decode'));
    return Promise.resolve({ duration: this.decodeDuration, bytes: bytes.byteLength });
  }
  sources(): FakeSource[] {
    return this.nodes.filter((n): n is FakeSource => n instanceof FakeSource);
  }
}

/** Let pending promise callbacks run. */
export const flush = async (n = 6): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
