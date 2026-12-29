import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  ExternalLink,
  Users,
  Sparkles,
  Utensils,
  Cake,
  Gift,
  Music,
  GraduationCap,
  Award,
  Building2,
  Heart,
  BookOpen,
  Wine,
  Target,
  ClipboardList,
  BadgeCheck,
  DoorOpen,
  Baby,
  Compass,
  Info,
} from 'lucide-react';

const INFO_CARD_ICONS = {
  ceremony: Sparkles,
  reception: Wine,
  host: Users,
  style: Sparkles,
  food: Utensils,
  celebrant: Cake,
  theme: Sparkles,
  gift: Gift,
  type: Sparkles,
  vibe: Music,
  byob: Wine,
  grad: GraduationCap,
  degree: Award,
  inst: Building2,
  doors: DoorOpen,
  parents: Heart,
  baby: Baby,
  books: BookOpen,
  milestone: Award,
  vows: Heart,
  org: Building2,
  purpose: Target,
  instr: ClipboardList,
  badge: BadgeCheck,
  activities: Compass,
  potluck: Utensils,
  note: Info,
};

const EventCardIcon = ({ cardId }) => {
  const IconComp = INFO_CARD_ICONS[cardId] || Sparkles;
  return (
    <span
      className="family-card__icon-badge"
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '40px',
        height: '40px',
        borderRadius: '50%',
        border: '1px solid rgba(201, 169, 110, 0.38)',
        background: 'rgba(201, 169, 110, 0.08)',
        color: 'var(--gold-400, #a6895b)',
        marginBottom: '0.65rem',
      }}
    >
      <IconComp size={18} strokeWidth={1.5} />
    </span>
  );
};
import weddingConfig from '../../config/weddingConfig';
import useWeddingConfig from '../../hooks/useWeddingConfig';
import { resolvePublicInvitationModel } from '../../utils/fallbackResolver';
import SectionWrapper from '../ui/SectionWrapper';
import OrnamentDivider from '../ui/OrnamentDivider';
import { ThemeHeaderCrest } from '../ui/ThemeVisuals';
import './Families.css';

const FamilyCard = ({
  familyTitle,
  titleKey,
  name,
  fatherLabel,
  fatherName,
  motherName,
  delay = 0,
  topOrnament = '✦',
  cardIndex = '01',
  activeTheme = 'default',
}) => {
  const { t } = useTranslation();
  return (
    <motion.div
      className={`family-card family-card--${activeTheme}`}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.8, delay, ease: [0.25, 0.46, 0.45, 0.94] }}
    >
      <div className="family-card__inner">
        <div className="family-card__top-ornament" aria-hidden="true">
          {activeTheme === 'minimalist-modern' ? `HOUSE ${cardIndex}` : topOrnament}
        </div>
        {familyTitle && <p className="family-card__family-title font-serif">{familyTitle}</p>}
        <p className="family-card__title">{t(titleKey)}</p>
        <h3 className="family-card__name font-script">{name}</h3>
        {(fatherName || motherName) && <OrnamentDivider symbol="❧" className="family-card__divider" />}
        {fatherName && (
          <p className="family-card__parents">
            <span className="family-card__parent-label">{fatherLabel}</span>
            <span className="family-card__father-name">{fatherName}</span>
          </p>
        )}
        {motherName && (
          <p className="family-card__parents">
            <span className="family-card__parent-label">{t('families.and')}</span>
            <span className="family-card__mother-name">{motherName}</span>
          </p>
        )}
      </div>
    </motion.div>
  );
};

const Families = () => {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const liveConfig = useWeddingConfig() || weddingConfig;
  const activeTheme = liveConfig?.theme || 'default';
  const model = resolvePublicInvitationModel(liveConfig, i18n.language);

  if (!model.hosts.enabled) return null;

  const {
    title: sectionTitle,
    subtitle: honorPhrase,
    weddingFamilyCards,
    infoCards,
    speakers,
    tracks,
    registrationUrl,
  } = model.hosts;

  const topOrnamentMap = {
    default: '✦',
    'elegant-luxury': '❖',
    'minimalist-modern': '—',
    'romantic-floral': '❀',
    'royal-classic': '⚜',
    'golden-theme': '♡',
  };

  const centerEmblemMap = {
    default: '♡',
    'elegant-luxury': '❖',
    'minimalist-modern': '&',
    'romantic-floral': '❀',
    'royal-classic': '⚜',
    'golden-theme': '♡',
  };

  return (
    <SectionWrapper id="families" alt>
      <div className="section__header">
        <ThemeHeaderCrest sectionIndex="04" />
        <h2 className="section__title font-serif">{sectionTitle}</h2>
        {honorPhrase && (
          <p className="families__honor-phrase font-serif">{honorPhrase}</p>
        )}
        <OrnamentDivider symbol="✦" />
      </div>

      {/* Wedding-Specific Couple Family Cards */}
      {weddingFamilyCards && (
        <div className={`families-grid families-grid--${activeTheme}`}>
          <FamilyCard
            familyTitle={weddingFamilyCards.groom.familyTitle}
            titleKey="families.groomFamily"
            name={weddingFamilyCards.groom.name}
            fatherLabel={t('families.sonOf')}
            fatherName={weddingFamilyCards.groom.father}
            motherName={weddingFamilyCards.groom.mother}
            delay={0}
            topOrnament={topOrnamentMap[activeTheme] || '✦'}
            cardIndex="01"
            activeTheme={activeTheme}
          />

          <div className="families-heart" aria-hidden="true">
            <span className="families-heart__icon">{centerEmblemMap[activeTheme] || '♡'}</span>
          </div>

          <FamilyCard
            familyTitle={weddingFamilyCards.bride.familyTitle}
            titleKey="families.brideFamily"
            name={weddingFamilyCards.bride.name}
            fatherLabel={t('families.daughterOf')}
            fatherName={weddingFamilyCards.bride.father}
            motherName={weddingFamilyCards.bride.mother}
            delay={0.15}
            topOrnament={topOrnamentMap[activeTheme] || '✦'}
            cardIndex="02"
            activeTheme={activeTheme}
          />
        </div>
      )}

      {/* Event-Specific Highlight / Info Cards (Engagement, Birthday, Party, Graduation, Baby Shower, Anniversary, Corporate, Conference, Family Reunion, Custom) */}
      {infoCards.length > 0 && (
        <div
          className="event-highlights-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1.25rem',
            marginTop: weddingFamilyCards ? '1.75rem' : '0.5rem',
          }}
        >
          {infoCards.map((card, idx) => (
            <motion.div
              key={card.id || idx}
              className={`family-card family-card--${activeTheme}`}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: idx * 0.08 }}
            >
              <div className="family-card__inner" style={{ height: '100%' }}>
                <EventCardIcon cardId={card.id} />
                <p className="family-card__title">{card.label}</p>
                <p className="family-card__parents" style={{ marginTop: '0.5rem', lineHeight: 1.65 }}>
                  {card.value}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Conference Tracks */}
      {tracks.length > 0 && (
        <div style={{ marginTop: '1.75rem', textAlign: 'center' }}>
          <h3 className="family-card__family-title font-serif" style={{ marginBottom: '0.75rem' }}>
            {isAr ? 'محاور ومسارات المؤتمر' : 'Conference Tracks & Themes'}
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', justifyContent: 'center' }}>
            {tracks.map((track, idx) => (
              <span
                key={idx}
                style={{
                  padding: '0.4rem 1rem',
                  borderRadius: '999px',
                  border: '1px solid rgba(201, 169, 110, 0.45)',
                  background: 'rgba(201, 169, 110, 0.12)',
                  fontSize: '0.9rem',
                  fontWeight: 500,
                }}
              >
                {track}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Corporate / Conference Speakers Lineup */}
      {speakers.length > 0 && (
        <div style={{ marginTop: '2rem' }}>
          <h3 className="family-card__family-title font-serif" style={{ textAlign: 'center', marginBottom: '1rem' }}>
            {isAr ? 'المتحدثون الرئيسيون' : 'Featured Speakers'}
          </h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1.15rem',
            }}
          >
            {speakers.map((sp, idx) => (
              <motion.div
                key={sp.id || idx}
                className={`family-card family-card--${activeTheme}`}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
              >
                <div className="family-card__inner" style={{ height: '100%' }}>
                  <div className="family-card__top-ornament" aria-hidden="true">🎤</div>
                  <h4 className="family-card__family-title font-serif" style={{ margin: '0.25rem 0' }}>
                    {sp.name}
                  </h4>
                  {sp.role && <p className="family-card__title" style={{ margin: '0.15rem 0' }}>{sp.role}</p>}
                  {sp.company && <p className="family-card__parents" style={{ opacity: 0.85 }}>{sp.company}</p>}
                  {sp.topic && (
                    <p className="family-card__parents" style={{ marginTop: '0.45rem', fontStyle: 'italic' }}>
                      “{sp.topic}”
                    </p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Corporate / Conference External Registration Portal CTA */}
      {registrationUrl && (
        <div style={{ marginTop: '1.75rem', textAlign: 'center' }}>
          <a
            href={registrationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="venue-card__cta"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none' }}
          >
            <ExternalLink size={16} aria-hidden="true" />
            <span>{isAr ? 'بوابة التسجيل وحجز التذاكر ↗' : 'Official Registration Portal ↗'}</span>
          </a>
        </div>
      )}
    </SectionWrapper>
  );
};

export default Families;
