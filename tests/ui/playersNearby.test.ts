import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialCalls } from '../../src/hub/social';
import type { Input } from '../../src/input/Input';
import { newMoment } from '../../src/net/presence/buffer';
import { Neighbours } from '../../src/net/presence/neighbours';
import type { Person } from '../../src/net/presence/room';
import { MenuNav, type Screen } from '../../src/ui/MenuNav';
import { agoText, notDoneText, PlayersNearby, waitText } from '../../src/ui/playersNearby';
import { settle, SocialHub } from '../hub/socialHub';
import { userId } from '../net/presence/pretendRoom';
import { all, el, type El } from './pretendPage';

/** The screen "Players nearby" (src/ui/playersNearby.ts) in the real menu navigation, by keys and pad alone. */

const HERE = { x: 0, y: 0, z: 0, ahead: 0 };
const WAIT = 'The hub has not answered the last one yet. Try again in a moment.';
const ENOUGH = 1000;
const person = (n: number, z = 3, more: { c?: number; name?: string } = {}): Person => ({ slot: n, u: userId(n), c: more.c ?? 0, name: more.name, here: true, now: { ...newMoment(), x: 0, z } });
let now = 0;

function open({ guest = false, seen = [person(2, 3), person(3, 6, { c: 3, name: 'Moss' }), person(4, 9, { c: 1 })], keeps = true } = {}) {
  const hub = new SocialHub(), calls = new SocialCalls(hub, () => guest), hidden = new Set<string>(), room = { hide: (u: string) => void hidden.add(u), unhide: (u: string) => void hidden.delete(u), refresh: vi.fn() };
  const kept = new Map<string, string>(), clock = { at: new Date(2026, 11, 24, 15, 0).getTime() };
  const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void (keeps ? kept.set(k, v) : (() => { throw new Error('blocked'); })()), removeItem: (k: string) => void kept.delete(k) };
  const people = new Neighbours({ room, calls, account: userId(1), storage, now: () => new Date(clock.at) });
  people.look(seen, HERE);
  const nav = new MenuNav({ pad: { device: 'gamepad' } } as unknown as Input), host = el('div'), told: string[] = [];
  const pause: Screen = { el: el('section') as unknown as HTMLElement };
  nav.push(pause);
  const screen = new PlayersNearby(host as unknown as HTMLElement, nav, people, calls, (text) => told.push(text));
  screen.open();
  now += ENOUGH;
  const top = () => nav.top!.el as unknown as El;
  const row = (id: string) => all(top()).find((e) => e.dataset.row === id);
  const on = () => nav.focused()?.dataset.row;
  const to = (id: string) => {
    for (let i = 0; i < 30 && on() !== id; i++) nav.dir('down');
    expect(on()).toBe(id);
  };
  /** A press on this row, a while after the last one. */
  const press = async (id: string, after = ENOUGH) => {
    to(id);
    now += after;
    nav.confirm();
    await settle();
  };
  return { hub, people, hidden, room, clock, nav, pause, screen, told, host, top, row, rows: () => all(top()).flatMap((e) => (e.dataset.row ? [e.dataset.row] : [])), on, to, press, text: () => top().textContent };
}

beforeEach(() => {
  now = 0;
  vi.stubGlobal('document', { createElement: el });
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('performance', { now: () => now });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the list', () => {
  it('has strangers by class and friends by name, how long ago, and where', () => {
    const s = open();
    s.clock.at += 1000;
    s.screen.update();
    expect(s.row('player-0')!.textContent).toBe('Wizard Sproto | Here now | 3 m ahead of you');
    expect(s.row('player-1')!.textContent).toBe('Moss | Here now | Your friend · 6 m ahead of you');
    s.clock.at += 5 * 60_000;
    s.screen.update();
    expect(s.row('player-0')!.textContent).toBe('Wizard Sproto | 5 min ago');
    expect(s.text()).toContain('The last players you saw here.');
  });

  it('says so when nobody has been here', () => {
    const s = open({ seen: [] });
    expect(s.text()).toContain('You have not seen another player here yet.');
    expect(s.rows()).toEqual(['back']);
  });

  it('keeps everybody and the focus where they are when somebody comes', async () => {
    const s = open();
    s.to('player-1');
    const button = s.row('player-1'), back = s.row('back');
    s.clock.at += 2000;
    s.people.look([person(9, 1), person(4, 2, { c: 1 })], HERE);
    s.screen.update();
    await settle();
    expect(s.rows()).toEqual(['player-0', 'player-1', 'player-2', 'player-3', 'back']);
    expect(s.row('player-3')!.textContent).toContain('1 m ahead');
    expect(s.on()).toBe('player-1');
    // The buttons that were there are the same ones: a press that has begun on one is not lost.
    expect(s.row('player-1')).toBe(button);
    s.to('back');
    s.people.look([person(8, 1)], HERE);
    s.screen.update();
    await settle();
    expect(s.on()).toBe('back');
    expect(s.row('back')).toBe(back);
    // Opened anew, the latest is first.
    await s.press('back');
    s.screen.open();
    expect(s.row('player-0')!.textContent).toContain('1 m ahead');
  });

  it('does not grow without end while it is open', () => {
    const s = open({ seen: [] });
    for (let i = 0; i < 60; i++) {
      s.clock.at += 1000;
      s.people.look([person(100 + i)], HERE);
      s.screen.update();
    }
    expect(s.rows()).toHaveLength(21);
  });

  it('knows somebody again who was forgotten meanwhile', () => {
    const s = open({ seen: [person(2)] });
    s.clock.at += 60_000;
    s.people.look(Array.from({ length: 10 }, (_, i) => person(50 + i)), HERE);
    s.screen.update();
    s.clock.at += 1000;
    s.people.look([person(2, 4)], HERE);
    s.screen.update();
    expect(s.rows()).toHaveLength(12);
    expect(s.row('player-0')!.textContent).toBe('Wizard Sproto | Here now | 4 m ahead of you');
  });

  it('never has a user id on the page', async () => {
    const s = open();
    const page = () => JSON.stringify(all(s.host).map((e) => [e.id, e.className, e.textContent, e.dataset, e.attrs]));
    const none = () => [2, 3, 4].forEach((n) => expect(page()).not.toContain(userId(n)));
    none();
    await s.press('player-0');
    none();
    await s.press('block');
    none();
    await s.press('yes');
    none();
    expect(s.told.join()).not.toContain('0000');
  });
});

describe('one person', () => {
  it('can be hidden for today, and shown again', async () => {
    const s = open();
    await s.press('player-0');
    await s.press('hide');
    expect(s.hidden).toEqual(new Set([userId(2)]));
    expect(s.row('hide')!.textContent).toContain('Hidden for today.');
    expect(s.on()).toBe('hide');
    expect(s.hub.calls).toEqual([]);
    await s.press('back');
    expect(s.row('player-0')!.textContent).toContain('Hidden for today');
    await s.press('player-0');
    await s.press('hide');
    expect(s.hidden.size).toBe(0);
  });

  it('does not say "for today" when the browser keeps nothing', async () => {
    const s = open({ keeps: false });
    await s.press('player-0');
    await s.press('hide');
    expect(s.row('hide')!.textContent).toContain('Hidden only while this page is open');
    expect(s.text()).not.toContain('Hidden for today');
  });

  it('is asked to be friends only after the player has read what that shows', async () => {
    const s = open();
    await s.press('player-0');
    await s.press('friends');
    expect(s.hub.calls).toEqual([]);
    expect(s.text()).toContain("You will both see each other's name.");
    await s.press('yes');
    expect(s.hub.calls).toEqual([{ id: 'friends.add', body: { userId: userId(2) } }]);
    expect(s.row('friends')!.textContent).toContain('Request sent.');
    expect(s.text()).not.toContain('You are friends');
    expect(s.on()).toBe('friends');
    // One request is enough.
    await s.press('friends');
    expect(s.nav.depth).toBe(3);
    expect(s.hub.calls).toHaveLength(1);
  });

  it('is a friend at once when both have asked', async () => {
    const s = open();
    s.hub.asking.add(userId(2));
    await s.press('player-0');
    await s.press('friends');
    await s.press('yes');
    expect(s.row('friends')!.textContent).toContain('You are friends now.');
    expect(s.room.refresh).toHaveBeenCalledOnce();
  });

  it('is not asked by a guest, who reads why, and a friend is not asked again', async () => {
    const guest = open({ guest: true });
    await guest.press('player-0');
    expect(guest.row('friends')!.textContent).toContain('You play as a guest, and guests cannot have friends.');
    await guest.press('friends');
    expect(guest.nav.depth).toBe(3);
    expect(guest.hub.calls).toEqual([]);
    const s = open();
    await s.press('player-1');
    expect(s.rows()).toEqual(['hide', 'block', 'report', 'back']);
  });

  it('is gone at once by a block, and "Blocked" only when the hub has said so', async () => {
    const s = open();
    await s.press('player-0');
    await s.press('block');
    expect(s.text()).toContain('You can unblock them in the plaza.');
    expect(s.hidden.size).toBe(0);
    s.hub.slow = true;
    await s.press('yes');
    expect(s.hidden).toEqual(new Set([userId(2)]));
    expect(s.row('block')!.textContent).toContain('Blocking…');
    expect(s.row('block')!.textContent).not.toContain('Blocked');
    // Nothing else goes out meanwhile, and the row that was pressed says so.
    await s.press('report');
    expect(s.nav.depth).toBe(3);
    expect(s.row('report')!.textContent).toBe(`Report | Tell the hub what is wrong. | ${WAIT}`);
    s.hub.answer();
    await settle();
    expect(s.row('block')!.textContent).toBe('Block | Blocked | You can unblock them in the plaza. | Blocked.');
    expect(s.rows()).toEqual(['block', 'report', 'back']);
    expect(s.on()).toBe('report');
    expect(s.room.refresh).toHaveBeenCalledOnce();
    // It is done: another press asks nothing.
    await s.press('block');
    expect(s.nav.depth).toBe(3);
  });

  it('says that the hub has not answered yet when somebody else is to be blocked, reported or asked meanwhile', async () => {
    const s = open();
    s.hub.slow = true;
    await s.press('player-0');
    await s.press('block');
    await s.press('yes');
    await s.press('back');
    await s.press('player-2');
    for (const row of ['block', 'report', 'friends']) {
      await s.press(row);
      expect([s.nav.depth, s.row(row)!.textContent.split(' | ').at(-1)], row).toEqual([3, WAIT]);
      expect(s.text().split(WAIT), row).toHaveLength(2);
    }
    expect(s.hub.calls).toHaveLength(1);
    // Hiding is this page's own, and does not wait.
    await s.press('hide');
    expect(s.row('hide')!.textContent).toContain('Hidden for today.');
    await s.press('block');
    expect(s.text()).toContain(WAIT);
    // Once the answer is there nobody has to wait any more, and a press asks.
    s.hub.answer();
    await settle();
    expect(s.told).toEqual(['Wizard Sproto: Blocked.']);
    expect(s.text()).not.toContain(WAIT);
    await s.press('block');
    expect(s.nav.depth).toBe(4);
  });

  it('stays hidden when the block fails, and the screen says that it is not one', async () => {
    const s = open();
    s.hub.trouble = { code: 'maintenance', status: 503 };
    await s.press('player-0');
    await s.press('block');
    await s.press('yes');
    expect(s.hidden).toEqual(new Set([userId(2)]));
    expect(s.row('block')!.textContent).toContain('Not blocked. The hub is being worked on. Try again later. You do not see them while this page is open.');
    s.hub.trouble = 'offline';
    await s.press('block');
    await s.press('yes');
    expect(s.row('block')!.textContent).toContain('they may or may not be blocked. Try again. You do not see them while this page is open.');
    expect(all(s.top()).filter((e) => e.textContent === 'Blocked')).toEqual([]);
  });

  it('is told in the game what became of it when the screen is left before the answer', async () => {
    const s = open();
    s.hub.slow = true;
    s.hub.trouble = 'silent';
    await s.press('player-0');
    await s.press('block');
    await s.press('yes');
    s.nav.reset(null);
    s.hub.answer();
    await settle();
    expect(s.told).toEqual(['Wizard Sproto: The hub did not confirm it: they may or may not be blocked. Try again. You do not see them while this page is open.']);
    // On the same screen it is not said twice.
    const here = open();
    await here.press('player-0');
    await here.press('hide');
    expect(here.told).toEqual([]);
  });

  it('is reported for one of the fixed reasons, with a second press, and nothing more is promised', async () => {
    const s = open();
    await s.press('player-0');
    await s.press('report');
    expect(s.rows()).toEqual(['harassment', 'hate', 'sexual', 'spam', 'cheating', 'name', 'other', 'back']);
    expect(all(s.top()).some((e) => ['INPUT', 'TEXTAREA'].includes(e.tagName))).toBe(false);
    await s.press('cheating');
    expect(s.hub.calls).toEqual([]);
    expect(s.row('cheating')!.textContent).toContain('Press again to send');
    // Another reason after all: that is the one.
    await s.press('name');
    expect(s.row('cheating')!.textContent).toBe('Cheating');
    await s.press('name');
    expect(s.hub.calls).toEqual([{ id: 'social.report', body: { userId: userId(2), reason: 'name' } }]);
    expect(s.row('report')!.textContent).toBe('Report | Tell the hub what is wrong. | Report sent.');
    expect(s.hidden.size).toBe(0);
  });
});

describe('presses', () => {
  it('a second press within 0.4 s does nothing to what has come up', async () => {
    const s = open();
    await s.press('player-0');
    // On "Hide for today", which is where the focus is now.
    expect(s.on()).toBe('hide');
    await s.press('hide', 300);
    expect(s.hidden.size).toBe(0);
    await s.press('hide', 150);
    expect(s.hidden.size).toBe(1);
    // It says "Show again" now: a double press does not undo it.
    await s.press('hide', 200);
    expect(s.hidden.size).toBe(1);
    await s.press('block');
    await s.press('yes', 200);
    expect(s.hub.calls).toEqual([]);
    await s.press('yes');
    expect(s.hub.calls).toHaveLength(1);
    // Back on the person, under the same finger.
    await s.press('report', 100);
    expect(s.nav.depth).toBe(3);
    await s.press('report');
    await s.press('hate');
    await s.press('hate', 200);
    expect(s.hub.calls).toHaveLength(1);
    await s.press('hate', 300);
    expect(s.hub.calls).toHaveLength(2);
    // A page that comes back as it was has come up as well.
    await s.press('report');
    s.nav.back();
    await s.press('report', 200);
    expect(s.nav.depth).toBe(3);
    await s.press('report', 200);
    expect(s.nav.depth).toBe(4);
  });

  it('back works on every screen at any time, with the button and with B', async () => {
    const s = open();
    await s.press('player-2');
    await s.press('block');
    expect(s.nav.depth).toBe(4);
    s.nav.back();
    expect([s.nav.depth, s.on()]).toEqual([3, 'block']);
    await s.press('report');
    await s.press('back', 0);
    expect([s.nav.depth, s.on()]).toEqual([3, 'report']);
    await s.press('back', 0);
    expect([s.nav.depth, s.on()]).toEqual([2, 'player-2']);
    await s.press('back', 0);
    expect(s.nav.top).toBe(s.pause);
    expect(s.hub.calls).toEqual([]);
    s.screen.open();
    s.nav.back();
    expect(s.nav.top).toBe(s.pause);
  });

  it('says that the visit is over as soon as that is known', async () => {
    const s = open();
    s.hub.session = 'ended';
    s.screen.update();
    expect(s.text()).toContain('Your visit from the hub is over.');
    await s.press('player-0');
    await s.press('report');
    await s.press('spam');
    await s.press('spam');
    expect(s.row('report')!.textContent).toContain('Not sent. Your visit from the hub is over. Sign in again first.');
    expect(s.hub.calls).toEqual([]);
  });
});

describe('words', () => {
  it('has true words for everything the hub can answer', () => {
    const at = 1_800_000_000_000;
    for (const act of ['friends', 'block', 'report'] as const) {
      for (const why of ['ended', 'off', 'later', 'guest', 'gone', 'self', 'muted', 'blocked', 'friends-full', 'requests-full', 'blocks-full', 'not-reportable', 'refused', 'limit'] as const) {
        expect(notDoneText(act, { ok: false, why }, at)).toMatch(/^(No request was sent|Not blocked|Not sent)\. [A-Z].+\.$/);
      }
      expect(notDoneText(act, { ok: false, why: 'unknown' }, at)).toMatch(/did not confirm it: .+ may or may not .+ Try again\.$/);
    }
    expect(notDoneText('report', { ok: false, why: 'limit', retryAt: at + 12 * 60_000 }, at)).toBe('Not sent. That was too often. Try again in 12 minutes.');
    expect(notDoneText('report', { ok: false, why: 'limit', retryAt: at - 5 }, at)).toBe('Not sent. That was too often. Try again.');
    // Without a time it can also be that the hub could not look something up.
    expect(notDoneText('friends', { ok: false, why: 'limit' }, at)).toBe('No request was sent. The hub does not take it right now. Wait a while and try again.');
  });

  it('tells times plainly', () => {
    expect([0, 1500, 60_000, 89_000, 90_000, 5_340_000, 5_460_000, 86_400_000].map(waitText)).toEqual(['a second', '2 seconds', '60 seconds', '89 seconds', '2 minutes', '89 minutes', '2 hours', '24 hours']);
    expect([0, 2900, 3000, 59_000, 60_000, 3_599_000, 7_300_000].map(agoText)).toEqual(['Here now', 'Here now', 'Just now', 'Just now', '1 min ago', '59 min ago', '2 h ago']);
  });
});
