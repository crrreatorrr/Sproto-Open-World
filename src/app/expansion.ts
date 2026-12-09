/**
 * The expansion packs load after Play, in their own chunk, as the wildlife does: the chunk is named
 * for its entry, content/ExpansionContent.ts (`ExpansionContent-*`, budgeted on its own in
 * scripts/check-budgets.mjs). This is the only module that may import it, and only dynamically
 * (tests/architecture.test.ts).
 *
 * A browser keeps a module that failed to load as failed for the life of the page: importing the
 * same URL again rejects at once, without a request. So a retry imports the chunk's own URL with a
 * fresh query, which is a new module to the browser and a new request to the server. The URL comes
 * from the failure: Chromium and Firefox name it there. Where it isn't named (Safari), or the file
 * is gone (a deploy while the tab sat open), only a reload helps: `expansionNeedsReload()`.
 */
import type { RegionContent } from '../content/world/sproutvaleContent';

type ExpansionModule = typeof import('../content/ExpansionContent');

let loading: Promise<Required<RegionContent>> | null = null;
/** Failed loads so far, and the URL the browser named for the chunk. */
let failures = 0;
let chunkUrl: string | null = null;

/** The expansion chunk's URL in a failed import's message, if the browser put it there. */
export function failedChunkUrl(err: unknown): string | null {
  const text = err instanceof Error ? err.message : String(err);
  const m = /(?:https?:\/\/|\/)[^\s'"<>]*ExpansionContent[^\s'"<>]*\.(?:js|ts)\b[^\s'"<>]*/.exec(text);
  return m ? m[0] : null;
}

function importChunk(): Promise<ExpansionModule> {
  if (!chunkUrl) return import('../content/ExpansionContent');
  const url = new URL(chunkUrl, location.href);
  url.searchParams.set('retry', String(failures));
  return import(/* @vite-ignore */ url.href) as Promise<ExpansionModule>;
}

/**
 * Fetch the packs and merge them into the shared tables. Resolves to every pack placement, for a world
 * already running (SimWorld.addContent). One fetch however often it is called; after a failure the
 * next call fetches again.
 */
export function loadExpansionContent(): Promise<Required<RegionContent>> {
  loading ??= importChunk().then(
    (m) => {
      m.registerExpansion();
      return m.EXPANSION_CONTENT;
    },
    (err: unknown) => {
      loading = null;
      failures++;
      chunkUrl = failedChunkUrl(err) ?? chunkUrl;
      throw err;
    },
  );
  return loading;
}

/** Fetch and register the packs. */
export async function loadExpansion(): Promise<void> {
  await loadExpansionContent();
}

/** A load failed and the browser didn't say where the chunk is, so no retry in this page can fetch it again. */
export const expansionNeedsReload = (): boolean => failures > 0 && !chunkUrl;
