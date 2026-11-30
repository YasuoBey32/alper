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

/* ── Tekil ping: sweep yeni bir hedefin üstünden geçince ── */
export function radarPing(military = false): void {
  if (muted) return;
  const e = ensureEngine();
  if (!e) return;
  const { ctx, master } = e;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = military ? 'square' : 'sine';
  const freq = military ? 1320 : 880;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t0 + 0.12);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(military ? 0.22 : 0.14, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (military ? 0.18 : 0.13));
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.2);
}

/* ── Askeri temas: sert "dın dın dın" üçlü alarm ── */
export function radarAlert(): void {
  if (muted) return;
  const e = ensureEngine();
  if (!e) return;
  const { ctx, master } = e;
  const base = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const t0 = base + i * 0.13;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1480, t0);
    osc.frequency.exponentialRampToValueAtTime(760, t0 + 0.09);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.2, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.12);
  }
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

/* ── Arka plan hacker ambient: dron + yavaş arpej, döngüsel ── */
export function startRadarAmbient(): void {
  const e = ensureEngine();
  if (!e) return;
  if (e.ambient) {
    // zaten çalışıyor — sesi geri aç
    const now = e.ctx.currentTime;
    e.ambient.gain.cancelScheduledValues(now);
    e.ambient.gain.linearRampToValueAtTime(muted ? 0 : 0.1, now + 0.6);
    return;
  }
  const { ctx, master } = e;
  const bed = ctx.createGain();
  bed.gain.value = 0.0001;
  bed.connect(master);

  // alçak dron
  const droneA = ctx.createOscillator();
  droneA.type = 'sawtooth';
  droneA.frequency.value = 55; // A1
  const droneB = ctx.createOscillator();
  droneB.type = 'sine';
  droneB.frequency.value = 82.4; // E2
  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.5;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 320;
  droneA.connect(droneGain);
  droneB.connect(droneGain);
  droneGain.connect(lp).connect(bed);
  droneA.start();
  droneB.start();

  // yavaş neon arpej (pentatonik)
  const notes = [220, 261.63, 329.63, 392, 329.63, 261.63];
  let step = 0;
  const arpTimer = window.setInterval(() => {
    if (muted) { step = (step + 1) % notes.length; return; }
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = notes[step % notes.length];
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.045, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    const dl = ctx.createDelay();
    dl.delayTime.value = 0.28;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    osc.connect(g);
    g.connect(bed);
    g.connect(dl);
    dl.connect(fb).connect(dl);
    dl.connect(bed);
    osc.start(t0);
    osc.stop(t0 + 1.0);
    step++;
  }, 620);

  const now = ctx.currentTime;
  bed.gain.linearRampToValueAtTime(muted ? 0 : 0.1, now + 1.2);

  e.ambient = bed;
  e.stopAmbient = () => {
    window.clearInterval(arpTimer);
    try { droneA.stop(); droneB.stop(); } catch { /* yok say */ }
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
