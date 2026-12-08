import { cn } from "./utils";

/** A filter tab inside PillNav. The highlight behind the current tab is PillNav's sliding pill. */
export const navTabCls = (active: boolean) =>
  cn(
    "relative inline-flex shrink-0 items-center rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors duration-200",
    active ? "text-heading" : "text-text-muted hover:bg-white/[0.04] hover:text-text",
  );
