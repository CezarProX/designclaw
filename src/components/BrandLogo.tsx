import { useId } from 'react';

/* Design Claw logo: three claw marks set into a top-lit glass tile, made of the same
   material as the chat bar and the Beta badge: a dark slab, a diagonal sheen, a lit top
   edge, a floor reflection and the chat bar's gradient hairline. The marks are white
   glass with a soft shadow under them, centred on their real outline. */

const CLAW = 'M4.31 20.32 4.40 19.71 4.56 19.13 4.74 18.55 4.93 17.97 5.12 17.40 5.31 16.82 5.50 16.25 5.70 15.68 5.90 15.11 6.10 14.54 6.30 13.97 6.50 13.40 6.71 12.83 6.92 12.27 7.14 11.70 7.35 11.14 7.57 10.57 7.79 10.01 8.01 9.45 8.23 8.89 8.46 8.33 8.70 7.77 8.94 7.22 9.27 6.69 9.27 6.69 9.47 7.41 9.58 8.09 9.65 8.76 9.69 9.42 9.69 10.06 9.67 10.70 9.62 11.32 9.54 11.94 9.44 12.54 9.30 13.14 9.14 13.72 8.95 14.29 8.73 14.85 8.48 15.41 8.20 15.95 7.89 16.48 7.56 17.00 7.19 17.51 6.80 18.01 6.38 18.50 5.93 18.98 5.45 19.45 4.93 19.90 4.31 20.32Z M8.79 20.13 8.93 19.40 9.14 18.70 9.36 18.00 9.59 17.31 9.82 16.62 10.05 15.93 10.29 15.24 10.53 14.55 10.77 13.86 11.01 13.17 11.26 12.49 11.50 11.80 11.75 11.12 12.01 10.43 12.26 9.75 12.52 9.07 12.78 8.39 13.04 7.71 13.31 7.03 13.58 6.35 13.85 5.67 14.12 5.00 14.41 4.33 14.78 3.68 14.78 3.68 14.94 4.52 15.01 5.32 15.04 6.10 15.03 6.88 14.99 7.64 14.93 8.39 14.84 9.14 14.72 9.87 14.57 10.59 14.39 11.30 14.18 12.00 13.95 12.69 13.68 13.37 13.39 14.04 13.07 14.70 12.72 15.35 12.34 15.99 11.94 16.62 11.50 17.23 11.04 17.84 10.55 18.44 10.02 19.02 9.46 19.59 8.79 20.13Z M14.31 20.32 14.40 19.71 14.56 19.13 14.74 18.55 14.93 17.97 15.12 17.40 15.31 16.82 15.50 16.25 15.70 15.68 15.90 15.11 16.10 14.54 16.30 13.97 16.50 13.40 16.71 12.83 16.92 12.27 17.14 11.70 17.35 11.14 17.57 10.57 17.79 10.01 18.01 9.45 18.23 8.89 18.46 8.33 18.70 7.77 18.94 7.22 19.27 6.69 19.27 6.69 19.47 7.41 19.58 8.09 19.65 8.76 19.69 9.42 19.69 10.06 19.67 10.70 19.62 11.32 19.54 11.94 19.44 12.54 19.30 13.14 19.14 13.72 18.95 14.29 18.73 14.85 18.48 15.41 18.20 15.95 17.89 16.48 17.56 17.00 17.19 17.51 16.80 18.01 16.38 18.50 15.93 18.98 15.45 19.45 14.93 19.90 14.31 20.32Z';

export function BrandMark({ size = 24, className }: { readonly size?: number; readonly className?: string }) {
  const raw = useId();
  const id = raw.replace(/:/g, '');
  const u = (k: string) => `url(#${id}${k})`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A3A41" />
          <stop offset="0.45" stopColor="#1E1E23" />
          <stop offset="1" stopColor="#0F0F12" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0.55">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="0.22" stopColor="#FFFFFF" stopOpacity="0.07" />
          <stop offset="0.42" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}f`} cx="0.5" cy="1.15" r="0.7">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="0.3" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="0.85" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF80D6" />
          <stop offset="0.3" stopColor="#A080FF" />
          <stop offset="0.55" stopColor="#60C4FF" />
          <stop offset="0.78" stopColor="#96E4A0" />
          <stop offset="1" stopColor="#FFD678" />
        </linearGradient>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.6" stopColor="#ECECF1" />
          <stop offset="1" stopColor="#B9B9C3" />
        </linearGradient>
        <filter id={`${id}d`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.45" /></filter>
        <filter id={`${id}g`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.1" /></filter>
        <clipPath id={`${id}c`}><rect width="24" height="24" rx="7" /></clipPath>
      </defs>
      <g clipPath={u('c')}>
        <rect width="24" height="24" fill={u('b')} />
        <rect width="24" height="24" fill={u('f')} />
        <path d={CLAW} fill="#FFFFFF" opacity="0.22" filter={u('g')} />
        <path d={CLAW} fill="#000000" opacity="0.55" transform="translate(0 0.55)" filter={u('d')} />
        <path d={CLAW} fill={u('m')} />
        <rect width="24" height="24" fill={u('s')} />
      </g>
      <rect x="0.3" y="0.3" width="23.4" height="23.4" rx="6.7" fill="none" stroke={u('h')} strokeWidth="0.6" />
      <rect x="0.25" y="0.25" width="23.5" height="23.5" rx="6.75" fill="none" stroke={u('r')} strokeWidth="0.5" opacity="0.5" />
    </svg>
  );
}

/** Mark + wordmark. `lg` is the landing-page size. Inline-flex on a 1-line box so it centres on any bar. */
export function BrandLogo({ size = 'md', className = '' }: { readonly size?: 'md' | 'lg'; readonly className?: string }) {
  return (
    <span className={`dc-brand dc-brand--${size} ${className}`.trim()}>
      <BrandMark size={size === 'lg' ? 32 : 24} />
      <span className="dc-brand-word">Design Claw</span>
    </span>
  );
}
