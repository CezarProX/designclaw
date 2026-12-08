import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { DesignSummary } from '@/components/DesignSummary';
import { ColorPalette } from '@/components/ColorPalette';
import { TypeScale } from '@/components/TypeScale';
import { SpacingShape } from '@/components/SpacingShape';
import { ComponentPreview } from '@/components/ComponentPreview';
import { SampleProof } from '@/components/SampleProof';
import { DesignGuidelines } from '@/components/DesignGuidelines';
import { OutputTabs } from '@/components/OutputTabs';
import { useHistoryStore } from '@/stores/historyStore';
import { useExtractionStore } from '@/stores/extractionStore';

export default function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useAnimatedNavigate();
  const { selectedExtraction, loading, fetchExtraction, clearSelected } = useHistoryStore();
  const { setUrl, setModel } = useExtractionStore();

  useEffect(() => {
    if (id) fetchExtraction(id);
    return () => clearSelected();
  }, [id, fetchExtraction, clearSelected]);

  if (loading || !selectedExtraction) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const {
    domain,
    url,
    model,
    status,
    skill_md,
    extracted_data,
    detected_patterns,
    design_tagline,
    design_description,
    enriched_palette,
    sample_html,
    screenshots,
  } = selectedExtraction;

  const desktopHeroUrl = screenshots.find((s) => s.viewport === 'desktopHero')?.publicUrl ?? null;
  const desktopUrl = screenshots.find((s) => s.viewport === 'desktop')?.publicUrl ?? null;
  const previewUrl = desktopHeroUrl ?? desktopUrl;
  const hasContent = skill_md && skill_md.trim().length > 0;
  const isFailed = status === 'error' || !hasContent;

  const handleBack = () => navigate('/');

  const handleReExtract = () => {
    setUrl(url);
    setModel(model as 'sonnet' | 'opus');
    navigate('/extract');
  };

  // ── Failed / incomplete extraction ──
  if (isFailed) {
    return (
      <div className="page-transition flex h-screen flex-col bg-white">
        <DetailHeader domain={domain} model={model} onBack={handleBack} />

        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
            <AlertCircle className="h-6 w-6 text-gray-400" />
          </div>

          <div className="space-y-2 text-center">
            <h2 className="text-lg font-semibold tracking-tight text-gray-900">
              Extraction incomplete
            </h2>
            <p className="max-w-sm text-sm font-normal tracking-tight text-gray-500">
              The extraction for <span className="font-medium text-gray-900">{domain}</span> didn&apos;t finish. Try again to generate the full design system.
            </p>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleReExtract}
              className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Re-extract
            </button>
            <button
              onClick={handleBack}
              className="rounded-full px-5 py-2.5 text-sm font-medium tracking-tight text-gray-500 transition-colors hover:text-gray-900"
            >
              Go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Full result layout ──
  return (
    <div className="page-transition flex h-screen flex-col bg-white">
      <DetailHeader
        domain={domain}
        model={model}
        onBack={handleBack}
        onReExtract={handleReExtract}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Left panel — design preview */}
        <div className="done-reveal-panel w-[42%] shrink-0 overflow-y-auto border-r done-divider border-gray-200/30 p-8">
          <div className="done-reveal-children space-y-12 max-w-md">
            <DesignSummary
              url={url}
              domain={domain}
              screenshot={null}
              screenshotUrl={previewUrl}
              data={extracted_data}
              patterns={detected_patterns}
              designTagline={design_tagline}
              designDescription={design_description}
            />

            {hasContent && <SampleProof extractionId={id ?? null} domain={domain} initialHtml={sample_html} />}

            {extracted_data && (
              <>
                <ColorPalette data={extracted_data} enrichedPalette={enriched_palette} />
                <TypeScale data={extracted_data} />
                <SpacingShape data={extracted_data} />
                <ComponentPreview
                  data={extracted_data}
                  domain={domain}
                  screenshot={null}
                  screenshotUrl={previewUrl}
                />
                <DesignGuidelines data={extracted_data} patterns={detected_patterns} />
              </>
            )}
          </div>
        </div>

        {/* Right panel — output tabs */}
        <div className="done-slide-in min-w-0 flex-1">
          <OutputTabs
            skillMd={skill_md ?? ''}
            domain={domain}
            extractionId={id ?? null}
          />
        </div>
      </div>
    </div>
  );
}

// ── Header ──
function DetailHeader({
  domain,
  model,
  onBack,
  onReExtract,
}: {
  readonly domain: string;
  readonly model: string;
  readonly onBack: () => void;
  readonly onReExtract?: () => void;
}) {
  return (
    <div className="px-4 pt-3 pb-1">
      <header className="mx-auto flex max-w-6xl items-center gap-3 rounded-2xl border border-gray-200/30 bg-white/80 backdrop-blur-sm px-4 py-2.5 shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <button
          onClick={onBack}
          className="rounded-md p-1 transition-colors text-gray-300 hover:text-gray-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <span className="lp-nav-brand">{domain}</span>
        <span className="text-xs font-normal tracking-tight text-gray-300">·</span>
        <span className="text-xs font-normal tracking-tight text-gray-400">{model === 'opus' ? 'Pro' : 'Fast'}</span>
        <div className="flex-1" />
        {onReExtract && (
          <button
            onClick={onReExtract}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200/50 px-2.5 py-1.5 text-xs font-normal tracking-tight text-gray-400 transition-colors hover:text-gray-900 hover:border-gray-300"
          >
            <RefreshCw className="h-3 w-3" />
            Re-extract
          </button>
        )}
        <span className="lp-nav-brand ml-3">Design Claw</span>
      </header>
    </div>
  );
}
