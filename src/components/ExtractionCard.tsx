import { useNavigate } from 'react-router-dom';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Globe, Trash2, ArrowUpRight } from 'lucide-react';

interface ExtractionCardProps {
  readonly id: string;
  readonly domain: string;
  readonly url: string;
  readonly model: string;
  readonly status: string;
  readonly createdAt: string;
  readonly thumbnailUrl: string | null;
  readonly index: number;
  readonly onDelete: (id: string) => void;
}

const IN_PROGRESS = new Set(['extracting', 'generating']);

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ExtractionCard({
  id,
  domain,
  url,
  model,
  status,
  createdAt,
  thumbnailUrl,
  index,
  onDelete,
}: ExtractionCardProps) {
  const navigate = useNavigate();
  const running = IN_PROGRESS.has(status);
  const failed = status === 'error';
  // A running extraction opens its live progress, not an unfinished result
  const open = () => navigate(running ? `/extract/${id}` : `/history/${id}`);

  return (
    <article className="hx-card" style={{ animationDelay: `${Math.min(index, 11) * 45}ms` }}>
      <button type="button" className="hx-card-link" onClick={open} aria-label={`Open ${domain}`}>
        <div className="hx-thumb">
          {thumbnailUrl ? (
            <img src={thumbnailUrl} alt="" loading="lazy" decoding="async" />
          ) : (
            <div className="hx-thumb-empty"><Globe aria-hidden="true" /></div>
          )}
        </div>

        <div className="hx-info">
          <div style={{ minWidth: 0 }}>
            <p className="hx-domain">{domain}</p>
            <p className="hx-meta">
              <span>{model === 'opus' ? 'Detailed' : 'Fast'}</span>
              <span className="hx-dot" aria-hidden="true">·</span>
              <span>{formatDate(createdAt)}</span>
            </p>
          </div>
          {running && <span className="hx-status hx-status--live"><i aria-hidden="true" />In progress</span>}
          {failed && <span className="hx-status hx-status--failed"><i aria-hidden="true" />Failed</span>}
        </div>
      </button>

      <div className="hx-actions">
        <a
          className="hx-action"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title="Open the website"
          aria-label={`Open ${domain} in a new tab`}
        >
          <ArrowUpRight aria-hidden="true" />
        </a>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" className="hx-action hx-action--danger" title="Delete" aria-label={`Delete ${domain}`}>
              <Trash2 aria-hidden="true" />
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>Delete this extraction?</AlertDialogTitle>
              <AlertDialogDescription style={{ fontSize: 13.12, lineHeight: 1.6, letterSpacing: '-0.0125em' }}>
                <span style={{ fontWeight: 600 }}>{domain}</span>, its screenshots and its design kit will be removed from this computer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel style={{ borderRadius: 9999, fontSize: 13.12, fontWeight: 400 }}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => onDelete(id)} style={{ borderRadius: 9999, fontSize: 13.12, fontWeight: 400 }}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </article>
  );
}
