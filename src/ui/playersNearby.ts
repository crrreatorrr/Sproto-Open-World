import { PLAYERS_NEARBY } from '../hub/config';
import { REPORT_REASONS, type Answer, type Refusal, type ReportReason } from '../hub/social';
import type { Neighbours } from '../net/presence/neighbours';
import { labelOf } from '../net/presence/protocol';
import type { Seen } from '../net/presence/seen';
import { ARRIVAL_MS, touchBack, type MenuNav, type Screen } from './MenuNav';
import './playersNearby.css';

/* ------------------------------------------------------------------- words */

/** The visit is over. */
const ENDED = 'Your visit from the hub is over. Sign in again to ask, block or report somebody.';
const NEEDS_ACCOUNT = 'You play as a guest, and guests cannot have friends. You need an account for that.';

/** Why the hub did not do it. `limit` and `unknown` have words of their own below. */
const WHY: Readonly<Record<Exclude<Refusal, 'limit' | 'unknown'>, string>> = {
  ended: 'Your visit from the hub is over. Sign in again first.',
  off: 'The hub has this switched off right now.',
  later: 'The hub is being worked on. Try again later.',
  guest: NEEDS_ACCOUNT,
  gone: 'The hub does not find an account for this player.',
  self: 'That is you.',
  muted: 'You cannot send friend requests right now.',
  blocked: 'You blocked this player. Unblock them in the plaza first.',
  'friends-full': 'Your friends list is full. Make room in the plaza first.',
  'requests-full': 'Too many of your requests are still waiting. Take one back in the plaza first.',
  'blocks-full': 'Your block list is full. Unblock someone in the plaza first.',
  'not-reportable': 'This player cannot be reported.',
  refused: 'The hub does not take it right now.',
};

/** Another call is still on its way. */
const WAIT = 'The hub has not answered the last one yet. Try again in a moment.';

/** Said first when the hub did not do it, and when nobody knows whether it did. */
const NOT_DONE = {
  friends: { no: 'No request was sent.', unknown: 'The hub did not confirm it: your request may or may not have been sent. Try again.' },
  block: { no: 'Not blocked.', unknown: 'The hub did not confirm it: they may or may not be blocked. Try again.' },
  report: { no: 'Not sent.', unknown: 'The hub did not confirm it: your report may or may not have been sent. Try again.' },
} as const;

/** How long to wait, in words. */
export function waitText(ms: number): string {
  const seconds = Math.max(1, Math.ceil(ms / 1000)), minutes = Math.ceil(seconds / 60);
  if (seconds < 90) return seconds === 1 ? 'a second' : `${seconds} seconds`;
  return minutes < 90 ? `${minutes} minutes` : `${Math.ceil(minutes / 60)} hours`;
}

/** What to say when an answer was not a yes. `now`: ms since 1970. */
export function notDoneText(act: keyof typeof NOT_DONE, answer: Extract<Answer, { ok: false }>, now: number): string {
  const { no, unknown } = NOT_DONE[act];
  if (answer.why === 'unknown') return unknown;
  if (answer.why !== 'limit') return `${no} ${WHY[answer.why]}`;
  // The hub answers the same without a time when it could not look something up.
  if (answer.retryAt === undefined) return `${no} The hub does not take it right now. Wait a while and try again.`;
  return `${no} That was too often. Try again${answer.retryAt > now ? ` in ${waitText(answer.retryAt - now)}` : ''}.`;
}

/** When somebody was last seen. */
export function agoText(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (ms < 3000) return 'Here now';
  if (minutes < 1) return 'Just now';
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}

const SIDE = { ahead: 'ahead of you', left: 'to your left', right: 'to your right', behind: 'behind you' } as const;
/** Several strangers can be of the same class: where they are tells one from the other. */
const whereText = (who: Seen, ago: number): string => (ago < 3000 ? `${Math.max(1, Math.round(who.away))} m ${SIDE[who.side]}` : '');

/* ------------------------------------------------------------------- pages */

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** One button of a page. `id` is what the focus is kept by, and never a user id. */
interface Row {
  id: string;
  name: string;
  /** At the right, and under the name. */
  side?: string;
  about?: string;
  /** What became of the last press. */
  said?: string;
  locked?: boolean;
  /** What a press does now, where the name does not say it. */
  does?: string;
  run(): void;
}
interface Sheet { title: string; note: string; rows: Row[] }

const BACK = 'back';

/** A row's button. It stays the same one while its row is there: redrawing never takes a press away. */
class RowButton {
  readonly el = el('button', 'btn item-row');
  private readonly parts: Record<'name' | 'side' | 'about' | 'said', HTMLElement>;
  private row: Row | null = null;
  private index = -1;
  /** Since when it stands where it stands and does what it does (ms). */
  since = 0;

  constructor(press: (row: Row, since: number) => void) {
    this.el.type = 'button';
    this.el.dataset.nav = '';
    this.parts = { name: el('span', 'name'), side: el('span', 'price'), about: el('span', 'blurb'), said: el('span', 'trait') };
    this.parts.said.setAttribute('role', 'status');
    this.el.append(this.parts.name, this.parts.side, this.parts.about, this.parts.said);
    this.el.addEventListener('click', () => this.row && press(this.row, this.since));
  }

  show(row: Row, index: number): void {
    if (this.row?.name !== row.name || this.row.does !== row.does || this.index !== index) this.since = performance.now();
    this.row = row;
    this.index = index;
    this.el.dataset.row = row.id;
    this.el.classList.toggle('locked', !!row.locked);
    for (const [part, text] of [['name', row.name], ['side', row.side], ['about', row.about], ['said', row.said]] as const) setText(this.parts[part], text ?? '');
  }
}

function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
  e.hidden = !text;
}

/** One screen of rows, drawn again in place. */
class Page {
  readonly screen: Screen;
  private readonly title = el('h2');
  private readonly note = el('p', 'note');
  private readonly list = el('div', 'list wide');
  private readonly buttons = new Map<string, RowButton>();
  /** It comes up, from the menu below it or from under another one, and since when it is up. */
  private comes = true;
  private cameAt = 0;

  constructor(host: HTMLElement, private readonly nav: MenuNav, id: string, private readonly sheet: () => Sheet, onClose?: () => void) {
    const section = el('section', 'screen rpg players');
    section.id = id;
    this.note.setAttribute('role', 'status');
    section.append(this.title, this.note, this.list, touchBack(nav));
    host.append(section);
    this.screen = { el: section, render: () => this.render(), onClose };
  }

  get up(): boolean {
    return this.nav.top === this.screen;
  }

  remove(): void {
    this.screen.el.remove();
  }

  open(): void {
    this.comes = true;
    this.nav.push(this.screen);
  }

  /** The page over it has closed. */
  uncovered(): void {
    this.comes = true;
  }

  /** Something has changed. */
  redraw(): void {
    if (!this.up) return;
    const { rows } = this.sheet(), ids = [...this.buttons.keys()];
    // The same buttons with other words need no more, also under a finger.
    if (rows.length === ids.length && rows.every((row) => this.buttons.has(row.id))) this.paint();
    else this.nav.refresh();
  }

  private render(): void {
    const on = this.comes ? undefined : this.nav.focused()?.dataset.row;
    if (this.comes) this.cameAt = performance.now();
    this.comes = false;
    this.paint();
    // The navigation goes by the number of a row. The focus stays on what it was on.
    if (on) queueMicrotask(() => this.up && this.nav.focused()?.dataset.row !== on && this.nav.focusWhere((item) => item.dataset.row === on));
  }

  private paint(): void {
    const { title, note, rows } = this.sheet(), { list, buttons } = this;
    setText(this.title, title);
    setText(this.note, note);
    const ids = new Set(rows.map((row) => row.id));
    for (const [id, button] of buttons) {
      if (ids.has(id)) continue;
      button.el.remove();
      buttons.delete(id);
    }
    rows.forEach((row, i) => {
      let button = buttons.get(row.id);
      if (!button) buttons.set(row.id, (button = new RowButton((now, since) => this.press(now, since))));
      button.show(row, i);
      const there = list.children[i];
      if (there !== button.el) list.insertBefore(button.el, there ?? null);
    });
  }

  /** What has just come up under a finger was not what it meant. The way back always works. */
  private press(row: Row, since: number): void {
    if (row.id === BACK || performance.now() - Math.max(since, this.cameAt) >= ARRIVAL_MS) row.run();
  }
}

/* ------------------------------------------------------------------ screen */

/** People who come while the list is open are added below, up to this many rows. */
const ROWS_MAX = 20;

/** Somebody who was forgotten and came again has a new entry. */
const same = (a: Seen | null | undefined, b: Seen): boolean => a?.u === b.u;

/**
 * The screen "Players nearby" of the pause menu: the last people seen here, and for each of them Hide
 * for today, Ask to be friends, Block and Report. It says what the hub has answered and never more, and
 * it never shows a user id. While the list is open everybody stays where they are in it.
 */
export class PlayersNearby {
  private readonly list: Page;
  private readonly person: Page;
  private readonly ask: Page;
  /** It is in use, perhaps under one of the other two. */
  private isOpen = false;
  private over = false;
  /** The rows of the open list, each with a number of its own to tell it by. */
  private rows: Seen[] = [];
  private who: Seen | null = null;
  private question: 'friends' | 'block' | 'report' = 'friends';
  /** The reason of a report that was pressed once: the next press sends it. */
  private picked: ReportReason | null = null;
  /** What became of the last press, in the row it was about. */
  private said: { who: Seen; row: string; text: string } | null = null;

  /** `tell`: a short text over whatever is up (`Hud.toast`), for an answer that comes after the screen is left. */
  constructor(host: HTMLElement, private readonly nav: MenuNav, private readonly people: Neighbours, private readonly calls: { readonly isGuest: boolean; readonly ended: boolean }, private readonly tell: (text: string) => void) {
    this.list = new Page(host, nav, 'screen-players', () => this.listSheet(), () => this.left());
    this.person = new Page(host, nav, 'screen-player', () => this.personSheet(), () => this.list.uncovered());
    this.ask = new Page(host, nav, 'screen-player-ask', () => this.askSheet(), () => this.person.uncovered());
  }

  open(): void {
    if (this.over) return;
    this.isOpen = true;
    this.rows = this.people.list();
    this.list.open();
  }

  /** Its player is gone: it does not open again. Nobody is taken out of it. */
  close(): void {
    this.over = true;
    this.update();
    if (!this.isOpen) this.left();
  }

  private left(): void {
    this.isOpen = false;
    if (this.over) for (const page of [this.list, this.person, this.ask]) page.remove();
  }

  /** Now and then while the game goes on behind it: who is here, and how long ago the others were. */
  update(): void {
    if (!this.list.up && !this.person.up) return;
    for (const who of this.people.list()) {
      const i = this.rows.findIndex((row) => same(row, who));
      if (i >= 0) this.rows[i] = who;
      else if (this.rows.length < ROWS_MAX) this.rows.push(who);
      if (same(this.who, who)) this.who = who;
    }
    this.list.redraw();
    this.person.redraw();
  }

  private listSheet(): Sheet {
    const { people, rows } = this;
    return {
      title: PLAYERS_NEARBY,
      note: this.calls.ended ? ENDED : rows.length ? 'The last players you saw here.' : 'You have not seen another player here yet.',
      rows: [
        ...rows.map((who, i): Row => {
          const ago = people.ago(who);
          return { id: `player-${i}`, name: labelOf(who.c, who.name), side: agoText(ago), about: [this.state(who), whereText(who, ago)].filter(Boolean).join(' · '), run: () => this.look(who) };
        }),
        this.back('Back'),
      ],
    };
  }

  private state(who: Seen): string {
    const { people } = this, hidden = people.hidden(who);
    return people.isBlocked(who) ? 'Blocked' : [people.isFriend(who) ? 'Your friend' : '', hidden === 'today' ? 'Hidden for today' : hidden ? 'Hidden' : ''].filter(Boolean).join(' · ');
  }

  private look(who: Seen): void {
    this.who = who;
    this.said = null;
    this.person.open();
  }

  private personSheet(): Sheet {
    const who = this.who!, { people } = this, blocked = people.isBlocked(who), hidden = people.hidden(who), ago = people.ago(who);
    const busy = people.busy?.u === who.u ? people.busy.act : null;
    const { said: last } = this, said = (row: string) => (last && same(last.who, who) && last.row === row ? last.text : '');
    const rows: Row[] = [];
    if (!blocked) {
      rows.push(hidden
        ? { id: 'hide', name: 'Show again', about: hidden === 'today' ? 'You do not see them on this device until tomorrow.' : 'You do not see them while this page is open.', said: said('hide'), run: () => this.show(who) }
        : { id: 'hide', name: 'Hide for today', about: 'You do not see them on this device until tomorrow. They still see you.', said: said('hide'), run: () => this.hide(who) });
    }
    const asks = !blocked && (!people.isFriend(who) || said('friends'));
    if (asks) {
      const guest = this.calls.isGuest, sent = people.wasAsked(who), done = people.isFriend(who);
      rows.push({
        id: 'friends', name: 'Ask to be friends', side: busy === 'friends' ? 'Asking…' : done ? 'Friends' : sent ? 'Sent' : '', locked: guest || sent || done,
        about: guest ? NEEDS_ACCOUNT : "You will both see each other's name.", said: said('friends'),
        run: () => !guest && !sent && !done && this.put('friends'),
      });
    }
    rows.push(
      { id: 'block', name: 'Block', side: busy === 'block' ? 'Blocking…' : blocked ? 'Blocked' : '', locked: blocked, about: blocked ? 'You can unblock them in the plaza.' : 'You will not see each other. You unblock in the plaza.', said: said('block'), run: () => !blocked && this.put('block') },
      { id: 'report', name: 'Report', side: busy === 'report' ? 'Sending…' : '', about: 'Tell the hub what is wrong.', said: said('report'), run: () => this.put('report') },
      this.back('Back'),
    );
    return { title: labelOf(who.c, who.name), note: [agoText(ago), whereText(who, ago), this.state(who)].filter(Boolean).join(' · '), rows };
  }

  /** Ask first. Nothing else goes to the hub while a call is on its way. */
  private put(question: typeof this.question): void {
    if (this.people.busy) return this.say(this.who!, question, WAIT);
    this.question = question;
    this.picked = null;
    this.ask.open();
  }

  private askSheet(): Sheet {
    const who = this.who!, name = labelOf(who.c, who.name);
    switch (this.question) {
      case 'friends':
        return {
          title: 'Ask to be friends?', note: "You will both see each other's name.",
          rows: [{ id: 'yes', name: 'Send request', run: () => this.send(who, 'friends', () => this.people.befriend(who), (a) => (a.friends ? 'You are friends now.' : 'Request sent.')) }, this.back('Not now')],
        };
      case 'block':
        return {
          title: `Block ${name}?`,
          note: `You will not see each other here, and they cannot ask or invite you. They are not told.${this.people.isFriend(who) ? ' You will not be friends any more.' : ''} You can unblock them in the plaza.`,
          rows: [{ id: 'yes', name: 'Block', run: () => this.send(who, 'block', () => this.people.block(who), () => 'Blocked.') }, this.back('Not now')],
        };
      case 'report':
        return {
          title: `Report ${name}`, note: 'What is wrong?',
          rows: [
            ...REPORT_REASONS.map(({ reason, label }): Row => (this.picked === reason
              ? { id: reason, name: label, does: 'send', said: 'Press again to send this report.', run: () => this.send(who, 'report', () => this.people.report(who, reason), () => 'Report sent.') }
              : { id: reason, name: label, run: () => this.pick(reason) })),
            this.back('Back'),
          ],
        };
    }
  }

  private pick(reason: ReportReason): void {
    this.picked = reason;
    this.ask.redraw();
  }

  /** The player has said yes: back to the person, whose row says what becomes of it. */
  private send(who: Seen, act: typeof this.question, call: () => Promise<Answer | null>, done: (answer: Extract<Answer, { ok: true }>) => string): void {
    this.said = null;
    const answered = call();
    this.nav.pop();
    void answered.then((answer) => {
      if (!answer) return;
      const text = answer.ok ? done(answer) : notDoneText(act, answer, Date.now()) + (act === 'block' ? this.stillHidden(who) : '');
      this.say(who, act, text);
    });
  }

  private stillHidden(who: Seen): string {
    return this.people.hidden(who) === 'today' ? ' You do not see them on this device until tomorrow.' : ' You do not see them while this page is open.';
  }

  private hide(who: Seen): void {
    this.say(who, 'hide', this.people.hideToday(who) === 'today' ? 'Hidden for today.' : 'Hidden only while this page is open: this browser keeps nothing for later.');
  }

  private show(who: Seen): void {
    this.people.showAgain(who);
    this.say(who, 'hide', 'Not hidden any more.');
  }

  private say(who: Seen, row: string, text: string): void {
    this.said = { who, row, text };
    if (this.person.up) this.person.redraw();
    if (!this.person.up || !same(this.who, who)) this.tell(`${labelOf(who.c, who.name)}: ${text}`);
  }

  private back(name: string): Row {
    return { id: BACK, name, run: () => this.nav.pop() };
  }
}
