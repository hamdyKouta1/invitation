/**
 * ============================================================================
 * DYNAMIC AGENDA & EVENT START TIME UTILITIES
 * ============================================================================
 * Guarantees that:
 *  - The event start time is stored canonically in `wedding.startTime` ("HH:MM"),
 *    synchronized with `wedding.timeEn`, `wedding.time`, and `wedding.dateTime`.
 *  - The first agenda item ALWAYS derives its start time dynamically from the
 *    configured event start time (never hardcoded).
 *  - Subsequent agenda items preserve their existing structure and explicit times
 *    unless shifting is required to maintain chronological sequencing.
 * ============================================================================
 */

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export const toArabicDigits = (value) =>
  String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);

export const fromArabicDigits = (value) =>
  String(value).replace(/[٠-٩]/g, (d) => {
    const idx = ARABIC_DIGITS.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });

/**
 * Parses a wide range of time representations into { hours24, minutes, totalMinutes }:
 *  - 24-hour "HH:MM" (e.g. "20:00", "08:30")
 *  - 12-hour English (e.g. "8:00 PM", "12:30 am")
 *  - 12-hour Arabic (e.g. "٨:٠٠ مساءً", "٥:٣٠ م", "١٢:٠٠ صباحاً")
 *  - ISO datetime string (e.g. "2026-09-11T20:00:00+02:00")
 */
export const parseTimeToMinutes = (input) => {
  if (typeof input === 'number' && Number.isFinite(input)) {
    const wrapped = ((Math.round(input) % 1440) + 1440) % 1440;
    return {
      hours24: Math.floor(wrapped / 60),
      minutes: wrapped % 60,
      totalMinutes: wrapped,
    };
  }

  if (!input || typeof input !== 'string') return null;
  const normalized = fromArabicDigits(input).trim();
  if (!normalized) return null;

  // 1. ISO datetime: YYYY-MM-DDTHH:MM...
  const isoMatch = normalized.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) {
    const hours24 = parseInt(isoMatch[1], 10);
    const minutes = parseInt(isoMatch[2], 10);
    if (hours24 >= 0 && hours24 <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours24, minutes, totalMinutes: hours24 * 60 + minutes };
    }
  }

  // 2. 12-hour English: e.g. "8:00 PM", "05:30 am"
  const en12Match = normalized.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (en12Match) {
    let hours = parseInt(en12Match[1], 10);
    const minutes = parseInt(en12Match[2], 10);
    const period = en12Match[3].toLowerCase();
    if (hours >= 1 && hours <= 12 && minutes >= 0 && minutes <= 59) {
      if (period === 'pm' && hours !== 12) hours += 12;
      if (period === 'am' && hours === 12) hours = 0;
      return { hours24: hours, minutes, totalMinutes: hours * 60 + minutes };
    }
  }

  // 3. 12-hour Arabic: e.g. "٨:٠٠ مساءً", "٥:٠٠ م", "١٢:٠٠ صباحاً", "١:٠٠ ص"
  const ar12Match = normalized.match(/^(\d{1,2}):(\d{2})\s*(صباحاً|صباحا|ص|مساءً|مساءا|مساء|م)$/);
  if (ar12Match) {
    let hours = parseInt(ar12Match[1], 10);
    const minutes = parseInt(ar12Match[2], 10);
    const period = ar12Match[3];
    const isPm = period.startsWith('م');
    if (hours >= 1 && hours <= 12 && minutes >= 0 && minutes <= 59) {
      if (isPm && hours !== 12) hours += 12;
      if (!isPm && hours === 12) hours = 0;
      return { hours24: hours, minutes, totalMinutes: hours * 60 + minutes };
    }
  }

  // 4. 24-hour "HH:MM" or "H:MM"
  const h24Match = normalized.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (h24Match) {
    const hours24 = parseInt(h24Match[1], 10);
    const minutes = parseInt(h24Match[2], 10);
    if (hours24 >= 0 && hours24 <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours24, minutes, totalMinutes: hours24 * 60 + minutes };
    }
  }

  return null;
};

export const formatMinutesTo24h = (totalMinutes) => {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

export const formatMinutesTo12hEn = (totalMinutes) => {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
};

export const formatMinutesTo12hAr = (totalMinutes) => {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  const period = hours24 >= 12 ? 'مساءً' : 'صباحاً';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${toArabicDigits(hours12)}:${toArabicDigits(String(minutes).padStart(2, '0'))} ${period}`;
};

/**
 * Resolves the canonical event start time from a wedding config object.
 * Priority: wedding.startTime -> wedding.timeEn -> wedding.dateTime -> wedding.time -> "17:00"
 */
export const resolveEventStartTime = (weddingObj = {}) => {
  const parsed =
    parseTimeToMinutes(weddingObj?.startTime) ||
    parseTimeToMinutes(weddingObj?.timeEn) ||
    parseTimeToMinutes(weddingObj?.dateTime) ||
    parseTimeToMinutes(weddingObj?.time) ||
    { hours24: 17, minutes: 0, totalMinutes: 17 * 60 };

  return {
    startTime: formatMinutesTo24h(parsed.totalMinutes),
    totalMinutes: parsed.totalMinutes,
    timeEn: formatMinutesTo12hEn(parsed.totalMinutes),
    timeAr: formatMinutesTo12hAr(parsed.totalMinutes),
  };
};

/**
 * Updates wedding.startTime, wedding.timeEn, wedding.time, and the time portion
 * of wedding.dateTime together so Hero, Details, Countdown, and Agenda stay synced.
 */
export const applyEventStartTimeToWedding = (weddingObj = {}, rawStartTime) => {
  const base = { ...(weddingObj || {}) };
  const parsed = parseTimeToMinutes(rawStartTime);
  if (!parsed) {
    return normalizeWeddingTiming(base);
  }

  const startTime = formatMinutesTo24h(parsed.totalMinutes);
  const timeEn = formatMinutesTo12hEn(parsed.totalMinutes);
  const timeAr = formatMinutesTo12hAr(parsed.totalMinutes);

  let nextDateTime = base.dateTime || '';
  if (typeof nextDateTime === 'string' && /T\d{2}:\d{2}/.test(nextDateTime)) {
    nextDateTime = nextDateTime.replace(/T\d{2}:\d{2}/, `T${startTime}`);
  } else if (typeof base.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.date.trim())) {
    nextDateTime = `${base.date.trim()}T${startTime}:00+02:00`;
  }

  return {
    ...base,
    startTime,
    timeEn,
    time: timeAr,
    dateTime: nextDateTime,
  };
};

/**
 * Ensures wedding object always carries consistent startTime, timeEn, time, and dateTime.
 */
export const normalizeWeddingTiming = (weddingObj = {}) => {
  const base = { ...(weddingObj || {}) };
  const resolved = resolveEventStartTime(base);

  let nextDateTime = base.dateTime || '';
  if (typeof nextDateTime === 'string' && /T\d{2}:\d{2}/.test(nextDateTime)) {
    nextDateTime = nextDateTime.replace(/T\d{2}:\d{2}/, `T${resolved.startTime}`);
  } else if (typeof base.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.date.trim())) {
    nextDateTime = `${base.date.trim()}T${resolved.startTime}:00+02:00`;
  }

  return {
    ...base,
    startTime: resolved.startTime,
    timeEn: resolved.timeEn,
    time: resolved.timeAr,
    dateTime: nextDateTime,
  };
};

/**
 * Default agenda templates defined purely with relative offsets (no hardcoded start times).
 */
export const DEFAULT_AGENDA_TEMPLATES = [
  {
    id: 'ag-1',
    offsetMinutes: 0,
    titleAr: 'استقبال الضيوف والترحيب',
    titleEn: 'Guest Arrival & Welcome Drinks',
    descriptionAr: 'بداية التجمع واستقبال الأحبة في القاعة',
    descriptionEn: 'Welcome reception and music as guests arrive',
  },
  {
    id: 'ag-2',
    offsetMinutes: 90,
    titleAr: 'دخول العروسين وبدء المراسم',
    titleEn: 'Grand Entrance & Ceremony',
    descriptionAr: 'لحظة الدخول وبداية مراسم الاحتفال الرسمية',
    descriptionEn: 'The grand entrance and official celebration ceremony',
  },
  {
    id: 'ag-3',
    offsetMinutes: 210,
    titleAr: 'مأدبة العشاء وتقطيع الكيك',
    titleEn: 'Dinner Reception & Cake Cutting',
    descriptionAr: 'مشاركة العشاء الاحتفالي واللحظات السعيدة',
    descriptionEn: 'Celebratory dinner, toasts, and cake cutting',
  },
  {
    id: 'ag-4',
    offsetMinutes: 300,
    titleAr: 'سهرة الاحتفال والرقص',
    titleEn: 'Evening Celebration & Dancing',
    descriptionAr: 'أجمل الأوقات الموسيقية والاحتفال حتى الختام',
    descriptionEn: 'Music, joy, and dancing under the lights',
  },
];

/**
 * Converts a clock-of-day minute value to an event-relative offset (0..1439)
 * handling evening events that cross midnight (e.g., 8:00 PM -> 1:00 AM is +300 min).
 */
const toEventTimelineMinutes = (clockMinutes, eventStartMinutes) => {
  // Treat times up to 8 hours after midnight as next-day continuation if event starts in afternoon/evening
  if (clockMinutes < eventStartMinutes && eventStartMinutes >= 12 * 60 && clockMinutes <= 8 * 60) {
    return clockMinutes + 1440;
  }
  return clockMinutes;
};

/**
 * Resolves agenda items dynamically against the configured event start time:
 *  - Item 0 ALWAYS derives its time dynamically from `wedding.startTime`.
 *  - Subsequent items with `offsetMinutes` (and without `customTime`) compute
 *    their times dynamically from `eventStart + offsetMinutes`.
 *  - Subsequent items with explicit custom times keep their exact time as long
 *    as chronological sequencing is preserved; if moving the start time causes
 *    an earlier item to overtake them, they shift cleanly to preserve order.
 */
export const resolveAgendaWithStartTime = (
  agendaItems,
  weddingObj = {},
  { fallbackToDefaults = false } = {}
) => {
  const source =
    Array.isArray(agendaItems) && agendaItems.length > 0
      ? agendaItems
      : fallbackToDefaults
        ? DEFAULT_AGENDA_TEMPLATES
        : [];

  if (source.length === 0) return [];

  const start = resolveEventStartTime(weddingObj);
  let prevTimelineMinutes = start.totalMinutes;

  return source.map((rawItem, idx) => {
    const item = rawItem && typeof rawItem === 'object' ? { ...rawItem } : {};

    // First agenda item ALWAYS dynamically matches the configured event start time
    if (idx === 0) {
      prevTimelineMinutes = start.totalMinutes;
      return {
        ...item,
        id: item.id || 'ag-1',
        offsetMinutes: 0,
        followsEventStartTime: true,
        time24: start.startTime,
        timeEn: start.timeEn,
        timeAr: start.timeAr,
      };
    }

    const hasNumericOffset =
      typeof item.offsetMinutes === 'number' && Number.isFinite(item.offsetMinutes) && item.offsetMinutes >= 0;

    // Check if the item carries an explicit time (e.g. edited by Owner Admin or from legacy config)
    const explicitParsed =
      item.customTime === true || !hasNumericOffset
        ? parseTimeToMinutes(item.time24) ||
          parseTimeToMinutes(item.timeEn) ||
          parseTimeToMinutes(item.timeAr) ||
          parseTimeToMinutes(item.time)
        : null;

    let resolvedTimelineMinutes;

    if (explicitParsed) {
      const candidateTimeline = toEventTimelineMinutes(explicitParsed.totalMinutes, start.totalMinutes);
      if (candidateTimeline >= prevTimelineMinutes) {
        // Explicit time is still chronologically valid — preserve it!
        resolvedTimelineMinutes = candidateTimeline;
      } else {
        // Event start time moved past this item's old hardcoded time — shift cleanly to preserve sequence
        const fallbackStep = hasNumericOffset
          ? Math.max(30, item.offsetMinutes)
          : idx === 1
            ? 90
            : 60;
        resolvedTimelineMinutes = Math.max(
          prevTimelineMinutes + 30,
          start.totalMinutes + fallbackStep
        );
      }
    } else {
      const offset = hasNumericOffset ? item.offsetMinutes : idx * 60;
      resolvedTimelineMinutes = Math.max(prevTimelineMinutes, start.totalMinutes + offset);
    }

    prevTimelineMinutes = resolvedTimelineMinutes;
    const derivedOffset = Math.max(0, resolvedTimelineMinutes - start.totalMinutes);

    return {
      ...item,
      id: item.id || `ag-${idx + 1}`,
      offsetMinutes: hasNumericOffset && !explicitParsed ? item.offsetMinutes : derivedOffset,
      followsEventStartTime: false,
      time24: formatMinutesTo24h(resolvedTimelineMinutes),
      timeEn: formatMinutesTo12hEn(resolvedTimelineMinutes),
      timeAr: formatMinutesTo12hAr(resolvedTimelineMinutes),
    };
  });
};
