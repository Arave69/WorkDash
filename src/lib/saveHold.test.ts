import { describe, expect, it } from "vitest";
import { createSaveHold } from "./saveHold";

const later = (message: string | null) => new Promise<string | null>((r) => setTimeout(() => r(message), 5));

describe("createSaveHold", () => {
  it("lets a close through when nothing is being saved", async () => {
    expect(await createSaveHold().canClose()).toBe(true);
  });
  it("waits for a running save and follows its answer", async () => {
    const hold = createSaveHold();
    void hold.add(later(null));
    expect(await hold.canClose()).toBe(true);
    void hold.add(later("No"));
    expect(await hold.canClose()).toBe(false);
  });
  it("counts a save that starts just after the close was asked for", async () => {
    const hold = createSaveHold();
    const closing = hold.canClose();
    void hold.add(later("No"));
    expect(await closing).toBe(false);
  });
  it("stops one close for a refusal that came back before it", async () => {
    const hold = createSaveHold();
    await hold.add(Promise.resolve("No"));
    expect(await hold.canClose()).toBe(false);
    expect(await hold.canClose()).toBe(true);
  });
  it("forgets an answered refusal on the next gesture, but not a running save", async () => {
    const hold = createSaveHold();
    await hold.add(Promise.resolve("No"));
    hold.forget();
    expect(await hold.canClose()).toBe(true);
    void hold.add(later("No"));
    hold.forget();
    expect(await hold.canClose()).toBe(false);
  });
});
