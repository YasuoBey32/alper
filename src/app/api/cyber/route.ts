import { NextResponse } from 'next/server';
import {
  ensureCyberFeed,
  waitForAttacks,
  sampleCyberFeed,
  cyberSnapshot,
  topAttackers,
  CHECKPOINT_SOURCE_URL,
  DSHIELD_SOURCE_URL,
} from '@/lib/cyber-live';

export const dynamic = 'force-dynamic';

/**
 * ALPER — live cyber attacks, source → destination.
 *
 * `attacks` are the newest events from Check Point's live threat map (held by a
 * shared background SSE reader, see `@/lib/cyber-live`), newest first.
 * `aggregates` rank the whole buffer by count. `counter.today` is Check Point's
 * own running total for the day. `top_attackers` are SANS ISC DShield's most
 * reported attacking IPs, geolocated through ip-api.com (15 min cache).
 *
 * Query: `?limit=` caps the attacks returned (1–500, default 300).
 */
export async function GET(request: Request) {
  const limitParam = Number(new URL(request.url).searchParams.get('limit'));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(500, Math.floor(limitParam)) : 300;

  ensureCyberFeed();
  const attackersPromise = topAttackers();

  // A cold start has nothing buffered yet: give the background reader a moment,
  // and if it cannot hold a connection here, read the stream inside this request.
  if (!(await waitForAttacks(6_000))) await sampleCyberFeed(8_000);

  const snap = cyberSnapshot(limit);
  const top_attackers = await attackersPromise;

  return NextResponse.json(
    {
      ...snap,
      top_attackers,
      fetched_at: new Date().toISOString(),
      sources: {
        attacks: { name: 'Check Point ThreatCloud Live Map', url: CHECKPOINT_SOURCE_URL },
        top_attackers: { name: 'SANS ISC DShield + ip-api.com', url: DSHIELD_SOURCE_URL },
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
