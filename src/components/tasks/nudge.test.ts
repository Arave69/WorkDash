import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readStored } from "@/components/chat/useStored";
import { parseNudge } from "@/lib/timer";
import { answerNudge, notifyOnce, NOTIFY_KEY, NUDGE_KEY, REMIND_KEY } from "./nudge";

const MIN = 60_000;
const START = Date.parse("2026-12-07T09:00:00+08:00");
const r = { id: "t", title: "Secret title", startedAt: START, estimateMin: null, totalMin: 0 };

const sent = vi.fn();
let stored: Map<string, string>;
let held: boolean;

class FakeNotification {
  static permission = "granted";
  constructor(...args: unknown[]) {
    sent(...args);
  }
}

beforeEach(() => {
  sent.mockReset();
  held = false;
  stored = new Map([[NOTIFY_KEY, "on"]]);
  FakeNotification.permission = "granted";
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
  vi.stubGlobal("Notification", FakeNotification);
  vi.stubGlobal("navigator", { locks: { request: async (_n: string, _o: object, run: (lock: object | null) => void) => run(held ? null : {}) } });
  vi.useFakeTimers({ now: START + 60 * MIN, toFake: ["Date"] });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("sends one notification without the task title, then one an hour", async () => {
  await Promise.all([notifyOnce(r), notifyOnce(r)]);
  expect(sent.mock.calls).toEqual([["Command Center", { body: "Still working on your task? The timer is running." }]]);
  vi.setSystemTime(START + 120 * MIN);
  await notifyOnce(r);
  expect(sent).toHaveBeenCalledTimes(2);
});

it("waits an hour after an answer, and keeps that answer when it notifies", async () => {
  answerNudge(r);
  await notifyOnce(r);
  expect(sent).not.toHaveBeenCalled();
  vi.setSystemTime(START + 120 * MIN);
  await notifyOnce(r);
  expect(sent).toHaveBeenCalledTimes(1);
  expect(JSON.parse(stored.get(NUDGE_KEY)!)).toEqual({ key: `t:${START}`, answeredAt: START + 60 * MIN, notifiedAt: START + 120 * MIN });
});

it.each<[string, () => void]>([
  ["the reminder is off", () => stored.set(REMIND_KEY, "off")],
  ["notifications were not turned on", () => stored.delete(NOTIFY_KEY)],
  ["permission was taken back", () => (FakeNotification.permission = "denied")],
  ["another tab holds the lock", () => (held = true)],
  ["the browser has no locks", () => vi.stubGlobal("navigator", {})],
  ["the browser has no notifications", () => vi.stubGlobal("Notification", undefined)],
  ["it is not due yet", () => vi.setSystemTime(START + 59 * MIN)],
])("sends nothing when %s", async (_why, arrange) => {
  arrange();
  await notifyOnce(r);
  expect(sent).not.toHaveBeenCalled();
});

it("survives a browser that refuses to build a notification", async () => {
  sent.mockImplementation(() => {
    throw new TypeError("Illegal constructor");
  });
  await expect(notifyOnce(r)).resolves.toBeUndefined();
  expect(sent).toHaveBeenCalledTimes(1);
});

it("works for this tab when the browser refuses localStorage", () => {
  const refuse = () => {
    throw new Error("denied");
  };
  vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
  answerNudge(r);
  expect(parseNudge(readStored(NUDGE_KEY))?.answeredAt).toBe(START + 60 * MIN);
});
