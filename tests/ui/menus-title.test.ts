import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_ITEMS_NAME, PARTY_TRIP, PLAYERS_NEARBY } from '../../src/hub/config';
import { defaultControlPrefs } from '../../src/input/controlPrefs';
import type { Input } from '../../src/input/Input';
import type { MenuNav, Screen } from '../../src/ui/MenuNav';
import { Menus, hubChipText, type HubChip, type MenuActions } from '../../src/ui/menus';
import { DEFAULT_SETTINGS, type Settings } from '../../src/ui/settings';

/**
 * The title while a hub visit signs in (QA OW-ON-012): on a `#t=` visit the title offered Play for as
 * long as the hub module took to load, and a new game begun then replaced the account's cloud save
 * without the Replace question. The pause menu says a refused cloud save (QA OW-025).
 */

interface FakeEl {
  tag: string;
  className: string;
  textContent: string;
  id: string;
  type: string;
  disabled: boolean;
  dataset: Record<string, string>;
  children: FakeEl[];
  click(): void;
}

function fakeEl(tag: string): FakeEl {
  const clicks: Array<() => void> = [];
  const e = {
    tag, className: '', textContent: '', id: '', type: '', disabled: false, dataset: {} as Record<string, string>, children: [] as FakeEl[],
    style: { setProperty() {} },
    append: (...kids: FakeEl[]) => void e.children.push(...kids),
    appendChild: (kid: FakeEl) => void e.children.push(kid),
    replaceChildren: (...kids: FakeEl[]) => void (e.children = [...kids]),
    addEventListener: (type: string, fn: () => void) => void (type === 'click' && clicks.push(fn)),
    setAttribute() {},
    getBoundingClientRect: () => ({ left: 0, right: 0 }),
    focus() {},
    click: () => clicks.forEach((fn) => fn()),
  };
  return e;
}

const all = (e: FakeEl): FakeEl[] => [e, ...e.children.flatMap(all)];
const buttons = (s: Screen) => all(s.el as unknown as FakeEl).filter((e) => e.tag === 'button');
const labels = (s: Screen) => buttons(s).map((b) => b.textContent);
const press = (s: Screen, label: string) => buttons(s).find((b) => b.textContent === label)!.click();
const texts = (s: Screen) => all(s.el as unknown as FakeEl).map((e) => e.textContent).join(' | ');

function makeMenus(owner: () => 'device' | 'pending' | 'account') {
  const stack: Screen[] = [];
  const nav = {
    get top() {
      return stack.at(-1) ?? null;
    },
    reset: (s: Screen | null) => {
      stack.length = 0;
      if (s) stack.push(s);
      s?.render?.();
    },
    push: (s: Screen) => {
      stack.push(s);
      s.render?.();
    },
    pop: () => void stack.pop(),
    refresh: () => stack.at(-1)?.render?.(),
    has: (s: Screen) => stack.includes(s),
    focused: (): unknown => undefined,
    focusWhere() {},
    move() {},
  };
  const actions = {
    play: vi.fn(), continueGame: vi.fn(), resume() {}, journalAvailable: () => false, journal() {}, tracked: () => null,
    quitToTitle() {}, returnToHub() {}, settingsChanged() {}, controlsChanged() {}, saveOwner: owner,
  } satisfies MenuActions;
  const input = { onKeyDown() {}, pad: { style: 'xbox' } } as unknown as Input;
  const menus = new Menus(fakeEl('div') as unknown as HTMLElement, nav as unknown as MenuNav, input, actions, {} as Settings, defaultControlPrefs());
  return { menus, nav, actions };
}

describe('the title during a hub sign-in (QA OW-ON-012)', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());

  it('a held visit offers no Play on the first title render, before the hub chip has heard of it', () => {
    let owner: 'device' | 'pending' | 'account' = 'pending';
    const { menus, nav } = makeMenus(() => owner);
    // App's first frame: the slot holds for the visit; nothing has told the chip yet.
    nav.reset(menus.title);
    expect(labels(menus.title)).not.toContain('Play');
    expect(labels(menus.title)).not.toContain('New game');
    expect(texts(menus.title)).toContain('Loading your hub save');
    // The visit settled on this browser's save: Play is back.
    owner = 'device';
    nav.refresh();
    expect(labels(menus.title)).toContain('Play');
  });

  it('a class screen opened just before the hold cannot begin a new game over the account save', () => {
    let owner: 'device' | 'pending' | 'account' = 'device';
    const { menus, nav, actions } = makeMenus(() => owner);
    nav.reset(menus.title);
    press(menus.title, 'Play');
    expect(nav.top).toBe(menus.classes);
    owner = 'pending';
    press(menus.classes, 'Begin adventure');
    expect(actions.play).not.toHaveBeenCalled();
    expect(nav.top).toBe(menus.title);
  });

  it('offers a phone the game like any other screen: it has touch controls', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse') }));
    const { menus, nav } = makeMenus(() => 'device');
    nav.reset(menus.title);
    expect(labels(menus.title)[0]).toBe('Play');
    expect(texts(menus.title)).not.toMatch(/touch|gamepad/i);
  });

  it('the chip reads "Signing in" while the slot is held', () => {
    const chip: HubChip = { status: 'connecting', label: '', error: '', owner: 'pending', sync: 'local' };
    expect(hubChipText(chip)).toBe('Signing in to the hub…');
    expect(hubChipText({ ...chip, status: 'error', error: 'session_closed', owner: 'account', sync: 'error' })).toMatch(/^Hub: visit ended/);
  });
});

describe('the Hub items button', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());
  const chip: HubChip = { status: 'connected', label: 'sprout', error: '', owner: 'account', sync: 'synced' };

  it('is on the title and in the pause menu while the hub has items, and not without them', () => {
    const { menus, nav, actions } = makeMenus(() => 'account');
    const hubItems = vi.fn();
    Object.assign(actions, { hubItems });
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    for (const screen of [menus.title, menus.pause]) {
      nav.reset(screen);
      menus.setHub(chip);
      expect(labels(screen)).not.toContain(HUB_ITEMS_NAME);
      menus.setHub({ ...chip, items: true });
      expect(labels(screen)).toContain(HUB_ITEMS_NAME);
      now.mockReturnValue(performance.now() + 1000);
      press(screen, HUB_ITEMS_NAME);
    }
    expect(hubItems).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it('has "Players nearby" beside it in the pause menu alone, while the hub shows the others', () => {
    const { menus, nav, actions } = makeMenus(() => 'account');
    const playersNearby = vi.fn();
    Object.assign(actions, { playersNearby });
    const now = vi.spyOn(performance, 'now').mockReturnValue(5000);
    nav.reset(menus.title);
    menus.setHub({ ...chip, nearby: true });
    expect(labels(menus.title)).not.toContain(PLAYERS_NEARBY);
    menus.setHub(chip);
    nav.reset(menus.pause);
    let index = labels(menus.pause).indexOf('Quit to title');
    Object.assign(nav, { focused: () => buttons(menus.pause)[index], focusWhere: (is: (e: FakeEl) => boolean) => void (index = buttons(menus.pause).findIndex(is)) });
    expect(labels(menus.pause)).not.toContain(PLAYERS_NEARBY);
    menus.setHub({ ...chip, nearby: true });
    expect(labels(menus.pause).slice(0, 3)).toEqual(['Resume', 'Settings', PLAYERS_NEARBY]);
    // It has come in under a finger, and the focus stayed on what it was on.
    expect(labels(menus.pause)[index]).toBe('Quit to title');
    press(menus.pause, PLAYERS_NEARBY);
    expect(playersNearby).not.toHaveBeenCalled();
    now.mockReturnValue(6000);
    press(menus.pause, PLAYERS_NEARBY);
    expect(playersNearby).toHaveBeenCalledOnce();
    menus.setHub(chip);
    expect(labels(menus.pause)).not.toContain(PLAYERS_NEARBY);
    now.mockRestore();
  });

  it('has "Party trip" on both while the party goes elsewhere, and nothing it moves is pressed by mistake', () => {
    const { menus, nav, actions } = makeMenus(() => 'account');
    const partyTrip = vi.fn(), quitToTitle = vi.fn(), returnToHub = vi.fn(), journal = vi.fn();
    Object.assign(actions, { partyTrip, quitToTitle, returnToHub, journal, journalAvailable: () => true });
    const now = vi.spyOn(performance, 'now').mockReturnValue(5000);
    nav.reset(menus.title);
    menus.setHub({ ...chip, trip: true });
    expect(labels(menus.title)).toContain(PARTY_TRIP);
    press(menus.title, 'Return to Hub');
    expect(returnToHub).not.toHaveBeenCalled();
    // What stands above it has not moved, and hears every press.
    press(menus.title, 'Settings');
    expect(nav.top).toBe(menus.settings);
    nav.reset(menus.title);
    menus.setHub(chip);
    expect(labels(menus.title)).not.toContain(PARTY_TRIP);
    now.mockReturnValue(6000);
    nav.reset(menus.pause);
    menus.setHub({ ...chip, trip: true });
    expect(labels(menus.pause).slice(0, 4)).toEqual(['Resume', 'Journal', 'Settings', PARTY_TRIP]);
    press(menus.pause, 'Journal');
    expect(journal).toHaveBeenCalledOnce();
    press(menus.pause, 'Settings');
    expect(nav.top).toBe(menus.settings);
    nav.reset(menus.pause);
    // It came, and it goes: either moves the buttons under it.
    for (const came of [true, false]) {
      press(menus.pause, 'Quit to title');
      if (came) press(menus.pause, PARTY_TRIP);
      expect([quitToTitle.mock.calls.length, partyTrip.mock.calls.length]).toEqual([0, 0]);
      now.mockReturnValue(7000);
      if (came) menus.setHub(chip);
    }
    now.mockReturnValue(8000);
    menus.setHub({ ...chip, trip: true });
    now.mockReturnValue(9000);
    press(menus.pause, PARTY_TRIP);
    press(menus.pause, 'Quit to title');
    expect([quitToTitle.mock.calls.length, partyTrip.mock.calls.length]).toEqual([1, 1]);
    now.mockRestore();
  });

  it('a tap on Play as it or Sign in comes in under the finger opens neither', () => {
    const { menus, nav, actions } = makeMenus(() => 'device');
    const hubItems = vi.fn(), signIn = vi.fn();
    Object.assign(actions, { hubItems, signIn });
    const now = vi.spyOn(performance, 'now').mockReturnValue(5000);
    nav.reset(menus.title);
    menus.setHub({ ...chip, signIn: 'Sign in' });
    now.mockReturnValue(5200);
    press(menus.title, 'Sign in');
    now.mockReturnValue(6000);
    // The items' own code comes later, and moves them once more.
    menus.setHub({ ...chip, signIn: 'Sign in', items: true });
    now.mockReturnValue(6200);
    press(menus.title, HUB_ITEMS_NAME);
    press(menus.title, 'Sign in');
    expect([hubItems.mock.calls.length, signIn.mock.calls.length]).toEqual([0, 0]);
    // Other news of the hub starts no new wait.
    menus.setHub({ ...chip, signIn: 'Sign in', items: true, sync: 'syncing' });
    now.mockReturnValue(6401);
    press(menus.title, HUB_ITEMS_NAME);
    press(menus.title, 'Sign in');
    expect([hubItems.mock.calls.length, signIn.mock.calls.length]).toEqual([1, 1]);
    now.mockRestore();
  });

  it('the wait counts from when they are drawn: a finger on the menu puts that off, and so does a visit that settles', () => {
    let owner: 'pending' | 'device' = 'device';
    const { menus, nav, actions } = makeMenus(() => owner);
    const signIn = vi.fn();
    Object.assign(actions, { signIn });
    const now = vi.spyOn(performance, 'now').mockReturnValue(5000);
    nav.reset(menus.title);
    const draw = nav.refresh;
    nav.refresh = () => {};
    menus.setHub({ ...chip, owner, signIn: 'Sign in' });
    now.mockReturnValue(9000);
    draw();
    nav.refresh = draw;
    now.mockReturnValue(9200);
    press(menus.title, 'Sign in');
    expect(signIn).not.toHaveBeenCalled();
    now.mockReturnValue(9400);
    press(menus.title, 'Sign in');
    expect(signIn).toHaveBeenCalledTimes(1);
    // Known while the visit still settles, and drawn as it has.
    owner = 'pending';
    menus.setHub({ ...chip, owner, signIn: 'Sign in' });
    expect(labels(menus.title)).not.toContain('Sign in');
    now.mockReturnValue(20_000);
    owner = 'device';
    menus.setHub({ ...chip, owner, signIn: 'Sign in' });
    now.mockReturnValue(20_200);
    press(menus.title, 'Sign in');
    expect(signIn).toHaveBeenCalledTimes(1);
    now.mockReturnValue(20_400);
    press(menus.title, 'Sign in');
    expect(signIn).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it('comes in without moving the focus from the button it is on', () => {
    const { menus, nav } = makeMenus(() => 'account');
    menus.setHub(chip);
    nav.reset(menus.title);
    let index = labels(menus.title).indexOf('Return to Hub');
    Object.assign(nav, {
      focused: () => buttons(menus.title)[index],
      focusWhere: (is: (e: FakeEl) => boolean) => void (index = buttons(menus.title).findIndex(is)),
    });
    menus.setHub({ ...chip, items: true });
    expect(labels(menus.title)[index]).toBe('Return to Hub');
  });
});

describe('the pause menu and a refused cloud save (QA OW-025)', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());

  it('says the refusal and its reason while it lasts', () => {
    const { menus, nav } = makeMenus(() => 'account');
    nav.reset(menus.pause);
    expect(texts(menus.pause)).not.toMatch(/refused/);
    menus.setHub({ status: 'connected', label: 'ken', error: '', owner: 'account', sync: 'error', refusal: 'save_too_large' });
    expect(texts(menus.pause)).toMatch(/hub save was refused \(save too large\)\. Progress is kept on this browser/);
    menus.setHub({ status: 'connected', label: 'ken', error: '', owner: 'account', sync: 'synced', refusal: null });
    expect(texts(menus.pause)).not.toMatch(/refused/);
  });
});

describe('what leaving costs, and where the save lives', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());

  it('the pause menu warns before a dungeon run is left, and only then (QA APP-18)', () => {
    const { menus, nav, actions } = makeMenus(() => 'device');
    nav.reset(menus.pause);
    expect(texts(menus.pause)).not.toMatch(/dungeon run/);
    (actions as MenuActions).leaveWarning = () => 'Leaving now ends this dungeon run.';
    nav.reset(menus.pause);
    expect(texts(menus.pause)).toMatch(/ends this dungeon run/);
    expect(labels(menus.pause)).toContain('Quit to title');
  });

  it('blocked storage is said instead of "saves on this browser" (QA APP-11)', () => {
    const chip: HubChip = { status: 'offline', label: '', error: '', owner: 'device', sync: 'local' };
    expect(hubChipText(chip)).toMatch(/saves on this browser/);
    expect(hubChipText({ ...chip, blocked: true })).toMatch(/can't save/);
    // An account's save has the cloud.
    expect(hubChipText({ ...chip, status: 'connected', label: 'ken', owner: 'account', sync: 'synced', blocked: true })).toMatch(/save in the cloud/);
  });
});

describe('one login: signing in from the menus, and the end of a session', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());
  const chip: HubChip = { status: 'offline', label: '', error: '', owner: 'device', sync: 'local' };
  const ENDED = 'Your hub session has ended. Sign in again to keep earning rewards.';

  it('the title and the pause menu have the button beside Return to Hub, under the words the hub visit gives', () => {
    const { menus, nav, actions } = makeMenus(() => 'device');
    const signIn = vi.fn();
    (actions as MenuActions).signIn = signIn;
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    for (const s of [menus.title, menus.pause]) {
      nav.reset(s);
      menus.setHub(chip);
      const before = labels(s);
      expect(before).not.toContain('Sign in');
      menus.setHub({ ...chip, signIn: 'Sign in' });
      expect(labels(s)).toEqual(before.flatMap((l) => (l === 'Return to Hub' ? ['Sign in', l] : [l])));
      now.mockReturnValue(performance.now() + 1000);
      press(s, 'Sign in');
      menus.setHub({ ...chip, status: 'guest', label: 'Guest', owner: 'account', signIn: 'Create account' });
      expect(labels(s)).toContain('Create account');
    }
    expect(signIn).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it('comes in without moving the focus from the button it is on', () => {
    const { menus, nav } = makeMenus(() => 'device');
    menus.setHub(chip);
    nav.reset(menus.title);
    let index = labels(menus.title).indexOf('Return to Hub');
    Object.assign(nav, {
      focused: () => buttons(menus.title)[index],
      focusWhere: (is: (e: FakeEl) => boolean) => void (index = buttons(menus.title).findIndex(is)),
    });
    menus.setHub({ ...chip, signIn: 'Sign in' });
    expect(labels(menus.title)[index]).toBe('Return to Hub');
  });

  it('a visit that settles with it leaves the focus on Continue, not on New game', () => {
    let owner: 'pending' | 'device' = 'pending';
    const { menus, nav } = makeMenus(() => owner);
    menus.setHub({ ...chip, status: 'connecting', owner });
    nav.reset(menus.title);
    let index = 0;
    Object.assign(nav, {
      focused: () => buttons(menus.title)[index],
      focusWhere: (is: (e: FakeEl) => boolean) => void (index = buttons(menus.title).findIndex(is)),
    });
    owner = 'device';
    menus.setHub({ ...chip, owner, signIn: 'Sign in' });
    menus.setSave(true);
    expect(labels(menus.title)[index]).toBe('Continue');
  });

  it('not while a visit is still signing in', () => {
    const { menus, nav } = makeMenus(() => 'pending');
    nav.reset(menus.title);
    menus.setHub({ ...chip, status: 'connecting', owner: 'pending', signIn: 'Sign in' });
    expect(labels(menus.title)).not.toContain('Sign in');
  });

  it('an ended session is said in the hub’s words, once, and not as a refused save too', () => {
    const { menus, nav } = makeMenus(() => 'account');
    const over: HubChip = { ...chip, status: 'error', error: 'session_closed', owner: 'account', sync: 'error', refusal: 'session_closed', ended: ENDED };
    for (const s of [menus.title, menus.pause]) {
      nav.reset(s);
      menus.setHub(over);
      expect(texts(s).split(ENDED)).toHaveLength(2);
      expect(texts(s)).not.toMatch(/Your hub save/);
    }
    // Not in the moment before the SDK has said it either. Another refusal is still said beside it.
    menus.setHub({ ...over, ended: '' });
    expect(texts(menus.pause)).not.toMatch(/Your hub save/);
    menus.setHub({ ...over, refusal: 'save_too_large' });
    expect(texts(menus.pause)).toMatch(/save too large/);
  });

  it('a refused save is not “kept on this browser” where nothing is stored', () => {
    const { menus, nav } = makeMenus(() => 'account');
    const refused: HubChip = { ...chip, status: 'connected', label: 'sprout', owner: 'account', sync: 'error', refusal: 'save_too_large' };
    nav.reset(menus.pause);
    menus.setHub(refused);
    expect(texts(menus.pause)).toMatch(/kept on this browser/);
    expect(hubChipText(refused)).toMatch(/kept on this browser/);
    menus.setHub({ ...refused, blocked: true });
    expect(texts(menus.pause)).toMatch(/save too large.*full or blocked/);
    expect(texts(menus.pause) + hubChipText({ ...refused, blocked: true })).not.toMatch(/kept on this browser/);
  });

  it('the title tells the news about the account, with what it says about the save', () => {
    const { menus, nav } = makeMenus(() => 'account');
    nav.reset(menus.title);
    menus.setSave(true, 'Loaded the previous save.');
    menus.setHub({ ...chip, owner: 'account', news: 'You earned Scrapjaw.' });
    expect(texts(menus.title)).toContain('Loaded the previous save. You earned Scrapjaw.');
  });
});

describe('the setting Other players', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());

  it('is in the settings only where there are others, and a press or a push goes through its three choices', () => {
    const { menus, nav, actions } = makeMenus(() => 'account');
    const settingsChanged = vi.fn();
    let here = false;
    Object.assign(actions, { settingsChanged, seesOthers: () => here });
    // `makeMenus` gives the menus no settings to show.
    Object.assign(menus, { settingsValue: { ...DEFAULT_SETTINGS } });
    menus.openSettings();
    expect(labels(menus.settings)).not.toContain('Online');
    here = true;
    nav.refresh();
    press(menus.settings, 'Online');
    const row = () => buttons(menus.settings).find((b) => b.dataset.setting === 'others')!;
    expect(texts(menus.settings)).toMatch(/Other players \| Everyone.*only they see you/);
    row().click();
    menus.settings.onAdjust!(row() as unknown as HTMLElement, 1);
    expect(settingsChanged.mock.calls.map(([s]) => (s as Settings).others)).toEqual(['friends', 'off']);
    // The session ends with the screen open: back to the first group.
    here = false;
    nav.refresh();
    expect([row(), labels(menus.settings).includes('Online')]).toEqual([undefined, false]);
  });
});
