/**
 * Live Firestore Security Probe (Gate A — BS-01 / BS-05)
 *
 * Verifies with ZERO authentication against a real Firebase project that:
 *   1. Private `rsvps` collection is BLOCKED (PERMISSION_DENIED) — protects guest phones/PII.
 *   2. Unauthenticated write to `config/` is BLOCKED (PERMISSION_DENIED).
 *   3. Public `config/wedding` is READABLE (200).
 *   4. Public PII-free `wishes` collection is READABLE (200).
 *
 * Usage:
 *   node scripts/probe-firestore-security.mjs --project <firebase-project-id>
 *   (or reads VITE_FIREBASE_PROJECT_ID from env / .env)
 */
import fs from 'node:fs';
import path from 'node:path';
import { getArgValue } from './lib/firestore-admin-rest.mjs';

const readEnvProjectId = () => {
  if (process.env.VITE_FIREBASE_PROJECT_ID) return process.env.VITE_FIREBASE_PROJECT_ID;
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const line = fs
      .readFileSync(envPath, 'utf8')
      .split(/\r?\n/)
      .find((l) => /^\s*VITE_FIREBASE_PROJECT_ID\s*=/.test(l));
    if (line) return line.split('=')[1].trim();
  }
  return '';
};

const projectId = getArgValue(process.argv, '--project') || readEnvProjectId();
if (!projectId) {
  console.error('Usage: node scripts/probe-firestore-security.mjs --project <firebase-project-id>');
  process.exit(1);
}

const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
let failures = 0;

const report = (pass, label, detail) => {
  console.log(`${pass ? '✅ PASS' : '❌ FAIL'}  ${label} — ${detail}`);
  if (!pass) failures++;
};

console.log(`\n🔒 Probing live Firestore security for project: ${projectId}\n`);

// 1. Unauthenticated read of private rsvps MUST be denied
{
  const res = await fetch(`${base}/rsvps?pageSize=1`);
  const body = await res.json().catch(() => ({}));
  const denied = res.status === 403 || body.error?.status === 'PERMISSION_DENIED';
  report(
    denied,
    'Unauthenticated READ rsvps blocked (PII protection)',
    denied ? 'PERMISSION_DENIED' : `EXPOSED! HTTP ${res.status} — deploy firestore.rules immediately!`
  );
}

// 2. Unauthenticated write to config MUST be denied
{
  const probeId = `_security_probe_${Date.now()}`;
  const url = `${base}/config/${probeId}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { probe: { stringValue: 'unauthorized' } } }),
  });
  const body = await res.json().catch(() => ({}));
  const denied = res.status === 403 || body.error?.status === 'PERMISSION_DENIED';
  if (!denied) {
    // Clean up immediately if it was allowed
    await fetch(url, { method: 'DELETE' }).catch(() => {});
  }
  report(
    denied,
    'Unauthenticated WRITE config blocked',
    denied ? 'PERMISSION_DENIED' : `VULNERABLE! HTTP ${res.status} (probe doc deleted) — deploy firestore.rules immediately!`
  );
}

// 3. Unauthenticated read of config/wedding MUST succeed (or 404 on brand-new unseeded project)
{
  const res = await fetch(`${base}/config/wedding`);
  const ok = res.status === 200 || res.status === 404;
  report(
    ok,
    'Public READ config/wedding allowed',
    res.status === 200 ? 'HTTP 200 (seeded)' : res.status === 404 ? 'HTTP 404 (unseeded project)' : `HTTP ${res.status}`
  );
}

// 4. Unauthenticated read of public wishes collection MUST succeed
{
  const res = await fetch(`${base}/wishes?pageSize=1`);
  const ok = res.status === 200;
  report(
    ok,
    'Public READ wishes allowed (PII-free wall)',
    ok ? 'HTTP 200' : `HTTP ${res.status} — deploy firestore.rules`
  );
}

console.log('');
if (failures > 0) {
  console.error(`❌ Security probe FAILED with ${failures} issue(s). Do NOT accept paid traffic until resolved.`);
  process.exit(1);
}
console.log('🎉 Live Firestore security probe PASSED.');
