/** Languages the code editor can highlight; anything else is plain text (null). */
export function editorLang(language: string | null): "sql" | "python" | null {
  if (language === "sql") return "sql";
  if (language === "python" || language === "py") return "python";
  return null;
}
