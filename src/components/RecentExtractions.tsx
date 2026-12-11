import { useEffect } from 'react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useHistoryStore } from '@/stores/historyStore';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Globe } from 'lucide-react';

export function RecentExtractions() {
  const navigate = useAnimatedNavigate();
  const { extractions, fetchHistory } = useHistoryStore();

  useEffect(() => {
    fetchHistory(1);
  }, [fetchHistory]);

  if (extractions.length === 0) return null;

  const recent = extractions.slice(0, 6);

  return (
    <div className="w-full">
      <ScrollArea className="w-full">
        <div className="flex gap-3 pb-2">
          {recent.map((extraction, i) => (
            <button
              key={extraction.id}
              onClick={() => navigate(`/history/${extraction.id}`)}
              className="group flex w-40 shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-background transition-all hover:shadow-[0_12px_24px_-8px_rgba(0,0,0,0.08)] hover:border-border hover:-translate-y-1 active:scale-[0.98] active:translate-y-0"
              style={{
                opacity: 0,
                animation: `stagger-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) ${0.3 + i * 0.06}s forwards`,
              }}
            >
              {extraction.thumbnailUrl ? (
                <div className="h-20 w-full overflow-hidden bg-muted">
                  <img
                    src={extraction.thumbnailUrl}
                    alt={extraction.domain}
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
              ) : (
                <div className="flex h-20 w-full items-center justify-center bg-muted">
                  <Globe className="h-6 w-6 text-muted-foreground/50" />
                </div>
              )}
              <div className="px-2.5 py-2">
                <p className="truncate text-xs font-medium tracking-tight text-foreground">{extraction.domain}</p>
                <p className="text-[10px] font-normal tracking-tight text-muted-foreground">
                  {new Date(extraction.created_at).toLocaleDateString()}
                </p>
              </div>
            </button>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
