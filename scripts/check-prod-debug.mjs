#!/usr/bin/env node
/**
 * Fails if a production build ships the QA hooks, the debug overlay toggle (plan §8) or the placement editor,
 * or if a build with the hub's server key still holds one of the hub's practice values.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';

const dir = path.resolve('dist/build');
const banned = ['__qa', 'installQa', 'placementEditor', 'placement-editor'];
let bad = 0;
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.js')) continue;
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const b of banned) {
    if (src.includes(b)) {
      console.error(`check-prod-debug: ${f} contains "${b}"`);
      bad++;
    }
  }
}

// DEV_VALUES in the hub's deploy/scripts/check-dist-secrets.sh, which refuses to publish a file that holds one.
const practiceValues = [
  'defaultkey',
  'localdb',
  'localhttpkey',
  'defaulthttpkey',
  'defaultencryptionkey',
  'defaultrefreshencryptionkey',
  'dev-ticket-hmac-key',
  'dev-recovery-pepper',
  'dev-audit-key',
];
// The key as `vite build` saw it. Never print it. A build without one keeps the stock key for localhost.
const keyed = Boolean(loadEnv('production', process.cwd()).VITE_NAKAMA_SERVER_KEY);
if (keyed) {
  for (const f of fs.readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const file = path.join(f.parentPath, f.name);
    const data = fs.readFileSync(file);
    for (const value of practiceValues) {
      if (data.includes(value)) {
        console.error(`check-prod-debug: ${file} contains the practice value "${value}"`);
        bad++;
      }
    }
  }
}

if (bad) process.exit(1);
console.log('check-prod-debug: no QA hooks or dev tools in the production build');
console.log(`check-prod-debug: ${keyed ? 'no practice values in a build with a server key' : 'no server key given, so the stock key stays in for localhost'}`);
