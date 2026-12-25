import { describe, expect, it, vi } from 'vitest';
import { SocialCalls } from '../../../src/hub/social';
import { newMoment } from '../../../src/net/presence/buffer';
import { dayOf, HIDDEN_KEY, HiddenToday, type DayStorage } from '../../../src/net/presence/hiddenToday';
import { Neighbours } from '../../../src/net/presence/neighbours';
import type { Person } from '../../../src/net/presence/room';
import { SEEN_MAX, SeenLog, sideOf } from '../../../src/net/presence/seen';
import { settle, SocialHub } from '../../hub/socialHub';
import { userId } from './pretendRoom';

/** The people seen, and hiding, blocking and asking them (src/net/presence/neighbours.ts and what it is made of). */

const ME = userId(1), YOU = userId(2), ANNA = userId(3);
const HERE = { x: 0, y: 0, z: 0, ahead: 0 };
const person = (n: number, x = 0, z = 3, name?: string): Person => ({ slot: n, u: userId(n), c: 1, name, here: true, now: { ...newMoment(), x, z } });

class Store implements DayStorage {
  readonly kept = new Map<string, string>();
  full = false;
  getItem(key: string): string | null {
    return this.kept.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.full) throw new Error('QuotaExceededError');
    this.kept.set(key, value);
  }
  removeItem(key: string): void {
    this.kept.delete(key);
  }
}

/** The room, as far as it matters here: what it was told, in order. */
class Told {
  readonly said: string[] = [];
  readonly hidden = new Set<string>();
  hide(u: string): void {
    this.hidden.add(u);
    this.said.push('hide');
  }
  unhide(u: string): void {
    this.hidden.delete(u);
    this.said.push('unhide');
  }
  refresh(): void {
    this.said.push('refresh');
  }
}

function open({ store = new Store(), account = ME as string | null, hub = new SocialHub(), guest = false, at = new Date(2026, 11, 24, 15, 0) } = {}) {
  const room = new Told(), clock = { at };
  const people = new Neighbours({ room, calls: new SocialCalls(hub, () => guest), account, storage: store, now: () => new Date(clock.at) });
  /** They are here now. Gives their entries in the list. */
  const see = (...who: Person[]) => {
    people.look(who, HERE);
    return who.map((p) => people.list().find((s) => s.u === p.u)!);
  };
  return { people, room, clock, store, hub, see };
}

describe('the last people seen', () => {
  it('keeps the last ten, the latest first and the nearest of those who are here', () => {
    const log = new SeenLog();
    for (let i = 0; i < 8; i++) log.look([person(10 + i)], HERE, i * 1000);
    log.look([person(30, 0, 9), person(31, 0, 2), person(32, 0, 5), person(33, 0, 7)], HERE, 20_000);
    expect(log.sorted().map((s) => s.u)).toEqual([31, 32, 33, 30, 17, 16, 15, 14, 13, 12].map(userId));
    expect(log.sorted()).toHaveLength(SEEN_MAX);
  });

  it('has a person once, where they were last and as what the room showed them', () => {
    const log = new SeenLog(), p = person(2, 0, 3);
    log.look([p], HERE, 1000);
    const [entry] = log.sorted();
    log.look([{ ...p, c: 3, name: 'Moss', now: { ...p.now, x: -4, z: 0 } }], HERE, 2000);
    expect(log.sorted()).toEqual([{ u: YOU, c: 3, name: 'Moss', at: 2000, away: 4, side: 'right' }]);
    expect(log.sorted()[0]).toBe(entry);
  });

  it('knows the sides of the picture, whichever way the camera looks', () => {
    // Towards +Z the camera has -X at its right hand.
    expect([sideOf(HERE, 0, 5), sideOf(HERE, -5, 0), sideOf(HERE, 0, -5), sideOf(HERE, 5, 0)]).toEqual(['ahead', 'right', 'behind', 'left']);
    const east = { ...HERE, ahead: Math.PI / 2 };
    expect([sideOf(east, 5, 1), sideOf(east, 0, 5), sideOf(east, -5, 0), sideOf(east, 0, -5)]).toEqual(['ahead', 'right', 'behind', 'left']);
    expect(sideOf({ ...HERE, ahead: -3 * Math.PI }, 0, -5)).toBe('ahead');
  });
});

describe('hide for today', () => {
  it('hides at once, and again when the game is opened later that day', () => {
    const first = open(), [you] = first.see(person(2, 0, 3, 'Moss'));
    expect(first.people.hideToday(you)).toBe('today');
    expect(first.room.hidden).toEqual(new Set([YOU]));
    const later = open({ store: first.store, at: new Date(2026, 11, 24, 23, 59) });
    expect(later.room.hidden).toEqual(new Set([YOU]));
  });

  it('keeps no name and nothing else about anybody', () => {
    const { people, store, see } = open(), [you, anna] = see(person(2, 0, 3, 'Moss'), person(3));
    people.hideToday(you);
    people.hideToday(anna);
    expect([...store.kept]).toEqual([[`${HIDDEN_KEY}@${ME}`, JSON.stringify({ day: '2026-12-24', who: [YOU, ANNA] })]]);
  });

  it('is each account\'s own', () => {
    const mine = open(), [you] = mine.see(person(2));
    mine.people.hideToday(you);
    expect(open({ store: mine.store, account: ANNA }).room.hidden.size).toBe(0);
    expect(open({ store: mine.store, account: ME }).room.hidden.size).toBe(1);
  });

  it('is over with the day, also while the page is open', () => {
    const s = open({ at: new Date(2026, 11, 24, 23, 59, 50) }), [you] = s.see(person(2));
    s.people.hideToday(you);
    s.clock.at = new Date(2026, 11, 25, 0, 0, 30);
    s.people.look([], HERE);
    expect(s.room.hidden.size).toBe(0);
    expect(s.people.hidden(you)).toBeNull();
    const next = open({ store: s.store, at: new Date(2026, 11, 25, 9, 0) });
    expect(next.room.hidden.size).toBe(0);
    expect(s.store.kept.size).toBe(0);
  });

  it('says so when the browser keeps nothing: full, blocked or without an account', () => {
    const full = open();
    full.store.full = true;
    const [you] = full.see(person(2));
    expect(full.people.hideToday(you)).toBe('page');
    expect(full.room.hidden).toEqual(new Set([YOU]));
    const none = open({ account: null });
    expect(none.people.hideToday(none.see(person(2))[0])).toBe('page');
    expect(none.store.kept.size).toBe(0);
    expect(new HiddenToday(ME, null).add(YOU, '2026-12-24')).toBe(false);
  });

  it('keeps what another tab has hidden, and reads nonsense as nobody', () => {
    const one = open(), two = open({ store: one.store });
    one.people.hideToday(one.see(person(2))[0]);
    two.people.hideToday(two.see(person(3))[0]);
    expect(open({ store: one.store }).room.hidden).toEqual(new Set([YOU, ANNA]));
    for (const text of ['{', 'null', '7', '{"day":"2026-12-24"}', '{"day":"2026-12-24","who":[1,null]}']) {
      one.store.kept.set(`${HIDDEN_KEY}@${ME}`, text);
      expect(open({ store: one.store }).room.hidden.size).toBe(0);
    }
  });

  it('can be taken back', () => {
    const s = open(), [you] = s.see(person(2));
    s.people.hideToday(you);
    s.people.showAgain(you);
    expect(s.room.hidden.size).toBe(0);
    expect(s.store.kept.size).toBe(0);
  });

  it('goes by the day where the player is', () => {
    expect(dayOf(new Date(2026, 0, 3, 23, 59))).toBe('2026-01-03');
  });
});

describe('block', () => {
  it('hides them first, then tells the hub, then has the room look again', async () => {
    const s = open(), [you] = s.see(person(2));
    s.hub.slow = true;
    const done = s.people.block(you);
    expect(s.room.said).toEqual(['hide']);
    expect(s.hub.calls).toHaveLength(1);
    expect(s.people.isBlocked(you)).toBe(false);
    s.hub.answer();
    expect(await done).toEqual({ ok: true });
    expect(s.room.said).toEqual(['hide', 'refresh']);
    expect(s.people.isBlocked(you)).toBe(true);
    // Only the plaza can undo it.
    s.people.showAgain(you);
    expect(s.room.hidden.size).toBe(1);
    expect(s.people.hidden(you)).toBe('page');
  });

  it('keeps them hidden when the hub is down, and does not call them blocked', async () => {
    for (const trouble of ['offline', 'silent', 'broken', { code: 'rate_limited' }, { code: 'session_closed' }] as const) {
      const s = open(), [you] = s.see(person(2));
      s.hub.trouble = trouble;
      expect((await s.people.block(you))!.ok).toBe(false);
      expect(s.room.hidden).toEqual(new Set([YOU]));
      expect(s.people.isBlocked(you)).toBe(false);
      expect(s.people.hidden(you)).toBe('page');
      // When it may have been done after all, the room looks again.
      expect(s.room.said.includes('refresh')).toBe(typeof trouble === 'string');
      // Pressed again: an ended visit stays so, and anything else may go now.
      s.hub.trouble = null;
      expect((await s.people.block(you))!.ok).toBe(!(typeof trouble === 'object' && trouble.code === 'session_closed'));
    }
  });

  it('does not outlast the day of a hiding, and outlasts it once the hub has it', async () => {
    const s = open(), [you, anna] = s.see(person(2), person(3));
    s.people.hideToday(you);
    s.people.hideToday(anna);
    await s.people.block(you);
    s.clock.at = new Date(2026, 11, 25, 1, 0);
    s.people.look([], HERE);
    expect(s.room.hidden).toEqual(new Set([YOU]));
  });
});

describe('ask to be friends', () => {
  it('waits for their answer, or has it at once, and then the room looks for the name', async () => {
    const s = open(), [you, anna] = s.see(person(2), person(3));
    s.hub.asking.add(ANNA);
    expect(await s.people.befriend(you)).toEqual({ ok: true, friends: false });
    expect([s.people.wasAsked(you), s.people.isFriend(you), s.room.said]).toEqual([true, false, []]);
    expect(await s.people.befriend(anna)).toEqual({ ok: true, friends: true });
    expect([s.people.wasAsked(anna), s.people.isFriend(anna), s.room.said]).toEqual([false, true, ['refresh']]);
  });

  it('knows a friend by the name, until a block', async () => {
    const s = open(), [you, anna] = s.see(person(2, 0, 3, 'Moss'), person(3));
    expect([s.people.isFriend(you), s.people.isFriend(anna)]).toEqual([true, false]);
    await s.people.block(you);
    expect(s.people.isFriend(you)).toBe(false);
  });

  it('sends one call at a time', async () => {
    const s = open(), [you, anna] = s.see(person(2), person(3));
    s.hub.slow = true;
    const first = s.people.befriend(you);
    expect(s.people.busy).toEqual({ u: YOU, act: 'friends' });
    expect(await s.people.block(anna)).toBeNull();
    expect(await s.people.report(anna, 'spam')).toBeNull();
    expect(s.room.said).toEqual([]);
    s.hub.answer();
    await first;
    await settle();
    expect(s.people.busy).toBeNull();
    expect(s.hub.calls).toHaveLength(1);
  });
});

it('nothing of it is logged', async () => {
  const said = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  const s = open(), [you] = s.see(person(2));
  s.store.full = true;
  s.hub.trouble = 'offline';
  s.people.hideToday(you);
  await s.people.block(you);
  await s.people.befriend(you);
  for (const spy of said) expect(spy).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});
