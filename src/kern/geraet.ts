/**
 * Gerät und Browser aus der Kennung des Browsers (User-Agent). Nur zur Vorauswahl der Installationsanleitung:
 * Die Erkennung ist nie sicher, die Person kann jedes Gerät selbst wählen.
 * Ob ein Browser die Installation selbst anbietet, zeigt allein das Ereignis beforeinstallprompt (Fähigkeit), nicht der Name.
 */

export const DEVICES = ['ios', 'android', 'desktop', 'mac', 'other'] as const;
export type Device = (typeof DEVICES)[number];

export type Browser = 'safari' | 'chrome' | 'edge' | 'firefox' | 'samsung' | 'opera' | 'other';

/** `touchPoints`: navigator.maxTouchPoints; iPadOS meldet sich als Mac, hat aber einen Touchscreen. */
export function detectDevice(userAgent: string, touchPoints = 0): Device {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  if (/Macintosh|Mac OS X/.test(userAgent)) return touchPoints > 1 ? 'ios' : 'mac';
  if (/Windows NT|CrOS|Linux|X11/.test(userAgent)) return 'desktop';
  return 'other';
}

export function detectBrowser(userAgent: string): Browser {
  if (/EdgA|EdgiOS|Edg\//.test(userAgent)) return 'edge';
  if (/SamsungBrowser/.test(userAgent)) return 'samsung';
  if (/OPR\/|OPT\/|Opera/.test(userAgent)) return 'opera';
  if (/Firefox\/|FxiOS/.test(userAgent)) return 'firefox';
  if (/Chrome\/|CriOS|Chromium/.test(userAgent)) return 'chrome';
  if (/Safari\//.test(userAgent) && /Version\//.test(userAgent)) return 'safari';
  return 'other';
}

/** Eingebaute Browser anderer Apps, in denen die Installation meist nicht angeboten wird. */
export function isInAppBrowser(userAgent: string): boolean {
  if (/FBAN|FBAV|Instagram|WhatsApp|Snapchat|MicroMessenger|Line\/|TikTok|; wv\)/.test(userAgent)) return true;
  // Das Web-Fenster einer App auf dem iPhone nennt sich nicht „Safari“ und ist auch kein anderer Browser.
  return /iPhone|iPad|iPod/.test(userAgent) && !/Safari\/|CriOS|FxiOS|EdgiOS/.test(userAgent);
}
