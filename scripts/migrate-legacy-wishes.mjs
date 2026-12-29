/**
 * One-Time Idempotent Legacy Wishes Migration (Gate A — BS-03)
 *
 * Copies guest wish messages from the private `rsvps` collection into the public
 * PII-free `wishes` collection. Strips `phone`, `attendance`, `guestsCount`, and
 * `customAnswers` so ONLY `{ name, message, rsvpId, invitationId, createdAt }` are
 * stored in `wishes`. Safe to run multiple times (uses deterministic doc ID `rsvp_<id>`).
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT=... node scripts/migrate-legacy-wishes.mjs [--dry-run] [--sa path/to/sa.json]
 */
import {
  loadServiceAccount,
  getAccessToken,
  listCollectionDocs,
  writeDocumentRaw,
  getArgValue,
} from './lib/firestore-admin-rest.mjs';

const dryRun = process.argv.includes('--dry-run');
const saPath = getArgValue(process.argv, '--sa');
const sa = loadServiceAccount(saPath);
const projectId = getArgValue(process.argv, '--project') || process.env.FIREBASE_PROJECT_ID || sa.project_id;

console.log(`\n💌 Migrating legacy wishes for project: ${projectId}${dryRun ? ' (DRY RUN)' : ''}\n`);

const token = await getAccessToken(sa);
const rsvps = await listCollectionDocs(projectId, 'rsvps', token);
const existingWishes = await listCollectionDocs(projectId, 'wishes', token);

const existingRsvpIds = new Set(
  existingWishes
    .map((d) => d.fields?.rsvpId?.stringValue)
    .filter(Boolean)
);

let migrated = 0;
let skippedEmpty = 0;
let skippedExisting = 0;

for (const doc of rsvps) {
  const rsvpId = doc.name.split('/').pop();
  const f = doc.fields || {};
  const name = (f.name?.stringValue || '').trim();
  const message = (f.message?.stringValue || '').trim();

  if (!name || !message) {
    skippedEmpty++;
    continue;
  }
  if (existingRsvpIds.has(rsvpId)) {
    skippedExisting++;
    continue;
  }

  // Strictly PII-free payload (NEVER copies phone, attendance, guestsCount, or customAnswers)
  const wishFields = {
    name: { stringValue: name },
    message: { stringValue: message },
    rsvpId: { stringValue: rsvpId },
    invitationId: { stringValue: f.invitationId?.stringValue || 'migrated' },
    createdAt: f.createdAt?.timestampValue
      ? { timestampValue: f.createdAt.timestampValue }
      : { timestampValue: doc.createTime || new Date().toISOString() },
  };

  if (!dryRun) {
    await writeDocumentRaw(projectId, 'wishes', `rsvp_${rsvpId}`, wishFields, token);
  }
  migrated++;
}

console.log(`Scanned rsvps: ${rsvps.length}`);
console.log(`Migrated wishes (PII-free): ${migrated}`);
console.log(`Skipped (already in wishes): ${skippedExisting}`);
console.log(`Skipped (no wish message): ${skippedEmpty}`);
console.log(dryRun ? '\nDry run complete — no writes performed.' : '\n✅ Migration complete.');
