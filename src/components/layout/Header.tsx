import { lockAction } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { todayKL } from "@/lib/dates";

export function Header() {
  const label = new Date(`${todayKL()}T12:00:00Z`).toLocaleDateString("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <header className="flex items-center justify-between border-b border-border px-4 py-3 md:px-6">
      <p className="text-sm text-text-muted">{label}</p>
      <form action={lockAction}>
        <Button variant="ghost" size="sm" type="submit">
          Lock
        </Button>
      </form>
    </header>
  );
}
