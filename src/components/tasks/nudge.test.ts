import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readStored } from "@/components/chat/useStored";
import type { DayState } from "@/lib/remind";
import { parseNudge } from "@/lib/timer";
import { answerNudge, DAY_REMINDERS, NOTIFIED_KEY, notifyDayOnce, notifyOnce, NOTIFY_KEY, NUDGE_KEY, REMIND_KEY, skipDay, SKIPPED_KEY } from "./nudge";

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

describe("the day's reminders", () => {
  const D = "2026-12-07"; // Monday
  const at = (hm: string, day = D) => Date.parse(`${day}T${hm}:00+08:00`);
  const state: DayState = { today: D, planned: false, wrapped: false, worked: true, lastOpen: null };
  const plan = { kind: "plan", day: D, notify: true } as const;
  const wrap = { kind: "wrap", day: D, notify: true } as const;
  const keys = (key: string) => JSON.parse(stored.get(key) ?? "[]");

  const planned = ["Command Center", { body: "Time to plan your day." }];
  const wrapped = ["Command Center", { body: "Time to wrap up your day." }];

  let locks: string[];
  /** Every write to the two lists, with the lock that was held. */
  let writes: [string, string | null][];

  beforeEach(() => {
    locks = [];
    writes = [];
    let holding: string | null = null;
    const request = async (name: string, ...rest: unknown[]) => {
      locks.push(name);
      await null;
      const run = rest.at(-1) as (lock: object | null) => void;
      const busy = held && (rest[0] as LockOptions).ifAvailable;
      holding = busy ? null : name;
      try {
        run(busy ? null : {});
      } finally {
        holding = null;
      }
    };
    vi.stubGlobal("navigator", { locks: { request } });
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => {
        writes.push([k, holding]);
        stored.set(k, v);
      },
    });
    vi.setSystemTime(at("09:00"));
  });

  it("notifies once for the plan and once for the wrap-up, however often it is checked", async () => {
    await Promise.all([notifyDayOnce(state), notifyDayOnce(state)]);
    vi.setSystemTime(at("12:00"));
    await notifyDayOnce(state);
    expect(sent.mock.calls).toEqual([planned]);
    vi.setSystemTime(at("17:30"));
    await notifyDayOnce(state);
    await notifyDayOnce(state);
    expect(sent.mock.calls).toEqual([planned, wrapped]);
    expect(keys(NOTIFIED_KEY)).toEqual([`plan:${D}`, `wrap:${D}`]);
    expect(writes).toEqual([[NOTIFIED_KEY, "cc-day"], [NOTIFIED_KEY, "cc-day"]]);
  });

  it("sends nothing for a prompt that was skipped, and still sends the next one", async () => {
    await skipDay(plan);
    await notifyDayOnce(state);
    expect(sent).not.toHaveBeenCalled();
    vi.setSystemTime(at("17:30"));
    await notifyDayOnce(state);
    expect(sent.mock.calls).toEqual([wrapped]);
  });

  it("follows the owner's times and switches", async () => {
    stored.set(DAY_REMINDERS.plan.at, "10:00");
    await notifyDayOnce(state);
    expect(sent).not.toHaveBeenCalled();
    stored.set(DAY_REMINDERS.plan.at, "");
    stored.set(DAY_REMINDERS.plan.on, "off");
    await notifyDayOnce(state);
    expect(sent).not.toHaveBeenCalled();
    stored.delete(DAY_REMINDERS.plan.on);
    await notifyDayOnce(state);
    expect(sent.mock.calls).toEqual([planned]);
  });

  it("does not depend on the switch for the timer", async () => {
    stored.set(REMIND_KEY, "off");
    await notifyDayOnce(state);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void]>([
    ["notifications were not turned on", () => stored.delete(NOTIFY_KEY)],
    ["another tab holds the lock", () => (held = true)],
    ["the browser has no locks", () => vi.stubGlobal("navigator", {})],
    ["the state is from yesterday", () => vi.setSystemTime(at("09:30", "2026-12-08"))],
  ])("sends nothing when %s", async (_why, arrange) => {
    arrange();
    await notifyDayOnce(state);
    expect(sent).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it("never notifies about an earlier day", async () => {
    await notifyDayOnce({ ...state, planned: true, lastOpen: "2026-12-04" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("still notifies when the list is unreadable", async () => {
    stored.set(SKIPPED_KEY, "{");
    stored.set(NOTIFIED_KEY, `{"plan:${D}":1}`);
    await notifyDayOnce(state);
    expect(keys(NOTIFIED_KEY)).toEqual([`plan:${D}`]);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("keeps every skipped key, reading and writing inside the lock the notification uses", async () => {
    await Promise.all([skipDay({ kind: "wrap", day: "2026-12-04", notify: false }), skipDay(plan), skipDay(wrap)]);
    expect(keys(SKIPPED_KEY)).toEqual(["wrap:2026-12-04", `plan:${D}`, `wrap:${D}`]);
    expect(writes).toEqual(Array(3).fill([SKIPPED_KEY, "cc-day"]));
    await notifyDayOnce(state);
    expect(new Set(locks)).toEqual(new Set(["cc-day"]));
  });

  it("skips without locks too", async () => {
    vi.stubGlobal("navigator", {});
    await skipDay(plan);
    expect(keys(SKIPPED_KEY)).toEqual([`plan:${D}`]);
  });
});
