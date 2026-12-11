import { useEffect, useRef } from 'react';
import { ResultTopBar } from '@/components/ResultTopBar';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { ThinkingOrb } from 'thinking-orbs';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { ProgressSteps } from '@/components/ProgressSteps';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { GenerationStatus } from '@/components/GenerationStatus';
import { useExtractionStore, getPersistedExtraction } from '@/stores/extractionStore';
import type { ModelChoice } from '@/types/extraction';

/** One orb state per stage, so the animation changes as the work does. */
const ORB_STATE: Record<string, 'searching' | 'connecting' | 'solving' | 'weaving' | 'composing' | 'shaping' | 'working'> = {
  screenshots: 'searching',
  source: 'connecting',
  computed: 'solving',
  patterns: 'weaving',
  generation: 'composing',
};

export default function ExtractPage() {
  const rawNavigate = useNavigate();
  const animatedNavigate = useAnimatedNavigate();
  const { id: routeId } = useParams<{ id: string }>();
  const resumedId = useRef<string | null>(null);
  const leaving = useRef(false);
  const {
    status,
    url,
    model,
    currentStep,
    steps,
    screenshots,
    skillMd,
    kitPhase,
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
    if (leaving.current) return;

    // /extract/:id — follow that extraction (a refresh lands here too)
    if (routeId) {
      if (extractionId === routeId || resumedId.current === routeId) return;
      resumedId.current = routeId;
      resumeExtraction(routeId);
      return;
    }

    if (status !== 'idle') return;

    // A URL set by InputPage starts a fresh extraction
    if (url) {
      startExtraction(url);
      return;
    }

    // Older links to /extract: pick the persisted extraction back up
    const persisted = getPersistedExtraction();
    if (persisted) {
      rawNavigate(`/extract/${persisted.extractionId}`, { replace: true });
      return;
    }

    rawNavigate('/');
  }, [routeId, url, status, extractionId, rawNavigate, startExtraction, resumeExtraction]);

  // Once the server hands out an id, put it in the address bar so a refresh resumes this run
  useEffect(() => {
    if (routeId || !extractionId || leaving.current) return;
    if (status !== 'extracting' && status !== 'generating') return;
    rawNavigate(`/extract/${extractionId}`, { replace: true });
  }, [routeId, extractionId, status, rawNavigate]);

  // A finished extraction is shown by the saved-result page: one layout, loaded from storage.
  useEffect(() => {
    if (status !== 'done' || !extractionId || leaving.current) return;
    leaving.current = true;
    rawNavigate(`/history/${extractionId}`, { replace: true });
    reset();
  }, [status, extractionId, rawNavigate, reset]);

  // Reconnecting after a refresh: the status check is in flight
  if (routeId && (status === 'idle' || status === 'done')) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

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
      <div className="page-transition flex h-screen flex-col bg-background">
        <Header domain={domain} model={model} onBack={handleBack} url={url} showReextract={false} />

        <div className="flex flex-1 overflow-hidden">
          {/* Left: progress */}
          <div className={`flex flex-col items-center gap-6 overflow-auto border-r border-border p-8 ${skillMd ? 'w-1/2' : 'w-full justify-center'}`}>
            <div className="stagger-children w-full max-w-md space-y-6">
              <div className="flex items-center gap-4">
                <ThinkingOrb state={ORB_STATE[currentStep ?? 'screenshots'] ?? 'working'} size={64} aria-label="Working" />
                <div className="min-w-0 space-y-1">
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">Extracting design DNA</h2>
                  <p className="truncate text-sm font-normal tracking-tight text-muted-foreground">{url}</p>
                </div>
              </div>
              <ProgressSteps steps={steps} currentStep={currentStep} />

              {status === 'generating' && (
                <GenerationStatus model={model} startedAt={steps.generation.startedAt} text={skillMd} phase={kitPhase} />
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
                  <ThinkingOrb state="composing" size={20} aria-hidden="true" />
                  <span className="text-xs font-normal tracking-tight text-muted-foreground">
                    Writing your design kit...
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
      <div className="page-transition flex h-screen flex-col bg-background">
        <Header domain={domain} model={model} onBack={handleBack} url={url} showReextract={true} />
        <div className="stagger-children flex flex-1 flex-col items-center justify-center gap-4">
          <AlertCircle className="h-12 w-12 text-destructive" />
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Extraction Failed</h2>
          <p className="text-sm font-normal tracking-tight text-muted-foreground">{error}</p>
          <button
            onClick={handleBack}
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium tracking-tight text-background transition-all hover:bg-foreground/90 active:scale-[0.98]"
          >
            Try Again
          </button>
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
  const navigate = useNavigate();
  const { reset, setUrl, setModel, extractedData } = useExtractionStore();

  const handleReextract = () => {
    reset();
    setUrl(url);
    setModel(model);
    navigate('/extract');
  };

  return (
    <ResultTopBar domain={domain} model={model} onBack={onBack} onReExtract={showReextract ? handleReextract : undefined} icon={extractedData?.meta?.favicon} />
  );
}
