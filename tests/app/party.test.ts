import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockPage } from '@metaverse/hub-sdk/mock';
import { CALM_MS, PartyFeature, TOGETHER, type PartyFrame } from '../../src/app/party';
import type { Input } from '../../src/input/Input';
import { MenuNav, type Screen } from '../../src/ui/MenuNav';
import { Notices } from '../../src/ui/notices';
import { FRESH_MS } from '../../src/ui/partyCard';
import { PartyHub } from '../hub/partyHub';
import { all, el, type El } from '../ui/pretendPage';

/**
 * Whole journeys of a party (src/app/party.ts): the real SDK on its own mock hub, the real menu navigation
 * and the HUD's real queue of messages, frame by frame. Only the page is pretended.
 */
const BEAT = 45_000, FRAME = 50;
const NOBU = 'Your party is going to NOBU: Saviour Dog.';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
  vi.stubGlobal('document', { createElement: el, addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' });
  vi.stubGlobal('window', { addEventListener() {} });
  const tab = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v) });
  vi.stubGlobal('PointerEvent', class { constructor(readonly type: string, init: object) { Object.assign(this, init); } });
  vi.stubGlobal('getComputedStyle', () => ({ visibility: covered ? 'hidden' : 'visible' }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  covered = false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A message stands where the card stands, in a small window. */
let covered = false;
const settle = () => vi.advanceTimersByTimeAsync(1);

/** The game on a page of `hub`: at its title, until `now` says otherwise. */
async function game(party: PartyHub, page: MockPage) {
  const { link, fromPlaza } = await party.load(page);
  const hud = el('div'), menus = el('div');
  const nav = new MenuNav({ pad: { device: 'gamepad' } } as unknown as Input), below: Screen = { el: el('section') as unknown as HTMLElement };
  const toasts: string[] = [];
  const notices = new Notices({ showToast: (t) => toasts.push(t.text), hideToast() {}, showBanner() {}, hideBanner() {} });
  const leave = vi.fn(), changed = vi.fn();
  const feature = link.canTravel ? new PartyFeature(link, {
    nav, menus: menus as unknown as HTMLElement, hud: hud as unknown as HTMLElement, tell: (text) => notices.toast({ text }), told: () => notices.toastText, changed, leave,
  }, fromPlaza) : null;
  const now: PartyFrame = { title: true, playing: false, busy: false, key: null };
  await settle();
  const card = () => all(hud).find((e) => e.className.split(' ').includes('party-card'))!;
  const g = {
    link, feature: feature!, nav, notices, toasts, leave, changed, hud, now, below,
    /** The game goes on for `ms`, with `f` from here on. */
    async run(ms: number, f: Partial<PartyFrame> = {}) {
      Object.assign(now, f);
      for (let t = 0; t < ms; t += FRAME) {
        await vi.advanceTimersByTimeAsync(FRAME);
        if (now.playing) notices.tick(FRAME / 1000);
        feature?.frame({ ...now });
      }
    },
    play: (ms = 100) => g.run(ms, { title: false, playing: true }),
    /** What the card says while it is up. */
    card: () => (card()?.classList.contains('active') ? card().textContent : null),
    /** One of its buttons, for a finger: pointer events, as a browser sends no click of a second finger. */
    button: (text: string) => all(hud).find((e) => e.tagName === 'BUTTON' && e.textContent === text)!,
    screen: () => nav.top!.el as unknown as El,
    /** A press on the screen's button in the hand of a controller. */
    press(text: string) {
      nav.focusWhere((e) => e.textContent === text);
      expect(nav.focused()?.textContent).toBe(text);
      nav.confirm();
    },
  };
  nav.push(below);
  return g;
}
type Game = Awaited<ReturnType<typeof game>>;
const finger = { pointerId: 2, clientX: 10, clientY: 10 };
function tap(g: Game, text: string): void {
  const b = g.button(text);
  b.fire('pointerdown', finger);
  b.fire('pointerup', finger);
}

/** I came here with the party, or was here before it. */
async function together(): Promise<{ party: PartyHub; g: Game }> {
  const party = new PartyHub();
  await party.meet();
  const g = await game(party, await party.page(await party.travel('sproto-open-world')));
  await settle();
  return { party, g };
}
async function playing(): Promise<{ party: PartyHub; g: Game }> {
  const party = new PartyHub();
  await party.meet();
  const g = await game(party, await party.page());
  await g.play();
  return { party, g };
}
/** And then it goes to NOBU, and the hub's word of it is here. */
async function asked(): Promise<{ party: PartyHub; g: Game; trip: string }> {
  const { party, g } = await playing(), trip = await party.travel('nobu');
  await g.run(BEAT + 100);
  expect(g.card()).toContain(NOBU);
  return { party, g, trip };
}

describe('arriving with a party', () => {
  it('everyone has their own run, and one line says so: no waiting, no answer to the hub', async () => {
    const { party, g } = await together();
    expect(g.feature.news).toBe(TOGETHER);
    expect(g.feature.trip).toBe(false);
    // 1: the player is with the party. Nothing that happens later gives that place up.
    await g.run(BEAT * 2 + 100);
    await g.play(BEAT * 2);
    await g.feature.settle();
    expect([party.calls('party.stay'), party.calls('party.arrived'), await party.seat(), g.card()]).toEqual([0, 0, 'entered', null]);
  });

  it('read on the title it is not said again in play', async () => {
    const { g } = await together();
    await g.run(6000);
    expect(g.feature.news).toBe(TOGETHER);
    await g.play(20_000);
    expect([g.toasts, g.feature.news]).toEqual([[], '']);
  });

  it('a player who goes on at once reads it in play: after the loading, and after what is up', async () => {
    const { g } = await together();
    await g.run(500);
    // The world loads behind its veil.
    await g.run(8000, { title: false });
    expect(g.toasts).toEqual([]);
    g.notices.toast({ text: 'Quest complete' });
    await g.play(3000);
    expect([g.toasts, g.feature.news]).toEqual([['Quest complete'], TOGETHER]);
    await g.play(4000);
    expect(g.toasts).toEqual(['Quest complete', TOGETHER]);
    await g.play(30_000);
    expect([g.toasts.length, g.feature.news]).toEqual([2, '']);
  });

  it('and one who quits before its turn finds it on the title', async () => {
    const { g } = await together();
    g.notices.toast({ text: 'Quest complete' });
    await g.play(1000);
    g.notices.clear();
    await g.run(100, { title: true, playing: false });
    expect(g.feature.news).toBe(TOGETHER);
    await g.play(1000);
    expect(g.toasts).toEqual(['Quest complete', TOGETHER]);
  });

  it('it is not true any more once the party has gone on', async () => {
    const { party, g } = await together();
    await party.travel('nobu');
    await g.run(BEAT + 100, { title: false });
    expect(g.feature.news).toBe('');
    await g.play(1000);
    expect(g.toasts).toEqual([]);
  });

  it('a reload, or somebody who came alone, hears nothing', async () => {
    const party = new PartyHub();
    await party.meet();
    const page = await party.page(await party.travel('sproto-open-world'));
    await game(party, page);
    const again = await game(party, page.reload());
    await again.run(1000);
    expect(again.feature.news).toBe('');
    const alone = new PartyHub(), g = await game(alone, await alone.page());
    await g.play(BEAT + 100);
    expect([g.feature.news, g.feature.trip, g.toasts, g.card()]).toEqual(['', false, [], null]);
  });

  it('6: a party that comes here while the player is here already: the line, no card, nobody leaves', async () => {
    const { party, g } = await playing();
    await party.travel('sproto-open-world');
    await g.run(BEAT * 2 + 100);
    expect([g.toasts, g.card(), g.feature.trip, g.leave.mock.calls.length, party.calls('party.stay')]).toEqual([[TOGETHER], null, false, 0, 0]);
    expect(await party.seat()).toBe('held');
    // The plaza would take them back here at once: whoever leaves gives the place back.
    await g.feature.settle();
    expect(await party.seat()).toBe('declined');
  });
});

describe('the party goes to another game', () => {
  it('Go leaves the way Return to Hub does, and the place is still there for the plaza', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    tap(g, 'Go');
    expect(g.card()).toBeNull();
    await settle();
    expect(g.leave).toHaveBeenCalledOnce();
    await g.feature.settle();
    expect([await party.seat(), party.calls('party.stay')]).toEqual(['held', 0]);
  });

  it('Stay here gives the place back, and nobody asks again', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    tap(g, 'Stay here');
    await g.run(BEAT * 2);
    expect([await party.seat(), party.calls('party.stay'), g.card(), g.feature.trip, g.leave.mock.calls.length]).toEqual(['declined', 1, null, false, 0]);
    // The next trip is another question.
    await party.travel('hpos10i');
    await g.run(BEAT + 100);
    expect(g.card()).toContain('Your party is going to HPOS10I.');
  });

  it('a game this one has no name for', async () => {
    const { gameName } = await import('../../src/hub/party');
    expect([gameName('sproto'), gameName('sproto-kart'), gameName('constructor')]).toEqual(['Sproto Duel', 'another game', 'another game']);
  });

  it('2: what was down as the card came presses nothing on its release, and neither does a press right after', async () => {
    const { g } = await asked();
    for (const text of ['Go', 'Stay here']) {
      const b = g.button(text);
      // It was down before: the card hears only that it goes up.
      b.fire('pointerup', finger);
      // It went down in the first half second, and is held for long.
      b.fire('pointerdown', finger);
      await g.run(FRESH_MS * 2);
      b.fire('pointerup', finger);
      expect([text, g.leave.mock.calls.length, g.feature.trip]).toEqual([text, 0, true]);
      // The card comes up anew.
      await g.run(100, { busy: true });
      await g.run(CALM_MS + 100, { busy: false });
    }
    // After a message that stood in its place it is new as well.
    await g.run(FRESH_MS);
    covered = true;
    await g.run(100);
    covered = false;
    tap(g, 'Go');
    await settle();
    expect(g.leave).not.toHaveBeenCalled();
    await g.run(FRESH_MS);
    tap(g, 'Go');
    await settle();
    expect(g.leave).toHaveBeenCalledOnce();
  });

  it('a thumb that slides over it to walk is no tap, nor one that comes from the other button', async () => {
    const { g } = await asked();
    await g.run(FRESH_MS);
    g.button('Go').fire('pointerdown', finger);
    g.button('Go').fire('pointerup', { ...finger, clientX: 40 });
    g.button('Stay here').fire('pointerdown', finger);
    g.button('Go').fire('pointerup', finger);
    g.button('Go').fire('pointerdown', finger);
    g.button('Go').fire('pointerup', { ...finger, pointerId: 3 });
    expect([g.leave.mock.calls.length, g.feature.trip]).toEqual([0, true]);
  });

  it('8: a finger on it steers nothing, and it takes neither the focus nor a key', async () => {
    const { g } = await asked();
    const heard = vi.fn();
    (g.hud as unknown as { addEventListener(t: string, f: () => void): void }).addEventListener('pointerdown', heard);
    const stopped = vi.fn();
    g.button('Go').fire('touchstart', { preventDefault: stopped });
    g.button('Go').fire('pointerdown', finger);
    expect([heard.mock.calls.length, stopped.mock.calls.length]).toEqual([0, 1]);
    expect(all(g.hud).filter((e) => e.tagName === 'BUTTON').every((b) => (b as unknown as { tabIndex: number }).tabIndex === -1 && !('nav' in b.dataset))).toBe(true);
    // With keys or a controller it has no buttons of its own: it says where they are.
    await g.run(100, { key: 'Esc' });
    expect(g.card()).toContain('Esc, then “Party trip”');
    expect(all(g.hud).find((e) => e.className === 'party-acts')!.hidden).toBe(true);
  });

  it('5: an answer that did not get through goes out again with the next heartbeat', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    party.hub.fail('party.stay', 'offline', 2);
    tap(g, 'Stay here');
    await g.run(1000);
    expect([await party.seat(), g.card(), g.feature.trip]).toEqual(['held', null, false]);
    await g.run(BEAT * 3);
    expect([await party.seat(), g.card()]).toEqual(['declined', null]);
    // And not once more after that.
    const calls = party.calls('party.stay');
    await g.run(BEAT * 3);
    expect(party.calls('party.stay')).toBe(calls);
  });

  it('5: and before the player leaves for the plaza, which would take them along', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    party.hub.fail('party.stay', 'offline');
    tap(g, 'Stay here');
    await g.run(100);
    expect(await party.seat()).toBe('held');
    await g.feature.settle();
    expect(await party.seat()).toBe('declined');
  });

  it('5: a hub that does not answer holds nobody back', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    party.hub.fail('party.stay', 'offline');
    tap(g, 'Stay here');
    await g.run(100);
    Object.assign(g.link.api!, { rpc: () => new Promise(() => {}) });
    let gone = false;
    void g.feature.settle().then(() => (gone = true));
    await g.run(1000);
    expect(gone).toBe(false);
    await g.run(1000);
    expect(gone).toBe(true);
  });
});

describe('Go asks the hub first: the page’s own news is up to a heartbeat old', () => {
  const cancel = (party: PartyHub) => party.hub.plaza('lea').rpc('party.travel', { cancel: true });
  /** The hub does not answer. */
  const silent = (g: Game) => void Object.assign(g.link.api!, { rpc: () => new Promise(() => {}) });

  it('a trip that was called off: nobody leaves, and it is said', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    await cancel(party);
    tap(g, 'Go');
    await g.run(1000);
    expect([g.leave.mock.calls.length, g.card(), g.toasts]).toEqual([0, null, ['This trip is over.']]);
  });

  it('a party that goes somewhere else by now: that is another question', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    await party.travel('sproto-racer');
    tap(g, 'Go');
    await g.run(200);
    expect([g.leave.mock.calls.length, g.toasts, await party.seat()]).toEqual([0, [], 'held']);
    expect(g.card()).toContain('Your party is going to Sproto Racer.');
    await g.run(FRESH_MS);
    tap(g, 'Go');
    await settle();
    expect(g.leave).toHaveBeenCalledOnce();
  });

  it('answered on another page: it says that, and not that the trip is over', async () => {
    const { party, g, trip } = await asked();
    await g.run(FRESH_MS);
    await party.hub.plaza().rpc('party.stay', { travelId: trip });
    tap(g, 'Go');
    await g.run(100);
    expect([g.leave.mock.calls.length, g.toasts]).toEqual([0, ['You have answered this on another page.']]);
  });

  it('on the screen it stands there', async () => {
    const { party, g } = await asked();
    g.feature.open();
    await g.run(FRESH_MS);
    await cancel(party);
    g.press('Go');
    await g.run(100);
    expect([g.leave.mock.calls.length, g.toasts]).toEqual([0, []]);
    expect(g.screen().textContent).toContain('This trip is over.');
  });

  it('without a network the player goes at once, and without an answer after a short while', async () => {
    const { party, g } = await asked();
    await g.run(FRESH_MS);
    party.hub.network('offline');
    tap(g, 'Go');
    await settle();
    expect(g.leave).toHaveBeenCalledOnce();
    party.hub.network('up');
    await g.run(FRESH_MS + 100);
    silent(g);
    tap(g, 'Go');
    await g.run(1000);
    expect([g.leave.mock.calls.length, g.card()]).toEqual([1, null]);
    await g.run(1000);
    expect(g.leave).toHaveBeenCalledTimes(2);
  });

  it('two presses are one, and Back or Stay here meanwhile takes it back', async () => {
    const { g } = await asked();
    g.feature.open();
    await g.run(FRESH_MS);
    silent(g);
    g.press('Go');
    expect(g.screen().textContent).toContain('Asking the hub…');
    await g.run(500);
    g.press('Go');
    await g.run(3000);
    expect(g.leave).toHaveBeenCalledOnce();
    // Stayed after all, at the question about the dungeon say: the screen is as it was.
    expect(g.screen().textContent).toContain(NOBU);
    for (const instead of ['Back', 'Stay here']) {
      g.press('Go');
      await g.run(200);
      g.press(instead);
      expect(g.nav.top).toBe(g.below);
      await g.run(3000);
      expect([instead, g.leave.mock.calls.length]).toEqual([instead, 1]);
      if (instead === 'Back') {
        g.feature.open();
        await g.run(FRESH_MS);
      }
    }
  });

  it('who has left by another way meanwhile does not leave twice', async () => {
    const { g } = await asked();
    await g.run(FRESH_MS);
    silent(g);
    tap(g, 'Go');
    await g.run(500);
    await g.feature.settle();
    await g.run(3000);
    expect(g.leave).not.toHaveBeenCalled();
  });

  it.each(['Stay here', 'Go'])('"%s" is said to the trip on the screen, not to one that came in under the finger', async (text) => {
    const { party, g } = await asked();
    g.feature.open();
    await g.run(FRESH_MS);
    // A finger is down: the menu keeps what it shows until that lifts.
    const refresh = vi.spyOn(g.nav, 'refresh').mockImplementation(() => {});
    await party.travel('sproto-racer');
    await g.run(BEAT + 100);
    expect(g.screen().textContent).toContain(NOBU);
    g.press(text);
    refresh.mockRestore();
    g.nav.refresh();
    await g.run(100);
    expect([g.leave.mock.calls.length, party.calls('party.stay'), await party.seat(), g.feature.trip]).toEqual([0, 0, 'held', true]);
    expect(g.screen().textContent).toContain('Your party is going to Sproto Racer.');
  });
});

describe('what the hub’s news means', () => {
  it('a place is kept for ten minutes: without a hub the question goes away by itself', async () => {
    const { party, g } = await asked();
    party.hub.network('offline');
    await g.run(9 * 60_000);
    expect(g.card()).toContain(NOBU);
    await g.run(60_000);
    expect([g.card(), g.feature.trip]).toEqual([null, false]);
  });

  it('a party that came here is told once, also after the page has loaded again', async () => {
    const party = new PartyHub();
    await party.meet();
    let page = await party.page(), g = await game(party, page);
    await g.play();
    await party.travel('sproto-open-world');
    // Not read yet: the next page says it.
    await g.run(BEAT + 100, { playing: false });
    expect([g.toasts, g.feature.news]).toEqual([[], TOGETHER]);
    const told: number[] = [];
    for (let i = 0; i < 3; i++) {
      g = await game(party, (page = page.reload()));
      await g.play(1000);
      told.push(g.toasts.length);
    }
    expect(told).toEqual([1, 0, 0]);
    // The place is still given back, and the next time it comes is news again.
    await g.feature.settle();
    expect(await party.seat()).toBe('declined');
    await party.travel('sproto-open-world');
    await g.run(BEAT + 100);
    expect(g.toasts).toEqual([TOGETHER]);
  });

  it('answered on another page: the screen does not say that the trip is over', async () => {
    const { party, g, trip } = await asked();
    g.feature.open();
    await party.hub.plaza().rpc('party.stay', { travelId: trip });
    await g.run(BEAT + 100);
    expect(g.screen().textContent).toContain('You have answered this on another page.');
    expect(g.screen().textContent).not.toMatch(/trip is over/i);
  });

  it('a late word about the arrival is not told when the party has gone on by then', async () => {
    const party = new PartyHub();
    await party.meet();
    const page = await party.page(await party.travel('sproto-open-world'));
    party.hub.fail('party.arrival', 'offline', 2);
    await party.travel('nobu');
    const g = await game(party, page);
    await g.run(8000);
    expect(g.feature.trip).toBe(true);
    expect(g.feature.news).toBe('');
  });
});

describe('a thumb that lands on the card to walk', () => {
  it.each(['Go', 'Stay here', NOBU])('from "%s" it goes over to the stick, from where it landed, and answers nothing', async (on) => {
    const { g } = await asked();
    const landed: object[] = [];
    (g.hud as unknown as { addEventListener(t: string, f: (e: object) => void): void }).addEventListener('pointerdown', (e) => landed.push(e));
    const part = all(g.hud).find((e) => e.textContent === on && e.children.length === 0)!;
    // Also in the first half second: walking is no answer.
    part.fire('pointerdown', { ...finger, pointerType: 'touch' });
    part.fire('pointermove', { ...finger, pointerType: 'touch', clientY: 2 });
    expect(landed).toEqual([]);
    part.fire('pointermove', { ...finger, pointerType: 'touch', clientY: -10 });
    part.fire('pointermove', { ...finger, pointerType: 'touch', clientY: -30 });
    expect(landed).toHaveLength(1);
    expect(landed[0]).toMatchObject({ pointerId: 2, pointerType: 'touch', clientX: 10, clientY: 10 });
    part.fire('pointerup', { ...finger, clientY: 10 });
    await settle();
    expect([g.leave.mock.calls.length, g.feature.trip]).toEqual([0, true]);
  });
});

describe('a thumb on the card as a fight begins', () => {
  it('still goes over to the stick, and answers nothing', async () => {
    const { g } = await asked();
    await g.run(FRESH_MS);
    const landed = vi.fn(), go = all(g.hud).find((e) => e.textContent === 'Go' && e.children.length === 0)!;
    (g.hud as unknown as { addEventListener(t: string, f: () => void): void }).addEventListener('pointerdown', landed);
    go.fire('pointerdown', { ...finger, pointerType: 'touch' });
    await g.run(100, { busy: true });
    expect(g.card()).toBeNull();
    go.fire('pointermove', { ...finger, pointerType: 'touch', clientY: -30 });
    expect(landed).toHaveBeenCalledOnce();
    go.fire('pointerup', { ...finger });
    // The same, lifted where it landed.
    go.fire('pointerdown', { ...finger, pointerType: 'touch' });
    go.fire('pointerup', { ...finger });
    await settle();
    expect([g.leave.mock.calls.length, g.feature.trip]).toEqual([0, true]);
  });
});

describe('7: a calm moment', () => {
  it('a trip that comes between two blows finds the fight known', async () => {
    const { party, g } = await playing();
    // The fight began long before anybody travelled.
    await g.run(5000, { busy: true });
    await party.travel('nobu');
    await g.run(BEAT, { busy: true });
    expect([g.feature.trip, g.card()]).toEqual([true, null]);
    // A gap between two blows, and the next one.
    await g.run(CALM_MS - 100, { busy: false });
    expect(g.card()).toBeNull();
    await g.run(100, { busy: true });
    await g.run(CALM_MS - 100, { busy: false });
    expect(g.card()).toBeNull();
    await g.run(200);
    expect(g.card()).toContain(NOBU);
    // The next fight has the screen again, at once.
    await g.run(FRAME, { busy: true });
    expect(g.card()).toBeNull();
  });

  it('the first frames after a trip came in a fight do not show it', async () => {
    const { party, g } = await playing();
    await party.travel('nobu');
    // The news comes exactly in the gap: only what was seen before it can tell.
    await g.run(BEAT - 1000, { busy: true });
    await g.run(500, { busy: false });
    await g.run(400);
    expect(g.card()).toBeNull();
  });

  it('nor does a loading screen', async () => {
    const { party, g } = await playing();
    await party.travel('nobu');
    await g.run(BEAT + 100, { playing: false });
    expect([g.feature.trip, g.card()]).toEqual([true, null]);
  });
});

describe('the same question in the menus', () => {
  it('by keys or a controller: Stay here has the focus, and the first half second counts for nothing', async () => {
    const { party, g } = await asked();
    g.feature.open();
    expect(g.screen().textContent).toContain(NOBU);
    expect(g.nav.focused()?.textContent).toBe('Stay here');
    g.nav.confirm();
    g.press('Go');
    await settle();
    expect([g.leave.mock.calls.length, g.feature.trip]).toEqual([0, true]);
    await g.run(FRESH_MS);
    g.press('Go');
    await settle();
    expect(g.leave).toHaveBeenCalledOnce();
    g.press('Stay here');
    await g.run(100);
    expect([g.nav.top === g.below, g.feature.trip, await party.seat()]).toEqual([true, false, 'declined']);
  });

  it('Back leaves the question open', async () => {
    const { party, g } = await asked();
    g.feature.open();
    g.press('Back');
    expect([g.nav.top === g.below, g.feature.trip, await party.seat()]).toEqual([true, true, 'held']);
  });

  it('3: the trip is over: it says so, and there is nothing to press but Back', async () => {
    const { party, g } = await asked();
    g.feature.open();
    await party.hub.plaza('lea').rpc('party.travel', { cancel: true });
    await g.run(BEAT + 100);
    expect(g.screen().textContent).toContain('This trip is over.');
    expect(g.nav.items().map((e) => e.textContent)).toEqual(['Back']);
  });

  it('3: only the player’s own visit has ended: nothing is said about the trip', async () => {
    const { party, g } = await asked();
    g.feature.open();
    await party.hub.plaza().rpc('account.sign_out');
    await g.run(BEAT + 100);
    expect(g.feature.trip).toBe(false);
    expect(g.screen().textContent).toContain('Your visit from the hub has ended');
    expect(g.screen().textContent).not.toMatch(/trip is over/i);
    expect(g.card()).toBeNull();
    // The place is untouched, and no heartbeat goes on.
    const beats = party.calls('social.beat');
    await g.run(BEAT * 3);
    expect([await party.seat(), party.calls('social.beat')]).toEqual(['held', beats]);
  });

  it('another trip comes in under the finger: the half second starts again', async () => {
    const { party, g } = await asked();
    g.feature.open();
    await g.run(FRESH_MS);
    await party.travel('hpos10i');
    for (let i = 0; i < BEAT && !g.screen().textContent.includes('HPOS10I'); i += FRAME) await g.run(FRAME);
    g.press('Go');
    await settle();
    expect(g.leave).not.toHaveBeenCalled();
    await g.run(FRESH_MS);
    g.press('Go');
    await settle();
    expect(g.leave).toHaveBeenCalledOnce();
  });
});

describe('without parties the game is as it was', () => {
  it('a guest has none', async () => {
    const party = new PartyHub({ player: { guest: true } }), g = await game(party, await party.page());
    expect([g.link.status, g.link.canTravel, party.calls('party.arrival'), party.calls('social.beat')]).toEqual(['guest', false, 0, 0]);
  });

  it('a page opened on its own asks nobody', async () => {
    const party = new PartyHub(), g = await game(party, party.hub.page('sproto-open-world'));
    expect([g.link.canTravel, party.hub.calls().length]).toEqual([false, 0]);
  });

  it.each([['an older hub', []], ['a hub with the switches off', ['items.v1']], ['a hub with friends only', ['friends.v1']]] as const)('%s: nothing shows', async (_what, features) => {
    const party = new PartyHub({ features: [...features] }), g = await game(party, await party.page());
    await g.run(8000);
    await g.play(BEAT * 2);
    await g.feature.settle();
    expect([g.feature.news, g.feature.trip, g.card(), g.toasts, party.calls('party.stay')]).toEqual(['', false, null, [], 0]);
    expect(party.calls('party.arrival')).toBeLessThanOrEqual(3);
  });

  it('a hub that goes away in the middle: the card stays with what is known, and play goes on', async () => {
    const { party, g } = await asked();
    party.hub.network('offline');
    await g.run(BEAT * 3);
    expect(g.card()).toContain(NOBU);
    tap(g, 'Stay here');
    party.hub.network('up');
    await g.run(BEAT * 2);
    expect(await party.seat()).toBe('declined');
  });
});
