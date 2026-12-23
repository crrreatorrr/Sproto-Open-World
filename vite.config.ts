import { defineConfig } from 'vite';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localSavePlugin } from './tools/localSavePlugin';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/** `<package version>+<short commit>`: CI's GITHUB_SHA, else git, else `dev`. */
function buildId(): string {
  const version = (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version?: string }).version ?? '0.0.0';
  let commit = (process.env.GITHUB_SHA ?? '').trim().slice(0, 7);
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      commit = '';
    }
  }
  return `${version}+${commit || 'dev'}`;
}

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  // Local save mode: the dev server keeps the save in a file every port shares (tools/localSavePlugin.ts).
  plugins: [localSavePlugin()],
  // Relative base: the same build works from any sub-path. Asset URLs are BASE_URL + a relative path.
  base: './',
  build: {
    // public/assets holds game assets, so bundled JS/CSS go to their own folder.
    assetsDir: 'build',
    target: 'es2022',
    // Rapier inlines its WebAssembly (~2 MB); vendor chunks load in parallel and stay cached.
    chunkSizeWarningLimit: 4500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Shared by the deferred crowd, wildlife and NPC views after Play.
            { name: 'residentMotion', includeDependenciesRecursively: false, test: /[\\/](portrait|portraitLayout|wardenGaze|hoofContacts|footing|populationMesh)\.(ts|json)$/ },
            // Keep the base game's shared definitions together across the world and NPC views.
            { name: 'baseContent', test: /[\\/]src[\\/]content[\\/](npcs|enemies|objects|creatureModels|quests|items|spells|packs[\\/]c3|world[\\/](areas|regions|ambient|format))\.ts$/ },
            { name: 'rapier', test: /@dimforge/ },
            { name: 'three', test: /node_modules[\\/]three/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5180,
    watch: { ignored: ['**/.claude/**', '**/art/**'] },
  },
});
