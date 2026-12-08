/**
 * The expansion packs load after Play, in their own chunk, as the wildlife does: the chunk is named
 * for its entry, content/ExpansionContent.ts (`ExpansionContent-*`, budgeted on its own in
 * scripts/check-budgets.mjs). This is the only module that may import it, and only dynamically
 * (tests/architecture.test.ts).
 */
import type { RegionContent } from '../content/world/sproutvaleContent';

let loading: Promise<Required<RegionContent>> | null = null;

/**
 * Fetch the packs and merge them into the shared tables. Resolves to every pack placement, for a world
 * already running (SimWorld.addContent). One fetch however often it is called; a failure can be retried.
 */
export function loadExpansionContent(): Promise<Required<RegionContent>> {
  loading ??= import('../content/ExpansionContent').then(
    (m) => {
      m.registerExpansion();
      return m.EXPANSION_CONTENT;
    },
    (err: unknown) => {
      loading = null;
      throw err;
    },
  );
  return loading;
}

/** Fetch and register the packs. */
export async function loadExpansion(): Promise<void> {
  await loadExpansionContent();
}
