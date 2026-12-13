# ✨ Event-Type Configuration Engine & Interactive Digital Invitation Platform

A modern, bilingual (**Arabic RTL & English LTR**) interactive digital invitation platform powered by **React 19**, **Vite 8**, **Firebase Auth & Cloud Firestore**, and **GitHub Pages** automated deployment.

---

## 🎯 Key Capabilities

* **11 Independent Event-Type Schemas (`src/config/eventSchemas.js`):**
  `wedding`, `engagement`, `birthday`, `private_party`, `graduation`, `baby_shower`, `anniversary`, `corporate`, `conference`, `family_reunion`, and `custom` — each with isolated fields, agenda policies, dress code presets, RSVP custom fields, and bilingual default/fallback text.
* **6 Visual Themes (`src/config/themesConfig.js`):**
  `default`, `elegant-luxury`, `minimalist-modern`, `romantic-floral`, `royal-classic`, and `golden-theme`.
* **Dynamic Agenda & Start Time (`src/utils/agendaUtils.js`):**
  The first agenda item always derives dynamically from the configured event start time (`shared.startTime`), with chronological sequence preservation and live Firestore persistence.
* **Event-Specific Dress Code (`src/config/dressCodeConfig.js`):**
  Includes a visual color-swatch dropdown for the Wedding ladies' permitted solid brown shade and independent style options for every other event type.
* **Centralized Fallback Resolution (`src/utils/fallbackResolver.js`):**
  Ensures empty, `null`, whitespace-only, or technical placeholder values never reach public guests; optional empty sections (venue map, RSVP deadline, unconfigured wishlist, disabled dress code/agenda) hide gracefully.
* **Separated Admin & Customer Portals:**
  * **Owner Admin (`#owner-admin`):** Dev / operator workbench (`403` blocked on customer builds) for event-type-aware configuration, live resolved preview, theme management, and customer provisioning CLI generation.
  * **Customer Dashboard (`#dashboard`):** Per-customer Firebase Auth protected dashboard for managing private RSVPs, public wishes, and gallery photos.
* **GitHub Pages Deployment + Conflict-Safe Firestore Sync:**
  Pushing to `main` runs `.github/workflows/deploy.yml`, builds from per-customer GitHub Actions secrets, verifies zero leaked secrets in `dist/`, synchronizes `src/config/weddingConfig.js` → Firestore `config/wedding` via `scripts/sync-wedding-config.mjs` (preserving Admin-managed fields), and publishes to GitHub Pages.

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template & configure Firebase credentials
cp .env.example .env

# 3. Start local development server
npm run dev
```

* Public invitation: `http://localhost:5173/`
* Customer Dashboard: `http://localhost:5173/#dashboard`
* Owner Admin (local dev only): `http://localhost:5173/#owner-admin`

---

## 🧪 Build & Verification

```bash
# Production build
npm run build

# Full automated verification suite (security, isolation, 11 event schemas, fallbacks, Firestore sync)
npm test

# Dry-run repository-to-Firestore sync plan
node scripts/sync-wedding-config.mjs --dry-run
```

---

## 📚 Architecture Documentation

* [EVENT_ENGINE.md](./EVENT_ENGINE.md) — Event-Type Configuration Engine architecture, research findings, fallback matrix, and Firestore migration/sync strategy.
