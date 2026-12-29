# Architecture, I/O Flow, Protocols & Customer Debugging Runbook

This guide explains how every layer of the Digital Invitation Platform communicates (exact protocols & auth boundaries) and how to diagnose and fix any customer issue in under 60 seconds.

---

## 1. End-to-End I/O Flow & Protocols

```mermaid
flowchart TB
    subgraph Client["1. Browser (Guest / Host / Operator)"]
        G["Public Guest<br/>(Phone / WhatsApp Browser)"]
        H["Customer Host<br/>(#dashboard)"]
        O["Owner Admin<br/>(#owner-admin)"]
        LS["Browser localStorage<br/>(Scoped Cache + RSVP Lock)"]
    end

    subgraph Hosting["2. Static Hosting (GitHub Pages)"]
        GH["GitHub Pages CDN<br/>(dist/ HTML, CSS, JS)"]
    end

    subgraph CI["3. CI/CD Pipeline (GitHub Actions)"]
        WF["deploy.yml / reusable-deploy.yml"]
        SYNC["sync-wedding-config.mjs"]
        BAK["backup-firestore.yml<br/>(Nightly 02:00 UTC)"]
    end

    subgraph Firebase["4. Isolated Customer Firebase Project"]
        AUTH["Firebase Auth<br/>(Email/Password + JWT)"]
        RULES["firestore.rules<br/>(Security Gate)"]
        CFG["config/wedding"]
        RSVPS["rsvps (Private PII)"]
        WISHES["wishes (Public PII-Free)"]
        GAL["gallery"]
    end

    G -->|"1. HTTPS GET (TLS 1.3)"| GH
    H -->|"1. HTTPS GET (TLS 1.3)"| GH
    G <-->|"Read/Write Cache"| LS

    G -->|"2. HTTPS / WebChannel (Real-Time Stream)"| RULES
    H -->|"2a. HTTPS REST (Sign-In -> ID Token JWT)"| AUTH
    AUTH -->|"ID Token attached to requests"| RULES
    O -->|"HTTPS REST + Auth JWT"| RULES

    RULES -->|"Public Read / Auth Write"| CFG
    RULES -->|"Public Create / Auth Read+Write"| RSVPS
    RULES -->|"Public Read+Create / Auth Delete"| WISHES
    RULES -->|"Public Read / Auth Write"| GAL

    WF -->|"3a. Vite Build + Inject VITE_* Secrets"| GH
    WF -->|"3b. OAuth2 RS256 JWT (Service Account)"| SYNC
    SYNC -->|"HTTPS PATCH (updateMask, Bypasses Rules)"| CFG
    BAK -->|"OAuth2 RS256 JWT -> HTTPS GET"| Firebase
```

---

## 2. How Firebase Runs in This Project

GitHub Pages serves static HTML/CSS/JS only (no backend server). **Firebase acts as the live database and authentication service**, with **one isolated Firebase project per customer**.

### Two Connection Paths
1. **Browser (Public Guests & Customer Dashboard) — Uses the 6 `VITE_FIREBASE_*` keys**
   - Loaded from `.env` (local dev) or **GitHub Actions Secrets** (production build).
   - Initialized in `src/services/firebase/config.js`.
   - These keys identify *which* Firebase project the browser connects to; **security is enforced server-side by `firestore.rules` + Firebase Auth**.
2. **GitHub Actions & Operator Scripts (Server-Side) — Uses `FIREBASE_SERVICE_ACCOUNT`**
   - Privileged private key stored **only** in GitHub Actions Secrets (never bundled into frontend code).
   - Used by:
     - `scripts/sync-wedding-config.mjs` (conflict-safe `weddingConfig.js` → Firestore sync on deploy)
     - `scripts/backup-firestore.mjs` & `scripts/restore-firestore.mjs` (nightly backup & disaster recovery)
     - `scripts/migrate-legacy-wishes.mjs` (one-time PII-free wishes migration)

### Firestore Collections & Access Matrix

| Collection | Stored Data | Public Guests (Unauthenticated) | Authenticated Customer (`#dashboard`) |
|---|---|---|---|
| **`config/wedding`** | Live event config (date, start time, agenda, dress code, theme, venue) | **Read only** | **Read & Write** (live edits without redeploy) |
| **`rsvps`** | Guest name, **phone number**, attendance, companions, message, `customAnswers` | **Create only** (validated by `isValidRsvpCreate`) | **Read, Update, Delete** |
| **`wishes`** | Guest name + congratulations message **only** (`phone` forbidden) | **Read & Create** (validated by `isValidWishCreate`) | **Read, Update, Delete** |
| **`gallery`** | Event photo URLs & sort order | **Read only** | **Read & Write** |
| **`owners`** | Optional UID allowlist (`owners/_enforced` + `owners/{uid}`) | **No access** | **Read own UID only** (managed via Admin SDK) |

---

## 3. Protocols Used at Every Layer

| Hop | Input → Output | Protocol / Mechanism | Auth Used |
|---|---|---|---|
| **Site Load** | Browser → GitHub Pages | `HTTPS GET` (static assets) | None (public) |
| **Live Config & Gallery** | Browser → Firestore | `HTTPS` + Firestore **WebChannel** (`onSnapshot` real-time stream) | None (enforced by `firestore.rules`) |
| **Guest RSVP Submit** | Form → `rsvps` + `wishes` | `HTTPS` (Firestore JS SDK `addDoc`) | None (field & enum allowlists in `firestore.rules`) |
| **Host Login (`#dashboard`)** | Email/Pass → Firebase Auth | `HTTPS POST` (`identitytoolkit.googleapis.com`) → **Firebase ID Token (JWT)** | Email + Password |
| **Host Reads/Edits RSVPs** | Dashboard → `rsvps` / `gallery` | `HTTPS` + `Authorization: Bearer <Firebase ID Token>` | Verified by `firestore.rules` |
| **Config Sync on Deploy** | GitHub Actions → Firestore | `RS256 JWT` → `oauth2.googleapis.com` → `HTTPS PATCH` (`firestore.googleapis.com/v1`) | `FIREBASE_SERVICE_ACCOUNT` (GitHub Secret) |
| **Nightly Backup / Restore** | Script → Firestore | `RS256 JWT` → `HTTPS GET / PATCH` (Firestore REST v1) | `FIREBASE_SERVICE_ACCOUNT` |

---

## 4. Customer Debugging Runbook (Symptom → Root Cause → Fix)

Use this checklist whenever a customer reports an issue:

| Customer Symptom | Layer to Check | How to Diagnose | Fix |
|---|---|---|---|
| **Gallery stuck loading, Wishes empty, RSVP won't submit** | **Build / GitHub Secrets** | Open site → `F12` Console. Look for `[FirebaseConfig] VITE_FIREBASE_ENABLED is true, but VITE_FIREBASE_API_KEY... is missing` | Add the 6 `VITE_FIREBASE_*` secrets in the customer's GitHub Repo Settings → re-run `Deploy` workflow |
| **Wishes Wall is empty (or `permission-denied` in console)** | **Firestore Rules / Migration** | Run: `npm run verify:live -- --project <customer-project-id>` | Deploy rules: `npx firebase-tools deploy --only firestore:rules --project <id>` (and run `npm run migrate:wishes` if upgrading an older project) |
| **RSVP form shows only `✓ Already submitted`** | **Browser `localStorage`** | Guest/host already submitted an RSVP in that browser (`wedding_rsvp_submitted__<slug>`) | Clear site storage (`localStorage.clear(); location.reload();`) or test in Incognito |
| **Host cannot log in to `#dashboard`** | **Firebase Auth** | Check `F12` Network tab for `identitytoolkit` error (`auth/unauthorized-domain` or `auth/invalid-credential`) | Add `<owner>.github.io` to **Firebase Console → Auth → Settings → Authorized domains**, or reset user password in Firebase Auth |
| **`#owner-admin` shows `403 Owner Admin Disabled`** | **Intentional Security Gate** | Expected on all customer sites (`VITE_ENABLE_OWNER_ADMIN=false`) | Never enable on customer repos; edit from your local workbench (`npm run dev`) or operator repo |
| **Changes in `weddingConfig.js` didn't appear live** | **CI Sync / Conflict Protection** | Check GitHub Actions → `Synchronize weddingConfig to Firestore` logs | 1) Confirm `FIREBASE_SERVICE_ACCOUNT` secret is set. 2) If the field was previously edited in Owner Admin, run workflow manually with `force_repo_overwrite = true` |
| **WhatsApp link preview shows wrong photo/title** | **Build-Time OG Meta Tags** | Inspect `<meta property="og:...">` in page source | Set `VITE_OG_TITLE`, `VITE_OG_IMAGE`, `VITE_SITE_URL` secrets (and place custom `og-image.jpg` in customer repo `public/`), then re-deploy |
| **Accidentally deleted RSVPs / corrupted config** | **Disaster Recovery** | Download latest artifact from GitHub Actions → **Nightly Firestore Backup** | Run: `npm run restore:firestore -- --in backups/firestore-backup.json --sa path/to/sa.json` |

---

## 5. Essential Operator Diagnostic Commands

```powershell
# 1. Verify live Firestore security rules (checks rsvps blocked, config write blocked, wishes readable)
npm run verify:live -- --project <firebase-project-id>

# 2. Deploy hardened Firestore rules to a customer project
npx firebase-tools deploy --only firestore:rules --project <firebase-project-id>

# 3. Migrate legacy guest wishes from rsvps -> wishes (PII-free, idempotent)
npm run migrate:wishes -- --sa "C:\path\to\<project>-service-account.json"

# 4. Run a manual full Firestore backup (config, rsvps, wishes, gallery, wishlist)
npm run backup:firestore -- --sa "C:\path\to\<project>-service-account.json"

# 5. Restore from a backup JSON (add --dry-run first to preview)
npm run restore:firestore -- --in "backups/<backup-file>.json" --sa "C:\path\to\<project>-service-account.json" --dry-run
```
