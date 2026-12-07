"use client";

import { ClipboardCheckIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getThreadAction } from "@/server/chat/actions";
import type { MessageView } from "@/server/chat/views";
import { ApprovalCard } from "@/components/chat/ApprovalCard";
import { Prose } from "@/components/Prose";

/** Feedback from the last review plus its Approval Cards. Advice mode: links are not clickable. */
export function LabReview({ threadId, feedbackMd }: { threadId: string | null; feedbackMd: string }) {
  const router = useRouter();
  const [last, setLast] = useState<MessageView | null>(null);

  const load = useCallback(() => {
    if (threadId) getThreadAction(threadId).then((ms) => setLast(ms.filter((m) => m.role === "assistant" && !m.isError).at(-1) ?? null));
  }, [threadId]);

  useEffect(load, [load, feedbackMd]);

  return (
    <section aria-label="Review" className="space-y-3 hud-panel p-4 text-sm">
      <h2 className="hud-title">
        <ClipboardCheckIcon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
        Review
      </h2>
      <Prose text={feedbackMd} clickable={false} />
      {last?.cards.map((c) => (
        <ApprovalCard
          key={c.id}
          card={c}
          onResolved={() => {
            load();
            router.refresh();
          }}
        />
      ))}
    </section>
  );
}
