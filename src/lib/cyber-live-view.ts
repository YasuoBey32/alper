/**
 * ALPER — client-side helpers for the live cyber attacks layer: colours per
 * attack type, country names in the reader's language, flag emoji, and the
 * great-circle arc drawn between an attack's source and destination.
 * Shared by the map (OsirisMap) and the panel (CyberAttacksPanel).
 */

export const CYBER_TYPE_COLORS: Record<string, string> = {
  exploit: '#FF3D3D',
  malware: '#C051FF',
  phishing: '#FFD600',
};
export const CYBER_OTHER_COLOR = '#00E5FF';
export const CYBER_ATTACKER_COLOR = '#FF9100';

export const cyberTypeColor = (type: string | null | undefined): string =>
  (type && CYBER_TYPE_COLORS[type.toLowerCase()]) || CYBER_OTHER_COLOR;

/** English labels; wrapped in t() at the render site. */
export const CYBER_TYPE_LABELS: Record<string, string> = {
  exploit: 'Exploit',
  malware: 'Malware',
  phishing: 'Phishing',
};
export const cyberTypeLabel = (type: string): string => CYBER_TYPE_LABELS[type?.toLowerCase()] ?? type;

const displayNames = new Map<string, Intl.DisplayNames | null>();

/** "TR" → "Türkiye" / "Turkey"; falls back to the code itself. */
export function countryName(code: string | null | undefined, lang: string): string {
  if (!code || code.length !== 2 || code === '??') return code || '—';
  let dn = displayNames.get(lang);
  if (dn === undefined) {
    try { dn = new Intl.DisplayNames([lang === 'tr' ? 'tr' : 'en'], { type: 'region' }); }
    catch { dn = null; }
    displayNames.set(lang, dn);
  }
  try { return dn?.of(code.toUpperCase()) ?? code; } catch { return code; }
}

/** Regional-indicator flag for a two-letter country code. */
export function flagEmoji(code: string | null | undefined): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '🏳';
  return String.fromCodePoint(...[...code.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const RAD = Math.PI / 180;

/** Great-circle distance in km. */
export function arcKm(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const dLat = (lat2 - lat1) * RAD, dLng = (lng2 - lng1) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Points along the great circle from source to destination. Longitudes are
 * unwrapped so a path across the antimeridian is one continuous line rather
 * than a stroke back across the whole map.
 */
export function greatCircleArc(lng1: number, lat1: number, lng2: number, lat2: number, steps = 48): [number, number][] {
  const φ1 = lat1 * RAD, λ1 = lng1 * RAD, φ2 = lat2 * RAD, λ2 = lng2 * RAD;
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (!Number.isFinite(d) || d < 1e-6) return [[lng1, lat1], [lng2, lat2]];
  const pts: [number, number][] = [];
  let prev = lng1;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    let lng = Math.atan2(y, x) / RAD;
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) / RAD;
    while (lng - prev > 180) lng -= 360;
    while (lng - prev < -180) lng += 360;
    prev = lng;
    pts.push([lng, lat]);
  }
  return pts;
}

/** "12 sn" / "3 dk" style age, English keys for t(). */
export function ageParts(ms: number): { n: number; unit: 's' | 'm' | 'h' } {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return { n: s, unit: 's' };
  if (s < 3600) return { n: Math.round(s / 60), unit: 'm' };
  return { n: Math.round(s / 3600), unit: 'h' };
}
