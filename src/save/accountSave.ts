import type { ProgressModel } from '@metaverse/hub-sdk/core';
import { stateText } from './keptCopies';
import { SaveError, migrate } from './migrations';
import { SAVE_SCHEMA, type SaveFile } from './schema';

/**
 * A hub account's save (plan §2.8, hub-sdk `createProgressStore`): the same one slot as the browser
 * save, kept per account and in the account's cloud save, so it follows the hub login to any device.
 *
 * Sproto Shooter's progress is a set of unlocks, so its copies merge by union. Here the save is the
 * whole RPG state (position, gear, quests), which cannot be merged field by field: the copy written
 * last on the save's own line wins. `seq` counts the writes on that line. A device that picks up the
 * cloud save and plays on writes higher numbers than the copy it took, so a device whose clock is
 * behind still wins with newer play. `by` tells a copy played on from the other's from one played apart;
 * the slot (slot.ts) asks the player about those before the merge sees them. Ties (two devices playing the same save at once) go to the later
 * `savedAt`, then to a fixed order, so every copy agrees on the same winner.
 *
 * The browser's own save (play outside the hub) stays in `sow.save` (SaveStore.ts) and never moves
 * into an account, as in the other games.
 */
export interface AccountSave {
  /** Writes on this save's line: 0 before the first. */
  seq: number;
  save: SaveFile | null;
  /**
   * A save from a newer build, kept as it came so this build cannot destroy it by merging. It is not
   * loaded; a save this build writes (a higher `seq`) replaces it, as a new game replaces any save.
   */
  future?: Record<string, unknown>;
  /**
   * A save this build cannot read (it fails migration), kept as it came instead of reading as no
   * save, so it is not silently wiped: the title says so, and the slot backs it up locally before a
   * new game replaces it. Any readable copy wins over it.
   */
  damaged?: Record<string, unknown>;
  /**
   * What this copy is made of (QA APP-04, APP-05): each browser that wrote on this line and the `seq`
   * of its last write, the latest last. A copy whose `by` covers another's was played on from it; when
   * neither covers the other the two were played apart, which `seq` alone can't tell. Optional: a
   * copy an older build wrote has none, and an older build ignores it.
   */
  by?: [writer: string, seq: number][];
}

/** The most writers a copy names. One let go can only cause a question, never a silent loss. */
const MAX_WRITERS = 16;

/** The cloud body's own version (not the save schema). */
export const ACCOUNT_SAVE_VERSION = 1;
export const MAX_SEQ = 2 ** 40;

const isTable = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function seqOf(v: unknown): number {
  const n = typeof v === 'number' ? Math.floor(v) : NaN;
  return Number.isFinite(n) ? Math.min(MAX_SEQ, Math.max(0, n)) : 0;
}

function byOf(v: unknown): Pick<AccountSave, 'by'> {
  const ok = Array.isArray(v) && v.length > 0 && v.length <= MAX_WRITERS
    && v.every((e) => Array.isArray(e) && e.length === 2 && typeof e[0] === 'string' && e[0].length <= 32 && Number.isInteger(e[1]) && e[1] >= 0);
  return ok ? { by: v as [string, number][] } : {};
}

export function emptyAccountSave(): AccountSave {
  return { seq: 0, save: null };
}

/** The copy kept as it came (a newer build's, or a damaged one), if any. */
export function unreadBody(v: AccountSave): Record<string, unknown> | null {
  return v.future ?? v.damaged ?? null;
}

/**
 * Anything from storage or the cloud as an AccountSave. A save this build cannot read is kept as it
 * came (`future` or `damaged`), never dropped. Never throws.
 */
export function normalizeAccountSave(raw: unknown): AccountSave {
  if (!isTable(raw)) return emptyAccountSave();
  const seq = seqOf(raw.seq);
  // The cloud body carries any save in `save`; the local copy keeps an unread one in `future` or `damaged`.
  const body = isTable(raw.save) ? raw.save : isTable(raw.future) ? raw.future : raw.damaged;
  if (!isTable(body)) return { seq, save: null };
  const by = byOf(raw.by);
  if (typeof body.schema === 'number' && body.schema > SAVE_SCHEMA) return { seq, save: null, future: body, ...by };
  try {
    return { seq, save: migrate(body), ...by };
  } catch (err) {
    if (!(err instanceof SaveError)) console.warn('[save] account save unreadable', err);
    return { seq, save: null, damaged: body, ...by };
  }
}

/**
 * Order: a save (this build's or a newer one's) over a damaged one over none, then `seq`, then
 * `savedAt` (the newer-written copy), then the text itself (for a fixed winner).
 */
function rank(v: AccountSave): [number, number, string, string] {
  const has = v.save || v.future ? 2 : v.damaged ? 1 : 0;
  const kept = unreadBody(v);
  const at = v.save ? v.save.savedAt : typeof kept?.savedAt === 'string' ? kept.savedAt : '';
  return [has, v.seq, at, JSON.stringify(v.save ?? kept ?? null)];
}

function compare(a: AccountSave, b: AccountSave): number {
  const x = rank(a);
  const y = rank(b);
  for (let i = 0; i < x.length; i++) {
    if (x[i] < y[i]) return -1;
    if (x[i] > y[i]) return 1;
  }
  return 0;
}

/** The winning copy. A maximum over a total order: commutative, associative and idempotent. */
export function mergeAccountSave(a: AccountSave, b: AccountSave): AccountSave {
  return compare(a, b) >= 0 ? a : b;
}

/** The cloud body: `{ v, seq, save, by? }`, a few KB (the hub allows 16 KB). */
export function accountSaveCloudBody(value: AccountSave): Record<string, unknown> {
  const save = value.save ?? unreadBody(value);
  return save ? { v: ACCOUNT_SAVE_VERSION, seq: value.seq, save, ...(value.by ? { by: value.by } : {}) } : { v: ACCOUNT_SAVE_VERSION, seq: value.seq };
}

export const ACCOUNT_SAVE_MODEL: ProgressModel<AccountSave> = Object.freeze({
  empty: emptyAccountSave,
  normalize: normalizeAccountSave,
  merge: mergeAccountSave,
  toCloud: accountSaveCloudBody,
  // The local copy is stored in the same form.
});

/** Which progress a copy holds, whatever its `seq`: '-' for none. */
export function copyId(v: AccountSave): string {
  const body = v.save ?? unreadBody(v);
  if (!body) return '-';
  const p = (isTable(body.player) ? body.player : {}) as { level?: unknown; xp?: unknown; sprouts?: unknown };
  return typeof body.savedAt === 'string' ? [body.savedAt, p.level, p.xp, p.sprouts].join('|') : stateText(body);
}

/** A copy's writers. One without a stamp (an older build's) stands as its own single writer. */
function writers(v: AccountSave): [string, number][] {
  if (v.by) return v.by;
  const id = copyId(v);
  if (id === '-') return [];
  let h = 5381;
  let g = 52711;
  for (let i = 0; i < id.length; i++) {
    h = Math.imul(h, 33) ^ id.charCodeAt(i);
    g = Math.imul(g, 31) ^ id.charCodeAt(i);
  }
  return [[`~${(h >>> 0).toString(36)}${(g >>> 0).toString(36)}`, 1]];
}

function covers(a: AccountSave, b: AccountSave): boolean {
  const have = new Map(writers(a));
  return writers(b).every(([w, n]) => (have.get(w) ?? -1) >= n);
}

/**
 * How this browser's copy stands to the cloud's: the `same`, `ahead` (played on from it), `behind`,
 * or `split` (both were played on from an older one, or never met). `unsynced`: this copy has writes
 * the cloud never confirmed; it decides only where an older build's copy has no stamp to go by.
 */
export function standing(ours: AccountSave, theirs: AccountSave, unsynced: boolean): 'same' | 'ahead' | 'behind' | 'split' {
  if (copyId(ours) === copyId(theirs)) return 'same';
  const ahead = covers(ours, theirs);
  const behind = covers(theirs, ours);
  if (ahead && behind) return stateText(ours.save ?? {}) === stateText(theirs.save ?? {}) ? 'ahead' : 'split';
  if (ahead) return 'ahead';
  if (behind) return 'behind';
  return unsynced || (ours.by && theirs.by) ? 'split' : 'behind';
}

/** The next copy after writing `save`: one more write on this line, by `writer` (a browser's id). */
export function nextAccountSave(current: AccountSave, save: SaveFile, writer?: string): AccountSave {
  const seq = Math.min(MAX_SEQ, current.seq + 1);
  if (!writer) return { seq, save, ...(current.by ? { by: current.by } : {}) };
  return { seq, save, by: [...writers(current).filter(([w]) => w !== writer), [writer, seq] as [string, number]].slice(-MAX_WRITERS) };
}
