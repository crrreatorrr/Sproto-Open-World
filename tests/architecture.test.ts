import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The rules that keep the sim pure and co-op possible (plan §2.1–2.2, §8). */
const SRC = path.resolve(__dirname, '../src');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}
const rel = (f: string) => path.relative(SRC, f).split(path.sep).join('/');
/** Source with comments removed, so a rule mentioned in a comment doesn't trip the test. */
const code = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const imports = (src: string) => [...src.matchAll(/\bfrom\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2]);

const pure = files(path.join(SRC, 'sim')).concat(files(path.join(SRC, 'content')));

/**
 * The relative imports that load with a module at run time: static imports and re-exports, but not
 * `import type` / `export type`, imports whose every name is a type (both erased), or `import()`.
 */
function staticImports(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\b(import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]/g)) {
    if (m[5]) {
      out.push(m[5]);
      continue;
    }
    if (m[2]) continue;
    const names = /\{([^}]*)\}/.exec(m[3]);
    const onlyTypes = names && !/^[^{]*\w[^{]*\{/.test(m[3]) && names[1].split(',').map((n) => n.trim()).filter(Boolean).every((n) => n.startsWith('type '));
    if (!onlyTypes) out.push(m[4]);
  }
  return out.filter((imp) => imp.startsWith('.'));
}

/** Every module that loads with these, following static imports (src/ only). */
function staticGraph(roots: string[]): Set<string> {
  const seen = new Set<string>();
  const todo = roots.map((r) => path.join(SRC, r));
  while (todo.length) {
    const f = todo.pop()!;
    const key = rel(f);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const imp of staticImports(code(f))) {
      const base = path.resolve(path.dirname(f), imp);
      const hit = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find((c) => /\.tsx?$/.test(c) && fs.existsSync(c));
      if (hit) todo.push(hit);
    }
  }
  return seen;
}

/**
 * Code the first second of play doesn't need: other modes, dev tools, and what App.startLateLoads
 * fetches once the player stands in the world (scripts/check-budgets.mjs `optional`). Each loads by
 * `import()` only.
 */
const DEFERRED = [
  // Other modes and dev tools (main.ts, App's dungeon mode).
  'app/PvpArenaMode.ts', 'render/dungeon/DungeonView.ts', 'debug/qa.ts', 'debug/placementEditor.ts', 'debug/Overlay.ts', 'debug/frameData.ts',
  // Wildlife (WorldSession).
  'world/AmbientLife.ts',
  // The tabbed menu and what only it draws (ui/gameMenuShell.ts).
  'ui/gameMenu.ts', 'ui/mapTab.ts', 'ui/relicsTab.ts',
  // The deferred world views (WorldViews, App's dialogue portraits).
  'render/views/lateViews.ts', 'render/views/BossViews.ts', 'render/views/DrakeViews.ts', 'render/views/BurrowmotherView.ts',
  'render/views/EdgeWardenView.ts', 'render/views/MountView.ts', 'render/views/EnemyBodies.ts', 'render/fx/powers.ts', 'render/fx/StatusFx.ts',
  'render/PortraitStudio.ts',
  // The hub feedback window.
  'hub/feedback.ts',
];

describe('architecture', () => {
  it('sim and content use no three.js, DOM, clock, Math.random, storage or timers', () => {
    const banned = [/\bMath\.random\b/, /\bDate\.now\b/, /\bperformance\.now\b/, /\bwindow\./, /\bdocument\./, /\blocalStorage\b/, /\bsetTimeout\b/, /\bsetInterval\b/, /\brequestAnimationFrame\b/];
    for (const f of pure) {
      const src = code(f);
      for (const re of banned) expect(re.test(src), `${rel(f)} uses ${re}`).toBe(false);
      for (const imp of imports(src)) expect(imp === 'three' || imp.startsWith('three/'), `${rel(f)} imports ${imp}`).toBe(false);
    }
  });

  it('Rapier is imported only under sim/physics', () => {
    for (const f of files(SRC)) {
      if (rel(f).startsWith('sim/physics/')) continue;
      for (const imp of imports(code(f))) expect(imp.includes('@dimforge'), `${rel(f)} imports ${imp}`).toBe(false);
    }
  });

  it('the sim never imports render, ui, world, app, audio, input, camera or debug', () => {
    // Top-level client folders only: src/content/world (the shared pure format) is fine.
    const outside = /^(render|ui|world|app|audio|input|camera|debug|assets|workers)\//;
    for (const f of pure) {
      for (const imp of imports(code(f))) {
        if (!imp.startsWith('.')) continue;
        const target = rel(path.resolve(path.dirname(f), imp));
        expect(outside.test(target), `${rel(f)} imports ${target}`).toBe(false);
      }
    }
  });

  it('render, camera and ui see only the ReadonlySimView, never SimWorld', () => {
    for (const f of files(SRC)) {
      if (!/^(render|camera|ui)\//.test(rel(f))) continue;
      for (const imp of imports(code(f))) expect(/SimWorld|physics\/PhysicsWorld$/.test(imp), `${rel(f)} imports ${imp}`).toBe(false);
    }
  });

  it('the loader keeps meshopt decoding and at most 4 parallel requests', () => {
    const src = fs.readFileSync(path.join(SRC, 'assets/AssetLoader.ts'), 'utf8');
    expect(src).toMatch(/setMeshoptDecoder\(MeshoptDecoder\)/);
    expect(src).toMatch(/const PARALLEL = 4;/);
  });

  it('deferred code is not on the boot path (main.ts, App and the hub link load it only by import())', () => {
    // main.ts loads App at once, and App the hub link: together they are what loads before play.
    const boot = staticGraph(['main.ts', 'app/App.ts', 'hub/link.ts']);
    expect(boot.has('app/App.ts') && boot.has('render/views/WorldViews.ts') && boot.has('ui/gameMenuShell.ts')).toBe(true);
    // What loads them, and what catches errors before the feedback window is here, are boot code.
    expect(boot.has('app/lazyImport.ts') && boot.has('app/earlyErrors.ts') && boot.has('render/views/lateViewModels.ts')).toBe(true);
    const dynamic = new Set(files(SRC).flatMap((f) => [...code(f).matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)]
      .map((m) => rel(path.resolve(path.dirname(f), m[1]))).map((t) => (/\.tsx?$/.test(t) ? t : `${t}.ts`))));
    for (const d of DEFERRED) {
      expect(fs.existsSync(path.join(SRC, d)), `${d} exists`).toBe(true);
      expect(boot.has(d), `${d} is imported statically from the boot path`).toBe(false);
    }
    // Each deferred chunk's entry is fetched somewhere by import().
    for (const d of ['app/PvpArenaMode.ts', 'render/dungeon/DungeonView.ts', 'world/AmbientLife.ts', 'ui/gameMenu.ts', 'render/views/lateViews.ts', 'hub/feedback.ts', 'debug/frameData.ts', 'debug/Overlay.ts']) {
      expect(dynamic.has(d), `${d} is loaded by import()`).toBe(true);
    }
  });

  it('generated content is never hand-edited (carries its generator header)', () => {
    for (const f of files(path.join(SRC, 'content/generated'))) {
      expect(fs.readFileSync(f, 'utf8').startsWith('// Generated by tools/'), rel(f)).toBe(true);
    }
  });
});
