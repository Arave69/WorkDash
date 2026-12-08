import { todayKL } from "@/lib/dates";
import { ChatButton } from "@/components/chat/ChatButton";
import { NavMenuButton } from "./Shell";
import { StatusPill } from "./StatusPill";
import { Shortcuts } from "./Shortcuts";

/** Floating top strip. Lock lives in the sidebar footer; on phones the menu button opens the sidebar. */
export function Header() {
  const label = new Date(`${todayKL()}T12:00:00Z`).toLocaleDateString("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <header className="hud-strip mx-4 mt-3 flex items-center gap-3 px-3 py-2 md:mx-6 md:px-4">
      <NavMenuButton />
      <p className="min-w-0 truncate text-sm text-text-muted">{label}</p>
      {/* Phones show the Claude status in the drawer's profile row instead. */}
      <StatusPill className="hidden sm:flex" />
      <div className="ml-auto flex items-center gap-2">
        <Shortcuts />
        <ChatButton />
      </div>
    </header>
  );
}
