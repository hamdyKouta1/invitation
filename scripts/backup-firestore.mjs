/**
 * Firestore Full Customer Backup Script (Gate A — BS-04)
 *
 * Exports `config`, `rsvps`, `wishes`, `gallery`, and `wishlist` collections
 * to a timestamped JSON file using Firestore REST API + FIREBASE_SERVICE_ACCOUNT.
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT=... node scripts/backup-firestore.mjs [--out backups/backup.json] [--sa path/to/sa.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  loadServiceAccount,
  getAccessToken,
  listCollectionDocs,
  getArgValue,
} from './lib/firestore-admin-rest.mjs';

const COLLECTIONS = ['config', 'rsvps', 'wishes', 'gallery', 'wishlist'];

const saPath = getArgValue(process.argv, '--sa');
const sa = loadServiceAccount(saPath);
const projectId = getArgValue(process.argv, '--project') || process.env.FIREBASE_PROJECT_ID || sa.project_id;
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outPath = path.resolve(
  process.cwd(),
  getArgValue(process.argv, '--out') || `backups/${projectId}-${stamp}.json`
);

console.log(`\n💾 Backing up Firestore project: ${projectId}`);
const token = await getAccessToken(sa);

const backup = {
  schemaVersion: 1,
  projectId,
  exportedAt: new Date().toISOString(),
  collections: {},
};

const counts = {};
for (const col of COLLECTIONS) {
  const docs = await listCollectionDocs(projectId, col, token);
  backup.collections[col] = docs.map((d) => ({
    id: d.name.split('/').pop(),
    fields: d.fields || {},
  }));
  counts[col] = docs.length;
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(backup, null, 2), 'utf8');

console.log('Document counts:', counts);
console.log(`✅ Backup written to: ${outPath}`);
