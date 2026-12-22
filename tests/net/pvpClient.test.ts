import { describe, expect, it } from 'vitest';
import { createPvpClient, type ReconciliationEvent } from '../../src/net/pvpClient';
import { decodeInput, OP, type DecodedInput } from '../../src/net/pvpProtocol';
import { INPUT_LIMITS, STEP_MS } from '../../src/sim/pvp/rules';
import { createMatch, snapshot, stepMatch, type PartialPvpWish } from '../../src/sim/pvp/sim';

interface Run {
  latencyMs: number;
  wish: (frame: number) => PartialPvpWish;
  /** The page does nothing between these times: no packets read, no update. */
  hitch?: [number, number];
  endMs?: number;
  /** When the match goes live. By default the round trip is known by then, as after a real lobby. */
  liveAt?: number;
  /** One-way delay at a time, when it is not constant. */
  latencyAt?: (now: number) => number;
}

/** The real client against a small authoritative server that steps the real sim, on a fake clock. */
function play({ latencyMs, wish, hitch, endMs = 12_000, liveAt = 1000, latencyAt = () => latencyMs }: Run) {
  let now = 0;
  const st = createMatch(3);
  st.players[1].x = -5; // out of the way
  const toServer: [number, number, unknown][] = [];
  const toClient: [number, number, Record<string, unknown>][] = [];
  const inbox = new Map<number, DecodedInput>();
  const recon: (ReconciliationEvent & { at: number })[] = [];
  /** Every input as the server got it: its time, its frame, and how far ahead of the server's tick. */
  const inputs: { at: number; frame: number; ahead: number }[] = [];
  const client = createPvpClient({
    accountId: 'me',
    clock: () => now,
    transport: { send: (op, data) => { toServer.push([now + latencyAt(now), op, data]); } },
    onReconcile: (e) => { recon.push({ ...e, at: now }); },
  });
  const push = (op: number, data: object) => toClient.push([now + latencyAt(now), op, structuredClone(data) as Record<string, unknown>]);
  let nextTick = Infinity;
  let last: DecodedInput | null = null;
  for (; now < endMs; now += 1000 / 60) {
    if (nextTick === Infinity && now > liveAt) {
      nextTick = now;
      push(OP.PHASE, { phase: 'live', clockTick: 0 });
    }
    while (toServer.length > 0 && toServer[0][0] <= now) {
      const [, op, data] = toServer.shift()!;
      if (op === OP.HELLO) push(OP.WELCOME, { accountId: 'me', seat: 0, phase: 'lobby' });
      if (op === OP.PING) push(OP.PONG, { t: (data as { t: number }).t, serverMs: now, phase: nextTick < Infinity ? 'live' : 'lobby', clockTick: st.tick });
      if (op === OP.INPUT) {
        const input = decodeInput(data as Uint8Array);
        inputs.push({ at: now, frame: input.frame, ahead: input.frame - st.tick });
        if (input.frame >= st.tick) inbox.set(input.frame, input);
      }
    }
    while (now >= nextTick) {
      nextTick += STEP_MS;
      const input = inbox.get(st.tick);
      if (input) last = input;
      stepMatch(st, [input ?? (last && { ...last, fire: false, dash: false, jump: false }), null]);
      if (st.tick % 2 === 0) push(OP.SNAPSHOT, { ...snapshot(st), clockTick: st.tick, you: { seat: 0, ackFrame: st.tick - 1, ackSeq: 0 } });
    }
    if (hitch && now > hitch[0] && now < hitch[1]) continue;
    while (toClient.length > 0 && toClient[0][0] <= now) {
      const [, opCode, data] = toClient.shift()!;
      client.handlePacket({ opCode, json: () => data });
    }
    client.update(now, wish);
    client.sample(now);
  }
  return { client, inputs, recon, st };
}

const strafe = (f: number): PartialPvpWish => ({ yaw: 0, moveX: Math.floor(f / 30) % 2 ? 1 : -1 });
const late = (inputs: { at: number; ahead: number }[], from: number) => inputs.filter((i) => i.at > from && i.ahead < 0).length;

/** Most inputs that reached the server in any one second. */
function busiestSecond(inputs: { at: number }[]): number {
  return Math.max(...inputs.map((a) => inputs.filter((b) => b.at >= a.at && b.at < a.at + 1000).length));
}

describe('the arena client keeps its inputs on the server\'s clock (APP-14, APP-16)', () => {
  for (const [name, hitch] of [['0.3 s hitch', [4000, 4300]], ['3 s with the tab hidden', [4000, 7000]]] as const) {
    it(`catches up after a ${name}, within the server's limits`, () => {
      const { inputs } = play({ latencyMs: 50, wish: strafe, hitch: [hitch[0], hitch[1]] });
      expect(late(inputs, hitch[1] + 500)).toBe(0);
      expect(inputs.at(-1)!.at).toBeGreaterThan(11_900);
      expect(busiestSecond(inputs)).toBeLessThanOrEqual(INPUT_LIMITS.maxFramesPerSecond);
      expect(Math.max(...inputs.map((i) => i.ahead))).toBeLessThanOrEqual(INPUT_LIMITS.futureFrames);
      const frames = inputs.map((i) => i.frame);
      expect(frames.every((f, i) => i === 0 || f > frames[i - 1])).toBe(true);
    });
  }

  it('is on time at 100 ms each way when the match starts before the round trip is known', () => {
    const { inputs } = play({ latencyMs: 100, wish: strafe, liveAt: 200 });
    expect(late(inputs, 1500)).toBe(0);
  });

  it('comes back from a spell of high latency instead of staying far ahead', () => {
    // The pipe is in order: the delay falls again by less than the time that passes.
    const latencyAt = (t: number) => (t < 3000 ? 40 : t < 6000 ? Math.min(150, 40 + (t - 3000)) : Math.max(40, 150 - (t - 6000) / 2));
    const { inputs } = play({ latencyMs: 40, latencyAt, wish: strafe, endMs: 14_000 });
    expect(late(inputs, 10_000)).toBe(0);
    expect(Math.max(...inputs.filter((i) => i.at > 10_000).map((i) => i.ahead))).toBeLessThanOrEqual(5);
  });
});

describe('the arena client predicts dashes and slides (APP-15)', () => {
  const moves: [string, (f: number) => PartialPvpWish][] = [
    ['dash', (f) => ({ ...strafe(f), dash: f % 75 === 0 })],
    ['slide', (f) => ({ ...strafe(f), slide: f % 30 === 15 })],
    ['sprint', (f) => ({ ...strafe(f), sprint: true })],
    ['jump', (f) => ({ ...strafe(f), jump: f % 40 === 0 || f % 40 === 12 })],
  ];
  for (const [name, wish] of moves) {
    for (const latencyMs of [15, 50, 100]) {
      it(`${name} at ${latencyMs} ms each way`, () => {
        const { recon } = play({ latencyMs, wish });
        const settled = recon.filter((e) => e.at > 2000);
        expect(settled.length).toBeGreaterThan(100);
        expect(Math.max(...settled.map((e) => e.errorM))).toBeLessThan(0.05);
      });
    }
  }
});

describe('the arena client and bad server data (APP-17)', () => {
  const good = () => {
    const s = snapshot(createMatch(1));
    return { tick: 1, phase: 'live', players: [{ ...s.players[0] }, { ...s.players[1] }] as unknown[] };
  };
  const player = (over: object) => ({ ...good(), players: [{ ...(good().players[0] as object), ...over }, good().players[1]] });
  const cases: [string, unknown][] = [
    ['no players', { ...good(), players: [] }],
    ['null players', { ...good(), players: [null, null] }],
    ['no tick', { ...good(), tick: null }],
    ['an unknown phase', { ...good(), phase: 'paused' }],
    ['a gun slot that is not there', player({ slot: 9 })],
    ['a null position', player({ x: null })],
    ['a yaw that overflows', player({ yaw: 1.7e308 })],
    ['a grapple without a point', player({ grapple: {} })],
  ];
  for (const [name, body] of cases) {
    it(`ignores a snapshot with ${name} and plays on with the next good one`, () => {
      const client = createPvpClient({ accountId: 'me', clock: () => 0, transport: { send() {} } });
      client.handlePacket({ opCode: OP.WELCOME, json: () => ({ accountId: 'me', seat: 0, phase: 'live' }) });
      client.handlePacket({ opCode: OP.SNAPSHOT, json: () => body });
      client.update(0, () => ({}));
      client.update(40, () => ({ fire: true }));
      expect(client.sample(50)).toBeNull();
      client.handlePacket({ opCode: OP.SNAPSHOT, json: good });
      client.update(80, () => ({ fire: true }));
      const me = client.predictedLocal()!;
      expect([me.x, me.y, me.z, me.yaw].every(Number.isFinite)).toBe(true);
      expect(me.slot).toBe(0);
      expect(client.sample(90)?.players[1].hp).toBe(100_000);
    });
  }
});
