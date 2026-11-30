/**
 * ALPER — live cyber attacks (source → destination).
 *
 * Two public, keyless feeds:
 *
 *   Check Point ThreatCloud live map — a Server-Sent Events stream of attacks
 *   its sensors block, each with a source and a destination position, an
 *   attack name, a type (exploit / malware / phishing) and a count. It also
 *   pushes a `counter` event with today's running total. The stream sends no
 *   CORS headers, so it is read here, server-side, by one shared background
 *   reader that keeps the last few hundred attacks in memory.
 *
 *   SANS ISC DShield — the top attacking IPs reported by its sensor network,
 *   geolocated in one batch through ip-api.com.
 *
 * Positions are the provider's: Check Point geolocates to a country or state
 * centroid, ip-api to a city. Neither is the host itself.
 */

export const CHECKPOINT_FEED_URL = 'https://threatmap-api.checkpoint.com/ThreatMap/api/feed';
export const CHECKPOINT_SOURCE_URL = 'https://threatmap.checkpoint.com/';
export const DSHIELD_URL = 'https://isc.sans.edu/api/sources/attacks/100?json';
export const DSHIELD_SOURCE_URL = 'https://isc.sans.edu/sources.html';

export type AttackType = 'exploit' | 'malware' | 'phishing' | string;

export interface LiveAttack {
  /** Monotonic id within this process, so a client can tell new rows from old. */
  id: number;
  name: string;
  type: AttackType;
  count: number;
  src_country: string;
  src_state: string | null;
  src_lat: number;
  src_lng: number;
  dst_country: string;
  dst_state: string | null;
  dst_lat: number;
  dst_lng: number;
  /** When ALPER received it (ms since epoch). Check Point sends no event time. */
  received_at: number;
}

export interface CounterSnapshot {
  today: number;
  /** Daily totals for the recent period, oldest first, as Check Point sends them. */
  recent: number[];
  received_at: number;
}

export interface Ranked { key: string; count: number }
export interface RankedPair { src: string; dst: string; count: number }

export interface CyberAggregates {
  window_attacks: number;
  window_events: number;
  top_sources: Ranked[];
  top_targets: Ranked[];
  top_types: Ranked[];
  top_names: Ranked[];
  top_pairs: RankedPair[];
}

export interface TopAttacker {
  ip: string;
  attacks: number;
  reports: number;
  first_seen: string | null;
  last_seen: string | null;
  country: string | null;
  country_code: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  isp: string | null;
  org: string | null;
  as: string | null;
}

/* ───────────────────────── pure helpers ───────────────────────── */

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/** DShield has zero-padded octets in some responses ("091.191.009.198"). */
export const normaliseIp = (v: unknown): string | null => {
  const s = str(v);
  if (!s) return null;
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(s) ? s.split('.').map(o => String(Number(o))).join('.') : s;
};

/**
 * Split an SSE byte stream into complete events. Returns the parsed events and
 * whatever trailing text has not been terminated by a blank line yet.
 * Field order inside a block is free — Check Point sends `data:` before `event:`.
 */
export function parseSseChunk(buffer: string): { events: { event: string; data: string }[]; rest: string } {
  const normalised = buffer.replace(/\r\n?/g, '\n');
  const blocks = normalised.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: { event: string; data: string }[] = [];
  for (const block of blocks) {
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const i = line.indexOf(':');
      const field = i === -1 ? line : line.slice(0, i);
      let value = i === -1 ? '' : line.slice(i + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length) events.push({ event, data: data.join('\n') });
  }
  return { events, rest };
}

/** One Check Point `attack` payload → LiveAttack, or null when a position is missing. */
export function toLiveAttack(raw: unknown, id: number, receivedAt: number): LiveAttack | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const sLat = num(r.s_la), sLng = num(r.s_lo), dLat = num(r.d_la), dLng = num(r.d_lo);
  if (sLat == null || sLng == null || dLat == null || dLng == null) return null;
  if (Math.abs(sLat) > 90 || Math.abs(dLat) > 90 || Math.abs(sLng) > 180 || Math.abs(dLng) > 180) return null;
  return {
    id,
    name: str(r.a_n) ?? 'Unknown',
    type: (str(r.a_t) ?? 'unknown').toLowerCase(),
    count: Math.max(1, Math.round(num(r.a_c) ?? 1)),
    src_country: (str(r.s_co) ?? '??').toUpperCase(),
    src_state: str(r.s_s),
    src_lat: sLat, src_lng: sLng,
    dst_country: (str(r.d_co) ?? '??').toUpperCase(),
    dst_state: str(r.d_s),
    dst_lat: dLat, dst_lng: dLng,
    received_at: receivedAt,
  };
}

export function toCounter(raw: unknown, receivedAt: number): CounterSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const today = num(r.today);
  if (today == null) return null;
  const recent = Array.isArray(r.recentPeriod) ? r.recentPeriod.map(num).filter((n): n is number => n != null) : [];
  return { today, recent, received_at: receivedAt };
}

function rank(map: Map<string, number>, limit: number): Ranked[] {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([key, count]) => ({ key, count }));
}

/** Weighted by each event's count, which is how Check Point reports volume. */
export function aggregateAttacks(attacks: LiveAttack[], limit = 10): CyberAggregates {
  const src = new Map<string, number>(), dst = new Map<string, number>();
  const types = new Map<string, number>(), names = new Map<string, number>(), pairs = new Map<string, number>();
  let total = 0;
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const a of attacks) {
    total += a.count;
    bump(src, a.src_country, a.count);
    bump(dst, a.dst_country, a.count);
    bump(types, a.type, a.count);
    bump(names, a.name, a.count);
    bump(pairs, `${a.src_country}>${a.dst_country}`, a.count);
  }
  return {
    window_attacks: total,
    window_events: attacks.length,
    top_sources: rank(src, limit),
    top_targets: rank(dst, limit),
    top_types: rank(types, limit),
    top_names: rank(names, limit),
    top_pairs: rank(pairs, limit).map(({ key, count }) => {
      const [s, d] = key.split('>');
      return { src: s, dst: d, count };
    }),
  };
}

/** DShield rows + ip-api lookups → TopAttacker[], keeping DShield's order. */
export function mergeAttackers(rows: unknown, geo: Map<string, Record<string, unknown>>): TopAttacker[] {
  if (!Array.isArray(rows)) return [];
  const out: TopAttacker[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const ip = normaliseIp(r.ip);
    if (!ip) continue;
    const g = geo.get(ip);
    const ok = g && g.status === 'success';
    out.push({
      ip,
      attacks: num(r.attacks) ?? 0,
      reports: num(r.count) ?? 0,
      first_seen: str(r.firstseen),
      last_seen: str(r.lastseen),
      country: ok ? str(g.country) : null,
      country_code: ok ? str(g.countryCode) : null,
      city: ok ? str(g.city) : null,
      lat: ok ? num(g.lat) : null,
      lng: ok ? num(g.lon) : null,
      isp: ok ? str(g.isp) : null,
      org: ok ? str(g.org) : null,
      as: ok ? str(g.as) : null,
    });
  }
  return out;
}

/* ───────────────────────── Check Point live reader ───────────────────────── */

const BUFFER_SIZE = 500;
/** Stop holding the upstream stream open once nobody has asked for a while. */
const IDLE_STOP_MS = 5 * 60_000;

const store = {
  attacks: [] as LiveAttack[],
  counter: null as CounterSnapshot | null,
  nextId: 1,
  running: false,
  /** Open upstream readers (background loop plus any in-request sample). */
  open: 0,
  lastRequest: 0,
  lastEventAt: 0,
  lastError: null as string | null,
  reconnects: 0,
  controller: null as AbortController | null,
};

function ingest(event: string, data: string) {
  const now = Date.now();
  let parsed: unknown;
  try { parsed = JSON.parse(data); } catch { return; }
  // The first counter block arrives with `data:` before `event:`; it is still a counter.
  if (event === 'counter' || (parsed && typeof parsed === 'object' && 'today' in (parsed as object))) {
    const c = toCounter(parsed, now);
    if (c) store.counter = c;
    return;
  }
  if (event !== 'attack') return;
  const a = toLiveAttack(parsed, store.nextId, now);
  if (!a) return;
  store.nextId++;
  store.lastEventAt = now;
  store.attacks.push(a);
  if (store.attacks.length > BUFFER_SIZE) store.attacks.splice(0, store.attacks.length - BUFFER_SIZE);
}

/**
 * Read the stream until it ends, `stopAfterMs` passes, or the reader is
 * aborted. Returns normally on a clean end; throws on a network error.
 */
async function readStream(signal: AbortSignal, stopAfterMs?: number): Promise<void> {
  const res = await fetch(CHECKPOINT_FEED_URL, {
    signal,
    cache: 'no-store',
    headers: {
      Accept: 'text/event-stream',
      Origin: 'https://threatmap.checkpoint.com',
      Referer: 'https://threatmap.checkpoint.com/',
      'User-Agent': 'Mozilla/5.0 (ALPER OSINT map)',
    },
  });
  if (!res.ok || !res.body) throw new Error(`Check Point feed HTTP ${res.status}`);
  store.open++;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const deadline = stopAfterMs ? Date.now() + stopAfterMs : Infinity;
  try {
    while (Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseSseChunk(buffer);
      buffer = rest;
      for (const e of events) ingest(e.event, e.data);
      // Nobody is looking any more — let go of the upstream connection.
      if (!stopAfterMs && Date.now() - store.lastRequest > IDLE_STOP_MS) break;
    }
  } finally {
    store.open = Math.max(0, store.open - 1);
    try { await reader.cancel(); } catch { /* already closed */ }
  }
}

async function runLoop() {
  let backoff = 2_000;
  while (store.running) {
    if (Date.now() - store.lastRequest > IDLE_STOP_MS) break;
    const controller = new AbortController();
    store.controller = controller;
    try {
      await readStream(controller.signal);
      store.lastError = null;
      backoff = 2_000;
    } catch (e) {
      store.lastError = e instanceof Error ? e.message : String(e);
      console.warn('[ALPER] Check Point threat feed:', store.lastError);
    }
    if (!store.running || Date.now() - store.lastRequest > IDLE_STOP_MS) break;
    store.reconnects++;
    await new Promise(r => setTimeout(r, backoff));
    backoff = Math.min(backoff * 2, 60_000);
  }
  store.running = false;
  store.controller = null;
}

/** Start the shared background reader if it is not already running. */
export function ensureCyberFeed(): void {
  store.lastRequest = Date.now();
  if (store.running) return;
  store.running = true;
  void runLoop();
}

/**
 * Fallback for runtimes that do not keep a background read alive between
 * requests: hold the stream open for a few seconds within this request.
 */
export async function sampleCyberFeed(ms = 8_000): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms + 2_000);
  try { await readStream(controller.signal, ms); }
  catch (e) { store.lastError = e instanceof Error ? e.message : String(e); }
  finally { clearTimeout(timer); }
}

/** Wait until the buffer holds something, up to `ms`. */
export async function waitForAttacks(ms: number): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (store.attacks.length > 0) return true;
    await new Promise(r => setTimeout(r, 250));
  }
  return store.attacks.length > 0;
}

export function cyberSnapshot(limit = 300) {
  const attacks = store.attacks.slice(-limit).reverse(); // newest first
  return {
    attacks,
    aggregates: aggregateAttacks(store.attacks),
    counter: store.counter,
    status: {
      connected: store.open > 0,
      buffered: store.attacks.length,
      last_event_at: store.lastEventAt ? new Date(store.lastEventAt).toISOString() : null,
      reconnects: store.reconnects,
      error: store.lastError,
    },
  };
}

/* ───────────────────────── DShield + ip-api ───────────────────────── */

const GEO_TTL = 60 * 60_000;
const ATTACKERS_TTL = 15 * 60_000;
const geoCache = new Map<string, { at: number; row: Record<string, unknown> }>();
let attackersCache: { at: number; rows: TopAttacker[] } | null = null;
let attackersInflight: Promise<TopAttacker[]> | null = null;

async function geolocate(ips: string[]): Promise<Map<string, Record<string, unknown>>> {
  const now = Date.now();
  const out = new Map<string, Record<string, unknown>>();
  const missing: string[] = [];
  for (const ip of ips) {
    const hit = geoCache.get(ip);
    if (hit && now - hit.at < GEO_TTL) out.set(ip, hit.row);
    else missing.push(ip);
  }
  for (let i = 0; i < missing.length; i += 100) {
    const batch = missing.slice(i, i + 100);
    try {
      const res = await fetch('http://ip-api.com/batch?fields=status,query,country,countryCode,city,lat,lon,isp,org,as', {
        method: 'POST',
        body: JSON.stringify(batch),
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const rows = await res.json();
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (row && typeof row.query === 'string') {
          geoCache.set(row.query, { at: now, row });
          out.set(row.query, row);
        }
      }
    } catch (e) {
      console.warn('[ALPER] ip-api batch failed:', e instanceof Error ? e.message : e);
    }
  }
  return out;
}

export async function topAttackers(): Promise<TopAttacker[]> {
  if (attackersCache && Date.now() - attackersCache.at < ATTACKERS_TTL) return attackersCache.rows;
  if (attackersInflight) return attackersInflight;
  attackersInflight = (async () => {
    try {
      const res = await fetch(DSHIELD_URL, {
        signal: AbortSignal.timeout(12_000),
        cache: 'no-store',
        headers: { Accept: 'application/json', 'User-Agent': 'ALPER OSINT map (github.com/YasuoBey32/alper)' },
      });
      if (!res.ok) throw new Error(`DShield HTTP ${res.status}`);
      const rows = await res.json();
      const ips = Array.isArray(rows) ? rows.map((r: { ip?: unknown }) => normaliseIp(r?.ip)).filter((s): s is string => !!s) : [];
      const merged = mergeAttackers(rows, await geolocate(ips));
      if (merged.length) attackersCache = { at: Date.now(), rows: merged };
      return merged;
    } catch (e) {
      console.warn('[ALPER] DShield top attackers:', e instanceof Error ? e.message : e);
      return attackersCache?.rows ?? [];
    } finally {
      attackersInflight = null;
    }
  })();
  return attackersInflight;
}
