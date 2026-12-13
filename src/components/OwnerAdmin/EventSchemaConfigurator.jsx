import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Calendar,
  Clock,
  Shirt,
  ChevronDown,
  Check,
  Plus,
  Trash2,
  Save,
  Eye,
  AlertTriangle,
  Users,
  RotateCcw,
} from 'lucide-react';
import { EVENT_TYPES, DEFAULT_EVENT_TYPE_ID, getEventTypeById } from '../../config/eventTypesConfig';
import {
  getEventSchema,
  createDefaultEventData,
  validateEventConfig,
} from '../../config/eventSchemas';
import {
  WEDDING_LADIES_BROWN_SHADES,
  getDressCodePresetForEventType,
  resolveDressCodeForEvent,
} from '../../config/dressCodeConfig';
import {
  applyEventStartTimeToWedding,
  resolveEventStartTime,
  resolveAgendaWithStartTime,
} from '../../utils/agendaUtils';
import {
  resolvePublicInvitationModel,
  isEmptyValue,
} from '../../utils/fallbackResolver';
import { clone } from '../../utils/configManager';

const getNestedValue = (obj, dotPath) => {
  if (!obj || typeof obj !== 'object') return '';
  return dotPath.split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
};

const setNestedValue = (obj, dotPath, value) => {
  const parts = dotPath.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') {
      cur[parts[i]] = {};
    }
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
};

const EventSchemaConfigurator = ({
  configData,
  setConfigData,
  savingConfig,
  onSaveConfig,
  showToast,
}) => {
  const [previewLang, setPreviewLang] = useState('en');
  const [shadeDropdownOpen, setShadeDropdownOpen] = useState(false);
  const shadeDropdownRef = useRef(null);

  const activeEventType = configData.eventType || DEFAULT_EVENT_TYPE_ID;
  const activeEventMeta = getEventTypeById(activeEventType);
  const schema = getEventSchema(activeEventType);
  const dcPreset = getDressCodePresetForEventType(activeEventType);

  const shared = configData.shared || {};
  const sharedVenue = shared.venue || configData.venue || {};
  const sharedRsvp = shared.rsvp || configData.rsvp || {};
  const activeEventData = configData.eventData?.[activeEventType] || createDefaultEventData(activeEventType);

  const resolvedStartTime = resolveEventStartTime(shared.startTime ? shared : configData.wedding);
  const agendaBucket = configData.agendaByEventType?.[activeEventType] || {
    enabled: schema.agendaPolicy.defaultEnabled,
    items: schema.agendaPolicy.defaultTemplates,
  };
  const resolvedAgendaItems = resolveAgendaWithStartTime(
    agendaBucket.items && agendaBucket.items.length > 0 ? agendaBucket.items : schema.agendaPolicy.defaultTemplates,
    shared.startTime ? shared : configData.wedding
  );

  const activeDcEntry = configData.dressCode?.byEventType?.[activeEventType] || {};
  const resolvedDc = resolveDressCodeForEvent(configData, activeEventType);
  const validation = validateEventConfig(configData);
  const resolvedPreview = resolvePublicInvitationModel(configData, previewLang);

  useEffect(() => {
    if (!shadeDropdownOpen) return;
    const handleOutside = (e) => {
      if (shadeDropdownRef.current && !shadeDropdownRef.current.contains(e.target)) {
        setShadeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [shadeDropdownOpen]);

  // ─── Event Type Switch (Isolated — never carries Wedding fields into another type) ───
  const handleSwitchEventType = (nextType) => {
    setShadeDropdownOpen(false);
    setConfigData((prev) => {
      const next = clone(prev) || {};
      next.eventType = nextType;
      if (!next.eventData) next.eventData = {};
      if (!next.eventData[nextType]) {
        next.eventData[nextType] = createDefaultEventData(nextType);
      }
      if (!next.agendaByEventType) next.agendaByEventType = {};
      if (!next.agendaByEventType[nextType]) {
        const nextSchema = getEventSchema(nextType);
        next.agendaByEventType[nextType] = {
          enabled: Boolean(nextSchema.agendaPolicy.defaultEnabled),
          items: resolveAgendaWithStartTime(
            nextSchema.agendaPolicy.defaultTemplates,
            next.shared || next.wedding || {}
          ),
        };
      }
      return next;
    });
  };

  // ─── Shared Field Updates ───
  const updateSharedField = (field, value) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      if (!next.shared) next.shared = {};
      next.shared[field] = value;

      // Mirror date/timing cleanly to legacy wedding object for backward compatibility
      if (!next.wedding) next.wedding = {};
      if (field === 'date') {
        next.wedding.date = value;
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          const st = resolveEventStartTime(next.shared.startTime ? next.shared : next.wedding);
          const nextIso =
            typeof next.shared.dateTime === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(next.shared.dateTime)
              ? next.shared.dateTime.replace(/^\d{4}-\d{2}-\d{2}/, value)
              : `${value}T${st.startTime}:00+02:00`;
          next.shared.dateTime = nextIso;
          next.wedding.dateTime = nextIso;
        }
      } else if (field === 'dateDisplayAr') {
        next.wedding.dateDisplay = value;
      } else if (field === 'dateDisplayEn') {
        next.wedding.dateDisplayEn = value;
      } else if (field === 'dayAr') {
        next.wedding.dayAr = value;
      } else if (field === 'dayEn') {
        next.wedding.dayEn = value;
      } else if (field === 'dateTime') {
        next.wedding.dateTime = value;
        const match = String(value).match(/T(\d{2}:\d{2})/);
        if (match) {
          const synced = applyEventStartTimeToWedding(next.wedding, match[1]);
          next.wedding = synced;
          next.shared.startTime = synced.startTime;
          next.shared.timeAr = synced.time;
          next.shared.timeEn = synced.timeEn;
          if (next.agendaByEventType?.[activeEventType]?.items) {
            next.agendaByEventType[activeEventType].items = resolveAgendaWithStartTime(
              next.agendaByEventType[activeEventType].items,
              synced
            );
          }
          next.agenda = resolveAgendaWithStartTime(next.agenda, synced);
        }
      }
      return next;
    });
  };

  const handleStartTimeChange = (hhmmValue) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      const nextTiming = applyEventStartTimeToWedding(
        { ...(next.wedding || {}), ...(next.shared || {}) },
        hhmmValue
      );
      next.wedding = { ...(next.wedding || {}), ...nextTiming };
      if (!next.shared) next.shared = {};
      next.shared.startTime = nextTiming.startTime;
      next.shared.timeEn = nextTiming.timeEn;
      next.shared.timeAr = nextTiming.time;
      next.shared.dateTime = nextTiming.dateTime;

      if (!next.agendaByEventType) next.agendaByEventType = {};
      const curBucket = next.agendaByEventType[activeEventType] || {
        enabled: schema.agendaPolicy.defaultEnabled,
        items: schema.agendaPolicy.defaultTemplates,
      };
      const updatedItems = resolveAgendaWithStartTime(
        curBucket.items && curBucket.items.length > 0 ? curBucket.items : schema.agendaPolicy.defaultTemplates,
        nextTiming
      );
      next.agendaByEventType[activeEventType] = {
        ...curBucket,
        items: updatedItems,
      };
      next.agenda = curBucket.enabled ? updatedItems : [];
      return next;
    });
  };

  const updateSharedVenue = (field, value) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      if (!next.shared) next.shared = {};
      if (!next.shared.venue) next.shared.venue = {};
      next.shared.venue[field] = value;
      if (!next.venue) next.venue = {};
      next.venue[field] = value;
      return next;
    });
  };

  const updateSharedRsvp = (field, value) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      if (!next.shared) next.shared = {};
      if (!next.shared.rsvp) next.shared.rsvp = {};
      next.shared.rsvp[field] = value;
      if (!next.rsvp) next.rsvp = {};
      next.rsvp[field] = value;
      return next;
    });
  };

  // ─── Event-Specific Field Updates (Isolated inside eventData[activeEventType]) ───
  const updateEventSpecificField = (dotKey, value) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      if (!next.eventData) next.eventData = {};
      if (!next.eventData[activeEventType]) {
        next.eventData[activeEventType] = createDefaultEventData(activeEventType);
      }
      setNestedValue(next.eventData[activeEventType], dotKey, value);

      // Keep top-level wedding mirrors in sync ONLY when editing Wedding
      if (activeEventType === 'wedding') {
        if (dotKey.startsWith('groom.')) {
          if (!next.groom) next.groom = {};
          next.groom[dotKey.replace('groom.', '')] = value;
        } else if (dotKey.startsWith('bride.')) {
          if (!next.bride) next.bride = {};
          next.bride[dotKey.replace('bride.', '')] = value;
        }
      }
      return next;
    });
  };

  // ─── Speakers CRUD (Corporate & Conference only) ───
  const handleAddSpeaker = () => {
    const current = Array.isArray(activeEventData.speakers) ? [...activeEventData.speakers] : [];
    current.push({
      id: `sp-${Date.now()}`,
      nameAr: '',
      nameEn: '',
      roleAr: '',
      roleEn: '',
      company: '',
      topic: '',
    });
    updateEventSpecificField('speakers', current);
  };

  const handleUpdateSpeaker = (idx, field, value) => {
    const current = Array.isArray(activeEventData.speakers) ? clone(activeEventData.speakers) : [];
    if (!current[idx]) return;
    current[idx][field] = value;
    updateEventSpecificField('speakers', current);
  };

  const handleDeleteSpeaker = (idx) => {
    const current = Array.isArray(activeEventData.speakers) ? clone(activeEventData.speakers) : [];
    current.splice(idx, 1);
    updateEventSpecificField('speakers', current);
  };

  // ─── Event-Specific Agenda CRUD ───
  const updateAgendaBucket = (updater) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      if (!next.agendaByEventType) next.agendaByEventType = {};
      const timing = next.shared?.startTime ? next.shared : (next.wedding || {});
      const curBucket = next.agendaByEventType[activeEventType] || {
        enabled: schema.agendaPolicy.defaultEnabled,
        items: resolveAgendaWithStartTime(schema.agendaPolicy.defaultTemplates, timing),
      };
      const updatedBucket = updater(clone(curBucket), timing);
      updatedBucket.items = resolveAgendaWithStartTime(updatedBucket.items || [], timing);
      next.agendaByEventType[activeEventType] = updatedBucket;
      next.agenda = updatedBucket.enabled ? updatedBucket.items : [];
      return next;
    });
  };

  const handleToggleAgenda = (enabled) => {
    updateAgendaBucket((bucket) => ({ ...bucket, enabled }));
  };

  const handleAgendaFieldChange = (idx, field, value) => {
    updateAgendaBucket((bucket) => {
      if (!bucket.items[idx]) return bucket;
      bucket.items[idx][field] = value;
      return bucket;
    });
  };

  const handleAgendaTimeChange = (idx, hhmm) => {
    if (idx === 0) {
      handleStartTimeChange(hhmm);
      return;
    }
    updateAgendaBucket((bucket) => {
      if (!bucket.items[idx]) return bucket;
      bucket.items[idx] = {
        ...bucket.items[idx],
        time24: hhmm,
        timeEn: '',
        timeAr: '',
        customTime: true,
      };
      return bucket;
    });
  };

  const handleAddAgendaItem = () => {
    updateAgendaBucket((bucket) => {
      const lastOffset =
        bucket.items.length > 0 && typeof bucket.items[bucket.items.length - 1].offsetMinutes === 'number'
          ? bucket.items[bucket.items.length - 1].offsetMinutes
          : 0;
      bucket.items.push({
        id: `ag-${Date.now()}`,
        offsetMinutes: lastOffset + 60,
        titleAr: 'فقرة جديدة',
        titleEn: 'New Moment',
        descriptionAr: '',
        descriptionEn: '',
      });
      return bucket;
    });
  };

  const handleDeleteAgendaItem = (idx) => {
    updateAgendaBucket((bucket) => {
      if (bucket.items.length <= 1) {
        showToast('تتطلب الأجندة فقرة واحدة على الأقل مرتبطة بوقت البدء', 'error');
        return bucket;
      }
      bucket.items.splice(idx, 1);
      return bucket;
    });
  };

  const handleResetAgenda = () => {
    updateAgendaBucket((bucket, timing) => ({
      ...bucket,
      items: resolveAgendaWithStartTime(schema.agendaPolicy.defaultTemplates, timing),
    }));
    showToast(`تمت استعادة الأجندة الافتراضية لـ ${activeEventMeta.nameAr.split(' (')[0]}`);
  };

  // ─── Event-Specific Dress Code Update (Strictly Active Event Type Only) ───
  const updateEventDressCode = (field, value) => {
    setConfigData((prev) => {
      const next = clone(prev) || {};
      if (!next.dressCode) next.dressCode = { enabled: true };
      if (!next.dressCode.byEventType) next.dressCode.byEventType = {};
      next.dressCode.byEventType[activeEventType] = {
        ...(next.dressCode.byEventType[activeEventType] || {}),
        [field]: value,
      };
      if (field === 'enabled' && value === true && next.dressCode.enabled === false) {
        next.dressCode.enabled = true;
      }
      return next;
    });
  };

  const renderCustomOrDefaultBadge = (val, fallbackPreview, hideIfEmpty = false) => {
    const empty = isEmptyValue(val);
    if (!empty) {
      return (
        <span className="admin-field-status admin-field-status--custom">
          قيمة مخصصة (Custom)
        </span>
      );
    }
    if (hideIfEmpty) {
      return (
        <span className="admin-field-status admin-field-status--hidden">
          اختياري — يُخفى تلقائياً عند تركه فارغاً (Hidden if empty)
        </span>
      );
    }
    return (
      <span className="admin-field-status admin-field-status--default">
        الافتراضي المعروض للضيوف: <strong>{fallbackPreview}</strong>
      </span>
    );
  };

  return (
    <>
      {/* ─── 1. EVENT TYPE ENGINE HEADER & VALIDATION ─────────────────────────── */}
      <div className="admin-card">
        <div className="admin-section-header" style={{ marginBottom: '0.85rem' }}>
          <h3 className="admin-card-title" style={{ margin: 0 }}>
            <Sparkles size={20} />
            محرك أنواع المناسبات المستقل (Event-Type Schema Engine — {EVENT_TYPES.length} أنواع)
          </h3>
          <span className="admin-badge-gold">
            Schema v2 · {activeEventMeta.mode.toUpperCase()}
          </span>
        </div>

        <div className="admin-form-grid-2">
          <div className="admin-form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="admin-label">نوع المناسبة النشطة (تتغير الحقول والأجندة والدريس كود تلقائياً حسب النوع)</label>
            <select
              className="admin-input admin-select"
              value={activeEventType}
              onChange={(e) => handleSwitchEventType(e.target.value)}
            >
              {EVENT_TYPES.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nameAr} — {et.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!validation.valid && (
          <div className="admin-alert admin-alert--error" style={{ marginTop: '0.75rem' }}>
            <AlertTriangle size={16} style={{ display: 'inline', marginInlineEnd: 6 }} />
            {validation.errors.join(' | ')}
          </div>
        )}
      </div>

      {/* ─── 2. SHARED EVENT FIELDS (Cross-Event Logistics) ───────────────────── */}
      <div className="admin-card">
        <div className="admin-section-header" style={{ marginBottom: '0.85rem' }}>
          <h3 className="admin-card-title" style={{ margin: 0 }}>
            <Calendar size={20} />
            البيانات المشتركة للمناسبة (Shared Event Details — Date, Time, Venue &amp; RSVP)
          </h3>
          <span className="admin-badge-gold">SharedEventConfig</span>
        </div>

        <div className="admin-form-grid-2">
          <div className="admin-form-group">
            <label className="admin-label">عنوان المناسبة المخصص (بالعربي — اختياري)</label>
            <input
              type="text"
              className="admin-input"
              placeholder={schema.defaultTexts.ar.heroTitle}
              value={shared.titleAr || ''}
              onChange={(e) => updateSharedField('titleAr', e.target.value)}
            />
            {renderCustomOrDefaultBadge(shared.titleAr, schema.defaultTexts.ar.heroTitle)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">Custom Event Title (English — optional)</label>
            <input
              type="text"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              placeholder={schema.defaultTexts.en.heroTitle}
              value={shared.titleEn || ''}
              onChange={(e) => updateSharedField('titleEn', e.target.value)}
            />
            {renderCustomOrDefaultBadge(shared.titleEn, schema.defaultTexts.en.heroTitle)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">وصف الدعوة المخصص (بالعربي — اختياري)</label>
            <input
              type="text"
              className="admin-input"
              placeholder={schema.defaultTexts.ar.heroDescription}
              value={shared.descriptionAr || ''}
              onChange={(e) => updateSharedField('descriptionAr', e.target.value)}
            />
            {renderCustomOrDefaultBadge(shared.descriptionAr, schema.defaultTexts.ar.heroDescription)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">Custom Invitation Description (English — optional)</label>
            <input
              type="text"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              placeholder={schema.defaultTexts.en.heroDescription}
              value={shared.descriptionEn || ''}
              onChange={(e) => updateSharedField('descriptionEn', e.target.value)}
            />
            {renderCustomOrDefaultBadge(shared.descriptionEn, schema.defaultTexts.en.heroDescription)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">التاريخ (YYYY-MM-DD)</label>
            <input
              type="date"
              className="admin-input"
              value={shared.date || configData.wedding?.date || ''}
              onChange={(e) => updateSharedField('date', e.target.value)}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">
              <Clock size={14} style={{ display: 'inline', marginInlineEnd: 6 }} />
              وقت بدء المناسبة (Event Start Time — يضبط الفقرة الأولى تلقائياً)
            </label>
            <input
              type="time"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={resolvedStartTime.startTime}
              onChange={(e) => handleStartTimeChange(e.target.value)}
            />
            <span className="admin-field-hint">
              العرض المباشر: <strong>{resolvedStartTime.timeEn}</strong> — <strong>{resolvedStartTime.timeAr}</strong>
            </span>
          </div>

          <div className="admin-form-group">
            <label className="admin-label">وقت الانتهاء (End Time — اختياري)</label>
            <input
              type="time"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={shared.endTime || ''}
              onChange={(e) => updateSharedField('endTime', e.target.value)}
            />
            {renderCustomOrDefaultBadge(shared.endTime, '', true)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">الموعد النهائي لتأكيد الحضور (RSVP Deadline — اختياري)</label>
            <input
              type="text"
              className="admin-input"
              placeholder="e.g. October 15, 2026 / ١٥ أكتوبر ٢٠٢٦"
              value={sharedRsvp.deadline || ''}
              onChange={(e) => updateSharedRsvp('deadline', e.target.value)}
            />
            {renderCustomOrDefaultBadge(sharedRsvp.deadline, '', true)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">الحد الأقصى للمرافقين (RSVP Max Guests)</label>
            <input
              type="number"
              min={0}
              max={50}
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={sharedRsvp.maxGuests ?? schema.rsvpPolicy.defaultMaxGuests}
              onChange={(e) => updateSharedRsvp('maxGuests', Number(e.target.value))}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">عرض التاريخ (بالعربي — اختياري)</label>
            <input
              type="text"
              className="admin-input"
              value={shared.dateDisplayAr || ''}
              onChange={(e) => updateSharedField('dateDisplayAr', e.target.value)}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">Display Date (English — optional)</label>
            <input
              type="text"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={shared.dateDisplayEn || ''}
              onChange={(e) => updateSharedField('dateDisplayEn', e.target.value)}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">اسم المكان / القاعة (بالعربي)</label>
            <input
              type="text"
              className="admin-input"
              placeholder={schema.defaultTexts.ar.venueNameFallback}
              value={sharedVenue.nameAr || ''}
              onChange={(e) => updateSharedVenue('nameAr', e.target.value)}
            />
            {renderCustomOrDefaultBadge(sharedVenue.nameAr, schema.defaultTexts.ar.venueNameFallback)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">Venue Name (English)</label>
            <input
              type="text"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              placeholder={schema.defaultTexts.en.venueNameFallback}
              value={sharedVenue.nameEn || ''}
              onChange={(e) => updateSharedVenue('nameEn', e.target.value)}
            />
            {renderCustomOrDefaultBadge(sharedVenue.nameEn, schema.defaultTexts.en.venueNameFallback)}
          </div>

          <div className="admin-form-group">
            <label className="admin-label">العنوان (بالعربي — اختياري)</label>
            <input
              type="text"
              className="admin-input"
              value={sharedVenue.addressAr || ''}
              onChange={(e) => updateSharedVenue('addressAr', e.target.value)}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">Venue Address (English — optional)</label>
            <input
              type="text"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={sharedVenue.addressEn || ''}
              onChange={(e) => updateSharedVenue('addressEn', e.target.value)}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">المدينة / الدولة (بالعربي — اختياري)</label>
            <input
              type="text"
              className="admin-input"
              value={sharedVenue.cityAr || ''}
              onChange={(e) => updateSharedVenue('cityAr', e.target.value)}
            />
          </div>

          <div className="admin-form-group">
            <label className="admin-label">City / Country (English — optional)</label>
            <input
              type="text"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={sharedVenue.cityEn || ''}
              onChange={(e) => updateSharedVenue('cityEn', e.target.value)}
            />
          </div>

          <div className="admin-form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="admin-label">رابط خرائط جوجل (Google Maps URL — يُخفى زر الخريطة تلقائياً إن كان فارغاً)</label>
            <input
              type="url"
              className="admin-input"
              style={{ direction: 'ltr', textAlign: 'left' }}
              value={sharedVenue.mapsUrl || ''}
              onChange={(e) => updateSharedVenue('mapsUrl', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ─── 3. EVENT-SPECIFIC FIELDS (Strictly Isolated Per Event Type!) ─────── */}
      <div className="admin-card">
        <div className="admin-section-header" style={{ marginBottom: '0.85rem' }}>
          <h3 className="admin-card-title" style={{ margin: 0 }}>
            <Users size={20} />
            حقول مخصصة لـ: {activeEventMeta.nameAr} ({activeEventMeta.nameEn})
          </h3>
          <span className="admin-badge-gold">eventData.{activeEventType}</span>
        </div>

        <div className="admin-form-grid-2">
          {schema.fields.map((field) => {
            if (field.type === 'speakers') {
              const speakersList = Array.isArray(activeEventData.speakers) ? activeEventData.speakers : [];
              return (
                <div key={field.key} className="admin-form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="admin-wishlist-header-row" style={{ marginBottom: '0.6rem' }}>
                    <label className="admin-label" style={{ margin: 0 }}>{field.labelAr} ({field.labelEn})</label>
                    <button
                      type="button"
                      onClick={handleAddSpeaker}
                      className="admin-btn admin-btn--primary admin-btn--sm"
                    >
                      <Plus size={14} /> إضافة متحدث
                    </button>
                  </div>
                  {speakersList.length === 0 ? (
                    <span className="admin-field-status admin-field-status--hidden">
                      لا يوجد متحدثون مضافون حالياً — يُخفى قسم المتحدثين تلقائياً حتى إضافة متحدث واحد على الأقل.
                    </span>
                  ) : (
                    <div className="admin-agenda-list">
                      {speakersList.map((sp, spIdx) => (
                        <div key={sp.id || spIdx} className="admin-agenda-row">
                          <div className="admin-agenda-row__top">
                            <strong>متحدث #{spIdx + 1}</strong>
                            <button
                              type="button"
                              onClick={() => handleDeleteSpeaker(spIdx)}
                              className="admin-btn admin-btn--danger-sm"
                            >
                              <Trash2 size={14} /> حذف
                            </button>
                          </div>
                          <div className="admin-form-grid-2">
                            <input
                              type="text"
                              className="admin-input"
                              placeholder="الاسم (بالعربي)"
                              value={sp.nameAr || ''}
                              onChange={(e) => handleUpdateSpeaker(spIdx, 'nameAr', e.target.value)}
                            />
                            <input
                              type="text"
                              className="admin-input"
                              style={{ direction: 'ltr', textAlign: 'left' }}
                              placeholder="Speaker Name (English)"
                              value={sp.nameEn || ''}
                              onChange={(e) => handleUpdateSpeaker(spIdx, 'nameEn', e.target.value)}
                            />
                            <input
                              type="text"
                              className="admin-input"
                              placeholder="المنصب / اللقب (بالعربي)"
                              value={sp.roleAr || ''}
                              onChange={(e) => handleUpdateSpeaker(spIdx, 'roleAr', e.target.value)}
                            />
                            <input
                              type="text"
                              className="admin-input"
                              style={{ direction: 'ltr', textAlign: 'left' }}
                              placeholder="Title / Role (English)"
                              value={sp.roleEn || ''}
                              onChange={(e) => handleUpdateSpeaker(spIdx, 'roleEn', e.target.value)}
                            />
                            <input
                              type="text"
                              className="admin-input"
                              style={{ direction: 'ltr', textAlign: 'left' }}
                              placeholder="Company / Organization"
                              value={sp.company || ''}
                              onChange={(e) => handleUpdateSpeaker(spIdx, 'company', e.target.value)}
                            />
                            <input
                              type="text"
                              className="admin-input"
                              placeholder="عنوان الجلسة / Session Topic"
                              value={sp.topic || ''}
                              onChange={(e) => handleUpdateSpeaker(spIdx, 'topic', e.target.value)}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            if (field.type === 'boolean') {
              const checkedVal = Boolean(getNestedValue(activeEventData, field.key));
              return (
                <div key={field.key} className="admin-form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="admin-toggle-label" style={{ fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={checkedVal}
                      onChange={(e) => updateEventSpecificField(field.key, e.target.checked)}
                    />
                    <span>{field.labelAr} ({field.labelEn})</span>
                  </label>
                </div>
              );
            }

            const rawVal = getNestedValue(activeEventData, field.key) ?? '';
            const isTextarea = field.type === 'textarea';
            return (
              <div
                key={field.key}
                className="admin-form-group"
                style={isTextarea ? { gridColumn: '1 / -1' } : undefined}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <label className="admin-label" style={{ marginBottom: 0 }}>{field.labelAr}</label>
                  {!isEmptyValue(rawVal) && (
                    <button
                      type="button"
                      onClick={() => updateEventSpecificField(field.key, '')}
                      className="admin-clear-link"
                      title="مسح القيمة لاستعادة الافتراضي"
                    >
                      <RotateCcw size={12} /> مسح
                    </button>
                  )}
                </div>
                {isTextarea ? (
                  <textarea
                    rows={2}
                    className="admin-input admin-textarea"
                    style={field.dir === 'ltr' ? { direction: 'ltr', textAlign: 'left' } : undefined}
                    value={rawVal}
                    onChange={(e) => updateEventSpecificField(field.key, e.target.value)}
                  />
                ) : (
                  <input
                    type={field.type === 'url' ? 'url' : 'text'}
                    className="admin-input"
                    style={field.dir === 'ltr' ? { direction: 'ltr', textAlign: 'left' } : undefined}
                    value={rawVal}
                    onChange={(e) => updateEventSpecificField(field.key, e.target.value)}
                  />
                )}
                {renderCustomOrDefaultBadge(
                  rawVal,
                  field.defaultFallbackEn || schema.defaultTexts.en.heroTitle,
                  Boolean(field.hideIfEmpty)
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── 4. EVENT-SPECIFIC AGENDA CONFIGURATION ───────────────────────────── */}
      <div className="admin-card">
        <div className="admin-section-header" style={{ marginBottom: '0.85rem' }}>
          <h3 className="admin-card-title" style={{ margin: 0 }}>
            <Clock size={20} />
            أجندة {activeEventMeta.nameAr.split(' (')[0]} ({schema.agendaPolicy.titleEn})
          </h3>
          <div className="admin-btn-group">
            <label className="admin-toggle-label" style={{ marginInlineEnd: '0.5rem' }}>
              <input
                type="checkbox"
                checked={agendaBucket.enabled === true}
                onChange={(e) => handleToggleAgenda(e.target.checked)}
              />
              <span>إظهار الأجندة في الدعوة</span>
            </label>
            <button type="button" onClick={handleAddAgendaItem} className="admin-btn admin-btn--primary admin-btn--sm">
              <Plus size={15} /> إضافة فقرة
            </button>
            <button type="button" onClick={handleResetAgenda} className="admin-btn admin-btn--outline admin-btn--sm">
              استعادة الافتراضي
            </button>
          </div>
        </div>

        <div className="admin-sync-notice">
          <Clock size={16} />
          <span>
            الفقرة الأولى مرتبطة تلقائياً بوقت بدء المناسبة (
            <strong>{resolvedStartTime.timeEn}</strong> / <strong>{resolvedStartTime.timeAr}</strong>
            ). الأجندة التالية خاصة فقط بـ <strong>{activeEventMeta.nameEn}</strong>.
          </span>
        </div>

        {agendaBucket.enabled ? (
          <div className="admin-agenda-list">
            {resolvedAgendaItems.map((slot, idx) => {
              const isFirst = idx === 0;
              return (
                <div key={slot.id || idx} className={`admin-agenda-row ${isFirst ? 'admin-agenda-row--primary' : ''}`}>
                  <div className="admin-agenda-row__top">
                    <div className="admin-agenda-row__title-group">
                      <strong>#{idx + 1}</strong>
                      <span className="admin-agenda-time-pill">{slot.timeEn} · {slot.timeAr}</span>
                      {isFirst && <span className="admin-badge-gold">يتبع وقت البدء تلقائياً</span>}
                    </div>
                    {!isFirst && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAgendaItem(idx)}
                        className="admin-btn admin-btn--danger-sm"
                      >
                        <Trash2 size={14} /> حذف
                      </button>
                    )}
                  </div>

                  <div className="admin-form-grid-2">
                    <div className="admin-form-group">
                      <label className="admin-label">
                        {isFirst ? 'وقت الفقرة الأولى (يتبع وقت بدء المناسبة)' : 'وقت الفقرة'}
                      </label>
                      <input
                        type="time"
                        className="admin-input"
                        style={{ direction: 'ltr', textAlign: 'left' }}
                        value={slot.time24 || resolvedStartTime.startTime}
                        onChange={(e) => handleAgendaTimeChange(idx, e.target.value)}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label className="admin-label">عنوان الفقرة (بالعربي)</label>
                      <input
                        type="text"
                        className="admin-input"
                        value={slot.titleAr || ''}
                        onChange={(e) => handleAgendaFieldChange(idx, 'titleAr', e.target.value)}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label className="admin-label">Agenda Item Title (English)</label>
                      <input
                        type="text"
                        className="admin-input"
                        style={{ direction: 'ltr', textAlign: 'left' }}
                        value={slot.titleEn || ''}
                        onChange={(e) => handleAgendaFieldChange(idx, 'titleEn', e.target.value)}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label className="admin-label">وصف مختصر (بالعربي — اختياري)</label>
                      <input
                        type="text"
                        className="admin-input"
                        value={slot.descriptionAr || ''}
                        onChange={(e) => handleAgendaFieldChange(idx, 'descriptionAr', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="admin-field-status admin-field-status--hidden">
            قسم الأجندة معطّل حالياً لـ {activeEventMeta.nameEn}. يمكنك تفعيله من الزر أعلاه في أي وقت.
          </p>
        )}
      </div>

      {/* ─── 5. EVENT-SPECIFIC DRESS CODE CONFIGURATION ───────────────────────── */}
      <div className="admin-card">
        <div className="admin-section-header" style={{ marginBottom: '0.85rem' }}>
          <h3 className="admin-card-title" style={{ margin: 0 }}>
            <Shirt size={20} />
            دليل الأناقة لـ {activeEventMeta.nameAr.split(' (')[0]} ({activeEventMeta.nameEn} Dress Code)
          </h3>
          <label className="admin-toggle-label" style={{ fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={resolvedDc.enabled}
              onChange={(e) => updateEventDressCode('enabled', e.target.checked)}
            />
            <span>تفعيل قسم الدريس كود</span>
          </label>
        </div>

        {resolvedDc.enabled ? (
          <>
            {dcPreset.supportsLadiesBrownShade ? (
              <div className="admin-dress-shade-box" ref={shadeDropdownRef}>
                <label className="admin-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                  درجة اللون البني السادة المسموحة للسيدات في الزفاف (Wedding Ladies&apos; Solid Brown Shade)
                </label>

                <div className="admin-color-dropdown">
                  <button
                    type="button"
                    className="admin-color-dropdown__trigger"
                    aria-haspopup="listbox"
                    aria-expanded={shadeDropdownOpen}
                    onClick={() => setShadeDropdownOpen((o) => !o)}
                  >
                    <span className="admin-color-dropdown__selected">
                      <span
                        className="admin-color-swatch-dot"
                        style={{ backgroundColor: resolvedDc.selectedBrownShade?.hex || '#7B543C' }}
                      />
                      <span className="admin-color-dropdown__labels">
                        <strong>
                          {resolvedDc.selectedBrownShade?.nameEn} — {resolvedDc.selectedBrownShade?.nameAr}
                        </strong>
                        <small>
                          {resolvedDc.selectedBrownShade?.descEn} ({resolvedDc.selectedBrownShade?.hex})
                        </small>
                      </span>
                    </span>
                    <ChevronDown size={18} className={`admin-color-dropdown__chevron ${shadeDropdownOpen ? 'is-open' : ''}`} />
                  </button>

                  {shadeDropdownOpen && (
                    <div className="admin-color-dropdown__menu" role="listbox" aria-label="Ladies solid brown shades">
                      {WEDDING_LADIES_BROWN_SHADES.map((shade) => {
                        const isSelected = shade.id === resolvedDc.ladiesBrownShade;
                        return (
                          <button
                            key={shade.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`admin-color-dropdown__option ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => {
                              updateEventDressCode('ladiesBrownShade', shade.id);
                              setShadeDropdownOpen(false);
                            }}
                          >
                            <span className="admin-color-swatch-dot" style={{ backgroundColor: shade.hex }} />
                            <span className="admin-color-dropdown__labels">
                              <strong>{shade.nameEn} — {shade.nameAr}</strong>
                              <small>{shade.descAr} · {shade.hex}</small>
                            </span>
                            {isSelected && <Check size={16} className="admin-color-dropdown__check" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="admin-dress-shade-box">
                <label className="admin-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                  نمط دليل الأناقة الخاص بـ {activeEventMeta.nameEn} (Event-Specific Dress Code Option)
                </label>
                <select
                  className="admin-input admin-select"
                  value={resolvedDc.styleOption || ''}
                  onChange={(e) => updateEventDressCode('styleOption', e.target.value)}
                >
                  {(dcPreset.styleOptions || []).map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.nameEn} — {opt.nameAr}
                    </option>
                  ))}
                </select>
                {resolvedDc.selectedStyleOption && (
                  <div className="admin-shade-live-preview" style={{ marginTop: '0.75rem' }}>
                    <div className="admin-palette-mini-row">
                      {(resolvedDc.selectedStyleOption.previewColors || []).map((hex, i) => (
                        <span
                          key={i}
                          className="admin-color-swatch-dot"
                          style={{ backgroundColor: hex, width: 22, height: 22 }}
                        />
                      ))}
                    </div>
                    <div>
                      <div className="admin-shade-live-preview__title">
                        {resolvedDc.selectedStyleOption.nameEn} — {resolvedDc.selectedStyleOption.nameAr}
                      </div>
                      <div className="admin-shade-live-preview__sub">
                        {resolvedDc.selectedStyleOption.descEn}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="admin-form-grid-2" style={{ marginTop: '1rem' }}>
              <div className="admin-form-group">
                <label className="admin-label">وصف إطلالة الرجال (بالعربي — اختياري)</label>
                <input
                  type="text"
                  className="admin-input"
                  placeholder={dcPreset.defaults.gentlemenDescAr}
                  value={activeDcEntry.gentlemenDescAr || ''}
                  onChange={(e) => updateEventDressCode('gentlemenDescAr', e.target.value)}
                />
              </div>
              <div className="admin-form-group">
                <label className="admin-label">Gentlemen Description (English — optional)</label>
                <input
                  type="text"
                  className="admin-input"
                  style={{ direction: 'ltr', textAlign: 'left' }}
                  placeholder={dcPreset.defaults.gentlemenDescEn}
                  value={activeDcEntry.gentlemenDescEn || ''}
                  onChange={(e) => updateEventDressCode('gentlemenDescEn', e.target.value)}
                />
              </div>
              <div className="admin-form-group">
                <label className="admin-label">وصف إطلالة السيدات (بالعربي — اختياري)</label>
                <input
                  type="text"
                  className="admin-input"
                  placeholder={dcPreset.defaults.ladiesDescAr}
                  value={activeDcEntry.ladiesDescAr || ''}
                  onChange={(e) => updateEventDressCode('ladiesDescAr', e.target.value)}
                />
              </div>
              <div className="admin-form-group">
                <label className="admin-label">Ladies Description (English — optional)</label>
                <input
                  type="text"
                  className="admin-input"
                  style={{ direction: 'ltr', textAlign: 'left' }}
                  placeholder={dcPreset.defaults.ladiesDescEn}
                  value={activeDcEntry.ladiesDescEn || ''}
                  onChange={(e) => updateEventDressCode('ladiesDescEn', e.target.value)}
                />
              </div>
            </div>
          </>
        ) : (
          <p className="admin-field-status admin-field-status--hidden">
            قسم الدريس كود مخفي حالياً لـ {activeEventMeta.nameEn}. لن يظهر للضيوف حتى تقوم بتفعيله.
          </p>
        )}
      </div>

      {/* ─── 6. LIVE RESOLVED PUBLIC INVITATION PREVIEW ───────────────────────── */}
      <div className="admin-card" style={{ borderColor: 'rgba(212, 175, 55, 0.5)' }}>
        <div className="admin-section-header" style={{ marginBottom: '0.85rem' }}>
          <h3 className="admin-card-title" style={{ margin: 0 }}>
            <Eye size={20} />
            معاينة مباشرة للمحتوى النهائي الذي يراه الضيوف (Resolved Public Preview)
          </h3>
          <div className="admin-btn-group">
            <button
              type="button"
              className={`admin-btn admin-btn--sm ${previewLang === 'en' ? 'admin-btn--primary' : 'admin-btn--outline'}`}
              onClick={() => setPreviewLang('en')}
            >
              English
            </button>
            <button
              type="button"
              className={`admin-btn admin-btn--sm ${previewLang === 'ar' ? 'admin-btn--primary' : 'admin-btn--outline'}`}
              onClick={() => setPreviewLang('ar')}
            >
              العربية
            </button>
          </div>
        </div>

        <div
          className="admin-resolved-preview"
          dir={previewLang === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="admin-resolved-preview__row">
            <span className="admin-resolved-preview__tag">Hero</span>
            <div>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>{resolvedPreview.hero.eyebrow}</div>
              <strong style={{ fontSize: '1.1rem', color: '#f3d98b' }}>{resolvedPreview.displayName}</strong>
              {resolvedPreview.hero.milestoneBadge && (
                <div style={{ fontSize: '0.82rem', color: '#d4af37' }}>{resolvedPreview.hero.milestoneBadge}</div>
              )}
              <div style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>{resolvedPreview.hero.description}</div>
            </div>
          </div>

          <div className="admin-resolved-preview__row">
            <span className="admin-resolved-preview__tag">Date &amp; Agenda</span>
            <div>
              <div>
                <strong>{resolvedPreview.details.dateDisplay}</strong> ·{' '}
                <strong>
                  {resolvedPreview.details.startTimeDisplay}
                  {resolvedPreview.details.endTimeDisplay ? ` – ${resolvedPreview.details.endTimeDisplay}` : ''}
                </strong>
              </div>
              {resolvedPreview.details.agendaEnabled ? (
                <div style={{ fontSize: '0.82rem', marginTop: '0.25rem', opacity: 0.9 }}>
                  {resolvedPreview.details.agendaItems.map((it) => `${it.timeDisplay}: ${it.title}`).join('  •  ')}
                </div>
              ) : (
                <div style={{ fontSize: '0.8rem', opacity: 0.65 }}>Agenda hidden for this event</div>
              )}
            </div>
          </div>

          <div className="admin-resolved-preview__row">
            <span className="admin-resolved-preview__tag">Venue</span>
            <div>
              <strong>{resolvedPreview.venue.name}</strong>
              {resolvedPreview.venue.address && <span> — {resolvedPreview.venue.address}</span>}
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>
                {resolvedPreview.venue.showMap ? 'Google Map & Directions active' : 'Map hidden (waiting for venue details)'}
              </div>
            </div>
          </div>

          <div className="admin-resolved-preview__row">
            <span className="admin-resolved-preview__tag">Dress Code</span>
            <div>
              {resolvedPreview.dressCode.enabled ? (
                resolvedPreview.dressCode.selectedBrownShade ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span
                      className="admin-color-swatch-dot"
                      style={{
                        width: 18,
                        height: 18,
                        backgroundColor: resolvedPreview.dressCode.selectedBrownShade.hex,
                      }}
                    />
                    <strong>
                      {previewLang === 'ar'
                        ? resolvedPreview.dressCode.selectedBrownShade.nameAr
                        : resolvedPreview.dressCode.selectedBrownShade.nameEn}
                    </strong>
                    <span>(Solid Brown)</span>
                  </span>
                ) : (
                  <strong>
                    {previewLang === 'ar'
                      ? resolvedPreview.dressCode.selectedStyleOption?.nameAr
                      : resolvedPreview.dressCode.selectedStyleOption?.nameEn}
                  </strong>
                )
              ) : (
                <span style={{ opacity: 0.65 }}>Hidden (disabled for this event type)</span>
              )}
            </div>
          </div>

          <div className="admin-resolved-preview__row">
            <span className="admin-resolved-preview__tag">RSVP</span>
            <div>
              <strong>{resolvedPreview.rsvp.title}</strong>
              {resolvedPreview.rsvp.deadline && (
                <span> · Deadline: {resolvedPreview.rsvp.deadline}</span>
              )}
              {resolvedPreview.rsvp.extraFields.length > 0 && (
                <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>
                  Event fields: {resolvedPreview.rsvp.extraFields.map((f) => (previewLang === 'ar' ? f.labelAr : f.labelEn)).join(', ')}
                </div>
              )}
            </div>
          </div>

          {resolvedPreview.hiddenSections.length > 0 && (
            <div style={{ fontSize: '0.78rem', opacity: 0.75, paddingTop: '0.4rem' }}>
              Auto-hidden empty/disabled sections: <code>{resolvedPreview.hiddenSections.join(', ')}</code>
            </div>
          )}
        </div>

        <div className="admin-form-actions" style={{ marginTop: '1rem' }}>
          <button
            type="button"
            onClick={onSaveConfig}
            disabled={savingConfig || !validation.valid}
            className="admin-btn admin-btn--primary"
          >
            <Save size={18} />
            <span>{savingConfig ? 'جارٍ الحفظ في Firestore...' : 'حفظ جميع التغييرات مباشرة في Firestore'}</span>
          </button>
        </div>
      </div>
    </>
  );
};

export default EventSchemaConfigurator;
