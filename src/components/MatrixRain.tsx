'use client';
import { useEffect, useRef } from 'react';

/* Matrix-style code rain for the splash and the background of panels. */
export default function MatrixRain({ className = '', opacity = 0.35, color = '#00FF9C' }: { className?: string; opacity?: number; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const chars = 'アイウエオカキクケコサシスセソタチツテトﾊﾋﾌﾍﾎ0123456789ABCDEF<>/{}$#ALPER'.split('');
    const fs = 14;
    let cols = 0, drops: number[] = [], raf = 0, last = 0;
    const resize = () => {
      cv.width = cv.offsetWidth; cv.height = cv.offsetHeight;
      cols = Math.ceil(cv.width / fs);
      drops = Array.from({ length: cols }, () => Math.random() * -50);
    };
    resize();
    window.addEventListener('resize', resize);
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 45) return; last = t;
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.font = `${fs}px JetBrains Mono, monospace`;
      for (let i = 0; i < cols; i++) {
        const ch = chars[(Math.random() * chars.length) | 0];
        const y = drops[i] * fs;
        ctx.fillStyle = Math.random() > 0.975 ? '#FF1744' : (Math.random() > 0.9 ? '#E6FFF2' : color);
        ctx.fillText(ch, i * fs, y);
        if (y > cv.height && Math.random() > 0.975) drops[i] = 0;
        drops[i]++;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [color]);
  return <canvas ref={ref} className={`absolute inset-0 w-full h-full pointer-events-none ${className}`} style={{ opacity }} />;
}
