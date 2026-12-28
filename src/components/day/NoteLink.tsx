/** The link of a learning or result. */
export function NoteLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block break-all text-xs text-brand underline-offset-2 hover:underline pointer-coarse:py-3.5">
      {url}
    </a>
  );
}
