import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ArrowRight, Loader2 } from 'lucide-react';
import type { ModelChoice } from '@/types/extraction';

interface UrlInputProps {
  readonly onSubmit: (url: string, model: ModelChoice) => void;
  readonly loading?: boolean;
}

export function UrlInput({ onSubmit, loading = false }: UrlInputProps) {
  const [url, setUrl] = useState('');
  const [model, setModel] = useState<ModelChoice>('sonnet');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    let normalizedUrl = url.trim();
    if (!normalizedUrl) return;

    // Add protocol if missing
    if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    try {
      new URL(normalizedUrl);
      onSubmit(normalizedUrl, model);
    } catch {
      // Invalid URL — could show toast, but the browser validation handles it
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit(e);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl space-y-4">
      <div className="flex items-center gap-2 rounded-full border border-border bg-card p-2 shadow-lg transition-shadow focus-within:shadow-xl focus-within:ring-2 focus-within:ring-primary/20">
        <Input
          type="url"
          placeholder="https://example.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
          className="flex-1 border-0 bg-transparent text-lg shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/50"
        />
        <Button
          type="submit"
          size="icon"
          disabled={loading || !url.trim()}
          className="h-10 w-10 shrink-0 rounded-full"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowRight className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Model toggle */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setModel('sonnet')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            model === 'sonnet'
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-muted-foreground hover:text-foreground'
          }`}
        >
          Fast (about 5 minutes)
        </button>
        <button
          type="button"
          onClick={() => setModel('opus')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            model === 'opus'
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-muted-foreground hover:text-foreground'
          }`}
        >
          Detailed (10 to 12 minutes)
        </button>
      </div>
    </form>
  );
}
