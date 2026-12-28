import { describe, expect, it, vi } from "vitest";
import { createSaveHold } from "./saveHold";

const tick = () => new Promise((r) => setTimeout(r, 1));
const never = () => new Promise<string | null>(() => {});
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
  it("calls off a waiting close on a new save, so its value is not dropped", async () => {
    const hold = createSaveHold();
    void hold.add(later(null));
    const closing = hold.canClose();
    await tick();
    void hold.add(never());
    expect(await closing).toBe(false);
  });
  it("calls off a waiting close when the owner edits again", async () => {
    const hold = createSaveHold();
    void hold.add(later(null));
    const closing = hold.canClose();
    await tick();
    hold.cancel();
    expect(await closing).toBe(false);
  });
  it("says while a close is waiting, and lets a second request through", async () => {
    const waiting = vi.fn();
    const hold = createSaveHold(waiting);
    void hold.add(never());
    void hold.canClose();
    await tick();
    expect(waiting.mock.calls).toEqual([[true]]);
    expect(await hold.canClose()).toBe(true);
    expect(waiting.mock.calls).toEqual([[true], [false]]);
  });
  it("does not say it is waiting when nothing is running", async () => {
    const waiting = vi.fn();
    const hold = createSaveHold(waiting);
    await hold.add(Promise.resolve("No"));
    await hold.canClose();
    expect(waiting).not.toHaveBeenCalled();
  });
});
