import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';

interface PreviewFrameProps {
  /** Sanitized, self-contained HTML. Rendered only through srcDoc in a fully sandboxed iframe. */
  readonly html: string;
  readonly title: string;
  /** Text in the frame's address pill. */
  readonly label: string;
  /** Extra controls on the right of the frame's bar. */
  readonly actions?: ReactNode;
  readonly dimmed?: boolean;
}

/** Pages are designed for a 1440px desktop viewport and scaled to the space they get. */
const PAGE_WIDTH = 1440;
const VIEW_HEIGHT = 900;

/**
 * The iframe keeps an empty `sandbox`: no scripts and no same-origin access, so
 * its content height cannot be read. It gets a fixed desktop viewport and scrolls inside.
 */
function ScaledPage({ html, title, fill = false }: { readonly html: string; readonly title: string; readonly fill?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 0.3, height: VIEW_HEIGHT });

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const scale = el.clientWidth / PAGE_WIDTH;
      setBox({ scale, height: fill && scale > 0 ? el.clientHeight / scale : VIEW_HEIGHT });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fill]);

  return (
    <div ref={wrapRef} className="w-full overflow-hidden" style={fill ? { height: '100%' } : { height: VIEW_HEIGHT * box.scale }}>
      <iframe
        title={title}
        sandbox=""
        srcDoc={html}
        style={{ width: PAGE_WIDTH, height: box.height, border: 0, transform: `scale(${box.scale})`, transformOrigin: 'top left' }}
      />
    </div>
  );
}

/** A page shown the way it would look in a browser: window bar, address pill, live content you can scroll. */
export function PreviewFrame({ html, title, label, actions, dimmed = false }: PreviewFrameProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  return (
    <>
      <div className="dc-browser">
        <div className="dc-browser-bar">
          <span className="dc-browser-dots" aria-hidden="true"><i /><i /><i /></span>
          <span className="dc-browser-address">{label}</span>
          <span className="flex items-center gap-0.5">
            {actions}
            <button type="button" onClick={() => setExpanded(true)} className="dc-icon-btn" aria-label={`Open ${title} full size`} title="Open full size">
              <Maximize2 size={13} />
            </button>
          </span>
        </div>
        <div className={`transition-opacity duration-300 ${dimmed ? 'opacity-40' : ''}`}>
          <ScaledPage html={html} title={title} />
        </div>
      </div>

      {/* In a portal: the column it sits in is transformed while it animates in, which would trap a fixed overlay */}
      {expanded && createPortal(
        <div role="dialog" aria-modal="true" aria-label={title} className="dc-lightbox" onClick={() => setExpanded(false)}>
          <div className="dc-browser dc-browser--full" onClick={(e) => e.stopPropagation()}>
            <div className="dc-browser-bar">
              <span className="dc-browser-dots" aria-hidden="true"><i /><i /><i /></span>
              <span className="dc-browser-address">{label}</span>
              <button type="button" onClick={() => setExpanded(false)} className="dc-icon-btn" aria-label="Close">
                <X size={14} />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <ScaledPage html={html} title={`${title}, full size`} fill />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
