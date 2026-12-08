"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { Tooltip } from "radix-ui";
import type { LucideIcon } from "lucide-react";
import {
  FileTextIcon, FlaskConicalIcon, ListChecksIcon, LockIcon, RadarIcon, SearchIcon, SparklesIcon, SproutIcon, SunIcon, TargetIcon, UserRoundIcon,
} from "lucide-react";
import { lockAction } from "@/app/login/actions";
import { useStored } from "@/components/chat/useStored";
import { HORIZON_LABEL, HORIZONS } from "@/lib/horizons";
import type { NavCounts } from "@/lib/sidebar";
import { cn } from "@/lib/utils";
import { useClaudeStatus } from "./StatusPill";

/** A filter inside a section; `query` is one key=value, `isDefault` is what the page shows without it. */
type Sub = { query: string; label: string; dot: string; isDefault?: boolean };
type NavItem = { href: string; label: string; icon: LucideIcon; subs?: Sub[] };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Main",
    items: [
      { href: "/", label: "Today", icon: SunIcon },
      {
        href: "/tasks", label: "Tasks", icon: ListChecksIcon,
        subs: [
          { query: "status=todo", label: "To do", dot: "bg-text-muted" },
          { query: "status=in_progress", label: "In progress", dot: "bg-brand" },
          { query: "status=done", label: "Done", dot: "bg-success" },
        ],
      },
      { href: "/goals", label: "Goals", icon: TargetIcon, subs: HORIZONS.map((h) => ({ query: `horizon=${h}`, label: HORIZON_LABEL[h], dot: "bg-brand" })) },
    ],
  },
  {
    label: "Workspace",
    items: [
      {
        href: "/growth", label: "Growth", icon: SproutIcon,
        subs: [
          { query: "kind=skill", label: "Skills", dot: "bg-brand", isDefault: true },
          { query: "kind=certification", label: "Certifications", dot: "bg-brand" },
          { query: "kind=project", label: "Projects", dot: "bg-brand" },
          { query: "kind=achievement", label: "Achievements", dot: "bg-brand" },
        ],
      },
      {
        href: "/radar", label: "Radar", icon: RadarIcon,
        subs: [
          { query: "status=new", label: "New", dot: "bg-brand", isDefault: true },
          { query: "status=saved", label: "Saved", dot: "bg-success" },
          { query: "status=dismissed", label: "Dismissed", dot: "bg-text-muted" },
        ],
      },
      { href: "/lab", label: "Lab", icon: FlaskConicalIcon },
      { href: "/resume", label: "Resume", icon: FileTextIcon },
    ],
  },
];

export const NAV = NAV_GROUPS.flatMap((g) => g.items);

const ITEM = "relative flex h-10 items-center gap-3 rounded-xl px-[11px] text-sm whitespace-nowrap transition-colors duration-200";

/** The rail's labels are hidden, so each control names itself in a tooltip on hover and keyboard focus. */
function Tip({ show, label, children }: { show: boolean; label: string; children: React.ReactElement }) {
  if (!show) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="right"
          sideOffset={14}
          className="z-50 rounded-lg hud-overlay px-2.5 py-1 text-xs whitespace-nowrap text-heading data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:slide-in-from-left-1"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/**
 * Sidebar contents, shared by the floating desktop sidebar (rail or expanded) and the phone drawer.
 * Collapsed, the column is 40px wide: labels stay in the DOM (they name the links) but fade out.
 */
export function SidebarBody({
  expanded, counts, initials, name, onSearch, onNavigate,
}: {
  expanded: boolean;
  counts: NavCounts;
  initials: string | null;
  name: string | null;
  onSearch: () => void;
  onNavigate?: () => void;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const claude = useClaudeStatus();
  const [motion, setMotion] = useStored("cc-motion", "full");
  const reduced = motion === "reduced";
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const fade = cn("transition-opacity duration-200", !expanded && "opacity-0");

  // The highlight pill slides to the active link, and follows its size while the sidebar resizes.
  useLayoutEffect(() => {
    const pill = pillRef.current;
    const link = navRef.current?.querySelector<HTMLElement>("[data-nav-item][aria-current]");
    if (!pill) return;
    if (!link) {
      pill.style.opacity = "0";
      return;
    }
    const place = () => {
      pill.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
      pill.style.width = `${link.offsetWidth}px`;
      pill.style.height = `${link.offsetHeight}px`;
      pill.style.opacity = "1";
    };
    place();
    // Only slide once it has a first position, so it doesn't fly in from the corner on load.
    const raf = requestAnimationFrame(() => pill.setAttribute("data-ready", ""));
    const ro = new ResizeObserver(place);
    ro.observe(link);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [path, params, expanded]);

  const toggleMotion = () => {
    const next = reduced ? "full" : "reduced";
    setMotion(next);
    // The boot script in app/layout.tsx applies the saved choice on later loads.
    if (next === "reduced") document.documentElement.dataset.motion = "reduced";
    else delete document.documentElement.dataset.motion;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden p-3">
      <div className="flex h-10 items-center gap-3 px-0.5">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand to-[#3B7FC4] text-[13px] font-bold text-bg shadow-glow">
          CC
        </span>
        <div className={cn("min-w-0", fade)}>
          <p className="truncate text-sm font-semibold text-heading">Command Center</p>
          <p className="truncate text-xs text-text-muted">Personal workspace</p>
        </div>
      </div>

      <Tip show={!expanded} label="Go to… (Ctrl K)">
        <button
          type="button"
          onClick={onSearch}
          aria-label="Go to a page or action"
          aria-keyshortcuts="Control+K Meta+K"
          className={cn(ITEM, "w-full border border-border bg-surface text-text-muted hover:border-border-strong hover:text-text")}
        >
          <SearchIcon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.75} />
          <span className={fade}>Go to…</span>
          <kbd aria-hidden="true" className={cn("ml-auto rounded-md border border-border px-1.5 font-sans text-[11px] leading-5", fade)}>Ctrl K</kbd>
        </button>
      </Tip>

      <nav ref={navRef} aria-label="Main" className="relative -mx-3 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 [scrollbar-width:thin]">
        <span
          ref={pillRef}
          aria-hidden="true"
          className="absolute top-0 left-0 rounded-xl border border-white/10 bg-white/[0.07] opacity-0 shadow-[var(--cc-glass-rim)] data-ready:transition-[transform,opacity] data-ready:duration-300 data-ready:ease-[cubic-bezier(0.2,0.7,0.2,1)]"
        />
        {NAV_GROUPS.map((g) => (
          <div key={g.label}>
            <div aria-hidden="true" className={cn("flex h-8 items-end pb-1.5", expanded ? "px-3" : "justify-center")}>
              {expanded ? (
                <span className="text-[11px] font-medium tracking-[0.08em] text-text-muted uppercase">{g.label}</span>
              ) : (
                <span className="mb-1 h-px w-5 bg-border" />
              )}
            </div>
            <ul aria-label={g.label} className="space-y-0.5">
              {g.items.map((item) => {
                const active = isActive(item.href);
                const count = counts[item.href];
                const badge = count && count.n > 0 ? count : null;
                return (
                  <li key={item.href}>
                    <Tip show={!expanded} label={badge ? `${item.label} · ${badge.n} ${badge.label}` : item.label}>
                      <Link
                        href={item.href}
                        data-nav-item
                        aria-current={active ? "page" : undefined}
                        onClick={onNavigate}
                        className={cn(ITEM, active ? "text-heading" : "text-text-muted hover:bg-surface-2 hover:text-text")}
                      >
                        <item.icon aria-hidden="true" className={cn("size-[18px] shrink-0", active && "text-brand")} strokeWidth={1.75} />
                        <span className={fade}>{item.label}</span>
                        {badge && (
                          <>
                            <span className="sr-only">, {badge.n} {badge.label}</span>
                            <span
                              aria-hidden="true"
                              className={cn(
                                "min-w-4 rounded-full px-1 text-center text-[11px] leading-4 font-semibold tabular-nums",
                                expanded ? "ml-auto bg-brand/15 text-brand" : "absolute top-0.5 left-6 bg-brand text-bg ring-2 ring-[#10131a]",
                              )}
                            >
                              {badge.n > 99 ? "99+" : badge.n}
                            </span>
                          </>
                        )}
                      </Link>
                    </Tip>
                    {expanded && active && item.subs && (
                      <ul aria-label={`${item.label} views`} className="mt-1 mb-2 ml-5 space-y-0.5 border-l border-border pl-2">
                        {item.subs.map((s) => {
                          const [key, value] = s.query.split("=");
                          const on = params.get(key) === value || (!!s.isDefault && !params.get(key));
                          return (
                            <li key={s.query}>
                              <Link
                                href={`${item.href}?${s.query}`}
                                aria-current={on ? "true" : undefined}
                                onClick={onNavigate}
                                className={cn(
                                  "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] whitespace-nowrap transition-colors duration-200",
                                  on ? "bg-surface-2 text-heading" : "text-text-muted hover:bg-surface-2 hover:text-text",
                                )}
                              >
                                <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", s.dot, on && "shadow-glow")} />
                                {s.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-0.5 border-t border-border pt-3">
        <Tip show={!expanded} label={reduced ? "Reduce motion: on" : "Reduce motion: off"}>
          <button
            type="button"
            aria-pressed={reduced}
            onClick={toggleMotion}
            className={cn(ITEM, "w-full text-text-muted hover:bg-surface-2 hover:text-text")}
          >
            <SparklesIcon aria-hidden="true" className={cn("size-[18px] shrink-0", !reduced && "text-brand")} strokeWidth={1.75} />
            <span className={fade}>Reduce motion</span>
            <span aria-hidden="true" className={cn("ml-auto flex h-4 w-7 shrink-0 items-center rounded-full border p-0.5", reduced ? "border-brand bg-brand/20" : "border-border-strong", fade)}>
              <span className={cn("size-2.5 rounded-full transition-transform duration-200", reduced ? "translate-x-3 bg-brand" : "bg-text-muted")} />
            </span>
          </button>
        </Tip>
        <form action={lockAction}>
          <Tip show={!expanded} label="Lock">
            <button type="submit" className={cn(ITEM, "w-full text-text-muted hover:bg-surface-2 hover:text-text")}>
              <LockIcon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.75} />
              <span className={fade}>Lock</span>
            </button>
          </Tip>
        </form>
        <Tip show={!expanded} label={`${name ?? "Profile"} · ${claude.label}`}>
          <Link
            href="/resume"
            onClick={onNavigate}
            className="mt-1 flex h-12 items-center gap-3 rounded-xl px-1 transition-colors duration-200 hover:bg-surface-2"
          >
            <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-[#334155] to-[#1E293B] text-xs font-semibold text-heading ring-1 ring-border-strong">
              {initials ?? <UserRoundIcon aria-hidden="true" className="size-4" strokeWidth={1.75} />}
              <span aria-hidden="true" className={cn("absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[#10131a]", claude.dot)} />
            </span>
            <span className={cn("min-w-0", fade)}>
              <span className="block truncate text-sm text-heading">{name ?? "Your profile"}</span>
              <span className="block truncate text-xs text-text-muted" title={claude.title}>{claude.label}</span>
            </span>
          </Link>
        </Tip>
      </div>
    </div>
  );
}
