/**
 * Share Utilities — WhatsApp, clipboard, native share
 * Uses centralized event-specific fallback resolution so non-wedding events
 * never share Wedding-hardcoded copy or broken URLs.
 */

import { getActiveConfig } from './configManager';
import { resolvePublicInvitationModel } from './fallbackResolver';

export const buildWhatsAppUrl = (lang = 'ar', customConfig = null) => {
  const config = customConfig || getActiveConfig();
  const model = resolvePublicInvitationModel(config, lang);
  return `https://wa.me/?text=${encodeURIComponent(model.share.message)}`;
};

export const copyToClipboard = async (customConfig = null) => {
  const config = customConfig || getActiveConfig();
  const model = resolvePublicInvitationModel(config, 'en');
  const url = model.share.url;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    const textArea = document.createElement('textarea');
    textArea.value = url;
    textArea.style.cssText = 'position:fixed;left:-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const success = document.execCommand('copy');
    document.body.removeChild(textArea);
    return success;
  }
};

export const nativeShare = async (lang = 'ar', customConfig = null) => {
  if (!navigator.share) return false;

  const config = customConfig || getActiveConfig();
  const model = resolvePublicInvitationModel(config, lang);

  try {
    await navigator.share({
      title: model.meta.title,
      text: model.meta.description,
      url: model.share.url,
    });
    return true;
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.warn('[Share] Native share failed:', err);
    }
    return false;
  }
};

export const canNativeShare = () => !!navigator.share;
