/**
 * The sound loader (docs/audio/SOUND_ARCHITECTURE.md §3.5): a fetch queue (2 requests at a time, low
 * priority), a decode cache keyed by URL, and the music residency cap. Nothing is fetched before the
 * audio context exists (it is created on unlock, never here): before a gesture no sound can play, and
 * the title's download budget (tests/e2e/loading.mjs) has no room for the title music. A file that
 * fails to fetch or decode is tried once in the other format, then marked failed (the engine plays
 * the def's fallback). The fetched bytes are dropped once decoded.
 */
export interface LoaderDeps {
  /** fetch(url, { priority: 'low' }) → bytes; rejects on a network error or a non-OK status. */
  fetch(url: string): Promise<ArrayBuffer>;
  /** The context to decode in, or undefined while there is none. */
  ctx(): BaseAudioContext | undefined;
}

export type LoadState = 'queued' | 'fetching' | 'fetched' | 'decoding' | 'ready' | 'failed';

interface Entry {
  url: string;
  /** The other format, tried once on failure. */
  alt: string | null;
  state: LoadState;
  bytes: ArrayBuffer | null;
  buffer: AudioBuffer | null;
  /** Only boot-scope and explicitly urgent requests skip the late-load gate. */
  urgent: boolean;
  music: boolean;
  /** Last use (LRU for music). */
  used: number;
  waiters: ((b: AudioBuffer | null) => void)[];
}

export const PARALLEL = 2;
/** Decoded music buffers kept at most (§3.5: about 27 MB each). */
export const MUSIC_RESIDENT = 3;

export class Loader {
  private readonly entries = new Map<string, Entry>();
  private readonly queue: Entry[] = [];
  /** Fetched, waiting for a context to decode in. */
  private readonly fetched = new Set<Entry>();
  private active = 0;
  private lateLoads = false;
  private clock = 0;
  /** Is this URL's buffer in use (a playing voice) and so never evicted? Set by the engine. */
  pinned: (url: string) => boolean = () => false;

  constructor(private readonly deps: LoaderDeps) {}

  /** App.startLateLoads has run: every queued fetch may start. */
  allowLateLoads(): void {
    this.lateLoads = true;
    this.pump();
  }

  get(url: string): AudioBuffer | null {
    const e = this.entries.get(url);
    if (!e?.buffer) return null;
    e.used = ++this.clock;
    return e.buffer;
  }

  /** The URL an entry really loaded from: its own, or the other format after a failure. */
  actual(url: string): string {
    return this.entries.get(url)?.url ?? url;
  }

  failed(url: string): boolean {
    return this.entries.get(url)?.state === 'failed';
  }

  /** Ask for a file (once); resolves with its buffer, or null when it failed. Never rejects. */
  request(url: string, alt: string | null, o: { urgent?: boolean; music?: boolean } = {}): Promise<AudioBuffer | null> {
    let e = this.entries.get(url);
    if (e?.state === 'ready') return Promise.resolve(e.buffer);
    if (e?.state === 'failed') return Promise.resolve(null);
    if (!e) {
      e = { url, alt, state: 'queued', bytes: null, buffer: null, urgent: !!o.urgent, music: !!o.music, used: ++this.clock, waiters: [] };
      this.entries.set(url, e);
      this.queue.push(e);
    } else if (o.urgent && !e.urgent) e.urgent = true;
    const entry = e;
    const p = new Promise<AudioBuffer | null>((resolve) => entry.waiters.push(resolve));
    this.pump();
    return p;
  }

  /** Drop a buffer (its scopes were released). A later request loads it again. */
  drop(url: string): void {
    const e = this.entries.get(url);
    if (!e || e.state === 'fetching' || e.state === 'decoding') return;
    for (const u of [...this.urlsOf(e)]) this.entries.delete(u);
    this.fetched.delete(e);
    const i = this.queue.indexOf(e);
    if (i >= 0) this.queue.splice(i, 1);
    for (const w of e.waiters) w(null);
  }

  /** Once a context exists: start fetches up to PARALLEL, and decode what has been fetched. */
  pump(): void {
    const ctx = this.deps.ctx();
    if (!ctx) return;
    while (this.active < PARALLEL) {
      const i = this.queue.findIndex((q) => q.urgent || this.lateLoads);
      if (i < 0) break;
      const e = this.queue.splice(i, 1)[0];
      this.fetch(e);
    }
    if (!this.fetched.size) return;
    for (const e of this.fetched) {
      this.fetched.delete(e);
      if (e.state === 'fetched' && this.entries.get(e.url) === e) this.decode(e, ctx);
    }
  }

  private fetch(e: Entry): void {
    e.state = 'fetching';
    this.active++;
    const done = (): void => {
      this.active--;
      this.pump();
    };
    let p: Promise<ArrayBuffer>;
    try {
      p = this.deps.fetch(e.url);
    } catch (err) {
      p = Promise.reject(err);
    }
    p.then(
      (bytes) => {
        if (this.entries.get(e.url) !== e) return done();
        e.bytes = bytes;
        e.state = 'fetched';
        this.fetched.add(e);
        done();
      },
      () => {
        if (this.entries.get(e.url) === e) this.retry(e);
        done();
      },
    );
  }

  private decode(e: Entry, ctx: BaseAudioContext): void {
    const bytes = e.bytes!;
    e.bytes = null;
    e.state = 'decoding';
    let p: Promise<AudioBuffer>;
    try {
      p = ctx.decodeAudioData(bytes);
    } catch (err) {
      p = Promise.reject(err);
    }
    p.then(
      (buffer) => {
        if (this.entries.get(e.url) !== e) return;
        e.buffer = buffer;
        e.state = 'ready';
        e.used = ++this.clock;
        this.settle(e, buffer);
        if (e.music) this.evictMusic();
      },
      () => {
        if (this.entries.get(e.url) === e) this.retry(e);
        this.pump();
      },
    );
  }

  /** One more try in the other format; then the file has failed. */
  private retry(e: Entry): void {
    if (e.alt) {
      const alt = e.alt;
      e.url = alt;
      e.alt = null;
      e.state = 'queued';
      // Keep the entry under its first URL (the engine asks by it) and its alt.
      this.entries.set(alt, e);
      this.queue.unshift(e);
      return;
    }
    e.state = 'failed';
    this.settle(e, null);
  }

  private settle(e: Entry, b: AudioBuffer | null): void {
    const w = e.waiters;
    e.waiters = [];
    for (const fn of w) fn(b);
  }

  /** Keep at most MUSIC_RESIDENT decoded music buffers: drop the least recently used unpinned. */
  private evictMusic(): void {
    const music = [...new Set(this.entries.values())].filter((e) => e.music && e.state === 'ready');
    let over = music.length - MUSIC_RESIDENT;
    if (over <= 0) return;
    music.sort((a, b) => a.used - b.used);
    for (const e of music) {
      if (over <= 0) break;
      const urls = [...this.urlsOf(e)];
      if (urls.some((u) => this.pinned(u))) continue;
      for (const u of urls) this.entries.delete(u);
      over--;
    }
  }

  private *urlsOf(e: Entry): Iterable<string> {
    for (const [u, x] of this.entries) if (x === e) yield u;
  }

  /** Decoded music by URL (stats). */
  decodedMusic(): string[] {
    const out = new Set<Entry>();
    for (const e of this.entries.values()) if (e.music && e.state === 'ready') out.add(e);
    return [...out].map((e) => e.url);
  }

  /** Requests waiting or in flight (stats). */
  get pending(): number {
    const out = new Set<Entry>();
    for (const e of this.entries.values()) if (e.state !== 'ready' && e.state !== 'failed') out.add(e);
    return out.size;
  }
}

/** The browser's fetch at low priority (§3.5). */
export function lowFetch(url: string): Promise<ArrayBuffer> {
  return fetch(url, { priority: 'low' } as RequestInit).then((r) => {
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.arrayBuffer();
  });
}
