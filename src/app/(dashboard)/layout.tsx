import { connection } from "next/server";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { requireSession } from "@/server/auth/require";
import { ChatProvider } from "@/components/chat/ChatProvider";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { PanelSpotlight } from "@/components/layout/PanelSpotlight";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await connection(); // always render per request: data lives in local SQLite
  await requireSession(); // second line of defence: proxy lets action POSTs through
  return (
    <ChatProvider>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header />
          <main className="flex-1 p-4 md:p-6">{children}</main>
        </div>
        <ChatPanel />
        <PanelSpotlight />
      </div>
    </ChatProvider>
  );
}
