/**
 * The Pacha expansion's placeholder assets (content/expansionAssets.ts: the registry, its glyphs,
 * effects, props and views) load after Play, in their own chunk, named for its entry
 * render/ExpansionPlaceholders.ts (`ExpansionPlaceholders-*`, budgeted on its own in
 * scripts/check-budgets.mjs). This is the only module that may import it, and only dynamically
 * (tests/architecture-placeholders.test.ts). Until it resolves, the views that need it show a stand-in
 * (RpgViews' DeferredView), menus show no icon, and expansion effects are skipped.
 */
type Placeholders = typeof import('./ExpansionPlaceholders');

let loaded: Placeholders | null = null;
let loading: Promise<Placeholders> | null = null;
let failed: ((err: unknown) => void) | null = null;

/**
 * Fetch the chunk: one fetch however often it is called. A failed fetch is retried (importRetrying);
 * if every try fails, the handler `onPlaceholdersFailed` set (App: offer a reload) is told, once,
 * and the promise stays rejected: only a reload can bring the chunk back.
 */
export function loadPlaceholders(): Promise<Placeholders> {
  loading ??= importRetrying(() => import('./ExpansionPlaceholders')).then(
    (m) => (loaded = m),
    (err: unknown) => {
      failed?.(err);
      throw err;
    },
  );
  return loading;
}

/** The chunk once it has loaded, else null. */
export const placeholders = (): Placeholders | null => loaded;

/** Who to tell when the chunk could not load after its retries. */
export function onPlaceholdersFailed(handler: (err: unknown) => void): void {
  failed = handler;
}

/**
 * Import a module, retrying a failed fetch. The browser caches a failed import() for the page's life:
 * the same import() rejects at once, with no new request. So each retry imports the module's URL
 * (from the error, or the page's resource timing) with a fresh `?retry=n`, which is a new module to
 * the loader. Without a URL to retry, or after `tries` retries, it rejects with the last error.
 */
export async function importRetrying<T>(
  load: () => Promise<T>,
  tries = 3,
  wait: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  try {
    return await load();
  } catch (err) {
    const url = failedUrl(err);
    if (!url) throw err;
    let last = err;
    for (let n = 1; n <= tries; n++) {
      await wait(1000 * n);
      try {
        return (await import(/* @vite-ignore */ `${url}${url.includes('?') ? '&' : '?'}retry=${n}`)) as T;
      } catch (e) {
        last = e;
      }
    }
    throw last;
  }
}

/** The script a failed import() named (Chromium and Firefox put its URL in the message), else the chunk's own request. */
function failedUrl(err: unknown): string | null {
  const m = /(?:https?|file):\/\/[^\s'"]+?\.m?js|\/[^\s'"]+?\.m?js/.exec(String((err as Error | undefined)?.message ?? err));
  if (m) return m[0];
  const entries = typeof performance === 'undefined' ? [] : performance.getEntriesByType('resource');
  return entries.find((e) => /\/ExpansionPlaceholders-[^/]*\.js/.test(e.name))?.name ?? null;
}

/**
 * A baked prop path that names an expansion placeholder (`placeholder:<id>`; the bake writes it, as
 * content/expansionAssets.ts placeholderPropPath does). Spelled here too so the prop instancer can
 * tell without the registry.
 */
export const PLACEHOLDER_PATH = 'placeholder:';

/** Expansion props (`prop_*` in the registry) are the models whose views wait for the chunk. */
export const isExpansionModel = (model: string | undefined): model is string => !!model && model.startsWith('prop_');
