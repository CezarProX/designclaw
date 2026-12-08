import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertCircle, Loader2 } from 'lucide-react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { ProgressSteps } from '@/components/ProgressSteps';
import { DesignSummary } from '@/components/DesignSummary';
import { ColorPalette } from '@/components/ColorPalette';
import { TypeScale } from '@/components/TypeScale';
import { SpacingShape } from '@/components/SpacingShape';
import { ComponentPreview } from '@/components/ComponentPreview';
import { SampleProof } from '@/components/SampleProof';
import { DesignGuidelines } from '@/components/DesignGuidelines';
import { OutputTabs } from '@/components/OutputTabs';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { TypingMessage } from '@/components/TypingMessage';
import { useExtractionStore, getPersistedExtraction } from '@/stores/extractionStore';
import type { ModelChoice } from '@/types/extraction';

export default function ExtractPage() {
  const rawNavigate = useNavigate();
  const animatedNavigate = useAnimatedNavigate();
  const resumeAttempted = useRef(false);
  const {
    status,
    url,
    model,
    currentStep,
    steps,
    screenshots,
    skillMd,
    extractedData,
    detectedPatterns,
    designTagline,
    designDescription,
    enrichedPalette,
    extractionId,
    error,
    startExtraction,
    resumeExtraction,
    reset,
  } = useExtractionStore();

  useEffect(() => {
    // Already running or done — do nothing
    if (status !== 'idle') return;

    // If we have a URL set (from InputPage), start fresh extraction
    if (url) {
      startExtraction(url);
      return;
    }

    // No URL in store — check localStorage for an extraction to resume
    if (!resumeAttempted.current) {
      resumeAttempted.current = true;
      const persisted = getPersistedExtraction();
      if (persisted) {
        resumeExtraction(persisted.extractionId);
        return;
      }
    }

    // No URL and nothing to resume — go home
    rawNavigate('/');
  }, [url, status, rawNavigate, startExtraction, resumeExtraction]);

  if (!url && status === 'idle') return null;

  const domain = (() => {
    try { return new URL(url).hostname.replace(/^www\./, ''); }
    catch { return url || 'Resuming...'; }
  })();

  const isExtracting = status === 'extracting' || status === 'generating';
  const isDone = status === 'done';
  const isError = status === 'error';

  const handleBack = () => {
    reset();
    animatedNavigate('/');
  };

  // Helper: determine if screenshot is a URL (from replay) or base64
  const getScreenshotSrc = (value: string | null): string | null => {
    if (!value) return null;
    return value.startsWith('http') ? value : `data:image/png;base64,${value}`;
  };

  // ── Extracting state ──
  if (isExtracting) {
    const screenshotSrc = getScreenshotSrc(screenshots.desktopHero ?? screenshots.desktop);

    return (
      <div className="page-transition flex h-screen flex-col bg-white">
        <Header domain={domain} model={model} onBack={handleBack} url={url} showReextract={false} />

        <div className="flex flex-1 overflow-hidden">
          {/* Left: progress */}
          <div className={`flex flex-col items-center gap-6 overflow-auto border-r border-gray-200/30 p-8 ${skillMd ? 'w-1/2' : 'w-full justify-center'}`}>
            <div className="stagger-children w-full max-w-md space-y-6">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight text-gray-900">Extracting design DNA</h2>
                <p className="text-sm font-normal tracking-tight text-gray-600">{url}</p>
              </div>
              <ProgressSteps steps={steps} currentStep={currentStep} />

              {status === 'generating' && (
                <div style={{ animation: 'stagger-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
                  <TypingMessage />
                </div>
              )}

              {screenshotSrc && (
                <div className="overflow-hidden rounded-lg border border-border" style={{ animation: 'stagger-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
                  <img
                    src={screenshotSrc}
                    alt="Site preview"
                    className="w-full object-cover object-top"
                    style={{ maxHeight: 240 }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right: live preview (only shown when AI starts generating) */}
          {skillMd && (
            <div className="flex w-1/2 min-w-0 flex-col">
              <div className="border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  <span className="text-xs font-normal tracking-tight text-gray-600">
                    Writing your design blueprint...
                  </span>
                </div>
              </div>
              <div className="min-w-0 flex-1 overflow-hidden">
                <MarkdownEditor value={skillMd} readOnly={true} onChange={() => {}} autoScroll={true} />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (isError) {
    return (
      <div className="page-transition flex h-screen flex-col bg-white">
        <Header domain={domain} model={model} onBack={handleBack} url={url} showReextract={true} />
        <div className="stagger-children flex flex-1 flex-col items-center justify-center gap-4">
          <AlertCircle className="h-12 w-12 text-destructive" />
          <h2 className="text-lg font-semibold tracking-tight text-gray-900">Extraction Failed</h2>
          <p className="text-sm font-normal tracking-tight text-gray-600">{error}</p>
          <button
            onClick={handleBack}
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98]"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // ── Done state — two-panel layout (only if generation actually completed with content) ──
  if (isDone && skillMd.trim()) {
    const previewImage = screenshots.desktopHero ?? screenshots.desktop;
    const isPreviewUrl = previewImage?.startsWith('http') ?? false;

    return (
      <div className="page-transition flex h-screen flex-col bg-white">
        <Header domain={domain} model={model} onBack={handleBack} url={url} showReextract={true} />

        <div className="flex flex-1 overflow-hidden">
          {/* Left panel — design preview */}
          <div className="done-reveal-panel w-[42%] shrink-0 overflow-y-auto border-r done-divider border-gray-200/30 p-8">
            <div className="done-reveal-children space-y-12 max-w-md">
              <DesignSummary
                url={url}
                domain={domain}
                screenshot={isPreviewUrl ? null : previewImage}
                screenshotUrl={isPreviewUrl ? previewImage : undefined}
                data={extractedData}
                patterns={detectedPatterns}
                designTagline={designTagline}
                designDescription={designDescription}
              />

              <SampleProof extractionId={extractionId} domain={domain} />

              {extractedData && (
                <>
                  <ColorPalette data={extractedData} enrichedPalette={enrichedPalette} />
                  <TypeScale data={extractedData} />
                  <SpacingShape data={extractedData} />
                  <ComponentPreview
                    data={extractedData}
                    domain={domain}
                    screenshot={isPreviewUrl ? null : previewImage}
                    screenshotUrl={isPreviewUrl ? previewImage : undefined}
                  />
                  <DesignGuidelines data={extractedData} patterns={detectedPatterns} />
                </>
              )}
            </div>
          </div>

          {/* Right panel — output tabs */}
          <div className="done-slide-in min-w-0 flex-1">
            <OutputTabs
              skillMd={skillMd}
              domain={domain}
              extractionId={extractionId}
            />
          </div>
        </div>
      </div>
    );
  }

  return null;
}

// ── Header component ──
function Header({
  domain,
  model,
  onBack,
  url,
  showReextract = false,
}: {
  readonly domain: string;
  readonly model: ModelChoice;
  readonly onBack: () => void;
  readonly url: string;
  readonly showReextract?: boolean;
}) {
  const { reset, setUrl, setModel } = useExtractionStore();

  const handleReextract = () => {
    reset();
    setUrl(url);
    setModel(model);
  };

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
        {showReextract && (
          <button
            onClick={handleReextract}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200/50 px-2.5 py-1.5 text-xs font-normal tracking-tight text-gray-400 transition-colors hover:text-gray-900 hover:border-gray-300"
          >
            <ArrowLeft className="h-3 w-3 rotate-180" />
            Re-extract
          </button>
        )}
        <span className="lp-nav-brand ml-3">Design Claw</span>
      </header>
    </div>
  );
}
