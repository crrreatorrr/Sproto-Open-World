/**
 * What hub SDK 0.17.0 adds for items that count in several games, as far as this game uses it. The
 * vendored 0.16.1 has none of it: every call is optional here and callers check for the member, so
 * with it no button shows and nothing is worn. Once 0.17.0 is vendored, the types and `usableHere` of
 * `@metaverse/hub-sdk/inventory` replace this file.
 */

/** How an item is used at one place. A perk changes play; a look never does. */
export interface ItemUse {
  /** What it is worn in there, or null when it is not worn. */
  slot: string | null;
  kind: 'look' | 'perk' | 'key';
  text: string;
}

/** One row of the hub's catalog, for every game. It is not filtered: 18+ rows are marked `mature`. */
export interface ItemDef {
  id: string;
  name: string;
  /** The game that gives it, or `hub`. */
  sourceGame: string;
  howTo: string;
  uses: Readonly<Partial<Record<string, ItemUse>>>;
  mature: boolean;
  status: 'live' | 'unreleased' | 'retired';
  sort: number;
}

/** Slot to item id. */
export type Look = Readonly<Record<string, string>>;

export interface Inventory {
  defs: ReadonlyMap<string, ItemDef>;
  /** A place's name as players read it, `hub` included. */
  targetNames: Readonly<Record<string, string>>;
  /** The account's own yes to 18+ things. */
  matureOk: boolean;
  items: readonly { id: string }[];
  /** What this game shows now: the server has put its own choice over the plaza's. */
  shown: Look;
}

export interface EquipAnswer {
  ok: boolean;
  /** The game's own row as the hub has it now, also after a refusal. Null: empty on purpose. */
  slots: Readonly<Record<string, string | null>>;
  reason?: string;
}

/** The new calls, on the SDK this page has (`HubLink.api`). */
export interface ItemsApi {
  supports?(feature: 'items.v1'): boolean;
  getInventory?(): Promise<Inventory>;
  equipItem?(input: { target: string; slot: string; itemId: string | null }): Promise<EquipAnswer>;
  onSessionState?(listener: (state: { status: string }) => void): () => void;
}

/** The hub and this SDK have items to show: with a visit the hub must say so, without one the screen asks to sign in. */
export function hasHubItems(api: ItemsApi | null | undefined, signedIn: boolean): boolean {
  if (typeof api?.getInventory !== 'function') return false;
  return !signedIn || api.supports?.('items.v1') === true;
}

const ID = /^[a-z0-9_]{1,48}$/;

/** Slot to item id, from an answer nobody has checked. Anything else in it is dropped. */
export function readLook(value: unknown): Look {
  const out: Record<string, string> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [slot, id] of Object.entries(value)) if (ID.test(slot) && typeof id === 'string' && ID.test(id)) out[slot] = id;
  return out;
}

/** How `target` uses the item, or null: no use there, or a perk in play that counts for others too. */
export function usableHere(def: ItemDef | undefined, target: string, competitive: boolean): ItemUse | null {
  const use = def?.uses[target];
  return use && !(competitive && use.kind === 'perk') ? use : null;
}
