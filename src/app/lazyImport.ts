/**
 * Loading the code that comes after play has started (App.startLateLoads), so a failed fetch can
 * be got back. A browser keeps a module whose fetch failed as failed for the life of the page:
 * `import()` of it rejects again at once, without asking the server. So a retry imports the same
 * chunk under a fresh URL (a `?retry=` query), which the browser fetches anew. The chunk's own
 * imports keep their URLs, so it shares the modules already loaded.
 *
 * The URL comes from the failure (Chrome and Firefox name the module) or, failing that, from the
 * page's resource timing. If every retry fails (the server is gone, or a new deploy replaced the
 * chunk), `offerReload` shows a small Reload notice: reloading is the only way back then.
 * A stylesheet a lazy chunk brings (Vite preloads it, and remembers a failure too) is retried
 * the same way, under a fresh URL.
 */

export interface LazyImportOptions {
  /** What failed, for the console and the Reload notice ("the menu"). */
  label: string;
  /**
   * The chunk's file-name stem (`lateViews` for `lateViews-<hash>.js`, or `lateViews.ts` on the
   * dev server), to find its URL in resource timing when the error doesn't name it.
   */
  stem: string;
  /** Fresh-URL tries after the first failure (default 3), `delayMs` apart and growing (default 1000). */
  retries?: number;
  delayMs?: number;
  /** Show the Reload notice once every try has failed (default true). */
  offerReload?: boolean;
}

/** `import()` of a URL string: a fresh copy of a module that failed under its first URL. */
let importUrl = (url: string): Promise<unknown> => import(/* @vite-ignore */ url);

/** Tests: import through this instead (a stand-in for the browser's loader). */
export function setImportUrl(fn: (url: string) => Promise<unknown>): void {
  importUrl = fn;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The module URL a failed `import()` names (Chrome: "Failed to fetch dynamically imported module: <url>"). */
export function failedModuleUrl(err: unknown): string | null {
  const text = err instanceof Error ? err.message : String(err);
  const m = /((?:https?|file):\/\/[^\s'"`]+?\.(?:m?js|ts|tsx|css))(?:\?[^\s'"`]*)?(?=[\s'"`]|$)/.exec(text);
  return m ? m[1] : null;
}

/** The last fetch of this chunk in resource timing, when the error didn't name it (Safari). */
function timedUrl(stem: string): string | null {
  if (typeof performance === 'undefined' || !performance.getEntriesByType) return null;
  const hit = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => {
    const file = n.split('?')[0].split('/').pop() ?? '';
    return file === `${stem}.ts` || (file.startsWith(`${stem}-`) && file.endsWith('.js'));
  });
  return hit.length ? hit[hit.length - 1].split('?')[0] : null;
}

/** `url` with a query that no earlier fetch used. */
export function freshUrl(url: string, attempt: number): string {
  return `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}-${Date.now().toString(36)}`;
}

/**
 * `load()` (a plain `() => import('./x')`, which Vite bundles), and if that fails, the same chunk
 * again under fresh URLs. Rejects with the last failure once every try has failed.
 */
export async function lazyImport<T>(load: () => Promise<T>, opts: LazyImportOptions): Promise<T> {
  let err: unknown;
  try {
    return await load();
  } catch (e) {
    err = e;
  }
  const url = failedModuleUrl(err) ?? timedUrl(opts.stem);
  const retries = opts.retries ?? 3;
  const delay = opts.delayMs ?? 1000;
  for (let i = 1; url && !url.endsWith('.css') && i <= retries; i++) {
    console.warn(`[load] ${opts.label} did not load; trying again (${i}/${retries})`, err);
    await wait(delay * i);
    try {
      return (await importUrl(freshUrl(url, i))) as T;
    } catch (e) {
      err = e;
    }
  }
  if (opts.offerReload !== false) offerReload(opts.label);
  throw err;
}

let notice: HTMLElement | null = null;

/** A small notice with a Reload button (once per page): part of the game could not load. */
export function offerReload(label: string): void {
  if (notice || typeof document === 'undefined') return;
  notice = document.createElement('div');
  notice.className = 'lazy-reload';
  notice.setAttribute('role', 'alert');
  const text = document.createElement('span');
  text.textContent = `Part of the game (${label}) could not load. Check your connection, then reload.`;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn';
  button.textContent = 'Reload';
  button.addEventListener('click', () => location.reload());
  notice.append(text, button);
  document.body.appendChild(notice);
}

/** A lazy chunk's stylesheet failed: add it again under a fresh URL, a few times. */
function retryStylesheet(url: string, attempt = 1): void {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = freshUrl(url, attempt);
  link.addEventListener('error', () => {
    link.remove();
    if (attempt < 3) setTimeout(() => retryStylesheet(url, attempt + 1), 1000 * attempt);
  });
  document.head.appendChild(link);
}

// Vite reports a lazy chunk's failed stylesheet here before the chunk loads: take it over, so the
// chunk's code still loads and the styles follow.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (e) => {
    const err = (e as Event & { payload?: unknown }).payload;
    const css = err instanceof Error ? /Unable to preload CSS for (\S+)/.exec(err.message)?.[1] : undefined;
    if (!css) return;
    e.preventDefault();
    retryStylesheet(css);
  });
}
