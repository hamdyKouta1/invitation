# Stage 1 & Stage 2 Deliverable: Event-Type Configuration Engine Architecture

## Stage 1 — Codebase Inspection & Online Research

### 1. Existing Architecture Inspection Findings

Inspecting the repository (`c:\Users\Hamdy\OneDrive\Documents\Projects\Invitation Company\invitation`) identified the following structural couplings to the legacy `weddingConfig` schema:

1. **Single Global Config Shape (`src/config/weddingConfig.js` & `src/utils/configManager.js`):**
   - Stores couple-only `groom` and `bride` objects and `wedding` timing object at the top level for every event type.
   - `mergeConfig()` injects wedding-centric strings even when another `eventType` is selected.
2. **Public Component Wedding Leakage:**
   - `Hero.jsx` unconditionally renders `&` and `brideName` in default and themed variants, and falls back to `t('hero.joinUs')` (*"We joyfully invite you to celebrate our wedding"*).
   - `Families.jsx` unconditionally renders `"The Groom's Family"`, `"Son of Mr."`, `"The Bride's Family"`, and `"Daughter of Mr."` for all event types.
   - `RSVP.jsx` and `WishesWall.jsx` hardcode `{{groom}} & {{bride}}` placeholders and lack event-specific RSVP fields (e.g., Company/Title for Corporate/Conference, Potluck Dish for Family Reunion, Books-Instead-of-Cards for Baby Shower).
   - `Venue.jsx` generates a Google Maps iframe and CTA button even when venue fields are blank.
   - `App.jsx` Footer always renders `{groomName} & {brideName}`.
   - `Countdown.jsx` Golden Calendar caption hardcodes *"The day our forever begins"*.
3. **Firestore & Deployment Architecture (Preserved):**
   - Live config document: `config/wedding` inside each customer's dedicated Firebase project (`allow read: if true; allow write: if request.auth != null`).
   - Private RSVPs: `rsvps/{id}` (already supports `customAnswers: {}` map).
   - Public Wishes: `wishes/{id}` (PII-free: `name`, `message`, `createdAt`).
   - Gallery: `gallery/{id}`; Wishlist: `config/wedding.wishlist.items` + `wishlist/{id}`.
   - Deployment: GitHub Actions (`.github/workflows/deploy.yml`) → GitHub Pages (`peaceiris/actions-gh-pages@v3` + `actions/deploy-pages@v4`) + secure `scripts/sync-wedding-config.mjs` using `secrets.FIREBASE_SERVICE_ACCOUNT`.

---

### 2. Complete Event Type Classification (11 Total)

| Category | Event Type ID | English Name | Arabic Name | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Currently Supported (10)** | `wedding` | Wedding Celebration | حفل زفاف | Implemented — upgrading to dedicated `WeddingConfig` schema |
| Currently Supported | `engagement` | Engagement Celebration | حفل خطوبة | Implemented — upgrading to dedicated `EngagementConfig` schema |
| Currently Supported | `birthday` | Birthday Celebration | حفل عيد ميلاد | Implemented — upgrading to dedicated `BirthdayConfig` schema |
| Currently Supported | `private_party` | Private Party & Soirée | حفل خاص / سهرة | Implemented — upgrading to dedicated `PartyConfig` schema |
| Currently Supported | `graduation` | Graduation Ceremony | حفل تخرج | Implemented — upgrading to dedicated `GraduationConfig` schema |
| Currently Supported | `baby_shower` | Baby Shower / Subou | استقبال مولود / سبوع | Implemented — upgrading to dedicated `BabyShowerConfig` schema |
| Currently Supported | `anniversary` | Anniversary Celebration | ذكرى سنوية | Implemented — upgrading to dedicated `AnniversaryConfig` schema |
| Currently Supported | `corporate` | Corporate Event & Gala | فعالية شركات | Implemented — upgrading to dedicated `CorporateEventConfig` schema |
| Currently Supported | `conference` | Conference & Summit | مؤتمر / ندوة | Implemented — upgrading to dedicated `ConferenceConfig` schema |
| Currently Supported | `custom` | Custom Special Event | مناسبة خاصة | Implemented — upgrading to dedicated `CustomEventConfig` schema |
| **Proposed New (1)** | `family_reunion` | Family Reunion | لمّ شمل العائلة | **New** — full schema, defaults, Owner Admin, public UI, & tests |

*(Roadmap in `upgrade plan.md` Phase 3 planned event-specific modules—`honoree_profile`, `speakers_lineup`, `agenda_schedule`, `event-specific RSVP fields`, `dress_code`, and `gifting_registry`—across all 10 existing types; this upgrade delivers those modules plus `family_reunion`.)*

---

### 3. Online Research Summary & Sources

| Event Type | Key Etiquette & Platform Findings | Primary Sources |
| :--- | :--- | :--- |
| **Wedding** | Hosts (families/parents), couple names, ceremony/reception details, timeline/agenda synced to start time, explicit dress code (solid brown shade for ladies), RSVP 2–3 weeks prior, gift registry kept in a separate website section. | [The Knot](https://www.theknot.com), [Emily Post Institute](https://emilypost.com), [Paperless Post](https://www.paperlesspost.com) |
| **Engagement** | Couple names, host(s) (parents, couple, or friends), celebration format (cocktail, dinner, garden), food/drinks cue, optional end time, cocktail/semi-formal dress code, no-gifts option; distinct from Wedding ceremony suite. | [Zola](https://www.zola.com), [Paperless Post](https://www.paperlesspost.com) |
| **Birthday** | Celebrant name, optional age/milestone (1st, 16th, 30th, 40th, 50th), party theme, host, start & end time, optional gift policy (no gifts / charity / wishlist), allergy/kids-count RSVP cues. | [Evite](https://www.evite.com), [Paperless Post](https://www.paperlesspost.com) |
| **Private Party** | Party type (Cocktail / Dinner / Rooftop / Soirée), host name, atmosphere/vibe, start & end time, optional BYOB / "what to bring" note, dress code (Casual, Cocktail, Semi-Formal, Black-Tie), dietary RSVP. | [Emily Post Institute](https://emilypost.com), [Paperless Post](https://www.paperlesspost.com) |
| **Graduation** | Graduate full name, degree/major/achievement, school/university, class year, hosts, explicit "Open House / Drop-in" indicator with start/end window vs. seated dinner, optional agenda. | [Shutterfly](https://www.shutterfly.com), [Minted](https://www.minted.com) |
| **Baby Shower** | Parent(s)-to-be, optional baby label/name, host(s), start & end time, gift registry link (Babylist/wishlist), optional "Books Instead of Cards" request, daytime/pastel dress code. | [Babylist](https://www.babylist.com), [Paperless Post](https://www.paperlesspost.com), [Minted](https://www.minted.com) |
| **Anniversary** | Couple names, milestone years (10th, 25th Silver, 50th Gold), milestone theme, hosts (couple vs. children), optional vow renewal indicator, evening gala dress code, optional no-gifts/charity note. | [Emily Post Institute](https://emilypost.com), [Paperless Post](https://www.paperlesspost.com) |
| **Corporate Event** | Organization/company name, event title & purpose, keynote speakers/emcee (name, title, company), program highlights/agenda, registration link, business/gala dress code, attendance instructions, RSVP with Company & Job Title. | [Cvent](https://www.cvent.com), [Eventbrite](https://www.eventbrite.com) |
| **Conference** | Organization/summit title & tagline, content tracks/themes, keynote speakers lineup, detailed session schedule, badge pickup & check-in instructions, registration URL, RSVP with Company, Role, and Track Selection. | [Cvent](https://www.cvent.com), [Eventbrite](https://www.eventbrite.com) |
| **Family Reunion** | Family clan name, tagline, planning committee/hosts, multi-day start & end dates, potluck/food instructions, activities itinerary (group photo, games, bonfire), lodging/hotel block details, RSVP with Family Branch, Potluck Dish, Lodging Needed. | [Evite](https://www.evite.com), [Paperless Post](https://www.paperlesspost.com) |
| **Custom Event** | Flexible host, honoree/event headline, bespoke description, special guest instructions, optional agenda/dress code/gifts, clean generic RSVP. | [Paperless Post](https://www.paperlesspost.com), [Evite](https://www.evite.com) |

---

### 4. Event-Type Configuration Comparison Table

| Event Type | Mode | Key Event-Specific Fields | Agenda Default | Dress Code Default | Wishlist Default | Event-Specific RSVP Fields |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `wedding` | `couple` | Groom/Bride + Parents, Ceremony/Reception notes | Enabled | Enabled (**Solid Brown Shade Dropdown**) | Optional (Off) | Dietary notes |
| `engagement` | `couple` | Partner 1 & 2, Hosts, Celebration style, Food cue | Enabled | Enabled (Pastels / Garden / Jewel) | Optional (Off) | Dietary notes |
| `birthday` | `honoree` | Celebrant, Age (opt), Milestone, Theme, Host, Gift policy | Optional (Off) | Optional (On: Smart Casual / Glam / All-White) | Optional (Off) | Dietary notes, Kids count |
| `private_party` | `honoree` | Party type, Host, Atmosphere, What to bring (BYOB) | Optional (Off) | Enabled (Evening Chic / Resort / Cocktail) | Hidden (Off) | Dietary notes, Bringing item |
| `graduation` | `honoree` | Graduate, Degree, Institution, Class year, Open House toggle | Optional (Off) | Optional (On: Semi-Formal / Daytime) | Optional (Off) | Preferred arrival window |
| `baby_shower` | `honoree` | Parents-to-be, Baby label, Hosts, Books-instead-of-cards | Optional (Off) | Optional (On: Nursery Pastels / Neutral Linen) | **Enabled** | Dietary notes, Book note |
| `anniversary` | `couple` | Couple names, Milestone years, Theme, Hosts, Vow renewal | Enabled | Enabled (Gold Gala / Silver Sapphire) | Optional (Off) | Dietary notes, Favorite memory |
| `corporate` | `organization` | Organization, Purpose, Speakers list, Registration URL, Protocol | **Enabled** | Enabled (Business Formal / Business Casual) | Hidden (Off) | Company, Job title, Dietary |
| `conference` | `organization` | Organization, Tagline, Tracks, Keynote speakers, Badge info | **Enabled** | Optional (On: Smart Pro / Tech Casual) | Hidden (Off) | Company, Job title, Track |
| `family_reunion` | `family` | Family name, Committee, Potluck, Activities, Lodging, End date | **Enabled** | Optional (**Off**: Casual / Matching Tees) | Hidden (Off) | Family branch, Potluck dish, Lodging |
| `custom` | `honoree` | Host, Headline/Honoree, Description, Special instructions | Optional (Off) | Optional (**Off**: Smart Elegant / Casual) | Optional (Off) | Special notes |

---

## Stage 2 — Architecture Proposal

### 1. Data Model: Schema vs. Instance Separation

* **Event Type Schemas (`src/config/eventSchemas.js`):** Version-controlled registry of all 11 event types defining field schemas, validation rules, default section visibility, agenda templates, dress code policies, RSVP extra fields, and bilingual default/fallback text.
* **Event Instance Configuration (`config/wedding` in Firestore, `schemaVersion: 2`):**
  * `shared`: Genuine cross-event fields (`eventId`, `titleAr/En`, `descriptionAr/En`, `date`, `dateDisplayAr/En`, `dayAr/En`, `startTime`, `endTime`, `dateTime`, `timezone`, `venue`, `rsvp`, `music`, `gallery`, `sharing`, `meta`, `analytics`).
  * `eventData`: Isolated per-event map (`eventData[eventType]`) holding ONLY fields belonging to that event type.
  * `agendaByEventType`: Isolated per-event map (`agendaByEventType[eventType] = { enabled, items }`).
  * `dressCode`: Preserves `dressCode.byEventType[eventType]` for strict per-event isolation.
  * `wishlist`, `sectionOrder`, `sections`, `customSections`, `_syncMeta`.
  * Legacy `v1` top-level Wedding fields (`groom`, `bride`, `wedding`, `venue`, `agenda`, `rsvp`) are seamlessly migrated on read (`migrateLegacyConfigToV2`) and mirrored when `eventType === 'wedding'` for zero-downtime rollback safety.

### 2. Centralized Fallback Resolution (`src/utils/fallbackResolver.js`)

| Field / Section | Empty/Missing Policy | Display Behavior | Where Resolved |
| :--- | :--- | :--- | :--- |
| Event Title / Hero Heading | Required display | Event-specific default (e.g., *"You're Invited!"*, *"Happy Birthday!"*, *"Family Reunion"*) | `fallbackResolver.js` → `Hero.jsx` |
| Hero Subtitle / Invitation Phrase | Required display | Event-specific invitation phrase (never Wedding copy for non-weddings) | `fallbackResolver.js` → `Hero.jsx` / `Families.jsx` |
| Event Date / Start Time | Required display | Formatted date/time or `"Date to be announced"` if blank; Agenda #1 derives from `startTime` | `agendaUtils.js` + `fallbackResolver.js` |
| Event End Time | Optional | Hidden when empty | `fallbackResolver.js` → `WeddingDetails.jsx` |
| Venue Name | Fallback text | `"Venue details will be shared soon"` / `"سيتم الإعلان عن تفاصيل المكان قريباً"` | `fallbackResolver.js` → `Venue.jsx` |
| Venue Address / City / Map | Optional | Address lines hidden when blank; map iframe & Directions CTA hidden when neither address/name nor valid URL exists | `fallbackResolver.js` → `Venue.jsx` |
| Agenda Section & Items | Optional | Section hidden if disabled or 0 valid items; incomplete items (empty title) filtered out | `fallbackResolver.js` → `WeddingDetails.jsx` |
| Dress Code Section | Optional | Hidden if disabled for the active event type; Wedding displays selected solid brown shade | `dressCodeConfig.js` + `fallbackResolver.js` → `DressCode.jsx` |
| Gift / Wishlist Section | Optional | Hidden if disabled OR completely unconfigured (no Instapay, bank, registry URL, or valid gift items) | `fallbackResolver.js` → `Wishlist.jsx` |
| RSVP Heading & Subtitle | Fallback text | Event-specific RSVP copy (e.g., *"Confirm Your Attendance"*, *"Register Your Seat"*) | `fallbackResolver.js` → `RSVP.jsx` |
| RSVP Deadline | Optional | Hidden when empty | `fallbackResolver.js` → `RSVP.jsx` |
| Event-Specific Optional Badges (Age, BYOB, Lodging, Potluck, Registration URL, Tracks, Books-instead-of-cards) | Optional | Individual card/badge hidden when empty; never hides sibling valid cards | `fallbackResolver.js` → `Families.jsx` / `Hero.jsx` |
| Technical Placeholders (`undefined`, `null`, `N/A`, `Add text here`) | Rejected as empty | Treated identically to `""` so they never reach guests | `isEmptyValue()` in `fallbackResolver.js` |

### 3. Migration, Rollback & Repo-to-Firestore Sync Strategy

* **Forward Migration:** `migrateLegacyConfigToV2()` runs transparently whenever a legacy `v1` config is loaded from Firestore, localStorage, or `weddingConfig.js`.
* **Rollback Plan:** Because `config/wedding` retains mirrored top-level Wedding fields when `eventType === 'wedding'` and never alters `rsvps`, `wishes`, `gallery`, or `wishlist`, reverting the frontend commit immediately restores previous behavior with zero data loss.
* **Repo-to-Firestore Sync:** `.github/workflows/deploy.yml` continues deploying to GitHub Pages and executes `scripts/sync-wedding-config.mjs` with `secrets.FIREBASE_SERVICE_ACCOUNT`. `configSync.js` enforces field-level ownership (`_syncMeta.adminManagedPaths` + 3-way `lastSyncedRepoSnapshot` diff) so repository updates sync safely without overwriting Admin-edited event details, dates, times, agendas, dress codes, or custom text.
