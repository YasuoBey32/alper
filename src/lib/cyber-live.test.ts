import { describe, it, expect } from 'vitest';
import { parseSseChunk, toLiveAttack, toCounter, aggregateAttacks, mergeAttackers, normaliseIp } from './cyber-live';

const ATTACK = '{"a_c":36,"a_n":"CrushFTP Authentication Bypass (CVE-2025-54309)","a_t":"exploit","d_co":"US","d_la":41.935,"d_lo":-87.87,"d_s":"IL","s_co":"AR","s_lo":-58.4,"s_la":-34.6,"s_s":null,"t":null}';

describe('cyber-live', () => {
  it('parses SSE blocks in either field order and keeps the unterminated tail', () => {
    const raw = `data:{"recentPeriod":[1,2],"today":10}\nevent:counter\nretry:10000\n\nevent:attack\ndata:${ATTACK}\nretry:10000\n\nevent:attack\ndata:{"a_c"`;
    const { events, rest } = parseSseChunk(raw);
    expect(events.map(e => e.event)).toEqual(['counter', 'attack']);
    expect(rest).toBe('event:attack\ndata:{"a_c"');
  });

  it('maps a Check Point attack and rejects one without a position', () => {
    const a = toLiveAttack(JSON.parse(ATTACK), 7, 1000)!;
    expect(a).toMatchObject({ id: 7, type: 'exploit', count: 36, src_country: 'AR', dst_country: 'US', dst_state: 'IL', src_state: null });
    expect(toLiveAttack({ a_n: 'x', s_la: 1 }, 1, 0)).toBeNull();
    expect(toCounter({ today: 5, recentPeriod: [1, 2] }, 0)).toEqual({ today: 5, recent: [1, 2], received_at: 0 });
  });

  it('ranks by count, not by event', () => {
    const a = (s: string, d: string, t: string, c: number, id: number) =>
      toLiveAttack({ a_c: c, a_n: t, a_t: t, s_co: s, d_co: d, s_la: 0, s_lo: 0, d_la: 1, d_lo: 1 }, id, 0)!;
    const agg = aggregateAttacks([a('CN', 'US', 'exploit', 1, 1), a('CN', 'US', 'exploit', 1, 2), a('RU', 'TR', 'malware', 10, 3)]);
    expect(agg.top_sources[0]).toEqual({ key: 'RU', count: 10 });
    expect(agg.top_pairs[0]).toEqual({ src: 'RU', dst: 'TR', count: 10 });
    expect(agg.window_attacks).toBe(12);
    expect(agg.window_events).toBe(3);
  });

  it('merges DShield rows with geolocation and unpads octets', () => {
    expect(normaliseIp('091.191.009.198')).toBe('91.191.9.198');
    const geo = new Map([['91.191.9.198', { status: 'success', country: 'Bulgaria', countryCode: 'BG', city: 'Sofia', lat: 42.7, lon: 23.3, isp: 'X', org: 'Y', as: 'AS1 X' }]]);
    const rows = mergeAttackers([{ ip: '091.191.009.198', attacks: 5, count: 9, firstseen: '2022-01-01', lastseen: '2026-11-30' }, { ip: '1.2.3.4', attacks: 1, count: 1 }], geo);
    expect(rows[0]).toMatchObject({ ip: '91.191.9.198', attacks: 5, reports: 9, country_code: 'BG', lat: 42.7, lng: 23.3 });
    expect(rows[1].lat).toBeNull();
  });
});

import { greatCircleArc, flagEmoji } from './cyber-live-view';
describe('cyber-live-view', () => {
  it('keeps an antimeridian arc continuous', () => {
    const pts = greatCircleArc(170, 0, -170, 0, 8);
    for (let i = 1; i < pts.length; i++) expect(Math.abs(pts[i][0] - pts[i - 1][0])).toBeLessThan(10);
    expect(pts[pts.length - 1][0]).toBeCloseTo(190, 5);
    expect(flagEmoji('TR')).toBe('🇹🇷');
  });
});
