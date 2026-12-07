import { cn } from "./utils";

/** Filter/tab link on a page header. The active underline grows in from the left when the selection changes. */
export const navTabCls = (active: boolean) =>
  cn(
    "relative rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-text-muted transition-colors hover:bg-surface-2 hover:text-text after:absolute after:inset-x-3 after:bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-300",
    active && "bg-surface-2 text-brand after:scale-x-100 hover:text-brand",
  );
