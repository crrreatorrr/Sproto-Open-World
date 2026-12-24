import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUN_KEYS, KEYS } from '../../src/input/bindings';
import { MUTE_KEY, RESERVED_KEYS, bindKey, defaultControlPrefs, muteKeyPressed, reservedReason } from '../../src/input/controlPrefs';
import type { GodKey } from '../../src/input/godChord';
import type { Input } from '../../src/input/Input';
import type { MenuNav, Screen } from '../../src/ui/MenuNav';
import { Menus, type MenuActions } from '../../src/ui/menus';
import { menuStepSound } from '../../src/ui/rpgMenus';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings, type Settings } from '../../src/ui/settings';

/**
 * The audio's settings and UI hooks: M mutes (the pad's way is Settings → Audio → Mute), and the
 * Brick Phone's keys and ring and the Map tab's pins have their own menu sounds.
 */

const key = (code: string, over: Partial<GodKey> = {}): GodKey => ({ code, ...over });

describe('the mute key', () => {
  it('is M, on no default binding, and reserved so no rebind can take it', () => {
    expect(MUTE_KEY).toBe('KeyM');
    for (const codes of [...Object.values(KEYS), ...Object.values(GUN_KEYS)]) expect(codes).not.toContain('KeyM');
    expect(RESERVED_KEYS.has('KeyM')).toBe(true);
    expect(reservedReason('KeyM')).toBe('M mutes the sound');
    expect(bindKey(defaultControlPrefs(), 'jump', 1, 'KeyM').ok).toBe(false);
  });

  it('fires on M alone, and not on a repeat, a modifier, a typing field or a rebind capture', () => {
    expect(muteKeyPressed(key('KeyM'))).toBe(true);
    expect(muteKeyPressed(key('KeyN'))).toBe(false);
    expect(muteKeyPressed(key('KeyM', { repeat: true }))).toBe(false);
    for (const m of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const) expect(muteKeyPressed(key('KeyM', { [m]: true }))).toBe(false);
    expect(muteKeyPressed(key('KeyM', { target: { tagName: 'input' } }))).toBe(false);
    expect(muteKeyPressed(key('KeyM', { target: { tagName: 'TEXTAREA' } }))).toBe(false);
    expect(muteKeyPressed(key('KeyM'), true)).toBe(false);
  });
});

interface FakeEl {
  tag: string;
  textContent: string;
  dataset: Record<string, string>;
  children: FakeEl[];
}

function fakeEl(tag: string): FakeEl {
  const e = {
    tag, className: '', textContent: '', id: '', type: '', disabled: false, dataset: {} as Record<string, string>, children: [] as FakeEl[],
    style: { setProperty() {} },
    append: (...kids: FakeEl[]) => void e.children.push(...kids),
    appendChild: (kid: FakeEl) => void e.children.push(kid),
    replaceChildren: (...kids: FakeEl[]) => void (e.children = [...kids]),
    addEventListener() {},
    setAttribute() {},
    focus() {},
    click() {},
  };
  return e;
}

const all = (e: FakeEl): FakeEl[] => [e, ...e.children.flatMap(all)];

describe('M through the menus', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: fakeEl });
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    store.clear();
  });

  function makeMenus(settings: Settings) {
    const stack: Screen[] = [];
    const nav = {
      get top() {
        return stack.at(-1) ?? null;
      },
      push: (s: Screen) => {
        stack.push(s);
        s.render?.();
      },
      pop: () => void stack.pop(),
      refresh: vi.fn(() => stack.at(-1)?.render?.()),
      has: (s: Screen) => stack.includes(s),
      focusWhere() {},
    };
    const applied: Settings[] = [];
    const closed = vi.fn();
    const actions = {
      play() {}, continueGame() {}, resume() {}, journalAvailable: () => false, journal() {}, tracked: () => null,
      quitToTitle() {}, returnToHub() {}, controlsChanged() {}, saveOwner: () => 'device' as const,
      // As App does: apply, then save.
      settingsChanged: (s: Settings) => {
        applied.push(s);
        saveSettings(s);
      },
      settingsClosed: closed,
    } satisfies MenuActions;
    const input = { onKeyDown() {}, pad: { style: 'xbox' } } as unknown as Input;
    const menus = new Menus(fakeEl('div') as unknown as HTMLElement, nav as unknown as MenuNav, input, actions, settings, defaultControlPrefs());
    return { menus, nav, applied, closed };
  }

  it('toggles muted, applies and saves it, leaves the volumes alone, and reloads muted', () => {
    const { menus, applied } = makeMenus({ ...DEFAULT_SETTINGS, masterVolume: 0.6 });
    expect(menus.toggleMute()).toBe(true);
    expect(applied.at(-1)).toMatchObject({ muted: true, masterVolume: 0.6 });
    expect(JSON.parse(store.get(SETTINGS_KEY)!).muted).toBe(true);
    expect(loadSettings()).toMatchObject({ muted: true, masterVolume: 0.6 });
    expect(menus.toggleMute()).toBe(false);
    expect(loadSettings().muted).toBe(false);
  });

  it('a later settings change keeps the mute M set (one settings value, not two)', () => {
    const { menus, nav, applied } = makeMenus({ ...DEFAULT_SETTINGS });
    menus.toggleMute();
    // The pad steps Master volume on the settings screen after M muted.
    nav.push(menus.settings);
    const onAdjust = menus.settings.onAdjust!;
    onAdjust({ dataset: { setting: 'masterVolume' } } as unknown as HTMLElement, -1);
    expect(applied.at(-1)).toMatchObject({ muted: true, masterVolume: 0.9 });
  });

  it('steps through Low between Automatic and High, and says when the choice is final', () => {
    const { menus, nav, applied, closed } = makeMenus({ ...DEFAULT_SETTINGS });
    nav.push(menus.settings);
    const quality = { dataset: { setting: 'quality' } } as unknown as HTMLElement;
    for (let i = 0; i < 3; i++) menus.settings.onAdjust!(quality, 1);
    expect(applied.map((s) => s.quality)).toEqual(['low', 'medium', 'high']);
    // App waits for this before it loads small textures for Low (render/quality.ts `smallTextures`).
    expect(closed).not.toHaveBeenCalled();
    menus.settings.onClose!();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('the settings screen, when open, shows the new value at once', () => {
    const { menus, nav } = makeMenus({ ...DEFAULT_SETTINGS });
    nav.push(menus.settings);
    const muteValue = () => all(menus.settings.el as unknown as FakeEl).find((e) => e.dataset.setting === 'muted')!.children.map((c) => c.textContent);
    expect(muteValue()).toEqual(['Mute', 'Off']);
    menus.toggleMute();
    expect(nav.refresh).toHaveBeenCalled();
    expect(muteValue()).toEqual(['Mute', 'On']);
    // The pad's way: A or left / right on the Mute row.
    menus.settings.onAdjust!({ dataset: { setting: 'muted' } } as unknown as HTMLElement, 1);
    expect(loadSettings().muted).toBe(false);
  });

  it('closed settings are not re-rendered by M', () => {
    const { menus, nav } = makeMenus({ ...DEFAULT_SETTINGS });
    menus.toggleMute();
    expect(nav.refresh).not.toHaveBeenCalled();
  });
});

describe('menu step sounds', () => {
  const item = (dataset: Record<string, string>) => ({ dataset });

  it('the Brick Phone: every move and confirm is a key press, and calling a shrine rings', () => {
    expect(menuStepSound(item({ shrine: 'shrine_meadow' }), 'move', true)).toBe('ui_phone_key');
    expect(menuStepSound(item({ shrine: 'shrine_meadow' }), 'confirm', true)).toBe('ui_phone_ring');
    // Hang up.
    expect(menuStepSound(item({}), 'confirm', true)).toBe('ui_phone_key');
    expect(menuStepSound(undefined, 'move', true)).toBe('ui_phone_key');
  });

  it('the Map tab: stepping onto a pin row places the pin sound; confirming keeps ui_confirm', () => {
    expect(menuStepSound(item({ pin: 'player' }), 'move', false)).toBe('ui_map_pin');
    expect(menuStepSound(item({ pin: 'quest:0' }), 'move', false)).toBe('ui_map_pin');
    expect(menuStepSound(item({ pin: 'quest:0' }), 'confirm', false)).toBeNull();
  });

  it('anything else keeps the plain menu sounds', () => {
    expect(menuStepSound(item({}), 'move', false)).toBeNull();
    expect(menuStepSound(item({ shrine: 'x' }), 'confirm', false)).toBeNull();
    expect(menuStepSound(undefined, 'confirm', false)).toBeNull();
  });
});
