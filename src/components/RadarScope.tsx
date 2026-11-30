'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { Radar, X, CloudRain, Volume2, VolumeX, Crosshair, Minus, Plus } from 'lucide-react';
import {
  startRadarAmbient, stopRadarAmbient, radarPing, radarAlert, radarSweepFx,
  isRadarMuted, toggleRadarMuted, subscribeRadarMute,
} from '@/lib/radarAudio';

/*
 * ALPER RADAR — hava savunma konsolu tarzı PPI (Plan Position Indicator).
 *
 * Haritanın zaten yüklediği canlı uçak verisini (OpenSky / ADS-B) harita
 * merkezine göre seçili menzil içinde çizer. Çizim tek bir canvas üzerinde
 * requestAnimationFrame ile yapılır:
 *   • sabit katman (halka, kerteriz, kuzey işareti) ayrı bir offscreen
 *     canvas'ta bir kez çizilir; menzil/boyut/fosfor değişince yenilenir,
 *   • süpürme ve arkasındaki fosfor izi her karede konik gradyanla,
 *   • hedefler süpürme üstünden geçince "boyanır" ve bir tur boyunca söner.
 * Hedefler, menzil, seçim gibi değişen değerler ref'lerden okunur; böylece
 * veri güncellendiğinde animasyon döngüsü yeniden kurulmaz (60 fps, yüzlerce
 * hedef). Hava radarı düğmesi haritadaki RainViewer katmanını açar/kapatır.
 */

interface Flight {
  callsign?: string;
  lat?: number;
  lng?: number;
  alt?: number;            // metre
  heading?: number;        // derece
  speed_knots?: number | null;
  icao24?: string;
  registration?: string;
  model?: string;
  squawk?: string;
}

interface Props {
  flights: { commercial?: Flight[]; private?: Flight[]; jets?: Flight[]; military?: Flight[] };
  center: { lat: number; lng: number } | null;
  weatherRadar: boolean;
  onWeatherRadar: (on: boolean) => void;
  onOpen: () => void;
  compact?: boolean;
}

type Kind = 'commercial' | 'private' | 'jets' | 'military';
const KINDS: Kind[] = ['commercial', 'private', 'jets', 'military'];

interface Contact {
  id: string;
  kind: Kind;
  track: string;   // T1234 — kimliğe bağlı sabit iz numarası
  d: number;       // NM
  b: number;       // kerteriz, derece
  fx: number;      // menzile göre normalize konum (-1..1), x doğu
  fy: number;      // y güney (canvas yönü)
  emergency: '' | '7500' | '7600' | '7700';
  f: Flight;
}

const KM_PER_NM = 1.852;
const RANGES_NM = [30, 60, 120, 240];
const RPMS = [10, 15, 30];
const MIL_RED = '#FF3B3B';
const EMERG = '#FF2BD6';

type PhosphorKey = 'green' | 'amber';
const PHOSPHOR: Record<PhosphorKey, { rgb: string; fg: string; bg: string; kind: Record<Kind, string> }> = {
  green: {
    rgb: '60,255,158', fg: '#3CFF9E', bg: '#010a05',
    kind: { commercial: '#3CFF9E', private: '#A8FFD6', jets: '#FFD54F', military: MIL_RED },
  },
  amber: {
    rgb: '255,176,0', fg: '#FFB000', bg: '#0b0700',
    kind: { commercial: '#FFB000', private: '#FFD98A', jets: '#FFF3CC', military: MIL_RED },
  },
};

const KIND_LABEL: Record<Kind, string> = { commercial: 'SİVİL', private: 'ÖZEL', jets: 'JET', military: 'ASKERİ' };
const KIND_SHORT: Record<Kind, string> = { commercial: 'SVL', private: 'ÖZL', jets: 'JET', military: 'ASK' };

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
function trackNo(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `T${String(((h >>> 0) % 9000) + 1000)}`;
}
const pad3 = (n: number) => String(Math.round(n) % 360).padStart(3, '0');
function flightLevel(altM?: number) {
  if (altM == null || !Number.isFinite(altM)) return '---';
  const fl = Math.max(0, Math.round((altM * 3.28084) / 100));
  return String(fl).padStart(3, '0');
}
function dms(v: number, pos: string, neg: string) {
  const a = Math.abs(v);
  const d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = Math.round((mf - m) * 60);
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"${v >= 0 ? pos : neg}`;
}
function utcNow() {
  const n = new Date();
  return `${String(n.getUTCHours()).padStart(2, '0')}:${String(n.getUTCMinutes()).padStart(2, '0')}:${String(n.getUTCSeconds()).padStart(2, '0')}Z`;
}

/* ── canvas sembolü: tespit edilen hava aracı, burnu rotasına dönük uçak ── */
function drawSymbol(g: CanvasRenderingContext2D, kind: Kind, x: number, y: number, s: number, headingDeg = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(headingDeg * Math.PI / 180);
  g.beginPath();
  g.moveTo(0, -s);
  g.quadraticCurveTo(s * 0.13, -s * 0.9, s * 0.13, -s * 0.6);
  g.lineTo(s * 0.13, -s * 0.2);
  g.lineTo(s, s * 0.22);
  g.lineTo(s, s * 0.38);
  g.lineTo(s * 0.13, s * 0.18);
  g.lineTo(s * 0.11, s * 0.68);
  g.lineTo(s * 0.42, s * 0.9);
  g.lineTo(s * 0.42, s);
  g.lineTo(0, s * 0.9);
  g.lineTo(-s * 0.42, s);
  g.lineTo(-s * 0.42, s * 0.9);
  g.lineTo(-s * 0.11, s * 0.68);
  g.lineTo(-s * 0.13, s * 0.18);
  g.lineTo(-s, s * 0.38);
  g.lineTo(-s, s * 0.22);
  g.lineTo(-s * 0.13, -s * 0.2);
  g.lineTo(-s * 0.13, -s * 0.6);
  g.quadraticCurveTo(-s * 0.13, -s * 0.9, 0, -s);
  g.closePath();
  g.fill();
  if (kind === 'military') { g.lineWidth = 1; g.stroke(); }
  g.restore();
}

function Row({ k, v, c, rgb, fg }: { k: string; v: ReactNode; c?: string; rgb: string; fg: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 leading-[1.55]">
      <span style={{ color: `rgba(${rgb},0.5)` }}>{k}</span>
      <span className="tabular-nums text-right" style={{ color: c ?? fg }}>{v}</span>
    </div>
  );
}
function Section({ title, children, rgb }: { title: string; children: ReactNode; rgb: string }) {
  return (
    <div className="border px-2 py-1.5" style={{ borderColor: `rgba(${rgb},0.22)`, background: `rgba(${rgb},0.03)` }}>
      <div className="text-[8px] tracking-[0.3em] mb-1" style={{ color: `rgba(${rgb},0.55)` }}>{title}</div>
      <div className="text-[9.5px]">{children}</div>
    </div>
  );
}

export default function RadarScope({ flights, center, weatherRadar, onWeatherRadar, onOpen, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState(120);
  const [rpm, setRpm] = useState(15);
  const [phosphor, setPhosphor] = useState<PhosphorKey>('green');
  const [muted, setMuted] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [clock, setClock] = useState('--:--:--Z');
  const dragControls = useDragControls();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sweepRef = useRef(0);
  const lastPingRef = useRef(0);
  const lastAlertRef = useRef(0);
  // animasyon döngüsünün okuduğu canlı değerler
  const contactsRef = useRef<Contact[]>([]);
  const rangeRef = useRef(range);
  const rpmRef = useRef(rpm);
  const selectedRef = useRef<string | null>(null);
  const labelsRef = useRef(true);
  const trailsRef = useRef(new Map<string, [number, number][]>());
  const hitRef = useRef<{ id: string; x: number; y: number }[]>([]);

  useEffect(() => { rangeRef.current = range; }, [range]);
  useEffect(() => { rpmRef.current = rpm; }, [rpm]);
  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  useEffect(() => { labelsRef.current = showLabels; }, [showLabels]);

  // paylaşılan (kalıcı) sessiz durumu
  useEffect(() => {
    setMuted(isRadarMuted());
    return subscribeRadarMute(setMuted);
  }, []);

  // konsol açıkken karanlık ambient + UTC saati
  useEffect(() => {
    if (!open) return;
    startRadarAmbient();
    const tick = () => setClock(utcNow());
    tick();
    const iv = window.setInterval(tick, 1000);
    return () => { stopRadarAmbient(); window.clearInterval(iv); };
  }, [open]);

  const origin = center ?? { lat: 39.0, lng: 35.0 };

  const contacts = useMemo(() => {
    const out: Contact[] = [];
    for (const kind of KINDS) {
      for (const f of flights[kind] || []) {
        if (f.lat == null || f.lng == null) continue;
        const d = distKm(origin, { lat: f.lat, lng: f.lng }) / KM_PER_NM;
        if (d > range) continue;
        const b = bearing(origin, { lat: f.lat, lng: f.lng });
        const br = b * Math.PI / 180;
        const key = (f.icao24 || '').trim() || (f.callsign || '').trim() || `${f.lat.toFixed(2)},${f.lng.toFixed(2)}`;
        const id = `${kind}-${key}`;
        const sq = (f.squawk || '').trim();
        out.push({
          id, kind, track: trackNo(id), d, b,
          fx: Math.sin(br) * (d / range), fy: -Math.cos(br) * (d / range),
          emergency: sq === '7500' || sq === '7600' || sq === '7700' ? sq : '',
          f,
        });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }, [flights, origin.lat, origin.lng, range]); // eslint-disable-line react-hooks/exhaustive-deps

  // yeni veri geldiğinde: döngüye ver + iz geçmişini (geçmiş konumlar) güncelle
  useEffect(() => {
    contactsRef.current = contacts;
    const trails = trailsRef.current;
    const alive = new Set<string>();
    for (const k of contacts) {
      alive.add(k.id);
      const lat = k.f.lat as number, lng = k.f.lng as number;
      const tr = trails.get(k.id) || [];
      const lastPt = tr[tr.length - 1];
      if (!lastPt || lastPt[0] !== lat || lastPt[1] !== lng) {
        tr.push([lat, lng]);
        if (tr.length > 6) tr.shift();
        trails.set(k.id, tr);
      }
    }
    for (const id of trails.keys()) if (!alive.has(id)) trails.delete(id);
  }, [contacts]);

  /* ── ana çizim döngüsü ── */
  useEffect(() => {
    if (!open) return;
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const pal = PHOSPHOR[phosphor];
    const P = (a: number) => `rgba(${pal.rgb},${a})`;
    const MONO = '"JetBrains Mono", ui-monospace, monospace';

    let S = 0, dpr = 1, c = 0, R = 0;
    let staticRange = -1;
    const stat = document.createElement('canvas');
    const sctx = stat.getContext('2d');
    if (!sctx) return;

    const buildStatic = () => {
      staticRange = rangeRef.current;
      stat.width = Math.round(S * dpr); stat.height = Math.round(S * dpr);
      const g = sctx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, S, S);
      // ekran tabanı
      const bg = g.createRadialGradient(c, c, 0, c, c, R);
      bg.addColorStop(0, `rgba(${pal.rgb},0.10)`);
      bg.addColorStop(0.65, `rgba(${pal.rgb},0.045)`);
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = pal.bg;
      g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = bg;
      g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();

      // ince ızgara (5 NM'lik his veren hafif kafes)
      g.save();
      g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.clip();
      g.strokeStyle = P(0.035); g.lineWidth = 1;
      const step = R / 8;
      for (let v = c % step; v < S; v += step) {
        g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.moveTo(0, v); g.lineTo(S, v); g.stroke();
      }
      g.restore();

      // menzil halkaları, NM etiketli
      const rng = rangeRef.current;
      g.font = `10px ${MONO}`;
      g.textAlign = 'left';
      for (let i = 1; i <= 4; i++) {
        const rr = (R * i) / 4;
        g.strokeStyle = i === 4 ? P(0.55) : P(0.22);
        g.lineWidth = i === 4 ? 1.5 : 1;
        if (i < 4) g.setLineDash([2, 4]);
        g.beginPath(); g.arc(c, c, rr, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        if (i < 4) {
          const a = (60 - 90) * Math.PI / 180; // etiketler 060° doğrultusunda
          const tx = c + Math.cos(a) * rr + 3, ty = c + Math.sin(a) * rr - 3;
          g.fillStyle = 'rgba(0,0,0,0.75)';
          const label = `${Math.round((rng * i) / 4)}`;
          const w = g.measureText(label).width;
          g.fillRect(tx - 2, ty - 9, w + 4, 12);
          g.fillStyle = P(0.6);
          g.fillText(label, tx, ty);
        }
      }
      // ara kerteriz hatları (30°)
      g.strokeStyle = P(0.07); g.lineWidth = 1;
      for (let a = 0; a < 360; a += 30) {
        const r = a * Math.PI / 180;
        g.beginPath();
        g.moveTo(c + Math.sin(r) * R * 0.06, c - Math.cos(r) * R * 0.06);
        g.lineTo(c + Math.sin(r) * (R - 22), c - Math.cos(r) * (R - 22));
        g.stroke();
      }
      // kerteriz çentikleri: 5° küçük, 10° orta, 30° büyük + etiket
      for (let a = 0; a < 360; a += 5) {
        const r = a * Math.PI / 180;
        const big = a % 30 === 0, mid = a % 10 === 0;
        const inner = big ? R - 10 : mid ? R - 6 : R - 3;
        g.strokeStyle = big ? P(0.8) : mid ? P(0.45) : P(0.22);
        g.lineWidth = big ? 1.5 : 1;
        g.beginPath();
        g.moveTo(c + Math.sin(r) * R, c - Math.cos(r) * R);
        g.lineTo(c + Math.sin(r) * inner, c - Math.cos(r) * inner);
        g.stroke();
      }
      g.font = `bold 10px ${MONO}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = P(0.75);
      for (let a = 30; a < 360; a += 30) {
        const r = a * Math.PI / 180;
        g.fillText(pad3(a), c + Math.sin(r) * (R - 20), c - Math.cos(r) * (R - 20));
      }
      // gerçek kuzey işareti
      g.fillStyle = pal.fg;
      g.beginPath(); g.moveTo(c, c - R + 12); g.lineTo(c - 5, c - R + 22); g.lineTo(c + 5, c - R + 22); g.closePath(); g.fill();
      g.font = `bold 9px ${MONO}`;
      g.fillText('K', c, c - R + 30);
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';

    };

    const resize = () => {
      const w = Math.max(200, Math.floor(wrap.clientWidth));
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      S = w; c = S / 2; R = c - 4;
      cv.width = Math.round(S * dpr); cv.height = Math.round(S * dpr);
      cv.style.width = `${S}px`; cv.style.height = `${S}px`;
      buildStatic();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const lit = new Map<string, number>();
    let raf = 0, last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const revMs = 60000 / rpmRef.current;
      const prev = sweepRef.current;
      sweepRef.current = (prev + dt * rpmRef.current * 6) % 360;
      const sw = sweepRef.current;
      const rng = rangeRef.current;
      if (rng !== staticRange) buildStatic();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(stat, 0, 0, S, S);

      ctx.save();
      ctx.beginPath(); ctx.arc(c, c, R - 1, 0, Math.PI * 2); ctx.clip();

      // süpürmenin arkasındaki fosfor izi (≈ 75°)
      const sr = (sw - 90) * Math.PI / 180;
      const span = 1.3;
      if (ctx.createConicGradient) {
        const grad = ctx.createConicGradient(sr - span, c, c);
        const e = span / (Math.PI * 2);
        grad.addColorStop(0, P(0));
        grad.addColorStop(e * 0.55, P(0.05));
        grad.addColorStop(e * 0.9, P(0.16));
        grad.addColorStop(e, P(0.32));
        grad.addColorStop(Math.min(1, e + 0.0005), P(0));
        grad.addColorStop(1, P(0));
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, sr - span, sr); ctx.closePath(); ctx.fill();
      }

      // hedefler
      const list = contactsRef.current;
      const sel = selectedRef.current;
      const labels = labelsRef.current;
      const hits: { id: string; x: number; y: number }[] = [];
      const blink = Math.floor(now / 400) % 2 === 0;
      let labelled = 0;
      const vecMin = rng / 60; // vektör = bu kadar dakikalık yol
      const boxes: number[] = []; // çizilen veri bloklarının kutuları (çakışma önleme)
      ctx.lineCap = 'round';

      for (const k of list) {
        const crossed = prev <= sw ? k.b > prev && k.b <= sw : k.b > prev || k.b <= sw;
        if (crossed) {
          const prevT = lit.get(k.id);
          const fresh = prevT == null || (now - prevT) > revMs * 0.9;
          lit.set(k.id, now);
          if (fresh && !isRadarMuted()) {
            if (k.kind === 'military' || k.emergency) {
              if (now - lastAlertRef.current > 1200) { radarAlert(); lastAlertRef.current = now; }
            } else if (now - lastPingRef.current > 160) {
              radarPing(false); lastPingRef.current = now;
            }
          }
        }
        const t = lit.get(k.id);
        const isSel = k.id === sel;
        if (t == null && !isSel) continue;
        const age = t == null ? 1 : (now - t) / revMs;
        const alpha = isSel ? Math.max(0.75, 1 - age) : Math.max(0.16, 1 - age * 0.85);
        const x = c + k.fx * R, y = c + k.fy * R;
        hits.push({ id: k.id, x, y });
        const col = k.emergency ? EMERG : pal.kind[k.kind];

        // geçmiş konum izi (soluk noktalar)
        const tr = trailsRef.current.get(k.id);
        if (tr && tr.length > 1) {
          ctx.fillStyle = col;
          for (let i = 0; i < tr.length - 1; i++) {
            const [la, ln] = tr[i];
            const dd = distKm(origin, { lat: la, lng: ln }) / KM_PER_NM;
            if (dd > rng) continue;
            const bb = bearing(origin, { lat: la, lng: ln }) * Math.PI / 180;
            ctx.globalAlpha = alpha * (0.15 + 0.35 * (i / tr.length));
            ctx.fillRect(c + Math.sin(bb) * (dd / rng) * R - 1, c - Math.cos(bb) * (dd / rng) * R - 1, 2, 2);
          }
        }

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = col; ctx.fillStyle = col;
        // boyanma anı: kısa parlama halkası
        if (age < 0.06) {
          ctx.globalAlpha = (0.06 - age) / 0.06 * 0.6;
          ctx.beginPath(); ctx.arc(x, y, 9 + age * 120, 0, Math.PI * 2); ctx.lineWidth = 1; ctx.stroke();
          ctx.globalAlpha = alpha;
        }
        ctx.lineWidth = 1.4;
        drawSymbol(ctx, k.kind, x, y, k.kind === 'military' ? 9 : 8, k.f.heading ?? 0);

        // hız vektörü
        const spd = k.f.speed_knots;
        if (spd && spd > 30 && k.f.heading != null) {
          const len = ((spd * vecMin) / 60 / rng) * R;
          const hr = k.f.heading * Math.PI / 180;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + Math.sin(hr) * 5, y - Math.cos(hr) * 5);
          ctx.lineTo(x + Math.sin(hr) * (5 + len), y - Math.cos(hr) * (5 + len));
          ctx.stroke();
        }

        // veri bloğu + leader hattı
        const priority = isSel || k.kind === 'military' || !!k.emergency;
        const wantLabel = priority || (labels && labelled < 18 && alpha > 0.3);
        if (wantLabel && alpha > 0.28) {
          // önce sağ-üst, sonra sol-üst, sağ-alt, sol-alt dene; boş yer yoksa (öncelikli değilse) atla
          const BW = 58, BH = 22;
          let placed: [number, number, boolean, boolean] | null = null;
          const prefLeft = x > c + R * 0.45;
          for (const [lf, dn] of [[prefLeft, false], [!prefLeft, false], [prefLeft, true], [!prefLeft, true]] as [boolean, boolean][]) {
            const lx = lf ? x - 20 : x + 20, ly = dn ? y + 22 : y - 18;
            const bx = lf ? lx - BW : lx, by = ly - 10;
            let hit = false;
            for (let i = 0; i < boxes.length; i += 4) {
              if (bx < boxes[i] + boxes[i + 2] && bx + BW > boxes[i] && by < boxes[i + 1] + boxes[i + 3] && by + BH > boxes[i + 1]) { hit = true; break; }
            }
            if (!hit) { placed = [lx, ly, lf, dn]; boxes.push(bx, by, BW, BH); break; }
          }
          if (!placed && priority) {
            const lf = prefLeft; placed = [lf ? x - 20 : x + 20, y - 18, lf, false];
          }
          if (placed) {
            const [lx, ly, left, down] = placed;
            if (!priority) labelled++;
            ctx.lineWidth = 0.8;
            ctx.globalAlpha = alpha * 0.7;
            ctx.beginPath(); ctx.moveTo(x + (left ? -6 : 6), y + (down ? 6 : -6)); ctx.lineTo(lx, down ? ly - 10 : ly + 4); ctx.stroke();
            ctx.globalAlpha = alpha;
            ctx.textAlign = left ? 'right' : 'left';
            const cs = (k.f.callsign || '').trim().slice(0, 8) || (k.kind === 'military' ? 'ASKERİ' : k.track);
            ctx.font = `${k.kind === 'military' || isSel ? 'bold ' : ''}10px ${MONO}`;
            ctx.fillText(k.emergency && blink ? `${cs} ${k.emergency}` : cs, lx, ly);
            ctx.font = `9px ${MONO}`;
            ctx.globalAlpha = alpha * 0.8;
            ctx.fillText(`${flightLevel(k.f.alt)} ${spd ? String(Math.round(spd)).padStart(3, '0') : '---'}`, lx, ly + 10);
            ctx.textAlign = 'left';
          }
        }

        // seçili hedef: kilit kutusu
        if (isSel) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.4;
          const pulse = 13 + Math.sin(now / 180) * 1.5;
          const q = 5;
          ctx.beginPath();
          ctx.moveTo(x - pulse, y - pulse + q); ctx.lineTo(x - pulse, y - pulse); ctx.lineTo(x - pulse + q, y - pulse);
          ctx.moveTo(x + pulse - q, y - pulse); ctx.lineTo(x + pulse, y - pulse); ctx.lineTo(x + pulse, y - pulse + q);
          ctx.moveTo(x + pulse, y + pulse - q); ctx.lineTo(x + pulse, y + pulse); ctx.lineTo(x + pulse - q, y + pulse);
          ctx.moveTo(x - pulse + q, y + pulse); ctx.lineTo(x - pulse, y + pulse); ctx.lineTo(x - pulse, y + pulse - q);
          ctx.stroke();
          // merkezden kerteriz hattı
          ctx.globalAlpha = 0.35;
          ctx.setLineDash([3, 5]);
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(x, y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }
      }
      ctx.globalAlpha = 1;
      hitRef.current = hits;

      // süpürme hattı
      ctx.strokeStyle = P(0.95);
      ctx.lineWidth = 1.6;
      ctx.shadowColor = P(0.9); ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(sr) * R, c + Math.sin(sr) * R); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();

      // merkez: kendi konum işareti
      ctx.strokeStyle = pal.fg; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(c - 7, c); ctx.lineTo(c - 2.5, c); ctx.moveTo(c + 2.5, c); ctx.lineTo(c + 7, c);
      ctx.moveTo(c, c - 7); ctx.lineTo(c, c - 2.5); ctx.moveTo(c, c + 2.5); ctx.lineTo(c, c + 7);
      ctx.stroke();
      ctx.fillStyle = pal.fg;
      ctx.fillRect(c - 1, c - 1, 2, 2);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    // origin, haritanın kaydırılmasıyla değişince iz geçmişi doğru çizilsin
  }, [open, phosphor, origin.lat, origin.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScopeClick = useCallback((e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    let best: string | null = null, bd = 14 * 14;
    for (const h of hitRef.current) {
      const d = (h.x - px) ** 2 + (h.y - py) ** 2;
      if (d < bd) { bd = d; best = h.id; }
    }
    setSelectedId(best);
  }, []);

  const zoom = useCallback((dir: 1 | -1) => {
    setRange(cur => {
      const i = RANGES_NM.indexOf(cur);
      const n = Math.max(0, Math.min(RANGES_NM.length - 1, (i < 0 ? 2 : i) + dir));
      return RANGES_NM[n];
    });
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) onOpen();
  };

  const counts = useMemo(() => {
    const c: Record<Kind, number> = { commercial: 0, private: 0, jets: 0, military: 0 };
    let emerg = 0;
    for (const k of contacts) { c[k.kind]++; if (k.emergency) emerg++; }
    return { ...c, emerg };
  }, [contacts]);

  const pal = PHOSPHOR[phosphor];
  const fg = pal.fg;
  const dim = (a: number) => `rgba(${pal.rgb},${a})`;
  const selected = selectedId ? contacts.find(k => k.id === selectedId) ?? null : null;
  const threat = counts.emerg > 0 ? { t: 'ACİL DURUM', c: EMERG } : counts.military > 0 ? { t: 'YÜKSEK', c: MIL_RED } : { t: 'NORMAL', c: fg };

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
            dragControls={dragControls}
            dragListener={false}
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ duration: 0.18 }}
            className="fixed z-[900] right-3 md:right-[84px] top-20 w-[700px] max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-6rem)] overflow-y-auto pointer-events-auto font-mono select-none"
            style={{
              background: 'linear-gradient(180deg, #0b0f0d 0%, #050706 100%)',
              border: `1px solid ${dim(0.35)}`,
              boxShadow: `0 0 0 1px rgba(0,0,0,0.9), 0 18px 60px rgba(0,0,0,0.75), 0 0 36px ${dim(0.12)}`,
            }}
          >
            {/* başlık çubuğu */}
            <div
              onPointerDown={e => dragControls.start(e)}
              className="flex items-center justify-between px-3 py-1.5 cursor-move"
              style={{ borderBottom: `1px solid ${dim(0.25)}`, background: dim(0.05) }}
            >
              <div className="flex items-center gap-2 text-[10px] tracking-[0.28em]" style={{ color: fg }}>
                <Radar className="w-3.5 h-3.5" />
                <span className="font-bold">ALPER</span>
                <span style={{ color: dim(0.5) }}>{'// HAVA SAVUNMA PPI'}</span>
                <span className="ml-2 inline-flex items-center gap-1 text-[8px] tracking-[0.2em]" style={{ color: MIL_RED }}>
                  <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: MIL_RED }} /> CANLI
                </span>
              </div>
              <div className="flex items-center gap-1" onPointerDown={e => e.stopPropagation()}>
                <button
                  onClick={() => setPhosphor(p => (p === 'green' ? 'amber' : 'green'))}
                  className="px-1.5 py-0.5 text-[8px] tracking-widest border hover:bg-white/5"
                  style={{ borderColor: dim(0.3), color: fg }}
                  title="Fosfor rengi"
                >
                  {phosphor === 'green' ? 'P1 YEŞİL' : 'P3 AMBER'}
                </button>
                <button
                  onClick={() => { const m = toggleRadarMuted(); if (!m) radarSweepFx(true); }}
                  className="p-0.5 hover:bg-white/10"
                  style={{ color: muted ? dim(0.4) : fg }}
                  aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
                  title={muted ? 'Sesi aç' : 'Sesi kapat'}
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button onClick={() => setOpen(false)} className="p-0.5 hover:bg-white/10" aria-label="Kapat">
                  <X className="w-3.5 h-3.5" style={{ color: dim(0.6) }} />
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-3 p-3">
              {/* ── skop ── */}
              <div className="md:w-[400px] w-full shrink-0">
                <div
                  className="relative mx-auto w-full max-w-[400px] p-[7px] rounded-full"
                  style={{
                    background: 'radial-gradient(circle at 30% 25%, #2a2f2c 0%, #0d100e 55%, #050605 100%)',
                    boxShadow: `inset 0 2px 3px rgba(255,255,255,0.06), inset 0 -3px 6px rgba(0,0,0,0.8), 0 0 24px ${dim(0.1)}`,
                  }}
                >
                  <div ref={wrapRef} className="relative w-full aspect-square rounded-full overflow-hidden" style={{ background: pal.bg }}>
                    <canvas
                      ref={canvasRef}
                      onClick={onScopeClick}
                      onWheel={e => zoom(e.deltaY > 0 ? 1 : -1)}
                      className="absolute inset-0 cursor-crosshair"
                    />
                    {/* CRT tarama çizgileri + vinyet + cam yansıması */}
                    <div
                      className="absolute inset-0 pointer-events-none rounded-full"
                      style={{
                        backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 1px, transparent 1px, transparent 3px)',
                        mixBlendMode: 'multiply',
                      }}
                    />
                    <div
                      className="absolute inset-0 pointer-events-none rounded-full"
                      style={{
                        background: 'radial-gradient(circle at 50% 50%, transparent 58%, rgba(0,0,0,0.55) 88%, rgba(0,0,0,0.85) 100%), radial-gradient(ellipse at 32% 18%, rgba(255,255,255,0.06) 0%, transparent 38%)',
                      }}
                    />
                  </div>
                </div>

                {/* menzil + tarama kontrolleri */}
                <div className="mt-2.5 flex items-center gap-1">
                  <button onClick={() => zoom(-1)} className="p-1 border hover:bg-white/5" style={{ borderColor: dim(0.3), color: fg }} aria-label="Yakınlaştır">
                    <Minus className="w-3 h-3" />
                  </button>
                  {RANGES_NM.map(r => (
                    <button key={r} onClick={() => setRange(r)}
                      className="flex-1 text-[9px] py-1 border tracking-wider transition-colors"
                      style={r === range
                        ? { borderColor: fg, background: fg, color: '#000', fontWeight: 700 }
                        : { borderColor: dim(0.25), color: dim(0.8) }}>
                      {r} NM
                    </button>
                  ))}
                  <button onClick={() => zoom(1)} className="p-1 border hover:bg-white/5" style={{ borderColor: dim(0.3), color: fg }} aria-label="Uzaklaştır">
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[8px]">
                  <span className="tracking-[0.2em] mr-1" style={{ color: dim(0.5) }}>TARAMA</span>
                  {RPMS.map(v => (
                    <button key={v} onClick={() => setRpm(v)} className="px-2 py-0.5 border"
                      style={v === rpm ? { borderColor: fg, color: fg, background: dim(0.12) } : { borderColor: dim(0.2), color: dim(0.6) }}>
                      {v} RPM
                    </button>
                  ))}
                  <button onClick={() => setShowLabels(s => !s)} className="ml-auto px-2 py-0.5 border"
                    style={showLabels ? { borderColor: fg, color: fg, background: dim(0.12) } : { borderColor: dim(0.2), color: dim(0.6) }}>
                    VERİ BLOĞU {showLabels ? 'AÇIK' : 'KAPALI'}
                  </button>
                </div>
              </div>

              {/* ── durum paneli ── */}
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <Section rgb={pal.rgb} title="SİSTEM DURUMU">
                  <Row rgb={pal.rgb} fg={fg} k="MOD" v="HAVA ARAMA · TWS" />
                  <Row rgb={pal.rgb} fg={fg} k="MENZİL" v={`${range} NM`} />
                  <Row rgb={pal.rgb} fg={fg} k="TARAMA" v={`${rpm} RPM`} />
                  <Row rgb={pal.rgb} fg={fg} k="VEKTÖR" v={`${range / 60} DK`} />
                  <Row rgb={pal.rgb} fg={fg} k="UTC" v={clock} />
                  <Row rgb={pal.rgb} fg={fg} k="KONUM" v={<span className="text-[9px]">{dms(origin.lat, 'K', 'G')} {dms(origin.lng, 'D', 'B')}</span>} />
                  <Row rgb={pal.rgb} fg={fg} k="TEHDİT" v={<span className="font-bold">{threat.t}</span>} c={threat.c} />
                </Section>

                <Section rgb={pal.rgb} title={`TEMASLAR · ${contacts.length}`}>
                  <div className="grid grid-cols-2 gap-x-3">
                    {KINDS.map(kd => (
                      <div key={kd} className="flex items-center justify-between leading-[1.6]">
                        <span className="flex items-center gap-1.5" style={{ color: dim(0.6) }}>
                          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                            {kd === 'military' ? <path d="M5 0.5 L9.5 5 L5 9.5 L0.5 5 Z" fill="none" stroke={pal.kind[kd]} strokeWidth="1.3" />
                              : kd === 'private' ? <rect x="1.5" y="1.5" width="7" height="7" fill="none" stroke={pal.kind[kd]} strokeWidth="1.3" />
                              : <circle cx="5" cy="5" r="3.6" fill="none" stroke={pal.kind[kd]} strokeWidth="1.3" />}
                          </svg>
                          {KIND_LABEL[kd]}
                        </span>
                        <span className="tabular-nums font-bold" style={{ color: pal.kind[kd] }}>{counts[kd]}</span>
                      </div>
                    ))}
                  </div>
                  {counts.emerg > 0 && <div className="mt-1 font-bold animate-pulse" style={{ color: EMERG }}>⚠ ACİL SQUAWK: {counts.emerg}</div>}
                </Section>

                <Section rgb={pal.rgb} title="İZ KİLİDİ">
                  {selected ? (
                    <>
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="flex items-center gap-1.5 font-bold text-[11px]" style={{ color: selected.emergency ? EMERG : pal.kind[selected.kind] }}>
                          <Crosshair className="w-3 h-3" /> {(selected.f.callsign || '').trim() || '———'}
                        </span>
                        <span style={{ color: dim(0.55) }}>{selected.track}</span>
                      </div>
                      <Row rgb={pal.rgb} fg={fg} k="SINIF" v={KIND_LABEL[selected.kind]} c={pal.kind[selected.kind]} />
                      {selected.f.model && selected.f.model !== 'Unknown' && <Row rgb={pal.rgb} fg={fg} k="TİP" v={selected.f.model} />}
                      {selected.f.registration && selected.f.registration !== 'N/A' && <Row rgb={pal.rgb} fg={fg} k="TESCİL" v={selected.f.registration} />}
                      {selected.f.icao24 && <Row rgb={pal.rgb} fg={fg} k="ICAO" v={selected.f.icao24.toUpperCase()} />}
                      <Row rgb={pal.rgb} fg={fg} k="SQUAWK" v={selected.f.squawk || '----'} c={selected.emergency ? EMERG : undefined} />
                      <Row rgb={pal.rgb} fg={fg} k="KERTERİZ / MSF" v={`${pad3(selected.b)}° / ${selected.d.toFixed(1)} NM`} />
                      <Row rgb={pal.rgb} fg={fg} k="İRTİFA" v={`FL${flightLevel(selected.f.alt)}${selected.f.alt != null ? ` · ${Math.round(selected.f.alt)} m` : ''}`} />
                      <Row rgb={pal.rgb} fg={fg} k="YER HIZI" v={selected.f.speed_knots ? `${Math.round(selected.f.speed_knots)} kt` : '---'} />
                      <Row rgb={pal.rgb} fg={fg} k="ROTA" v={selected.f.heading != null ? `${pad3(selected.f.heading)}°` : '---'} />
                      <button onClick={() => setSelectedId(null)} className="mt-1 w-full text-[8px] py-0.5 border tracking-widest hover:bg-white/5" style={{ borderColor: dim(0.25), color: dim(0.7) }}>
                        KİLİDİ BIRAK
                      </button>
                    </>
                  ) : selectedId ? (
                    <div className="py-1 font-bold" style={{ color: MIL_RED }}>İZ KAYBI — hedef menzil dışında</div>
                  ) : (
                    <div className="py-1" style={{ color: dim(0.45) }}>Kilitlemek için ekranda bir hedefe veya listeden bir ize tıkla.</div>
                  )}
                </Section>

                <button onClick={() => { radarSweepFx(!weatherRadar); onWeatherRadar(!weatherRadar); }}
                  className="flex items-center justify-center gap-2 text-[9px] tracking-widest py-1.5 border transition-colors"
                  style={weatherRadar
                    ? { borderColor: '#00B0FF', color: '#00B0FF', background: 'rgba(0,176,255,0.1)' }
                    : { borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' }}>
                  <CloudRain className="w-3.5 h-3.5" /> HAVA RADARI {weatherRadar ? 'AÇIK' : 'KAPALI'}
                </button>
              </div>
            </div>

            {/* ── iz listesi ── */}
            <div className="mx-3 mb-2 border" style={{ borderColor: dim(0.2) }}>
              <div className="grid grid-cols-[52px_1fr_36px_48px_40px_40px_40px] gap-1 px-2 py-1 text-[8px] tracking-[0.15em]" style={{ color: dim(0.5), borderBottom: `1px solid ${dim(0.15)}`, background: dim(0.04) }}>
                <span>İZ</span><span>ÇAĞRI</span><span>SNF</span><span className="text-right">MSF</span><span className="text-right">KRT</span><span className="text-right">FL</span><span className="text-right">HIZ</span>
              </div>
              <div className="max-h-[132px] overflow-y-auto">
                {contacts.length === 0 && (
                  <div className="text-[9px] py-3 text-center" style={{ color: dim(0.45) }}>Menzilde temas yok. Haritayı kaydır veya menzili büyüt.</div>
                )}
                {contacts.slice(0, 60).map(k => {
                  const col = k.emergency ? EMERG : pal.kind[k.kind];
                  const isSel = k.id === selectedId;
                  return (
                    <button key={k.id} onClick={() => setSelectedId(isSel ? null : k.id)}
                      className="w-full grid grid-cols-[52px_1fr_36px_48px_40px_40px_40px] gap-1 px-2 py-[3px] text-[9px] text-left tabular-nums hover:bg-white/5"
                      style={isSel ? { background: dim(0.12), boxShadow: `inset 2px 0 0 ${col}` } : undefined}>
                      <span style={{ color: dim(0.55) }}>{k.track}</span>
                      <span className="truncate font-bold" style={{ color: col }}>{(k.f.callsign || '').trim() || '———'}</span>
                      <span style={{ color: col }}>{KIND_SHORT[k.kind]}</span>
                      <span className="text-right" style={{ color: dim(0.85) }}>{k.d.toFixed(0)}</span>
                      <span className="text-right" style={{ color: dim(0.85) }}>{pad3(k.b)}</span>
                      <span className="text-right" style={{ color: dim(0.85) }}>{flightLevel(k.f.alt)}</span>
                      <span className="text-right" style={{ color: dim(0.85) }}>{k.f.speed_knots ? Math.round(k.f.speed_knots) : '---'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="px-3 pb-2 flex justify-between text-[7.5px] tracking-wider" style={{ color: dim(0.4) }}>
              <span>KAYNAK: OpenSky / ADS-B · RainViewer</span>
              <span>MERKEZ = HARİTA MERKEZİ · MSF NM · FL = 100 ft</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
