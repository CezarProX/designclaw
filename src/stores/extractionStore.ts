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

    try {
      // Check extraction status first
      const statusResponse = await apiFetch(`/api/extract/${extractionId}/status`, {
        signal: abortController.signal,
      });

      if (!statusResponse.ok) {
        clearPersistedExtraction();
        return;
      }

      const statusData = await statusResponse.json() as {
        status: string;
        url: string;
        domain: string;
        model: ModelChoice;
      };

      // If extraction already errored out, don't resume
      if (statusData.status === 'error') {
        clearPersistedExtraction();
        return;
      }

      // Set initial state for reconnection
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
        designTagline: null,
        designDescription: null,
        enrichedPalette: null,
        error: null,
      });

      // Connect to SSE stream — it will replay completed state + send live events
      await connectToStream(extractionId, abortController);

    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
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
      designTagline: null,
      designDescription: null,
      enrichedPalette: null,
      extractionId: null,
      error: null,
    });
  },
}));

// ── SSE stream consumer (shared between start and resume) ──

async function connectToStream(
  extractionId: string,
  abortController: AbortController,
): Promise<void> {
  console.log('[SSE] Connecting to stream:', extractionId);
  const response = await apiFetch(`/api/extract/${extractionId}/stream`, {
    signal: abortController.signal,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: 'Stream failed' }));
    console.error('[SSE] Stream failed:', err);
    throw new Error(err.error || `HTTP ${response.status}`);
  }

  console.log('[SSE] Stream connected');

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    if (abortController.signal.aborted) return;

    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const lastNewline = buffer.lastIndexOf('\n');
    if (lastNewline === -1) continue;

    const complete = buffer.slice(0, lastNewline + 1);
    buffer = buffer.slice(lastNewline + 1);

    const events = parseSSEEvents(complete);
    if (events.length > 0) {
      console.log('[SSE] Parsed events:', events);
      processEvents(events);
    }
  }

  // Process remaining buffer
  if (buffer.trim()) {
    const remaining = parseSSEEvents(buffer);
    processEvents(remaining);
  }

  // Stream ended — finalize
  if (!abortController.signal.aborted) {
    const currentStatus = useExtractionStore.getState().status;
    if (currentStatus !== 'error') {
      useExtractionStore.setState({ status: 'done' });
      clearPersistedExtraction();
    }
  }
}

function processEvents(events: readonly import('@/lib/sse').SSEEvent[]): void {
  for (const event of events) {
    console.log('[SSE Event]', event);

    if (event.step === 'error') {
      console.log('[ERROR] Extraction failed');
      useExtractionStore.setState({ status: 'error', error: event.message || 'Unknown error' });
      clearPersistedExtraction();
      return;
    }

    if (event.step === 'chunk' && event.text) {
      useExtractionStore.setState((state) => ({ skillMd: state.skillMd + event.text }));
      continue;
    }

    if (event.step === 'complete' && event.extractionId) {
      useExtractionStore.setState({ extractionId: event.extractionId });
      clearPersistedExtraction();
      continue;
    }

    const stepName = event.step as ExtractionStepName;

    if (event.status === 'started') {
      const newStatus: ExtractionStatus = stepName === 'generation' ? 'generating' : 'extracting';
      useExtractionStore.setState((state) => ({
        status: newStatus,
        currentStep: stepName,
        steps: {
          ...state.steps,
          [stepName]: { status: 'started', startedAt: Date.now() },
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
}
