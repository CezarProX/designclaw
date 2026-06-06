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
import { Globe, Trash2, ExternalLink } from 'lucide-react';

interface ExtractionCardProps {
  readonly id: string;
  readonly domain: string;
  readonly url: string;
  readonly model: string;
  readonly status: string;
  readonly createdAt: string;
  readonly thumbnailUrl: string | null;
  readonly onDelete: (id: string) => void;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  done:       { bg: '#E9F9F3', text: '#26936B', dot: '#11C182' },
  error:      { bg: '#FBF2F9', text: '#B90090', dot: '#B90090' },
  generating: { bg: '#F4F4F5', text: '#3F3F46', dot: '#A1A1AA' },
};

export function ExtractionCard({
  id,
  domain,
  url,
  model,
  status,
  createdAt,
  thumbnailUrl,
  onDelete,
}: ExtractionCardProps) {
  const navigate = useNavigate();
  const s = STATUS_STYLES[status] || STATUS_STYLES.generating;

  return (
    <div
      className="group"
      style={{
        background: '#FFFFFF',
        border: '1px solid #E4E4E7',
        borderRadius: 16,
        overflow: 'hidden',
        transition: 'box-shadow 0.2s ease, transform 0.15s ease, border-color 0.2s ease',
        cursor: 'pointer',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = 'rgba(0,0,0,0.1) 0px 7px 24px';
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.borderColor = '#D4D4D8';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = '#E4E4E7';
      }}
    >
      {/* Thumbnail */}
      <button
        onClick={() => navigate(`/history/${id}`)}
        style={{ display: 'block', width: '100%', border: 'none', padding: 0, background: 'none', cursor: 'pointer' }}
      >
        {thumbnailUrl ? (
          <div style={{ height: 160, width: '100%', overflow: 'hidden', background: '#F4F4F5' }}>
            <img
              src={thumbnailUrl}
              alt={domain}
              style={{
                width: '100%', height: '100%',
                objectFit: 'cover', objectPosition: 'top',
                transition: 'transform 0.3s ease',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.04)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
            />
          </div>
        ) : (
          <div style={{ height: 160, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F4F4F5' }}>
            <Globe style={{ width: 24, height: 24, color: '#D4D4D8' }} />
          </div>
        )}
      </button>

      {/* Info */}
      <div style={{ padding: '18.74px' }}>
        {/* Domain + Status */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 11.24, marginBottom: 14.99 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{
              fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.4,
              color: '#18181B',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {domain}
            </p>
            <p style={{
              fontSize: 11.2, letterSpacing: '-0.01em', lineHeight: 1.4,
              color: '#A1A1AA', marginTop: 2,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {url}
            </p>
          </div>
          <span style={{
            flexShrink: 0,
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '4px 10px',
            borderRadius: 9999,
            background: s.bg,
            fontSize: 11.2, fontWeight: 500, letterSpacing: '-0.01em',
            color: s.text,
          }}>
            <span style={{ width: 5, height: 5, borderRadius: 9999, background: s.dot }} />
            {status}
          </span>
        </div>

        {/* Metadata + Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11.24 }}>
            <span style={{
              fontFamily: 'var(--lp-mono, ui-monospace, monospace)',
              fontSize: 11.2, color: '#A1A1AA', letterSpacing: '-0.02em',
            }}>
              {model}
            </span>
            <span style={{ fontSize: 11.2, color: '#D4D4D8' }}>
              {new Date(createdAt).toLocaleDateString()}
            </span>
          </div>

          {/* Actions — visible on hover */}
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 3.75,
              opacity: 0, transition: 'opacity 0.15s ease',
            }}
            className="group-hover:!opacity-100"
          >
            <button
              onClick={(e) => { e.stopPropagation(); window.open(url, '_blank'); }}
              title="Open website"
              style={{
                width: 28, height: 28, borderRadius: 7.5,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: 'none', background: 'transparent', cursor: 'pointer',
                color: '#A1A1AA', transition: 'background 0.1s ease, color 0.1s ease',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#F4F4F5'; e.currentTarget.style.color = '#3F3F46'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A1A1AA'; }}
            >
              <ExternalLink style={{ width: 13, height: 13 }} />
            </button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  onClick={(e) => e.stopPropagation()}
                  title="Delete extraction"
                  style={{
                    width: 28, height: 28, borderRadius: 7.5,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: 'none', background: 'transparent', cursor: 'pointer',
                    color: '#A1A1AA', transition: 'background 0.1s ease, color 0.1s ease',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#FBF2F9'; e.currentTarget.style.color = '#B90090'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#A1A1AA'; }}
                >
                  <Trash2 style={{ width: 13, height: 13 }} />
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>Delete extraction?</AlertDialogTitle>
                  <AlertDialogDescription style={{ fontSize: 13.12, lineHeight: 1.6, letterSpacing: '-0.0125em', color: '#71717A' }}>
                    This will permanently delete <span style={{ fontWeight: 700, color: '#18181B' }}>{domain}</span> including all screenshots and generated content.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel style={{ borderRadius: 9999, fontSize: 13.12, fontWeight: 400 }}>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onDelete(id)} style={{ borderRadius: 9999, fontSize: 13.12, fontWeight: 400, background: '#18181B' }}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>
    </div>
  );
}
