"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { exportProjectAction } from "@/server/projects/actions";

export function ExportDialog({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [open, setOpen] = useState(false);
  const [includeCode, setIncludeCode] = useState(false);
  const [md, setMd] = useState("");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    exportProjectAction(projectId, includeCode).then(
      (t) => live && setMd(t),
      () => live && setNote("Export failed."),
    );
    return () => {
      live = false;
    };
  }, [open, includeCode, projectId]);

  // Drop the old Markdown so Copy and Download wait for the export that matches the current options.
  function clear() {
    setMd("");
    setNote(null);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "project"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        clear();
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Export
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export project</DialogTitle>
        </DialogHeader>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includeCode} onChange={(e) => {
              clear();
              setIncludeCode(e.target.checked);
            }} />
          Include code
        </label>
        <Textarea readOnly aria-label="Export preview" value={md} rows={12} className="font-mono text-xs" />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={!md}
            onClick={() =>
              navigator.clipboard.writeText(md).then(
                () => setNote("Copied."),
                () => setNote("Copy failed."),
              )
            }
          >
            Copy
          </Button>
          <Button size="sm" variant="outline" disabled={!md} onClick={download}>
            Download .md
          </Button>
          <span role="status" className="text-xs text-text-muted">
            {note}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
