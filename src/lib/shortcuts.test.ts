import { describe, expect, it } from "vitest";
import { shortcutFor, type KeyLike } from "./shortcuts";

const key = (k: string, over: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: { tagName: "BODY" },
  ...over,
});

describe("shortcutFor", () => {
  it("maps single keys outside text fields", () => {
    expect(shortcutFor(key("/"))).toBe("quickAdd");
    expect(shortcutFor(key("j"))).toBe("next");
    expect(shortcutFor(key("k"))).toBe("prev");
    expect(shortcutFor(key("x"))).toBe("toggleDone");
    expect(shortcutFor(key("?"))).toBe("help");
    expect(shortcutFor(key("q"))).toBeNull();
  });
  it("ignores keys with Ctrl, Cmd or Alt", () => {
    expect(shortcutFor(key("j", { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(key("/", { metaKey: true }))).toBeNull();
    expect(shortcutFor(key("x", { altKey: true }))).toBeNull();
  });
  it("leaves typing alone in inputs, textareas, selects and editable text", () => {
    for (const target of [{ tagName: "INPUT" }, { tagName: "TEXTAREA" }, { tagName: "SELECT" }, { tagName: "DIV", isContentEditable: true }])
      expect(shortcutFor(key("j", { target }))).toBeNull();
  });
  it("Escape leaves the quick-add box only", () => {
    expect(shortcutFor(key("Escape", { target: { tagName: "INPUT", dataset: { quickAdd: "" } } }))).toBe("leaveQuickAdd");
    expect(shortcutFor(key("Escape", { target: { tagName: "INPUT", dataset: {} } }))).toBeNull();
  });
});
