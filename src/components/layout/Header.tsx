import { lockAction } from "@/app/login/actions";
import { LockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { todayKL } from "@/lib/dates";
import { ChatButton } from "@/components/chat/ChatButton";
import { StatusPill } from "./StatusPill";
import { Shortcuts } from "./Shortcuts";

export function Header() {
  const label = new Date(`${todayKL()}T12:00:00Z`).toLocaleDateString("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <header className="flex flex-wrap items-center justify-between gap-y-2 border-b border-border bg-surface backdrop-blur-md px-4 py-3 md:px-6">
      <div className="flex items-center gap-3 md:gap-4">
        <p className="text-sm whitespace-nowrap text-text-muted">{label}</p>
        <StatusPill />
      </div>
      <div aria-hidden className="mx-4 hidden h-px flex-1 bg-border md:block" />
      <div className="flex items-center gap-2">
        <Shortcuts />
        <ChatButton />
        <form action={lockAction}>
          <Button variant="ghost" size="sm" type="submit">
            <LockIcon aria-hidden="true" />
            Lock
          </Button>
        </form>
      </div>
    </header>
  );
}
