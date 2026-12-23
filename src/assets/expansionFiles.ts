/**
 * Real art for the Pacha expansion's placeholder assets (src/content/expansionAssets.ts), by id:
 * a path under public/assets. One line per asset replaces its placeholder: an item or interface
 * icon (`icons/…png|svg`), a prop (`models/…glb`), an effect's sprite (`textures/…`), or a sound
 * (`audio/…`, without its extension: the .webm and .m4a are both tried). An id not listed here
 * draws, shows or plays its placeholder.
 *
 * Apart from manifest.ts because only the deferred placeholder chunk reads it (and the bake): code the
 * chunk shared with App and the late views would be split out of App by the bundler.
 */
export const EXPANSION_FILES: Readonly<Record<string, string>> = {
  prop_lost_lamb: 'models/life/lost_lamb.glb',
};
