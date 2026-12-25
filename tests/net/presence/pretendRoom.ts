import { createMockRealtimeServer, type MockMatchDispatcher, type MockRealtimeServer } from '@metaverse/hub-sdk/mock';
import type { PresenceLine } from '../../../src/net/presence/room';

/**
 * A small Open World room on the hub SDK's mock server, for tests: it checks every message of the game
 * as strictly as the real room does (format version 1, chapter 4), and with `alive` it also shows the
 * players to each other: not to whoever has sent no pose for ten seconds, nor to or from anybody who wants
 * friends only, because nobody here is a friend. A test can say anything else to a player itself (`say`).
 */
type Presence = Parameters<MockMatchDispatcher['kick']>[0][number];

const whole = (v: unknown, from: number, to: number) => typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to;
const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** What the room would do with this body: read it, or drop it. */
export function goodMessage(op: number, text: string): boolean {
  const v = parse(text);
  const o = (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const flag = (x: unknown) => x === 0 || x === 1;
  if (op === 1) {
    if (text.length > 64) return false;
    if (v === 0) return true;
    return Array.isArray(v) && v.length === 5 && whole(v[0], -1000, 589800) && whole(v[1], -5000, 30000) && whole(v[2], -1000, 257000) && whole(v[3], 0, 255) && whole(v[4], 0, 5);
  }
  if (op === 2) return text.length <= 64 && whole(o.class, 0, 3) && flag(o.show) && flag(o.slow);
  if (op === 3) return text.length <= 32 && whole(o.to, 0, 119);
  return op === 4 && text.length <= 16 && v === o;
}

export const userId = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Whoever has sent no pose for so long is neither shown nor told anything (ms). */
const SILENT_MS = 10_000;

interface Member { user: string; who: Presence; slot: number; settings: { class: number; show: number; slow: number } | null; pose: number[] | null; posedAt: number; moved: boolean; hidden: boolean; seen: Set<number> | null }
export interface Heard { user: string; op: number; body: unknown; good: boolean }

export class PretendRoom {
  readonly server: MockRealtimeServer;
  readonly heard: Heard[] = [];
  readonly joins: { body: unknown; metadata: Record<string, string> }[] = [];
  readonly members = new Map<string, Member>();
  /** Answer the join with this error instead. */
  refuse: { rpc?: string; match?: string } = {};
  private d: MockMatchDispatcher | null = null;
  private slots = 4;
  /** The room's clock (ms): it stands still unless a test or `tick` moves it. */
  t = 1000;

  constructor(private readonly alive = false) {
    this.server = createMockRealtimeServer();
    this.server.registerMatch('open_world', {
      init: () => ({ state: null, label: '{"game":"sproto-open-world","kind":"open_world","shard":1,"max":60,"open":true}' }),
      joinAttempt: (_s, _p, metadata) => {
        this.joins[this.joins.length - 1].metadata = metadata;
        return this.refuse.match ? { accept: false, reason: this.refuse.match } : { accept: true };
      },
      join: (_s, who, d) => {
        this.d = d;
        for (const w of who) {
          const slot = this.slots++;
          this.members.set(w.userId, { user: w.userId, who: w, slot, settings: null, pose: null, posedAt: 0, moved: false, hidden: true, seen: null });
          d.broadcast(11, { v: 1, you: slot }, [w]);
        }
      },
      leave: (_s, who) => void who.forEach((w) => this.members.delete(w.userId)),
      loop: (_s, messages) => {
        for (const m of messages) this.hear(m.sender.userId, m.opCode, new TextDecoder().decode(m.data));
        if (this.alive) this.show();
      },
    });
    let match = '';
    this.server.registerRpc('openworld.join', (_ctx, body) => {
      this.joins.push({ body, metadata: {} });
      if (this.refuse.rpc) return { error: this.refuse.rpc, message: this.refuse.rpc };
      match ||= this.server.createMatch('open_world');
      return { matchId: match, v: 1 };
    });
  }

  line(user: string): PresenceLine {
    return this.server.connect({ userId: user, username: 'never_shown' });
  }

  say(user: string, op: number, body: object | string): void {
    const m = this.members.get(user);
    if (!m) throw new Error('not in the room');
    this.d!.broadcast(op, body, [m.who]);
  }

  /** The room ends, and says no word about it. */
  end(): void {
    this.d!.end();
  }

  /** The messages of one kind that came from a player, and forget them. */
  take(user: string, op?: number): unknown[] {
    const mine = this.heard.filter((h) => h.user === user && (op === undefined || h.op === op));
    for (const h of mine) this.heard.splice(this.heard.indexOf(h), 1);
    return mine.map((h) => (op === undefined ? [h.op, h.body] : h.body));
  }

  async tick(): Promise<void> {
    this.t += 200;
    await this.server.flush();
    this.server.tick();
    await this.server.flush();
  }

  private hear(user: string, op: number, text: string): void {
    const good = goodMessage(op, text), body = parse(text), m = this.members.get(user);
    this.heard.push({ user, op, body, good });
    if (!good || !m) return;
    if (op === 2) m.settings = body as Member['settings'];
    if (op === 1) {
      m.posedAt = this.t;
      m.hidden = body === 0;
      if (body === 0) m.seen = null;
      else {
        m.moved ||= JSON.stringify(m.pose) !== text;
        m.pose = body as number[];
      }
    }
    if (op === 3 && this.alive) {
      const to = [...this.members.values()].find((x) => x.slot === (body as { to: number }).to);
      for (const x of this.members.values()) if (x !== m && x.seen?.has(m.slot)) this.d!.broadcast(14, x === to ? { from: m.slot, to: x.slot } : { from: m.slot }, [x.who]);
    }
  }

  private show(): void {
    const all = [...this.members.values()], seen = (m: Member) => !!m.settings && !!m.pose && !m.hidden && this.t - m.posedAt < SILENT_MS;
    const cell = (cm: number) => Math.floor(cm / 6400);
    for (const m of all) {
      if (!seen(m)) {
        m.seen = null;
        continue;
      }
      const near = all.filter((x) => x !== m && seen(x) && !x.settings!.show && !m.settings!.show && Math.abs(cell(x.pose![0]) - cell(m.pose![0])) < 2 && Math.abs(cell(x.pose![2]) - cell(m.pose![2])) < 2);
      const first = !m.seen, before = m.seen ?? new Set<number>();
      const add = near.filter((x) => !before.has(x.slot)).map((x) => ({ s: x.slot, u: x.user, c: x.settings!.class, p: x.pose }));
      const del = [...before].filter((s) => !near.some((x) => x.slot === s));
      m.seen = new Set(near.map((x) => x.slot));
      if (first || add.length || del.length) this.d!.broadcast(12, { t: this.t, ...(first ? { all: 1 } : {}), add, del }, [m.who]);
      // A pose that stays the same is not said again.
      const p = near.filter((x) => x.moved && before.has(x.slot)).map((x) => [x.slot, ...x.pose!]);
      if (p.length) this.d!.broadcast(13, { t: this.t, p }, [m.who]);
    }
    for (const m of all) m.moved = false;
  }
}
