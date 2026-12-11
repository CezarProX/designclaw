import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, FolderOpen, LayoutTemplate } from 'lucide-react';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { downloadMarkdown, downloadZip } from '@/lib/download';
import { rootTokens, tokensCss, tailwindTheme } from '@/lib/tokens';
import type { DesignKit } from '@/types/extraction';

const ORDER = ['SKILL.md', 'kit.css', 'components.html', 'sections/nav.html', 'sections/hero.html'];

export function orderKitFiles(names: readonly string[]): string[] {
  const rank = (n: string) => { const i = ORDER.indexOf(n); return i !== -1 ? i : n.startsWith('exports/') ? 200 : n === 'sections/footer.html' ? 99 : 50; };
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/**
 * The files to show: the kit (or the single SKILL.md of an extraction made before kits
 * existed), plus the token exports generated here from the kit's own `:root` variables.
 */
export function kitFilesOf(kit: DesignKit | null, skillMd: string, domain = 'this site'): Readonly<Record<string, string>> {
  if (!kit) return { 'SKILL.md': skillMd };
  const tokens = rootTokens(kit.files['kit.css'] ?? '');
  if (tokens.length === 0) return kit.files;
  return {
    ...kit.files,
    'exports/tokens.css': tokensCss(tokens, domain),
    'exports/tailwind.css': tailwindTheme(tokens, domain),
  };
}

function languageOf(name: string): 'markdown' | 'css' | 'html' {
  if (name.endsWith('.css')) return 'css';
  if (name.endsWith('.html')) return 'html';
  return 'markdown';
}

function FileIcon({ name }: { readonly name: string }) {
  if (name.endsWith('.md')) return <FileText size={14} aria-hidden="true" />;
  if (name.endsWith('.css')) return <FileCode2 size={14} aria-hidden="true" />;
  return <LayoutTemplate size={14} aria-hidden="true" />;
}

function useCopied(): [boolean, (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  };
  return [copied, copy];
}

interface KitFilesProps {
  readonly files: Readonly<Record<string, string>>;
  readonly active: string;
  readonly onSelect: (name: string) => void;
}

/** The Files tab: an explorer on the left, the chosen file on the right. */
export function KitFiles({ files, active, onSelect }: KitFilesProps) {
  const names = orderKitFiles(Object.keys(files));
  const current = files[active] !== undefined ? active : names[0];
  const [copied, copy] = useCopied();
  const topLevel = names.filter((n) => !n.includes('/'));
  const sections = names.filter((n) => n.startsWith('sections/'));
  const exportsList = names.filter((n) => n.startsWith('exports/'));

  const fileButton = (name: string) => (
    <button key={name} type="button" onClick={() => onSelect(name)} className="rs-file" data-active={name === current || undefined}>
      <FileIcon name={name} />
      <span className="truncate">{name.replace(/^(sections|exports)\//, '')}</span>
    </button>
  );

  return (
    <div className="rs-files">
      {names.length > 1 && (
        <nav className="rs-files-list dc-scroll" aria-label="Kit files">
          {topLevel.map(fileButton)}
          {sections.length > 0 && <p className="rs-files-group">sections</p>}
          {sections.map(fileButton)}
          {exportsList.length > 0 && <p className="rs-files-group">exports</p>}
          {exportsList.map(fileButton)}
        </nav>
      )}
      <div className="rs-files-view">
        <div className="rs-files-bar">
          <span className="rs-files-name">{current}</span>
          <button type="button" onClick={() => copy(files[current] ?? '')} className="dc-glass-btn">
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy file'}
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <MarkdownEditor key={current} value={files[current] ?? ''} readOnly onChange={() => {}} language={languageOf(current)} />
          </div>
        </div>
      </div>
    </div>
  );
}

interface KitRailProps {
  readonly kit: DesignKit | null;
  readonly skillMd: string;
  readonly domain: string;
  readonly onOpenFile: (name: string) => void;
}

const CONTENTS = [
  { file: 'SKILL.md', note: 'The guide. Your AI reads it first.' },
  { file: 'kit.css', note: 'The whole design system as working CSS.' },
  { file: 'components.html', note: 'Every component, once. Open it in a browser.' },
] as const;

/** The right rail: what you get and the three steps to use it. Always visible, whichever tab is open. */
export function KitRail({ kit, skillMd, domain, onOpenFile }: KitRailProps) {
  const files = kitFilesOf(kit, skillMd, domain);
  const names = Object.keys(files);
  const sectionCount = names.filter((n) => n.startsWith('sections/')).length;
  const [promptCopied, copyPrompt] = useCopied();

  const slug = domain.replace(/[^a-zA-Z0-9.-]/g, '-');
  const folder = `${slug}-design-kit`;
  const prompt = kit
    ? `Build this with the design kit in ./${folder}. Read SKILL.md first, load kit.css, and compose the page from the files in sections/. Make something new in this style, not a copy.`
    : `Build this following the design rules in ./${slug}-skill.md. Make something new in this style, not a copy.`;

  const handleDownload = () => {
    if (kit) downloadZip(files, folder, `${folder}.zip`);
    else downloadMarkdown(skillMd, `${slug}-skill.md`);
  };

  return (
    <aside className="rs-rail dc-scroll" aria-label="Your design kit">
      <h2 className="rs-rail-title">{kit ? 'Your design kit' : 'Your SKILL.md'}</h2>
      <p className="rs-rail-sub">
        {kit
          ? `${names.filter((n) => !n.startsWith('exports/')).length} files that teach an AI coding tool to build new pages in the style of ${domain}.`
          : `One file that teaches an AI coding tool to build in the style of ${domain}.`}
      </p>

      <button type="button" onClick={handleDownload} className="dc-solid-btn rs-rail-download">
        <Download size={15} />
        {kit ? 'Download .zip' : 'Download .md'}
      </button>

      <ol className="rs-steps">
        <li>
          <span className="rs-step-n">1</span>
          <div>
            <p className="rs-step-title">{kit ? 'Download and unzip it into your project' : 'Download it into your project'}</p>
          </div>
        </li>
        <li>
          <span className="rs-step-n">2</span>
          <div className="min-w-0">
            <p className="rs-step-title">Paste this into Claude Code, Cursor or any AI coding tool</p>
            <div className="rs-prompt">
              <p>{prompt}</p>
              <button type="button" onClick={() => copyPrompt(prompt)} className="dc-glass-btn">
                {promptCopied ? <Check size={14} /> : <Copy size={14} />}
                {promptCopied ? 'Copied' : 'Copy prompt'}
              </button>
            </div>
          </div>
        </li>
        <li>
          <span className="rs-step-n">3</span>
          <div>
            <p className="rs-step-title">Say what page you want</p>
            <p className="rs-step-note">It builds something new in this style, not a copy of {domain}.</p>
          </div>
        </li>
      </ol>

      {kit && (
        <div className="rs-inside">
          <p className="rs-inside-title">What is inside</p>
          {CONTENTS.filter((c) => files[c.file] !== undefined).map((c) => (
            <button key={c.file} type="button" onClick={() => onOpenFile(c.file)} className="rs-inside-row">
              <FileIcon name={c.file} />
              <span><b>{c.file}</b>{c.note}</span>
            </button>
          ))}
          {sectionCount > 0 && (
            <button type="button" onClick={() => onOpenFile(names.find((n) => n.startsWith('sections/')) ?? 'SKILL.md')} className="rs-inside-row">
              <FolderOpen size={14} aria-hidden="true" />
              <span><b>sections/</b>{sectionCount} page section templates to compose from.</span>
            </button>
          )}
          {files['exports/tailwind.css'] !== undefined && (
            <button type="button" onClick={() => onOpenFile('exports/tailwind.css')} className="rs-inside-row">
              <FileCode2 size={14} aria-hidden="true" />
              <span><b>exports/</b>Just the tokens: a Tailwind v4 theme and plain CSS variables.</span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
