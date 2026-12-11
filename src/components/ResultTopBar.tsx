import { useState } from 'react';
import { TransitionLink } from '@/components/TransitionLink';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { BrandMark } from '@/components/BrandLogo';

/* Top bar of the extract and result screens, in three balanced zones so nothing is
   stranded at the far edges of a wide screen:
     left   back + logo (both lead home)
     centre the site being worked on, with its mode
     right  the action (Re-extract)
   Same glass slab as the chat bar on the home page. */

interface ResultTopBarProps {
  readonly domain: string;
  readonly model: string;
  readonly onBack: () => void;
  readonly onReExtract?: () => void;
  /** The site's own icon URL, captured during the crawl (`meta.favicon`). */
  readonly icon?: string | null;
}

/** Only http(s) URLs or inline images: the value comes from the crawled site, so nothing else is trusted. */
function safeIconUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/^data:image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|webp|gif|jpeg);/i.test(raw)) return raw;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/** The site's icon: the captured one, then /favicon.ico on the site, then its initial. */
function SiteIcon({ domain, icon }: { readonly domain: string; readonly icon?: string | null }) {
  const host = domain.replace(/^www\./, '');
  const candidates = [safeIconUrl(icon), safeIconUrl(`https://${domain}/favicon.ico`)]
    .filter((u, i, all): u is string => !!u && all.indexOf(u) === i);
  const key = `${domain}|${icon ?? ''}`;
  const [failed, setFailed] = useState<{ key: string; count: number }>({ key, count: 0 });
  const count = failed.key === key ? failed.count : 0;
  const src = candidates[count];

  if (!src) return <span className="rt-site-icon rt-site-icon--mono" aria-hidden="true">{(host.charAt(0) || '?').toUpperCase()}</span>;
  return (
    <span className="rt-site-icon" aria-hidden="true">
      <img
        key={src}
        src={src}
        alt=""
        width={28}
        height={28}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => setFailed({ key, count: count + 1 })}
      />
    </span>
  );
}

export function ResultTopBar({ domain, model, onBack, onReExtract, icon }: ResultTopBarProps) {
  const detailed = model === 'opus';

  return (
    <div className="rt-wrap">
      <header className="rt-bar">
        <div className="rt-left">
          <button type="button" onClick={onBack} className="rt-icon" aria-label="Back">
            <ArrowLeft aria-hidden="true" />
          </button>
          <span className="rt-divider" aria-hidden="true" />
          <TransitionLink to="/" className="rt-brand" aria-label="Design Claw home">
            <BrandMark size={26} />
            <span className="rt-brand-word">Design Claw</span>
          </TransitionLink>
        </div>

        <div className="rt-site" title={domain}>
          <SiteIcon domain={domain} icon={icon} />
          <span className="rt-site-name">{domain}</span>
          <span className="rt-mode" data-mode={detailed ? 'opus' : 'sonnet'}>{detailed ? 'Detailed' : 'Fast'}</span>
        </div>

        <div className="rt-right">
          {onReExtract && (
            <button type="button" onClick={onReExtract} className="rt-action" aria-label="Re-extract">
              <RefreshCw aria-hidden="true" />
              <span>Re-extract</span>
            </button>
          )}
        </div>
      </header>
    </div>
  );
}
