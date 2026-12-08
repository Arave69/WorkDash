import { SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/** Plain GET form: works without JS. */
export function ProjectSearch({ status, q, tag }: { status: string; q: string; tag?: string }) {
  return (
    <form action="/projects" method="get" role="search" className="flex gap-2">
      <input type="hidden" name="status" value={status} />
      {tag && <input type="hidden" name="tag" value={tag} />}
      <Input name="q" defaultValue={q} placeholder="Search projects, tags, problems" aria-label="Search projects" className="max-w-sm" />
      <Button type="submit" size="sm" variant="outline">
        <SearchIcon aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}
