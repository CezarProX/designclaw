import { Badge } from '@/components/ui/badge';
import type { DetectedPatterns } from '@/types/extraction';

interface PatternBadgesProps {
  readonly patterns: DetectedPatterns | null;
}

const PATTERN_LABELS: Record<string, string> = {
  cardSystem: 'Cards',
  buttonStyle: 'Buttons',
  colorStrategy: 'Colors',
  typographyStrategy: 'Typography',
  motionStrategy: 'Motion',
  spacingStrategy: 'Spacing',
  modeDetected: 'Mode',
};

export function PatternBadges({ patterns }: PatternBadgesProps) {
  if (!patterns) return null;

  const entries = Object.entries(patterns) as [keyof DetectedPatterns, string][];

  return (
    <div className="flex flex-wrap gap-2">
      {entries.map(([key, value]) => (
        <Badge key={key} variant="secondary" className="gap-1 text-xs">
          <span className="font-semibold">{PATTERN_LABELS[key] || key}:</span>
          <span className="font-normal">{value}</span>
        </Badge>
      ))}
    </div>
  );
}
