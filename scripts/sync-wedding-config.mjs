/**
 * ============================================================================
 * REPOSITORY-TO-FIRESTORE WEDDING CONFIG SYNCHRONIZATION SCRIPT
 * ============================================================================
 * Runs inside the existing GitHub Actions deployment workflow (`.github/workflows/deploy.yml`)
 * on pushes to `main` (production branch).
 *
 * Security & Architecture Guarantees:
 *  - Uses zero extra npm dependencies (Node 22 built-in `node:crypto` + `fetch`).
 *  - Reads `FIREBASE_SERVICE_ACCOUNT` strictly from CI environment / GitHub Secrets.
 *  - Never writes credentials to disk, dist/, or logs.
 *  - Syncs ONLY `config/wedding` using field-level `updateMask.fieldPaths`.
 *  - Never touches unrelated collections (`rsvps`, `wishes`, `gallery`, `wishlist`).
 *  - Never overwrites Admin-managed fields (`_syncMeta.adminManagedPaths`) unless
 *    `SYNC_FORCE_REPO_OVERWRITE=true` is explicitly passed via manual dispatch.
 *  - Idempotent: repeated runs with identical config perform zero writes.
 *  - Verifies the written Firestore document after patching before exiting 0.
 * ============================================================================
 */

import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const isDryRun = process.argv.includes('--dry-run');
const forceRepoOverwrite = String(process.env.SYNC_FORCE_REPO_OVERWRITE || '').toLowerCase() === 'true';
const commitSha = (process.env.GITHUB_SHA || '').slice(0, 12);

const configModuleUrl = pathToFileURL(path.join(projectRoot, 'src/config/weddingConfig.js')).href;
const syncModuleUrl = pathToFileURL(path.join(projectRoot, 'src/utils/configSync.js')).href;

const { default: repoWeddingConfig } = await import(configModuleUrl);
const {
  planRepoToFirestoreSync,
  jsObjectToFirestoreFields,
  firestoreDocToJsObject,
  getByPath,
  deepEqual,
} = await import(syncModuleUrl);

const base64UrlEncode = (input) => {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

const parseServiceAccount = (rawValue) => {
  if (!rawValue || typeof rawValue !== 'string' || rawValue.trim().length === 0) {
    throw new Error(
      'Missing FIREBASE_SERVICE_ACCOUNT secret.\n' +
        'Add your Firebase Service Account JSON as a GitHub Actions Secret named `FIREBASE_SERVICE_ACCOUNT` ' +
        '(Repository Settings → Secrets and variables → Actions → New repository secret).'
    );
  }

  const trimmed = rawValue.trim();
  let jsonText = trimmed;

  // Allow either raw JSON or base64-encoded JSON
  if (!trimmed.startsWith('{')) {
    try {
      jsonText = Buffer.from(trimmed, 'base64').toString('utf8');
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is neither valid JSON nor valid base64-encoded JSON.');
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`FIREBASE_SERVICE_ACCOUNT could not be parsed as JSON: ${err.message}`);
  }

  const requiredFields = ['client_email', 'private_key', 'project_id'];
  for (const field of requiredFields) {
    if (!parsed[field] || typeof parsed[field] !== 'string') {
      throw new Error(`FIREBASE_SERVICE_ACCOUNT is missing required string field "${field}".`);
    }
  }

  // Normalize escaped newlines in private_key if pasted as single-line string
  parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  return parsed;
};

const getGoogleOAuthAccessToken = async (serviceAccount) => {
  const tokenUri = serviceAccount.token_uri || 'https://oauth2.googleapis.com/token';
  const nowSec = Math.floor(Date.now() / 1000);

  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: tokenUri,
    iat: nowSec,
    exp: nowSec + 3600,
  };

  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(serviceAccount.private_key);
  const assertion = `${signingInput}.${base64UrlEncode(signature)}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google OAuth2 token exchange failed (HTTP ${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error('Google OAuth2 response did not include an access_token.');
  }
  return data.access_token;
};

const getFirestoreDocument = async (projectId, accessToken, docPath = 'config/wedding') => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${docPath}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore GET ${docPath} failed (HTTP ${res.status}): ${errText}`);
  }

  const json = await res.json();
  return firestoreDocToJsObject(json);
};

const patchFirestoreDocument = async (
  projectId,
  accessToken,
  patchFieldsObj,
  updateMaskFieldPaths,
  docPath = 'config/wedding'
) => {
  const params = new URLSearchParams();
  for (const fieldPath of updateMaskFieldPaths) {
    params.append('updateMask.fieldPaths', fieldPath);
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${docPath}?${params.toString()}`;

  const body = {
    fields: jsObjectToFirestoreFields(patchFieldsObj),
  };

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore PATCH ${docPath} failed (HTTP ${res.status}): ${errText}`);
  }

  const json = await res.json();
  return firestoreDocToJsObject(json);
};

const run = async () => {
  console.log('======================================================================');
  console.log('🔄 FIRESTORE CONFIG SYNC: src/config/weddingConfig.js → config/wedding');
  console.log('======================================================================');

  if (isDryRun) {
    const plan = planRepoToFirestoreSync(repoWeddingConfig, null, {
      forceRepoOverwrite,
      commitSha: commitSha || 'dry-run',
    });
    console.log(`[DRY-RUN] Action: ${plan.action}`);
    console.log(`[DRY-RUN] Top-level fields to write: ${plan.updateMaskFieldPaths.join(', ')}`);
    console.log(`[DRY-RUN] Leaf fields (${plan.updatedFields.length}): ${plan.updatedFields.slice(0, 12).join(', ')}...`);
    console.log('✅ Dry-run sync plan generated successfully.');
    return;
  }

  const serviceAccount = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  const configuredProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const targetProjectId = serviceAccount.project_id.trim();

  if (configuredProjectId && configuredProjectId !== targetProjectId) {
    throw new Error(
      `Project isolation mismatch! VITE_FIREBASE_PROJECT_ID ("${configuredProjectId}") does not match ` +
        `FIREBASE_SERVICE_ACCOUNT.project_id ("${targetProjectId}"). Aborting sync to protect customer isolation.`
    );
  }

  console.log(`Target Firebase Project : ${targetProjectId}`);
  console.log(`Target Firestore Doc    : config/wedding`);
  console.log(`Commit SHA              : ${commitSha || '(local/manual)'}`);
  console.log(`Force Repo Overwrite    : ${forceRepoOverwrite}`);

  const accessToken = await getGoogleOAuthAccessToken(serviceAccount);
  const existingDoc = await getFirestoreDocument(targetProjectId, accessToken, 'config/wedding');

  console.log(
    existingDoc
      ? `Existing Firestore doc  : Found (${Object.keys(existingDoc).length} top-level fields)`
      : 'Existing Firestore doc  : Not found (will initialize config/wedding)'
  );

  const plan = planRepoToFirestoreSync(repoWeddingConfig, existingDoc, {
    forceRepoOverwrite,
    commitSha,
  });

  console.log(`Sync Decision           : ${plan.action.toUpperCase()}`);
  console.log(`Fields to update        : ${plan.updatedFields.length}`);
  console.log(`Admin fields preserved  : ${plan.preservedAdminFields.length}`);
  console.log(`Unchanged fields        : ${plan.unchangedFields.length}`);

  if (plan.updatedFields.length > 0) {
    console.log('  → Updated paths       :', plan.updatedFields.join(', '));
  }
  if (plan.preservedAdminFields.length > 0) {
    console.log('  → Preserved admin     :', plan.preservedAdminFields.join(', '));
  }

  if (!plan.hasChanges || plan.action === 'noop') {
    console.log('✅ Firestore config/wedding is already up-to-date. 0 writes performed (idempotent).');
    return;
  }

  console.log(`Patching top-level mask : ${plan.updateMaskFieldPaths.join(', ')}`);
  await patchFirestoreDocument(
    targetProjectId,
    accessToken,
    plan.patchDocument,
    plan.updateMaskFieldPaths,
    'config/wedding'
  );

  // Post-write Verification Read-back
  const verifiedDoc = await getFirestoreDocument(targetProjectId, accessToken, 'config/wedding');
  if (!verifiedDoc) {
    throw new Error('Verification failed: config/wedding could not be read back after PATCH.');
  }

  const verificationMismatches = [];
  for (const fieldPath of plan.updatedFields) {
    const expected = getByPath(plan.mergedDocument, fieldPath);
    const actual = getByPath(verifiedDoc, fieldPath);
    if (!deepEqual(expected, actual)) {
      verificationMismatches.push({ fieldPath, reason: 'updated field mismatch' });
    }
  }
  for (const preservedPath of plan.preservedAdminFields) {
    const expected = getByPath(existingDoc, preservedPath);
    const actual = getByPath(verifiedDoc, preservedPath);
    if (!deepEqual(expected, actual)) {
      verificationMismatches.push({ fieldPath: preservedPath, reason: 'preserved admin field altered' });
    }
  }

  if (verificationMismatches.length > 0) {
    throw new Error(
      `Post-sync verification failed for ${verificationMismatches.length} path(s): ` +
        verificationMismatches.map((m) => `${m.fieldPath} (${m.reason})`).join(', ')
    );
  }

  console.log(
    `✅ VERIFIED: Firestore config/wedding synchronized cleanly (${plan.updatedFields.length} updated, ` +
      `${plan.preservedAdminFields.length} admin-managed preserved).`
  );
};

run().catch((err) => {
  console.error('\n❌ FIRESTORE CONFIG SYNC FAILED:');
  console.error(err?.message || err);
  process.exit(1);
});
