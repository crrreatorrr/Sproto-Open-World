import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The Pacha expansion's placeholder assets load after Play, in their own chunk (render/
 * placeholderLoader.ts, `ExpansionPlaceholders-*` in scripts/check-budgets.mjs): nothing on the way
 * to Play may import them statically.
 */
const SRC = path.resolve(__dirname, '../src');
const rel = (f: string) => path.relative(SRC, f).split(path.sep).join('/');
const code = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

/** The chunk: its entry and every module only it may bring in. */
const DEFERRED = new Set([
  'render/ExpansionPlaceholders.ts',
  'content/expansionAssets.ts',
  'content/expansionBriefs.ts',
  'ui/expansionIcons.ts',
  'render/fx/expansionFx.ts',
  'render/views/expansionViews.ts',
  'world/placeholderProps.ts',
  'world/AmbientCrowd.ts',
  'content/world/crowds.ts',
  'audio/expansionSounds.ts',
  'assets/expansionFiles.ts',
]);
const LOADER = 'render/placeholderLoader.ts';

/** A relative import's file under src, or null for a package. */
function resolve(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(from), spec);
  for (const f of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  return null;
}
/** A module's imports that load code: static ones (not `import type`) and dynamic ones, apart. */
function edges(f: string): { stat: string[]; dyn: string[] } {
  const src = code(f);
  const stat = [
    ...[...src.matchAll(/\b(?:import|export)\s+(type\s+)?[^'";]*?\bfrom\s+['"]([^'"]+)['"]/g)].filter((m) => !m[1]).map((m) => m[2]),
    ...[...src.matchAll(/\bimport\s+['"]([^'"]+)['"]/g)].map((m) => m[1]),
  ];
  // `typeof import('…')` is a type, not a fetch.
  const dyn = [...src.matchAll(/(typeof\s+)?import\(\s*['"]([^'"]+)['"]\s*\)/g)].filter((m) => !m[1]).map((m) => m[2]);
  const out = (specs: string[]) => specs.map((s) => resolve(f, s)).filter((x): x is string => !!x);
  return { stat: out(stat), dyn: out(dyn) };
}

describe('architecture: the expansion placeholders', () => {
  it('load only after Play, through the lazy loader', () => {
    // Everything the game reaches from its entry, statically or as another lazy chunk: none of it is
    // in the placeholder chunk, which only the loader's import() fetches.
    const seen = new Set<string>();
    const todo = [path.join(SRC, 'main.ts')];
    while (todo.length) {
      const f = todo.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      const { stat, dyn } = edges(f);
      for (const t of stat) {
        expect(DEFERRED.has(rel(t)), `${rel(f)} imports ${rel(t)} statically`).toBe(false);
        todo.push(t);
      }
      for (const t of dyn) if (!DEFERRED.has(rel(t))) todo.push(t);
    }
    expect(seen.has(path.join(SRC, LOADER)), 'the game reaches the lazy loader').toBe(true);
    expect(seen.has(path.join(SRC, 'render/views/RpgViews.ts'))).toBe(true);
    // Outside the chunk, nothing imports it at all, but the loader's one import() of its entry.
    for (const f of files(SRC)) {
      if (DEFERRED.has(rel(f))) continue;
      const { stat, dyn } = edges(f);
      for (const t of stat) expect(DEFERRED.has(rel(t)), `${rel(f)} imports ${rel(t)}`).toBe(false);
      for (const t of dyn) if (DEFERRED.has(rel(t))) expect(`${rel(f)} → ${rel(t)}`).toBe(`${LOADER} → render/ExpansionPlaceholders.ts`);
    }
    expect(edges(path.join(SRC, LOADER)).dyn.map(rel)).toEqual(['render/ExpansionPlaceholders.ts']);
  });

  it('the chunk shares no module with the rest of the game', () => {
    // A module both the chunk and the game import is split by the bundler out of App, the late views and
    // the menu into its own critical chunks, which compress worse (+1.5 KiB gzip on the way to Play,
    // seen with RpgViews and the asset manifest). The chunk borrows what it needs from App at run time
    // instead (deferredViews.ts VIEW_KIT).
    const reach = (from: string, skip: (f: string) => boolean) => {
      const seen = new Set<string>();
      const todo = [path.join(SRC, from)];
      while (todo.length) {
        const f = todo.pop()!;
        if (seen.has(f) || skip(f)) continue;
        seen.add(f);
        const { stat, dyn } = edges(f);
        todo.push(...stat, ...dyn);
      }
      return seen;
    };
    const game = reach('main.ts', (f) => DEFERRED.has(rel(f)));
    const chunk = reach('render/ExpansionPlaceholders.ts', () => false);
    for (const f of chunk) expect(game.has(f), `the chunk and the game both import ${rel(f)}`).toBe(false);
  });

  it('only App can start the chunk', () => {
    // The chunk shares code with App (three, the chest, the manifest). The bundler leaves that code in
    // App only while every place that can import() the chunk is App's: if another lazy chunk (the menu,
    // the late views) or the chunk itself reached the loader statically, it would split App into more,
    // worse-compressed chunks (+1.5 KiB gzip on the critical path, seen when ui/icons.ts imported it).
    const targets = new Set(files(SRC).flatMap((f) => edges(f).dyn));
    for (const entry of targets) {
      const seen = new Set<string>();
      const todo = [entry];
      while (todo.length) {
        const f = todo.pop()!;
        if (seen.has(f)) continue;
        seen.add(f);
        todo.push(...edges(f).stat);
      }
      if (rel(entry) !== 'app/App.ts') expect(seen.has(path.join(SRC, LOADER)), `the lazy ${rel(entry)} reaches the loader statically`).toBe(false);
    }
  });
});
