import { HUB_ITEMS_NAME } from '../hub/config';
import type { HubItems, ItemRow, WearResult } from '../hub/items';
import { touchBack, type MenuNav, type Screen } from './MenuNav';
import './hubItems.css';

/** The visit is over. */
const ENDED = 'Your visit from the hub is over. Sign in again to change your items.';

/** Why a change was not saved, or is not known to be. */
const NOT_SAVED: Readonly<Record<Exclude<WearResult, 'saved'>, string>> = {
  'not-owned': 'Not changed. The hub says you do not have this one.',
  'bad-slot': 'Not changed. The hub says this cannot be worn here.',
  stale: 'Not changed. Your items were changed somewhere else meanwhile. Try again.',
  ended: `Not changed. ${ENDED}`,
  'too-many': 'Not changed. That was too fast. Wait a moment and try again.',
  later: 'Not changed. The hub is being worked on. Try again later.',
  refused: 'Not changed. The hub does not take this change right now.',
  'no-answer': 'The hub did not answer, so this may or may not be saved. Try again.',
};

/** The list, or Sign in, came up under a finger or a thumb: what is pressed this soon (ms) was meant for the button before it. */
const ARRIVAL_MS = 400;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

function button(label: string, onClick: () => void, cls = 'btn'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.dataset.nav = '';
  b.addEventListener('click', onClick);
  return b;
}

/** Who the screen is for, as the title has it (src/hub/link.ts, App.signIn). */
export interface ItemsVisitor {
  /** The player's name ('' when nobody is signed in). */
  name(): string;
  /** The words of the title's sign-in button ('': it has none now). */
  signInLabel(): string;
  /** The game's one way out to the sign-in screen: it saves the game in play, or asks, first. */
  signIn(): void;
}

/**
 * The Hub items screen, from the title and the pause menu: what the account has from every game that
 * does something here, how to get the rest, and the player's title. Choosing an owned look puts it on
 * or takes it off, once the hub has saved that. A list that did not load says so and offers another
 * try: it is never shown as an empty one. Where it says to sign in, it has the title's button for it.
 */
export class HubItemsScreen {
  readonly screen: Screen;
  /** What became of the last press, shown in the row it was about. */
  private said: { id: string; text: string } | null = null;
  /** The rows were up at the last drawing, and since when. */
  private rowsUp = false;
  private rowsAt = 0;
  /** The same for the sign-in button. */
  private signInUp = false;
  private signInAt = 0;

  constructor(host: HTMLElement, private readonly nav: MenuNav, private readonly items: HubItems, private readonly visitor: ItemsVisitor) {
    const section = el('section', 'screen rpg');
    section.id = 'screen-hub-items';
    host.append(section);
    this.screen = { el: section, render: () => this.render() };
    items.subscribe(() => this.redraw());
  }

  open(): void {
    this.said = null;
    this.rowsUp = this.signInUp = false;
    this.nav.push(this.screen);
    void this.items.load();
  }

  /** Draw it anew in place. The focus stays on the thing it was on: rows come and go above the Back button. */
  redraw(): void {
    if (this.nav.top !== this.screen) return;
    const on = this.nav.focused()?.dataset.row;
    const waited = !this.rowsUp;
    this.nav.refresh();
    if (waited && this.rowsUp) this.nav.focusWhere((item) => item.dataset.row !== 'sign-in');
    else if (on && this.nav.focused()?.dataset.row !== on) this.nav.focusWhere((item) => item.dataset.row === on);
  }

  private render(): void {
    const { items } = this;
    const rows = items.rows();
    if (rows.length && !this.rowsUp) this.rowsAt = performance.now();
    this.rowsUp = rows.length > 0;
    // Only where the note asks for it. A guest who is playing makes an account from the title or the pause menu.
    const signIn = items.status === 'signed-out' || items.ended ? this.visitor.signInLabel() : '';
    if (signIn && !this.signInUp) this.signInAt = performance.now();
    this.signInUp = !!signIn;

    const list = el('div', 'list wide');
    if (signIn) list.append(this.plain('sign-in', signIn, () => performance.now() - this.signInAt >= ARRIVAL_MS && this.visitor.signIn()));
    list.append(...rows.map((row) => this.row(row)));
    // Once the visit is over, asking again is no use.
    if (items.status === 'failed' && !items.ended) list.append(this.plain('again', 'Try again', () => void items.load()));
    list.append(this.plain('back', 'Back', () => this.nav.pop()));

    const who = [this.visitor.name(), items.title].filter(Boolean).join(', ');
    const note = el('p', 'note', this.note(rows.length > 0));
    note.setAttribute('role', 'status');
    this.screen.el.replaceChildren(el('h2', '', HUB_ITEMS_NAME), ...(who ? [el('p', 'hub-who', who)] : []), note, list, ...(this.nav.touch ? [touchBack(this.nav)] : []));
  }

  private note(listed: boolean): string {
    const { status, ended } = this.items;
    if (status === 'signed-out') return 'Sign in to see your items.';
    if (ended) return ENDED;
    if (status === 'failed') return listed ? 'The hub did not answer. This is your list from before.' : 'Your items did not load. Nothing is lost.';
    if (!listed) return status === 'loading' ? 'Loading your items…' : 'No items for this game yet.';
    return 'Won in other games, worn here. They are looks only: they make you no stronger.';
  }

  private plain(id: string, label: string, run: () => unknown): HTMLButtonElement {
    const b = button(label, run);
    b.dataset.row = id;
    return b;
  }

  private row(row: ItemRow): HTMLButtonElement {
    const b = button('', () => void this.choose(row), `btn item-row${row.owned ? '' : ' locked'}`);
    b.dataset.row = row.id;
    const saving = this.items.saving === row.id;
    b.append(el('span', 'name', row.name), el('span', 'price', saving ? 'Saving…' : row.worn ? 'Worn' : row.owned ? 'Yours' : 'Not yet'), el('span', 'blurb', row.does));
    if (!row.owned) b.append(el('span', 'blurb', row.howTo));
    if (row.kind === 'wear' && row.owned) b.setAttribute('aria-pressed', String(row.worn));
    if (this.said?.id === row.id) {
      const said = el('span', 'trait', this.said.text);
      said.setAttribute('role', 'status');
      b.append(said);
    }
    return b;
  }

  private async choose(row: ItemRow): Promise<void> {
    if (performance.now() - this.rowsAt < ARRIVAL_MS || this.items.saving !== null) return;
    // The row itself says how to get it, or where it is worn.
    const said = row.kind !== 'wear' || !row.owned;
    this.said = null;
    if (said) {
      this.said = { id: row.id, text: !row.owned ? 'You do not have this one yet.' : row.kind === 'title' ? 'Choose your title in the plaza.' : 'This one is worn in the other games.' };
      this.redraw();
      return;
    }
    const result = await this.items.toggle(row.id);
    if (result !== 'saved') this.said = { id: row.id, text: NOT_SAVED[result] };
    this.redraw();
  }
}
