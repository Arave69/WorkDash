import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Prose } from "./Prose";

const html = (text: string, clickable = true) => renderToStaticMarkup(createElement(Prose, { text, clickable }));

describe("Prose", () => {
  it("renders gfm tables", () => {
    const out = html("| a | b |\n|---|---|\n| 1 | 2 |");
    expect(out).toContain("<table");
    expect(out).toContain("<th");
    expect(out).toContain("overflow-x-auto");
  });
  it("renders headings and bold", () => {
    const out = html("# Title\n\n**bold**");
    expect(out).toContain("<h1");
    expect(out).toContain("<strong>bold</strong>");
  });
  it("raw html is not rendered", () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
  });
  it("images render as text and never as img", () => {
    const out = html("![pic](https://evil.test/?q=secret)");
    expect(out).not.toContain("<img");
    expect(out).toContain("[image: pic] (https://evil.test/?q=secret)");
  });
  it("javascript: links are not anchors", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.c"]) {
      const out = html(`[x](${href})`);
      expect(out).not.toContain("<a");
    }
  });
  it("clickable http links are safe anchors, bare urls too", () => {
    const out = html("[a](https://a.test) and https://b.test");
    expect(out).toContain('href="https://a.test"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('href="https://b.test"');
  });
  it("non-clickable mode renders label (url) without anchors", () => {
    const out = html("see [a](https://a.test) and https://b.test", false);
    expect(out).not.toContain("<a");
    expect(out).toContain("a (https://a.test)");
    expect(out).toContain("https://b.test");
  });
});
