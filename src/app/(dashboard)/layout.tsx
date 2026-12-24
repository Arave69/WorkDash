import { cookies } from "next/headers";
import { connection } from "next/server";
import { DayWatch } from "@/components/layout/DayWatch";
import { Header } from "@/components/layout/Header";
import { Shell } from "@/components/layout/Shell";
import { requireSession } from "@/server/auth/require";
import { ChatProvider } from "@/components/chat/ChatProvider";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { PanelSpotlight } from "@/components/layout/PanelSpotlight";
import { TaskDialogs } from "@/components/tasks/TaskDialogs";
import { TimerWatch } from "@/components/tasks/TimerWatch";
import { getDb } from "@/server/db/client";
import { countOpenToday } from "@/server/tasks/service";
import { countCurrentProjects } from "@/server/projects/service";
import { listRadar } from "@/server/radar/service";
import { listLabs } from "@/server/lab/service";
import { getProfile } from "@/server/resume/service";
import { labCounts } from "@/server/today/stats";
import { todayKL } from "@/lib/dates";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await connection(); // always render per request: data lives in local SQLite
  await requireSession(); // second line of defence: proxy lets action POSTs through
  const db = getDb();
  const today = todayKL();
  const name = getProfile(db)?.fullName?.trim() || null;
  return (
    <ChatProvider>
      <Shell
        initialExpanded={(await cookies()).get(SIDEBAR_COOKIE)?.value === "expanded"}
        counts={{
          "/tasks": { n: countOpenToday(db, today), label: "open today" },
          "/projects": { n: countCurrentProjects(db), label: "current" },
          "/radar": { n: listRadar(db, { status: "new" }).length, label: "new" },
          "/lab": { n: labCounts(listLabs(db)).active, label: "active" },
        }}
        name={name}
        initials={name ? name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() : null}
      >
        <Header />
        <DayWatch day={today} />
        <TimerWatch renderedAt={new Date().getTime()} />
        <main className="flex-1 px-4 pt-4 pb-6 md:px-6">{children}</main>
      </Shell>
      <ChatPanel />
      <TaskDialogs />
      <PanelSpotlight />
    </ChatProvider>
  );
}
