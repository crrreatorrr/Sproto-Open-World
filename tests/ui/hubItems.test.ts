import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_ITEMS_NAME } from '../../src/hub/config';
import { HubItems } from '../../src/hub/items';
import type { Input } from '../../src/input/Input';
import { HubItemsScreen } from '../../src/ui/hubItems';
import { MenuNav, type Screen } from '../../src/ui/MenuNav';
import { ItemsHub, settle } from '../hub/itemsHub';

/** The Hub items screen (src/ui/hubItems.ts) in the real menu navigation, by keys and pad alone. */

interface El {
  tag: string; id: string; className: string; type: string; textContent: string; tagName: string; isConnected: boolean;
  dataset: Record<string, string>; attrs: Record<string, string>; children: El[]; parentElement: El | null; scrollTop: number; click(): void;
}
function el(tag: string): El {
  const clicks: (() => void)[] = [];
  const adopt = (c: El[]) => c.map((child) => ((child.parentElement = e as unknown as El), child));
  const e = {
    tag, id: '', className: '', type: '', tagName: tag.toUpperCase(), isConnected: true, dataset: {}, attrs: {}, children: [] as El[], own: '', onfocus: null as (() => void) | null, scrollTop: 0, parentElement: null,
    get textContent(): string { return e.own + e.children.map((c) => c.textContent).join(' '); },
    set textContent(text: string) { e.own = text; },
    append: (...c: El[]) => void e.children.push(...adopt(c)),
    replaceChildren: (...c: El[]) => void (e.children = adopt(c)),
    setAttribute: (name: string, value: string) => void ((e.attrs as Record<string, string>)[name] = value),
    addEventListener: (type: string, fn: () => void) => void (type === 'click' && clicks.push(fn)),
    classList: { add() {}, remove() {} },
    querySelectorAll: (q: string) => (q.startsWith('[data-nav]') ? all(e as unknown as El).filter((x) => 'nav' in x.dataset) : []),
    focus: () => e.onfocus?.(),
    scrollIntoView() {},
    click: () => clicks.forEach((fn) => fn()),
  };
  return e as unknown as El;
}
const all = (e: El): El[] => [e, ...e.children.flatMap(all)];

const OWNED = ['hpos_speed_trail', 'pet_kennel_pup', 'fighter_duelist_title'];
let now = 0;

function open(hub: ItemsHub, init: object | null = hub.init(), name = 'sprout') {
  const nav = new MenuNav({ pad: { device: 'gamepad' } } as unknown as Input);
  const host = el('div'), items = new HubItems(hub, init);
  const below: Screen = { el: el('section') as unknown as HTMLElement };
  nav.push(below);
  /** The title's sign-in button, and the game's way out behind it. */
  const door = { label: 'Sign in', signIn: vi.fn() };
  const list = new HubItemsScreen(host as unknown as HTMLElement, nav, items, { name: () => name, signInLabel: () => door.label, signIn: door.signIn });
  list.open();
  const screen = list.screen.el as unknown as El;
  const row = (id: string) => all(screen).find((e) => e.dataset.row === id);
  /** The button in focus, by what it stands for. */
  const on = () => nav.focused()?.dataset.row;
  const to = (id: string) => {
    for (let i = 0; i < 20 && on() !== id; i++) nav.dir('down');
    expect(on()).toBe(id);
  };
  const press = async (id: string) => {
    to(id);
    now += 1000;
    nav.confirm();
    await settle();
  };
  return { nav, items, list, door, screen, row, on, to, press, below, text: () => screen.textContent };
}

beforeEach(() => {
  now = 0;
  vi.stubGlobal('document', { createElement: el });
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('performance', { now: () => now });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe('the Hub items screen', () => {
  it('says that it is loading, then has every item with what it does and how to get it', async () => {
    const s = open(new ItemsHub(...OWNED));
    expect(s.text()).toContain('Loading your items');
    expect(s.on()).toBe('back');
    await settle();
    expect(s.screen.children[0].textContent).toBe(HUB_ITEMS_NAME);
    expect(s.row('hpos_speed_trail')!.textContent).toBe('Speed Trail Owned A speed trail when you run.');
    expect(s.row('duel_warlock_robe')!.textContent).toBe('Warlock Robe Locked Wear the robe. Clear the Boss Gauntlet in Sproto Duel.');
    expect(s.row('fighter_duelist_title')!.textContent).toContain('Titles are chosen in the plaza.');
    expect(s.on()).toBe('hpos_speed_trail');
  });

  it("has the player's name with the title worn in the plaza", async () => {
    const hub = new ItemsHub(...OWNED);
    hub.plaza = { title: 'fighter_duelist_title' };
    const s = open(hub);
    await settle();
    expect(all(s.screen).find((e) => e.className === 'hub-who')!.textContent).toBe('sprout, Duelist');
  });

  it('puts a thing on and takes it off with a pad alone, and the focus stays on it', async () => {
    const hub = new ItemsHub(...OWNED), s = open(hub);
    await settle();
    await s.press('pet_kennel_pup');
    expect(hub.row).toEqual({ pet: 'pet_kennel_pup' });
    expect(s.row('pet_kennel_pup')!.textContent).toContain('Worn');
    expect(s.on()).toBe('pet_kennel_pup');
    await s.press('pet_kennel_pup');
    expect(hub.row).toEqual({ pet: null });
    expect(s.row('pet_kennel_pup')!.textContent).toContain('Owned');
    await s.press('back');
    expect(s.nav.top).toBe(s.below);
  });

  it('a thing one does not have, a title and the own reward are explained, and nothing is sent', async () => {
    const hub = new ItemsHub(...OWNED, 'pet_scrapjaw'), s = open(hub);
    await settle();
    await s.press('duel_warlock_robe');
    expect(s.row('duel_warlock_robe')!.textContent).toContain('You do not have this one yet.');
    await s.press('fighter_duelist_title');
    expect(s.row('fighter_duelist_title')!.textContent).toContain('Choose your title in the plaza.');
    await s.press('pet_scrapjaw');
    expect(s.row('pet_scrapjaw')!.textContent).toContain('This one is worn in the other games.');
    expect(hub.calls).toEqual(['getInventory']);
  });

  it('a list that did not load says so and offers another try: it is not shown as an empty one', async () => {
    const hub = new ItemsHub(...OWNED);
    hub.trouble.getInventory.push('offline');
    const s = open(hub);
    await settle();
    expect(s.text()).toContain('Your items could not be loaded. Nothing is lost.');
    expect(s.text()).not.toContain('No items');
    await s.press('again');
    expect(s.row('hpos_speed_trail')).toBeDefined();
    expect(s.row('again')).toBeUndefined();
    // Later on: the list from before, and that it is one.
    hub.trouble.getInventory.push('offline');
    void s.items.load();
    await settle();
    expect(s.text()).toContain('This is your list from before.');
    expect(s.row('hpos_speed_trail')).toBeDefined();
    expect(s.row('again')).toBeDefined();
  });

  it('a visit that ends while it is open is told at once, and offers no button that does nothing', async () => {
    const hub = new ItemsHub(...OWNED), s = open(hub);
    hub.onSessionState((state) => state.status === 'ended' && s.items.end());
    await settle();
    s.to('pet_kennel_pup');
    hub.close();
    expect(s.text()).toContain('Your visit from the hub is over. Sign in again to change your items.');
    expect([s.on(), s.row('hpos_speed_trail') !== undefined]).toEqual(['pet_kennel_pup', true]);
    // Over before the list came: there is no list, and asking again is no use.
    const late = new ItemsHub(...OWNED);
    late.trouble.getInventory.push({ code: 'session_closed' });
    const t = open(late);
    await settle();
    expect(t.text()).toContain('Your visit from the hub is over.');
    expect([t.row('again'), t.on()]).toEqual([undefined, 'back']);
  });

  it('where it says to sign in, it has the title’s button for it, over the game’s one way out', async () => {
    // Nobody is signed in.
    const s = open(new ItemsHub(), null, '');
    expect([s.row('sign-in')!.textContent, s.on()]).toEqual(['Sign in', 'sign-in']);
    // The second press on the title's button does not leave the page.
    now += 100;
    s.nav.confirm();
    expect(s.door.signIn).not.toHaveBeenCalled();
    await s.press('sign-in');
    expect(s.door.signIn).toHaveBeenCalledTimes(1);
    // The visit ends while the list is up: the button comes in over it, and the focus stays on the row.
    const hub = new ItemsHub(...OWNED), t = open(hub);
    hub.onSessionState((state) => state.status === 'ended' && t.items.end());
    await settle();
    expect(t.row('sign-in')).toBeUndefined();
    hub.close();
    expect([t.row('sign-in')!.textContent, t.on()]).toEqual(['Sign in', 'hpos_speed_trail']);
    await t.press('sign-in');
    expect([t.door.signIn.mock.calls.length, t.nav.top]).toEqual([1, t.list.screen]);
  });

  it('has no Sign in while the list can be used, nor when the title has none', async () => {
    // A guest: Create account is on the title and in the pause menu.
    const s = open(new ItemsHub(...OWNED), undefined, 'Guest');
    s.door.label = 'Create account';
    await settle();
    s.list.redraw();
    expect(s.row('sign-in')).toBeUndefined();
    // The hub refused a call before the SDK knew that the visit is over: the button comes with its word.
    s.door.label = '';
    s.items.end();
    expect([s.text().includes('Sign in again'), s.row('sign-in')]).toEqual([true, undefined]);
    s.door.label = 'Sign in';
    s.list.redraw();
    expect(s.row('sign-in')).toBeDefined();
  });

  it('back up on the first row with a pad, the heading above it is in view again', async () => {
    const s = open(new ItemsHub(...OWNED));
    await settle();
    s.to('pet_kennel_pup');
    s.screen.scrollTop = 200;
    s.nav.dir('down');
    s.nav.dir('up');
    expect([s.on(), s.screen.scrollTop]).toEqual(['pet_kennel_pup', 200]);
    s.nav.dir('up');
    expect([s.on(), s.screen.scrollTop]).toEqual(['hpos_speed_trail', 0]);
  });

  it('the focus stays on Back when Try again comes in above it', async () => {
    const hub = new ItemsHub(...OWNED), s = open(hub);
    await settle();
    s.to('back');
    hub.trouble.getInventory.push('offline');
    void s.items.load();
    await settle();
    expect(s.row('again')).toBeDefined();
    expect(s.on()).toBe('back');
  });

  it.each([
    [{ code: 'stale_seq' }, 'changed somewhere else'], [{ code: 'session_closed' }, 'Sign in again'], [{ code: 'rate_limited' }, 'too fast'],
    [{ code: 'bad_slot' }, 'cannot be worn here'], ['offline', 'may or may not be saved'],
    [{ code: 'maintenance' }, 'Not changed. The hub is being worked on. Try again later.'], [{ code: 'unsupported' }, 'Not changed. The hub does not take this change'],
  ] as const)('a change that was not saved (%o) says why, in its own row', async (trouble, words) => {
    const hub = new ItemsHub(...OWNED), s = open(hub);
    await settle();
    hub.trouble.equipItem.push(trouble);
    await s.press('hpos_speed_trail');
    expect(s.row('hpos_speed_trail')!.textContent).toContain(words);
    expect(s.row('hpos_speed_trail')!.textContent).toContain('Owned');
  });

  it('a press meant for Back as the list came up puts nothing on', async () => {
    const hub = new ItemsHub(...OWNED), s = open(hub);
    await settle();
    now += 100;
    s.nav.confirm();
    await settle();
    expect(hub.calls).toEqual(['getInventory']);
  });

  it('without a visit it asks to sign in, and asks the hub nothing', async () => {
    const hub = new ItemsHub(), s = open(hub, null, '');
    await settle();
    expect(s.text()).toContain('Sign in to see your items.');
    expect(s.nav.items().map((item) => item.dataset.row)).toEqual(['sign-in', 'back']);
    expect(hub.calls).toEqual([]);
  });

  it('an answer that comes after the screen was left draws nothing over what is up now', async () => {
    const s = open(new ItemsHub(...OWNED));
    s.nav.pop();
    const drawn = vi.spyOn(s.nav, 'refresh');
    await settle();
    expect(s.items.status).toBe('ready');
    expect(drawn).not.toHaveBeenCalled();
    expect(s.nav.top).toBe(s.below);
  });
});
