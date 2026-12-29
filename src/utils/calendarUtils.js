/**
 * Calendar Export Utilities (Google Calendar URL + RFC 5545 .ics file download)
 * Works across Android (Google Calendar), iOS Safari (Apple Calendar), and Desktop.
 */

const pad2 = (n) => String(n).padStart(2, '0');

const formatUtcStamp = (dateObj) =>
  `${dateObj.getUTCFullYear()}${pad2(dateObj.getUTCMonth() + 1)}${pad2(dateObj.getUTCDate())}T${pad2(dateObj.getUTCHours())}${pad2(dateObj.getUTCMinutes())}${pad2(dateObj.getUTCSeconds())}Z`;

const escapeIcsText = (str = '') =>
  String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

/**
 * Resolves a valid JS Date for the event start from `dateTime` or `date` + `startTime`.
 */
export const resolveEventStartDate = (config = {}) => {
  const shared = config.shared || {};
  const wedding = config.wedding || {};
  const dateTimeStr = shared.dateTime || wedding.dateTime;
  if (dateTimeStr) {
    const dt = new Date(dateTimeStr);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  const dateStr = shared.date || wedding.date;
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const startTime = shared.startTime || wedding.startTime || '19:00';
    const timePart = /^\d{2}:\d{2}$/.test(startTime.trim()) ? `${startTime.trim()}:00` : '19:00:00';
    const dt = new Date(`${dateStr.trim()}T${timePart}`);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
};

/**
 * Builds a Google Calendar "Add Event" URL (returns null if no valid event date exists).
 */
export const buildGoogleCalendarUrl = ({ title, description, location, startDate, durationHours = 4 }) => {
  if (!startDate || Number.isNaN(startDate.getTime())) return null;
  const endDate = new Date(startDate.getTime() + durationHours * 3600 * 1000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title || 'Event Invitation',
    dates: `${formatUtcStamp(startDate)}/${formatUtcStamp(endDate)}`,
    details: description || '',
    location: location || '',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

/**
 * Builds RFC 5545 .ics calendar content (returns null if no valid event date exists).
 */
export const buildIcsContent = ({ title, description, location, startDate, durationHours = 4, uid = 'event-invitation' }) => {
  if (!startDate || Number.isNaN(startDate.getTime())) return null;
  const endDate = new Date(startDate.getTime() + durationHours * 3600 * 1000);
  const nowStamp = formatUtcStamp(new Date());
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Digital Invitation Platform//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}@invitation`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatUtcStamp(startDate)}`,
    `DTEND:${formatUtcStamp(endDate)}`,
    `SUMMARY:${escapeIcsText(title || 'Event Invitation')}`,
    location ? `LOCATION:${escapeIcsText(location)}` : null,
    description ? `DESCRIPTION:${escapeIcsText(description)}` : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
};

/**
 * Triggers a browser download of the .ics file (opens natively in Apple Calendar / Outlook).
 */
export const downloadIcsFile = (options, filename = 'event-invitation.ics') => {
  const ics = buildIcsContent(options);
  if (!ics || typeof document === 'undefined') return false;
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
};
