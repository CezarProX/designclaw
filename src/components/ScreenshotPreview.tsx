import { useState } from 'react';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Monitor, Tablet, Smartphone } from 'lucide-react';

interface ScreenshotPreviewProps {
  readonly screenshots: {
    readonly desktop: string | null;
    readonly tablet: string | null;
    readonly mobile: string | null;
  };
}

const VIEWPORTS = [
  { key: 'desktop' as const, label: 'Desktop', icon: Monitor },
  { key: 'tablet' as const, label: 'Tablet', icon: Tablet },
  { key: 'mobile' as const, label: 'Mobile', icon: Smartphone },
];

export function ScreenshotPreview({ screenshots }: ScreenshotPreviewProps) {
  const [activeTab, setActiveTab] = useState('desktop');
  const availableViewports = VIEWPORTS.filter((v) => screenshots[v.key]);

  if (availableViewports.length === 0) return null;

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-muted-foreground">Captured Screenshots</h3>

      {/* Thumbnail row */}
      <div className="flex gap-3">
        {VIEWPORTS.map(({ key, label, icon: Icon }) => {
          const data = screenshots[key];
          if (!data) return null;

          return (
            <Dialog key={key}>
              <DialogTrigger asChild>
                <button
                  className="group relative overflow-hidden rounded-lg border border-border transition-shadow hover:shadow-md"
                  style={{
                    width: key === 'desktop' ? 200 : key === 'tablet' ? 120 : 80,
                    height: 120,
                  }}
                >
                  <img
                    src={`data:image/png;base64,${data}`}
                    alt={`${label} screenshot`}
                    className="h-full w-full object-cover object-top"
                  />
                  <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/50 to-transparent opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-white">
                      <Icon className="h-3 w-3" />
                      {label}
                    </span>
                  </div>
                </button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] max-w-4xl overflow-auto p-0">
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                  <TabsList className="w-full justify-start rounded-none border-b">
                    {availableViewports.map(({ key: k, label: l, icon: I }) => (
                      <TabsTrigger key={k} value={k} className="gap-1.5">
                        <I className="h-3.5 w-3.5" />
                        {l}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  {availableViewports.map(({ key: k }) => (
                    <TabsContent key={k} value={k} className="m-0">
                      <img
                        src={`data:image/png;base64,${screenshots[k]}`}
                        alt={`${k} screenshot`}
                        className="w-full"
                      />
                    </TabsContent>
                  ))}
                </Tabs>
              </DialogContent>
            </Dialog>
          );
        })}
      </div>
    </div>
  );
}
