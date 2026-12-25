import { CLASSES, CLASS_IDS, CLASS_PASSIVES, type ClassId } from '../content/classes';
import { padGlyph, PAD_BUTTONS, type GamepadInput } from '../input/Gamepad';
import {
  ACTION_LABELS, GUN_ACTION_LABELS, GUN_KEY_ACTIONS, GUN_PAD_ACTIONS, GUN_PAD_OPTIONAL, KEY_ACTIONS, KEY_SLOTS, PAD_ACTIONS,
  bindGunKey, bindGunPad, bindKey, bindPad, clearGunKey, clearGunPad, clearKey, defaultControlPrefs,
  type ControlPrefs, type GunKeyAction, type GunPadAction, type KeyAction, type PadAction,
} from '../input/controlPrefs';
import type { Input } from '../input/Input';
import { keyLabel } from '../input/glyphs';
import { HUB_ITEMS_NAME, PARTY_TRIP, PLAYERS_NEARBY } from '../hub/config';
import { refusalText } from '../save/syncNotice';
import { ARRIVAL_MS, type MenuNav, type Screen } from './MenuNav';
import type { Settings } from './settings';
import { SETTING_GROUPS, settingRow } from './settingsRows';
import { touchHelp } from './touch/touchHelp';

export interface MenuActions {
  /** New game (Play), as the class picked on the class screen. */
  play(cls: ClassId): void;
  /** Continue from the save (offered on the title only when one loaded). */
  continueGame(): void;
  resume(): void;
  journalAvailable(): boolean;
  journal(): void;
  tracked(): { title: string; step: string } | null;
  /** Open the account's items from every game (offered while the hub chip has `items`). */
  hubItems?(): void;
  /** Open the players seen in the open world (offered while the hub chip has `nearby`). */
  playersNearby?(): void;
  /** Ask whether the player goes along with their party (offered while the hub chip has a `trip`). */
  partyTrip?(): void;
  quitToTitle(): void;
  /** Leave for the hub plaza (its ring for this game), signed in or not. */
  returnToHub(): void;
  /** Leave for the hub's sign-in screen, and come back (offered while the hub chip has a `signIn`). */
  signIn?(): void;
  /**
   * Whose save the game uses right now (src/save/slot.ts). `pending` while a hub visit signs in:
   * the title offers no Play then, even before the hub chip has heard of the visit (QA OW-ON-012).
   */
  saveOwner?(): 'device' | 'pending' | 'account';
  /** What leaving from the pause menu costs, when it costs anything: a dungeon run (QA APP-18). */
  leaveWarning?(): string | null;
  /** Enter the Free 1v1 PvP Arena (Sim v3, no Second Wind). */
  openPvp?(): void;
  /**
   * The audio context is not running yet (AudioManager.locked): with the pad as the last device the
   * title shows a quiet hint, since browsers may not count a pad press as a gesture (§3.16).
   */
  audioLocked?(): boolean;
  /** There are other players to see (src/net/presence): the settings have a row for them. */
  seesOthers?(): boolean;
  settingsChanged(s: Settings): void;
  /** Settings has closed: what must wait for the player's final choice can go by it now. */
  settingsClosed?(): void;
  controlsChanged(p: ControlPrefs): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** The hub account as the title shows it (src/hub/link.ts, src/save/slot.ts). */
export interface HubChip {
  status: 'connecting' | 'connected' | 'guest' | 'offline' | 'error';
  /** The hub username, or `Guest`. */
  label: string;
  /** Why, when `status` is `error`: a sign-in that failed (src/hub/signInFailed.ts), or an error's code. */
  error: string;
  /** Whose save the title shows: the account's (cloud) or this browser's. */
  owner: 'device' | 'pending' | 'account';
  sync: 'local' | 'syncing' | 'synced' | 'offline' | 'error';
  /** The hub has items to show, or to sign in for: their button is on the title and in the pause menu. */
  items?: boolean;
  /** The hub shows the other players of the open world: the pause menu has the list of them. */
  nearby?: boolean;
  /** The player's party goes to another game: the title and the pause menu have the question. */
  trip?: boolean;
  /** Why the cloud refused the save, when `sync` is `error` (QA OW-025). */
  refusal?: string | null;
  /** This browser does not keep the save: its storage is full or blocked (QA APP-11). */
  blocked?: boolean;
  /** The sign-in button's words; none, no button (src/hub/link.ts `signInLabel`). */
  signIn?: string;
  /** The words for a session that has ended (`endedText`), or for a sign-in that failed (`signInFailedText`). */
  ended?: string;
  /** What the title has to tell about the account: this device's own game, an item from the hub. */
  news?: string;
}

const SYNC_TEXT: Record<HubChip['sync'], string> = {
  local: '',
  syncing: 'syncing your save…',
  synced: 'save in the cloud',
  offline: 'cloud save will retry',
  error: "cloud save failed (kept on this browser)",
};

const ERROR_TEXT: Readonly<Record<string, string>> = {
  refused: 'sign-in failed',
  'not-loaded': 'sign-in failed',
  'no-answer': 'no answer',
  session_closed: 'visit ended',
};

/** The chip's text: who is signed in and where the save lives. */
export function hubChipText(h: HubChip): string {
  if (h.status === 'connecting' || h.owner === 'pending') return 'Signing in to the hub…';
  const account = h.status === 'error' ? `Hub: ${ERROR_TEXT[h.error] ?? (h.error || 'error')}` : h.status === 'offline' ? 'Not signed in' : h.label;
  const where = h.owner === 'account' ? (h.blocked && h.sync === 'error' ? "cloud save failed, and this browser's storage is full or blocked" : SYNC_TEXT[h.sync])
    : h.blocked ? "can't save: this browser's storage is full or blocked" : 'saves on this browser';
  return where ? `${account} · ${where}` : account;
}

function button(label: string, onClick: (e: MouseEvent) => void, cls = 'btn'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.dataset.nav = '';
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** Builds the title, pause, settings and controls screens (all reachable by pad only). */
export class Menus {
  readonly root: HTMLElement;
  readonly title: Screen;
  readonly pause: Screen;
  readonly settings: Screen;
  readonly controls: Screen;
  /** A new save's first choice: Wizard, Soldier or Pepe. */
  readonly classes: Screen;
  private readonly replaceSave: Screen;
  private chosen: ClassId = 'wizard';
  private settingsGroup = 'Audio';
  private captureState:
    | { kind: 'key'; action: KeyAction; slot: number }
    | { kind: 'pad'; action: PadAction }
    | { kind: 'gunKey'; action: GunKeyAction; slot: number }
    | { kind: 'gunPad'; action: GunPadAction }
    | null = null;
  private captureTimer = 0;
  /** A capture ended on this very key or button press: it must not also confirm the focused slot. */
  private captureJustEnded = false;
  /**
   * A capture began on this very key or button press (Enter, Space or A on the slot): that press
   * confirmed the slot and must not also be taken as the new binding.
   */
  private captureStarting = false;
  private note = '';
  /** The title's save state: whether Continue is offered, and a notice about a damaged save. */
  private titleSave: { canContinue: boolean; notice: string; diskPath: string | null } = { canContinue: false, notice: '', diskPath: null };
  private hub: HubChip = { status: 'offline', label: '', error: '', owner: 'device', sync: 'local' };
  /** When Hub items or Sign in last came in on a menu that was up; Infinity: due, and not drawn yet (`meant`). */
  private cameAt = -Infinity;

  constructor(
    host: HTMLElement,
    private readonly nav: MenuNav,
    private readonly input: Input,
    private readonly actions: MenuActions,
    private settingsValue: Settings,
    private prefs: ControlPrefs,
  ) {
    this.root = el('div', 'menus');
    host.appendChild(this.root);
    this.title = this.makeTitle();
    this.pause = this.makePause();
    this.settings = this.makeSettings();
    this.controls = this.makeControls();
    this.classes = this.makeClasses();
    this.replaceSave = this.makeReplaceSave();
    input.onKeyDown((code, e) => this.onCaptureKey(code, e));
  }

  private screen(id: string): HTMLElement {
    const s = el('section', 'screen');
    s.id = id;
    this.root.appendChild(s);
    return s;
  }

  /**
   * Tell the title about the save (plan §2.8): with one, Continue comes first and Play becomes
   * New game; `notice` says when the save was damaged (loaded from the backup, or not at all).
   * `diskPath`: local save mode is on and keeps the save in this file (dev servers).
   */
  setSave(canContinue: boolean, notice = '', diskPath: string | null = this.titleSave.diskPath): void {
    this.titleSave = { canContinue, notice, diskPath };
    if (this.nav.top === this.title) this.nav.refresh();
  }

  /** Tell the title about the hub account and its save (redrawn in place when it is up). */
  setHub(hub: HubChip): void {
    const same = JSON.stringify(hub) === JSON.stringify(this.hub);
    const signsIn = (h: HubChip) => !!h.signIn && h.owner !== 'pending';
    const came = (signsIn(hub) && !signsIn(this.hub)) || (!!hub.items && !this.hub.items) || (!!hub.nearby && !this.hub.nearby) || !!hub.trip !== !!this.hub.trip;
    // Not while a visit settles: Play or Continue comes in first then, and has the focus.
    const signIn = (hub.signIn !== this.hub.signIn || hub.items !== this.hub.items || hub.nearby !== this.hub.nearby || hub.trip !== this.hub.trip) && this.hub.owner !== 'pending';
    this.hub = hub;
    if (same || (this.nav.top !== this.title && this.nav.top !== this.pause)) return;
    if (came) this.cameAt = Infinity;
    // The sign-in button or the items' comes in between: the focus stays on what it was on.
    const on = signIn ? this.nav.focused()?.textContent : undefined;
    this.nav.refresh();
    if (on && this.nav.focused()?.textContent !== on) this.nav.focusWhere((item) => item.textContent === on);
  }

  /** A hub visit is still signing in: whose save this is isn't known yet (QA OW-ON-012). */
  private signingIn(): boolean {
    return this.hub.owner === 'pending' || this.actions.saveOwner?.() === 'pending';
  }

  /**
   * The hub's buttons come in a moment after the menu and move the others: a tap on Play must not become
   * one on them. Counted from when they are drawn: a finger on the menu puts that off (MenuNav `refresh`).
   */
  private meant(run: () => void): () => void {
    if (this.cameAt === Infinity) this.cameAt = performance.now();
    return () => {
      if (performance.now() - this.cameAt >= ARRIVAL_MS) run();
    };
  }

  private itemsButton(): HTMLButtonElement[] {
    return this.hub.items ? [button(HUB_ITEMS_NAME, this.meant(() => this.actions.hubItems?.()))] : [];
  }

  private nearbyButton(): HTMLButtonElement[] {
    return this.hub.nearby ? [button(PLAYERS_NEARBY, this.meant(() => this.actions.playersNearby?.()))] : [];
  }

  private tripButton(): HTMLButtonElement[] {
    return this.hub.trip ? [button(PARTY_TRIP, this.meant(() => this.actions.partyTrip?.()))] : [];
  }

  private hubChip(): HTMLElement {
    const chip = el('div', `hub-chip ${this.hub.status}`, hubChipText(this.hub));
    chip.dataset.hub = this.hub.status;
    chip.dataset.save = this.hub.owner;
    return chip;
  }

  /** Sign in, or Create account for a hub guest: nothing while an account plays or the visit settles. */
  private signInButton(): HTMLButtonElement[] {
    return this.hub.signIn && !this.signingIn() ? [button(this.hub.signIn, this.meant(() => this.actions.signIn?.()))] : [];
  }

  private makeTitle(): Screen {
    const s = this.screen('screen-title');
    const render = () => {
      const logo = el('h1', 'shrine-logo', 'Sproto');
      logo.append(el('small', '', 'Open World'));
      s.replaceChildren(logo);
      const { canContinue, notice, diskPath } = this.titleSave;
      const notes = [notice, this.hub.ended, this.hub.news].filter(Boolean);
      if (notes.length) s.append(el('p', 'note save-notice', notes.join(' ')));
      s.append(this.hubChip());
      const list = el('div', 'list');
      // While a hub visit signs in, whose save this is isn't known yet: no Play over it.
      if (this.signingIn()) list.append(el('p', 'note hub-wait', 'Loading your hub save…'));
      // A new game picks its class first.
      else if (canContinue) list.append(button('Continue', () => this.actions.continueGame()), button('New game', () => this.openClasses()));
      else list.append(button('Play', () => this.openClasses()));
      list.append(button('Settings', () => this.openSettings()), ...this.tripButton(), ...this.itemsButton(), ...this.signInButton(), button('Return to Hub', this.meant(() => this.actions.returnToHub())));
      if (this.actions.openPvp) list.append(button('Free 1v1 Arena', () => this.actions.openPvp?.()));
      s.append(list, this.audioHint(), el('p', 'build', diskPath ? `build ${__BUILD_ID__} · local save: ${diskPath}` : `build ${__BUILD_ID__}`));
    };
    return { el: s, render, onBack: () => {} };
  }

  /**
   * One quiet line under the title's menu while sound waits for a click or key and the pad is in use
   * (docs/audio/SOUND_ARCHITECTURE.md §3.16). Not a menu item: it needs no input, and it checks itself
   * twice a second until a re-render replaces it.
   */
  private audioHint(): HTMLElement {
    const hint = el('p', 'note audio-hint', 'Sound is off until you click or press a key.');
    const show = (): boolean => {
      try {
        return this.actions.audioLocked?.() === true && this.input.pad.device === 'gamepad';
      } catch {
        return false;
      }
    };
    hint.hidden = !show();
    if (this.actions.audioLocked && typeof window !== 'undefined') {
      // A re-render replaces the line (it loses its parent): its timer stops with it.
      const timer = window.setInterval(() => {
        if (!hint.parentElement) return window.clearInterval(timer);
        if (hint.isConnected) hint.hidden = !show();
      }, 500);
    }
    return hint;
  }

  private openClasses(): void {
    // A new game waits for the sign-in: it could replace the account's save without asking.
    if (this.signingIn()) return this.nav.refresh();
    this.chosen = 'wizard';
    this.nav.push(this.classes);
  }

  private makeClasses(): Screen {
    const s = this.screen('screen-classes');
    const render = () => {
      s.replaceChildren(el('h2', '', 'Choose a class'));
      const ring = el('div', 'class-list');
      for (const id of CLASS_IDS) {
        const c = CLASSES[id];
        const b = button(c.name, () => {
          this.chosen = id;
          this.nav.refresh();
          this.nav.focusWhere(item => item.dataset.begin !== undefined);
        }, 'btn class-card');
        b.dataset.class = id;
        b.setAttribute('aria-pressed', String(id === this.chosen));
        ring.append(b);
      }
      const selected = CLASSES[this.chosen], passive = CLASS_PASSIVES[this.chosen];
      const footer = el('div', 'path-footer');
      const detail = el('div', 'path-detail');
      detail.setAttribute('aria-live', 'polite');
      detail.append(el('strong', '', selected.name), el('span', '', selected.blurb + ' ' + passive.name + ': ' + passive.text));
      const begin = button('Begin adventure', () => {
        if (this.signingIn()) this.nav.reset(this.title);
        else if (this.titleSave.canContinue) this.nav.push(this.replaceSave);
        else this.actions.play(this.chosen);
      });
      begin.dataset.begin = '';
      footer.append(detail, button('Back', () => this.nav.pop()), begin);
      s.append(ring, footer);
    };
    return { el: s, render, onBack: () => this.nav.pop(), onAdjust: (item, dir) => {
      if (item.dataset.class) this.nav.move(dir);
    } };
  }

  private makeReplaceSave(): Screen {
    const s = this.screen('screen-replace');
    return { el: s, render: () => {
      const panel = el('div', 'shrine-dialog');
      panel.append(el('h2', '', 'Replace this adventure?'),
        el('p', '', 'Beginning as ' + CLASSES[this.chosen].name + ' replaces your current saved adventure.'),
        button('Keep existing save', () => this.nav.pop()),
        button('Replace and begin', () => {
          if (this.signingIn()) this.nav.reset(this.title);
          else this.actions.play(this.chosen);
        }));
      s.replaceChildren(panel);
    } };
  }

  private makePause(): Screen {
    const s = this.screen('screen-pause');
    const render = () => {
      const left = el('div', 'book-index');
      left.append(el('h2', '', 'Paused'), button('Resume', () => this.actions.resume()));
      if (this.actions.journalAvailable()) left.append(button('Journal', () => this.actions.journal()));
      left.append(button('Settings', () => this.openSettings()), ...this.tripButton(), ...this.nearbyButton(), ...this.itemsButton(),
        button('Quit to title', this.meant(() => this.actions.quitToTitle())), ...this.signInButton(), button('Return to Hub', this.meant(() => this.actions.returnToHub())));
      if (this.hub.ended) left.append(el('p', 'note save-warning', this.hub.ended));
      // The cloud refused the account's save for good: said here as long as it lasts (QA OW-025).
      if (this.hub.owner === 'account' && this.hub.sync === 'error' && this.hub.refusal !== 'session_closed') left.append(el('p', 'note save-warning', refusalText(this.hub.refusal ?? null, !this.hub.blocked)));
      const warning = this.actions.leaveWarning?.();
      if (warning) left.append(el('p', 'note save-warning', warning));
      const q = this.actions.tracked();
      const right = el('div', 'quest-inscription');
      right.append(el('strong', '', q?.title ?? 'No tracked quest'));
      if (q) right.dataset.tracked = '';
      if (q) right.append(el('span', '', q.step));
      s.replaceChildren(left, right);
    };
    return { el: s, render, onBack: () => this.actions.resume() };
  }

  openSettings(): void {
    this.nav.push(this.settings);
    this.nav.focusWhere(item => item.dataset.group === this.settingsGroup);
  }

  /**
   * M in play: mute or unmute, exactly as the Audio group's Mute row does (applied and saved through
   * `settingsChanged`). Returns whether sound is now muted.
   */
  toggleMute(): boolean {
    const v = { ...this.settingsValue, muted: !this.settingsValue.muted };
    this.settingsValue = v;
    this.actions.settingsChanged(v);
    if (this.nav.top === this.settings) this.nav.refresh();
    return v.muted;
  }

  private makeSettings(): Screen {
    const s = this.screen('screen-settings');
    const render = () => {
      const left = el('div', 'book-index');
      left.append(el('h2', '', 'Settings'));
      const groups = SETTING_GROUPS.filter((g) => !g.others || this.actions.seesOthers?.());
      const group = groups.find(g => g.title === this.settingsGroup) ?? groups[0];
      for (const g of groups) {
        const category = button(g.title, () => {
          this.settingsGroup = g.title;
          this.nav.refresh();
          this.nav.focusWhere(item => item.dataset.setting !== undefined);
        });
        category.dataset.group = g.title;
        category.setAttribute('aria-pressed', String(g === group));
        left.append(category);
      }
      left.append(button('Controls', () => this.nav.push(this.controls)));
      const quest = this.nav.has(this.pause) ? this.actions.tracked() : null;
      if (quest) left.append(el('small', 'quest-bookmark', quest.title));
      const right = el('div', 'book-page');
      right.append(el('h3', '', group.title));
      for (const row of group.rows) {
        if (row.range) {
          const { key, min, max, step } = row.range;
          const line = el('label', 'shrine-slider');
          const input = el('input');
          input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step);
          input.value = String(this.settingsValue[key]); input.dataset.nav = ''; input.dataset.setting = key;
          input.setAttribute('aria-label', row.label);
          const value = el('output');
          const paint = () => {
            value.value = row.text(this.settingsValue);
            input.setAttribute('aria-valuetext', value.value);
            input.style.setProperty('--level', (100 * (this.settingsValue[key] - min) / (max - min)) + '%');
          };
          // Mobile browsers can change a range without focusing it. A later key or pad
          // adjustment must operate on the control the player just touched.
          input.addEventListener('pointerdown', () => this.nav.focusWhere(item => item === input));
          input.addEventListener('input', () => {
            this.settingsValue = { ...this.settingsValue, [key]: input.valueAsNumber };
            this.actions.settingsChanged(this.settingsValue);
            paint();
          });
          paint(); line.append(el('span', '', row.label), value, input); right.append(line);
          continue;
        }
        const value = el('span', 'value', row.text(this.settingsValue));
        // A tap on the value's ‹ goes back a step; anywhere else goes on to the next, as confirm does.
        const back = (e: MouseEvent) => {
          const r = value.getBoundingClientRect();
          return this.nav.touch && e.clientX > r.left - 12 && e.clientX < r.left + r.width / 2;
        };
        const b = button('', (e) => this.adjustSetting(b, back(e) ? -1 : 1, true), 'btn setting-row');
        b.dataset.setting = row.key;
        b.append(el('span', 'label', row.label), value);
        right.append(b);
      }
      if (group.note) right.append(el('p', 'note', group.note));
      right.append(button('Back', () => this.nav.pop()));
      s.replaceChildren(left, right);
    };
    return { el: s, render, onAdjust: (item, dir) => this.adjustSetting(item, dir, false), onClose: () => this.actions.settingsClosed?.() };
  }

  private adjustSetting(item: HTMLElement, dir: -1 | 1, wrap: boolean): void {
    const row = settingRow(item.dataset.setting ?? '');
    if (!row) return;
    const v = row.step(this.settingsValue, dir, wrap);
    this.settingsValue = v;
    this.actions.settingsChanged(v);
    this.nav.refresh();
  }

  private makeControls(): Screen {
    const s = this.screen('screen-controls');
    const render = () => {
      s.replaceChildren(el('h2', '', 'Controls'));
      const table = el('div', 'controls-table');
      if (this.nav.touch) table.append(...touchHelp());
      table.append(el('div', 'th', 'Action'), el('div', 'th', 'Key'), el('div', 'th', 'Alt key'), el('div', 'th', 'Pad'));
      const actions = [...new Set<string>([...KEY_ACTIONS, ...PAD_ACTIONS])];
      for (const a of actions) {
        table.append(el('div', 'td label', ACTION_LABELS[a as KeyAction]));
        for (let slot = 0; slot < KEY_SLOTS; slot++) {
          if ((KEY_ACTIONS as string[]).includes(a)) {
            const ka = a as KeyAction;
            const capturing = this.captureState?.kind === 'key' && this.captureState.action === ka && this.captureState.slot === slot;
            const b = button(capturing ? 'Press a key…' : keyLabel(this.prefs.keys[ka][slot]) || '—', () => this.startCapture({ kind: 'key', action: ka, slot }), 'btn cell');
            if (a === 'pause' && slot === 0) b.disabled = true;
            table.append(b);
          } else table.append(el('div', 'td', ''));
        }
        if ((PAD_ACTIONS as string[]).includes(a)) {
          const pa = a as PadAction;
          const capturing = this.captureState?.kind === 'pad' && this.captureState.action === pa;
          const style = this.input.pad.style;
          table.append(button(capturing ? 'Press a button…' : this.prefs.pad[pa].map((b) => padGlyph(b, style)).join(' / ') || '—', () => this.startCapture({ kind: 'pad', action: pa }), 'btn cell'));
        } else table.append(el('div', 'td', a === 'forward' || a === 'back' || a === 'left' || a === 'right' ? 'Left stick' : ''));
      }
      // The gun layout: what the same hands do while a gun is out.
      table.append(el('div', 'th section', 'With a gun in hand'));
      const style = this.input.pad.style;
      const gunActions = [...new Set<string>([...GUN_KEY_ACTIONS, ...GUN_PAD_ACTIONS])];
      for (const a of gunActions) {
        table.append(el('div', 'td label', GUN_ACTION_LABELS[a as GunKeyAction]));
        for (let slot = 0; slot < KEY_SLOTS; slot++) {
          if ((GUN_KEY_ACTIONS as string[]).includes(a)) {
            const ka = a as GunKeyAction;
            const c = this.captureState;
            const capturing = c?.kind === 'gunKey' && c.action === ka && c.slot === slot;
            const b = button(capturing ? 'Press a key…' : keyLabel(this.prefs.gunKeys[ka][slot]) || '—', () => this.startCapture({ kind: 'gunKey', action: ka, slot }), 'btn cell');
            b.dataset.gunKey = `${ka}:${slot}`;
            table.append(b);
          } else table.append(el('div', 'td', ''));
        }
        if ((GUN_PAD_ACTIONS as string[]).includes(a)) {
          const pa = a as GunPadAction;
          const c = this.captureState;
          const capturing = c?.kind === 'gunPad' && c.action === pa;
          const empty = pa === 'grapple' ? `${padGlyph(this.prefs.gunPad.spellModifier[0] ?? 'lb', style)} + ${padGlyph(this.prefs.gunPad.melee[0] ?? 'rb', style)}` : '—';
          const b = button(capturing ? 'Press a button…' : this.prefs.gunPad[pa].map((x) => padGlyph(x, style)).join(' / ') || empty, () => this.startCapture({ kind: 'gunPad', action: pa }), 'btn cell');
          b.dataset.gunPad = pa;
          table.append(b);
        } else table.append(el('div', 'td', ''));
      }
      const foot = el('div', 'list row');
      foot.append(
        button('Reset to defaults', () => {
          this.prefs = defaultControlPrefs();
          this.note = 'Controls reset.';
          this.actions.controlsChanged(this.prefs);
          this.nav.refresh();
        }),
        button('Back', () => this.nav.pop()),
      );
      const how = this.nav.touch
        ? 'To change the keys and buttons, connect a keyboard or a gamepad and use it here.'
        : 'Select a slot, then press the key or button. Esc cancels; Delete clears a key.';
      s.append(table, el('p', 'note', this.note || how), foot);
    };
    return { el: s, render, capturing: () => this.captureState !== null || this.captureJustEnded };
  }

  private startCapture(c: NonNullable<Menus['captureState']>): void {
    // A finger has no key to press for it: the keyboard or the pad that has one starts it.
    if (this.nav.touch) return;
    this.captureState = c;
    this.captureTimer = 0;
    this.captureStarting = true;
    setTimeout(() => (this.captureStarting = false), 0);
    this.note = c.kind === 'key' || c.kind === 'gunKey'
      ? 'Press a key or mouse button for this action.'
      : c.kind === 'gunPad' && GUN_PAD_OPTIONAL.has(c.action)
        ? 'Press a pad button for this action. Delete takes the button off; wait to cancel.'
        : 'Press a pad button for this action (or wait to cancel).';
    this.nav.refresh();
  }

  private endCapture(note: string): void {
    this.captureState = null;
    this.captureJustEnded = true;
    setTimeout(() => (this.captureJustEnded = false), 0);
    this.note = note;
    this.nav.refresh();
  }

  private onCaptureKey(code: string, e: KeyboardEvent | MouseEvent): void {
    const c = this.captureState;
    if (!c || this.captureStarting) return;
    e.preventDefault();
    e.stopPropagation();
    if (code === 'Escape') return this.endCapture('Cancelled.');
    if (c.kind === 'gunPad') {
      if (code !== 'Delete' && code !== 'Backspace') return;
      const r = clearGunPad(this.prefs, c.action);
      if (r.ok) this.applyPrefs(r.prefs);
      return this.endCapture(r.ok ? 'Button cleared.' : r.reason);
    }
    if (c.kind === 'gunKey') {
      const clear = code === 'Delete' || code === 'Backspace';
      const r = clear ? clearGunKey(this.prefs, c.action, c.slot) : bindGunKey(this.prefs, c.action, c.slot, code);
      if (r.ok) this.applyPrefs(r.prefs);
      return this.endCapture(r.ok ? (clear ? 'Key cleared.' : r.swapped ? `Swapped with ${GUN_ACTION_LABELS[r.swapped]}.` : 'Saved.') : r.reason);
    }
    if (c.kind !== 'key') return;
    if (code === 'Delete' || code === 'Backspace') {
      const r = clearKey(this.prefs, c.action, c.slot);
      if (r.ok) this.applyPrefs(r.prefs);
      return this.endCapture(r.ok ? 'Key cleared.' : r.reason);
    }
    const r = bindKey(this.prefs, c.action, c.slot, code);
    if (r.ok) this.applyPrefs(r.prefs);
    this.endCapture(r.ok ? (r.swapped ? `Swapped with ${ACTION_LABELS[r.swapped]}.` : 'Saved.') : r.reason);
  }

  /** Once per frame while the controls screen is up: pad rebinding and the capture timeout. */
  frame(dt: number, pad: GamepadInput): void {
    const c = this.captureState;
    if (!c) return;
    this.captureTimer += dt;
    if (this.captureTimer > 6) return this.endCapture('Timed out.');
    if (c.kind !== 'pad' && c.kind !== 'gunPad') return;
    // The A that started this capture is still this frame's press: wait for the next one.
    if (this.captureStarting) return;
    pad.update();
    for (const b of PAD_BUTTONS) {
      if (b === 'home' || !pad.wasPressed([b])) continue;
      if (c.kind === 'gunPad') {
        const r = bindGunPad(this.prefs, c.action, b);
        if (r.ok) this.applyPrefs(r.prefs);
        return this.endCapture(r.ok ? (r.swapped ? `Swapped with ${GUN_ACTION_LABELS[r.swapped]}.` : 'Saved.') : r.reason);
      }
      const r = bindPad(this.prefs, c.action, b);
      if (r.ok) this.applyPrefs(r.prefs);
      return this.endCapture(r.ok ? (r.swapped ? `Swapped with ${ACTION_LABELS[r.swapped]}.` : 'Saved.') : r.reason);
    }
  }

  private applyPrefs(p: ControlPrefs): void {
    this.prefs = p;
    this.actions.controlsChanged(p);
  }
}
