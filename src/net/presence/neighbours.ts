import type { Answer, ReportReason, SocialCalls } from '../../hub/social';
import { dayOf, HiddenToday, type DayStorage } from './hiddenToday';
import type { Person, PresenceRoom } from './room';
import { SeenLog, type Lookout, type Seen } from './seen';

/**
 * The people seen near the player, and what the player does about them: hide, ask to be friends, block
 * and report (the screen is ui/playersNearby.ts). Hiding works on this page alone. The other three are
 * the hub's (hub/social.ts), and only its answer says whether they are done.
 */

export type HubAct = 'friends' | 'block' | 'report';
/** Hidden until the day is over, or for as long as the page is open. */
export type Hidden = 'today' | 'page';

export interface NeighboursOptions {
  room: Pick<PresenceRoom, 'hide' | 'unhide' | 'refresh'>;
  calls: SocialCalls;
  /** The hub account's id, for what is kept on this device. */
  account: string | null;
  /** Tests pass their own. */
  storage?: DayStorage | null;
  now?(): Date;
}

/** How often the page looks whether a new day has begun (ms). */
const DAY_LOOK_MS = 30_000;

export class Neighbours {
  /** The call that is on its way. Nothing else is sent before its answer. */
  busy: { readonly u: string; readonly act: HubAct } | null = null;
  private readonly log = new SeenLog();
  private readonly hiding = new Map<string, Hidden>();
  private readonly blocked = new Set<string>();
  private readonly friends = new Set<string>();
  private readonly asked = new Set<string>();
  private readonly store: HiddenToday;
  private readonly now: () => Date;
  private day: string;
  private nextLook = 0;

  constructor(private readonly options: NeighboursOptions) {
    this.now = options.now ?? (() => new Date());
    this.store = options.storage === undefined ? new HiddenToday(options.account) : new HiddenToday(options.account, options.storage);
    this.day = dayOf(this.now());
    for (const u of this.store.list(this.day)) this.hide(u, 'today');
  }

  /** Once a frame: who is to be seen now, and from where. */
  look(people: readonly Person[], from: Lookout): void {
    const now = this.now();
    this.log.look(people, from, now.getTime());
    if (now.getTime() < this.nextLook) return;
    this.nextLook = now.getTime() + DAY_LOOK_MS;
    const day = dayOf(now);
    if (day === this.day) return;
    this.day = day;
    for (const [u, how] of [...this.hiding]) if (how === 'today') this.unhide(u);
  }

  /** The last ten, the latest first. */
  list(): Seen[] {
    return this.log.sorted();
  }

  /** How long ago somebody was last seen (ms). */
  ago(who: Seen): number {
    return Math.max(0, this.now().getTime() - who.at);
  }

  hidden(who: Pick<Seen, 'u'>): Hidden | null {
    return this.hiding.get(who.u) ?? null;
  }
  isBlocked(who: Seen): boolean {
    return this.blocked.has(who.u);
  }
  /** The room names friends, and nobody else. A block ends a friendship. */
  isFriend(who: Seen): boolean {
    return !this.isBlocked(who) && (who.name !== undefined || this.friends.has(who.u));
  }
  wasAsked(who: Seen): boolean {
    return this.asked.has(who.u);
  }

  /** Do not show them until the day is over. Without storage that is kept, only while this page is open. */
  hideToday(who: Seen): Hidden {
    const how = this.store.add(who.u, this.day) ? 'today' : 'page';
    this.hide(who.u, how);
    return how;
  }

  /** The player has thought better of it. Whom the hub blocks does not come back by this. */
  showAgain(who: Seen): void {
    if (this.isBlocked(who)) return;
    this.store.remove(who.u, this.day);
    this.unhide(who.u);
  }

  /** They are gone from this page at once. When the hub does not do it, they stay so. */
  async block(who: Seen): Promise<Answer | null> {
    if (this.busy) return null;
    if (!this.hiding.has(who.u)) this.hide(who.u, 'page');
    const answer = await this.call(who, 'block', () => this.options.calls.block(who.u));
    if (answer.ok) this.blocked.add(who.u);
    // Perhaps done: then the room should know of it as well.
    if (answer.ok || answer.why === 'unknown') this.options.room.refresh();
    return answer;
  }

  async befriend(who: Seen): Promise<Answer | null> {
    if (this.busy) return null;
    const answer = await this.call(who, 'friends', () => this.options.calls.befriend(who.u));
    if (!answer.ok) return answer;
    if (answer.friends) {
      this.friends.add(who.u);
      this.options.room.refresh();
    } else this.asked.add(who.u);
    return answer;
  }

  async report(who: Seen, reason: ReportReason): Promise<Answer | null> {
    return this.busy ? null : this.call(who, 'report', () => this.options.calls.report(who.u, reason));
  }

  private async call(who: Seen, act: HubAct, send: () => Promise<Answer>): Promise<Answer> {
    this.busy = { u: who.u, act };
    try {
      return await send();
    } finally {
      this.busy = null;
    }
  }

  private hide(u: string, how: Hidden): void {
    this.hiding.set(u, how);
    this.options.room.hide(u);
  }

  private unhide(u: string): void {
    this.hiding.delete(u);
    if (!this.blocked.has(u)) this.options.room.unhide(u);
  }
}
