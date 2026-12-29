/**
 * Shared zero-dependency Google OAuth2 + Firestore REST helper for CI & operator scripts.
 * Reads FIREBASE_SERVICE_ACCOUNT from env (raw JSON or base64-encoded JSON) or --sa <path>.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

const base64UrlEncode = (input) => {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

export const loadServiceAccount = (saFilePath = null) => {
  let rawValue = '';
  if (saFilePath) {
    rawValue = fs.readFileSync(saFilePath, 'utf8');
  } else {
    rawValue = process.env.FIREBASE_SERVICE_ACCOUNT || '';
  }

  if (!rawValue || !rawValue.trim()) {
    throw new Error(
      'Missing FIREBASE_SERVICE_ACCOUNT. Set the FIREBASE_SERVICE_ACCOUNT env var or pass --sa path/to/service-account.json.'
    );
  }

  const trimmed = rawValue.trim();
  const jsonText = trimmed.startsWith('{')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');

  const parsed = JSON.parse(jsonText);
  for (const field of ['client_email', 'private_key', 'project_id']) {
    if (!parsed[field] || typeof parsed[field] !== 'string') {
      throw new Error(`Service account JSON is missing required field "${field}".`);
    }
  }
  parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  return parsed;
};

export const getAccessToken = async (serviceAccount) => {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: serviceAccount.client_email,
      sub: serviceAccount.client_email,
      aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/datastore',
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(serviceAccount.private_key));

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signingInput}.${signature}`,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`OAuth token exchange failed (${res.status}): ${body.error_description || body.error || 'unknown'}`);
  }
  return body.access_token;
};

export const firestoreBaseUrl = (projectId) =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;

export const listCollectionDocs = async (projectId, collectionName, accessToken) => {
  const docs = [];
  let pageToken = '';
  const base = `${firestoreBaseUrl(projectId)}/${encodeURIComponent(collectionName)}`;

  do {
    const url = `${base}?pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) return docs;
    if (!res.ok) {
      throw new Error(`Failed to list ${collectionName} (${res.status}): ${body.error?.message || JSON.stringify(body)}`);
    }
    if (Array.isArray(body.documents)) {
      docs.push(...body.documents);
    }
    pageToken = body.nextPageToken || '';
  } while (pageToken);

  return docs;
};

export const writeDocumentRaw = async (projectId, collectionName, docId, fields, accessToken) => {
  const url = `${firestoreBaseUrl(projectId)}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`Failed to write ${collectionName}/${docId} (${res.status}): ${body.error?.message || res.statusText}`);
  }
  return res.json();
};

export const getArgValue = (argv, flag) => {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : null;
};
