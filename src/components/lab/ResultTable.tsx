import { cellText, type Result } from "@/lib/sandbox/result";

/** Sandbox output is untrusted: every value renders as React text, never HTML. */
export function ResultTable({ result }: { result: Result }) {
  const { columns, rows, truncated, stdout, error } = result;
  return (
    <div className="space-y-2">
      {error && (
        <pre role="alert" className="whitespace-pre-wrap break-words rounded-md bg-surface-2 p-2 text-xs text-danger">
          {error}
        </pre>
      )}
      {stdout && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-2 text-xs">{stdout}</pre>}
      {columns.length > 0 && (
        <>
          <div className="max-h-[28rem] overflow-auto rounded-md border border-border">
            <table className="w-full text-left font-mono text-xs">
              <thead className="sticky top-0 bg-surface-2">
                <tr>
                  {columns.map((c, i) => (
                    <th key={i} className="px-2 py-1 font-semibold whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {r.map((v, j) => (
                      <td key={j} className="px-2 py-1 whitespace-pre">
                        {cellText(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-text-muted">
            {rows.length} row{rows.length === 1 ? "" : "s"}
            {truncated && ` shown (capped at ${rows.length})`}
          </p>
        </>
      )}
      {!error && !stdout && !columns.length && <p className="text-xs text-text-muted">Done. No result to show.</p>}
    </div>
  );
}
