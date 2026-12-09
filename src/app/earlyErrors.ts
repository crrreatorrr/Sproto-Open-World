/**
 * The page's errors from boot on, for the hub feedback window, which loads only once play has
 * started (App.startLateLoads). main.ts installs this first. The window adds the last few to a
 * report (FeedbackOptions.errors) and, when it arrives after one, shows its "Something went
 * wrong" prompt for it (`promptFeedback`), as it would have had it been there.
 */

/** How many are kept (the newest). */
const KEEP = 10;

export interface EarlyError {
  message: string;
  stack?: string;
  /** ms since the page started. */
  at: number;
  where?: string;
}

const kept: EarlyError[] = [];
/** How many were kept, and how many of those the feedback window has had a prompt for. */
let recorded = 0;
let prompted = 0;
let replaying = false;
let installed = false;

function record(reason: unknown, where?: string): void {
  const e = reason instanceof Error ? reason : null;
  const entry: EarlyError = { message: String(e ? e.message : reason).slice(0, 300), at: Math.round(performance.now()) };
  if (e?.stack) entry.stack = e.stack.slice(0, 600);
  if (where) entry.where = where;
  kept.push(entry);
  recorded++;
  if (kept.length > KEEP) kept.shift();
}

/** Listen from now on (once). */
export function installEarlyErrors(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (ev) => {
    if (replaying) return;
    record(ev.error ?? ev.message, ev.filename ? `${ev.filename.split('/').pop()}:${ev.lineno}` : undefined);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    if (!replaying) record(ev.reason);
  });
}

/** A failure the game caught itself (a start that failed, ground that timed out): kept like an error. */
export function noteFailure(reason: unknown): void {
  record(reason);
}

/** The kept errors, oldest first. */
export function earlyErrors(): EarlyError[] {
  return kept.slice();
}

/**
 * The feedback window is installed: show its crash prompt for the newest error it hasn't seen.
 * Its prompt is its own error listener, so the error is handed to it as an `error` event.
 */
export function promptFeedback(): void {
  const last = kept[kept.length - 1];
  if (!last || prompted === recorded || typeof window === 'undefined') return;
  prompted = recorded;
  const error = Object.assign(new Error(last.message), last.stack ? { stack: last.stack } : {});
  replaying = true;
  try {
    window.dispatchEvent(new ErrorEvent('error', { error, message: last.message }));
  } finally {
    replaying = false;
  }
}

/** Tests: forget everything. */
export function resetEarlyErrors(): void {
  kept.length = 0;
  recorded = prompted = 0;
}
