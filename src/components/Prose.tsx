import { Fragment } from "react";

const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

export type ProsePart = { text: string } | { label: string; href: string };

/** Split text into plain and link parts (http/https only). Non-clickable renders `label (url)` as text so no URL can be followed. */
export function proseParts(text: string, clickable: boolean): ProsePart[] {
  const parts: ProsePart[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    parts.push({ text: text.slice(last, m.index) });
    parts.push(clickable ? { label: m[1], href: m[2] } : { text: `${m[1]} (${m[2]})` });
    last = m.index + m[0].length;
  }
  parts.push({ text: text.slice(last) });
  return parts;
}

export function Prose({ text, clickable }: { text: string; clickable: boolean }) {
  return (
    <p className="whitespace-pre-wrap break-words">
      {proseParts(text, clickable).map((p, i) => (
        <Fragment key={i}>
          {"href" in p ? (
            <a href={p.href} target="_blank" rel="noopener noreferrer" className="text-brand underline underline-offset-2">
              {p.label}
            </a>
          ) : (
            p.text
          )}
        </Fragment>
      ))}
    </p>
  );
}
