/**
 * The Pacha expansion's placeholder assets (content/expansionAssets.ts: the registry, its glyphs,
 * effects, props and views) load after Play, in their own chunk, named for its entry
 * render/ExpansionPlaceholders.ts (`ExpansionPlaceholders-*`, budgeted on its own in
 * scripts/check-budgets.mjs). This is the only module that may import it, and only dynamically
 * (tests/architecture-placeholders.test.ts). Until it resolves, the views that need it show a stand-in
 * (deferredViews.ts' DeferredView), menus show no icon, and expansion effects are skipped.
 */
import { lazyImport } from '../app/lazyImport';
import { setItemIconLookup } from '../ui/icons';

type Placeholders = typeof import('./ExpansionPlaceholders');

let loaded: Placeholders | null = null;
let loading: Promise<Placeholders> | null = null;

/**
 * Fetch the chunk: one fetch however often it is called. A failed fetch is retried under fresh URLs
 * (app/lazyImport.ts), which shows its Reload notice if every try fails; the promise then stays
 * rejected and the stand-ins stay: only a reload brings the chunk back.
 */
export function loadPlaceholders(): Promise<Placeholders> {
  loading ??= lazyImport(() => import('./ExpansionPlaceholders'), { label: 'the new art', stem: 'ExpansionPlaceholders' }).then(
    (m) => (loaded = m),
  );
  return loading;
}

/** The chunk once it has loaded, else null. */
export const placeholders = (): Placeholders | null => loaded;

// The menus' expansion item icons (ui/icons.ts itemIconHtml): from the chunk, which the first ask loads.
setItemIconLookup((id, cls) => {
  if (loaded) return loaded.itemIconHtml(id, cls);
  if (id.startsWith('itm_') || id.startsWith('ui_')) void loadPlaceholders().catch(() => {});
  return null;
});

/**
 * A baked prop path that names an expansion placeholder (`placeholder:<id>`; the bake writes it, as
 * content/expansionAssets.ts placeholderPropPath does). Spelled here too so the prop instancer can
 * tell without the registry.
 */
export const PLACEHOLDER_PATH = 'placeholder:';

/** Expansion props (`prop_*` in the registry) are the models whose views wait for the chunk. */
export const isExpansionModel = (model: string | undefined): model is string => !!model && model.startsWith('prop_');
