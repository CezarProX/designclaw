import { useState, useRef, useCallback, useId } from 'react';
import { Copy, Download, Check, Loader2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { downloadMarkdown } from '@/lib/download';
import { parseSSEEvents } from '@/lib/sse';
import { apiFetch } from '@/lib/api';

type TabId = 'skill' | 'design';

interface OutputTabsProps {
  readonly skillMd: string;
  readonly domain: string;
  readonly extractionId: string | null;
}

function ActionButton({
  onClick,
  children,
}: {
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-xs font-medium text-gray-700 transition-all hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98] active:-translate-y-0.5"
    >
      {children}
    </button>
  );
}

export function OutputTabs({ skillMd, domain, extractionId }: OutputTabsProps) {
  const [activeTab, setActiveTab] = useState<TabId>('skill');
  const [copied, setCopied] = useState(false);

  // Narrative (DESIGN.md) state
  const [narrativeMd, setNarrativeMd] = useState('');
  const [narrativeStatus, setNarrativeStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeContent = activeTab === 'skill' ? skillMd : narrativeMd;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const suffix = activeTab === 'skill' ? 'skill' : 'design';
    const filename = `${domain.replace(/[^a-zA-Z0-9.-]/g, '-')}-${suffix}.md`;
    downloadMarkdown(activeContent, filename);
  };

  const generateNarrative = useCallback(async () => {
    if (!extractionId || narrativeStatus === 'loading') return;

    // Abort previous if any
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setNarrativeMd('');
    setNarrativeStatus('loading');
    setNarrativeError(null);

    try {
      const response = await apiFetch(`/api/narrative/${extractionId}`, {
        method: 'POST',
        signal: controller.signal,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(err.error || `HTTP ${response.status}`);
      }

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        if (controller.signal.aborted) return;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lastNewline = buffer.lastIndexOf('\n');
        if (lastNewline === -1) continue;

        const complete = buffer.slice(0, lastNewline + 1);
        buffer = buffer.slice(lastNewline + 1);

        const events = parseSSEEvents(complete);
        for (const event of events) {
          if (event.step === 'chunk' && event.text) {
            setNarrativeMd((prev) => prev + event.text);
          }
          if (event.step === 'error') {
            throw new Error(event.message || 'Generation failed');
          }
          if (event.step === 'complete') {
            setNarrativeStatus('done');
          }
        }
      }

      // Process remaining buffer
      if (buffer.trim()) {
        const remaining = parseSSEEvents(buffer);
        for (const event of remaining) {
          if (event.step === 'chunk' && event.text) {
            setNarrativeMd((prev) => prev + event.text);
          }
          if (event.step === 'complete') {
            setNarrativeStatus('done');
          }
        }
      }

      // If stream ended without a 'complete' event but we have partial content,
      // the connection was likely dropped — show error with retry option
      setNarrativeStatus((s) => {
        if (s !== 'done' && s === 'loading') {
          setNarrativeError('Generation stopped unexpectedly. Click retry to continue.');
          return 'error';
        }
        return s;
      });
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const message = err instanceof Error ? err.message : 'Unknown error';
      setNarrativeStatus('error');
      setNarrativeError(message);
    }
  }, [extractionId, narrativeStatus]);

  const handleTabClick = (tab: TabId) => {
    setActiveTab(tab);
    if (tab === 'design' && narrativeStatus === 'idle') {
      generateNarrative();
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      {/* Header with tabs */}
      <div className="border-b border-gray-200/30">
        <div className="flex items-center justify-between px-6 py-4">
          {/* Tab buttons */}
          <TabBar activeTab={activeTab} onTabClick={handleTabClick} narrativeLoading={narrativeStatus === 'loading'} />

          {/* Toolbar: Copy/Download */}
          <div className="flex items-center gap-2">
            <ActionButton onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </ActionButton>
            <ActionButton onClick={handleDownload}>
              <Download size={14} />
              .md
            </ActionButton>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          {activeTab === 'skill' && (
            <motion.div
              key="skill"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="h-full"
            >
              <MarkdownEditor value={skillMd} readOnly={true} onChange={() => {}} />
            </motion.div>
          )}

          {activeTab === 'design' && (
            <motion.div
              key="design"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="h-full"
            >
              {narrativeStatus === 'idle' && (
                <div className="flex h-full items-center justify-center">
                  <button
                    onClick={generateNarrative}
                    className="inline-flex items-center gap-2 rounded-lg bg-foreground px-5 py-2.5 text-sm font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98]"
                  >
                    <Sparkles size={14} />
                    Generate DESIGN.md
                  </button>
                </div>
              )}

              {narrativeStatus === 'loading' && !narrativeMd && (
                <div className="flex h-full flex-col items-center justify-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  <span className="text-xs font-normal tracking-tight text-gray-500">
                    Generating design system reference...
                  </span>
                </div>
              )}

              {narrativeMd && (
                <MarkdownEditor value={narrativeMd} readOnly={true} onChange={() => {}} autoScroll={narrativeStatus === 'loading'} />
              )}

              {narrativeStatus === 'error' && (
                <div className="flex h-full flex-col items-center justify-center gap-3">
                  <span className="text-sm font-medium tracking-tight text-gray-900">
                    Generation failed
                  </span>
                  <span className="text-xs font-normal tracking-tight text-gray-500">
                    {narrativeError}
                  </span>
                  <button
                    onClick={() => { setNarrativeStatus('idle'); generateNarrative(); }}
                    className="mt-2 rounded-lg bg-foreground px-4 py-2 text-xs font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98]"
                  >
                    Retry
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const TABS: readonly { readonly id: TabId; readonly label: string; readonly hint: string }[] = [
  { id: 'skill', label: 'SKILL.md', hint: 'Feed this to your AI coding tool' },
  { id: 'design', label: 'DESIGN.md', hint: 'Human-readable design reference' },
];

function TabBar({
  activeTab,
  onTabClick,
  narrativeLoading,
}: {
  readonly activeTab: TabId;
  readonly onTabClick: (tab: TabId) => void;
  readonly narrativeLoading: boolean;
}) {
  const layoutGroupId = useId();

  return (
    <LayoutGroup id={layoutGroupId}>
      <div className="flex items-center gap-1 rounded-xl bg-gray-100/60 p-1">
        {TABS.map(({ id, label, hint }) => (
          <motion.button
            layout="position"
            key={id}
            type="button"
            onClick={() => onTabClick(id)}
            className={`
              relative rounded-lg px-3 py-1.5 text-sm font-semibold tracking-tight transition-colors duration-200
              ${activeTab === id ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'}
            `}
          >
            {activeTab === id && (
              <motion.div
                layoutId={`tab-pill-${layoutGroupId}`}
                className="absolute inset-0 rounded-lg border border-gray-200/60 bg-white shadow-sm"
                transition={{ type: 'spring', stiffness: 500, damping: 35 }}
              />
            )}
            <span className="relative z-10 inline-flex items-center">
              {id === 'design' && narrativeLoading && <Loader2 size={12} className="mr-1.5 animate-spin" />}
              {label}
              <span
                className={`
                  overflow-hidden whitespace-nowrap text-[11px] font-normal text-gray-400
                  transition-[max-width,opacity,margin] duration-300 ease-out
                  ${activeTab === id ? 'ml-1.5 max-w-[18rem] opacity-100' : 'ml-0 max-w-0 opacity-0'}
                `}
              >
                {hint}
              </span>
            </span>
          </motion.button>
        ))}
      </div>
    </LayoutGroup>
  );
}
