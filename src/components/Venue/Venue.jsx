import React from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Navigation } from 'lucide-react';
import weddingConfig from '../../config/weddingConfig';
import useWeddingConfig from '../../hooks/useWeddingConfig';
import { resolvePublicInvitationModel } from '../../utils/fallbackResolver';
import SectionWrapper from '../ui/SectionWrapper';
import OrnamentDivider from '../ui/OrnamentDivider';
import { ThemeHeaderCrest } from '../ui/ThemeVisuals';
import FloralCornerSVG from '../ui/FloralCornerSVG';
import useAnalytics, { EVENTS } from '../../hooks/useAnalytics';
import './Venue.css';

const Venue = () => {
  const { t, i18n } = useTranslation();
  const { track } = useAnalytics();
  const isAr = i18n.language === 'ar';
  const liveConfig = useWeddingConfig() || weddingConfig;
  const activeTheme = liveConfig?.theme || 'default';
  const model = resolvePublicInvitationModel(liveConfig, i18n.language);

  if (!model.venue.enabled) return null;

  const {
    title: sectionTitle,
    subtitle: sectionSubtitle,
    name: venueName,
    description: venueDescription,
    address: venueAddress,
    city: venueCity,
    mapsUrl,
    mapsEmbedUrl,
    showMap,
    showDirectionsCta,
  } = model.venue;

  const handleMapsClick = () => {
    if (!mapsUrl) return;
    track(EVENTS.VENUE_CLICKED);
    window.open(mapsUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <SectionWrapper id="venue">
      <div className="section__header">
        <ThemeHeaderCrest sectionIndex="05" />
        <h2 className="section__title font-serif">{sectionTitle}</h2>
        {sectionSubtitle && <p className="section__subtitle">{sectionSubtitle}</p>}
        <OrnamentDivider symbol="✦" />
      </div>

      <div className={`venue-card venue-card--${activeTheme}`}>
        {activeTheme !== 'default' && (
          <>
            <FloralCornerSVG className="venue-card__corner venue-card__corner--tl" />
            <FloralCornerSVG className="venue-card__corner venue-card__corner--br" />
          </>
        )}
        <div className="venue-card__content venue-info">
          {/* Location pin icon */}
          <div className="venue-card__pin" aria-hidden="true">
            <MapPin size={26} strokeWidth={1.5} />
          </div>

          {/* Venue name (falls back gracefully to "Venue details will be shared soon") */}
          <h3 className="venue-card__name font-script">{venueName}</h3>

          {/* Description */}
          {venueDescription && (
            <p className="venue-card__description font-serif">{venueDescription}</p>
          )}

          {(venueAddress || venueCity) && (
            <>
              <OrnamentDivider symbol="✦" className="venue-card__divider" />
              <address className="venue-card__address">
                {venueAddress && <p className="venue-card__street">{venueAddress}</p>}
                {venueCity && <p className="venue-card__city">{venueCity}</p>}
              </address>
            </>
          )}

          {/* Interactive Map Frame Preview — only rendered when valid location/embed exists */}
          {showMap && (
            <div className="venue-card__map-wrap">
              <iframe
                title={venueName}
                src={mapsEmbedUrl}
                className="venue-card__map-iframe"
                loading="lazy"
                allowFullScreen=""
                referrerPolicy="no-referrer-when-downgrade"
              />
              {showDirectionsCta && (
                <button
                  className="venue-card__map-overlay"
                  onClick={handleMapsClick}
                  aria-label={t('venue.getDirections')}
                  title={isAr ? 'فتح في خرائط جوجل' : 'Open in Google Maps'}
                >
                  <span>{isAr ? 'فتح الخريطة بالتفصيل ↗' : 'Open Full Map ↗'}</span>
                </button>
              )}
            </div>
          )}

          {/* Directions CTA Button — never rendered with empty/invalid URL */}
          {showDirectionsCta && (
            <button
              className="venue-card__cta"
              onClick={handleMapsClick}
              id="btn-venue-maps"
              aria-label={t('venue.getDirections')}
            >
              <Navigation size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>{t('venue.viewLocation')}</span>
            </button>
          )}
        </div>
      </div>
    </SectionWrapper>
  );
};

export default Venue;
