'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Code2, Globe, Send, Mail, ShieldCheck, Cpu, Terminal, LineChart } from 'lucide-react';

const Github = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor"><path d="M12 .5C5.73.5.5 5.73.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.12 3.05.74.81 1.18 1.84 1.18 3.1 0 4.43-2.69 5.4-5.26 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" /></svg>
);
const Instagram = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
);

/*
 * GELİŞTİRİCİ — the developer card. Replaces the upstream token / support
 * buttons in the header. Info from https://www.yusufalper.com.tr
 */
export const DEVELOPER = {
  name: 'Yusuf Alper',
  title: 'Siber Güvenlik & Donanım Ar-Ge',
  tagline: 'Görünmeyeni gören, frekansı okuyan, sistemi saldırgandan önce anlayan bir zihin.',
  bio: 'Bursa doğumlu. 2017’den beri yazılım, siber güvenlik ve RF donanım üzerine çalışıyor. Kali Linux ile yetkili sızma testleri, ESP32-S3 ve CC1101 ile Sub-GHz / 2.4 GHz sinyal analizi yapıyor. Afyon Kocatepe Üniversitesi Uluslararası Ticaret ve Finansman öğrencisi.',
  photo: '/dev/yusuf-alper.webp',
  website: 'https://www.yusufalper.com.tr',
  github: 'https://github.com/YasuoBey32',
  instagram: 'https://www.instagram.com/yyusufalp32',
  telegram: 'https://t.me/yyusufalp32',
  email: 'yusuf571tr@gmail.com',
  stats: [
    { v: '2017', k: 'Yazılıma ilk adım' },
    { v: '30', k: 'Resmi sertifika' },
    { v: '9', k: 'Programlama dili' },
    { v: '4', k: 'Donanım projesi' },
  ],
  skills: ['Kali Linux', 'ESP32-S3', 'CC1101 Sub-GHz', 'Python', 'C / C++', 'Java', 'Kotlin', 'JavaScript', 'PHP', 'Sızma Testi', 'RF Analizi'],
};

const AREAS = [
  { Icon: ShieldCheck, label: 'Siber Güvenlik' },
  { Icon: Cpu, label: 'RF & Donanım Ar-Ge' },
  { Icon: Terminal, label: 'Yazılım Geliştirme' },
  { Icon: LineChart, label: 'Ticaret & Finans' },
];

export default function DeveloperPanel({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const links = [
    { href: DEVELOPER.website, Icon: Globe, label: 'yusufalper.com.tr' },
    { href: DEVELOPER.github, Icon: Github, label: 'GitHub' },
    { href: DEVELOPER.instagram, Icon: Instagram, label: 'Instagram' },
    { href: DEVELOPER.telegram, Icon: Send, label: 'Telegram' },
    { href: `mailto:${DEVELOPER.email}`, Icon: Mail, label: 'E-posta' },
  ];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`pointer-events-auto glass-panel px-3 py-1.5 flex items-center gap-2 text-[9px] font-mono tracking-widest hover:opacity-80 transition-opacity border-[var(--gold-primary)]/40 bg-[var(--gold-primary)]/10 ${compact ? '' : 'ml-3'}`}
        title="Geliştirici"
      >
        <Code2 className="w-3 h-3 text-[var(--gold-primary)]" />
        <span className="text-[var(--gold-primary)] font-bold">{compact ? 'DEV' : 'GELİŞTİRİCİ'}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[1000] flex items-center justify-center pointer-events-auto px-4"
            onClick={() => setOpen(false)}
          >
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#05070A] border border-[var(--gold-primary)]/30 shadow-[0_0_60px_rgba(var(--gold-rgb),0.15)] font-mono"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-primary)] bg-black/40">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-[var(--gold-primary)]" />
                  <h2 className="text-xs font-bold text-white tracking-[0.3em]">GELİŞTİRİCİ</h2>
                </div>
                <button onClick={() => setOpen(false)} className="p-1 hover:bg-white/10 rounded" aria-label="Kapat">
                  <X className="w-4 h-4 text-[var(--text-muted)] hover:text-white" />
                </button>
              </div>

              <div className="p-5">
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={DEVELOPER.photo} alt={DEVELOPER.name} className="w-20 h-20 object-cover border border-[var(--gold-primary)]/50 shadow-[0_0_20px_rgba(var(--gold-rgb),0.25)]" />
                  <div className="min-w-0">
                    <div className="text-lg font-bold text-white tracking-[0.15em]">{DEVELOPER.name.toUpperCase()}</div>
                    <div className="text-[11px] text-[var(--gold-primary)] tracking-wider">{DEVELOPER.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-1 flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--gold-primary)] animate-pulse" /> Aktif Ar-Ge
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-[11px] leading-relaxed text-white/80 italic">“{DEVELOPER.tagline}”</p>
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">{DEVELOPER.bio}</p>

                <div className="grid grid-cols-4 gap-2 mt-4">
                  {DEVELOPER.stats.map(s => (
                    <div key={s.k} className="border border-[var(--border-primary)] bg-white/[0.02] p-2 text-center">
                      <div className="text-base font-bold text-[var(--gold-primary)]">{s.v}</div>
                      <div className="text-[8.5px] text-[var(--text-muted)] leading-tight mt-0.5">{s.k}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4">
                  {AREAS.map(({ Icon, label }) => (
                    <div key={label} className="flex items-center gap-2 text-[10.5px] text-white/80 border border-[var(--border-secondary)] px-2 py-1.5">
                      <Icon className="w-3.5 h-3.5 text-[var(--gold-primary)]" /> {label}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 mt-4">
                  {DEVELOPER.skills.map(s => (
                    <span key={s} className="text-[9px] px-2 py-0.5 border border-[var(--gold-primary)]/25 text-[var(--gold-primary)]/90 bg-[var(--gold-primary)]/[0.06]">{s}</span>
                  ))}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-1.5">
                  {links.map(({ href, Icon, label }) => (
                    <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-2.5 px-3 py-2 text-[11px] text-white/85 border border-[var(--border-primary)] hover:border-[var(--gold-primary)]/60 hover:bg-[var(--gold-primary)]/10 hover:text-white transition-colors">
                      <Icon className="w-3.5 h-3.5 text-[var(--gold-primary)]" /> {label}
                    </a>
                  ))}
                </div>

                <p className="mt-5 text-[9px] text-[var(--text-muted)] leading-relaxed">
                  ALPER, açık kaynak OSIRIS projesi (simplifaisoul, MIT Lisansı) temel alınarak Yusuf Alper tarafından kişiselleştirilmiştir.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
