import type { Input } from '../../input/Input';
import { KEYS } from '../../input/bindings';
import { TouchSurface, type StickState } from '../../input/touch/TouchSurface';
import { TOUCH_ICONS } from './touchIcons';
import { BUTTONS, buttonsFor, heldBy, HUD_PARTS, inStickZone, type ButtonName, type TouchFrame } from './touchLayout';
import './touchControls.css';

export type { TouchFrame } from './touchLayout';

/** A press is felt, just (ms). */
const BUZZ_MS = 8;

const div = (cls: string): HTMLDivElement => {
  const d = document.createElement('div');
  d.className = cls;
  return d;
};

/**
 * The game's controls on the screen: the stick, the buttons round the right thumb, and the HUD's own
 * spell slots, weapon slots and prompts made tappable. Which buttons show is touchLayout.ts; where they
 * and the rest of the HUD go is touchControls.css, all of it under `.hud.touch`, so no other device
 * sees any of it. The fingers themselves are TouchSurface's.
 */
export class TouchControls {
  private readonly root = div('tc');
  /** Behind the whole HUD: takes the fingers that land on nothing, for the stick and the camera. */
  private readonly ground = div('tc-ground');
  private readonly stick = div('tc-stick');
  private readonly knob = div('knob');
  private readonly surface: TouchSurface;
  private readonly made = new Map<ButtonName, HTMLElement>();
  /** The HUD's own buttons that have a spot of the layout's: the spells and the pause. */
  private readonly own = new Map<ButtonName, HTMLElement>();
  private readonly slots: HTMLElement[];
  private readonly wheel: HTMLElement | null;
  private f: TouchFrame = { active: false, gun: false, dual: false, zoomed: false, riding: false, flying: false, gallop: false, interact: false, locked: false, canRide: false, hasMenu: false, tonics: 0 };
  private more = false;
  private last = -1;
  private lastTonics = -1;

  constructor(private readonly hudRoot: HTMLElement, private readonly input: Input) {
    const sprint = div('sprint-word');
    sprint.textContent = 'Sprint';
    this.stick.append(this.knob, sprint);
    this.root.append(this.stick);
    hudRoot.prepend(this.ground);
    hudRoot.append(this.root);
    for (const [selector, names] of HUD_PARTS) {
      hudRoot.querySelectorAll<HTMLElement>(selector).forEach((e, i) => {
        const name = names[i];
        if (!name) return;
        e.dataset.touch = name;
        if ('look' in BUTTONS[name]) e.dataset.touchLook = '';
        if ('hud' in BUTTONS[name]) this.own.set(name, e);
      });
    }
    this.slots = [...hudRoot.querySelectorAll<HTMLElement>('.wbh-slot')];
    this.wheel = hudRoot.querySelector('.spell-wheel');
    this.surface = new TouchSurface(hudRoot, input.touch, {
      action: (name) => heldBy(name, this.f.gun, `slot${this.slots.findIndex((e) => e.classList.contains('active')) + 1}`),
      inStickZone: (x, y) => this.f.active && inStickZone(x, y, window.innerWidth, window.innerHeight),
      // In the saddle the gallop is a toggle with a button of its own.
      sprint: () => (this.f.riding ? null : KEYS.sprint),
      onStick: (s) => this.drawStick(s),
      onPress: (name) => this.pressed(name),
    });
  }

  /** Every rendered frame. Touches the page only when something changed. */
  frame(f: TouchFrame): void {
    this.f = f;
    const touch = this.input.pad.device === 'touch';
    const wheel = !!this.wheel?.classList.contains('open');
    const t = f.tech;
    let now = 0;
    for (const on of [touch, f.active, f.gun, f.dual, f.zoomed, f.riding, f.flying, f.gallop, f.interact, f.locked, f.canRide, f.hasMenu, f.totem, f.throws, f.spells, !t, t?.slide, t?.dash, t?.grapple, this.more, wheel]) now = now * 2 + (on ? 1 : 0);
    if (f.tonics !== this.lastTonics) {
      this.lastTonics = f.tonics;
      this.label('potion');
    }
    if (now === this.last) return;
    this.last = now;
    const c = this.hudRoot.classList;
    const was = c.contains('tc-on');
    c.toggle('touch', touch);
    c.toggle('tc-on', f.active);
    this.draw(f, wheel);
    // Under a menu, or with a pad in hand: nothing stays held.
    if (was && !f.active) this.input.touch.clear();
    else this.surface.refresh();
  }

  private draw(f: TouchFrame, wheel: boolean): void {
    const shown = new Set<ButtonName>();
    let rare = false;
    for (const { name, spot } of buttonsFor(f, this.more, wheel)) {
      const own = this.own.get(name);
      const e = own ?? this.button(name);
      if (e.dataset.spot !== spot) e.dataset.spot = spot;
      if (own) continue;
      shown.add(name);
      rare ||= spot.startsWith('more');
      e.hidden = false;
      e.classList.toggle('on', name === 'gallop' || name === 'boost' ? f.gallop : name === 'lock' ? f.locked : name === 'zoom' ? f.zoomed : name === 'more' ? this.more : name === 'wheel' && wheel);
    }
    for (const [name, e] of this.made) if (!shown.has(name)) e.hidden = true;
    this.hudRoot.classList.toggle('tc-more', rare);
    if (shown.has('wheel')) this.label('wheel', wheel ? 'Done' : undefined);
  }

  /** A button's element, made the first time it shows. */
  private button(name: ButtonName): HTMLElement {
    let e = this.made.get(name);
    if (e) return e;
    e = div('tc-btn');
    e.dataset.touch = name;
    if ('look' in BUTTONS[name]) e.dataset.touchLook = '';
    e.setAttribute('role', 'button');
    e.innerHTML = `${TOUCH_ICONS[name] ?? ''}<span class="word"></span><span class="count"></span>`;
    this.made.set(name, e);
    this.root.append(e);
    this.label(name);
    return e;
  }

  private label(name: ButtonName, word: string = BUTTONS[name].label): void {
    const e = this.made.get(name);
    if (!e) return;
    e.setAttribute('aria-label', word);
    e.querySelector('.word')!.textContent = word;
    // Tonics left; and that it takes three jumps to take off or come down.
    e.querySelector('.count')!.textContent = name === 'potion' ? String(this.f.tonics) : name === 'land' ? '×3' : '';
    if (name === 'potion') e.classList.toggle('none', this.f.tonics <= 0);
  }

  private pressed(name: string): void {
    if (name === 'more') this.more = !this.more;
    // Back from the wheel, the screen is as it was before More.
    else if (name === 'wheel') this.more = false;
    if (this.input.pad.rumbleEnabled) navigator.vibrate?.(BUZZ_MS);
  }

  private drawStick(s: StickState | null): void {
    this.stick.classList.toggle('held', !!s);
    this.stick.classList.toggle('sprint', !!s?.sprint);
    this.stick.style.transform = s ? `translate(${s.x}px, ${s.y}px)` : '';
    this.knob.style.transform = s ? `translate(${s.dx}px, ${s.dy}px)` : '';
  }
}
