/**
 * Firestore Customer Restore Script (Gate A — BS-04)
 *
 * Restores collections from a JSON file produced by `scripts/backup-firestore.mjs`.
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT=... node scripts/restore-firestore.mjs --in backups/file.json [--dry-run] [--only rsvps,wishes] [--sa path/to/sa.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  loadServiceAccount,
  getAccessToken,
  writeDocumentRaw,
  getArgValue,
} from './lib/firestore-admin-rest.mjs';

const inFile = getArgValue(process.argv, '--in');
if (!inFile) {
  console.error('Usage: node scripts/restore-firestore.mjs --in <backup.json> [--dry-run] [--only rsvps,wishes] [--sa path/to/sa.json]');
  process.exit(1);
}

const dryRun = process.argv.includes('--dry-run');
const onlyArg = getArgValue(process.argv, '--only');
const onlySet = onlyArg ? new Set(onlyArg.split(',').map((s) => s.trim()).filter(Boolean)) : null;

const backup = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), inFile), 'utf8'));
if (!backup.collections || typeof backup.collections !== 'object') {
  throw new Error('Invalid backup file: missing "collections" object.');
}

const saPath = getArgValue(process.argv, '--sa');
const sa = loadServiceAccount(saPath);
const projectId = getArgValue(process.argv, '--project') || process.env.FIREBASE_PROJECT_ID || sa.project_id;

console.log(`\n♻️ Restoring backup (exported ${backup.exportedAt || 'unknown'}) into project: ${projectId}${dryRun ? ' (DRY RUN)' : ''}\n`);
const token = dryRun ? null : await getAccessToken(sa);

let totalRestored = 0;
for (const [col, docs] of Object.entries(backup.collections)) {
  if (onlySet && !onlySet.has(col)) continue;
  if (!Array.isArray(docs)) continue;

  for (const item of docs) {
    if (!item?.id || !item?.fields) continue;
    if (!dryRun) {
      await writeDocumentRaw(projectId, col, item.id, item.fields, token);
    }
    totalRestored++;
  }
  console.log(`  ${col}: ${docs.length} document(s)${dryRun ? ' [would restore]' : ' restored'}`);
}

console.log(dryRun ? `\nDry run complete (${totalRestored} docs planned).` : `\n✅ Restore complete (${totalRestored} docs written).`);
