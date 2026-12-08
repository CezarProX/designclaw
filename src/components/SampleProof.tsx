import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Loader2, Maximize2, RefreshCw, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface SampleProofProps {
  readonly extractionId: string | null;
  readonly domain: string;
  /** Sample stored with the extraction, if one was built before. */
  readonly initialHtml?: string | null;
}

/** The sample is designed for a 1440px desktop viewport and scaled to fit. */
const PAGE_WIDTH = 1440;
const PAGE_HEIGHT = 2200;

/**
 * Model-written HTML derived from a third-party site: rendered only through
 * srcDoc in a fully sandboxed iframe (no scripts, no same-origin access).
 */
function SampleFrame({ html, title }: { readonly html: string; readonly title: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / PAGE_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="w-full overflow-hidden" style={{ height: PAGE_HEIGHT * scale }}>
      <iframe
        title={title}
        sandbox=""
        srcDoc={html}
        style={{
          width: PAGE_WIDTH,
          height: PAGE_HEIGHT,
          border: 0,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
    </div>
  );
}

export function SampleProof({ extractionId, domain, initialHtml }: SampleProofProps) {
  const [html, setHtml] = useState<string | null>(initialHtml ?? null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setHtml(initialHtml ?? null);
    setStatus('idle');
    setError(null);
  }, [extractionId, initialHtml]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const build = useCallback(async (regenerate: boolean) => {
    if (!extractionId) return;
    setStatus('loading');
    setError(null);
    try {
      const response = await apiFetch(`/api/sample/${extractionId}`, {
        method: 'POST',
        body: JSON.stringify({ regenerate }),
      });
      const body = (await response.json().catch(() => ({}))) as { html?: string; error?: string };
      if (!response.ok || !body.html) throw new Error(body.error || 'Could not build the sample.');
      setHtml(body.html);
      setStatus('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the sample.');
      setStatus('error');
    }
  }, [extractionId]);

  if (!extractionId) return null;
  const loading = status === 'loading';

  return (
    <section className="space-y-4 border-t border-gray-100 pt-10">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-widest text-gray-400">Built from this SKILL.md</p>
          <p className="text-sm font-normal tracking-tight text-gray-500">
            A new page for a different product, written by AI from the file alone. If it looks like it belongs to {domain}, the skill works.
          </p>
        </div>
        {html && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => build(true)}
              disabled={loading}
              aria-label="Build another sample"
              title="Build another sample"
              className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="View sample larger"
              title="View larger"
              className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        )}
      </div>

      {html ? (
        <div className={`overflow-hidden rounded-xl border border-gray-200/70 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <SampleFrame html={html} title={`Sample page in the style of ${domain}`} />
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-gray-200 p-5">
          <button
            type="button"
            onClick={() => build(false)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98] disabled:opacity-60"
          >
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading ? 'Building the sample…' : 'Build a sample page'}
          </button>
          <p className="text-xs font-normal tracking-tight text-gray-400">
            {loading ? 'Usually takes about a minute.' : 'Uses one extra AI call, about a minute.'}
          </p>
        </div>
      )}

      {status === 'error' && error && (
        <p role="alert" className="text-xs font-normal tracking-tight text-red-600">{error}</p>
      )}

      {expanded && html && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sample page"
          className="fixed inset-0 z-50 flex flex-col bg-black/60 p-6 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between pb-3">
            <p className="text-sm font-medium tracking-tight text-white">Sample built from the SKILL.md of {domain}</p>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close"
              className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
          <div
            className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto rounded-xl bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <SampleFrame html={html} title={`Sample page in the style of ${domain}, large view`} />
          </div>
        </div>
      )}
    </section>
  );
}
