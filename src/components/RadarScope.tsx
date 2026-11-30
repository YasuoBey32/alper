'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Radar, X, CloudRain, Volume2, VolumeX } from 'lucide-react';
import {
  startRadarAmbient, stopRadarAmbient, radarPing, radarAlert, radarSweepFx,
  isRadarMuted, toggleRadarMuted, subscribeRadarMute,
} from '@/lib/radarAudio';

/*
 * ALPER RADAR — a PPI-style scope. Plots live aircraft (OpenSky / ADS-B feed
 * already loaded by the map) inside a selectable range around the map centre,
 * with a rotating sweep, range rings and a contact list. The weather-radar
 * toggle drives the RainViewer precipitation layer on the map.
 */

interface Flight {
  callsign?: string;
  lat?: number;
  lng?: number;
  alt?: number;
  heading?: number;
  speed_knots?: number | null;
}

interface Props {
  flights: { commercial?: Flight[]; private?: Flight[]; jets?: Flight[]; military?: Flight[] };
  center: { lat: number; lng: number } | null;
  weatherRadar: boolean;
  onWeatherRadar: (on: boolean) => void;
  onOpen: () => void;
  compact?: boolean;
}

const RANGES = [50, 100, 250, 500];
const KIND_COLOR: Record<string, string> = {
  commercial: '#00FF9C',
  private: '#7DFFC8',
  jets: '#FFD54F',
  military: '#FF1744',
};

function distKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toR = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * toR) * Math.cos(b.lat * toR);
  const x = Math.cos(a.lat * toR) * Math.sin(b.lat * toR) - Math.sin(a.lat * toR) * Math.cos(b.lat * toR) * Math.cos((b.lng - a.lng) * toR);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export default function RadarScope({ flights, center, weatherRadar, onWeatherRadar, onOpen, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState(250);
  const [muted, setMuted] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sweepRef = useRef(0);
  const lastPingRef = useRef(0);
  const lastAlertRef = useRef(0);

  // reflect the shared (persisted) mute state once mounted on the client
  useEffect(() => {
    setMuted(isRadarMuted());
    return subscribeRadarMute(setMuted);
  }, []);

  // background hacker ambience while the scope is open
  useEffect(() => {
    if (!open) return;
    startRadarAmbient();
    return () => stopRadarAmbient();
  }, [open]);

  const origin = center ?? { lat: 39.0, lng: 35.0 };

  const contacts = useMemo(() => {
    const out: { id: string; kind: string; d: number; b: number; f: Flight }[] = [];
    for (const kind of ['commercial', 'private', 'jets', 'military'] as const) {
      for (const f of flights[kind] || []) {
        if (f.lat == null || f.lng == null) continue;
        const d = distKm(origin, { lat: f.lat, lng: f.lng });
        if (d > range) continue;
        out.push({ id: `${kind}-${f.callsign}-${f.lat}`, kind, d, b: bearing(origin, { lat: f.lat, lng: f.lng }), f });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }, [flights, origin.lat, origin.lng, range]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const S = 360;
    cv.width = S * dpr; cv.height = S * dpr;
    ctx.scale(dpr, dpr);
    const c = S / 2, R = c - 8;
    // when each contact was last "painted" by the sweep
    const lit = new Map<string, number>();
    let raf = 0, last = performance.now();

    // a small top-down aircraft glyph, nose up before rotation (0 rad = North)
    const drawPlane = (g: CanvasRenderingContext2D, px: number, py: number, ang: number, s: number) => {
      g.save();
      g.translate(px, py);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(0, -s);                 // nose
      g.lineTo(s * 0.18, -s * 0.2);
      g.lineTo(s, s * 0.15);           // right wingtip
      g.lineTo(s, s * 0.38);
      g.lineTo(s * 0.18, s * 0.2);
      g.lineTo(s * 0.32, s * 0.85);    // right tailplane
      g.lineTo(s * 0.32, s);
      g.lineTo(0, s * 0.7);            // tail
      g.lineTo(-s * 0.32, s);
      g.lineTo(-s * 0.32, s * 0.85);   // left tailplane
      g.lineTo(-s * 0.18, s * 0.2);
      g.lineTo(-s, s * 0.38);
      g.lineTo(-s, s * 0.15);          // left wingtip
      g.lineTo(-s * 0.18, -s * 0.2);
      g.closePath();
      g.fill();
      g.restore();
    };

    const draw = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      const prev = sweepRef.current;
      sweepRef.current = (prev + dt * 90) % 360; // 4 s per revolution
      const sw = sweepRef.current;

      // phosphor persistence — faint trailing fade instead of a hard clear
      ctx.fillStyle = 'rgba(0, 10, 5, 0.22)';
      ctx.fillRect(0, 0, S, S);

      // scope backdrop glow (dark green radial)
      const bg = ctx.createRadialGradient(c, c, 0, c, c, R);
      bg.addColorStop(0, 'rgba(0,40,22,0.55)');
      bg.addColorStop(0.7, 'rgba(0,18,10,0.35)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.fill();

      // outer bezel
      ctx.strokeStyle = 'rgba(0,255,156,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.stroke();

      // range rings, labelled by distance
      ctx.strokeStyle = 'rgba(0,255,156,0.2)';
      ctx.lineWidth = 1;
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(0,255,156,0.4)';
      for (let i = 1; i <= 4; i++) {
        const rr = (R * i) / 4;
        ctx.beginPath(); ctx.arc(c, c, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.fillText(`${Math.round((range * i) / 4)}`, c + 3, c - rr + 11);
      }
      ctx.beginPath(); ctx.moveTo(c - R, c); ctx.lineTo(c + R, c); ctx.moveTo(c, c - R); ctx.lineTo(c, c + R); ctx.stroke();

      // bearing ticks + N/E/S/W around the rim
      for (let a = 0; a < 360; a += 10) {
        const r = a * Math.PI / 180;
        const outer = a % 30 === 0 ? R : R - 5;
        ctx.strokeStyle = a % 30 === 0 ? 'rgba(0,255,156,0.5)' : 'rgba(0,255,156,0.18)';
        ctx.beginPath();
        ctx.moveTo(c + Math.sin(r) * R, c - Math.cos(r) * R);
        ctx.lineTo(c + Math.sin(r) * outer, c - Math.cos(r) * outer);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,255,156,0.06)';
      for (let a = 0; a < 360; a += 30) {
        const r = a * Math.PI / 180;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.sin(r) * (R - 6), c - Math.cos(r) * (R - 6)); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,255,156,0.7)';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('N', c, c - R + 14);
      ctx.fillText('S', c, c + R - 6);
      ctx.fillText('E', c + R - 9, c + 4);
      ctx.fillText('W', c - R + 9, c + 4);
      ctx.textAlign = 'left';

      // sweep wedge
      const sr = (sw - 90) * Math.PI / 180;
      const grad = ctx.createConicGradient ? ctx.createConicGradient(sr - 0.9, c, c) : null;
      if (grad) {
        grad.addColorStop(0, 'rgba(0,255,156,0)');
        grad.addColorStop(0.1, 'rgba(0,255,156,0.42)');
        grad.addColorStop(0.1433, 'rgba(0,255,156,0)');
        grad.addColorStop(1, 'rgba(0,255,156,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, sr - 0.9, sr); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(120,255,200,1)';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(0,255,156,0.9)'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(sr) * R, c + Math.sin(sr) * R); ctx.stroke();
      ctx.shadowBlur = 0;

      // contacts
      for (const k of contacts) {
        const crossed = prev <= sw ? k.b > prev && k.b <= sw : k.b > prev || k.b <= sw;
        if (crossed) {
          const prevT = lit.get(k.id);
          const fresh = prevT == null || (now - prevT) > 3500;
          lit.set(k.id, now);
          // sweep "paints" a target → it beeps; a military contact alarms harder
          if (fresh && !isRadarMuted()) {
            if (k.kind === 'military') {
              if (now - lastAlertRef.current > 1200) { radarAlert(); lastAlertRef.current = now; }
            } else if (now - lastPingRef.current > 140) {
              radarPing(false); lastPingRef.current = now;
            }
          }
        }
        const t = lit.get(k.id);
        if (t == null) continue;
        const age = (now - t) / 4000;
        const alpha = Math.max(0.12, 1 - age);
        const rr = (k.d / range) * R;
        const br = (k.b - 90) * Math.PI / 180;
        const x = c + Math.cos(br) * rr, y = c + Math.sin(br) * rr;
        const mil = k.kind === 'military';
        ctx.globalAlpha = alpha;
        ctx.fillStyle = KIND_COLOR[k.kind];
        ctx.strokeStyle = KIND_COLOR[k.kind];
        ctx.shadowColor = KIND_COLOR[k.kind]; ctx.shadowBlur = mil ? 12 : 7;
        // each contact is drawn as a little aircraft, nose pointing to its heading
        drawPlane(ctx, x, y, ((k.f.heading ?? k.b)) * Math.PI / 180, mil ? 6.5 : 5.5);
        ctx.shadowBlur = 0;
        if (mil && alpha > 0.55) {
          // military: lock-on brackets around the aircraft
          ctx.lineWidth = 1.2;
          const b = 10;
          ctx.beginPath();
          ctx.moveTo(x - b, y - b + 3); ctx.lineTo(x - b, y - b); ctx.lineTo(x - b + 3, y - b);
          ctx.moveTo(x + b - 3, y - b); ctx.lineTo(x + b, y - b); ctx.lineTo(x + b, y - b + 3);
          ctx.moveTo(x + b, y + b - 3); ctx.lineTo(x + b, y + b); ctx.lineTo(x + b - 3, y + b);
          ctx.moveTo(x - b + 3, y + b); ctx.lineTo(x - b, y + b); ctx.lineTo(x - b, y + b - 3);
          ctx.stroke();
        }
        if ((mil || k.d < range * 0.6) && alpha > 0.5) {
          ctx.font = `${mil ? 'bold ' : ''}9px "JetBrains Mono", monospace`;
          ctx.fillText((k.f.callsign || (mil ? 'ASKERİ' : '')).trim().slice(0, 8), x + 6, y - 5);
        }
        ctx.globalAlpha = 1;
      }

      // centre
      ctx.fillStyle = '#FF1744';
      ctx.beginPath(); ctx.arc(c, c, 2.5, 0, Math.PI * 2); ctx.fill();
      raf = requestAnimationFrame(draw);
    };
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [open, contacts, range]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) onOpen();
  };

  const military = contacts.filter(k => k.kind === 'military').length;

  return (
    <>
      <button
        onClick={toggle}
        className={`pointer-events-auto glass-panel px-3 py-1.5 flex items-center gap-2 text-[9px] font-mono tracking-widest hover:opacity-80 transition-opacity border-[#FF1744]/40 bg-[#FF1744]/10 ${compact ? '' : 'ml-3'}`}
        title="Radar"
      >
        <Radar className="w-3 h-3 text-[#FF1744] animate-[spin_4s_linear_infinite]" />
        <span className="text-[#FF1744] font-bold">RADAR</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            drag
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            className="fixed z-[900] right-4 md:right-[84px] top-20 w-[420px] max-w-[calc(100vw-1.5rem)] pointer-events-auto font-mono bg-black/90 border border-[var(--gold-primary)]/40 shadow-[0_0_40px_rgba(var(--gold-rgb),0.18)] hacker-frame"
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--gold-primary)]/25 cursor-move">
              <div className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-[var(--gold-primary)]">
                <Radar className="w-3.5 h-3.5" /> ALPER // RADAR
              </div>
              <div className="flex items-center gap-1">
              <button
                onClick={() => { const m = toggleRadarMuted(); if (!m) radarSweepFx(true); }}
                className={`p-0.5 hover:bg-white/10 ${muted ? 'text-[var(--text-muted)]' : 'text-[var(--gold-primary)]'}`}
                aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
                title={muted ? 'Sesi aç' : 'Sesi kapat'}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => setOpen(false)} className="p-0.5 hover:bg-white/10" aria-label="Kapat">
                <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              </button>
              </div>
            </div>

            <div className="px-4 pt-3 flex justify-center relative">
              <canvas ref={canvasRef} style={{ width: 360, height: 360 }} className="rounded-full border border-[var(--gold-primary)]/30 bg-black" />
              <span className="absolute top-3 left-1/2 -translate-x-1/2 text-[8px] text-[var(--gold-primary)]/70">N</span>
              <span className="absolute bottom-0.5 right-5 text-[8px] text-[var(--gold-primary)]/60">{range} KM</span>
            </div>

            <div className="px-3 pt-2 flex items-center gap-1">
              {RANGES.map(r => (
                <button key={r} onClick={() => setRange(r)}
                  className={`flex-1 text-[9px] py-1 border ${r === range ? 'border-[var(--gold-primary)] text-black bg-[var(--gold-primary)]' : 'border-[var(--gold-primary)]/25 text-[var(--gold-primary)]/80 hover:bg-[var(--gold-primary)]/10'}`}>
                  {r}KM
                </button>
              ))}
            </div>

            <div className="px-3 pt-2 grid grid-cols-3 gap-1 text-center">
              <div className="border border-[var(--gold-primary)]/20 py-1"><div className="text-sm text-[var(--gold-primary)]">{contacts.length}</div><div className="text-[7.5px] text-[var(--text-muted)]">HEDEF</div></div>
              <div className="border border-[#FF1744]/30 py-1"><div className="text-sm text-[#FF1744]">{military}</div><div className="text-[7.5px] text-[var(--text-muted)]">ASKERİ</div></div>
              <div className="border border-[var(--gold-primary)]/20 py-1"><div className="text-[10px] text-[var(--gold-primary)] mt-1">{origin.lat.toFixed(2)},{origin.lng.toFixed(2)}</div><div className="text-[7.5px] text-[var(--text-muted)]">MERKEZ</div></div>
            </div>

            <button onClick={() => { radarSweepFx(!weatherRadar); onWeatherRadar(!weatherRadar); }}
              className={`mx-3 mt-2 w-[calc(100%-1.5rem)] flex items-center justify-center gap-2 text-[9px] tracking-widest py-1.5 border ${weatherRadar ? 'border-[#00B0FF] text-[#00B0FF] bg-[#00B0FF]/10' : 'border-white/15 text-white/60 hover:text-white'}`}>
              <CloudRain className="w-3.5 h-3.5" /> HAVA RADARI {weatherRadar ? 'AÇIK' : 'KAPALI'}
            </button>

            <div className="mx-3 my-2 max-h-[120px] overflow-y-auto border-t border-[var(--gold-primary)]/15 pt-1">
              {contacts.length === 0 && (
                <div className="text-[9px] text-[var(--text-muted)] py-2 text-center">Menzilde hedef yok. Haritayı kaydır veya menzili büyüt.</div>
              )}
              {contacts.slice(0, 40).map(k => (
                <div key={k.id} className="flex items-center justify-between text-[9px] py-0.5">
                  <span style={{ color: KIND_COLOR[k.kind] }}>▸ {(k.f.callsign || '???').trim()}</span>
                  <span className="text-white/50">{Math.round(k.d)}km · {Math.round(k.b)}° · {k.f.alt ? `${Math.round(k.f.alt)}m` : '—'}</span>
                </div>
              ))}
            </div>
            <div className="px-3 pb-2 text-[7.5px] text-[var(--text-muted)]">KAYNAK: OpenSky / ADS-B · RainViewer · merkez = harita merkezi</div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
