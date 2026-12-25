import type { HubSdk, InitResult } from '@metaverse/hub-sdk/core';
import { readLook, usableHere, type Inventory, type ItemDef, type Look } from '@metaverse/hub-sdk/inventory';
import { HUB_GAME_ID } from './config';

/**
 * The account's items from every game: what is worn here, and the list behind the Hub items screen
 * (src/ui/hubItems.ts). The hub owns all of it and answers when it can. Nothing in here reaches the
 * simulation or the save, and nothing in the game waits for it: what is worn comes with the visit's
 * `init`, and the list is asked for when the screen opens.
 *
 * A list that did not load is `failed`, never an empty one: the last good copy stays in use.
 */
export type ItemsStatus = 'signed-out' | 'loading' | 'ready' | 'failed';

/**
 * What became of a change. `saved`, a refusal by the hub (`later`: maintenance, `refused`: one this
 * game has no words for), or `no-answer`: nobody knows whether it was saved.
 */
export type WearResult = 'saved' | 'not-owned' | 'bad-slot' | 'stale' | 'ended' | 'too-many' | 'later' | 'refused' | 'no-answer';

/** Both kinds of refusal: a `reason` in the answer, and the code of an error. */
const REFUSED: Readonly<Record<string, WearResult>> = {
  not_owned: 'not-owned',
  bad_slot: 'bad-slot',
  bad_target: 'bad-slot',
  wrong_game: 'bad-slot',
  stale_seq: 'stale',
  rate_limited: 'too-many',
  maintenance: 'later',
  no_session: 'ended',
  session_closed: 'ended',
  session_expired: 'ended',
  session_superseded: 'ended',
  not_game_session: 'ended',
  unauthorized: 'ended',
};

/** One line of the screen. */
export interface ItemRow {
  id: string;
  name: string;
  /** Worn in this game, a title (worn in the plaza), or this game's own reward that other games use. */
  kind: 'wear' | 'title' | 'reward';
  owned: boolean;
  worn: boolean;
  /** What it does, or where it is used. */
  does: string;
  howTo: string;
}

/** The calls of the hub SDK for items. A test passes a stand-in. */
export type ItemsApi = Pick<HubSdk, 'getInventory' | 'equipItem'>;

export class HubItems {
  /** The last list that did load. It stays when a later one does not. */
  inventory: Inventory | null = null;
  status: ItemsStatus;
  /** The item being put on or taken off, until the hub has answered. */
  saving: string | null = null;
  /** The hub said that this visit is over. What is worn stays on for as long as the page is open. */
  ended = false;
  private look: Look;
  /** Every change and every read has its own number: an older answer that comes late is dropped. */
  private stamp = 0;
  private readonly listeners = new Set<() => void>();

  /** `init`: this visit's answer, or null when nobody is signed in. */
  constructor(private readonly api: ItemsApi, init: Pick<InitResult, 'worn'> | null) {
    this.status = init ? 'loading' : 'signed-out';
    this.look = readLook(init?.worn);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** What is worn in a slot (null: nothing). The hub has put this game's own choice over the plaza's. */
  worn(slot: string): string | null {
    const id = this.look[slot];
    if (!id) return null;
    const def = this.inventory?.defs.get(id);
    return def && !this.mayShow(def) ? null : id;
  }

  /** The title worn in the plaza, by name ('': none, or the list has not come yet: a visit starts with its id only). */
  get title(): string {
    return this.inventory?.defs.get(this.worn('title') ?? '')?.name ?? '';
  }

  owns(id: string): boolean {
    return this.inventory?.items.some((item) => item.id === id) ?? false;
  }

  /**
   * What the screen lists: everything with a use in this game, then this game's own reward, then the
   * titles. Not in it: 18+ things without the account's yes, and what is not out yet or gone.
   */
  rows(): ItemRow[] {
    const rows: ItemRow[] = [];
    const defs = [...(this.inventory?.defs.values() ?? [])].filter((def) => def.status === 'live' && this.mayShow(def)).sort((a, b) => a.sort - b.sort);
    for (const def of defs) {
      const use = usableHere(def, HUB_GAME_ID, false);
      const kind = use ? 'wear' : def.uses.hub?.slot === 'title' ? 'title' : def.sourceGame === HUB_GAME_ID ? 'reward' : null;
      if (!kind) continue;
      const slot = kind === 'title' ? 'title' : use?.slot;
      rows.push({
        id: def.id, name: def.name, kind, owned: this.owns(def.id), worn: !!slot && this.worn(slot) === def.id,
        does: use ? use.text : kind === 'title' ? 'A title. Titles are chosen in the plaza.' : this.usedIn(def), howTo: def.howTo,
      });
    }
    const order = ['wear', 'reward', 'title'];
    return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  }

  /**
   * Ask the hub for the list. The last copy stays in use meanwhile, and if this fails. A visit that is
   * over may still read it, and needs it only once: nothing changes any more. Never rejects.
   */
  async load(): Promise<void> {
    if (this.status === 'signed-out' || (this.ended && this.inventory) || this.saving !== null) return;
    const stamp = ++this.stamp;
    this.status = 'loading';
    this.tell();
    const inventory = await this.read();
    if (stamp === this.stamp) this.take(inventory);
  }

  /** Put a thing on, or take it off when it is worn. It is worn once the hub has saved that. */
  async toggle(id: string): Promise<WearResult> {
    const slot = this.inventory?.defs.get(id)?.uses[HUB_GAME_ID]?.slot;
    if (!slot || !this.owns(id)) return 'not-owned';
    if (this.saving !== null) return 'too-many';
    if (this.ended || !this.api.equipItem) return 'ended';
    const itemId = this.worn(slot) === id ? null : id;
    const stamp = ++this.stamp;
    this.saving = id;
    this.status = 'ready';
    this.tell();
    let result: WearResult;
    try {
      const answer = await this.api.equipItem({ target: HUB_GAME_ID, slot, itemId });
      result = answer.ok ? 'saved' : (REFUSED[answer.reason ?? ''] ?? 'refused');
      // The hub's own row comes with a refusal too: another device may have changed it.
      if (result !== 'ended') this.wear(answer.slots);
    } catch (err) {
      result = refusalOf(err);
    }
    if (result === 'ended') this.ended = true;
    let inventory: Inventory | null | undefined;
    if (result === 'no-answer' || result === 'not-owned') {
      // Saved, and only the answer was lost? Or is this list an old one? The hub knows.
      inventory = await this.read();
      if (inventory && result === 'no-answer' && (readLook(inventory.shown)[slot] ?? null) === itemId) result = 'saved';
    }
    this.saving = null;
    if (inventory !== undefined && stamp === this.stamp) this.take(inventory);
    else this.tell();
    return result;
  }

  /** The SDK says that the visit is over: as the page loaded, or since (`onSessionState`). */
  end(): void {
    if (this.ended) return;
    this.ended = true;
    this.tell();
  }

  private mayShow(def: ItemDef): boolean {
    return !def.mature || this.inventory?.matureOk === true;
  }

  /** "Used in HPOS10I, Sproto Arcade and the plaza.", for a thing this game gives and does not use. */
  private usedIn(def: ItemDef): string {
    const names = Object.keys(def.uses).filter((t) => t !== 'hub').concat(def.uses.hub ? ['hub'] : []).map((t) => this.inventory?.targetNames[t]).filter((n): n is string => !!n);
    const last = names.pop();
    return last ? `Not worn here. Used in ${names.length ? `${names.join(', ')} and ` : ''}${last}.` : 'Not worn here.';
  }

  /**
   * The list, or null when there is none to trust: no answer, one without a catalog, or one with nothing
   * owned. Every account has the hub's starter things, so that is a read that failed, or no session.
   */
  private async read(): Promise<Inventory | null> {
    try {
      const inventory = await this.api.getInventory?.();
      return inventory && inventory.defs.size > 0 && inventory.items.length > 0 ? inventory : null;
    } catch (err) {
      if (REFUSED[codeOf(err)] === 'ended') this.ended = true;
      console.warn('[items] the hub items did not load', err);
      return null;
    }
  }

  private take(inventory: Inventory | null): void {
    if (inventory) {
      this.inventory = inventory;
      this.look = readLook(inventory.shown);
    }
    this.status = inventory ? 'ready' : 'failed';
    this.tell();
  }

  /** This game's own row after a change. A slot it does not name still shows what is worn in the plaza. */
  private wear(slots: Readonly<Record<string, string | null>>): void {
    const kept = Object.entries(this.look).filter(([slot]) => !(slot in slots));
    this.look = { ...Object.fromEntries(kept), ...readLook(slots) };
  }

  private tell(): void {
    for (const fn of this.listeners) fn();
  }
}

function codeOf(err: unknown): string {
  return String((err as { code?: unknown } | null)?.code ?? '');
}

/** Only a code in the hub's own answer says that nothing was changed. A request that failed on its way may have been done. */
function refusalOf(err: unknown): WearResult {
  const code = codeOf(err);
  const onItsWay = !code || code === 'timeout' || code === 'rpc_failed' || (err as { status?: number }).status !== undefined;
  return REFUSED[code] ?? (onItsWay ? 'no-answer' : 'refused');
}
