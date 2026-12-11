import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { ThinkingOrb } from 'thinking-orbs';
import { apiFetch } from '@/lib/api';
import { PreviewFrame } from '@/components/PreviewFrame';

interface SampleProofProps {
  readonly extractionId: string | null;
  readonly domain: string;
  /** Sample stored with the extraction, if one was built before. */
  readonly initialHtml?: string | null;
  /** True when the extraction has a design kit (the page is then built from the whole kit). */
  readonly fromKit?: boolean;
}

/**
 * The proof: a new page for an unrelated product, written by AI from the kit alone.
 * Built once on request, stored with the extraction, and shown from storage afterwards.
 */
export function SampleProof({ extractionId, domain, initialHtml, fromKit = false }: SampleProofProps) {
  const [html, setHtml] = useState<string | null>(initialHtml ?? null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHtml(initialHtml ?? null);
    setStatus('idle');
    setError(null);
  }, [extractionId, initialHtml]);

  const build = useCallback(async (regenerate: boolean) => {
    if (!extractionId) return;
    setStatus('loading');
    setError(null);
    try {
      const response = await apiFetch(`/api/sample/${extractionId}`, { method: 'POST', body: JSON.stringify({ regenerate }) });
      const body = (await response.json().catch(() => ({}))) as { html?: string; error?: string };
      if (!response.ok || !body.html) throw new Error(body.error || 'Could not build the page.');
      setHtml(body.html);
      setStatus('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the page.');
      setStatus('error');
    }
  }, [extractionId]);

  if (!extractionId) return null;
  const loading = status === 'loading';
  const source = fromKit ? 'kit' : 'SKILL.md';

  return (
    <section className="rs-section">
      <header className="dc-card-head">
        <div>
          <h3 className="dc-card-title">A new site, built from this {source}</h3>
          <p className="dc-card-sub">A different product, written by AI with nothing but the {source}. If it feels like {domain}, the {source} works.</p>
        </div>
      </header>

      {html ? (
        <PreviewFrame
          html={html}
          title={`New page in the style of ${domain}`}
          label={`new site · ${source}`}
          dimmed={loading}
          actions={(
            <button type="button" onClick={() => build(true)} disabled={loading} className="dc-icon-btn" aria-label="Build another page" title="Build another page">
              {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            </button>
          )}
        />
      ) : (
        <div className="dc-empty">
          {loading ? (
            <>
              <ThinkingOrb state="composing" size={64} aria-label="Building" />
              <p className="dc-empty-title">Building the page</p>
              <p className="dc-card-sub">Usually one to three minutes. You can keep reading the files.</p>
            </>
          ) : (
            <>
              <p className="dc-empty-title">See the {source} at work</p>
              <p className="dc-card-sub">One extra AI call, one to three minutes. It is saved with this extraction.</p>
              <button type="button" onClick={() => build(false)} className="dc-solid-btn">
                <Sparkles size={14} />
                Build a page
              </button>
            </>
          )}
        </div>
      )}

      {status === 'error' && error && <p role="alert" className="mt-3 text-xs tracking-tight text-red-400">{error}</p>}
    </section>
  );
}
