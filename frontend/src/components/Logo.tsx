import React from 'react';

interface LogoProps {
  size?: number;
  lightText?: boolean;
  showTagline?: boolean;
}

export function Logo({ size = 36, lightText = true, showTagline = false }: LogoProps) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_4px_14px_rgba(37,99,235,0.35)]"
      >
        <defs>
          <linearGradient id="ciq-logo-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0A0F24" />
            <stop offset="100%" stopColor="#141C3A" />
          </linearGradient>
          <linearGradient id="ciq-logo-accent" x1="12" y1="52" x2="52" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="55%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id="ciq-logo-bars" x1="20" y1="46" x2="46" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#ciq-logo-bg)" />
        <rect x="1" y="1" width="62" height="62" rx="15" stroke="url(#ciq-logo-accent)" strokeOpacity="0.55" strokeWidth="1.5" />
        <path d="M23 21V18.5C23 13.8056 27.0294 10 32 10C36.9706 10 41 13.8056 41 18.5V21" stroke="#38BDF8" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M15 21H49L46.5 49.5C46.25 52.05 44.1 54 41.54 54H22.46C19.9 54 17.75 52.05 17.5 49.5L15 21Z" fill="#0F172A" fillOpacity="0.88" stroke="url(#ciq-logo-accent)" strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="22" y="38" width="4.5" height="9" rx="1.5" fill="#38BDF8" />
        <rect x="29.75" y="32" width="4.5" height="15" rx="1.5" fill="#6366F1" />
        <rect x="37.5" y="27" width="4.5" height="20" rx="1.5" fill="url(#ciq-logo-bars)" />
        <path d="M21 33L29.5 26.5L34.5 29L43.5 21.5" stroke="#22D3EE" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M38.5 21.5H43.5V26.5" stroke="#22D3EE" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="leading-tight">
        <div className={`text-lg font-extrabold tracking-tight ${lightText ? 'text-white' : 'text-slate-900'}`}>
          Commerce<span className="text-cyan-400">IQ</span>
        </div>
        {showTagline && (
          <div className="text-[11px] font-medium text-slate-400">Customer Intelligence Platform</div>
        )}
      </div>
    </div>
  );
}
