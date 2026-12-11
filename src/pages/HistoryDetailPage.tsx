import { useEffect, useState } from 'react';
import { ResultTopBar } from '@/components/ResultTopBar';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { Showcase } from '@/components/Showcase';
import { KitFiles, KitRail, kitFilesOf } from '@/components/KitPanel';
import '@/styles/result.css';
import { useHistoryStore } from '@/stores/historyStore';
import { useExtractionStore } from '@/stores/extractionStore';

export default function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useAnimatedNavigate();
  const rawNavigate = useNavigate();
  const { selectedExtraction, loading, fetchExtraction, clearSelected } = useHistoryStore();
  const { setUrl, setModel } = useExtractionStore();
  const [tab, setTab] = useState<'overview' | 'files'>('overview');
  const [activeFile, setActiveFile] = useState('SKILL.md');

  useEffect(() => {
    if (id) fetchExtraction(id);
    return () => clearSelected();
  }, [id, fetchExtraction, clearSelected]);

  // Still running: show the live progress, not an "incomplete" result
  const inProgress = selectedExtraction?.id === id
    && (selectedExtraction?.status === 'extracting' || selectedExtraction?.status === 'generating');
  useEffect(() => {
    if (inProgress && id) rawNavigate(`/extract/${id}`, { replace: true });
  }, [inProgress, id, rawNavigate]);

  if (loading || !selectedExtraction || inProgress) {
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
    kit,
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
      <div className="dc-screen page-transition">
        <DetailHeader domain={domain} model={model} onBack={handleBack} icon={extracted_data?.meta?.favicon} />

        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <AlertCircle className="h-6 w-6 text-muted-foreground/80" />
          </div>

          <div className="space-y-2 text-center">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Extraction incomplete
            </h2>
            <p className="max-w-sm text-sm font-normal tracking-tight text-muted-foreground">
              The extraction for <span className="font-medium text-foreground">{domain}</span> didn&apos;t finish. Try again to generate the full design system.
            </p>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleReExtract}
              className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium tracking-tight text-background transition-all hover:bg-foreground/90 active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Re-extract
            </button>
            <button
              onClick={handleBack}
              className="rounded-full px-5 py-2.5 text-sm font-medium tracking-tight text-muted-foreground transition-colors hover:text-foreground"
            >
              Go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Full result layout ──
  const files = kitFilesOf(kit ?? null, skill_md ?? '', domain);
  const fileCount = Object.keys(files).filter((n) => !n.startsWith('exports/')).length;
  const openFile = (name: string) => { setActiveFile(name); setTab('files'); };

  return (
    <div className="dc-screen page-transition">
      <DetailHeader domain={domain} model={model} onBack={handleBack} onReExtract={handleReExtract} icon={extracted_data?.meta?.favicon} />

      <div className="rs-body">
        <main className="rs-main">
          <div className="rs-tabs" role="tablist" aria-label="Result">
            <button type="button" role="tab" aria-selected={tab === 'overview'} data-active={tab === 'overview' || undefined} onClick={() => setTab('overview')}>Overview</button>
            <button type="button" role="tab" aria-selected={tab === 'files'} data-active={tab === 'files' || undefined} onClick={() => setTab('files')}>
              Files <span>{fileCount}</span>
            </button>
          </div>

          {tab === 'overview' ? (
            <div className="rs-scroll dc-scroll">
              <Showcase
                extractionId={id ?? null}
                url={url}
                domain={domain}
                previewUrl={previewUrl}
                data={extracted_data}
                patterns={detected_patterns}
                tagline={design_tagline}
                description={design_description}
                palette={enriched_palette}
                kit={kit ?? null}
                sampleHtml={sample_html ?? null}
              />
            </div>
          ) : (
            <KitFiles files={files} active={activeFile} onSelect={setActiveFile} />
          )}
        </main>

        <KitRail kit={kit ?? null} skillMd={skill_md ?? ''} domain={domain} onOpenFile={openFile} />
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
  icon,
}: {
  readonly domain: string;
  readonly model: string;
  readonly onBack: () => void;
  readonly onReExtract?: () => void;
  readonly icon?: string | null;
}) {
  return (
    <ResultTopBar domain={domain} model={model} onBack={onBack} onReExtract={onReExtract} icon={icon} />
  );
}
