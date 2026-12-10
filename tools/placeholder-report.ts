/**
 * Writes the placeholder inventory, docs/art/PLACEHOLDERS.md and PLACEHOLDERS.csv, from the live
 * registries (tools/placeholderReport.ts says what it reads).
 *
 *   npm run assets:placeholders              write both files
 *   npm run assets:placeholders -- --check   fail if either is stale (npm test checks this too)
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildReport, CSV_PATH, DOC_PATH, KINDS } from './placeholderReport';

const ROOT = path.resolve(import.meta.dirname, '..');
const check = process.argv.includes('--check');
const { md, csv, rows } = buildReport();
let stale = 0;
for (const [rel, text] of [[DOC_PATH, md], [CSV_PATH, csv]] as const) {
  const file = path.join(ROOT, rel);
  const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (now === text) continue;
  if (check) {
    console.error(`placeholder-report: ${rel} is stale (run npm run assets:placeholders)`);
    stale++;
  } else fs.writeFileSync(file, text);
}
const counts = KINDS.map(([k]) => `${k} ${rows.filter((r) => r.kind === k && r.status === 'placeholder').length}`).join(', ');
console.log(`placeholder-report: ${rows.filter((r) => r.status === 'placeholder').length} placeholders (${counts}); ${rows.filter((r) => r.status === 'real').length} real`);
if (stale) process.exit(1);
