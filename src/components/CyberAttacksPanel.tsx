'use client';

import { useState, type ReactNode } from 'react';
import { ShieldAlert, ChevronDown, ChevronUp, Crosshair } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cyberTypeColor, cyberTypeLabel, countryName, flagEmoji, ageParts } from '@/lib/cyber-live-view';

/* ═══════════════════════════════════════════════════════════════
   ALPER — Live Cyber Attacks
   Today's counter, where attacks come from and go to, the busiest
   routes and a ticker of the latest events (Check Point ThreatCloud).
   ═══════════════════════════════════════════════════════════════ */

interface Ranked { key: string; count: number }
interface RankedPair { src: string; dst: string; count: number }

export interface CyberLiveSummary {
  aggregates?: {
    window_attacks: number;
    window_events: number;
    top_sources: Ranked[];
    top_targets: Ranked[];
    top_types: Ranked[];
    top_names: Ranked[];
    top_pairs: RankedPair[];
  };
  counter?: { today: number; recent: number[] } | null;
  status?: { connected: boolean; buffered: number; error: string | null };
  fetched_at?: string;
}

export interface CyberLiveAttack {
  id: number;
  name: string;
  type: string;
  count: number;
  src_country: string;
  dst_country: string;
  dst_state: string | null;
  dst_lat: number;
  dst_lng: number;
  received_at: number;
}

interface CyberAttacksPanelProps {
  summary: CyberLiveSummary | undefined;
  attacks: CyberLiveAttack[] | undefined;
  attackerCount: number;
  onLocate: (lat: number, lng: number) => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pt-1.5 mt-1.5 border-t border-[var(--border-secondary)]">
      <div className="text-[8px] tracking-[0.18em] text-[var(--text-muted)] mb-1">{title}</div>
      {children}
    </div>
  );
}

function CountryList({ rows, lang, color }: { rows: Ranked[]; lang: string; color: string }) {
  const max = rows[0]?.count || 1;
  return (
    <div className="flex flex-col gap-[3px]">
      {rows.map(r => (
        <div key={r.key} className="relative flex items-center gap-1 text-[10px] leading-4">
          <span
            className="absolute inset-y-0 left-0 rounded-sm"
            style={{ width: `${Math.max(4, (r.count / max) * 100)}%`, background: `${color}1f` }}
          />
          <span className="relative">{flagEmoji(r.key)}</span>
          <span className="relative truncate text-[var(--text-secondary)]">{countryName(r.key, lang)}</span>
          <span className="relative ml-auto tabular-nums text-[var(--text-primary)]">{r.count.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}</span>
        </div>
      ))}
    </div>
  );
}

export default function CyberAttacksPanel({ summary, attacks, attackerCount, onLocate }: CyberAttacksPanelProps) {
  const { t, lang } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const nf = (n: number) => n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
  const agg = summary?.aggregates;
  const live = !!summary?.status?.connected || (attacks?.length ?? 0) > 0;
  // Ages are measured against the server's own clock at fetch time, so render stays pure.
  const fetchedAt = summary?.fetched_at ? Date.parse(summary.fetched_at) : NaN;
  const now = Number.isFinite(fetchedAt) ? fetchedAt : (attacks?.[0]?.received_at ?? 0);
  const typeTotal = agg?.top_types.reduce((s, r) => s + r.count, 0) || 1;

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-panel)] backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.55)] overflow-hidden">
      <header className="flex items-center gap-2 px-2.5 h-8 border-b border-[var(--border-secondary)]">
        <ShieldAlert className="w-3 h-3 text-[var(--alert-red)] flex-shrink-0" />
        <span className="text-[10px] text-[var(--text-primary)] tracking-wide truncate">{t('CYBER ATTACKS')}</span>
        <span className="flex items-center gap-1 text-[8px] tracking-[0.15em] ml-auto" style={{ color: live ? '#FF3D3D' : 'var(--text-muted)' }}>
          <span className={`w-1.5 h-1.5 rounded-full ${live ? 'animate-pulse' : ''}`} style={{ background: live ? '#FF3D3D' : '#5C5A54' }} />
          {live ? t('LIVE') : t('CONNECTING…')}
        </span>
        <button
          onClick={() => setCollapsed(c => !c)}
          title={collapsed ? t('Expand') : t('Collapse')}
          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
        >
          {collapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
        </button>
      </header>

      <div className="px-2.5 py-2">
        <div className="flex items-end gap-2">
          <div>
            <div className="text-[8px] tracking-[0.18em] text-[var(--text-muted)]">{t('ATTACKS TODAY')}</div>
            <div className="text-[18px] leading-6 text-[var(--text-primary)] tabular-nums font-bold">
              {summary?.counter ? nf(summary.counter.today) : '—'}
            </div>
          </div>
          <div className="ml-auto text-right text-[9px] text-[var(--text-muted)] leading-4">
            <div>{agg ? `${nf(agg.window_events)} ${t('events')} · ${nf(agg.window_attacks)} ${t('attacks')}` : '—'}</div>
            <div>{nf(attackerCount)} {t('top attacker IPs')}</div>
          </div>
        </div>

        {!collapsed && agg && (
          <>
            {agg.top_types.length > 0 && (
              <Section title={t('ATTACK TYPES')}>
                <div className="flex h-1.5 rounded-full overflow-hidden mb-1">
                  {agg.top_types.map(r => (
                    <span key={r.key} style={{ width: `${(r.count / typeTotal) * 100}%`, background: cyberTypeColor(r.key) }} />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[9px]">
                  {agg.top_types.map(r => (
                    <span key={r.key} className="flex items-center gap-1 text-[var(--text-secondary)]">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: cyberTypeColor(r.key) }} />
                      {t(cyberTypeLabel(r.key))}
                      <span className="tabular-nums text-[var(--text-muted)]">{Math.round((r.count / typeTotal) * 100)}%</span>
                    </span>
                  ))}
                </div>
              </Section>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Section title={t('TOP SOURCES')}>
                <CountryList rows={agg.top_sources.slice(0, 5)} lang={lang} color="#FF9100" />
              </Section>
              <Section title={t('TOP TARGETS')}>
                <CountryList rows={agg.top_targets.slice(0, 5)} lang={lang} color="#FF3D3D" />
              </Section>
            </div>

            {agg.top_pairs.length > 0 && (
              <Section title={t('TOP ROUTES')}>
                <div className="flex flex-col gap-[3px]">
                  {agg.top_pairs.slice(0, 5).map(p => (
                    <div key={`${p.src}>${p.dst}`} className="flex items-center gap-1 text-[10px] leading-4">
                      <span>{flagEmoji(p.src)}</span>
                      <span className="text-[var(--text-secondary)] truncate max-w-[78px]">{countryName(p.src, lang)}</span>
                      <span className="text-[var(--text-muted)]">&rarr;</span>
                      <span>{flagEmoji(p.dst)}</span>
                      <span className="text-[var(--text-secondary)] truncate max-w-[78px]">{countryName(p.dst, lang)}</span>
                      <span className="ml-auto tabular-nums text-[var(--text-primary)]">{nf(p.count)}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {agg.top_names.length > 0 && (
              <Section title={t('MOST SEEN ATTACKS')}>
                <div className="flex flex-col gap-[3px]">
                  {agg.top_names.slice(0, 3).map(r => (
                    <div key={r.key} className="flex items-center gap-1 text-[9px] leading-4">
                      <span className="truncate text-[var(--text-secondary)]" title={r.key}>{r.key}</span>
                      <span className="ml-auto tabular-nums text-[var(--text-primary)] flex-shrink-0">{nf(r.count)}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {(attacks?.length ?? 0) > 0 && (
              <Section title={t('LATEST ATTACKS')}>
                <div className="flex flex-col gap-1 max-h-[150px] overflow-y-auto styled-scrollbar pr-0.5">
                  {attacks!.slice(0, 12).map(a => {
                    const age = ageParts(now - a.received_at);
                    return (
                      <button
                        key={a.id}
                        onClick={() => onLocate(a.dst_lat, a.dst_lng)}
                        title={t('Centre on the target')}
                        className="group text-left flex flex-col gap-0 rounded px-1 py-0.5 hover:bg-white/5 transition-colors"
                      >
                        <span className="flex items-center gap-1 text-[10px] leading-4">
                          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: cyberTypeColor(a.type) }} />
                          <span>{flagEmoji(a.src_country)}</span>
                          <span className="text-[var(--text-secondary)]">{a.src_country}</span>
                          <span className="text-[var(--text-muted)]">&rarr;</span>
                          <span>{flagEmoji(a.dst_country)}</span>
                          <span className="text-[var(--text-secondary)]">{a.dst_country}{a.dst_state ? `·${a.dst_state}` : ''}</span>
                          <span className="ml-auto text-[8px] text-[var(--text-muted)] tabular-nums">
                            {age.n} {t(age.unit === 's' ? 'sec' : age.unit === 'm' ? 'min' : 'hr')}
                          </span>
                          <Crosshair className="w-2.5 h-2.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 flex-shrink-0" />
                        </span>
                        <span className="text-[9px] text-[var(--text-muted)] truncate pl-2.5" title={a.name}>
                          {a.name}{a.count > 1 ? ` ×${nf(a.count)}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}

            <div className="mt-1.5 pt-1 border-t border-[var(--border-secondary)] text-[8px] text-[var(--text-muted)] leading-snug">
              {t('Check Point ThreatCloud · SANS ISC DShield · positions are approximate')}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
