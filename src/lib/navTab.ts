import { cn } from "./utils";

/** A filter tab inside PillNav. The highlight behind the current tab is PillNav's sliding pill. */
export const navTabCls = (active: boolean) =>
  cn(
    "relative inline-flex shrink-0 items-center rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors duration-200",
    active ? "text-heading" : "text-text-muted hover:bg-white/[0.04] hover:text-text",
  );

/** A small quiet link, such as the ones to other days of the Log. */
export const textLinkCls = "inline-flex items-center justify-center text-xs text-text-muted underline-offset-2 hover:text-brand hover:underline pointer-coarse:min-w-11";
