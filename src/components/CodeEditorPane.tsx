import React, { useEffect, useRef } from 'react';
import { javascript } from '@codemirror/lang-javascript';
import { sql } from '@codemirror/lang-sql';
import { yaml } from '@codemirror/lang-yaml';
import { EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, basicSetup } from 'codemirror';

interface CodeEditorPaneProps {
  filePath: string;
  value: string;
  onChange: (nextVal: string) => void;
}

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({ filePath, value, onChange }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const langExt = filePath.endsWith('.sql')
      ? sql()
      : filePath.endsWith('.yaml') || filePath.endsWith('.yml')
        ? yaml()
        : javascript();

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        oneDark,
        langExt,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.theme({
          '&': { height: '100%', fontSize: '13px', backgroundColor: '#070b15' },
          '.cm-scroller': { fontFamily: '"JetBrains Mono", monospace' },
        }),
      ],
    });

    const view = new EditorView({ state, parent: el });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate when switching filePath
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return <div ref={hostRef} className="h-full min-h-[280px] border border-slate-800 rounded-md overflow-hidden" />;
};
