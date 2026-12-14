import { describe, expect, it } from "vitest";
import { editorLang } from "./editor-lang";

describe("editorLang", () => {
  it("maps sql and python, everything else to plain text", () => {
    expect(editorLang("python")).toBe("python");
    expect(editorLang("py")).toBe("python");
    expect(editorLang("sql")).toBe("sql");
    expect(editorLang("bash")).toBeNull();
    expect(editorLang(null)).toBeNull();
  });
});
