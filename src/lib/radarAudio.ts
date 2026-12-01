'use client';

/*
 * ALPER RADAR — ses motoru.
 * Tüm sesler Web Audio ile sentezlenir; harici dosya yok, bu yüzden
 * kurulumda ağa ihtiyaç olmaz ve APK/standalone içinde de çalışır.
 *
 * Tek bir motor (singleton) paylaşılır: RADAR paneli masaüstü + mobil
 * olarak iki kez bindirilse bile ambient tek sefer çalar.
 *
 * Tarayıcı kuralı gereği ses ancak bir kullanıcı etkileşiminden sonra
 * başlayabilir (panel açma / düğmeye basma). Motor bunu kendi yönetir.
 */

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  ambient: GainNode | null;
  stopAmbient: (() => void) | null;
};

let engine: Engine | null = null;
let muted = false;
const STORAGE_KEY = 'alper-radar-muted';
const listeners = new Set<(m: boolean) => void>();

if (typeof window !== 'undefined') {
  try {
    muted = window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    /* storage kapalı olabilir */
  }
}

function ensureEngine(): Engine | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!engine) {
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    engine = { ctx, master, ambient: null, stopAmbient: null };
  }
  if (engine.ctx.state === 'suspended') {
    void engine.ctx.resume();
  }
  return engine;
}

export function isRadarMuted(): boolean {
  return muted;
}

export function subscribeRadarMute(fn: (m: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setRadarMuted(next: boolean): void {
  muted = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
  } catch {
    /* yok say */
  }
  if (engine) {
    const now = engine.ctx.currentTime;
    engine.master.gain.cancelScheduledValues(now);
    engine.master.gain.linearRampToValueAtTime(next ? 0 : 0.9, now + 0.25);
  }
  listeners.forEach(fn => fn(next));
}

export function toggleRadarMuted(): boolean {
  const e = ensureEngine(); // ilk dokunuşta audio context'i uyandır
  void e;
  setRadarMuted(!muted);
  return muted;
}

/*
 * Klasik denizaltı radar/sonar sesi: temiz, yüksek bir "piiiiing",
 * uzun su altı yankısı (sentetik reverb) ve hedeften dönen sönük yankı.
 */
let reverb: ConvolverNode | null = null;
function getReverb(ctx: AudioContext, master: GainNode): ConvolverNode {
  if (reverb && reverb.context === ctx) return reverb;
  const len = Math.floor(ctx.sampleRate * 6.5);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
  }
  reverb = ctx.createConvolver();
  reverb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.9;
  const dark = ctx.createBiquadFilter(); // karanlık, boğuk kuyruk
  dark.type = 'lowpass';
  dark.frequency.value = 2200;
  // uzak, tekrar eden yankılar (geniş bir boşlukta dönen ses)
  const far = ctx.createDelay(2.0);
  far.delayTime.value = 0.62;
  const farFb = ctx.createGain();
  farFb.gain.value = 0.48;
  const farTone = ctx.createBiquadFilter();
  farTone.type = 'lowpass';
  farTone.frequency.value = 1400;
  reverb.connect(dark).connect(wet).connect(master);
  wet.connect(far);
  far.connect(farTone).connect(farFb).connect(far);
  farFb.connect(master);
  return reverb;
}

function sonarPingAt(freq: number, level: number, decay: number, t0: number, dest?: AudioNode): void {
  const e = ensureEngine();
  if (!e) return;
  const { ctx, master } = e;
  const out = dest ?? master;
  const rv = getReverb(ctx, master);
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator(); // hafif metalik parlaklık
  const g2 = ctx.createGain();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc2.type = 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t0 + decay);
  // uğursuz gölge ton: yarım ses aşağıda, hafif titreşimli
  osc2.frequency.setValueAtTime(freq * 0.944, t0);
  osc2.frequency.exponentialRampToValueAtTime(freq * 0.88, t0 + decay);
  g2.gain.value = 0.35;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(level, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(level * 0.35, t0 + 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
  osc.connect(gain);
  osc2.connect(g2).connect(gain);
  gain.connect(out);
  gain.connect(rv);
  osc.start(t0); osc2.start(t0);
  osc.stop(t0 + decay + 0.05); osc2.stop(t0 + decay + 0.05);
}

function sonarPing(freq: number, level: number, decay: number): void {
  const e = ensureEngine();
  if (!e) return;
  sonarPingAt(freq, level, decay, e.ctx.currentTime);
}

/* ── Tekil ping: sweep bir hedefin üstünden geçince (sönük dönüş yankısı) ── */
export function radarPing(military = false): void {
  if (muted) return;
  sonarPing(military ? 1320 : 1175, military ? 0.11 : 0.08, 1.4);
}

/* ── Askeri temas: çift sonar pingi ── */
export function radarAlert(): void {
  if (muted) return;
  const e = ensureEngine();
  if (!e) return;
  const t = e.ctx.currentTime;
  sonarPingAt(1320, 0.16, 1.6, t);
  sonarPingAt(1320, 0.12, 1.8, t + 0.32);
}

/* ── Hava radarı aç/kapa: kısa süpürme sesi ── */
export function radarSweepFx(on: boolean): void {
  if (muted) return;
  const e = ensureEngine();
  if (!e) return;
  const { ctx, master } = e;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(on ? 220 : 620, t0);
  osc.frequency.exponentialRampToValueAtTime(on ? 740 : 180, t0 + 0.3);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 600;
  filter.Q.value = 6;
  osc.connect(filter).connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.36);
}

/* korku katmanı: her pingle gelen derin, kalp atışı gibi alçak darbe + ürpertici ince çığlık */
function dread(ctx: AudioContext, out: AudioNode): void {
  const t0 = ctx.currentTime;
  for (const [dt, lvl] of [[0, 0.32], [0.28, 0.22]] as [number, number][]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(58, t0 + dt);
    o.frequency.exponentialRampToValueAtTime(34, t0 + dt + 0.5);
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(lvl, t0 + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.6);
    o.connect(g).connect(out);
    o.start(t0 + dt); o.stop(t0 + dt + 0.65);
  }
  const w = ctx.createOscillator();
  const wg = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  w.type = 'sine';
  w.frequency.value = 2489; // ince, yüksek ve rahatsız edici
  lfo.frequency.value = 5.5;
  lg.gain.value = 18;
  lfo.connect(lg).connect(w.frequency);
  wg.gain.setValueAtTime(0.0001, t0 + 0.4);
  wg.gain.exponentialRampToValueAtTime(0.012, t0 + 1.4);
  wg.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.2);
  w.connect(wg).connect(out);
  const e = engine;
  if (e) wg.connect(getReverb(ctx, e.master));
  w.start(t0 + 0.4); lfo.start(t0 + 0.4);
  w.stop(t0 + 3.3); lfo.stop(t0 + 3.3);
}

/* ── Arka plan: su altı uğultusu + her tarama turunda ana sonar pingi ── */
export function startRadarAmbient(): void {
  const e = ensureEngine();
  if (!e) return;
  if (e.ambient) {
    const now = e.ctx.currentTime;
    e.ambient.gain.cancelScheduledValues(now);
    e.ambient.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.6);
    return;
  }
  const { ctx, master } = e;
  const bed = ctx.createGain();
  bed.gain.value = 0.0001;
  bed.connect(master);

  // derin su altı uğultusu (filtrelenmiş gürültü)
  const nLen = ctx.sampleRate * 2;
  const nb = ctx.createBuffer(1, nLen, ctx.sampleRate);
  const nd = nb.getChannelData(0);
  let lastN = 0;
  for (let i = 0; i < nLen; i++) { lastN = (lastN + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = lastN * 3.5; }
  const noise = ctx.createBufferSource();
  noise.buffer = nb;
  noise.loop = true;
  const nlp = ctx.createBiquadFilter();
  nlp.type = 'lowpass';
  nlp.frequency.value = 120;
  const ng = ctx.createGain();
  ng.gain.value = 0.09;
  noise.connect(nlp).connect(ng).connect(bed);
  noise.start();

  // ana sonar pingi: radar süpürmesiyle aynı tempoda (4 sn)
  const fire = () => { if (!muted) { sonarPingAt(880, 0.22, 3.6, ctx.currentTime, bed); dread(ctx, bed); } };
  fire();
  const pingTimer = window.setInterval(fire, 4000);

  const now = ctx.currentTime;
  bed.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.8);

  e.ambient = bed;
  e.stopAmbient = () => {
    window.clearInterval(pingTimer);
    try { noise.stop(); } catch { /* yok say */ }
  };
}

export function stopRadarAmbient(): void {
  if (!engine || !engine.ambient) return;
  const now = engine.ctx.currentTime;
  engine.ambient.gain.cancelScheduledValues(now);
  engine.ambient.gain.linearRampToValueAtTime(0, now + 0.5);
  const toStop = engine.stopAmbient;
  const bed = engine.ambient;
  engine.ambient = null;
  engine.stopAmbient = null;
  window.setTimeout(() => {
    toStop?.();
    try { bed.disconnect(); } catch { /* yok say */ }
  }, 600);
}
