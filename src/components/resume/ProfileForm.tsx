"use client";

import { useState, useTransition } from "react";
import type { ResumeProfile } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveProfileAction } from "@/server/resume/actions";

const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

export function ProfileForm({ profile }: { profile: ResumeProfile | null }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      action={(form) =>
        start(async () => {
          try {
            await saveProfileAction({
              fullName: str(form.get("fullName")),
              headline: str(form.get("headline")),
              location: str(form.get("location")),
              summary: str(form.get("summary")),
            });
            setMsg("Saved");
          } catch {
            setMsg("Could not save: check field lengths.");
          }
        })
      }
      className="grid gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-2"
    >
      <Label className="grid gap-1 text-xs text-text-muted">
        Full name
        <Input name="fullName" defaultValue={profile?.fullName ?? ""} maxLength={120} />
      </Label>
      <Label className="grid gap-1 text-xs text-text-muted">
        Headline
        <Input name="headline" defaultValue={profile?.headline ?? ""} maxLength={200} placeholder="Cloud / Data Analyst Engineer" />
      </Label>
      <Label className="grid gap-1 text-xs text-text-muted">
        Location
        <Input name="location" defaultValue={profile?.location ?? ""} maxLength={120} />
      </Label>
      <Label className="grid gap-1 text-xs text-text-muted md:col-span-2">
        Summary
        <Textarea name="summary" defaultValue={profile?.summary ?? ""} rows={3} maxLength={2000} />
      </Label>
      <div className="flex items-center gap-3 md:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          Save profile
        </Button>
        {msg && (
          <span role="status" className="text-xs text-text-muted">
            {msg}
          </span>
        )}
      </div>
    </form>
  );
}
