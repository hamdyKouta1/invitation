/**
 * ============================================================================
 * STAGE A (PHASES 1–5 + GATE 10A) AUTOMATED VERIFICATION & ISOLATION TEST SUITE
 * ============================================================================
 * Executes:
 *   1. Phase 1 Security Tests (sanitizeUrl, SVG upload blocking, OTP removal, bundle scan)
 *   2. Phase 2 & 4 Customer Isolation Tests (ISO-TEST-01: Customer A vs Customer B, PII protection, firestore.rules)
 *   3. Phase 3 Multiple Event Types & 5-Theme Engine Tests (All 10 event types + backward compatibility)
 *   4. Phase 5 Role Separation Tests (Customer Dashboard vs Owner Admin boundary)
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const bundleOnly = process.argv.includes('--bundle-only');

// ─── Browser Globals Mock for Node Testing ────────────────────
const storageMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: (k) => storageMap.delete(k),
  clear: () => storageMap.clear(),
};

const domAttributes = new Map();
globalThis.document = {
  documentElement: {
    setAttribute: (k, v) => domAttributes.set(k, v),
    getAttribute: (k) => domAttributes.get(k),
    classList: { add: () => {}, remove: () => {} },
  },
  body: { setAttribute: () => {} },
  head: { appendChild: () => {} },
  getElementById: () => null,
  createElement: () => ({}),
  querySelector: () => null,
};

globalThis.window = {
  dispatchEvent: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};

console.log('======================================================================');
console.log('🚀 VERIFYING STAGE A (PRE-SAAS SELLABLE MVP: PHASES 1–5 + GATE 10A)');
console.log('======================================================================\n');

// ─── 1. Production Bundle Secret Scan (SEC-001, SEC-002, SEC-004) ───
const distAssetsDir = path.join(projectRoot, 'dist', 'assets');
if (fs.existsSync(distAssetsDir)) {
  const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length > 0, 'dist/assets should contain built JS chunks');

  const forbiddenLiterals = [
    'wedding2026',
    'wedding_admin_2fa_auth',
    'wedding_admin_otp_session',
    'x-api-secret',
    'BEGIN PRIVATE KEY',
    'private_key_id',
    'gserviceaccount.com',
    '"service_account"',
  ];

  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
    for (const forbidden of forbiddenLiterals) {
      assert.ok(
        !content.includes(forbidden),
        `SECURITY FAILURE: Forbidden secret/bypass literal "${forbidden}" found in bundle ${file}`
      );
    }
  }
  console.log(`✅ [Phase 1 / Gate 10A] Production bundle scan passed across ${jsFiles.length} JS chunks (0 leaked secrets).`);
}

if (bundleOnly) {
  process.exit(0);
}

// Import application modules
const {
  sanitizeUrl,
  validateImageFile,
  isSafeImageUrl,
  setCustomerNamespaceOverride,
  getCustomerNamespace,
  getScopedStorageKey,
} = await import('file:///' + path.join(projectRoot, 'src/utils/security.js').replace(/\\/g, '/'));

const { generateOTP, verifyOTP } = await import(
  'file:///' + path.join(projectRoot, 'src/services/mail/otpService.js').replace(/\\/g, '/')
);

const { EVENT_TYPES, isValidEventTypeId } = await import(
  'file:///' + path.join(projectRoot, 'src/config/eventTypesConfig.js').replace(/\\/g, '/')
);

const { WEDDING_THEMES, isValidThemeId } = await import(
  'file:///' + path.join(projectRoot, 'src/config/themesConfig.js').replace(/\\/g, '/')
);

const {
  mergeConfig,
  getActiveConfig,
  saveActiveConfig,
  resetActiveConfig,
} = await import('file:///' + path.join(projectRoot, 'src/utils/configManager.js').replace(/\\/g, '/'));

const mockService = await import(
  'file:///' + path.join(projectRoot, 'src/services/mock/mockService.js').replace(/\\/g, '/')
);

// ─── 2. Phase 1 Security Unit Tests (SEC-002, SEC-006, SEC-007) ──────
assert.equal(sanitizeUrl('https://maps.google.com/test'), 'https://maps.google.com/test');
assert.equal(sanitizeUrl('http://example.com/gift'), 'http://example.com/gift');
assert.equal(sanitizeUrl('/couple-illustration.png'), '/couple-illustration.png');
assert.equal(sanitizeUrl('#rsvp'), '#rsvp');
assert.equal(sanitizeUrl('javascript:alert(1)', ''), '', 'Must block javascript: XSS');
assert.equal(sanitizeUrl('JAVASCRIPT:alert(document.cookie)', ''), '', 'Must block uppercase JAVASCRIPT:');
assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>', ''), '', 'Must block data:text/html');
assert.equal(sanitizeUrl('//evil.example.com/payload', ''), '', 'Must block protocol-relative URLs');

assert.equal(
  validateImageFile({ name: 'photo.jpg', type: 'image/jpeg', size: 500 * 1024 }).valid,
  true
);
assert.equal(
  validateImageFile({ name: 'attack.svg', type: 'image/svg+xml', size: 1024 }).valid,
  false,
  'Must block SVG files (SEC-007)'
);
assert.equal(
  validateImageFile({ name: 'huge.png', type: 'image/png', size: 5 * 1024 * 1024 }).valid,
  false,
  'Must block oversized >2MB files (SEC-007)'
);
assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false, 'Must block SVG data URIs');
assert.equal(isSafeImageUrl('data:image/png;base64,iVBORw0KGgo='), true, 'Must allow raster PNG data URIs');

assert.throws(() => generateOTP(), /deprecated/i, 'Client-side OTP must be disabled (SEC-002)');
assert.equal(verifyOTP('123456').valid, false);
console.log('✅ [Phase 1] Security unit tests passed (sanitizeUrl XSS guard, SVG upload blocker, client OTP disabled).');

// ─── 3. Phase 2 & Phase 4 Customer Isolation Tests (ISO-TEST-01) ─────
globalThis.localStorage.clear();

// Provision Customer A
setCustomerNamespaceOverride('invite-customer-a');
assert.equal(getCustomerNamespace(), 'invite-customer-a');
assert.equal(getScopedStorageKey('wedding_rsvps'), 'wedding_rsvps__invite-customer-a');

saveActiveConfig({
  eventType: 'wedding',
  theme: 'elegant-luxury',
  groom: { name: 'أحمد (العميل أ)', nameEn: 'Ahmed (Customer A)' },
  bride: { name: 'سارة (العميل أ)', nameEn: 'Sara (Customer A)' },
});
await mockService.submitRSVP({
  name: 'ضيف العميل أ',
  phone: '01011111111',
  attendance: 'will_attend',
  guestsCount: 2,
  message: 'مبروك لأحمد وسارة من ضيف أ!',
});

// Provision Customer B
setCustomerNamespaceOverride('invite-customer-b');
assert.equal(getCustomerNamespace(), 'invite-customer-b');
assert.equal(getScopedStorageKey('wedding_rsvps'), 'wedding_rsvps__invite-customer-b');

saveActiveConfig({
  eventType: 'conference',
  theme: 'minimalist-modern',
  groom: { name: 'قمة التقنية (العميل ب)', nameEn: 'Tech Summit (Customer B)' },
});
await mockService.submitRSVP({
  name: 'ضيف العميل ب',
  phone: '01222222222',
  attendance: 'will_attend',
  guestsCount: 0,
  message: 'بالتوفيق في مؤتمر التقنية من ضيف ب!',
});

// Verify Customer A sees ONLY Customer A's config, RSVPs, and wishes
setCustomerNamespaceOverride('invite-customer-a');
const cfgA = getActiveConfig();
const guestsA = await mockService.getGuests();
const wishesA = await mockService.getWishes();
assert.equal(cfgA.theme, 'elegant-luxury');
assert.equal(cfgA.groom.name, 'أحمد (العميل أ)');
assert.equal(guestsA.length, 1, 'Customer A must have exactly 1 RSVP');
assert.equal(guestsA[0].name, 'ضيف العميل أ');
assert.equal(guestsA[0].phone, '01011111111');
assert.equal(wishesA.length, 1, 'Customer A must have exactly 1 public wish');
assert.equal(wishesA[0].message, 'مبروك لأحمد وسارة من ضيف أ!');
assert.equal('phone' in wishesA[0], false, 'SEC-005: Public wishes must NEVER expose guest phone numbers');

// Verify Customer B sees ONLY Customer B's config, RSVPs, and wishes
setCustomerNamespaceOverride('invite-customer-b');
const cfgB = getActiveConfig();
const guestsB = await mockService.getGuests();
const wishesB = await mockService.getWishes();
assert.equal(cfgB.eventType, 'conference');
assert.equal(cfgB.theme, 'minimalist-modern');
assert.equal(guestsB.length, 1, 'Customer B must have exactly 1 RSVP');
assert.equal(guestsB[0].name, 'ضيف العميل ب');
assert.equal(wishesB.length, 1);
assert.equal(wishesB[0].message, 'بالتوفيق في مؤتمر التقنية من ضيف ب!');
assert.equal('phone' in wishesB[0], false, 'SEC-005: Public wishes must NEVER expose guest phone numbers');

// Verify deleting a guest in Customer A does not affect Customer B
setCustomerNamespaceOverride('invite-customer-a');
await mockService.deleteGuest(guestsA[0].id);
assert.equal((await mockService.getGuests()).length, 0, 'Customer A RSVP deleted');
setCustomerNamespaceOverride('invite-customer-b');
assert.equal((await mockService.getGuests()).length, 1, 'Customer B RSVP remains untouched');

// Reset namespace override
setCustomerNamespaceOverride(null);

// Verify firestore.rules & .gitattributes exist and enforce boundaries
const rulesContent = fs.readFileSync(path.join(projectRoot, 'firestore.rules'), 'utf8');
assert.ok(rulesContent.includes('match /rsvps/{document}'), 'firestore.rules must define /rsvps rules');
assert.ok(rulesContent.includes('allow read, update, delete: if isAuthenticatedCustomer()'), 'rsvps read/delete must require auth');
assert.ok(rulesContent.includes('match /owners/{document}'), 'firestore.rules must define /owners allowlist');
assert.ok(rulesContent.includes("data.attendance in ['will_attend', 'wont_attend']"), 'rsvps create must validate attendance enum');
assert.ok(rulesContent.includes('keys().hasOnly('), 'rsvps & wishes create must enforce field allowlists');
assert.ok(rulesContent.includes('match /wishes/{document}'), 'firestore.rules must define /wishes rules');
assert.ok(rulesContent.includes("!('phone' in data)"), 'wishes rule must forbid phone field');

// Verify getWishes() never falls back to reading private rsvps collection (BS-03)
const firestoreServiceSrc = fs.readFileSync(path.join(projectRoot, 'src/services/firebase/firestore.js'), 'utf8');
const getWishesBlock = firestoreServiceSrc.slice(
  firestoreServiceSrc.indexOf('export const getWishes'),
  firestoreServiceSrc.indexOf('export const deleteWish')
);
assert.ok(!getWishesBlock.includes("collection(db, 'rsvps')"), 'BS-03: getWishes() must NOT query private rsvps collection');

// Verify calendar utility generates valid Google Calendar URL and .ics content
const calendarUtils = await import('../src/utils/calendarUtils.js');
const calStart = calendarUtils.resolveEventStartDate({ wedding: { date: '2026-11-24', startTime: '20:00' } });
assert.ok(calStart instanceof Date && !Number.isNaN(calStart.getTime()), 'calendarUtils must parse event date + startTime');
const gCalUrl = calendarUtils.buildGoogleCalendarUrl({ title: 'Test Event', startDate: calStart, location: 'Cairo' });
assert.ok(gCalUrl.startsWith('https://calendar.google.com/calendar/render?'), 'Google Calendar URL must be valid');
const icsText = calendarUtils.buildIcsContent({ title: 'Test Event', startDate: calStart, location: 'Cairo' });
assert.ok(icsText.includes('BEGIN:VCALENDAR') && icsText.includes('BEGIN:VEVENT') && icsText.includes('END:VCALENDAR'), 'ICS output must be valid RFC 5545');

const gitattributesContent = fs.readFileSync(path.join(projectRoot, '.gitattributes'), 'utf8');
assert.ok(gitattributesContent.includes('src/config/weddingConfig.js merge=ours'), '.gitattributes must protect weddingConfig.js');
console.log('✅ [Phase 2 & Phase 4] Customer Isolation Suite (ISO-TEST-01, mock-level; run npm run verify:live for live Firestore) + Hardened Rules & Calendar passed.');

// ─── 4. Phase 3 Multiple Event Types & 5-Theme Engine Tests ──────────
const expectedEventTypes = [
  'wedding',
  'engagement',
  'birthday',
  'private_party',
  'graduation',
  'baby_shower',
  'anniversary',
  'corporate',
  'conference',
  'family_reunion',
  'custom',
];
assert.equal(EVENT_TYPES.length, 11, 'Must support all 11 commercial event types (including family_reunion)');
for (const etId of expectedEventTypes) {
  assert.ok(isValidEventTypeId(etId), `Event type ${etId} must be valid`);
  const mergedEt = mergeConfig({ eventType: etId, groom: { name: 'اختبار', nameEn: 'Test' } });
  assert.equal(mergedEt.eventType, etId);
  assert.equal(mergedEt.eventMeta.id, etId);
}
assert.equal(WEDDING_THEMES.length, 6, 'Must include all 6 visual themes (including golden-theme)');
assert.ok(isValidThemeId('golden-theme'), 'golden-theme must be registered in WEDDING_THEMES');
for (const th of WEDDING_THEMES) {
  assert.ok(isValidThemeId(th.id));
}

// Verify backward compatibility with default Hamdy & Rodina weddingConfig.js
globalThis.localStorage.clear();
resetActiveConfig();
const defaultHamdyConfig = getActiveConfig();
assert.equal(defaultHamdyConfig.eventType, 'wedding');
assert.equal(defaultHamdyConfig.theme, 'default');
assert.equal(defaultHamdyConfig.groom.nameEn, 'Hamdy');
assert.equal(defaultHamdyConfig.bride.nameEn, 'Rodina');
console.log('✅ [Phase 3] All 11 Event Types, 6 Visual Themes, and Hamdy & Rodina backward compatibility verified.');

// ─── 5. Phase 5 Role Separation Tests (DASH-TEST-02 & OWNER-TEST-03) ─
const customerDashSource = fs.readFileSync(
  path.join(projectRoot, 'src/components/CustomerDashboard/CustomerDashboard.jsx'),
  'utf8'
);
const ownerAdminSource = fs.readFileSync(
  path.join(projectRoot, 'src/components/OwnerAdmin/OwnerAdmin.jsx'),
  'utf8'
);
assert.ok(
  !customerDashSource.includes('CUSTOMERS_REGISTRY_KEY') && !customerDashSource.includes('handleCreateCustomerRecord'),
  'CustomerDashboard must NOT contain Owner Admin customer provisioning controls'
);
assert.ok(
  ownerAdminSource.includes('403 — غير مصرح بالدخول (Owner Admin Disabled)'),
  'OwnerAdmin must enforce 403 gate when OWNER_ADMIN_ENABLED is false'
);
console.log('✅ [Phase 5] Customer Dashboard & Owner Admin separation verified (DASH-TEST-02 & OWNER-TEST-03).');

// ─── 6. Dynamic Agenda, Event-Specific Dress Code & Firestore Sync Tests ────
const {
  applyEventStartTimeToWedding,
  resolveEventStartTime,
  resolveAgendaWithStartTime,
} = await import('file:///' + path.join(projectRoot, 'src/utils/agendaUtils.js').replace(/\\/g, '/'));

const {
  WEDDING_LADIES_BROWN_SHADES,
  resolveDressCodeForEvent,
} = await import('file:///' + path.join(projectRoot, 'src/config/dressCodeConfig.js').replace(/\\/g, '/'));

const {
  computeChangedConfigPaths,
  mergeAdminManagedPaths,
  planRepoToFirestoreSync,
  jsObjectToFirestoreFields,
  firestoreDocToJsObject,
} = await import('file:///' + path.join(projectRoot, 'src/utils/configSync.js').replace(/\\/g, '/'));

const { default: repoWeddingConfig } = await import(
  'file:///' + path.join(projectRoot, 'src/config/weddingConfig.js').replace(/\\/g, '/')
);

// 6A. Agenda — Dynamic Event Start Time & Sequencing
assert.equal(resolveEventStartTime(defaultHamdyConfig.wedding).timeEn, '5:00 PM');
assert.equal(defaultHamdyConfig.agenda[0].timeEn, '5:00 PM', 'Agenda item #1 must match default 5:00 PM start time');
assert.equal(defaultHamdyConfig.agenda[0].timeAr, '٥:٠٠ مساءً', 'Agenda item #1 Arabic time must match start time');

const updatedWedding8pm = applyEventStartTimeToWedding(defaultHamdyConfig.wedding, '20:00');
assert.equal(updatedWedding8pm.startTime, '20:00');
assert.equal(updatedWedding8pm.timeEn, '8:00 PM');
assert.equal(updatedWedding8pm.time, '٨:٠٠ مساءً');
assert.ok(updatedWedding8pm.dateTime.includes('T20:00'), 'dateTime must stay synced with startTime');

const cfgAt8pm = mergeConfig({ wedding: updatedWedding8pm });
assert.equal(cfgAt8pm.agenda[0].timeEn, '8:00 PM', 'Agenda item #1 must automatically update to 8:00 PM');
assert.equal(cfgAt8pm.agenda[0].timeAr, '٨:٠٠ مساءً');
assert.equal(cfgAt8pm.agenda[1].timeEn, '9:30 PM', 'Subsequent offset item must shift chronologically to 9:30 PM');

// Custom subsequent item preserved when chronologically valid, shifted when overtaken
const customAgenda = [
  { id: 'ag-1', offsetMinutes: 0, titleEn: 'Arrival', titleAr: 'الاستقبال' },
  { id: 'ag-2', time24: '21:00', customTime: true, titleEn: 'Dinner', titleAr: 'العشاء' },
];
const agendaWith7pmStart = resolveAgendaWithStartTime(customAgenda, { startTime: '19:00' });
assert.equal(agendaWith7pmStart[0].timeEn, '7:00 PM');
assert.equal(agendaWith7pmStart[1].timeEn, '9:00 PM', 'Valid custom subsequent time must be preserved');

const agendaWith10pmStart = resolveAgendaWithStartTime(customAgenda, { startTime: '22:00' });
assert.equal(agendaWith10pmStart[0].timeEn, '10:00 PM');
assert.notEqual(agendaWith10pmStart[1].timeEn, '9:00 PM', 'Overtaken subsequent item must shift to maintain sequence');

// Persistence across simulated page refresh
saveActiveConfig(cfgAt8pm);
const reloadedAfterRefresh = getActiveConfig();
assert.equal(reloadedAfterRefresh.wedding.startTime, '20:00');
assert.equal(reloadedAfterRefresh.agenda[0].timeEn, '8:00 PM', 'Agenda start time must persist after refresh');
console.log('✅ [Agenda] Dynamic event start time, sequencing, and persistence verified.');

// 6B. Dress Code — Wedding Solid Brown Shade & Per-Event Isolation
assert.ok(WEDDING_LADIES_BROWN_SHADES.length >= 6, 'Wedding must offer clear solid brown shade options');
for (const shade of WEDDING_LADIES_BROWN_SHADES) {
  assert.ok(/^#[0-9A-Fa-f]{6}$/.test(shade.hex), `Shade ${shade.id} must have valid hex color preview`);
}

const weddingWithDarkChoc = mergeConfig({
  eventType: 'wedding',
  dressCode: {
    byEventType: {
      wedding: { ladiesBrownShade: 'dark-chocolate' },
      engagement: { styleOption: 'garden-chic', ladiesDescEn: 'Custom engagement attire' },
    },
  },
});

const resolvedWeddingDc = resolveDressCodeForEvent(weddingWithDarkChoc, 'wedding');
assert.equal(resolvedWeddingDc.supportsLadiesBrownShade, true);
assert.equal(resolvedWeddingDc.ladiesBrownShade, 'dark-chocolate');
assert.equal(resolvedWeddingDc.selectedBrownShade.hex, '#4E3122');
assert.equal(resolvedWeddingDc.selectedBrownShade.nameEn, 'Dark Chocolate');

const resolvedEngagementDc = resolveDressCodeForEvent(weddingWithDarkChoc, 'engagement');
assert.equal(resolvedEngagementDc.supportsLadiesBrownShade, false);
assert.equal(resolvedEngagementDc.selectedBrownShade, null, 'Engagement must NOT inherit Wedding brown shade');
assert.equal(resolvedEngagementDc.styleOption, 'garden-chic');
assert.equal(resolvedEngagementDc.ladiesDescEn, 'Custom engagement attire');
assert.notEqual(
  resolvedEngagementDc.noteDescEn,
  resolvedWeddingDc.noteDescEn,
  'Engagement must NOT reuse Wedding dress code notes'
);

const resolvedCorporateDc = resolveDressCodeForEvent(weddingWithDarkChoc, 'corporate');
assert.equal(resolvedCorporateDc.selectedBrownShade, null, 'Corporate must NOT inherit Wedding brown shade');
assert.equal(resolvedCorporateDc.styleOption, 'business-formal');
console.log('✅ [Dress Code] Wedding solid brown shade dropdown & per-event isolation verified.');

// 6C. Repo-to-Firestore Sync, Conflict Prevention & Idempotency
const initialSyncPlan = planRepoToFirestoreSync(repoWeddingConfig, null, {
  commitSha: 'test-sha-1',
  nowIso: '2026-12-03T10:00:00.000Z',
});
assert.equal(initialSyncPlan.action, 'create');
assert.equal(initialSyncPlan.hasChanges, true);

// Running sync again with same repo config must be a no-op (idempotent)
const idempotentPlan = planRepoToFirestoreSync(repoWeddingConfig, initialSyncPlan.mergedDocument, {
  commitSha: 'test-sha-1',
  nowIso: '2026-12-03T10:05:00.000Z',
});
assert.equal(idempotentPlan.action, 'noop', 'Repeated sync with same repo must be idempotent');
assert.equal(idempotentPlan.hasChanges, false);

// Simulate Owner Admin changing start time to 8:00 PM & Wedding brown shade to espresso-brown directly in Firestore
const adminTiming8pm = applyEventStartTimeToWedding(initialSyncPlan.mergedDocument.wedding, '20:00');
const adminEditedConfig = mergeConfig({
  ...initialSyncPlan.mergedDocument,
  shared: {
    ...initialSyncPlan.mergedDocument.shared,
    startTime: adminTiming8pm.startTime,
    timeEn: adminTiming8pm.timeEn,
    timeAr: adminTiming8pm.time,
    dateTime: adminTiming8pm.dateTime,
  },
  wedding: adminTiming8pm,
  dressCode: {
    ...initialSyncPlan.mergedDocument.dressCode,
    byEventType: {
      ...(initialSyncPlan.mergedDocument.dressCode?.byEventType || {}),
      wedding: {
        ...(initialSyncPlan.mergedDocument.dressCode?.byEventType?.wedding || {}),
        ladiesBrownShade: 'espresso-brown',
      },
    },
  },
});
const adminChangedPaths = computeChangedConfigPaths(initialSyncPlan.mergedDocument, adminEditedConfig);
assert.ok(adminChangedPaths.includes('shared.startTime'), 'Must detect Admin shared.startTime edit');
assert.ok(adminChangedPaths.includes('wedding.startTime'), 'Must detect Admin wedding.startTime edit');
assert.ok(
  adminChangedPaths.includes('dressCode.byEventType.wedding.ladiesBrownShade'),
  'Must detect Admin brown shade edit'
);
assert.ok(adminChangedPaths.includes('agenda'), 'Must detect Admin agenda update');

const liveFirestoreDocAfterAdmin = {
  ...adminEditedConfig,
  customUnrelatedField: 'keep-me-intact',
  _syncMeta: mergeAdminManagedPaths(
    initialSyncPlan.mergedDocument._syncMeta,
    adminChangedPaths,
    '2026-12-03T11:00:00.000Z'
  ),
};

// Developer updates unrelated repo field (`venue.nameEn`) and pushes to GitHub
const updatedRepoConfig = {
  ...repoWeddingConfig,
  venue: {
    ...repoWeddingConfig.venue,
    nameEn: 'Grand Nile Ballroom',
  },
};

const conflictSafePlan = planRepoToFirestoreSync(updatedRepoConfig, liveFirestoreDocAfterAdmin, {
  commitSha: 'test-sha-2',
  nowIso: '2026-12-03T12:00:00.000Z',
});
assert.equal(conflictSafePlan.action, 'update');
assert.ok(conflictSafePlan.updatedFields.includes('venue.nameEn'), 'Must sync changed repo venue.nameEn');
assert.equal(conflictSafePlan.mergedDocument.venue.nameEn, 'Grand Nile Ballroom');
assert.equal(
  conflictSafePlan.mergedDocument.wedding.startTime,
  '20:00',
  'Must preserve Admin-managed wedding.startTime'
);
assert.equal(
  conflictSafePlan.mergedDocument.agenda[0].timeEn,
  '8:00 PM',
  'Must preserve Admin-managed agenda item #1 start time'
);
assert.equal(
  conflictSafePlan.mergedDocument.dressCode.byEventType.wedding.ladiesBrownShade,
  'espresso-brown',
  'Must preserve Admin-managed Wedding brown shade'
);
assert.equal(
  conflictSafePlan.mergedDocument.customUnrelatedField,
  'keep-me-intact',
  'Must never drop unrelated fields on config/wedding'
);
assert.ok(
  !conflictSafePlan.updateMaskFieldPaths.includes('dressCode'),
  'Unchanged admin-managed dressCode must not be in updateMask'
);

// Firestore REST value serialization lossless round-trip
const restFields = jsObjectToFirestoreFields(conflictSafePlan.patchDocument);
const roundTripped = firestoreDocToJsObject({ fields: restFields });
assert.equal(roundTripped.venue.nameEn, 'Grand Nile Ballroom');
assert.ok(Array.isArray(roundTripped._syncMeta.adminManagedPaths));
assert.ok(roundTripped._syncMeta.adminManagedPaths.includes('wedding.startTime'));

// Verify GitHub Actions workflow preserves GitHub Pages & isolates service account secret
const workflowYaml = fs.readFileSync(path.join(projectRoot, '.github/workflows/deploy.yml'), 'utf8');
assert.ok(workflowYaml.includes('peaceiris/actions-gh-pages@v3'), 'Must preserve GitHub Pages gh-pages deployment');
assert.ok(workflowYaml.includes('actions/deploy-pages@v4'), 'Must preserve GitHub Pages deployment action');
assert.ok(!workflowYaml.includes('firebase-hosting') && !workflowYaml.includes('FirebaseExtended/action-hosting-deploy'), 'Must NOT migrate to Firebase Hosting');
assert.ok(workflowYaml.includes('node scripts/sync-wedding-config.mjs'), 'Workflow must run Firestore sync script');
assert.ok(workflowYaml.includes('FIREBASE_SERVICE_ACCOUNT: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}'), 'Sync must use GitHub Secret');
const buildStepBlock = workflowYaml.split('Build production bundle')[1]?.split('Verify bundle security')[0] || '';
assert.ok(!buildStepBlock.includes('FIREBASE_SERVICE_ACCOUNT'), 'Build step must NEVER receive FIREBASE_SERVICE_ACCOUNT');
console.log('✅ [Sync & Deployment] Conflict-safe Firestore sync, idempotency, REST serialization, and GitHub Pages workflow verified.');

// ─── 7. Event-Type Schema Engine & Centralized Fallback Resolution Tests ────
const {
  EVENT_SCHEMAS,
  ALL_EVENT_SCHEMA_IDS,
  CONFIG_SCHEMA_VERSION,
  validateEventConfig,
} = await import('file:///' + path.join(projectRoot, 'src/config/eventSchemas.js').replace(/\\/g, '/'));

const {
  isEmptyValue,
  migrateLegacyConfigToV2,
  resolvePublicInvitationModel,
} = await import('file:///' + path.join(projectRoot, 'src/utils/fallbackResolver.js').replace(/\\/g, '/'));

// 7A. Verify all 11 schemas exist and are strictly isolated
assert.equal(ALL_EVENT_SCHEMA_IDS.length, 11, 'EVENT_SCHEMAS must define all 11 event types');
for (const etId of expectedEventTypes) {
  assert.ok(EVENT_SCHEMAS[etId], `Schema must exist for ${etId}`);
  const fieldKeys = EVENT_SCHEMAS[etId].fields.map((f) => f.key);
  if (etId !== 'wedding') {
    assert.ok(!fieldKeys.some((k) => k.startsWith('groom.') || k.startsWith('bride.')), `${etId} schema must NOT contain Wedding groom/bride fields`);
  }
}
assert.ok(EVENT_SCHEMAS.birthday.fields.some((f) => f.key === 'age'), 'Birthday schema must include age');
assert.ok(EVENT_SCHEMAS.corporate.fields.some((f) => f.key === 'speakers'), 'Corporate schema must include speakers');
assert.ok(EVENT_SCHEMAS.conference.fields.some((f) => f.key === 'tracksEn'), 'Conference schema must include tracks');
assert.ok(EVENT_SCHEMAS.family_reunion.fields.some((f) => f.key === 'potluckInstructionsEn'), 'Family Reunion schema must include potluckInstructions');
assert.ok(EVENT_SCHEMAS.family_reunion.fields.some((f) => f.key === 'lodgingInfoEn'), 'Family Reunion schema must include lodgingInfo');

// 7B. Per-event validation
assert.equal(validateEventConfig(defaultHamdyConfig).valid, true);
assert.equal(validateEventConfig({ eventType: 'invalid_type' }).valid, false);
assert.equal(validateEventConfig({ eventType: 'birthday', shared: { date: 'not-a-date' } }).valid, false);
assert.equal(validateEventConfig({ eventType: 'corporate', eventData: { corporate: { registrationUrl: 'javascript:alert(1)' } } }).valid, false);

// 7C. Empty / null / whitespace / technical placeholder detection & fallback resolution across ALL 11 types
assert.equal(isEmptyValue(undefined), true);
assert.equal(isEmptyValue(null), true);
assert.equal(isEmptyValue(''), true);
assert.equal(isEmptyValue('   '), true);
assert.equal(isEmptyValue('undefined'), true);
assert.equal(isEmptyValue('null'), true);
assert.equal(isEmptyValue('N/A'), true);
assert.equal(isEmptyValue('Add text here'), true);
assert.equal(isEmptyValue('Real Value'), false);

for (const etId of expectedEventTypes) {
  // Construct an intentionally empty/polluted instance with blanks, null, whitespace, and technical placeholders
  const emptyInstance = {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    eventType: etId,
    shared: {
      titleAr: '   ',
      titleEn: 'undefined',
      descriptionAr: null,
      descriptionEn: 'N/A',
      date: '',
      startTime: '20:00',
      endTime: '',
      venue: { nameAr: 'Add text here', nameEn: '', addressAr: '', addressEn: '', cityAr: '', cityEn: '', mapsUrl: '' },
      rsvp: { enabled: true, deadline: '   ' },
    },
    eventData: { [etId]: {} },
    agendaByEventType: {
      [etId]: {
        enabled: true,
        items: [
          { id: 'ag-1', offsetMinutes: 0, titleEn: 'Welcome', titleAr: 'الترحيب' },
          { id: 'ag-bad', offsetMinutes: 60, titleEn: '   ', titleAr: '' }, // Incomplete item must be filtered out!
        ],
      },
    },
    wishlist: { enabled: true, instapay: '', bankAccount: '', registryUrl: '', items: [] },
  };

  for (const lang of ['en', 'ar']) {
    const model = resolvePublicInvitationModel(emptyInstance, lang);
    // Must NEVER expose technical placeholders
    const serialized = JSON.stringify({
      hero: model.hero,
      venue: model.venue,
      rsvp: model.rsvp,
      wishes: model.wishes,
      footer: model.footer,
    });
    assert.ok(!serialized.includes('"undefined"') && !serialized.includes('"N/A"') && !serialized.includes('"Add text here"'), `${etId} (${lang}) must never leak technical placeholders`);
    assert.ok(model.hero.primaryHeading.length > 0, `${etId} (${lang}) must resolve non-empty default hero heading`);
    assert.equal(model.venue.isVenueTbd, true, `${etId} (${lang}) empty venue must trigger fallback`);
    assert.equal(model.venue.showMap, false, `${etId} (${lang}) empty venue must hide map`);
    assert.equal(model.venue.showDirectionsCta, false, `${etId} (${lang}) empty venue must hide directions button`);
    assert.equal(model.rsvp.deadline, null, `${etId} (${lang}) empty deadline must be hidden`);
    assert.equal(model.wishlist.enabled, false, `${etId} (${lang}) empty wishlist must be hidden`);
    assert.equal(model.details.agendaItems.length, 1, `${etId} (${lang}) incomplete agenda item must be filtered out`);
    assert.equal(model.details.agendaItems[0].time24, '20:00', `${etId} (${lang}) agenda item #1 must follow 20:00 start time`);
    if (etId !== 'wedding') {
      assert.ok(!model.footer.displayName.includes('Hamdy') && !model.footer.displayName.includes('Rodina'), `${etId} (${lang}) footer must NEVER leak Hamdy & Rodina`);
      assert.equal(model.hosts.weddingFamilyCards, null, `${etId} (${lang}) must NEVER render Wedding family cards`);
    }
  }
}

// 7D. Verify Birthday, Corporate, and Family Reunion event-specific rendering models
const birthdayModel = resolvePublicInvitationModel({
  eventType: 'birthday',
  shared: { startTime: '19:30', endTime: '23:00', venue: { nameEn: 'Skyline Lounge' }, rsvp: { deadline: 'June 1' } },
  eventData: { birthday: { celebrantNameEn: 'Maya', age: '30', partyThemeEn: 'Disco Night', giftPolicyEn: 'No gifts please!' } },
}, 'en');
assert.equal(birthdayModel.hero.primaryHeading, 'Maya');
assert.equal(birthdayModel.hero.showCoupleConnector, false, 'Birthday must NOT show couple & connector');
assert.equal(birthdayModel.hero.milestoneBadge, 'Celebrating #30');
assert.equal(birthdayModel.rsvp.deadline, 'June 1');
assert.ok(birthdayModel.hosts.infoCards.some((c) => c.id === 'theme' && c.value === 'Disco Night'));

const reunionModel = resolvePublicInvitationModel({
  eventType: 'family_reunion',
  shared: { startTime: '11:00', venue: { nameEn: 'Cedar Park' } },
  eventData: { family_reunion: { familyNameEn: 'The Kouta Family', potluckInstructionsEn: 'Bring a side dish', lodgingInfoEn: 'Grand Hotel block code FAM26' } },
}, 'en');
assert.equal(reunionModel.hero.primaryHeading, 'The Kouta Family');
assert.equal(reunionModel.dressCode.enabled, false, 'Family Reunion dress code must default to hidden unless enabled');
assert.ok(reunionModel.hosts.infoCards.some((c) => c.id === 'potluck' && c.value.includes('side dish')));
assert.ok(reunionModel.hosts.infoCards.some((c) => c.id === 'lodging' && c.value.includes('FAM26')));

// 7E. Verify Legacy v1 Wedding backward-compatibility migration
const migratedLegacy = migrateLegacyConfigToV2(repoWeddingConfig);
assert.equal(migratedLegacy.schemaVersion, CONFIG_SCHEMA_VERSION);
assert.equal(migratedLegacy.eventType, 'wedding');
assert.equal(migratedLegacy.eventData.wedding.groom.nameEn, 'Hamdy');
assert.equal(migratedLegacy.eventData.wedding.bride.nameEn, 'Rodina');
assert.equal(migratedLegacy.shared.startTime, '17:00');
const legacyWeddingModel = resolvePublicInvitationModel(repoWeddingConfig, 'en');
assert.equal(legacyWeddingModel.hero.primaryHeading, 'Hamdy');
assert.equal(legacyWeddingModel.hero.secondaryHeading, 'Rodina');
assert.equal(legacyWeddingModel.hero.showCoupleConnector, true);
assert.equal(legacyWeddingModel.details.agendaItems[0].timeDisplay, '5:00 PM');
console.log('✅ [Event Engine & Fallbacks] All 11 independent schemas, fallback resolution, legacy v1 migration, and isolation verified.');

console.log('\n🎉 ALL STAGE A & EVENT-TYPE CONFIGURATION ENGINE ACCEPTANCE TESTS PASSED!');
