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

const PACK = /^content\/(ExpansionContent|expansionRegistry|packs\/(expansion|dreamersPath|bellmere|willowrun|maple|frostspine|life)|packs\/pacha\/.*)\.ts$/;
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
  const dyn = [...src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  const files = (specs: string[]) => specs.map((s) => resolve(f, s)).filter((x): x is string => !!x);
  return { stat: files(stat), dyn: files(dyn) };
}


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

  it('the expansion packs load only after Play, through the lazy loader', () => {
    // Everything the game can load from its entry, statically or as a lazy chunk, except the one lazy
    // import of the packs (src/app/expansion.ts): no pack, nor the registry that merges them, is in it.
    const loader = path.join(SRC, 'app/expansion.ts');
    const seen = new Set<string>();
    const todo = [path.join(SRC, 'main.ts')];
    while (todo.length) {
      const f = todo.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      const { stat, dyn } = edges(f);
      for (const t of stat) {
        expect(PACK.test(rel(t)), `${rel(f)} imports ${rel(t)} statically`).toBe(false);
        todo.push(t);
      }
      for (const t of dyn) if (!(f === loader && PACK.test(rel(t)))) todo.push(t);
    }
    expect(seen.has(loader), 'the game reaches the lazy loader').toBe(true);
    expect(seen.has(path.join(SRC, 'sim/SimWorld.ts'))).toBe(true);
    for (const f of seen) expect(PACK.test(rel(f)), `${rel(f)} is reachable without the lazy loader`).toBe(false);
    // And nothing else in src imports a pack at all: only the packs, their list and the registry do.
    for (const f of files(SRC)) {
      if (PACK.test(rel(f))) continue;
      const { stat, dyn } = edges(f);
      for (const t of stat) expect(PACK.test(rel(t)), `${rel(f)} imports ${rel(t)}`).toBe(false);
      for (const t of dyn) if (PACK.test(rel(t))) expect(rel(f), `${rel(f)} imports ${rel(t)}`).toBe('app/expansion.ts');
    }
    expect(edges(loader).dyn.map(rel)).toContain('content/ExpansionContent.ts');
  });

  it('generated content is never hand-edited (carries its generator header)', () => {
    for (const f of files(path.join(SRC, 'content/generated'))) {
      expect(fs.readFileSync(f, 'utf8').startsWith('// Generated by tools/'), rel(f)).toBe(true);
    }
  });
});
