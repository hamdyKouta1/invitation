/**
 * ============================================================================
 * CONFIGURATION SOURCE OF TRUTH, FIELD OWNERSHIP & FIRESTORE SYNC ENGINE
 * ============================================================================
 * Establishes a clear, conflict-safe contract between:
 *  - Repository configuration (`src/config/weddingConfig.js`):
 *      Initial/default configuration and repo-delivered updates via GitHub Actions.
 *  - Firestore live configuration (`config/wedding`):
 *      Live source of truth read by the public invitation and edited by Owner Admin.
 *
 * Field-Level Ownership & Precedence Rules:
 *  1. Admin-Managed Paths (`_syncMeta.adminManagedPaths`):
 *     Whenever Owner Admin edits and saves fields in Firestore, the exact changed
 *     leaf paths are recorded in `_syncMeta.adminManagedPaths`. Subsequent GitHub
 *     deployments NEVER overwrite these paths unless explicitly forced via
 *     `SYNC_FORCE_REPO_OVERWRITE=true` on manual `workflow_dispatch`.
 *  2. 3-Way Diff for Non-Admin Paths (`_syncMeta.lastSyncedRepoSnapshot`):
 *     - If a field is missing in Firestore -> seeded from repository.
 *     - If repository changed the field since the last sync -> updated in Firestore.
 *     - If repository did NOT change the field since the last sync, but Firestore
 *       differs -> Firestore's live value is preserved.
 *  3. Pre-Existing Legacy Documents (first sync before `_syncMeta` existed):
 *     - Live Admin-precedence paths (`ADMIN_PRECEDENCE_PREFIXES`) with existing
 *       values in Firestore are preserved on first sync so live sites are never reset.
 *     - Newly added schema fields (e.g. `wedding.startTime`, `agenda`,
 *       `dressCode.byEventType`) are safely backfilled without touching siblings.
 *  4. Untouched Collections & Extra Document Fields:
 *     - Sync only patches changed top-level fields on `config/wedding` via
 *       `updateMask.fieldPaths`; unrelated collections (`rsvps`, `wishes`, `gallery`,
 *       `wishlist`) and unrelated fields on `config/wedding` are never overwritten.
 *  5. Idempotency:
 *     - Repeated runs with unchanged repository config result in `action: 'noop'`
 *       and perform zero Firestore writes.
 * ============================================================================
 */

import { normalizeWeddingTiming, resolveAgendaWithStartTime } from './agendaUtils.js';
import { migrateLegacyConfigToV2 } from './fallbackResolver.js';

export const SYNC_SCHEMA_VERSION = 2;

/**
 * Prefixes that default to Firestore/Admin precedence when a pre-existing
 * Firestore document diverges without an explicit `_syncMeta` history yet.
 */
export const ADMIN_PRECEDENCE_PREFIXES = [
  'theme',
  'eventType',
  'shared.titleAr',
  'shared.titleEn',
  'shared.descriptionAr',
  'shared.descriptionEn',
  'shared.date',
  'shared.dateDisplayAr',
  'shared.dateDisplayEn',
  'shared.dayAr',
  'shared.dayEn',
  'shared.startTime',
  'shared.endTime',
  'shared.timeAr',
  'shared.timeEn',
  'shared.dateTime',
  'shared.rsvp',
  'wedding.startTime',
  'wedding.time',
  'wedding.timeEn',
  'wedding.dateTime',
  'eventData',
  'agendaByEventType',
  'agenda',
  'dressCode',
  'wishlist',
  'sections',
  'sectionOrder',
  'customSections',
];

const INTERNAL_SKIP_TOP_KEYS = new Set([
  '_syncMeta',
  'updatedAt',
  'eventMeta',
  'savedTheme',
  'isPreviewMode',
]);

export const isPlainObject = (val) =>
  val !== null && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date);

export const deepClone = (val) => {
  if (val === undefined) return undefined;
  return JSON.parse(JSON.stringify(val));
};

export const deepEqual = (a, b) => {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== typeof b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a).sort();
    const keysB = Object.keys(b).sort();
    if (keysA.length !== keysB.length) return false;
    for (let i = 0; i < keysA.length; i += 1) {
      const k = keysA[i];
      if (k !== keysB[i] || !deepEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
};

/**
 * Strips runtime-only computed fields and ensures wedding timing & agenda
 * are normalized consistently before persisting or syncing.
 */
export const sanitizeConfigForPersistence = (rawConfig = {}) => {
  const migrated = migrateLegacyConfigToV2(rawConfig);
  const cleaned = {};
  for (const [key, val] of Object.entries(migrated || {})) {
    if (INTERNAL_SKIP_TOP_KEYS.has(key)) continue;
    if (typeof val === 'function' || val === undefined) continue;
    cleaned[key] = deepClone(val);
  }

  if (cleaned.wedding && isPlainObject(cleaned.wedding)) {
    cleaned.wedding = normalizeWeddingTiming(cleaned.wedding);
  }

  if (Array.isArray(cleaned.agenda) && cleaned.wedding) {
    cleaned.agenda = resolveAgendaWithStartTime(cleaned.agenda, cleaned.wedding);
  }

  return cleaned;
};

/**
 * Flattens nested plain objects into dot-separated leaf paths.
 * Arrays are kept atomic at their path so ordered lists (e.g. `agenda`,
 * `sectionOrder`, `wishlist.items`) are compared & updated cleanly as a unit.
 */
export const flattenConfigLeaves = (obj, prefix = '', out = {}) => {
  if (!isPlainObject(obj)) return out;
  for (const key of Object.keys(obj).sort()) {
    if (!prefix && INTERNAL_SKIP_TOP_KEYS.has(key)) continue;
    const val = obj[key];
    if (val === undefined || typeof val === 'function') continue;
    const pathKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(val) && Object.keys(val).length > 0) {
      flattenConfigLeaves(val, pathKey, out);
    } else {
      out[pathKey] = deepClone(val);
    }
  }
  return out;
};

export const getByPath = (obj, dotPath) => {
  if (!obj || typeof obj !== 'object' || !dotPath) return undefined;
  const parts = dotPath.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
};

export const setByPath = (obj, dotPath, value) => {
  const parts = dotPath.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!isPlainObject(cur[part])) {
      cur[part] = {};
    }
    cur = cur[part];
  }
  cur[parts[parts.length - 1]] = deepClone(value);
};

/**
 * Computes which config leaf paths changed between two snapshots.
 * Used by OwnerAdmin when saving edits to Firestore so `_syncMeta.adminManagedPaths`
 * accurately records only the fields modified by the Admin.
 */
export const computeChangedConfigPaths = (previousConfig, nextConfig) => {
  const prevLeaves = flattenConfigLeaves(sanitizeConfigForPersistence(previousConfig || {}));
  const nextLeaves = flattenConfigLeaves(sanitizeConfigForPersistence(nextConfig || {}));
  const allPaths = new Set([...Object.keys(prevLeaves), ...Object.keys(nextLeaves)]);
  const changed = [];

  for (const p of [...allPaths].sort()) {
    if (!deepEqual(prevLeaves[p], nextLeaves[p])) {
      changed.push(p);
    }
  }
  return changed;
};

/**
 * Merges newly Admin-edited paths into `_syncMeta` while preserving repo sync state.
 */
export const mergeAdminManagedPaths = (existingSyncMeta = {}, changedPaths = [], nowIso = new Date().toISOString()) => {
  const prevPaths = Array.isArray(existingSyncMeta?.adminManagedPaths)
    ? existingSyncMeta.adminManagedPaths
    : [];
  const merged = Array.from(new Set([...prevPaths, ...changedPaths])).sort();

  return {
    schemaVersion: SYNC_SCHEMA_VERSION,
    lastRepoSyncAt: existingSyncMeta?.lastRepoSyncAt || '',
    lastRepoCommit: existingSyncMeta?.lastRepoCommit || '',
    lastSyncedRepoSnapshot: existingSyncMeta?.lastSyncedRepoSnapshot || '',
    adminManagedPaths: merged,
    lastAdminEditAt: changedPaths.length > 0 ? nowIso : (existingSyncMeta?.lastAdminEditAt || ''),
  };
};

const isPathMatchedByList = (pathKey, listOrSet) => {
  for (const entry of listOrSet) {
    if (pathKey === entry || pathKey.startsWith(`${entry}.`) || entry.startsWith(`${pathKey}.`)) {
      return true;
    }
  }
  return false;
};

const isAdminPrecedencePath = (pathKey) =>
  ADMIN_PRECEDENCE_PREFIXES.some(
    (prefix) => pathKey === prefix || pathKey.startsWith(`${prefix}.`)
  );

const parseLastSyncedSnapshot = (syncMeta) => {
  if (!syncMeta || typeof syncMeta.lastSyncedRepoSnapshot !== 'string' || !syncMeta.lastSyncedRepoSnapshot) {
    return null;
  }
  try {
    const parsed = JSON.parse(syncMeta.lastSyncedRepoSnapshot);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

/**
 * Plans a safe, conflict-free, idempotent synchronization from repository `weddingConfig`
 * to an existing (or empty) Firestore `config/wedding` document.
 */
export const planRepoToFirestoreSync = (
  repoConfig,
  existingFirestoreDoc = null,
  {
    forceRepoOverwrite = false,
    commitSha = '',
    nowIso = new Date().toISOString(),
  } = {}
) => {
  const normalizedRepo = sanitizeConfigForPersistence(repoConfig);
  const repoLeaves = flattenConfigLeaves(normalizedRepo);
  const canonicalRepoSnapshotStr = JSON.stringify(repoLeaves);

  const hasExistingDoc = isPlainObject(existingFirestoreDoc) && Object.keys(existingFirestoreDoc).length > 0;
  const existingSyncMeta = isPlainObject(existingFirestoreDoc?._syncMeta)
    ? existingFirestoreDoc._syncMeta
    : {};
  const lastSyncedLeaves = parseLastSyncedSnapshot(existingSyncMeta);
  const adminManagedList = Array.isArray(existingSyncMeta.adminManagedPaths)
    ? existingSyncMeta.adminManagedPaths.filter((p) => typeof p === 'string' && p.length > 0)
    : [];
  const adminManagedSet = new Set(adminManagedList);

  const updatedFields = [];
  const preservedAdminFields = [];
  const unchangedFields = [];
  const changedTopLevelKeys = new Set();

  // Case 0: Brand-new Firestore document
  if (!hasExistingDoc) {
    const nextSyncMeta = {
      schemaVersion: SYNC_SCHEMA_VERSION,
      lastRepoSyncAt: nowIso,
      lastRepoCommit: commitSha || '',
      lastSyncedRepoSnapshot: canonicalRepoSnapshotStr,
      adminManagedPaths: [],
      lastAdminEditAt: '',
    };
    const fullDoc = {
      ...deepClone(normalizedRepo),
      _syncMeta: nextSyncMeta,
    };
    const topKeys = Object.keys(fullDoc).sort();
    return {
      action: 'create',
      hasChanges: true,
      updatedFields: Object.keys(repoLeaves).sort(),
      preservedAdminFields: [],
      unchangedFields: [],
      updateMaskFieldPaths: topKeys,
      patchDocument: fullDoc,
      mergedDocument: fullDoc,
      nextSyncMeta,
    };
  }

  // Clone existing document so unrelated fields are NEVER deleted
  const mergedDocument = deepClone(existingFirestoreDoc);
  const nextAdminManagedSet = new Set(adminManagedSet);

  for (const pathKey of Object.keys(repoLeaves).sort()) {
    const repoVal = repoLeaves[pathKey];
    const fsVal = getByPath(existingFirestoreDoc, pathKey);
    const hasFsVal = fsVal !== undefined;
    const isAdminOwned = isPathMatchedByList(pathKey, adminManagedSet);
    const hasLastSyncedVal = lastSyncedLeaves !== null && Object.prototype.hasOwnProperty.call(lastSyncedLeaves, pathKey);
    const lastSyncedVal = hasLastSyncedVal ? lastSyncedLeaves[pathKey] : undefined;

    // 1. Explicit manual force overwrite via workflow_dispatch
    if (forceRepoOverwrite) {
      nextAdminManagedSet.delete(pathKey);
      if (!deepEqual(fsVal, repoVal)) {
        setByPath(mergedDocument, pathKey, repoVal);
        updatedFields.push(pathKey);
        changedTopLevelKeys.add(pathKey.split('.')[0]);
      } else {
        unchangedFields.push(pathKey);
      }
      continue;
    }

    // 2. Admin-managed path -> ALWAYS preserve Firestore's live Admin value if present
    if (isAdminOwned && hasFsVal) {
      preservedAdminFields.push(pathKey);
      continue;
    }

    // 3. New schema field missing in Firestore -> safely backfill from repository
    if (!hasFsVal) {
      let valueToWrite = repoVal;
      // If backfilling `agenda` onto a doc whose wedding start time is already customized, derive from Firestore's wedding timing
      if (pathKey === 'agenda' && Array.isArray(repoVal) && isPlainObject(mergedDocument.wedding)) {
        valueToWrite = resolveAgendaWithStartTime(repoVal, mergedDocument.wedding);
      }
      setByPath(mergedDocument, pathKey, valueToWrite);
      updatedFields.push(pathKey);
      changedTopLevelKeys.add(pathKey.split('.')[0]);
      continue;
    }

    // 4. Already equal -> no write needed
    if (deepEqual(fsVal, repoVal)) {
      unchangedFields.push(pathKey);
      continue;
    }

    // 5. Three-way comparison when previous repo baseline exists
    if (hasLastSyncedVal) {
      const repoChangedSinceLastSync = !deepEqual(repoVal, lastSyncedVal);
      const fsChangedSinceLastSync = !deepEqual(fsVal, lastSyncedVal);

      if (!repoChangedSinceLastSync) {
        // Repo did NOT change this field; Firestore was edited directly -> preserve Firestore
        preservedAdminFields.push(pathKey);
        continue;
      }

      if (fsChangedSinceLastSync && isAdminPrecedencePath(pathKey)) {
        // Both changed on an Admin-precedence field -> protect live Admin value
        preservedAdminFields.push(pathKey);
        continue;
      }

      // Repo changed this non-admin field -> update Firestore
      setByPath(mergedDocument, pathKey, repoVal);
      updatedFields.push(pathKey);
      changedTopLevelKeys.add(pathKey.split('.')[0]);
      continue;
    }

    // 6. First sync against a pre-existing legacy Firestore doc (no baseline snapshot yet)
    if (isAdminPrecedencePath(pathKey)) {
      // Protect pre-existing live values on Admin-editable fields
      preservedAdminFields.push(pathKey);
    } else {
      setByPath(mergedDocument, pathKey, repoVal);
      updatedFields.push(pathKey);
      changedTopLevelKeys.add(pathKey.split('.')[0]);
    }
  }

  // Keep agenda item #1 consistent if wedding timing was updated and agenda is not admin-managed
  if (
    changedTopLevelKeys.has('wedding') &&
    Array.isArray(mergedDocument.agenda) &&
    !isPathMatchedByList('agenda', nextAdminManagedSet)
  ) {
    const recomputedAgenda = resolveAgendaWithStartTime(mergedDocument.agenda, mergedDocument.wedding);
    if (!deepEqual(recomputedAgenda, mergedDocument.agenda)) {
      mergedDocument.agenda = recomputedAgenda;
      if (!updatedFields.includes('agenda')) updatedFields.push('agenda');
      changedTopLevelKeys.add('agenda');
    }
  }

  const snapshotChanged = existingSyncMeta.lastSyncedRepoSnapshot !== canonicalRepoSnapshotStr;
  const adminListChanged = !deepEqual(
    [...nextAdminManagedSet].sort(),
    [...adminManagedSet].sort()
  );
  const hasChanges = updatedFields.length > 0 || snapshotChanged || adminListChanged;

  const nextSyncMeta = {
    schemaVersion: SYNC_SCHEMA_VERSION,
    lastRepoSyncAt: hasChanges ? nowIso : (existingSyncMeta.lastRepoSyncAt || nowIso),
    lastRepoCommit: hasChanges ? (commitSha || existingSyncMeta.lastRepoCommit || '') : (existingSyncMeta.lastRepoCommit || ''),
    lastSyncedRepoSnapshot: canonicalRepoSnapshotStr,
    adminManagedPaths: [...nextAdminManagedSet].sort(),
    lastAdminEditAt: existingSyncMeta.lastAdminEditAt || '',
  };

  mergedDocument._syncMeta = nextSyncMeta;

  if (!hasChanges) {
    return {
      action: 'noop',
      hasChanges: false,
      updatedFields: [],
      preservedAdminFields: preservedAdminFields.sort(),
      unchangedFields: unchangedFields.sort(),
      updateMaskFieldPaths: [],
      patchDocument: {},
      mergedDocument,
      nextSyncMeta,
    };
  }

  changedTopLevelKeys.add('_syncMeta');
  const updateMaskFieldPaths = [...changedTopLevelKeys].sort();
  const patchDocument = {};
  for (const key of updateMaskFieldPaths) {
    patchDocument[key] = deepClone(mergedDocument[key]);
  }

  return {
    action: 'update',
    hasChanges: true,
    updatedFields: updatedFields.sort(),
    preservedAdminFields: preservedAdminFields.sort(),
    unchangedFields: unchangedFields.sort(),
    updateMaskFieldPaths,
    patchDocument,
    mergedDocument,
    nextSyncMeta,
  };
};

// ─── Firestore REST API v1 Value Serialization Helpers ──────────────────────

export const jsToFirestoreValue = (val) => {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null };
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: val.length > 0 ? { values: val.map((item) => jsToFirestoreValue(item)) } : {},
    };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined || typeof v === 'function') continue;
      fields[k] = jsToFirestoreValue(v);
    }
    return {
      mapValue: Object.keys(fields).length > 0 ? { fields } : {},
    };
  }
  return { stringValue: String(val) };
};

export const firestoreValueToJs = (fsVal) => {
  if (!fsVal || typeof fsVal !== 'object') return null;
  if ('nullValue' in fsVal) return null;
  if ('booleanValue' in fsVal) return Boolean(fsVal.booleanValue);
  if ('integerValue' in fsVal) return Number(fsVal.integerValue);
  if ('doubleValue' in fsVal) return Number(fsVal.doubleValue);
  if ('stringValue' in fsVal) return String(fsVal.stringValue);
  if ('timestampValue' in fsVal) return String(fsVal.timestampValue);
  if ('arrayValue' in fsVal) {
    const values = fsVal.arrayValue?.values;
    return Array.isArray(values) ? values.map((item) => firestoreValueToJs(item)) : [];
  }
  if ('mapValue' in fsVal) {
    const fields = fsVal.mapValue?.fields;
    if (!fields || typeof fields !== 'object') return {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = firestoreValueToJs(v);
    }
    return out;
  }
  return null;
};

export const jsObjectToFirestoreFields = (obj = {}) => {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || typeof v === 'function') continue;
    fields[k] = jsToFirestoreValue(v);
  }
  return fields;
};

export const firestoreDocToJsObject = (docResponse) => {
  if (!docResponse || typeof docResponse !== 'object' || !docResponse.fields) {
    return null;
  }
  const out = {};
  for (const [k, v] of Object.entries(docResponse.fields)) {
    out[k] = firestoreValueToJs(v);
  }
  return out;
};
