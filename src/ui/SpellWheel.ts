import { ATTUNE_SLOTS, SPELLS, type SpellId } from '../content/spells';
import type { Progress } from '../sim/entity';
import type { UiAction } from '../sim/commands';
import { padGlyph } from '../input/Gamepad';
import { keyLabel } from '../input/glyphs';
import { GUN_KEYS, GUN_PAD, KEYS, PAD, SPELL_FACE, SPELL_WHEEL_PAD } from '../input/bindings';
import type { Input } from '../input/Input';
import { spellIcon } from './Hud';
import { spellCardHtml } from './spellCard';
import './spellWheel.css';

/** Mouse travel (px) that picks a spell, and the most the pointer keeps (so turning back is quick). */
const MOUSE_PICK = 24;
const MOUSE_MAX = 120;
/** Stick travel that picks a spell. */
const STICK_PICK = 0.5;

/**
 * Which of `n` spells a pointer at (x, y) picks: 0 at the top, going clockwise (screen y grows
 * downward). Null while the pointer is near the centre (`dead` travel).
 */
export function wheelIndex(x: number, y: number, n: number, dead = 0): number | null {
  if (n <= 0 || Math.hypot(x, y) <= dead) return null;
  const a = Math.atan2(x, -y);
  const step = (Math.PI * 2) / n;
  return ((Math.round(a / step) % n) + n) % n;
}

/** What the wheel needs from the app each frame. */
export interface WheelFrame {
  input: Input;
  progress: Readonly<Progress> | undefined;
  /** A gun is in hand: the gun layout's modifier and cast keys. */
  gunLayout: boolean;
  /** Raw mouse movement this frame (px). */
  mouse: { x: number; y: number };
  /** A menu is up or the player can't act: the wheel closes. */
  blocked: boolean;
  costMult: number;
  cooldowns: Readonly<Record<string, number>>;
}

/**
 * The quick spell wheel (spell attunement design). Hold L (keyboard) or the spell modifier and
 * press D-pad Left (pad; it stays open while the modifier is held): the attuned spells sit in a
 * ring, the mouse or right stick picks one, and a cast button puts it on that button. The game keeps
 * running. It only queues equipSpell intents; the sim applies the swap rules.
 *
 * On touch the Spells button opens it and shuts it, a tap on a spell in the ring picks it, and a tap
 * on one of the four slots under the ring puts it there.
 */
export class SpellWheel {
  private readonly root: HTMLElement;
  private by: 'keys' | 'pad' | 'touch' | null = null;
  /** The slot a finger tapped since the last frame. */
  private tapped: number | null = null;
  private pointer = { x: 0, y: 0 };
  private index = 0;
  private sig = '';

  constructor(host: HTMLElement, private readonly send: (a: UiAction) => void) {
    this.root = document.createElement('div');
    this.root.className = 'spell-wheel';
    this.root.setAttribute('aria-hidden', 'true');
    host.appendChild(this.root);
    // As the finger lands: with another one on the stick the page sends no click.
    this.root.addEventListener('pointerdown', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('[data-pick], [data-put]');
      if (this.by !== 'touch' || !el) return;
      if (el.dataset.pick) this.index = Number(el.dataset.pick);
      else this.tapped = Number(el.dataset.put);
    });
  }

  get open(): boolean {
    return this.by !== null;
  }

  /** The spell the wheel points at (QA). */
  get selected(): SpellId | null {
    return this.by ? (this.spells[this.index] ?? null) : null;
  }

  private spells: readonly SpellId[] = [];

  /** Once per rendered frame, before the game reads its input. Returns whether the wheel is open. */
  frame(f: WheelFrame): boolean {
    const { input, progress: p } = f;
    const pad = input.pad;
    const mod = f.gunLayout ? GUN_PAD.spellModifier : PAD.spellModifier;
    if (f.blocked || !p || p.attuned.length === 0) return this.close();
    const touch = pad.device === 'touch';
    if (this.by === 'touch' && (!touch || input.wasPressed(KEYS.spellWheel))) return this.close();
    if (!this.by) {
      if (touch && input.wasPressed(KEYS.spellWheel)) this.start('touch', p);
      else if (!touch && input.isDown(KEYS.spellWheel)) this.start('keys', p);
      else if (pad.isDown(mod) && pad.wasPressed([SPELL_WHEEL_PAD])) this.start('pad', p);
      else return false;
    } else if (this.by !== 'touch' && (this.by === 'keys' ? !input.isDown(KEYS.spellWheel) : !pad.isDown(mod))) return this.close();
    this.spells = p.attuned;
    const n = this.spells.length;
    if (this.by !== 'touch') this.point(f, n);
    this.index = Math.min(this.index, n - 1);
    // Place: a cast button puts the picked spell on that button; a finger taps the slot itself.
    const keys = f.gunLayout ? GUN_KEYS : KEYS;
    const spell = this.spells[this.index];
    for (let slot = 0; slot < 4; slot++) {
      const key = keys[`spell${slot + 1}` as 'spell1'];
      const hit = this.tapped === slot || input.wasPressed(key) || (this.by === 'pad' && pad.wasPressed([SPELL_FACE[`spell${slot + 1}` as keyof typeof SPELL_FACE]]));
      if (hit && spell && p.loadout[slot] !== spell) this.send({ kind: 'equipSpell', slot, spell });
    }
    this.tapped = null;
    this.render(p, f);
    return true;
  }

  /** Point: the mouse (kept within a ring, so turning back is quick), else the right stick. */
  private point(f: WheelFrame, n: number): void {
    const { pad } = f.input;
    this.pointer.x += f.mouse.x;
    this.pointer.y += f.mouse.y;
    const len = Math.hypot(this.pointer.x, this.pointer.y);
    if (len > MOUSE_MAX) {
      this.pointer.x *= MOUSE_MAX / len;
      this.pointer.y *= MOUSE_MAX / len;
    }
    const stick = wheelIndex(pad.look.x, pad.look.y, n, STICK_PICK);
    const mouse = wheelIndex(this.pointer.x, this.pointer.y, n, MOUSE_PICK);
    if (stick !== null) this.index = stick;
    else if (mouse !== null && (f.mouse.x || f.mouse.y)) this.index = mouse;
  }

  private start(by: 'keys' | 'pad' | 'touch', p: Readonly<Progress>): void {
    this.by = by;
    this.pointer = { x: 0, y: 0 };
    this.tapped = null;
    // Start on a spell that isn't on a button yet: that's what you came to put on.
    const free = p.attuned.findIndex((s) => !p.loadout.includes(s));
    this.index = Math.max(0, free);
    this.sig = '';
    this.root.classList.add('open');
  }

  private close(): false {
    if (this.by) {
      this.by = null;
      this.root.classList.remove('open');
      this.root.replaceChildren();
      this.sig = '';
    }
    return false;
  }

  private glyph(slot: number, f: WheelFrame): string {
    const gunLayout = f.gunLayout;
    if (this.by === 'touch') return String(slot + 1);
    if (this.by === 'pad') return padGlyph(SPELL_FACE[`spell${slot + 1}` as keyof typeof SPELL_FACE], f.input.pad.style);
    const keys = gunLayout ? GUN_KEYS : KEYS;
    return keyLabel(keys[`spell${slot + 1}` as 'spell1'][0] ?? '');
  }

  private render(p: Readonly<Progress>, f: WheelFrame): void {
    const style = f.input.pad.style;
    const cds = this.spells.map((s) => Math.ceil((f.cooldowns[s] ?? 0) / 60)).join(',');
    const sig = `${this.spells.join(',')}|${p.loadout.join(',')}|${this.index}|${cds}|${this.by}|${style}|${f.gunLayout}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const n = this.spells.length;
    // `data-touch` keeps the finger on it from being the stick's or the camera's (input/touch/TouchSurface.ts).
    const touch = this.by === 'touch';
    const pick = (i: number) => (touch ? ` data-touch="wheelPick${i + 1}" data-pick="${i}"` : '');
    const put = (i: number) => (touch ? ` data-touch="wheelPut${i + 1}" data-put="${i}"` : '');
    const ring = this.spells
      .map((id, i) => {
        const a = (i / n) * Math.PI * 2;
        // Where on the ring, −1 to 1 each way: its size is the stylesheet's (spellWheel.css).
        const on = p.loadout.indexOf(id);
        const cd = Math.ceil((f.cooldowns[id] ?? 0) / 60);
        return `<div class="wheel-item${i === this.index ? ' picked' : ''}${on >= 0 ? ' on' : ''}"${pick(i)} style="--x:${Math.sin(a).toFixed(4)};--y:${(-Math.cos(a)).toFixed(4)}">${spellIcon(id)}<span class="name">${SPELLS[id].name}</span>${on >= 0 ? `<span class="tag">${this.glyph(on, f)}</span>` : ''}${cd > 0 ? `<span class="cd">${cd}s</span>` : ''}</div>`;
      })
      .join('');
    const picked = this.spells[this.index];
    const slots = p.loadout
      .map((id, i) => `<div class="wheel-slot${id === picked ? ' picked' : ''}"${put(i)}><kbd>${this.glyph(i, f)}</kbd>${spellIcon(id)}<span>${id ? SPELLS[id].name : 'Empty'}</span></div>`)
      .join('');
    const hint = touch ? 'Tap a spell, then the slot to put it in' : this.by === 'pad' ? 'Right stick to pick · a face button puts it there · let go to close' : 'Mouse to pick · a cast key puts it there · let go of L to close';
    this.root.innerHTML =
      `<div class="wheel-main"><div class="wheel-ring">${ring}<div class="wheel-hub">${picked ? SPELLS[picked].name : ''}</div></div>` +
      `<div class="spell-card wheel-card">${picked ? spellCardHtml(picked, f.costMult) : ''}</div></div>` +
      `<div class="wheel-foot"><div class="wheel-slots">${slots}</div><p class="wheel-hint">${hint} · ${n} / ${ATTUNE_SLOTS} attuned (change them at a shrine)</p></div>`;
  }
}
