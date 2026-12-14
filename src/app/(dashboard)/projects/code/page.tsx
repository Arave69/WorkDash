import Link from "next/link";
import { CodeIcon, SearchIcon } from "lucide-react";
import { navTabCls } from "@/lib/navTab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PillNav } from "@/components/ui/pill-nav";
import { PageTitle } from "@/components/ui/page-title";
import { getDb } from "@/server/db/client";
import { listSnippets, snippetLanguages } from "@/server/projects/snippets";
import { NewSnippetDialog } from "@/components/projects/NewSnippetDialog";
import { SnippetCard } from "@/components/projects/SnippetCard";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function CodeLibraryPage({ searchParams }: PageProps<"/projects/code">) {
  const sp = await searchParams;
  const q = first(sp.q).trim();
  const language = first(sp.language);
  const db = getDb();
  const languages = snippetLanguages(db);
  const items = listSnippets(db, { q, language: language || undefined });
  const href = (l: string) => `/projects/code?${new URLSearchParams({ ...(q && { q }), ...(l && { language: l }) })}`;

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <PageTitle icon={CodeIcon}>Code library</PageTitle>
          <NewSnippetDialog />
        </div>
        <form action="/projects/code" method="get" role="search" className="flex gap-2">
          {language && <input type="hidden" name="language" value={language} />}
          <Input name="q" defaultValue={q} placeholder="Search title, notes, code, tags" aria-label="Search snippets" className="max-w-sm" />
          <Button type="submit" size="sm" variant="outline">
            <SearchIcon aria-hidden="true" />
            Search
          </Button>
        </form>
        {languages.length > 0 && (
          <PillNav label="Language">
            <Link href={href("")} aria-current={!language ? "page" : undefined} className={navTabCls(!language)}>
              All
            </Link>
            {languages.map((l) => (
              <Link key={l} href={href(l)} aria-current={language === l ? "page" : undefined} className={navTabCls(language === l)}>
                {l}
              </Link>
            ))}
          </PillNav>
        )}
      </div>
      {!items.length && (
        <p className="hud-strip py-6 text-center text-sm text-text-muted">
          {q || language ? "No snippets match." : "No snippets yet. Save one with New snippet."}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((s) => (
          <SnippetCard key={s.snippet.id} s={s} />
        ))}
      </div>
    </div>
  );
}
