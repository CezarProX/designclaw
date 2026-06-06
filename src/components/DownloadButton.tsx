import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { downloadMarkdown } from '@/lib/download';

interface DownloadButtonProps {
  readonly content: string;
  readonly domain: string;
  readonly disabled?: boolean;
}

export function DownloadButton({ content, domain, disabled = false }: DownloadButtonProps) {
  const filename = `${domain.replace(/[^a-zA-Z0-9.-]/g, '-')}-design-dna.md`;

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled || !content}
      onClick={() => downloadMarkdown(content, filename)}
      className="gap-2"
    >
      <Download className="h-4 w-4" />
      Download .md
    </Button>
  );
}
