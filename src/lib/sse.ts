export interface SSEEvent {
  readonly step: string;
  readonly status?: string;
  readonly text?: string;
  readonly message?: string;
  readonly viewport?: string;
  readonly screenshotData?: string;
  readonly extractionId?: string;
  readonly phase?: string;
  readonly startedAt?: string;
}

/**
 * Parse raw SSE text into structured events.
 * Handles the `data:` prefix and multi-line buffering.
 */
export function parseSSEEvents(text: string): readonly SSEEvent[] {
  const events: SSEEvent[] = [];
  const lines = text.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;

    const data = trimmed.slice(5).trim();
    if (!data || data === '[DONE]') continue;

    try {
      const parsed = JSON.parse(data) as SSEEvent;
      events.push(parsed);
    } catch {
      // Skip malformed JSON
    }
  }

  return events;
}
