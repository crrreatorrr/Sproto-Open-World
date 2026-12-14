import type { SoundDef, SoundStatus } from '../api';

/**
 * File format and paths (docs/audio/SOUND_ARCHITECTURE.md §3.5): new files are Opus in Ogg with an
 * AAC (.m4a) twin; the legacy flat folder is Opus in WebM with the same twin.
 */
export interface Formats {
  /** canPlayType('audio/ogg; codecs=opus') is non-empty. */
  ogg: boolean;
  /** canPlayType('audio/webm; codecs=opus') is non-empty. */
  webm: boolean;
}

/** Ask the browser once; without a DOM nothing plays Opus. */
export function detectFormats(): Formats {
  try {
    if (typeof document === 'undefined') return { ogg: false, webm: false };
    const a = document.createElement('audio');
    return { ogg: a.canPlayType('audio/ogg; codecs=opus') !== '', webm: a.canPlayType('audio/webm; codecs=opus') !== '' };
  } catch {
    return { ogg: false, webm: false };
  }
}

/** Statuses whose files are on disk: they play. The rest play their fallback (§3.5). */
const PLAYABLE: ReadonlySet<SoundStatus> = new Set<SoundStatus>(['existing', 'new', 'generated']);
export const hasFiles = (d: Pick<SoundDef, 'status'>): boolean => PLAYABLE.has(d.status);

const pad2 = (i: number): string => String(i).padStart(2, '0');

/** A variant's file stem: `<id>` for one variant, else `<id>_NN` (1-based). */
export const stem = (d: Pick<SoundDef, 'id' | 'variants'>, variant: number): string => (d.variants > 1 ? `${d.id}_${pad2(variant)}` : d.id);

/** The two URLs of a variant, preferred format first. */
export function urlsOf(base: string, d: Pick<SoundDef, 'id' | 'variants' | 'dir'>, variant: number, f: Formats): [string, string] {
  const s = stem(d, variant);
  if (d.dir === 'legacy') {
    const webm = `${base}${s}.webm`, m4a = `${base}${s}.m4a`;
    return f.webm ? [webm, m4a] : [m4a, webm];
  }
  const ogg = `${base}${d.dir}/${s}.ogg`, m4a = `${base}${d.dir}/${s}.m4a`;
  return f.ogg ? [ogg, m4a] : [m4a, ogg];
}

/**
 * The loop of a music def, in buffer seconds, or null to loop the whole buffer (AUDIO_SPEC §9: the
 * real decoded length is the bar grid's truth). It starts after the format's encoder lead-in and ends
 * at the shortest of `lead + bars × beatsPerBar × 60 / bpm`, an explicit `loopEnd` and the decoded
 * buffer's `dur`: a file a few ms short (AAC) or a loopEnd measured shorter than the bars (Frostspine)
 * never loops past its real end.
 */
export function loopOf(d: Pick<SoundDef, 'music'>, ext: string, dur = Infinity): { start: number; end: number } | null {
  const m = d.music;
  if (!m) return null;
  const start = (m.lead as Record<string, number | undefined> | undefined)?.[ext] ?? 0;
  let end = Math.min(dur, m.loopEnd || Infinity);
  if (m.bpm > 0 && m.bars > 0) end = Math.min(end, start + (m.bars * m.beatsPerBar * 60) / m.bpm);
  return end > start && end < Infinity ? { start, end } : null;
}

/** The extension of a URL ('ogg', 'm4a', 'webm'). */
export const extOf = (url: string): string => url.slice(url.lastIndexOf('.') + 1);
