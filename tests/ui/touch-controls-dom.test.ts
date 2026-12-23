import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Input } from '../../src/input/Input';
import { TouchInput } from '../../src/input/touch/TouchInput';
import { Hud } from '../../src/ui/Hud';
import { RpgHud } from '../../src/ui/RpgHud';
import { SpellWheel } from '../../src/ui/SpellWheel';
import { WeaponBarHud } from '../../src/ui/WeaponBarHud';
import { TouchControls } from '../../src/ui/touch/TouchControls';
import { HUD_PARTS, type TouchFrame } from '../../src/ui/touch/touchLayout';

/**
 * The touch controls on the HUD as the game builds it: the real Hud, RpgHud and WeaponBarHud, on just
 * enough of a page. A class renamed in one of them would leave its button dead on a phone, with nothing
 * else to notice.
 */
class El {
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  children: El[] = [];
  parent: El | null = null;
  hidden = false;
  textContent = '';
  innerHTML = '';
  classes = new Set<string>();
  /** What `innerHTML` made, found by class: the same one each time. */
  private readonly inner = new Map<string, El>();
  classList = {
    add: (...c: string[]) => c.forEach((x) => this.classes.add(x)),
    remove: (...c: string[]) => c.forEach((x) => this.classes.delete(x)),
    contains: (c: string) => this.classes.has(c),
    toggle: (c: string, on = !this.classes.has(c)) => (on ? this.classes.add(c) : this.classes.delete(c), on),
  };
  get className(): string { return [...this.classes].join(' '); }
  set className(v: string) { this.classes = new Set(v.split(' ').filter(Boolean)); }
  append(...e: El[]): void { for (const c of e) { c.parent = this; this.children.push(c); } }
  prepend(e: El): void { e.parent = this; this.children.unshift(e); }
  appendChild(e: El): El { this.append(e); return e; }
  setAttribute(): void {}
  addEventListener(): void {}
  private all(): El[] { return this.children.flatMap((c) => [c, ...c.all()]); }
  /** Class selectors with a descendant space, which is all the HUD parts use. */
  querySelectorAll(selector: string): El[] {
    const [last, ...up] = selector.split(' ').map((s) => s.slice(1)).reverse();
    return this.all().filter((e) => {
      if (!e.classes.has(last)) return false;
      let at = e.parent;
      for (const c of up) {
        while (at && !at.classes.has(c)) at = at.parent;
        if (!at) return false;
        at = at.parent;
      }
      return true;
    });
  }
  querySelector(selector: string): El {
    const found = this.querySelectorAll(selector)[0] ?? this.inner.get(selector) ?? new El();
    if (!found.parent) this.inner.set(selector, found);
    return found;
  }
}

const play: TouchFrame = {
  active: true, gun: false, dual: false, zoomed: false, riding: false, flying: false, gallop: false, interact: true, locked: false,
  canRide: true, hasMenu: true, tonics: 2, tech: { slide: true, dash: true, grapple: true },
};

describe('the touch controls on the real HUD', () => {
  let root: El, controls: TouchControls, input: { pad: { device: string; rumbleEnabled: boolean }; touch: TouchInput };
  beforeEach(() => {
    const head = new El();
    vi.stubGlobal('document', { createElement: () => new El(), getElementById: () => null, head, addEventListener() {}, hidden: false });
    vi.stubGlobal('window', { innerWidth: 844, innerHeight: 390, matchMedia: () => ({ matches: true, addEventListener() {} }), addEventListener() {} });
    const host = new El() as unknown as HTMLElement;
    const hud = new Hud(host, () => {});
    new RpgHud(hud.root);
    new WeaponBarHud(hud.root);
    new SpellWheel(hud.root, () => {});
    root = hud.root as unknown as El;
    input = { pad: { device: 'touch', rumbleEnabled: false }, touch: new TouchInput() };
    controls = new TouchControls(hud.root, input as unknown as Input);
  });
  afterEach(() => vi.unstubAllGlobals());

  const shown = () => root.querySelectorAll('.tc-btn').filter((e) => !e.hidden).map((e) => e.dataset.touch);

  it("finds each of the HUD's own buttons, as many as it has names for", () => {
    for (const [selector, names] of HUD_PARTS) {
      expect(root.querySelectorAll(selector).map((e) => e.dataset.touch), selector).toEqual([...names]);
    }
  });

  it('gives the spells and the pause their places, and shows the buttons of the hand', () => {
    controls.frame(play);
    expect(root.querySelectorAll('.spell').map((e) => e.dataset.spot)).toEqual(['out1', 'out2', 'out3', 'out4']);
    expect(root.querySelectorAll('.shrine-touch-pause')[0].dataset.spot).toBe('top4');
    expect([root.classes.has('touch'), root.classes.has('tc-on')]).toEqual([true, true]);
    expect(shown()).toEqual(expect.arrayContaining(['light', 'heavy', 'block', 'more']));
    controls.frame({ ...play, gun: true });
    expect(shown()).toEqual(expect.arrayContaining(['fire', 'zoom', 'reload']));
    expect(shown()).not.toContain('light');
  });

  it('a menu hides them and lets go; a key or a pad in hand puts the old HUD back', () => {
    controls.frame(play);
    const clear = vi.spyOn(input.touch, 'clear');
    controls.frame({ ...play, active: false });
    expect(clear).toHaveBeenCalledOnce();
    expect(shown()).toEqual([]);
    expect(root.classes.has('touch')).toBe(true);
    input.pad.device = 'kbm';
    controls.frame({ ...play, active: false });
    expect([root.classes.has('touch'), root.classes.has('tc-on')]).toEqual([false, false]);
  });

  it('the Tonic button counts what is left', () => {
    controls.frame(play);
    const tonic = root.querySelectorAll('.tc-btn').find((e) => e.dataset.touch === 'potion')!;
    expect(tonic.querySelector('.count').textContent).toBe('2');
    controls.frame({ ...play, tonics: 0 });
    expect(tonic.querySelector('.count').textContent).toBe('0');
    expect(tonic.classes.has('none')).toBe(true);
  });
});
