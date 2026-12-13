import weddingConfig, { DEFAULT_SECTION_ORDER } from '../config/weddingConfig.js';
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  isValidThemeId,
  applyThemeToDOM,
  setTemporaryThemePreview,
  clearTemporaryThemePreview,
  getTemporaryThemePreview,
} from '../config/themesConfig.js';
import {
  DEFAULT_EVENT_TYPE_ID,
  isValidEventTypeId,
  getEventTypeById,
} from '../config/eventTypesConfig.js';
import {
  CONFIG_SCHEMA_VERSION,
  getEventSchema,
  createDefaultEventData,
} from '../config/eventSchemas.js';
import {
  normalizeWeddingTiming,
  resolveEventStartTime,
  resolveAgendaWithStartTime,
} from './agendaUtils.js';
import { migrateLegacyConfigToV2 } from './fallbackResolver.js';
import { getScopedStorageKey } from './security.js';

export {
  applyThemeToDOM,
  setTemporaryThemePreview,
  clearTemporaryThemePreview,
  getTemporaryThemePreview,
};

const BASE_CONFIG_STORAGE_KEY = 'wedding_config_override';
const getConfigStorageKey = () => getScopedStorageKey(BASE_CONFIG_STORAGE_KEY);
const getThemeStorageKey = () => getScopedStorageKey(THEME_STORAGE_KEY);
export const CONFIG_UPDATE_EVENT = 'wedding_config_changed';

/**
 * Deep clone an object safely
 */
export const clone = (obj) => JSON.parse(JSON.stringify(obj));

/**
 * Normalizes sectionOrder so all built-in sections and any customSections are present
 * in the user's configured order without duplicates.
 */
export const normalizeSectionOrder = (rawOrder, customSections = []) => {
  const baseOrder = Array.isArray(rawOrder) && rawOrder.length > 0
    ? rawOrder.filter((id) => typeof id === 'string' && id.trim().length > 0)
    : [...DEFAULT_SECTION_ORDER];

  const customIds = (Array.isArray(customSections) ? customSections : [])
    .map((cs) => cs?.id)
    .filter(Boolean);

  const validSet = new Set([...DEFAULT_SECTION_ORDER, ...customIds]);
  const seen = new Set();
  const result = [];

  for (const id of baseOrder) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  // Ensure any built-in section not yet in the array is appended in default order
  for (const id of DEFAULT_SECTION_ORDER) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  // Ensure any custom section not yet in the array is placed before 'rsvp' (or at end)
  for (const cid of customIds) {
    if (!seen.has(cid)) {
      seen.add(cid);
      const rsvpIdx = result.indexOf('rsvp');
      if (rsvpIdx !== -1) {
        result.splice(rsvpIdx, 0, cid);
      } else {
        result.push(cid);
      }
    }
  }

  return result;
};

/**
 * Merges per-section text & visibility overrides with defaults and legacy flags
 */
const mergeSectionsMap = (overrideSections = {}, mergedFeatures = {}) => {
  const base = weddingConfig.sections || {};
  const result = {};

  for (const key of DEFAULT_SECTION_ORDER) {
    const defSec = base[key] || { enabled: true, titleAr: '', titleEn: '', subtitleAr: '', subtitleEn: '' };
    const ovrSec = overrideSections?.[key] || {};

    // Keep feature-specific enabled flags (gallery.enabled, dressCode.enabled, wishlist.enabled, rsvp.enabled) synchronized
    let enabled = ovrSec.enabled !== undefined ? Boolean(ovrSec.enabled) : defSec.enabled;
    if (key === 'gallery' && mergedFeatures.gallery?.enabled !== undefined) {
      enabled = Boolean(mergedFeatures.gallery.enabled) && (ovrSec.enabled !== false);
    } else if (key === 'dressCode' && mergedFeatures.dressCode?.enabled !== undefined) {
      enabled = Boolean(mergedFeatures.dressCode.enabled) && (ovrSec.enabled !== false);
    } else if (key === 'wishlist' && mergedFeatures.wishlist?.enabled !== undefined) {
      enabled = Boolean(mergedFeatures.wishlist.enabled) || Boolean(ovrSec.enabled);
    } else if (key === 'rsvp' && mergedFeatures.rsvp?.enabled !== undefined) {
      enabled = Boolean(mergedFeatures.rsvp.enabled) && (ovrSec.enabled !== false);
    }

    result[key] = {
      ...defSec,
      ...ovrSec,
      enabled,
    };
  }

  return result;
};

/**
 * Deep-merges dressCode.byEventType so each event type keeps its own isolated settings
 */
const mergeDressCode = (baseDc = {}, overrideDc = {}) => {
  const baseByEvent =
    baseDc?.byEventType && typeof baseDc.byEventType === 'object' ? baseDc.byEventType : {};
  const ovrByEvent =
    overrideDc?.byEventType && typeof overrideDc.byEventType === 'object' ? overrideDc.byEventType : {};

  const mergedByEvent = {};
  const allEventKeys = new Set([...Object.keys(baseByEvent), ...Object.keys(ovrByEvent)]);
  for (const key of allEventKeys) {
    mergedByEvent[key] = {
      ...(baseByEvent[key] && typeof baseByEvent[key] === 'object' ? baseByEvent[key] : {}),
      ...(ovrByEvent[key] && typeof ovrByEvent[key] === 'object' ? ovrByEvent[key] : {}),
    };
  }

  return {
    ...baseDc,
    ...overrideDc,
    byEventType: mergedByEvent,
  };
};

/**
 * Merges wedding timing while giving precedence to any time field specified in override.wedding
 */
const mergeWeddingTiming = (baseWedding = {}, overrideWedding = null) => {
  if (!overrideWedding || typeof overrideWedding !== 'object') {
    return normalizeWeddingTiming(baseWedding);
  }
  const merged = { ...baseWedding, ...overrideWedding };
  const overrideSpecifiesTime =
    Boolean(overrideWedding.startTime) ||
    Boolean(overrideWedding.timeEn) ||
    Boolean(overrideWedding.dateTime) ||
    Boolean(overrideWedding.time);

  if (overrideSpecifiesTime && !overrideWedding.startTime) {
    const derived = resolveEventStartTime(overrideWedding);
    merged.startTime = derived.startTime;
  }

  return normalizeWeddingTiming(merged);
};

/**
 * Deep-merges per-event `eventData` buckets without ever leaking Wedding fields into other event types.
 */
const mergeEventDataMap = (baseEventData = {}, overrideEventData = {}, activeEventType = DEFAULT_EVENT_TYPE_ID) => {
  const merged = {};
  const allKeys = new Set([
    ...Object.keys(baseEventData || {}),
    ...Object.keys(overrideEventData || {}),
    'wedding',
    activeEventType,
  ]);

  for (const et of allKeys) {
    const schemaDefaults = createDefaultEventData(et);
    const baseEntry = baseEventData?.[et] && typeof baseEventData[et] === 'object' ? baseEventData[et] : {};
    const ovrEntry = overrideEventData?.[et] && typeof overrideEventData[et] === 'object' ? overrideEventData[et] : {};

    if (et === 'wedding') {
      merged.wedding = {
        ...schemaDefaults,
        ...baseEntry,
        ...ovrEntry,
        groom: {
          ...schemaDefaults.groom,
          ...(baseEntry.groom || {}),
          ...(ovrEntry.groom || {}),
        },
        bride: {
          ...schemaDefaults.bride,
          ...(baseEntry.bride || {}),
          ...(ovrEntry.bride || {}),
        },
      };
    } else {
      merged[et] = {
        ...schemaDefaults,
        ...baseEntry,
        ...ovrEntry,
      };
    }
  }

  return merged;
};

/**
 * Deep-merges per-event `agendaByEventType` buckets and resolves timings dynamically
 * against the active event's `shared.startTime`.
 */
const mergeAgendaByEventType = (
  baseMap = {},
  overrideMap = {},
  activeEventType = DEFAULT_EVENT_TYPE_ID,
  timingObj = {},
  legacyOverrideAgenda = null
) => {
  const merged = {};
  const allKeys = new Set([
    ...Object.keys(baseMap || {}),
    ...Object.keys(overrideMap || {}),
    activeEventType,
  ]);

  for (const et of allKeys) {
    const schema = getEventSchema(et);
    const baseEntry = baseMap?.[et] && typeof baseMap[et] === 'object' ? baseMap[et] : null;
    const ovrEntry = overrideMap?.[et] && typeof overrideMap[et] === 'object' ? overrideMap[et] : null;

    const enabled =
      ovrEntry?.enabled !== undefined
        ? Boolean(ovrEntry.enabled)
        : baseEntry?.enabled !== undefined
          ? Boolean(baseEntry.enabled)
          : Boolean(schema.agendaPolicy.defaultEnabled);

    let items;
    if (Array.isArray(ovrEntry?.items)) {
      items = ovrEntry.items;
    } else if (et === activeEventType && Array.isArray(legacyOverrideAgenda) && legacyOverrideAgenda.length > 0) {
      items = legacyOverrideAgenda;
    } else if (Array.isArray(baseEntry?.items) && baseEntry.items.length > 0) {
      items = baseEntry.items;
    } else {
      items = schema.agendaPolicy.defaultTemplates;
    }

    merged[et] = {
      enabled,
      items: resolveAgendaWithStartTime(items, timingObj),
    };
  }

  return merged;
};

/**
 * Safely merges configuration overrides (from Firestore or LocalStorage)
 * with the base static weddingConfig defaults using Schema Version 2
 * (`shared`, `eventData`, `agendaByEventType`, `dressCode.byEventType`),
 * while preserving 100% backward compatibility with legacy v1 Wedding configs.
 */
export const mergeConfig = (override) => {
  const storedTheme =
    typeof localStorage !== 'undefined' ? localStorage.getItem(getThemeStorageKey()) : null;
  const baseV2 = migrateLegacyConfigToV2(weddingConfig);

  if (!override || typeof override !== 'object') {
    const resolvedTheme = isValidThemeId(storedTheme)
      ? storedTheme
      : isValidThemeId(weddingConfig.theme)
        ? weddingConfig.theme
        : DEFAULT_THEME_ID;
    const defaultEventType = isValidEventTypeId(weddingConfig.eventType)
      ? weddingConfig.eventType
      : DEFAULT_EVENT_TYPE_ID;
    return {
      ...baseV2,
      schemaVersion: CONFIG_SCHEMA_VERSION,
      eventType: defaultEventType,
      eventMeta: getEventTypeById(defaultEventType),
      theme: resolvedTheme,
      dressCode: mergeDressCode(baseV2.dressCode, {}),
      sectionOrder: normalizeSectionOrder(baseV2.sectionOrder, baseV2.customSections),
    };
  }

  const candidateEventType = override.eventType || weddingConfig.eventType || DEFAULT_EVENT_TYPE_ID;
  const resolvedEventType = isValidEventTypeId(candidateEventType)
    ? candidateEventType
    : DEFAULT_EVENT_TYPE_ID;
  const eventMeta = getEventTypeById(resolvedEventType);

  const candidateTheme = override.theme || storedTheme || weddingConfig.theme || DEFAULT_THEME_ID;
  const resolvedTheme = isValidThemeId(candidateTheme) ? candidateTheme : DEFAULT_THEME_ID;

  // Merge shared timing from override.shared or legacy override.wedding
  const overrideTimingCandidate = {
    ...(override.wedding || {}),
    ...(override.shared
      ? {
          ...(override.shared.date !== undefined ? { date: override.shared.date } : {}),
          ...(override.shared.dateDisplayAr !== undefined ? { dateDisplay: override.shared.dateDisplayAr } : {}),
          ...(override.shared.dateDisplayEn !== undefined ? { dateDisplayEn: override.shared.dateDisplayEn } : {}),
          ...(override.shared.dayAr !== undefined ? { dayAr: override.shared.dayAr } : {}),
          ...(override.shared.dayEn !== undefined ? { dayEn: override.shared.dayEn } : {}),
          ...(override.shared.startTime !== undefined ? { startTime: override.shared.startTime } : {}),
          ...(override.shared.timeAr !== undefined ? { time: override.shared.timeAr } : {}),
          ...(override.shared.timeEn !== undefined ? { timeEn: override.shared.timeEn } : {}),
          ...(override.shared.dateTime !== undefined ? { dateTime: override.shared.dateTime } : {}),
          ...(override.shared.timezone !== undefined ? { timezone: override.shared.timezone } : {}),
          ...(override.shared.celebrationQuoteAr !== undefined ? { celebrationQuoteAr: override.shared.celebrationQuoteAr } : {}),
          ...(override.shared.celebrationQuoteEn !== undefined ? { celebrationQuoteEn: override.shared.celebrationQuoteEn } : {}),
        }
      : {}),
  };
  const wedding = mergeWeddingTiming(baseV2.wedding, Object.keys(overrideTimingCandidate).length > 0 ? overrideTimingCandidate : null);

  const venue = {
    ...baseV2.shared.venue,
    ...(override.venue || {}),
    ...(override.shared?.venue || {}),
  };
  const gallery = {
    ...baseV2.shared.gallery,
    ...(override.gallery || {}),
    ...(override.shared?.gallery || {}),
  };
  const music = {
    ...baseV2.shared.music,
    ...(override.music || {}),
    ...(override.shared?.music || {}),
  };
  const rsvp = {
    ...baseV2.shared.rsvp,
    ...(override.rsvp || {}),
    ...(override.shared?.rsvp || {}),
  };
  const dressCode = mergeDressCode(baseV2.dressCode, override.dressCode || {});
  const wishlist = {
    ...weddingConfig.wishlist,
    ...(override.wishlist || {}),
    items: Array.isArray(override.wishlist?.items)
      ? override.wishlist.items
      : weddingConfig.wishlist?.items || [],
  };

  const customSections = Array.isArray(override.customSections)
    ? override.customSections
    : Array.isArray(weddingConfig.customSections)
      ? weddingConfig.customSections
      : [];

  const sections = mergeSectionsMap(override.sections, {
    gallery,
    dressCode,
    wishlist,
    rsvp,
  });

  const sectionOrder = normalizeSectionOrder(override.sectionOrder, customSections);

  // Merge isolated eventData (preserving legacy override.groom/bride ONLY inside eventData.wedding)
  const overrideEventData = {
    ...(override.eventData && typeof override.eventData === 'object' ? override.eventData : {}),
  };
  if (override.groom || override.bride || override.invitationPhraseAr || override.invitationPhraseEn) {
    overrideEventData.wedding = {
      ...(overrideEventData.wedding || {}),
      ...(override.groom ? { groom: { ...(overrideEventData.wedding?.groom || {}), ...override.groom } } : {}),
      ...(override.bride ? { bride: { ...(overrideEventData.wedding?.bride || {}), ...override.bride } } : {}),
      ...(override.invitationPhraseAr !== undefined ? { invitationPhraseAr: override.invitationPhraseAr } : {}),
      ...(override.invitationPhraseEn !== undefined ? { invitationPhraseEn: override.invitationPhraseEn } : {}),
    };
  }
  const eventData = mergeEventDataMap(baseV2.eventData, overrideEventData, resolvedEventType);
  const groom = eventData.wedding.groom;
  const bride = eventData.wedding.bride;

  // Merge isolated agendaByEventType
  const agendaByEventType = mergeAgendaByEventType(
    baseV2.agendaByEventType,
    override.agendaByEventType,
    resolvedEventType,
    wedding,
    Array.isArray(override.agenda) ? override.agenda : null
  );
  const activeAgendaBucket = agendaByEventType[resolvedEventType];
  const agenda = activeAgendaBucket?.enabled ? activeAgendaBucket.items : [];

  const sharing = {
    ...baseV2.shared.sharing,
    ...(override.sharing || {}),
    ...(override.shared?.sharing || {}),
    messageAr:
      override.shared?.sharing?.messageAr ??
      override.sharing?.messageAr ??
      (resolvedEventType === 'wedding'
        ? `🎉 دعوة زفاف ${groom.name} و${bride.name} — شاركونا فرحتنا! {url}`
        : ''),
    messageEn:
      override.shared?.sharing?.messageEn ??
      override.sharing?.messageEn ??
      (resolvedEventType === 'wedding'
        ? `🎉 ${groom.nameEn} & ${bride.nameEn}'s Wedding Invitation — Join us on our special day! {url}`
        : ''),
  };

  const meta = {
    ...baseV2.shared.meta,
    ...(override.meta || {}),
    ...(override.shared?.meta || {}),
    titleAr:
      override.shared?.meta?.titleAr ??
      override.meta?.titleAr ??
      (resolvedEventType === 'wedding' ? `دعوة زفاف ${groom.name} و${bride.name}` : ''),
    titleEn:
      override.shared?.meta?.titleEn ??
      override.meta?.titleEn ??
      (resolvedEventType === 'wedding' ? `${groom.nameEn} & ${bride.nameEn}'s Wedding Invitation` : ''),
  };

  const analytics = {
    ...baseV2.shared.analytics,
    ...(override.analytics || {}),
    ...(override.shared?.analytics || {}),
  };

  const shared = {
    ...baseV2.shared,
    ...(override.shared || {}),
    eventId: override.shared?.eventId || rsvp.invitationId || baseV2.shared.eventId,
    titleAr: override.shared?.titleAr ?? baseV2.shared.titleAr ?? '',
    titleEn: override.shared?.titleEn ?? baseV2.shared.titleEn ?? '',
    descriptionAr: override.shared?.descriptionAr ?? baseV2.shared.descriptionAr ?? '',
    descriptionEn: override.shared?.descriptionEn ?? baseV2.shared.descriptionEn ?? '',
    date: wedding.date || '',
    dateDisplayAr: wedding.dateDisplay || '',
    dateDisplayEn: wedding.dateDisplayEn || '',
    dayAr: wedding.dayAr || '',
    dayEn: wedding.dayEn || '',
    startTime: wedding.startTime,
    endTime: override.shared?.endTime ?? baseV2.shared.endTime ?? '',
    timeAr: wedding.time,
    timeEn: wedding.timeEn,
    dateTime: wedding.dateTime || '',
    timezone: wedding.timezone || 'Africa/Cairo',
    celebrationQuoteAr: wedding.celebrationQuoteAr || '',
    celebrationQuoteEn: wedding.celebrationQuoteEn || '',
    venue,
    rsvp,
    music,
    gallery,
    sharing,
    meta,
    analytics,
  };

  return {
    ...weddingConfig,
    ...override,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    eventType: resolvedEventType,
    eventMeta,
    theme: resolvedTheme,
    shared,
    eventData,
    agendaByEventType,
    // Backward-compatible top-level mirrors
    groom,
    bride,
    honoree: override.honoree || weddingConfig.honoree || null,
    agenda,
    wedding,
    venue,
    music,
    gallery,
    dressCode,
    wishlist,
    rsvp,
    sections,
    sectionOrder,
    customSections,
    sharing,
    meta,
    analytics,
    invitationPhraseAr:
      eventData.wedding.invitationPhraseAr ||
      (resolvedEventType === 'wedding'
        ? `تتشرف ${groom.familyTitleAr} و${bride.familyTitleAr} بدعوتكم لحضور حفل زفاف نجليهما`
        : ''),
    invitationPhraseEn:
      eventData.wedding.invitationPhraseEn ||
      (resolvedEventType === 'wedding'
        ? `${groom.familyTitleEn} & ${bride.familyTitleEn} cordially request the honor of your presence at the wedding of their children`
        : ''),
  };
};

/**
 * Helper to check if a given built-in or custom section is enabled
 */
export const isSectionEnabled = (config, sectionKey) => {
  if (!config) return true;
  if (sectionKey === 'gallery' && config.gallery?.enabled === false) return false;
  if (sectionKey === 'dressCode' && config.dressCode?.enabled === false) return false;
  if (sectionKey === 'wishlist' && config.wishlist?.enabled !== true && config.sections?.wishlist?.enabled !== true) {
    return false;
  }
  if (sectionKey === 'rsvp' && config.rsvp?.enabled === false) return false;

  if (config.sections && config.sections[sectionKey] && config.sections[sectionKey].enabled === false) {
    return false;
  }

  if (!DEFAULT_SECTION_ORDER.includes(sectionKey)) {
    const customList = Array.isArray(config.customSections) ? config.customSections : [];
    const customSec = customList.find((item) => item && item.id === sectionKey);
    if (!customSec || customSec.enabled === false) {
      return false;
    }
  }

  return true;
};

/**
 * Helper to get or save only the active theme ID while preserving all other config fields
 */
export const getActiveThemeId = () => {
  const cfg = getActiveConfig();
  return isValidThemeId(cfg?.theme) ? cfg.theme : DEFAULT_THEME_ID;
};

export const saveActiveThemeId = (themeId) => {
  const validId = isValidThemeId(themeId) ? themeId : DEFAULT_THEME_ID;
  const current = getActiveConfig();
  return saveActiveConfig({ ...current, theme: validId });
};

/**
 * Merges default static configuration with any local storage or passed overrides
 */
export const getActiveConfig = (override = null) => {
  try {
    if (override && typeof override === 'object') {
      return mergeConfig(override);
    }
    const stored =
      typeof localStorage !== 'undefined' ? localStorage.getItem(getConfigStorageKey()) : null;
    if (!stored) {
      return mergeConfig(null);
    }

    return mergeConfig(JSON.parse(stored));
  } catch (err) {
    console.error('[ConfigManager] Failed to load config overrides:', err);
    return mergeConfig(null);
  }
};

/**
 * Save configuration overrides to localStorage, apply theme to DOM, and dispatch update event
 */
export const saveActiveConfig = (newConfig) => {
  try {
    const merged = mergeConfig(newConfig);
    const resolvedTheme = isValidThemeId(merged?.theme) ? merged.theme : DEFAULT_THEME_ID;

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getConfigStorageKey(), JSON.stringify(merged));
      localStorage.setItem(getThemeStorageKey(), resolvedTheme);
    }

    applyThemeToDOM(resolvedTheme);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CONFIG_UPDATE_EVENT, { detail: merged }));
    }
    return true;
  } catch (err) {
    console.error('[ConfigManager] Failed to save config:', err);
    return false;
  }
};

/**
 * Synchronizes configuration with Firestore as the 1st Priority.
 * If Firestore has a config document -> merges and sets as active.
 * If Firestore has NO config document yet -> preserves local overrides (or default weddingConfig) and uploads to Firestore if enabled.
 */
export const syncConfigWithFirestore = async (getWeddingConfigFromDB, saveWeddingConfigToDB) => {
  try {
    const cloudConfig = await getWeddingConfigFromDB();
    if (cloudConfig && Object.keys(cloudConfig).length > 0) {
      console.info('[ConfigManager] Priority 1: Loaded wedding config from Firestore DB');
      saveActiveConfig(cloudConfig);
      return getActiveConfig(cloudConfig);
    } else {
      const currentActive = getActiveConfig();
      applyThemeToDOM(currentActive.theme);

      const firebaseEnabled = import.meta?.env?.VITE_FIREBASE_ENABLED === 'true';
      if (firebaseEnabled && saveWeddingConfigToDB) {
        console.info('[ConfigManager] No config in Firestore yet. Uploading weddingConfig to Firestore...');
        await saveWeddingConfigToDB(currentActive);
      }
      return currentActive;
    }
  } catch (err) {
    console.warn('[ConfigManager] Firestore config sync skipped (using local/fallback):', err);
    const fallback = getActiveConfig();
    applyThemeToDOM(fallback.theme);
    return fallback;
  }
};

/**
 * Reset config to original defaults (including restoring default theme)
 */
export const resetActiveConfig = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(getConfigStorageKey());
      localStorage.removeItem(getThemeStorageKey());
    }
    applyThemeToDOM(DEFAULT_THEME_ID);
    const resetMerged = mergeConfig(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CONFIG_UPDATE_EVENT, { detail: resetMerged }));
    }
    return true;
  } catch (err) {
    console.error('[ConfigManager] Failed to reset config:', err);
    return false;
  }
};

/**
 * Generate formatted JS source code for weddingConfig.js
 */
export const generateConfigFileContent = (cfg) => {
  const merged = mergeConfig(cfg);
  const groom = merged.groom || weddingConfig.groom;
  const bride = merged.bride || weddingConfig.bride;
  const wedding = merged.wedding || weddingConfig.wedding;
  const agenda = Array.isArray(merged.agenda) ? merged.agenda : (weddingConfig.agenda || []);
  const shared = merged.shared || {};
  const eventData = merged.eventData || {};
  const agendaByEventType = merged.agendaByEventType || {};
  const venue = merged.venue || weddingConfig.venue;
  const music = merged.music || weddingConfig.music;
  const gallery = merged.gallery || weddingConfig.gallery;
  const dressCode = merged.dressCode || weddingConfig.dressCode;
  const wishlist = merged.wishlist || weddingConfig.wishlist;
  const rsvp = merged.rsvp || weddingConfig.rsvp;
  const sections = merged.sections || weddingConfig.sections;
  const sectionOrder = merged.sectionOrder || DEFAULT_SECTION_ORDER;
  const customSections = merged.customSections || [];
  const sharing = merged.sharing || weddingConfig.sharing;
  const meta = merged.meta || weddingConfig.meta;
  const analytics = merged.analytics || weddingConfig.analytics;
  const theme = isValidThemeId(merged.theme) ? merged.theme : DEFAULT_THEME_ID;

  return `/**
 * ============================================================
 * WEDDING CONFIGURATION — Edit this file to customize your
 * invitation. All wedding-specific data lives here.
 * ============================================================
 */

// ─── 1. COUPLE & FAMILIES (Single Source of Truth) ──────────
const groom = ${JSON.stringify(groom, null, 2)};

const bride = ${JSON.stringify(bride, null, 2)};

export const DEFAULT_SECTION_ORDER = ${JSON.stringify(DEFAULT_SECTION_ORDER, null, 2)};

// ─── 2. MAIN CONFIGURATION OBJECT ────────────────────────────
const weddingConfig = {
  /**
   * ─── LANGUAGE ─────────────────────────────────────────────
   * Default language for the invitation: 'ar' (Arabic) or 'en' (English)
   */
  defaultLanguage: ${JSON.stringify(merged.defaultLanguage || "ar")},

  /**
   * ─── SCHEMA VERSION, THEME & EVENT TYPE ───────────────────
   */
  schemaVersion: ${CONFIG_SCHEMA_VERSION},
  eventType: ${JSON.stringify(merged.eventType || DEFAULT_EVENT_TYPE_ID)},
  theme: ${JSON.stringify(theme)},

  /**
   * ─── SHARED EVENT CONFIGURATION (Schema v2) ───────────────
   */
  shared: ${JSON.stringify(shared, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── EVENT-SPECIFIC DATA (Strictly Isolated Per Event Type)
   */
  eventData: ${JSON.stringify(eventData, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── EVENT-SPECIFIC AGENDA MAP ────────────────────────────
   */
  agendaByEventType: ${JSON.stringify(agendaByEventType, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── COUPLE ──────────────────────────────────────────────
   */
  groom,
  bride,

  // Family Invitation Phrase (Auto-generated from family titles)
  invitationPhraseAr: ${JSON.stringify(merged.invitationPhraseAr)},
  invitationPhraseEn: ${JSON.stringify(merged.invitationPhraseEn)},

  /**
   * ─── WEDDING DATE & TIME ─────────────────────────────────
   */
  wedding: ${JSON.stringify(wedding, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── EVENT AGENDA / ORDER OF EVENTS ───────────────────────
   */
  agenda: ${JSON.stringify(agenda, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── VENUE ───────────────────────────────────────────────
   */
  venue: ${JSON.stringify(venue, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── MUSIC ───────────────────────────────────────────────
   */
  music: ${JSON.stringify(music, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── GALLERY ─────────────────────────────────────────────
   */
  gallery: ${JSON.stringify(gallery, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── DRESS CODE ───────────────────────────────────────────
   */
  dressCode: ${JSON.stringify(dressCode, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── WISHLIST ─────────────────────────────────────────────
   */
  wishlist: ${JSON.stringify(wishlist, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── RSVP ─────────────────────────────────────────────────
   */
  rsvp: ${JSON.stringify(rsvp, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── DYNAMIC SECTION STRUCTURE & CUSTOM SECTIONS ──────────
   */
  sectionOrder: ${JSON.stringify(sectionOrder, null, 4).replace(/\n/g, '\n  ')},
  sections: ${JSON.stringify(sections, null, 4).replace(/\n/g, '\n  ')},
  customSections: ${JSON.stringify(customSections, null, 4).replace(/\n/g, '\n  ')},

  /**
   * ─── SHARING ──────────────────────────────────────────────
   */
  sharing: {
    url: ${JSON.stringify(sharing.url || "https://hamdyKouta1.github.io/invitation/")},
    messageAr: \`🎉 دعوة زفاف \${groom.name} و\${bride.name} — شاركونا فرحتنا! {url}\`,
    messageEn: \`🎉 \${groom.nameEn} & \${bride.nameEn}'s Wedding Invitation — Join us on our special day! {url}\`,
  },

  /**
   * ─── SEO & META ───────────────────────────────────────────
   */
  meta: {
    titleAr: \`دعوة زفاف \${groom.name} و\${bride.name}\`,
    titleEn: \`\${groom.nameEn} & \${bride.nameEn}'s Wedding Invitation\`,
    descriptionAr: ${JSON.stringify(meta.descriptionAr || "يسعدنا دعوتكم لمشاركتنا فرحة زفافنا في بورسعيد")},
    descriptionEn: ${JSON.stringify(meta.descriptionEn || "We joyfully invite you to celebrate our wedding in Port Said")},
    ogImageUrl: ${JSON.stringify(meta.ogImageUrl || "https://hamdyKouta1.github.io/invitation/og-image.jpg")},
    faviconUrl: ${JSON.stringify(meta.faviconUrl || "/favicon.svg")},
  },

  /**
   * ─── ANALYTICS ────────────────────────────────────────────
   */
  analytics: ${JSON.stringify(analytics, null, 4).replace(/\n/g, '\n  ')},
};

export default weddingConfig;
`;
};

/**
 * Triggers a browser download of the updated weddingConfig.js file
 */
export const downloadConfigFile = (config) => {
  const content = generateConfigFileContent(config);
  const blob = new Blob([content], { type: 'text/javascript;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'weddingConfig.js');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// Synchronously initialize theme attribute on load to prevent any FOUC (Flash of Unstyled Content)
if (typeof window !== 'undefined') {
  const initialCfg = getActiveConfig();
  applyThemeToDOM(initialCfg?.theme);
}
