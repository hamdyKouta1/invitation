# Complete User Guide (A to Z) — Digital Invitation Platform

This guide walks you step-by-step from initial setup to creating, customizing, securing, and publishing isolated customer invitations on **GitHub Pages + Firebase**, including two complete real-world examples.

---

## 1. How the Platform Works (Architecture Overview)

Each customer gets **100% isolated infrastructure**: their own GitHub repository, GitHub Pages URL, and Firebase project.

```mermaid
flowchart LR
    A["Master Repo<br/>(hamdyKouta1/invitation)"] --> B["Customer Repo<br/>(owner/invite-slug)"]
    B -->|"Push to main"| C["GitHub Actions<br/>(.github/workflows/deploy.yml)"]
    C -->|"1. Build & Security Scan"| D["GitHub Pages<br/>(Public Invitation)"]
    C -->|"2. Conflict-Safe Sync"| E["Customer Firestore<br/>(config/wedding)"]
    E <-->|"Live Read / Real-Time"| D
    F["Owner Admin<br/>(#owner-admin)"] -->|"Live Save (No Redeploy)"| E
    G["Customer Dashboard<br/>(#dashboard)"] <-->|"Firebase Auth + Private RSVPs"| H["Customer Firestore<br/>(rsvps, wishes, gallery)"]
```

### The Three Views of Every Invitation Site
| View | URL | Who Uses It | Purpose |
|---|---|---|---|
| **Public Invitation** | `https://<owner>.github.io/<slug>/` | Guests | View event details, agenda, venue map, dress code, gallery, submit RSVP & wishes |
| **Customer Dashboard** | `https://<owner>.github.io/<slug>/#dashboard` | Event Host / Customer | Sign in with Firebase Auth to view/export RSVPs, manage gallery photos, moderate wishes |
| **Owner Admin** | `http://localhost:5173/#owner-admin` *(or published link if `VITE_ENABLE_OWNER_ADMIN=true`)* | Platform Operator (You) | Configure event types, themes, agenda, dress code, sections, download `weddingConfig.js`, and generate provisioning commands |

---

## 2. Prerequisites (One-Time Setup)

Install these tools once on your machine:

1. **Node.js 20 or 22+**: Verify with `node -v`
2. **Git**: Verify with `git --version`
3. **GitHub CLI (`gh`)**: Install from [cli.github.com](https://cli.github.com/) and log in:
   ```powershell
   gh auth login
   ```
4. **Firebase CLI**: Used via `npx firebase-tools` (no global install required):
   ```powershell
   npx firebase-tools login
   ```

---

## 3. Running Locally (Your Operator Workbench)

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Firebase Web Config keys:
   ```env
   VITE_FIREBASE_ENABLED=true
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project
   VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
3. Start the local dev server:
   ```powershell
   npm run dev
   ```
4. Open:
   - Public preview: `http://localhost:5173/`
   - Owner Admin: `http://localhost:5173/#owner-admin`
   - Customer Dashboard: `http://localhost:5173/#dashboard`

---

## 4. End-to-End Customer Provisioning (A to Z)

Follow Steps **A through F** whenever you onboard a new customer.

### Step A — Create an Isolated Firebase Project for the Customer

1. Open [Firebase Console](https://console.firebase.google.com/) → **Add project** (e.g. `invite-omar-yara-prod`).
2. **Enable Firestore Database**:
   - Build → Firestore Database → **Create database** → Production mode.
3. **Enable Firebase Authentication**:
   - Build → Authentication → Get Started → Sign-in method → Enable **Email/Password**.
   - Go to **Users** → **Add user** → enter the customer's email & password (this is what they use for `#dashboard`).
   - Go to **Settings → Authorized domains** → **Add domain** → add `<github-owner>.github.io` (for example `hamdykouta1.github.io`).
4. **Get the Web App Config**:
   - Project Settings (gear icon) → Your apps → Web (`</>`) → Register app → copy the `firebaseConfig` snippet.
5. **Download Service Account JSON** *(for automatic repo-to-Firestore config sync on deploy)*:
   - Project Settings → **Service accounts** → **Generate new private key** → save the JSON file locally (never commit this file to Git!).

---

### Step B — Configure the Event in Owner Admin (`#owner-admin`)

1. Open `http://localhost:5173/#owner-admin` and sign in.
2. **Tab 1 — Customers (`إدارة العملاء`)**:
   - Fill in Customer Name, Client Email, **GitHub Owner** (e.g. `hamdyKouta1` or another GitHub account), **Repo Slug** (e.g. `invite-omar-yara`), Event Type, and Theme.
   - Paste the Firebase Web Config snippet into the **Smart Firebase Parser** box — it automatically extracts all 6 Firebase fields.
   - Click **Add Customer**, then click **Load into Configurator**.
3. **Tab 2 — Visual Themes (`التصاميم والثيمات`)**:
   - Choose one of the 5 themes (`default`, `elegant-luxury`, `minimalist-modern`, `romantic-floral`, `royal-classic`) and preview live.
4. **Tab 3 — Event Configuration (`تجهيز إعدادات المناسبة`)**:
   - **Event Type**: Choose from 11 independent schemas (`wedding`, `engagement`, `birthday`, `private_party`, `graduation`, `baby_shower`, `anniversary`, `corporate`, `conference`, `family_reunion`, `custom`).
   - **Shared Details**: Set Event Date, **Start Time** (e.g. `8:00 PM` — automatically becomes the start time of Agenda Item #1), Venue Name/Address/Map URL, RSVP Deadline, and Max Guests.
   - **Event-Specific Details**: Only fields relevant to the chosen event type appear (e.g. Groom/Bride & Families for Wedding; Celebrant & Age for Birthday; Organization & Speakers for Corporate).
   - **Dress Code**: Isolated per event type. For **Wedding**, use the **Ladies' Permitted Solid Brown Shade** dropdown with visual color swatches.
   - **Agenda**: Edit titles and times; item #1 always stays synced to the configured event start time.
   - **Dynamic Sections**: Reorder sections, toggle visibility, or add custom sections.
   - **Resolved Preview**: Inspect the live resolved preview (showing custom vs. automatic fallback text).
   - Click **Download `weddingConfig.js`**.

---

### Step C — Create the Minimal 2-File Customer GitHub Repository (No Code Cloning!)

Each customer repo only contains **2 files** on `main` (`weddingConfig.js` + `.github/workflows/deploy.yml`). Zero React source code is cloned or copied into the customer's repo.

```powershell
# 1. Create a tiny folder with ONLY weddingConfig.js and the workflow caller
mkdir <slug>
cd <slug>
git init -b main
mkdir -p .github/workflows

# Copy your downloaded weddingConfig.js into: <slug>\weddingConfig.js

# 2. Create the reusable workflow caller (.github/workflows/deploy.yml)
@'
name: Deploy Customer Invitation
on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      force_repo_overwrite:
        description: 'Force weddingConfig.js to overwrite Admin-managed Firestore fields'
        required: false
        default: false
        type: boolean
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    uses: hamdyKouta1/invitation/.github/workflows/reusable-deploy.yml@main
    with:
      config_path: weddingConfig.js
      force_repo_overwrite: ${{ inputs.force_repo_overwrite || false }}
    # Explicit mapping (secrets: inherit does NOT cross GitHub users/orgs)
    secrets:
      VITE_BASE_PATH: ${{ secrets.VITE_BASE_PATH }}
      VITE_CUSTOMER_SLUG: ${{ secrets.VITE_CUSTOMER_SLUG }}
      VITE_FIREBASE_ENABLED: ${{ secrets.VITE_FIREBASE_ENABLED }}
      VITE_FIREBASE_API_KEY: ${{ secrets.VITE_FIREBASE_API_KEY }}
      VITE_FIREBASE_AUTH_DOMAIN: ${{ secrets.VITE_FIREBASE_AUTH_DOMAIN }}
      VITE_FIREBASE_PROJECT_ID: ${{ secrets.VITE_FIREBASE_PROJECT_ID }}
      VITE_FIREBASE_STORAGE_BUCKET: ${{ secrets.VITE_FIREBASE_STORAGE_BUCKET }}
      VITE_FIREBASE_MESSAGING_SENDER_ID: ${{ secrets.VITE_FIREBASE_MESSAGING_SENDER_ID }}
      VITE_FIREBASE_APP_ID: ${{ secrets.VITE_FIREBASE_APP_ID }}
      VITE_OG_TITLE: ${{ secrets.VITE_OG_TITLE }}
      VITE_OG_DESCRIPTION: ${{ secrets.VITE_OG_DESCRIPTION }}
      VITE_OG_IMAGE: ${{ secrets.VITE_OG_IMAGE }}
      VITE_SITE_URL: ${{ secrets.VITE_SITE_URL }}
      FIREBASE_SERVICE_ACCOUNT: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
'@ | Set-Content -Encoding UTF8 .github/workflows/deploy.yml

# 3. Create the customer repo under any GitHub user/org and push the 2 files
git add weddingConfig.js .github/workflows/deploy.yml
git commit -m "Configure customer invitation"
gh repo create <owner>/<slug> --public --source=. --remote=origin --push
```

*(Optional: if a customer has a custom `og-image.jpg` or MP3 file, put it in `<slug>/public/` and the reusable workflow will automatically overlay it during build.)*

---

### Step D — Deploy Hardened Firestore Security Rules

From your **master invitation repo folder** (where `firestore.rules` lives), run:

```powershell
npx firebase-tools deploy --only firestore:rules --project <firebase-project-id>
```

What this enforces in Firestore:
- `config/wedding`: Public read; only authenticated customer/operator can write.
- `rsvps`: Guests can submit (create) with schema validation; **only the authenticated customer can read/update/delete** (protects guest phone numbers).
- `wishes`: Public read & create (name + message only, phone field forbidden).
- `gallery`: Public read; authenticated customer write.

---

### Step E — Configure GitHub Actions Secrets (No `.env` Committed)

All production credentials are stored securely in **GitHub Actions Secrets** (never in `.env` inside Git):

```powershell
gh secret set VITE_BASE_PATH --repo <owner>/<slug> --body "/<slug>/"
gh secret set VITE_CUSTOMER_SLUG --repo <owner>/<slug> --body "<slug>"
gh secret set VITE_SITE_URL --repo <owner>/<slug> --body "https://<owner-lowercase>.github.io/<slug>/"
gh secret set VITE_OG_TITLE --repo <owner>/<slug> --body "<Event Title>"
gh secret set VITE_OG_IMAGE --repo <owner>/<slug> --body "https://<owner-lowercase>.github.io/<slug>/og-image.jpg"

gh secret set VITE_FIREBASE_ENABLED --repo <owner>/<slug> --body "true"
gh secret set VITE_FIREBASE_API_KEY --repo <owner>/<slug> --body "<apiKey>"
gh secret set VITE_FIREBASE_AUTH_DOMAIN --repo <owner>/<slug> --body "<firebase-project-id>.firebaseapp.com"
gh secret set VITE_FIREBASE_PROJECT_ID --repo <owner>/<slug> --body "<firebase-project-id>"
gh secret set VITE_FIREBASE_STORAGE_BUCKET --repo <owner>/<slug> --body "<firebase-project-id>.firebasestorage.app"
gh secret set VITE_FIREBASE_MESSAGING_SENDER_ID --repo <owner>/<slug> --body "<messagingSenderId>"
gh secret set VITE_FIREBASE_APP_ID --repo <owner>/<slug> --body "<appId>"

# Service account JSON for automatic weddingConfig.js -> Firestore sync during deployment
Get-Content -Raw "path\to\<firebase-project-id>-service-account.json" | gh secret set FIREBASE_SERVICE_ACCOUNT --repo <owner>/<slug>
```

> **Security Note:** Leave `VITE_ENABLE_OWNER_ADMIN` unset on customer repositories so `#owner-admin` stays locked (`403`) on customer sites. Only set `VITE_ENABLE_OWNER_ADMIN=true` on your own operator repository if you want `#owner-admin` accessible on your published link.

---

### Step F — Enable GitHub Pages & Trigger First Deployment

```powershell
# Enable GitHub Actions-based GitHub Pages
gh api -X POST repos/<owner>/<slug>/pages -f "build_type=workflow"

# Trigger the deployment workflow now that secrets & Pages are configured
gh workflow run deploy.yml --repo <owner>/<slug>
```

GitHub Actions automatically:
1. Checks out the customer's 2-file repo + the master engine (`hamdyKouta1/invitation`).
2. Injects the customer's `weddingConfig.js` into the engine and builds `./dist` using the customer's secrets.
3. Runs `node scripts/verify-stage-a.mjs --bundle-only` to verify zero leaked private secrets.
4. Runs `node scripts/sync-wedding-config.mjs` to sync `weddingConfig.js` into Firestore `config/wedding` (preserving any live Owner Admin edits).
5. Publishes **only `./dist`** directly to `https://<owner-lowercase>.github.io/<slug>/` via `actions/deploy-pages`.

---

## 5. Complete Worked Examples

### Example 1 — Engagement Invitation (Omar & Yara)

**Goal:** Publish an Engagement invitation under `hamdyKouta1/invite-omar-yara` using Firebase project `invite-omar-yara-prod` and the `romantic-floral` theme — **without cloning any source code**.

1. **Firebase Project:** Create `invite-omar-yara-prod`, enable Firestore + Email/Password Auth, add user `omar@example.com`, add `hamdykouta1.github.io` to Authorized Domains.
2. **Owner Admin (`#owner-admin`):**
   - Select Event Type: **`engagement`**
   - Select Theme: **`romantic-floral`**
   - Shared Details: Date `2026-10-15`, Start Time `7:30 PM`, Venue `Four Seasons Nile Plaza, Cairo`, RSVP Max Guests `4`, RSVP Deadline `2026-10-05`.
   - Engagement-Specific Details: Partner 1 `عمر / Omar`, Partner 2 `يارا / Yara`, Hosts `عائلة الشريف وعائلة منصور`.
   - Dress Code: `Cocktail / Semi-Formal` (isolated to `engagement`; Wedding brown shade options do not appear).
   - Download `weddingConfig.js`.
3. **Provision & Deploy (2-File Repo):**
   ```powershell
   mkdir invite-omar-yara
   cd invite-omar-yara
   git init -b main
   mkdir -p .github/workflows

   # Copy downloaded weddingConfig.js into: invite-omar-yara\weddingConfig.js

   @'
   name: Deploy Customer Invitation
   on:
     push:
       branches: [main]
     workflow_dispatch:
       inputs:
         force_repo_overwrite:
           description: 'Force weddingConfig.js to overwrite Admin-managed Firestore fields'
           required: false
           default: false
           type: boolean
   permissions:
     contents: read
     pages: write
     id-token: write
   jobs:
     deploy:
       uses: hamdyKouta1/invitation/.github/workflows/reusable-deploy.yml@main
       with:
         config_path: weddingConfig.js
         force_repo_overwrite: ${{ inputs.force_repo_overwrite || false }}
       # Explicit mapping (secrets: inherit does NOT cross GitHub users/orgs)
       secrets:
         VITE_BASE_PATH: ${{ secrets.VITE_BASE_PATH }}
         VITE_CUSTOMER_SLUG: ${{ secrets.VITE_CUSTOMER_SLUG }}
         VITE_FIREBASE_ENABLED: ${{ secrets.VITE_FIREBASE_ENABLED }}
         VITE_FIREBASE_API_KEY: ${{ secrets.VITE_FIREBASE_API_KEY }}
         VITE_FIREBASE_AUTH_DOMAIN: ${{ secrets.VITE_FIREBASE_AUTH_DOMAIN }}
         VITE_FIREBASE_PROJECT_ID: ${{ secrets.VITE_FIREBASE_PROJECT_ID }}
         VITE_FIREBASE_STORAGE_BUCKET: ${{ secrets.VITE_FIREBASE_STORAGE_BUCKET }}
         VITE_FIREBASE_MESSAGING_SENDER_ID: ${{ secrets.VITE_FIREBASE_MESSAGING_SENDER_ID }}
         VITE_FIREBASE_APP_ID: ${{ secrets.VITE_FIREBASE_APP_ID }}
         VITE_OG_TITLE: ${{ secrets.VITE_OG_TITLE }}
         VITE_OG_DESCRIPTION: ${{ secrets.VITE_OG_DESCRIPTION }}
         VITE_OG_IMAGE: ${{ secrets.VITE_OG_IMAGE }}
         VITE_SITE_URL: ${{ secrets.VITE_SITE_URL }}
         FIREBASE_SERVICE_ACCOUNT: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
   '@ | Set-Content -Encoding UTF8 .github/workflows/deploy.yml

   git add weddingConfig.js .github/workflows/deploy.yml
   git commit -m "Configure Omar & Yara engagement invitation"
   gh repo create hamdyKouta1/invite-omar-yara --public --source=. --remote=origin --push

   # Run from master repo folder to deploy hardened Firestore rules:
   npx firebase-tools deploy --only firestore:rules --project invite-omar-yara-prod

   gh secret set VITE_BASE_PATH --repo hamdyKouta1/invite-omar-yara --body "/invite-omar-yara/"
   gh secret set VITE_CUSTOMER_SLUG --repo hamdyKouta1/invite-omar-yara --body "invite-omar-yara"
   gh secret set VITE_SITE_URL --repo hamdyKouta1/invite-omar-yara --body "https://hamdykouta1.github.io/invite-omar-yara/"
   gh secret set VITE_OG_TITLE --repo hamdyKouta1/invite-omar-yara --body "حفل خطوبة عمر ويارا | Omar & Yara Engagement"
   gh secret set VITE_OG_IMAGE --repo hamdyKouta1/invite-omar-yara --body "https://hamdykouta1.github.io/invite-omar-yara/og-image.jpg"
   gh secret set VITE_FIREBASE_ENABLED --repo hamdyKouta1/invite-omar-yara --body "true"
   gh secret set VITE_FIREBASE_API_KEY --repo hamdyKouta1/invite-omar-yara --body "<OMAR_API_KEY>"
   gh secret set VITE_FIREBASE_AUTH_DOMAIN --repo hamdyKouta1/invite-omar-yara --body "invite-omar-yara-prod.firebaseapp.com"
   gh secret set VITE_FIREBASE_PROJECT_ID --repo hamdyKouta1/invite-omar-yara --body "invite-omar-yara-prod"
   gh secret set VITE_FIREBASE_STORAGE_BUCKET --repo hamdyKouta1/invite-omar-yara --body "invite-omar-yara-prod.firebasestorage.app"
   gh secret set VITE_FIREBASE_MESSAGING_SENDER_ID --repo hamdyKouta1/invite-omar-yara --body "<OMAR_SENDER_ID>"
   gh secret set VITE_FIREBASE_APP_ID --repo hamdyKouta1/invite-omar-yara --body "<OMAR_APP_ID>"
   Get-Content -Raw "C:\keys\invite-omar-yara-prod-sa.json" | gh secret set FIREBASE_SERVICE_ACCOUNT --repo hamdyKouta1/invite-omar-yara

   gh api -X POST repos/hamdyKouta1/invite-omar-yara/pages -f "build_type=workflow"
   gh workflow run deploy.yml --repo hamdyKouta1/invite-omar-yara
   ```
4. **Deliver to Customer:**
   - Public Link: `https://hamdykouta1.github.io/invite-omar-yara/`
   - Customer Dashboard: `https://hamdykouta1.github.io/invite-omar-yara/#dashboard` (Login: `omar@example.com`)

---

### Example 2 — Wedding Invitation with Dynamic Agenda & Brown Dress Code (Karim & Salma)

**Goal:** Publish a Wedding invitation under `hamdyKouta1/invite-karim-salma` using Firebase project `invite-karim-salma-prod`, `royal-classic` theme, `8:00 PM` start time, and **Mocha Brown** ladies' dress code.

1. **Owner Admin (`#owner-admin`):**
   - Select Event Type: **`wedding`**
   - Select Theme: **`royal-classic`**
   - Shared Details: Date `2026-11-24`, Start Time **`8:00 PM`** → Agenda item #1 automatically updates to `8:00 PM` (`8:00 مساءً`).
   - Wedding-Specific Details: Groom `كريم / Karim`, Bride `سلمى / Salma`, Parents & Family Titles.
   - Dress Code (Wedding): Select **`Mocha Brown`** (or `Espresso`, `Chocolate`, `Chestnut`, `Caramel`, `Warm Taupe`, `Cinnamon`) from the solid brown shade dropdown.
   - Download `weddingConfig.js`.
2. **Deploy:** Follow the exact same `git clone` → `gh repo create` → `firebase deploy --only firestore:rules` → `gh secret set` → `git push` steps as Example 1, replacing the slug and Firebase project ID with `invite-karim-salma` and `invite-karim-salma-prod`.
3. **Live Editing Later (No Redeploy Needed):**
   - If the couple later moves the wedding start time from `8:00 PM` to `8:30 PM` or switches the brown shade from `Mocha Brown` to `Espresso Brown`, simply update it in **Owner Admin** and click **Save to Firestore** — the public website updates immediately without pushing to GitHub, and future GitHub pushes will **not** overwrite those Admin-managed fields.

---

## 6. Supported Event Types & Visual Themes

### 11 Supported Event Types
| Event Type ID | Description | Key Specific Sections |
|---|---|---|
| `wedding` | Wedding Celebration | Groom/Bride, Families, Ceremony/Reception Agenda, Ladies' Solid Brown Dress Code |
| `engagement` | Engagement Party | Couple, Hosts, Cocktail/Semi-Formal Dress Code |
| `birthday` | Birthday Party | Celebrant, Age Milestone, Theme & Gift Info |
| `private_party` | Private Party | Host, Atmosphere, What to Bring |
| `graduation` | Graduation Celebration | Graduate, Degree, Institution |
| `baby_shower` | Baby Shower | Parents-to-Be, Baby Theme, Registry/Wishlist |
| `anniversary` | Anniversary | Couple, Years Celebrated, Story |
| `corporate` | Corporate Event | Organization, Speakers, Business Dress Code, Registration |
| `conference` | Conference / Summit | Organization, Track/Sessions, Speakers, Registration |
| `family_reunion` | Family Reunion | Family Name, Coordinator, Activities & Potluck Notes |
| `custom` | Custom Event | Flexible Title, Host, Subtitle, Agenda, Optional Dress Code |

### 5 Visual Themes
- `default` — Warm Ivory & Gold Classic
- `elegant-luxury` — Editorial Black & Champagne Gold
- `minimalist-modern` — Clean Contemporary Typography
- `romantic-floral` — Soft Blush & Botanicals
- `royal-classic` — Deep Emerald / Regal Gold & Crest

---

## 7. Customer Dashboard Guide (`#dashboard`)

Share this with your customer after deployment:
1. Open `https://<owner>.github.io/<slug>/#dashboard`.
2. Sign in with the Email & Password created in Firebase Authentication.
3. **Guests & RSVPs Tab**: View live attendance KPIs, search/filter attending vs. declined guests, manually add/edit/delete guests, and export to **CSV** or **JSON**.
4. **Gallery Tab**: Add photo URLs (supports Google Drive share links automatically), reorder photos, or remove photos.
5. **Wishes Tab**: View and moderate guest wishes shown on the public Wishes Wall.

---

## 8. Troubleshooting Quick Reference

| Issue | Cause | Solution |
|---|---|---|
| RSVP form shows only `✓ Already submitted` | Browser `localStorage` remembers a previous test submission | Open DevTools (`F12`) → Console → run `localStorage.clear(); location.reload();` |
| Wishes Wall shows 0 messages | `wishes` collection blocked before rules deploy | Deploy `firestore.rules` via `npx firebase-tools deploy --only firestore:rules --project <project-id>` (the app also falls back to PII-free `rsvps` messages automatically) |
| `#owner-admin` shows `403 Owner Admin Disabled` on published link | Intentional security gate on customer sites | On your operator repo only, run `gh secret set VITE_ENABLE_OWNER_ADMIN --repo <owner>/<repo> --body "true"` and redeploy |
| Firebase Auth login fails on GitHub Pages | Domain not whitelisted in Firebase | Add `<owner>.github.io` in **Firebase Console → Authentication → Settings → Authorized domains** |
| GitHub Actions sync step fails | Missing `FIREBASE_SERVICE_ACCOUNT` secret | Generate a Service Account key in Firebase Console and set it with `gh secret set FIREBASE_SERVICE_ACCOUNT` |
| Need to force `weddingConfig.js` to overwrite Admin-edited Firestore fields | Conflict protection keeps Admin edits by default | Run the GitHub Actions workflow manually (**Actions → Deploy Customer Invitation Site → Run workflow**) with `force_repo_overwrite = true` |
