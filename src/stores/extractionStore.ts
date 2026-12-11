import { create } from 'zustand';
import { parseSSEEvents } from '@/lib/sse';
import { apiFetch } from '@/lib/api';
import type {
  ExtractionStatus,
  ExtractionStepName,
  ModelChoice,
  StepState,
  ExtractedDesignData,
  DetectedPatterns,
  EnrichedPalette,
} from '@/types/extraction';
import type { KitPhase } from '@/lib/generationProgress';

// ── localStorage persistence for session recovery ──

const STORAGE_KEY = 'designclaw_active_extraction';

interface PersistedExtraction {
  readonly extractionId: string;
  readonly url: string;
  readonly model: ModelChoice;
  readonly startedAt: number;
}

function persistActiveExtraction(data: PersistedExtraction): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable — non-critical
  }
}

function clearPersistedExtraction(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // non-critical
  }
}

export function getPersistedExtraction(): PersistedExtraction | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedExtraction;
    // Expire persisted extractions older than 30 minutes
    if (Date.now() - parsed.startedAt > 30 * 60 * 1000) {
      clearPersistedExtraction();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// ── Module-level abort controller ──

let activeAbortController: AbortController | null = null;

// ── Store ──

interface ExtractionStore {
  readonly status: ExtractionStatus;
  readonly url: string;
  readonly model: ModelChoice;
  readonly currentStep: ExtractionStepName | null;
  readonly steps: Readonly<Record<ExtractionStepName, StepState>>;
  readonly screenshots: {
    readonly desktopHero: string | null;
    readonly desktop: string | null;
    readonly tablet: string | null;
    readonly mobile: string | null;
  };
  readonly extractedData: ExtractedDesignData | null;
  readonly detectedPatterns: DetectedPatterns | null;
  readonly skillMd: string;
  /** Which of the two kit calls the server is running (null until it says). */
  readonly kitPhase: KitPhase | null;
  readonly designTagline: string | null;
  readonly designDescription: string | null;
  readonly enrichedPalette: EnrichedPalette | null;
  readonly extractionId: string | null;
  readonly error: string | null;

  setUrl: (url: string) => void;
  setModel: (model: ModelChoice) => void;
  setSkillMd: (md: string) => void;
  startExtraction: (url: string) => Promise<void>;
  resumeExtraction: (extractionId: string) => Promise<void>;
  reset: () => void;
}

const initialSteps: Record<ExtractionStepName, StepState> = {
  screenshots: { status: 'pending' },
  source: { status: 'pending' },
  computed: { status: 'pending' },
  patterns: { status: 'pending' },
  generation: { status: 'pending' },
};

export const useExtractionStore = create<ExtractionStore>((set, get) => ({
  status: 'idle',
  url: '',
  model: 'sonnet',
  currentStep: null,
  steps: { ...initialSteps },
  screenshots: { desktopHero: null, desktop: null, tablet: null, mobile: null },
  extractedData: null,
  detectedPatterns: null,
  skillMd: '',
  kitPhase: null,
  designTagline: null,
  designDescription: null,
  enrichedPalette: null,
  extractionId: null,
  error: null,

  setUrl: (url) => set({ url }),
  setModel: (model) => set({ model }),
  setSkillMd: (skillMd) => set({ skillMd }),

  startExtraction: async (url: string) => {
    const { model } = get();

    // Abort any in-flight extraction
    if (activeAbortController) {
      activeAbortController.abort();
    }
    const abortController = new AbortController();
    activeAbortController = abortController;

    set({
      status: 'extracting',
      url,
      currentStep: null,
      steps: { ...initialSteps },
      screenshots: { desktopHero: null, desktop: null, tablet: null, mobile: null },
      extractedData: null,
      detectedPatterns: null,
      skillMd: '',
      kitPhase: null,
      designTagline: null,
      designDescription: null,
      enrichedPalette: null,
      extractionId: null,
      error: null,
    });

    try {
      // Step 1: POST to start the background job
      console.log('[Extract] Starting extraction:', url, model);
      const startResponse = await apiFetch('/api/extract', {
        method: 'POST',
        body: JSON.stringify({ url, model }),
        signal: abortController.signal,
      });

      if (!startResponse.ok) {
        const err = await startResponse.json().catch(() => ({ error: 'Request failed' }));
        console.error('[Extract] POST failed:', err);
        throw new Error(err.error || `HTTP ${startResponse.status}`);
      }

      const { extractionId } = await startResponse.json() as { extractionId: string };
      console.log('[Extract] Got extractionId:', extractionId);
      set({ extractionId });

      // Persist to localStorage for session recovery
      persistActiveExtraction({
        extractionId,
        url,
        model,
        startedAt: Date.now(),
      });

      // Step 2: Connect to SSE stream for live events
      await connectToStream(extractionId, abortController);

    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const message = error instanceof Error ? error.message : 'Unknown error';
      set({ status: 'error', error: message });
      clearPersistedExtraction();
    } finally {
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
    }
  },

  resumeExtraction: async (extractionId: string) => {
    // Abort any in-flight extraction
    if (activeAbortController) {
      activeAbortController.abort();
    }
    const abortController = new AbortController();
    activeAbortController = abortController;

    // Claim the id right away, so the page knows which extraction it is showing
    set({ extractionId, error: null });

    try {
      const statusResponse = await apiFetch(`/api/extract/${extractionId}/status`, {
        signal: abortController.signal,
      });

      if (!statusResponse.ok) {
        clearPersistedExtraction();
        set({ status: 'error', error: 'This extraction no longer exists.' });
        return;
      }

      const statusData = await statusResponse.json() as {
        status: string;
        error?: string | null;
        url: string;
        domain: string;
        model: ModelChoice;
      };

      if (statusData.status === 'error') {
        clearPersistedExtraction();
        set({
          status: 'error',
          url: statusData.url,
          model: statusData.model,
          error: statusData.error || 'The extraction failed.',
        });
        return;
      }

      // Set initial state for reconnection; the stream replays everything done so far
      set({
        status: statusData.status === 'done' ? 'done' : statusData.status === 'generating' ? 'generating' : 'extracting',
        url: statusData.url,
        model: statusData.model,
        extractionId,
        currentStep: null,
        steps: { ...initialSteps },
        screenshots: { desktopHero: null, desktop: null, tablet: null, mobile: null },
        extractedData: null,
        detectedPatterns: null,
        skillMd: '',
        kitPhase: null,
        designTagline: null,
        designDescription: null,
        enrichedPalette: null,
        error: null,
      });

      await connectToStream(extractionId, abortController);

    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const message = error instanceof Error ? error.message : 'Unknown error';
      set({ status: 'error', error: message });
      clearPersistedExtraction();
    } finally {
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
    }
  },

  reset: () => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    clearPersistedExtraction();
    set({
      status: 'idle',
      url: '',
      currentStep: null,
      steps: { ...initialSteps },
      screenshots: { desktopHero: null, desktop: null, tablet: null, mobile: null },
      extractedData: null,
      detectedPatterns: null,
      skillMd: '',
      kitPhase: null,
      designTagline: null,
      designDescription: null,
      enrichedPalette: null,
      extractionId: null,
      error: null,
    });
  },
}));

// ── SSE stream consumer (shared between start and resume) ──

/** How the server ended one SSE connection. */
type StreamOutcome = 'complete' | 'error' | 'ended';

const MAX_RECONNECTS = 5;
const RECONNECT_DELAY_MS = 1500;

/**
 * Follow an extraction until the server says it is complete or failed.
 * A connection that closes without either (proxy hiccup, server restart) is
 * NOT a finished extraction: reconnect, and the server replays the progress.
 */
async function connectToStream(
  extractionId: string,
  abortController: AbortController,
): Promise<void> {
  for (let attempt = 0; attempt <= MAX_RECONNECTS; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, RECONNECT_DELAY_MS));
      if (abortController.signal.aborted) return;
      // The replay resends the whole text so far; start it from empty
      useExtractionStore.setState({ skillMd: '' });
    }

    const outcome = await streamOnce(extractionId, abortController);
    if (abortController.signal.aborted) return;

    if (outcome === 'complete') {
      useExtractionStore.setState({ status: 'done' });
      clearPersistedExtraction();
      return;
    }
    if (outcome === 'error') return;
  }

  throw new Error('Lost the connection to this extraction. Refresh the page to reconnect.');
}

/** One SSE connection: apply its events and report how it ended. */
async function streamOnce(
  extractionId: string,
  abortController: AbortController,
): Promise<StreamOutcome> {
  const response = await apiFetch(`/api/extract/${extractionId}/stream`, {
    signal: abortController.signal,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: 'Stream failed' }));
    throw new Error(err.error || `HTTP ${response.status}`);
  }
  if (!response.body) throw new Error('Stream failed');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let outcome: StreamOutcome = 'ended';

  const apply = (text: string) => {
    const result = processEvents(parseSSEEvents(text));
    if (result !== 'ended') outcome = result;
  };

  try {
    while (outcome === 'ended') {
      if (abortController.signal.aborted) return 'ended';

      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lastNewline = buffer.lastIndexOf('\n');
      if (lastNewline === -1) continue;

      apply(buffer.slice(0, lastNewline + 1));
      buffer = buffer.slice(lastNewline + 1);
    }
    if (outcome === 'ended' && buffer.trim()) apply(buffer);
  } catch (error: unknown) {
    // A dropped connection mid-read is handled like a clean early close: reconnect
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return 'ended';
  } finally {
    reader.cancel().catch(() => {});
  }

  return outcome;
}

function processEvents(events: readonly import('@/lib/sse').SSEEvent[]): StreamOutcome {
  for (const event of events) {

    if (event.step === 'error') {
      useExtractionStore.setState({ status: 'error', error: event.message || 'Unknown error' });
      clearPersistedExtraction();
      return 'error';
    }

    if (event.step === 'chunk' && event.text) {
      useExtractionStore.setState((state) => ({ skillMd: state.skillMd + event.text }));
      continue;
    }

    if (event.step === 'complete' && event.extractionId) {
      useExtractionStore.setState({ extractionId: event.extractionId });
      return 'complete';
    }

    if (event.step === 'kitPhase') {
      if (event.phase === 'foundation' || event.phase === 'guide') useExtractionStore.setState({ kitPhase: event.phase });
      continue;
    }

    const stepName = event.step as ExtractionStepName;

    if (event.status === 'started') {
      // The server knows when generation really began; a reconnect must not restart the clock
      const serverStart = stepName === 'generation' && event.startedAt ? Date.parse(event.startedAt) : NaN;
      const newStatus: ExtractionStatus = stepName === 'generation' ? 'generating' : 'extracting';
      useExtractionStore.setState((state) => ({
        status: newStatus,
        currentStep: stepName,
        steps: {
          ...state.steps,
          [stepName]: { status: 'started', startedAt: Number.isFinite(serverStart) ? serverStart : Date.now() },
        },
      }));
    }

    if (event.status === 'done') {
      useExtractionStore.setState((state) => ({
        steps: {
          ...state.steps,
          [stepName]: {
            ...state.steps[stepName],
            status: 'done',
            completedAt: Date.now(),
          },
        },
      }));
    }

    // Handle AI-generated tagline
    if (event.step === 'tagline' && event.status === 'done') {
      const evt = event as unknown as Record<string, unknown>;
      useExtractionStore.setState({
        designTagline: (evt.tagline as string) ?? null,
        designDescription: (evt.description as string) ?? null,
      });
    }

    // Handle AI-generated color palette
    if (event.step === 'colorPalette' && event.status === 'done') {
      const evt = event as unknown as Record<string, unknown>;
      useExtractionStore.setState({
        enrichedPalette: (evt.enrichedPalette as EnrichedPalette) ?? null,
      });
    }

    // Handle extracted data
    if (event.step === 'data' && event.status === 'done') {
      const evt = event as unknown as Record<string, unknown>;
      useExtractionStore.setState({
        extractedData: (evt.extractedData as ExtractedDesignData) ?? null,
        detectedPatterns: (evt.detectedPatterns as DetectedPatterns) ?? null,
      });
    }

    // Handle screenshot data (base64 from live, or URL from replay)
    if (event.status === 'progress' && event.viewport) {
      const viewport = event.viewport as 'desktopHero' | 'desktop' | 'tablet' | 'mobile';
      const screenshotValue = event.screenshotData || (event as unknown as Record<string, unknown>).screenshotUrl as string || null;
      if (screenshotValue) {
        useExtractionStore.setState((state) => ({
          screenshots: {
            ...state.screenshots,
            [viewport]: screenshotValue,
          },
        }));
      }
    }
  }
  return 'ended';
}
