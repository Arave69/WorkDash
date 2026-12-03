import type { ComponentProps, ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const HTTP = /^https?:\/\//i;

/** Markdown renderer. No raw HTML (no rehype-raw), images never load, and links are anchors only when `clickable` and http(s). */
export function Prose({ text, clickable }: { text: string; clickable: boolean }) {
  return (
    <div className="space-y-3 break-words text-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ alt, src }) => <span>{`[image: ${alt ?? ""}] (${typeof src === "string" ? src : ""})`}</span>,
          a: ({ href, children }: { href?: string; children?: ReactNode }) => {
            if (!href || !HTTP.test(href)) return <>{children}</>;
            if (!clickable) return <>{children === href ? href : <>{children} ({href})</>}</>;
            return (
              <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand underline underline-offset-2">
                {children}
              </a>
            );
          },
          h1: (p: ComponentProps<"h1">) => <h1 className="mt-4 text-lg font-semibold" {...strip(p)} />,
          h2: (p: ComponentProps<"h2">) => <h2 className="mt-4 text-base font-semibold" {...strip(p)} />,
          h3: (p: ComponentProps<"h3">) => <h3 className="mt-3 font-semibold" {...strip(p)} />,
          h4: (p: ComponentProps<"h4">) => <h4 className="mt-3 font-medium" {...strip(p)} />,
          ul: (p: ComponentProps<"ul">) => <ul className="list-disc space-y-1 pl-5" {...strip(p)} />,
          ol: (p: ComponentProps<"ol">) => <ol className="list-decimal space-y-1 pl-5" {...strip(p)} />,
          blockquote: (p: ComponentProps<"blockquote">) => (
            <blockquote className="border-l-2 border-border pl-3 text-text-muted" {...strip(p)} />
          ),
          pre: (p: ComponentProps<"pre">) => (
            <pre className="overflow-x-auto rounded-md border border-border bg-surface p-3 font-mono text-xs" {...strip(p)} />
          ),
          code: ({ className, children }: ComponentProps<"code">) =>
            className ? (
              <code className={className}>{children}</code>
            ) : (
              <code className="rounded bg-surface px-1 py-0.5 font-mono text-[0.85em]">{children}</code>
            ),
          table: (p: ComponentProps<"table">) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left" {...strip(p)} />
            </div>
          ),
          th: (p: ComponentProps<"th">) => <th className="border border-border px-2 py-1 font-medium" {...strip(p)} />,
          td: (p: ComponentProps<"td">) => <td className="border border-border px-2 py-1" {...strip(p)} />,
          hr: () => <hr className="border-border" />,
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}

// react-markdown passes the hast `node` prop; drop it so it never reaches the DOM.
function strip<T extends object>(p: T): Omit<T, "node"> {
  const { node: _node, ...rest } = p as T & { node?: unknown };
  return rest;
}
