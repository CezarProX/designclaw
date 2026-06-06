import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useEffect, useRef, type ComponentPropsWithoutRef } from 'react';

interface MarkdownPreviewProps {
  readonly content: string;
  readonly streaming?: boolean;
}

/* ── Custom element renderers ── */

function Table(props: ComponentPropsWithoutRef<'table'>) {
  return (
    <div className="my-4 w-full overflow-x-auto rounded-md border border-border">
      <table className="w-full border-collapse text-sm" {...props} />
    </div>
  );
}

function Thead(props: ComponentPropsWithoutRef<'thead'>) {
  return <thead className="border-b border-border bg-muted/50" {...props} />;
}

function Th(props: ComponentPropsWithoutRef<'th'>) {
  return (
    <th
      className="whitespace-nowrap px-3 py-2 text-left text-xs font-semibold text-foreground"
      {...props}
    />
  );
}

function Td(props: ComponentPropsWithoutRef<'td'>) {
  return <td className="px-3 py-2 text-muted-foreground" {...props} />;
}

function Tr(props: ComponentPropsWithoutRef<'tr'>) {
  return <tr className="border-b border-border last:border-0" {...props} />;
}

function Pre(props: ComponentPropsWithoutRef<'pre'>) {
  return (
    <pre
      className="my-4 overflow-x-auto rounded-md bg-[hsl(0_0%_9%)] p-4 text-[13px] leading-relaxed text-[hsl(0_0%_85%)]"
      {...props}
    />
  );
}

function Code({ inline, ...props }: ComponentPropsWithoutRef<'code'> & { inline?: boolean }) {
  if (inline) {
    return (
      <code
        className="rounded bg-muted px-1.5 py-0.5 text-[13px] font-medium text-foreground"
        {...props}
      />
    );
  }
  return <code {...props} />;
}

function Blockquote(props: ComponentPropsWithoutRef<'blockquote'>) {
  return (
    <blockquote
      className="my-4 border-l-2 border-border pl-4 text-muted-foreground italic"
      {...props}
    />
  );
}

function Hr() {
  return <hr className="my-6 border-border" />;
}

function Ul(props: ComponentPropsWithoutRef<'ul'>) {
  return <ul className="my-3 list-disc space-y-1 pl-6 text-sm text-foreground" {...props} />;
}

function Ol(props: ComponentPropsWithoutRef<'ol'>) {
  return <ol className="my-3 list-decimal space-y-1 pl-6 text-sm text-foreground" {...props} />;
}

function Li(props: ComponentPropsWithoutRef<'li'>) {
  return <li className="leading-relaxed" {...props} />;
}

function A(props: ComponentPropsWithoutRef<'a'>) {
  return <a className="font-medium text-primary underline underline-offset-2" {...props} />;
}

function P(props: ComponentPropsWithoutRef<'p'>) {
  return <p className="my-3 text-sm leading-relaxed text-foreground" {...props} />;
}

function H1(props: ComponentPropsWithoutRef<'h1'>) {
  return <h1 className="mb-4 mt-8 text-2xl font-bold tracking-tight text-foreground first:mt-0" {...props} />;
}

function H2(props: ComponentPropsWithoutRef<'h2'>) {
  return <h2 className="mb-3 mt-8 border-b border-border pb-2 text-xl font-semibold tracking-tight text-foreground first:mt-0" {...props} />;
}

function H3(props: ComponentPropsWithoutRef<'h3'>) {
  return <h3 className="mb-2 mt-6 text-base font-semibold text-foreground" {...props} />;
}

function H4(props: ComponentPropsWithoutRef<'h4'>) {
  return <h4 className="mb-2 mt-4 text-sm font-semibold text-foreground" {...props} />;
}

function Img(props: ComponentPropsWithoutRef<'img'>) {
  return <img className="my-4 max-w-full rounded-md" {...props} />;
}

const components = {
  table: Table,
  thead: Thead,
  th: Th,
  td: Td,
  tr: Tr,
  pre: Pre,
  code: Code,
  blockquote: Blockquote,
  hr: Hr,
  ul: Ul,
  ol: Ol,
  li: Li,
  a: A,
  p: P,
  h1: H1,
  h2: H2,
  h3: H3,
  h4: H4,
  img: Img,
};

/* ── Main component ── */

export function MarkdownPreview({ content, streaming = false }: MarkdownPreviewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Strip wrapping markdown code blocks that some LLMs might output
  let displayContent = content;
  if (displayContent) {
    const trimmed = displayContent.trim();
    let isWrapped = false;
    
    if (trimmed.startsWith('```markdown')) {
      displayContent = trimmed.substring(11).trimStart();
      isWrapped = true;
    } else if (trimmed.startsWith('```md\n') || trimmed === '```md') {
      displayContent = trimmed.substring(5).trimStart();
      isWrapped = true;
    } else if (trimmed.startsWith('```\n') || trimmed === '```') {
      displayContent = trimmed.substring(3).trimStart();
      isWrapped = true;
    }
    
    if (isWrapped && displayContent.endsWith('```')) {
      displayContent = displayContent.substring(0, displayContent.length - 3).trimEnd();
    }
  }

  useEffect(() => {
    if (streaming && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [content, streaming]);

  if (!content && !streaming) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        No content yet
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="h-full overflow-x-hidden overflow-y-auto">
      <div className="min-w-0 max-w-none px-6 py-4">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {displayContent}
        </ReactMarkdown>
        {streaming && (
          <span className="inline-block h-5 w-0.5 animate-pulse bg-primary" />
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
