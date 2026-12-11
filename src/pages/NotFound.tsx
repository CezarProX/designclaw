import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { BrandLogo } from '@/components/BrandLogo';

export default function NotFound() {
  const navigate = useAnimatedNavigate();

  return (
    <div className="page-transition flex min-h-[100dvh] flex-col">
      <header className="flex items-center justify-between px-6 py-3.5 border-b border-border">
        <BrandLogo />
        <span className="text-xs font-normal tracking-tight text-muted-foreground">Beta</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-24">
        <div className="flex flex-col items-center gap-6 text-center">
          <p className="font-serif text-[8rem] leading-none tracking-tighter text-muted-foreground/50 select-none md:text-[12rem]">
            404
          </p>
          <p className="text-sm font-normal tracking-tight text-muted-foreground max-w-[35ch]">
            This page doesn't exist. It might have been moved, or you may have mistyped the address.
          </p>
          <button
            onClick={() => navigate('/')}
            className="mt-2 rounded-lg bg-foreground px-6 py-2.5 text-sm font-semibold tracking-tight text-background transition-all duration-200 hover:bg-foreground/90 active:scale-[0.98] active:-translate-y-[1px]"
          >
            Go home
          </button>
        </div>
      </main>
    </div>
  );
}
