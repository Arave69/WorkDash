"use client";

import { useEffect, useState, useTransition } from "react";
import type { Snippet } from "@/server/db/schema";
import { CodeEditor } from "@/components/lab/CodeEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { editorLang } from "@/lib/editor-lang";
import { updateSnippetAction } from "@/server/projects/actions";

export function SnippetEditor({ snippet }: { snippet: Snippet }) {
  const [title, setTitle] = useState(snippet.title);
  const [language, setLanguage] = useState(snippet.language ?? "");
  const [notes, setNotes] = useState(snippet.adaptNotes ?? "");
  const [code, setCode] = useState(snippet.code);
  // Doc the editor view is built from. Only changes with the language, so typing never rebuilds the view.
  const [base, setBase] = useState(snippet.code);
  const [saved, setSaved] = useState({ title, language, notes, code });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const dirty = title !== saved.title || language !== saved.language || notes !== saved.notes || code !== saved.code;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function save() {
    const values = { title, language, notes, code };
    start(async () => {
      try {
        await updateSnippetAction(snippet.id, {
          title,
          language: language || null,
          code,
          adaptNotes: notes || null,
        });
        setSaved(values);
        setError(null);
      } catch {
        setError("Could not save. Check the title and that the code is not empty, then try again.");
      }
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Label className="grid gap-1 text-xs text-text-muted">
          Title
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
        </Label>
        <Label className="grid gap-1 text-xs text-text-muted">
          Language
          <Input
            value={language}
            onChange={(e) => {
              const next = e.target.value;
              // Rebuild the editor only when the highlighter changes, so typing a language keeps undo and selection.
              if (editorLang(next.trim().toLowerCase() || null) !== editorLang(language.trim().toLowerCase() || null)) setBase(code);
              setLanguage(next);
            }}
            maxLength={30}
            placeholder="sql, python, bash..."
          />
        </Label>
      </div>
      <CodeEditor lang={editorLang(language.trim().toLowerCase() || null)} initial={base} onChange={setCode} />
      <Label className="grid gap-1 text-xs text-text-muted">
        How to adapt
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={5000} />
      </Label>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={!dirty || pending}>
        Save
      </Button>
    </form>
  );
}
