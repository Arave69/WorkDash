"use client";

import { useEffect, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { keymap, tooltips } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { sql } from "@codemirror/lang-sql";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";

export function CodeEditor({
  lang,
  initial,
  onChange,
  onRun,
}: {
  lang: "sql" | "python" | null;
  initial: string;
  onChange: (code: string) => void;
  onRun?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onChange, onRun });
  useEffect(() => {
    cbs.current = { onChange, onRun };
  });

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: initial,
      extensions: [
        basicSetup,
        // The workspace strip's backdrop-filter traps in-editor tooltips under later panels; mount them on body.
        tooltips({ parent: document.body }),
        // Beats basicSetup's Mod-Enter (insert blank line).
        ...(cbs.current.onRun ? [Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => (cbs.current.onRun?.(), true) }]))] : []),
        ...(lang === "sql" ? [sql()] : lang === "python" ? [python()] : []),
        oneDark,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) cbs.current.onChange(u.state.doc.toString());
        }),
      ],
    });
    return () => view.destroy();
  }, [lang, initial]);

  return <div ref={host} aria-label={`${lang ?? "code"} editor`} className="overflow-hidden rounded-md border border-border text-sm [&_.cm-editor]:min-h-48" />;
}
