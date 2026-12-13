/**
 * ============================================================================
 * CENTRALIZED FALLBACK RESOLUTION & V1→V2 MIGRATION ENGINE
 * ============================================================================
 * Critical Guarantees:
 *  - No empty, null, undefined, whitespace-only, or technical placeholder value
 *    ("undefined", "null", "N/A", "Add text here") ever reaches public guests.
 *  - Display defaults are resolved at read/render time — NEVER written back
 *    into Firestore as fake custom values.
 *  - Every fallback is strictly scoped to the active `eventType`; Wedding
 *    defaults NEVER leak into Birthday, Corporate, Conference, Family Reunion, etc.
 *  - Legacy v1 `weddingConfig` documents migrate seamlessly to v2 with 100%
 *    backward compatibility.
 * ============================================================================
 */

import { DEFAULT_EVENT_TYPE_ID, isValidEventTypeId, getEventTypeById } from '../config/eventTypesConfig.js';
import {
  CONFIG_SCHEMA_VERSION,
  getEventSchema,
  createDefaultEventData,
} from '../config/eventSchemas.js';
import { resolveDressCodeForEvent } from '../config/dressCodeConfig.js';
import {
  normalizeWeddingTiming,
  resolveEventStartTime,
  resolveAgendaWithStartTime,
  parseTimeToMinutes,
  formatMinutesTo12hEn,
  formatMinutesTo12hAr,
} from './agendaUtils.js';
import { sanitizeUrl } from './security.js';

const TECHNICAL_PLACEHOLDERS = new Set([
  'undefined',
  'null',
  'n/a',
  'na',
  'none',
  'add text here',
  'placeholder',
  'tbd',
]);

/**
 * Returns true if a value is missing, null, empty, whitespace-only,
 * or a technical placeholder string.
 */
export const isEmptyValue = (val) => {
  if (val === undefined || val === null) return true;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.length === 0) return true;
    if (TECHNICAL_PLACEHOLDERS.has(trimmed.toLowerCase())) return true;
    return false;
  }
  return false;
};

/**
 * Resolves a required display text field to either its clean custom value
 * or the event-specific default fallback.
 */
export const resolveText = (customVal, fallbackVal = '') => {
  if (!isEmptyValue(customVal)) return String(customVal).trim();
  return !isEmptyValue(fallbackVal) ? String(fallbackVal).trim() : '';
};

/**
 * Resolves an optional text field: returns trimmed text if valid, or null (to hide UI).
 */
export const resolveOptionalText = (customVal) => {
  if (isEmptyValue(customVal)) return null;
  return String(customVal).trim();
};

/**
 * Picks bilingual value preferring the active language, falling back to the
 * other language only if present, and finally to the event-specific default.
 */
export const resolveBilingual = (isAr, arVal, enVal, defaultAr = '', defaultEn = '') => {
  const primary = isAr ? arVal : enVal;
  const secondary = isAr ? enVal : arVal;
  if (!isEmptyValue(primary)) return String(primary).trim();
  if (!isEmptyValue(secondary)) return String(secondary).trim();
  const fallback = isAr ? defaultAr : defaultEn;
  return !isEmptyValue(fallback) ? String(fallback).trim() : '';
};

export const resolveOptionalBilingual = (isAr, arVal, enVal) => {
  const primary = isAr ? arVal : enVal;
  const secondary = isAr ? enVal : arVal;
  if (!isEmptyValue(primary)) return String(primary).trim();
  if (!isEmptyValue(secondary)) return String(secondary).trim();
  return null;
};

/**
 * Formats an optional end time string (e.g. "23:00" or "11:00 PM") cleanly for display.
 */
export const formatOptionalTimeDisplay = (rawTime, isAr) => {
  const clean = resolveOptionalText(rawTime);
  if (!clean) return null;
  const parsed = parseTimeToMinutes(clean);
  if (!parsed) return clean;
  return isAr
    ? formatMinutesTo12hAr(parsed.totalMinutes)
    : formatMinutesTo12hEn(parsed.totalMinutes);
};

/**
 * Formats a YYYY-MM-DD ISO date into readable display text if custom dateDisplay is empty.
 */
const formatIsoDateFallback = (isoDate, isAr) => {
  if (!isoDate || typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) {
    return null;
  }
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return isoDate.trim();
  }
};

const formatIsoDayFallback = (isoDate, isAr) => {
  if (!isoDate || typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) {
    return null;
  }
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', {
      weekday: 'long',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return null;
  }
};

/**
 * Transparently migrates a legacy v1 `weddingConfig` (or partial Firestore doc)
 * into the structured Schema Version 2 shape (`shared`, `eventData`, `agendaByEventType`,
 * `dressCode.byEventType`), while preserving backward-compatible top-level accessors.
 *
 * Does NOT inject display fallback text into saved fields (keeps custom vs empty intact).
 */
export const migrateLegacyConfigToV2 = (rawConfig = {}) => {
  const src = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const candidateType = src.eventType || DEFAULT_EVENT_TYPE_ID;
  const eventType = isValidEventTypeId(candidateType) ? candidateType : DEFAULT_EVENT_TYPE_ID;
  const schema = getEventSchema(eventType);

  const legacyWedding = src.wedding && typeof src.wedding === 'object' ? src.wedding : {};
  const existingShared = src.shared && typeof src.shared === 'object' ? src.shared : {};
  const legacyVenue = src.venue && typeof src.venue === 'object' ? src.venue : {};
  const existingSharedVenue = existingShared.venue && typeof existingShared.venue === 'object' ? existingShared.venue : {};
  const legacyRsvp = src.rsvp && typeof src.rsvp === 'object' ? src.rsvp : {};
  const existingSharedRsvp = existingShared.rsvp && typeof existingShared.rsvp === 'object' ? existingShared.rsvp : {};

  // Build normalized shared timing
  const combinedTiming = normalizeWeddingTiming({
    date: existingShared.date ?? legacyWedding.date ?? '',
    dateDisplay: existingShared.dateDisplayAr ?? legacyWedding.dateDisplay ?? '',
    dateDisplayEn: existingShared.dateDisplayEn ?? legacyWedding.dateDisplayEn ?? '',
    dayAr: existingShared.dayAr ?? legacyWedding.dayAr ?? '',
    dayEn: existingShared.dayEn ?? legacyWedding.dayEn ?? '',
    startTime: existingShared.startTime ?? legacyWedding.startTime ?? '',
    time: existingShared.timeAr ?? legacyWedding.time ?? '',
    timeEn: existingShared.timeEn ?? legacyWedding.timeEn ?? '',
    dateTime: existingShared.dateTime ?? legacyWedding.dateTime ?? '',
    timezone: existingShared.timezone ?? legacyWedding.timezone ?? 'Africa/Cairo',
    celebrationQuoteAr: existingShared.celebrationQuoteAr ?? legacyWedding.celebrationQuoteAr ?? '',
    celebrationQuoteEn: existingShared.celebrationQuoteEn ?? legacyWedding.celebrationQuoteEn ?? '',
  });

  const shared = {
    eventId: existingShared.eventId || existingSharedRsvp.invitationId || legacyRsvp.invitationId || `${eventType}-event`,
    titleAr: existingShared.titleAr ?? '',
    titleEn: existingShared.titleEn ?? '',
    descriptionAr: existingShared.descriptionAr ?? '',
    descriptionEn: existingShared.descriptionEn ?? '',
    date: combinedTiming.date || '',
    dateDisplayAr: combinedTiming.dateDisplay || '',
    dateDisplayEn: combinedTiming.dateDisplayEn || '',
    dayAr: combinedTiming.dayAr || '',
    dayEn: combinedTiming.dayEn || '',
    startTime: combinedTiming.startTime,
    endTime: existingShared.endTime ?? '',
    timeAr: combinedTiming.time,
    timeEn: combinedTiming.timeEn,
    dateTime: combinedTiming.dateTime || '',
    timezone: combinedTiming.timezone || 'Africa/Cairo',
    celebrationQuoteAr: combinedTiming.celebrationQuoteAr || '',
    celebrationQuoteEn: combinedTiming.celebrationQuoteEn || '',
    venue: {
      nameAr: existingSharedVenue.nameAr ?? legacyVenue.nameAr ?? '',
      nameEn: existingSharedVenue.nameEn ?? legacyVenue.nameEn ?? '',
      addressAr: existingSharedVenue.addressAr ?? legacyVenue.addressAr ?? '',
      addressEn: existingSharedVenue.addressEn ?? legacyVenue.addressEn ?? '',
      cityAr: existingSharedVenue.cityAr ?? legacyVenue.cityAr ?? '',
      cityEn: existingSharedVenue.cityEn ?? legacyVenue.cityEn ?? '',
      descriptionAr: existingSharedVenue.descriptionAr ?? legacyVenue.descriptionAr ?? '',
      descriptionEn: existingSharedVenue.descriptionEn ?? legacyVenue.descriptionEn ?? '',
      mapsUrl: existingSharedVenue.mapsUrl ?? legacyVenue.mapsUrl ?? '',
      mapsEmbedUrl: existingSharedVenue.mapsEmbedUrl ?? legacyVenue.mapsEmbedUrl ?? '',
    },
    rsvp: {
      enabled: existingSharedRsvp.enabled ?? legacyRsvp.enabled ?? true,
      maxGuests: existingSharedRsvp.maxGuests ?? legacyRsvp.maxGuests ?? schema.rsvpPolicy.defaultMaxGuests,
      invitationId: existingSharedRsvp.invitationId ?? legacyRsvp.invitationId ?? `${eventType}-rsvp`,
      deadline: existingSharedRsvp.deadline ?? legacyRsvp.deadline ?? '',
    },
    music: {
      ...(src.music || {}),
      ...(existingShared.music || {}),
    },
    gallery: {
      ...(src.gallery || {}),
      ...(existingShared.gallery || {}),
    },
    sharing: {
      ...(src.sharing || {}),
      ...(existingShared.sharing || {}),
    },
    meta: {
      ...(src.meta || {}),
      ...(existingShared.meta || {}),
    },
    analytics: {
      ...(src.analytics || {}),
      ...(existingShared.analytics || {}),
    },
  };

  // Build isolated `eventData` map — NEVER copy Wedding groom/bride into other event types!
  const existingEventData = src.eventData && typeof src.eventData === 'object' ? { ...src.eventData } : {};
  const weddingDefaults = createDefaultEventData('wedding');
  const existingWeddingData =
    existingEventData.wedding && typeof existingEventData.wedding === 'object'
      ? existingEventData.wedding
      : {};

  existingEventData.wedding = {
    ...weddingDefaults,
    ...existingWeddingData,
    groom: {
      ...weddingDefaults.groom,
      ...(src.groom || {}),
      ...(existingWeddingData.groom || {}),
    },
    bride: {
      ...weddingDefaults.bride,
      ...(src.bride || {}),
      ...(existingWeddingData.bride || {}),
    },
    invitationPhraseAr: existingWeddingData.invitationPhraseAr ?? src.invitationPhraseAr ?? '',
    invitationPhraseEn: existingWeddingData.invitationPhraseEn ?? src.invitationPhraseEn ?? '',
  };

  // Ensure active event type has its own clean isolated bucket in eventData
  if (eventType !== 'wedding') {
    const typeDefaults = createDefaultEventData(eventType);
    const existingTypeData =
      existingEventData[eventType] && typeof existingEventData[eventType] === 'object'
        ? existingEventData[eventType]
        : {};
    existingEventData[eventType] = {
      ...typeDefaults,
      ...existingTypeData,
    };
  }

  // Build isolated `agendaByEventType` map
  const existingAgendaMap =
    src.agendaByEventType && typeof src.agendaByEventType === 'object'
      ? { ...src.agendaByEventType }
      : {};

  // Migrate legacy top-level `src.agenda` into `agendaByEventType.wedding` ONLY
  if (!existingAgendaMap.wedding && Array.isArray(src.agenda) && src.agenda.length > 0) {
    existingAgendaMap.wedding = {
      enabled: true,
      items: src.agenda,
    };
  }

  const activeAgendaEntry = existingAgendaMap[eventType];
  const activeAgendaEnabled =
    activeAgendaEntry?.enabled !== undefined
      ? Boolean(activeAgendaEntry.enabled)
      : Boolean(schema.agendaPolicy.defaultEnabled);
  const rawActiveAgendaItems =
    Array.isArray(activeAgendaEntry?.items) && activeAgendaEntry.items.length > 0
      ? activeAgendaEntry.items
      : eventType === 'wedding' && Array.isArray(src.agenda) && src.agenda.length > 0
        ? src.agenda
        : schema.agendaPolicy.defaultTemplates;

  const resolvedActiveAgendaItems = resolveAgendaWithStartTime(rawActiveAgendaItems, combinedTiming);

  existingAgendaMap[eventType] = {
    enabled: activeAgendaEnabled,
    items: resolvedActiveAgendaItems,
  };

  return {
    ...src,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    eventType,
    eventMeta: getEventTypeById(eventType),
    shared,
    eventData: existingEventData,
    agendaByEventType: existingAgendaMap,
    // Backward-compatible mirrors (safe for legacy v1 readers and Wedding themes)
    wedding: combinedTiming,
    venue: shared.venue,
    rsvp: shared.rsvp,
    music: shared.music,
    gallery: shared.gallery,
    sharing: shared.sharing,
    meta: shared.meta,
    analytics: shared.analytics,
    groom: existingEventData.wedding.groom,
    bride: existingEventData.wedding.bride,
    agenda: activeAgendaEnabled ? resolvedActiveAgendaItems : [],
  };
};

/**
 * Resolves the complete, public-ready invitation view model for ANY supported event type.
 * Guarantees:
 *  - Every user-facing string resolves to custom value OR event-specific default.
 *  - Optional empty fields resolve to null / hidden without breaking layout or showing blanks.
 *  - Incomplete agenda items (no title) are filtered out cleanly.
 *  - Invalid/empty map links and empty wishlist sections are hidden safely.
 */
export const resolvePublicInvitationModel = (rawConfig = {}, lang = 'en') => {
  const isAr = lang === 'ar';
  const v2 = migrateLegacyConfigToV2(rawConfig);
  const eventType = v2.eventType;
  const schema = getEventSchema(eventType);
  const defaults = isAr ? schema.defaultTexts.ar : schema.defaultTexts.en;
  const shared = v2.shared || {};
  const data = v2.eventData?.[eventType] || createDefaultEventData(eventType);
  const sections = v2.sections || {};

  // ── 1. Date & Timing Resolution ──────────────────────────────────────────
  const resolvedStart = resolveEventStartTime(shared);
  const dateDisplay =
    resolveOptionalBilingual(isAr, shared.dateDisplayAr, shared.dateDisplayEn) ||
    formatIsoDateFallback(shared.date, isAr) ||
    (isAr ? 'سيتم الإعلان عن التاريخ قريباً' : 'Date to be announced');
  const dayDisplay =
    resolveOptionalBilingual(isAr, shared.dayAr, shared.dayEn) ||
    formatIsoDayFallback(shared.date, isAr) ||
    '';
  const startTimeDisplay = isAr ? resolvedStart.timeAr : resolvedStart.timeEn;
  const endTimeDisplay = formatOptionalTimeDisplay(shared.endTime, isAr);

  // ── 2. Venue Resolution (Never show broken maps or blank addresses) ──────
  const venueRaw = shared.venue || {};
  const customVenueName = resolveOptionalBilingual(isAr, venueRaw.nameAr, venueRaw.nameEn);
  const isVenueTbd = !customVenueName;
  const venueName = customVenueName || defaults.venueNameFallback;
  const venueDescription = resolveOptionalBilingual(isAr, venueRaw.descriptionAr, venueRaw.descriptionEn);
  const venueAddress = resolveOptionalBilingual(isAr, venueRaw.addressAr, venueRaw.addressEn);
  const venueCity = resolveOptionalBilingual(isAr, venueRaw.cityAr, venueRaw.cityEn);

  const safeCustomMapsUrl = sanitizeUrl(venueRaw.mapsUrl, '');
  const mapQueryParts = [
    resolveOptionalText(venueRaw.nameEn) || resolveOptionalText(venueRaw.nameAr),
    resolveOptionalText(venueRaw.addressEn) || resolveOptionalText(venueRaw.addressAr),
    resolveOptionalText(venueRaw.cityEn) || resolveOptionalText(venueRaw.cityAr),
  ].filter(Boolean);

  const hasValidVenueLocation = !isVenueTbd || Boolean(venueAddress) || Boolean(venueCity) || Boolean(safeCustomMapsUrl);
  const derivedEmbedUrl =
    mapQueryParts.length > 0
      ? `https://maps.google.com/maps?q=${encodeURIComponent(mapQueryParts.join(', '))}&t=&z=15&ie=UTF8&iwloc=&output=embed`
      : '';
  const mapsEmbedUrl = hasValidVenueLocation
    ? sanitizeUrl(venueRaw.mapsEmbedUrl, derivedEmbedUrl)
    : '';
  const mapsUrl =
    safeCustomMapsUrl ||
    (mapQueryParts.length > 0
      ? `https://maps.google.com/?q=${encodeURIComponent(mapQueryParts.join(', '))}`
      : '');

  // ── 3. Hero Resolution (Strictly Event-Type-Specific!) ───────────────────
  let primaryHeading = '';
  let secondaryHeading = null;
  let showCoupleConnector = false;
  let milestoneBadge = null;

  const customSharedTitle = resolveOptionalBilingual(isAr, shared.titleAr, shared.titleEn);
  const customSharedDesc = resolveOptionalBilingual(isAr, shared.descriptionAr, shared.descriptionEn);

  if (eventType === 'wedding') {
    const gName = resolveOptionalBilingual(isAr, data.groom?.name, data.groom?.nameEn);
    const bName = resolveOptionalBilingual(isAr, data.bride?.name, data.bride?.nameEn);
    if (gName && bName) {
      primaryHeading = gName;
      secondaryHeading = bName;
      showCoupleConnector = true;
    } else {
      primaryHeading = customSharedTitle || gName || bName || defaults.heroTitle;
    }
  } else if (eventType === 'engagement') {
    const p1 = resolveOptionalBilingual(isAr, data.partnerOneAr, data.partnerOneEn);
    const p2 = resolveOptionalBilingual(isAr, data.partnerTwoAr, data.partnerTwoEn);
    if (p1 && p2) {
      primaryHeading = p1;
      secondaryHeading = p2;
      showCoupleConnector = true;
    } else {
      primaryHeading = customSharedTitle || p1 || p2 || defaults.heroTitle;
    }
    milestoneBadge = resolveOptionalBilingual(isAr, data.celebrationStyleAr, data.celebrationStyleEn);
  } else if (eventType === 'birthday') {
    const celeb = resolveOptionalBilingual(isAr, data.celebrantNameAr, data.celebrantNameEn);
    const ageVal = resolveOptionalText(data.age);
    const customMilestone = resolveOptionalBilingual(isAr, data.milestoneLabelAr, data.milestoneLabelEn);
    primaryHeading = customSharedTitle || celeb || defaults.heroTitle;
    if (customMilestone) {
      milestoneBadge = customMilestone;
    } else if (ageVal) {
      milestoneBadge = isAr ? `نحتفل بالعام ${ageVal}` : `Celebrating #${ageVal}`;
    } else {
      milestoneBadge = resolveOptionalBilingual(isAr, data.partyThemeAr, data.partyThemeEn);
    }
  } else if (eventType === 'private_party') {
    const partyType = resolveOptionalBilingual(isAr, data.partyTypeAr, data.partyTypeEn);
    const host = resolveOptionalBilingual(isAr, data.hostNameAr, data.hostNameEn);
    primaryHeading = customSharedTitle || partyType || defaults.heroTitle;
    milestoneBadge = host
      ? (isAr ? `باستضافة ${host}` : `Hosted by ${host}`)
      : resolveOptionalBilingual(isAr, data.atmosphereAr, data.atmosphereEn);
  } else if (eventType === 'graduation') {
    const grad = resolveOptionalBilingual(isAr, data.graduateNameAr, data.graduateNameEn);
    const degree = resolveOptionalBilingual(isAr, data.degreeAr, data.degreeEn);
    const classYear = resolveOptionalText(data.classYear);
    primaryHeading = customSharedTitle || grad || defaults.heroTitle;
    milestoneBadge =
      degree ||
      (classYear ? (isAr ? `دفعة ${classYear}` : `Class of ${classYear}`) : null);
  } else if (eventType === 'baby_shower') {
    const parents = resolveOptionalBilingual(isAr, data.parentsToBeAr, data.parentsToBeEn);
    const babyLabel = resolveOptionalBilingual(isAr, data.babyLabelAr, data.babyLabelEn);
    primaryHeading = customSharedTitle || parents || defaults.heroTitle;
    milestoneBadge = babyLabel;
  } else if (eventType === 'anniversary') {
    const p1 = resolveOptionalBilingual(isAr, data.partnerOneAr, data.partnerOneEn);
    const p2 = resolveOptionalBilingual(isAr, data.partnerTwoAr, data.partnerTwoEn);
    const years = resolveOptionalText(data.milestoneYears);
    const themeLabel = resolveOptionalBilingual(isAr, data.milestoneThemeAr, data.milestoneThemeEn);
    if (p1 && p2) {
      primaryHeading = p1;
      secondaryHeading = p2;
      showCoupleConnector = true;
    } else {
      primaryHeading = customSharedTitle || p1 || p2 || defaults.heroTitle;
    }
    milestoneBadge =
      themeLabel ||
      (years ? (isAr ? `الذكرى السنوية الـ ${years}` : `${years} Years Together`) : null);
  } else if (eventType === 'corporate') {
    const org = resolveOptionalBilingual(isAr, data.organizationNameAr, data.organizationNameEn);
    primaryHeading = customSharedTitle || org || defaults.heroTitle;
    milestoneBadge = customSharedTitle && org ? org : null;
  } else if (eventType === 'conference') {
    const org = resolveOptionalBilingual(isAr, data.organizationNameAr, data.organizationNameEn);
    const tagline = resolveOptionalBilingual(isAr, data.taglineAr, data.taglineEn);
    primaryHeading = customSharedTitle || org || defaults.heroTitle;
    milestoneBadge = tagline || (customSharedTitle && org ? org : null);
  } else if (eventType === 'family_reunion') {
    const fam = resolveOptionalBilingual(isAr, data.familyNameAr, data.familyNameEn);
    const tagline = resolveOptionalBilingual(isAr, data.reunionTaglineAr, data.reunionTaglineEn);
    primaryHeading = customSharedTitle || fam || defaults.heroTitle;
    milestoneBadge = tagline;
  } else {
    const headline = resolveOptionalBilingual(isAr, data.honoreeOrTitleAr, data.honoreeOrTitleEn);
    const host = resolveOptionalBilingual(isAr, data.hostNameAr, data.hostNameEn);
    primaryHeading = customSharedTitle || headline || defaults.heroTitle;
    milestoneBadge = host ? (isAr ? `باستضافة ${host}` : `Hosted by ${host}`) : null;
  }

  const heroSec = sections.hero || {};
  const heroEyebrow = resolveBilingual(isAr, heroSec.titleAr, heroSec.titleEn, schema.defaultTexts.ar.heroEyebrow, schema.defaultTexts.en.heroEyebrow);
  const heroDescription =
    resolveOptionalBilingual(isAr, heroSec.subtitleAr, heroSec.subtitleEn) ||
    customSharedDesc ||
    (eventType === 'corporate' ? resolveOptionalBilingual(isAr, data.eventPurposeAr, data.eventPurposeEn) : null) ||
    (eventType === 'custom' ? resolveOptionalBilingual(isAr, data.eventDescriptionAr, data.eventDescriptionEn) : null) ||
    defaults.heroDescription;

  // ── 4. Details & Agenda Resolution (Filter incomplete agenda items) ──────
  const detailsSec = sections.details || {};
  const agendaBucket = v2.agendaByEventType?.[eventType] || {
    enabled: schema.agendaPolicy.defaultEnabled,
    items: schema.agendaPolicy.defaultTemplates,
  };
  const rawResolvedAgenda = agendaBucket.enabled
    ? resolveAgendaWithStartTime(agendaBucket.items, shared, { fallbackToDefaults: false })
    : [];

  // Do not display incomplete agenda entries (items missing a title)
  const validAgendaItems = rawResolvedAgenda
    .map((slot, idx) => {
      const slotTitle = resolveOptionalBilingual(isAr, slot.titleAr || slot.title, slot.titleEn || slot.title);
      if (!slotTitle) return null;
      return {
        id: slot.id || `ag-${idx + 1}`,
        time24: slot.time24,
        timeDisplay: isAr ? (slot.timeAr || slot.time) : (slot.timeEn || slot.time),
        title: slotTitle,
        description: resolveOptionalBilingual(isAr, slot.descriptionAr, slot.descriptionEn),
        followsEventStartTime: idx === 0,
      };
    })
    .filter(Boolean);

  const endDateDisplay =
    eventType === 'family_reunion' ? resolveOptionalText(data.endDate) : null;

  // ── 5. Hosts / Event-Specific Spotlight Section Resolution ───────────────
  const hostsSec = sections.families || {};
  const hostsTitle = resolveBilingual(
    isAr,
    hostsSec.titleAr,
    hostsSec.titleEn,
    schema.defaultTexts.ar.hostsTitle,
    schema.defaultTexts.en.hostsTitle
  );
  let hostsSubtitle = resolveOptionalBilingual(isAr, hostsSec.subtitleAr, hostsSec.subtitleEn);
  if (!hostsSubtitle && eventType === 'wedding') {
    hostsSubtitle = resolveOptionalBilingual(isAr, data.invitationPhraseAr, data.invitationPhraseEn);
  }
  hostsSubtitle = hostsSubtitle || defaults.hostsSubtitle;

  const infoCards = [];
  const speakers = [];
  let tracks = [];
  let registrationUrl = null;
  let weddingFamilyCards = null;

  if (eventType === 'wedding') {
    const g = data.groom || {};
    const b = data.bride || {};
    const hasGroom = Boolean(resolveOptionalBilingual(isAr, g.name, g.nameEn) || resolveOptionalBilingual(isAr, g.familyTitleAr, g.familyTitleEn));
    const hasBride = Boolean(resolveOptionalBilingual(isAr, b.name, b.nameEn) || resolveOptionalBilingual(isAr, b.familyTitleAr, b.familyTitleEn));
    if (hasGroom || hasBride) {
      weddingFamilyCards = {
        groom: {
          familyTitle: resolveOptionalBilingual(isAr, g.familyTitleAr, g.familyTitleEn),
          name: resolveBilingual(isAr, g.name, g.nameEn, 'العريس', 'The Groom'),
          father: resolveOptionalBilingual(isAr, g.father, g.fatherEn),
          mother: g.showMother ? resolveOptionalBilingual(isAr, g.mother, g.motherEn) : null,
        },
        bride: {
          familyTitle: resolveOptionalBilingual(isAr, b.familyTitleAr, b.familyTitleEn),
          name: resolveBilingual(isAr, b.name, b.nameEn, 'العروس', 'The Bride'),
          father: resolveOptionalBilingual(isAr, b.father, b.fatherEn),
          mother: b.showMother ? resolveOptionalBilingual(isAr, b.mother, b.motherEn) : null,
        },
      };
    }
    const cerNote = resolveOptionalBilingual(isAr, data.ceremonyNoteAr, data.ceremonyNoteEn);
    const recNote = resolveOptionalBilingual(isAr, data.receptionNoteAr, data.receptionNoteEn);
    if (cerNote) infoCards.push({ id: 'ceremony', icon: '✦', label: isAr ? 'المراسم' : 'Ceremony', value: cerNote });
    if (recNote) infoCards.push({ id: 'reception', icon: '🥂', label: isAr ? 'الاستقبال والعشاء' : 'Reception', value: recNote });
  } else if (eventType === 'engagement') {
    const hostedBy = resolveOptionalBilingual(isAr, data.hostedByAr, data.hostedByEn);
    const style = resolveOptionalBilingual(isAr, data.celebrationStyleAr, data.celebrationStyleEn);
    const food = resolveOptionalBilingual(isAr, data.foodNoteAr, data.foodNoteEn);
    if (hostedBy) infoCards.push({ id: 'host', icon: '💍', label: isAr ? 'المضيفون' : 'Hosted By', value: hostedBy });
    if (style) infoCards.push({ id: 'style', icon: '✨', label: isAr ? 'طابع الحفل' : 'Celebration Style', value: style });
    if (food) infoCards.push({ id: 'food', icon: '🍽️', label: isAr ? 'الضيافة والطعام' : 'Food & Drinks', value: food });
  } else if (eventType === 'birthday') {
    const celeb = resolveOptionalBilingual(isAr, data.celebrantNameAr, data.celebrantNameEn);
    const ageVal = resolveOptionalText(data.age);
    const theme = resolveOptionalBilingual(isAr, data.partyThemeAr, data.partyThemeEn);
    const hostedBy = resolveOptionalBilingual(isAr, data.hostedByAr, data.hostedByEn);
    const giftPolicy = resolveOptionalBilingual(isAr, data.giftPolicyAr, data.giftPolicyEn);
    if (celeb) {
      infoCards.push({
        id: 'celebrant',
        icon: '🎂',
        label: isAr ? 'صاحب الاحتفال' : 'Guest of Honor',
        value: ageVal ? `${celeb} (${isAr ? `${ageVal} عاماً` : `Turning ${ageVal}`})` : celeb,
      });
    }
    if (theme) infoCards.push({ id: 'theme', icon: '🎉', label: isAr ? 'ثيم الحفل' : 'Party Theme', value: theme });
    if (hostedBy) infoCards.push({ id: 'host', icon: '💐', label: isAr ? 'المضيف' : 'Hosted By', value: hostedBy });
    if (giftPolicy) infoCards.push({ id: 'gift', icon: '🎁', label: isAr ? 'ملاحظة الهدايا' : 'Gift Note', value: giftPolicy });
  } else if (eventType === 'private_party') {
    const host = resolveOptionalBilingual(isAr, data.hostNameAr, data.hostNameEn);
    const partyType = resolveOptionalBilingual(isAr, data.partyTypeAr, data.partyTypeEn);
    const vibe = resolveOptionalBilingual(isAr, data.atmosphereAr, data.atmosphereEn);
    const byob = resolveOptionalBilingual(isAr, data.whatToBringAr, data.whatToBringEn);
    if (host) infoCards.push({ id: 'host', icon: '🥂', label: isAr ? 'المضيف' : 'Your Host', value: host });
    if (partyType) infoCards.push({ id: 'type', icon: '✨', label: isAr ? 'نوع السهرة' : 'Occasion', value: partyType });
    if (vibe) infoCards.push({ id: 'vibe', icon: '🎶', label: isAr ? 'الأجواء' : 'Atmosphere', value: vibe });
    if (byob) infoCards.push({ id: 'byob', icon: '🍾', label: isAr ? 'ما يُفضل إحضاره' : 'What to Bring', value: byob });
  } else if (eventType === 'graduation') {
    const grad = resolveOptionalBilingual(isAr, data.graduateNameAr, data.graduateNameEn);
    const degree = resolveOptionalBilingual(isAr, data.degreeAr, data.degreeEn);
    const inst = resolveOptionalBilingual(isAr, data.institutionAr, data.institutionEn);
    const year = resolveOptionalText(data.classYear);
    const host = resolveOptionalBilingual(isAr, data.hostedByAr, data.hostedByEn);
    if (grad) infoCards.push({ id: 'grad', icon: '🎓', label: isAr ? 'الخريج' : 'Honoring', value: grad });
    if (degree) infoCards.push({ id: 'degree', icon: '📜', label: isAr ? 'الدرجة العلمية' : 'Degree / Achievement', value: degree });
    if (inst) infoCards.push({ id: 'inst', icon: '🏛️', label: isAr ? 'الجامعة / المؤسسة' : 'Institution', value: year ? `${inst} — ${isAr ? `دفعة ${year}` : `Class of ${year}`}` : inst });
    if (host) infoCards.push({ id: 'host', icon: '🌟', label: isAr ? 'المضيفون' : 'Hosted By', value: host });
    if (data.isOpenHouse) {
      infoCards.push({
        id: 'openhouse',
        icon: '🚪',
        label: isAr ? 'نظام الاستقبال' : 'Event Format',
        value: isAr ? 'استقبال مفتوح — يسعدنا حضوركم في أي وقت خلال فترة الحفل' : 'Open House — Feel free to drop in anytime during the celebration window',
      });
    }
  } else if (eventType === 'baby_shower') {
    const parents = resolveOptionalBilingual(isAr, data.parentsToBeAr, data.parentsToBeEn);
    const baby = resolveOptionalBilingual(isAr, data.babyLabelAr, data.babyLabelEn);
    const host = resolveOptionalBilingual(isAr, data.hostedByAr, data.hostedByEn);
    if (parents) infoCards.push({ id: 'parents', icon: '🍼', label: isAr ? 'الوالدان' : 'Parents-to-Be', value: parents });
    if (baby) infoCards.push({ id: 'baby', icon: '👶', label: isAr ? 'المولود' : 'Welcoming', value: baby });
    if (host) infoCards.push({ id: 'host', icon: '💛', label: isAr ? 'المضيفون' : 'Hosted By', value: host });
    if (data.booksInsteadOfCards) {
      const bookNote =
        resolveOptionalBilingual(isAr, data.bookNoteAr, data.bookNoteEn) ||
        (isAr
          ? 'طلب لطيف: بدلاً من كارت التهنئة، يسعدنا إحضار كتاب أطفال صغير وتوقيعه للذكرى!'
          : 'One small request: please bring a children’s book instead of a card and sign the inside cover for baby!');
      infoCards.push({ id: 'books', icon: '📚', label: isAr ? 'كتاب بدلاً من الكارت' : 'Books Instead of Cards', value: bookNote });
    }
  } else if (eventType === 'anniversary') {
    const years = resolveOptionalText(data.milestoneYears);
    const theme = resolveOptionalBilingual(isAr, data.milestoneThemeAr, data.milestoneThemeEn);
    const host = resolveOptionalBilingual(isAr, data.hostedByAr, data.hostedByEn);
    const gift = resolveOptionalBilingual(isAr, data.giftNoteAr, data.giftNoteEn);
    if (years || theme) {
      infoCards.push({
        id: 'milestone',
        icon: '🥂',
        label: isAr ? 'المحطة الاحتفالية' : 'Milestone',
        value: [years ? (isAr ? `${years} عاماً معاً` : `${years} Years`) : null, theme].filter(Boolean).join(' — '),
      });
    }
    if (host) infoCards.push({ id: 'host', icon: '💐', label: isAr ? 'المضيفون' : 'Hosted By', value: host });
    if (data.vowRenewal) {
      infoCards.push({
        id: 'vows',
        icon: '💍',
        label: isAr ? 'تجديد العهود' : 'Vow Renewal',
        value: isAr ? 'تتضمن الأمسية فقرة خاصة لتجديد العهود' : 'Includes a special vow renewal ceremony',
      });
    }
    if (gift) infoCards.push({ id: 'gift', icon: '🎁', label: isAr ? 'ملاحظة الهدايا' : 'Gifting Note', value: gift });
  } else if (eventType === 'corporate' || eventType === 'conference') {
    const org = resolveOptionalBilingual(isAr, data.organizationNameAr, data.organizationNameEn);
    if (org) infoCards.push({ id: 'org', icon: '🏛️', label: isAr ? 'الجهة المنظمة' : 'Organized By', value: org });

    if (eventType === 'corporate') {
      const purpose = resolveOptionalBilingual(isAr, data.eventPurposeAr, data.eventPurposeEn);
      const instr = resolveOptionalBilingual(isAr, data.attendanceInstructionsAr, data.attendanceInstructionsEn);
      if (purpose) infoCards.push({ id: 'purpose', icon: '🎯', label: isAr ? 'نبذة عن الفعالية' : 'Event Overview', value: purpose });
      if (instr) infoCards.push({ id: 'instr', icon: '📋', label: isAr ? 'تعليمات الحضور' : 'Attendance Protocol', value: instr });
    } else {
      const rawTracks = resolveOptionalBilingual(isAr, data.tracksAr, data.tracksEn);
      if (rawTracks) {
        tracks = rawTracks.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
      }
      const badge = resolveOptionalBilingual(isAr, data.badgeInstructionsAr, data.badgeInstructionsEn);
      if (badge) infoCards.push({ id: 'badge', icon: '🪪', label: isAr ? 'استلام البطاقات والدخول' : 'Badges & Check-In', value: badge });
    }

    registrationUrl = sanitizeUrl(data.registrationUrl, '') || null;

    if (Array.isArray(data.speakers)) {
      for (const sp of data.speakers) {
        if (!sp || typeof sp !== 'object') continue;
        const name = resolveOptionalBilingual(isAr, sp.nameAr, sp.nameEn);
        if (!name) continue;
        speakers.push({
          id: sp.id || name,
          name,
          role: resolveOptionalBilingual(isAr, sp.roleAr, sp.roleEn),
          company: resolveOptionalText(sp.company),
          topic: resolveOptionalText(sp.topic),
        });
      }
    }
  } else if (eventType === 'family_reunion') {
    const committee = resolveOptionalBilingual(isAr, data.organizingCommitteeAr, data.organizingCommitteeEn);
    const potluck = resolveOptionalBilingual(isAr, data.potluckInstructionsAr, data.potluckInstructionsEn);
    const activities = resolveOptionalBilingual(isAr, data.activitiesSummaryAr, data.activitiesSummaryEn);
    const lodging = resolveOptionalBilingual(isAr, data.lodgingInfoAr, data.lodgingInfoEn);
    if (committee) infoCards.push({ id: 'committee', icon: '🌳', label: isAr ? 'اللجنة المنظمة' : 'Planning Committee', value: committee });
    if (potluck) infoCards.push({ id: 'potluck', icon: '🍽️', label: isAr ? 'الطعام والبوفيه التشاركي' : 'Food & Potluck', value: potluck });
    if (activities) infoCards.push({ id: 'activities', icon: '🎯', label: isAr ? 'الأنشطة والصور الجماعية' : 'Activities & Group Photo', value: activities });
    if (lodging) infoCards.push({ id: 'lodging', icon: '🏡', label: isAr ? 'الإقامة والفنادق' : 'Lodging & Accommodations', value: lodging });
  } else {
    const host = resolveOptionalBilingual(isAr, data.hostNameAr, data.hostNameEn);
    const desc = resolveOptionalBilingual(isAr, data.eventDescriptionAr, data.eventDescriptionEn);
    const instr = resolveOptionalBilingual(isAr, data.specialInstructionsAr, data.specialInstructionsEn);
    if (host) infoCards.push({ id: 'host', icon: '✨', label: isAr ? 'المضيف' : 'Hosted By', value: host });
    if (desc) infoCards.push({ id: 'desc', icon: '📌', label: isAr ? 'عن المناسبة' : 'About the Event', value: desc });
    if (instr) infoCards.push({ id: 'instr', icon: '📝', label: isAr ? 'تعليمات خاصة' : 'Special Instructions', value: instr });
  }

  const hostsHasContent =
    Boolean(weddingFamilyCards) ||
    infoCards.length > 0 ||
    speakers.length > 0 ||
    tracks.length > 0 ||
    Boolean(registrationUrl);

  const hostsEnabled = sections.families?.enabled !== false && hostsHasContent;

  // ── 6. Dress Code Resolution (Strictly Event-Isolated) ───────────────────
  const dressCode = resolveDressCodeForEvent(v2, eventType);

  // ── 7. Wishlist / Gifting Resolution (Hide if unconfigured!) ─────────────
  const wl = v2.wishlist || {};
  const wlItems = (Array.isArray(wl.items) ? wl.items : []).filter(
    (item) => item && !isEmptyValue(item.titleAr || item.titleEn || item.title)
  );
  const safeRegistryUrl = sanitizeUrl(wl.registryUrl, '');
  const hasGiftContent = Boolean(
    resolveOptionalText(wl.instapay) ||
      resolveOptionalText(wl.bankAccount) ||
      safeRegistryUrl ||
      wlItems.length > 0
  );
  const wlExplicitlyEnabled = wl.enabled === true || sections.wishlist?.enabled === true;
  const wishlistEnabled = wlExplicitlyEnabled && hasGiftContent;

  // ── 8. RSVP Resolution ───────────────────────────────────────────────────
  const rsvpSec = sections.rsvp || {};
  const rsvpEnabled = shared.rsvp?.enabled !== false && rsvpSec.enabled !== false;
  const rsvpDeadline = resolveOptionalText(shared.rsvp?.deadline);

  // ── 9. Wishes & Share & Countdown & Footer ───────────────────────────────
  const wishesSec = sections.wishes || {};
  const shareSec = sections.share || {};
  const countdownSec = sections.countdown || {};
  const gallerySec = sections.gallery || {};

  const displayName = showCoupleConnector && secondaryHeading
    ? `${primaryHeading} ${isAr ? 'و' : '&'} ${secondaryHeading}`
    : primaryHeading;

  const shareUrl =
    sanitizeUrl(shared.sharing?.url, '') ||
    (typeof window !== 'undefined' && window.location?.href ? window.location.href : '');
  const customShareMsg = resolveOptionalBilingual(isAr, shared.sharing?.messageAr, shared.sharing?.messageEn);
  const resolvedShareMessage = (customShareMsg || defaults.shareMessage).replace('{url}', shareUrl);

  const hiddenSections = [];
  if (!hostsEnabled) hiddenSections.push('families');
  if (!dressCode.enabled) hiddenSections.push('dressCode');
  if (!wishlistEnabled) hiddenSections.push('wishlist');
  if (!rsvpEnabled) hiddenSections.push('rsvp');
  if (sections.gallery?.enabled === false || shared.gallery?.enabled === false) hiddenSections.push('gallery');
  if (!agendaBucket.enabled || validAgendaItems.length === 0) hiddenSections.push('agenda');

  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    eventType,
    eventMeta: v2.eventMeta,
    schema,
    isAr,
    displayName,
    hero: {
      enabled: sections.hero?.enabled !== false,
      eyebrow: heroEyebrow,
      primaryHeading,
      secondaryHeading,
      showCoupleConnector,
      milestoneBadge,
      description: heroDescription,
      dateDisplay,
      timeDisplay: startTimeDisplay,
      venueName,
      editorialLabel: resolveBilingual(
        isAr,
        v2.editorialLabelAr,
        v2.editorialLabelEn,
        v2.eventMeta.editorialLabelAr,
        v2.eventMeta.editorialLabelEn
      ),
    },
    details: {
      enabled: sections.details?.enabled !== false,
      title: resolveBilingual(isAr, detailsSec.titleAr, detailsSec.titleEn, schema.defaultTexts.ar.detailsTitle, schema.defaultTexts.en.detailsTitle),
      subtitle: resolveOptionalBilingual(isAr, detailsSec.subtitleAr, detailsSec.subtitleEn),
      day: dayDisplay,
      dateDisplay,
      endDateDisplay,
      startTimeDisplay,
      endTimeDisplay,
      agendaEnabled: agendaBucket.enabled && validAgendaItems.length > 0,
      agendaEyebrow: isAr ? schema.agendaPolicy.eyebrowAr : schema.agendaPolicy.eyebrowEn,
      agendaTitle: isAr ? schema.agendaPolicy.titleAr : schema.agendaPolicy.titleEn,
      agendaItems: validAgendaItems,
    },
    countdown: {
      enabled: sections.countdown?.enabled !== false && Boolean(resolveOptionalText(shared.dateTime)),
      dateTime: shared.dateTime,
      date: shared.date,
      title: resolveBilingual(isAr, countdownSec.titleAr, countdownSec.titleEn, schema.defaultTexts.ar.countdownTitle, schema.defaultTexts.en.countdownTitle),
      goldenTitle: resolveBilingual(isAr, countdownSec.titleAr, countdownSec.titleEn, schema.defaultTexts.ar.countdownGoldenTitle, schema.defaultTexts.en.countdownGoldenTitle),
      subtitle: resolveOptionalBilingual(isAr, countdownSec.subtitleAr, countdownSec.subtitleEn),
      caption: defaults.countdownCaption,
      calendarFooter: defaults.calendarFooter,
      celebrationQuote: resolveBilingual(
        isAr,
        shared.celebrationQuoteAr,
        shared.celebrationQuoteEn,
        schema.defaultTexts.ar.countdownCelebration,
        schema.defaultTexts.en.countdownCelebration
      ),
    },
    hosts: {
      enabled: hostsEnabled,
      mode: schema.presentationMode,
      title: hostsTitle,
      subtitle: hostsSubtitle,
      weddingFamilyCards,
      infoCards,
      speakers,
      tracks,
      registrationUrl,
    },
    venue: {
      enabled: sections.venue?.enabled !== false,
      title: resolveBilingual(isAr, sections.venue?.titleAr, sections.venue?.titleEn, schema.defaultTexts.ar.venueTitle, schema.defaultTexts.en.venueTitle),
      subtitle: resolveOptionalBilingual(isAr, sections.venue?.subtitleAr, sections.venue?.subtitleEn),
      name: venueName,
      isVenueTbd,
      description: venueDescription,
      address: venueAddress,
      city: venueCity,
      mapsUrl,
      mapsEmbedUrl,
      showMap: Boolean(mapsEmbedUrl),
      showDirectionsCta: Boolean(mapsUrl),
    },
    gallery: {
      enabled: shared.gallery?.enabled !== false && gallerySec.enabled !== false,
      title: resolveBilingual(isAr, gallerySec.titleAr, gallerySec.titleEn, schema.defaultTexts.ar.galleryTitle, schema.defaultTexts.en.galleryTitle),
      subtitle: resolveBilingual(isAr, gallerySec.subtitleAr, gallerySec.subtitleEn, schema.defaultTexts.ar.gallerySubtitle, schema.defaultTexts.en.gallerySubtitle),
    },
    dressCode,
    wishlist: {
      enabled: wishlistEnabled,
      title: resolveBilingual(isAr, sections.wishlist?.titleAr || wl.titleAr, sections.wishlist?.titleEn || wl.titleEn, schema.defaultTexts.ar.wishlistTitle, schema.defaultTexts.en.wishlistTitle),
      subtitle: resolveBilingual(isAr, sections.wishlist?.subtitleAr || wl.subtitleAr, sections.wishlist?.subtitleEn || wl.subtitleEn, schema.defaultTexts.ar.wishlistSubtitle, schema.defaultTexts.en.wishlistSubtitle),
      instapay: resolveOptionalText(wl.instapay),
      bankAccount: resolveOptionalText(wl.bankAccount),
      registryUrl: safeRegistryUrl || null,
      items: wlItems,
    },
    rsvp: {
      enabled: rsvpEnabled,
      title: resolveBilingual(isAr, rsvpSec.titleAr, rsvpSec.titleEn, schema.rsvpPolicy.headingAr, schema.rsvpPolicy.headingEn),
      subtitle: resolveBilingual(isAr, rsvpSec.subtitleAr, rsvpSec.subtitleEn, schema.rsvpPolicy.subtitleAr, schema.rsvpPolicy.subtitleEn),
      submitLabel: isAr ? schema.rsvpPolicy.submitAr : schema.rsvpPolicy.submitEn,
      messageLabel: isAr ? schema.rsvpPolicy.messageLabelAr : schema.rsvpPolicy.messageLabelEn,
      messagePlaceholder: isAr ? schema.rsvpPolicy.messagePlaceholderAr : schema.rsvpPolicy.messagePlaceholderEn,
      deadline: rsvpDeadline,
      maxGuests: Number(shared.rsvp?.maxGuests ?? schema.rsvpPolicy.defaultMaxGuests) || 10,
      allowCompanions: schema.rsvpPolicy.allowCompanions !== false,
      invitationId: shared.rsvp?.invitationId || `${eventType}-rsvp`,
      extraFields: schema.rsvpPolicy.extraFields || [],
    },
    wishes: {
      enabled: sections.wishes?.enabled !== false,
      title: resolveBilingual(isAr, wishesSec.titleAr, wishesSec.titleEn, schema.defaultTexts.ar.wishesTitle, schema.defaultTexts.en.wishesTitle),
      subtitle: resolveBilingual(isAr, wishesSec.subtitleAr, wishesSec.subtitleEn, schema.defaultTexts.ar.wishesSubtitle, schema.defaultTexts.en.wishesSubtitle),
      emptyText: defaults.wishesEmpty,
    },
    share: {
      enabled: sections.share?.enabled !== false,
      title: resolveBilingual(isAr, shareSec.titleAr, shareSec.titleEn, schema.defaultTexts.ar.shareTitle, schema.defaultTexts.en.shareTitle),
      subtitle: resolveBilingual(isAr, shareSec.subtitleAr, shareSec.subtitleEn, schema.defaultTexts.ar.shareSubtitle, schema.defaultTexts.en.shareSubtitle),
      url: shareUrl,
      message: resolvedShareMessage,
    },
    footer: {
      withLove: defaults.footerWithLove,
      displayName,
    },
    meta: {
      title: resolveBilingual(
        isAr,
        shared.meta?.titleAr,
        shared.meta?.titleEn,
        `${v2.eventMeta.badgeAr} — ${displayName}`,
        `${displayName} — ${v2.eventMeta.badgeEn}`
      ),
      description: resolveBilingual(
        isAr,
        shared.meta?.descriptionAr,
        shared.meta?.descriptionEn,
        schema.defaultTexts.ar.heroDescription,
        schema.defaultTexts.en.heroDescription
      ),
    },
    hiddenSections,
  };
};
