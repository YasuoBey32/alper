/* ALPER mark — a hex shield with a fedora-brimmed "A" and a crosshair. */
export default function AlperLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
      <path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" />
      <path d="M32 9.5 51.5 20.8v22.4L32 54.5 12.5 43.2V20.8Z" strokeOpacity="0.35" strokeWidth="1" />
      {/* fedora */}
      <path d="M17 24.5c5-2 25-2 30 0" strokeWidth="2.6" />
      <path d="M23 24c.6-4.4 2.6-7 4.6-7 1.5 0 2.6.9 4.4.9s2.9-.9 4.4-.9c2 0 4 2.6 4.6 7" fill="currentColor" fillOpacity="0.9" />
      {/* A */}
      <path d="M24 46 32 28l8 18M27.3 39h9.4" strokeWidth="2.6" strokeLinecap="round" />
      {/* crosshair ticks */}
      <path d="M32 0v5M32 59v5M0 32h5M59 32h5" strokeWidth="1.4" strokeOpacity="0.7" />
    </svg>
  );
}
