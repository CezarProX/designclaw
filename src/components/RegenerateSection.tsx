import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { RefreshCw, Loader2 } from 'lucide-react';
import { parseSSEEvents } from '@/lib/sse';
import { useExtractionStore } from '@/stores/extractionStore';

interface RegenerateSectionProps {
  readonly skillMd: string;
  readonly extractionId: string | null;
  readonly disabled?: boolean;
}

/**
 * Parse section headings from the SKILL.md content.
 */
function parseSections(md: string): string[] {
  const headingRegex = /^## (.+)$/gm;
  const sections: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = headingRegex.exec(md)) !== null) {
    sections.push(match[1]);
  }

  return sections;
}

export function RegenerateSection({ skillMd, extractionId, disabled }: RegenerateSectionProps) {
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [context, setContext] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const setSkillMd = useExtractionStore((s) => s.setSkillMd);

  const sections = parseSections(skillMd);

  const handleRegenerate = async () => {
    if (!selectedSection || !extractionId) return;

    setRegenerating(true);
    let newContent = '';

    try {
      const response = await apiFetch('/api/regenerate', {
        method: 'POST',
        body: JSON.stringify({
          extractionId,
          section: selectedSection,
          userContext: context || undefined,
        }),
      });

      if (!response.ok) throw new Error('Regeneration failed');

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const events = parseSSEEvents(text);

        for (const event of events) {
          if (event.step === 'chunk' && event.text) {
            newContent += event.text;
          }
        }
      }

      // Replace the section in the full SKILL.md
      if (newContent) {
        const sectionRegex = new RegExp(
          `(## ${selectedSection.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\n[\\s\\S]*?(?=\\n## |$)`,
        );
        const updated = skillMd.replace(sectionRegex, newContent.trim());
        setSkillMd(updated);
      }
    } catch {
      // Could add toast notification here
    } finally {
      setRegenerating(false);
      setSelectedSection(null);
      setContext('');
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={disabled || sections.length === 0} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Regenerate
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-64 overflow-auto">
          {sections.map((section) => (
            <DropdownMenuItem
              key={section}
              onClick={() => setSelectedSection(section)}
            >
              {section}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={!!selectedSection} onOpenChange={(open) => !open && setSelectedSection(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate: {selectedSection}</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder="Optional: Add context or feedback for this section..."
            value={context}
            onChange={(e) => setContext(e.target.value)}
            rows={4}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSelectedSection(null)}>
              Cancel
            </Button>
            <Button onClick={handleRegenerate} disabled={regenerating}>
              {regenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Regenerating...
                </>
              ) : (
                'Regenerate Section'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
