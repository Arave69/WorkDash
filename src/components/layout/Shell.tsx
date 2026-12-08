"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Dialog, Tooltip } from "radix-ui";
import { ChevronLeftIcon, MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SIDEBAR_COOKIE, type NavCounts } from "@/lib/sidebar";
import { cn } from "@/lib/utils";
import { SidebarBody } from "./Sidebar";
import { CommandPalette } from "./CommandPalette";

const NavCtx = createContext<{ open: boolean; setOpen: (v: boolean) => void } | null>(null);

/** Phone-only menu button in the header; opens the sidebar as a drawer. */
export function NavMenuButton() {
  const ctx = useContext(NavCtx);
  if (!ctx) return null;
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Open navigation" aria-expanded={ctx.open} onClick={() => ctx.setOpen(true)} className="-ml-1 md:hidden">
      <MenuIcon aria-hidden="true" />
    </Button>
  );
}

/**
 * Dashboard frame: a floating glass sidebar (icon rail or expanded) on desktop, a drawer on phones,
 * the Ctrl/⌘K palette, and the content column, whose left padding eases with the sidebar's width.
 */
export function Shell({
  initialExpanded, counts, initials, name, children,
}: {
  initialExpanded: boolean;
  counts: NavCounts;
  initials: string | null;
  name: string | null;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);

  // The drawer is phone-only; widening the window past it closes it instead of leaving a hidden modal.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 48rem)");
    const close = () => mq.matches && setDrawer(false);
    mq.addEventListener("change", close);
    return () => mq.removeEventListener("change", close);
  }, []);

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "expanded" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
  };
  const body = { counts, initials, name, onSearch: () => setPalette(true) };

  return (
    <NavCtx.Provider value={{ open: drawer, setOpen: setDrawer }}>
      <Tooltip.Provider delayDuration={150}>
        <aside
          aria-label="Sidebar"
          className={cn(
            "hud-strip fixed inset-y-3 left-3 z-30 hidden flex-col rounded-[28px] shadow-[var(--cc-glass-rim),var(--cc-glass-depth)] transition-[width] duration-200 ease-out md:flex",
            expanded ? "w-60" : "w-16",
          )}
        >
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
            className="absolute top-8 -right-3 z-10 grid size-6 place-items-center rounded-full border border-border-strong bg-[#151922] text-text-muted shadow-md transition-colors hover:text-heading"
          >
            <ChevronLeftIcon aria-hidden="true" className={cn("size-3.5 transition-transform duration-200", !expanded && "rotate-180")} />
          </button>
          <SidebarBody expanded={expanded} {...body} />
        </aside>

        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
            <Dialog.Content
              aria-describedby={undefined}
              className="hud-overlay touch-targets fixed inset-y-3 left-3 z-50 flex w-64 max-w-[calc(100%-1.5rem)] flex-col rounded-3xl duration-200 outline-none data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-left-4 data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-left-4"
            >
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              <SidebarBody expanded {...body} onNavigate={() => setDrawer(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <CommandPalette open={palette} onOpenChange={setPalette} />

        <div className={cn("flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 ease-out md:pl-22", expanded && "md:pl-66")}>
          {children}
        </div>
      </Tooltip.Provider>
    </NavCtx.Provider>
  );
}
