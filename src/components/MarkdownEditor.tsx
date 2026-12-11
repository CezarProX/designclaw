import { useRef, useEffect } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as monaco from 'monaco-editor';

interface MarkdownEditorProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly readOnly?: boolean;
  readonly autoScroll?: boolean;
  /** Monaco language id; markdown unless the file is code. */
  readonly language?: 'markdown' | 'css' | 'html';
}

export function MarkdownEditor({ value, onChange, readOnly = false, autoScroll = false, language = 'markdown' }: MarkdownEditorProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  // Same ground as the glass pane it sits in, so the editor does not read as a grey box
  const handleBeforeMount = (m: typeof monaco) => {
    m.editor.defineTheme('designclaw-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#00000000',
        'editorGutter.background': '#00000000',
        'scrollbarSlider.background': '#ffffff14',
        'scrollbarSlider.hoverBackground': '#ffffff26',
        'scrollbarSlider.activeBackground': '#ffffff33',
        'scrollbar.shadow': '#00000000',
      },
    });
  };

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  useEffect(() => {
    if (!autoScroll || !editorRef.current) return;
    const editor = editorRef.current;
    const model = editor.getModel();
    if (!model) return;
    const lineCount = model.getLineCount();
    editor.revealLine(lineCount, 1 /* Smooth */);
  }, [value, autoScroll]);

  return (
    <Editor
      height="100%"
      language={language}
      theme="designclaw-dark"
      beforeMount={handleBeforeMount}
      value={value}
      onChange={(v) => onChange(v || '')}
      onMount={handleMount}
      options={{
        readOnly,
        minimap: { enabled: false },
        // Sticky headers are drawn over the text, and on a see-through editor the two overlap
        stickyScroll: { enabled: false },
        fontSize: 13,
        lineHeight: 20,
        // Wrap at a readable measure: on a wide screen full-width lines are unreadable
        wordWrap: 'bounded',
        wordWrapColumn: 110,
        padding: { top: 20, bottom: 24 },
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, useShadows: false },
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        renderLineHighlight: 'none',
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        contextmenu: false,
        folding: true,
        lineNumbers: 'off',
        glyphMargin: false,
        lineDecorationsWidth: 0,
        lineNumbersMinChars: 0,
      }}
    />
  );
}
